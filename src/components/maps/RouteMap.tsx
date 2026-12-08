import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { MapPin, WifiOff } from 'lucide-react';
import type { TripStop } from '@/types/domain';
import { geocodeCity, type Coordinates } from '@/lib/geocoding';
import { Badge } from '@/components/ui/primitives';
import { useTheme } from '@/contexts/ThemeContext';

interface RouteMapProps {
  stops: TripStop[];
}

export function RouteMap({ stops }: RouteMapProps) {
  const { theme } = useTheme();
  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const attemptedGeocodingRef = useRef(new Set<string>());
  const [geocodedByStop, setGeocodedByStop] = useState<Record<string, Coordinates>>({});
  const [tileError, setTileError] = useState(false);

  const ordered = useMemo(
    () => [...stops].sort((a, b) => a.position - b.position),
    [stops]
  );
  useEffect(() => {
    ordered.forEach((stop) => {
      if (
        (typeof stop.latitude !== 'number' || typeof stop.longitude !== 'number') &&
        !attemptedGeocodingRef.current.has(stop.id)
      ) {
        attemptedGeocodingRef.current.add(stop.id);
        void geocodeCity(stop.name).then((coordinates) => {
          if (coordinates) {
            setGeocodedByStop((current) => ({ ...current, [stop.id]: coordinates }));
          }
        });
      }
    });
  }, [ordered]);

  const geoStops = useMemo(
    () =>
      ordered
        .map((stop) => {
          const fallback = geocodedByStop[stop.id];
          return {
            ...stop,
            latitude:
              typeof stop.latitude === 'number' ? stop.latitude : fallback?.latitude,
            longitude:
              typeof stop.longitude === 'number' ? stop.longitude : fallback?.longitude,
          };
        })
        .filter(
          (stop): stop is TripStop & { latitude: number; longitude: number } =>
            typeof stop.latitude === 'number' &&
            typeof stop.longitude === 'number'
        ),
    [ordered, geocodedByStop]
  );

  useEffect(() => {
    if (!mapContainerRef.current || geoStops.length === 0) {
      mapInstanceRef.current?.remove();
      mapInstanceRef.current = null;
      return;
    }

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

    const routeColor = `rgb(${getComputedStyle(document.documentElement)
      .getPropertyValue('--color-text-secondary')
      .trim()})`;

    for (let i = 0; i < geoStops.length - 1; i++) {
      const from = geoStops[i];
      const to = geoStops[i + 1];
      const mode = from.travelModeToNext ?? 'car';

      L.polyline(
        [
          [from.latitude, from.longitude],
          [to.latitude, to.longitude],
        ],
        {
          color: routeColor,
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
        html: `<div class="tripsplit-marker__badge">${index + 1}</div>`,
        iconSize: [28, 28],
        iconAnchor: [14, 14],
      });

      const popup = document.createElement('div');
      popup.style.minWidth = '140px';

      const name = document.createElement('strong');
      name.textContent = stop.name;
      popup.append(name, document.createElement('br'));

      const type = document.createElement('span');
      type.className = 'tripsplit-popup__type';
      type.textContent = stop.stopType.toUpperCase();
      popup.append(type);

      if (stop.notes) {
        const notes = document.createElement('p');
        notes.style.margin = '4px 0 0';
        notes.style.fontSize = '11px';
        notes.textContent = stop.notes;
        popup.append(notes);
      }

      L.marker([stop.latitude, stop.longitude], { icon: markerIcon })
        .bindPopup(popup)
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
  }, [geoStops, theme]);

  if (geoStops.length === 0) {
    return (
      <div className="flex flex-col items-center justify-center rounded-2xl border border-separator bg-surface-secondary p-6 text-center h-64">
        <MapPin className="h-7 w-7 text-text-secondary mb-2" />
        <p className="text-sm font-medium text-text-primary">
          Schematic Route Preview
        </p>
        <p className="text-xs text-text-secondary mt-1 max-w-xs">
          Coordinates could not be resolved automatically. Add manual values in Advanced coordinates if needed.
        </p>
        <div className="mt-4 flex flex-wrap items-center justify-center gap-2">
          {ordered.map((stop, idx) => (
            <React.Fragment key={stop.id}>
              <Badge variant="neutral">
                {idx + 1}. {stop.name}
              </Badge>
              {idx < ordered.length - 1 && (
                <span className="text-xs text-text-secondary">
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
    <div className="relative overflow-hidden rounded-2xl border border-separator">
      <div ref={mapContainerRef} className="h-72 sm:h-80 w-full bg-surface-secondary" />
      {tileError && (
        <div className="absolute bottom-3 left-3 right-3 z-20 flex items-center gap-2 rounded-xl bg-surface px-3 py-2 text-xs text-warning border border-warning/30 shadow-card">
          <WifiOff className="h-4 w-4 shrink-0" />
          <span>Map tiles unavailable offline — route markers and itinerary remain fully functional.</span>
        </div>
      )}
    </div>
  );
}
