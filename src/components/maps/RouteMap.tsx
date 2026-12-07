import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import { MapPin, WifiOff } from 'lucide-react';
import type { TripStop } from '@/types/domain';
import { TRAVEL_MODE_META } from '@/lib/finance';
import { Badge } from '@/components/ui/primitives';

interface RouteMapProps {
  stops: TripStop[];
}

export function RouteMap({ stops }: RouteMapProps) {
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const [tileError, setTileError] = useState(false);

  const ordered = [...stops].sort((a, b) => a.position - b.position);
  const geoStops = ordered.filter(
    (s): s is TripStop & { latitude: number; longitude: number } =>
      typeof s.latitude === 'number' && typeof s.longitude === 'number'
  );

  useEffect(() => {
    if (!mapContainerRef.current || geoStops.length === 0) return;

    if (mapInstanceRef.current) {
      mapInstanceRef.current.remove();
      mapInstanceRef.current = null;
    }

    const map = L.map(mapContainerRef.current, {
      scrollWheelZoom: false,
      zoomControl: true,
    });
    mapInstanceRef.current = map;

    const tileLayer = L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    });
    tileLayer.on('tileerror', () => setTileError(true));
    tileLayer.addTo(map);

    const bounds = L.latLngBounds(geoStops.map((s) => [s.latitude, s.longitude]));

    // Draw color-coded polylines per travel leg
    for (let i = 0; i < geoStops.length - 1; i++) {
      const from = geoStops[i];
      const to = geoStops[i + 1];
      const mode = from.travelModeToNext ?? 'car';
      const color = TRAVEL_MODE_META[mode]?.color ?? '#4F46E5';

      L.polyline(
        [
          [from.latitude, from.longitude],
          [to.latitude, to.longitude],
        ],
        {
          color,
          weight: 4,
          opacity: 0.85,
          dashArray: mode === 'flight' ? '8 8' : undefined,
        }
      ).addTo(map);
    }

    // Add numbered markers
    geoStops.forEach((stop, index) => {
      const markerIcon = L.divIcon({
        className: 'tripsplit-marker',
        html: `<div style="width:28px;height:28px;border-radius:9999px;background:#4F46E5;color:#fff;font-weight:700;font-size:12px;display:flex;align-items:center;justify-content:center;border:2px solid #fff;box-shadow:0 2px 8px rgba(0,0,0,0.35)">${index + 1}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      L.marker([stop.latitude, stop.longitude], { icon: markerIcon })
        .bindPopup(
          `<div style="min-width:140px"><strong>${stop.name}</strong><br/><span style="font-size:11px;color:#64748b">${stop.stopType.toUpperCase()}</span>${
            stop.notes ? `<p style="margin:4px 0 0;font-size:11px">${stop.notes}</p>` : ''
          }</div>`
        )
        .addTo(map);
    });

    if (geoStops.length === 1) {
      map.setView([geoStops[0].latitude, geoStops[0].longitude], 10);
    } else {
      map.fitBounds(bounds, { padding: [36, 36] });
    }

    return () => {
      map.remove();
      mapInstanceRef.current = null;
    };
  }, [stops]);

  if (geoStops.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-100/70 dark:bg-[#0B1120] p-6 text-center h-64">
        <MapPin className="h-7 w-7 text-indigo-500 mb-2" />
        <p className="text-sm font-medium text-slate-900 dark:text-white">
          Schematic Route Preview
        </p>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 max-w-xs">
          Add latitude/longitude coordinates to stops to plot them on the interactive OpenStreetMap canvas.
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {ordered.map((stop, idx) => (
            <React.Fragment key={stop.id}>
              <Badge variant="indigo">
                {idx + 1}. {stop.name}
              </Badge>
              {idx < ordered.length - 1 && (
                <span className="text-xs text-slate-400">
                  — {stop.travelModeToNext ?? 'car'} →
                </span>
              )}
            </React.Fragment>
          ))}
        </div>
      </div>
    );
  }

  return (
    <div className="relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800">
      <div ref={mapContainerRef} className="h-72 sm:h-80 w-full bg-slate-900" />
      {tileError && (
        <div className="absolute bottom-3 left-3 right-3 z-20 flex items-center gap-2 rounded-xl bg-slate-900/90 px-3 py-2 text-xs text-amber-300 border border-amber-500/30">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>Map tiles unavailable offline — route markers and itinerary remain fully functional.</span>
        </div>
      )}
    </div>
  );
}
