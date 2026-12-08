import React, { useState } from 'react';
import {
  DndContext,
  closestCenter,
  PointerSensor,
  KeyboardSensor,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core';
import {
  SortableContext,
  sortableKeyboardCoordinates,
  useSortable,
  verticalListSortingStrategy,
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';
import {
  Bike,
  Bus,
  Car,
  Clock,
  Compass,
  Footprints,
  GripVertical,
  Plane,
  Plus,
  Train,
  Trash2,
  Utensils,
} from 'lucide-react';
import type { TravelMode, TripBundle, TripStop } from '@/types/domain';
import {
  ALLOWED_TRAVEL_MODES,
  estimateDistanceKm,
  TRAVEL_MODE_META,
} from '@/lib/finance';
import { geocodeCity } from '@/lib/geocoding';
import { isTravelMode } from '@/lib/domainGuards';
import { Badge, Button, Card, Input, Modal, Select } from '@/components/ui/primitives';
import { RouteMap } from '@/components/maps/RouteMap';

function getSaveErrorMessage(error: unknown): string {
  if (
    typeof error === 'object' &&
    error !== null &&
    'message' in error &&
    typeof error.message === 'string'
  ) {
    return error.message;
  }
  return 'Failed to add stop. Please try again.';
}

const MODE_ICONS: Record<TravelMode, React.ReactNode> = {
  car: <Car className="h-3.5 w-3.5" />,
  bus: <Bus className="h-3.5 w-3.5" />,
  train: <Train className="h-3.5 w-3.5" />,
  flight: <Plane className="h-3.5 w-3.5" />,
  bike: <Bike className="h-3.5 w-3.5" />,
  walking: <Footprints className="h-3.5 w-3.5" />,
};

interface SortableStopCardProps {
  stop: TripStop;
  nextStop?: TripStop;
  index: number;
  total: number;
  onChangeMode: (stopId: string, mode: TravelMode) => void;
  onInsertAfter: (index: number) => void;
  onDelete: (stopId: string) => void;
}

function SortableStopCard({
  stop,
  nextStop,
  index,
  total,
  onChangeMode,
  onInsertAfter,
  onDelete,
}: SortableStopCardProps) {
  const { attributes, listeners, setNodeRef, transform, transition, isDragging } =
    useSortable({ id: stop.id });

  const style = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0.65 : 1,
  };

  const distKm = nextStop
    ? estimateDistanceKm(stop.latitude, stop.longitude, nextStop.latitude, nextStop.longitude)
    : null;
  const mode = stop.travelModeToNext ?? 'car';
  const estHours =
    distKm != null
      ? Math.max(0.5, Math.round((distKm / TRAVEL_MODE_META[mode].avgSpeedKmh) * 10) / 10)
      : null;

  return (
    <div ref={setNodeRef} style={style}>
      <Card className="p-4">
        <div className="flex items-start gap-3">
          <button
            type="button"
            {...attributes}
            {...listeners}
            aria-label={`Drag to reorder ${stop.name}`}
            className="mt-1 cursor-grab rounded-lg p-1 text-text-secondary hover:bg-surface-secondary active:cursor-grabbing"
          >
            <GripVertical className="h-4 w-4" />
          </button>

          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-text-primary text-xs font-bold text-background">
            {index + 1}
          </div>

          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <h4 className="font-semibold text-text-primary">{stop.name}</h4>
                <Badge
                  variant={
                    stop.stopType === 'origin'
                      ? 'success'
                      : stop.stopType === 'destination'
                      ? 'warning'
                      : 'neutral'
                  }
                >
                  {stop.stopType}
                </Badge>
              </div>
              {total > 2 && (
                <button
                  type="button"
                  onClick={() => onDelete(stop.id)}
                  aria-label={`Remove ${stop.name}`}
                  className="rounded-lg p-1.5 text-text-secondary hover:bg-error/10 hover:text-error"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {stop.durationHours != null && (
              <p className="mt-1 inline-flex items-center gap-1 text-xs text-text-secondary">
                <Clock className="h-3 w-3" /> Planned stay: {stop.durationHours} hrs
              </p>
            )}

            {stop.notes && (
              <p className="mt-1.5 text-xs text-text-secondary">{stop.notes}</p>
            )}

            {((stop.suggestedPlaces && stop.suggestedPlaces.length > 0) ||
              (stop.suggestedFood && stop.suggestedFood.length > 0)) && (
              <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 gap-2 rounded-xl bg-surface-secondary p-2.5 border border-separator">
                {stop.suggestedPlaces && stop.suggestedPlaces.length > 0 && (
                  <div>
                    <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-text-secondary">
                      <Compass className="h-3 w-3" /> Places to Visit
                    </p>
                    <p className="mt-0.5 text-xs text-text-secondary">
                      {stop.suggestedPlaces.join(' · ')}
                    </p>
                  </div>
                )}
                {stop.suggestedFood && stop.suggestedFood.length > 0 && (
                  <div>
                    <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-wider text-warning">
                      <Utensils className="h-3 w-3" /> Local Food
                    </p>
                    <p className="mt-0.5 text-xs text-text-secondary">
                      {stop.suggestedFood.join(' · ')}
                    </p>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      </Card>

      {index < total - 1 && (
        <div className="ml-8 my-2 flex flex-wrap items-center gap-2 border-l-2 border-dashed border-separator pl-5 py-1.5">
          <div className="flex items-center gap-1.5 rounded-xl bg-surface-secondary px-2.5 py-1 text-xs font-medium text-text-primary">
            {MODE_ICONS[mode]}
            <select
              value={mode}
              onChange={(e) => {
                if (isTravelMode(e.target.value)) {
                  onChangeMode(stop.id, e.target.value);
                }
              }}
              aria-label={`Travel mode from ${stop.name}`}
              className="bg-transparent text-xs font-medium focus:outline-none cursor-pointer"
            >
              {ALLOWED_TRAVEL_MODES.map((m) => (
                <option key={m} value={m} className="bg-surface-secondary text-text-primary">
                  {TRAVEL_MODE_META[m].label}
                </option>
              ))}
            </select>
          </div>
          {distKm != null && estHours != null && (
            <span className="text-[11px] text-text-secondary">
              ~{distKm} km · ~{estHours} hrs
            </span>
          )}
          <button
            type="button"
            onClick={() => onInsertAfter(index + 1)}
            className="ml-auto inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-primary hover:bg-primary/10"
          >
            <Plus className="h-3 w-3" /> Insert Stop Here
          </button>
        </div>
      )}
    </div>
  );
}

interface RoutePlannerProps {
  bundle: TripBundle;
  onInsertStop: (
    stop: Omit<TripStop, 'id' | 'tripId' | 'position' | 'stopType' | 'version'>,
    insertIndex: number
  ) => Promise<void>;
  onReorderStops: (fromIndex: number, toIndex: number) => Promise<void>;
  onChangeTravelMode: (stopId: string, mode: TravelMode) => Promise<void>;
  onDeleteStop: (stopId: string) => Promise<void>;
}

export function RoutePlanner({
  bundle,
  onInsertStop,
  onReorderStops,
  onChangeTravelMode,
  onDeleteStop,
}: RoutePlannerProps) {
  const ordered = [...bundle.stops].sort((a, b) => a.position - b.position);
  const [modalOpen, setModalOpen] = useState(false);
  const [insertIndex, setInsertIndex] = useState(ordered.length);
  const [name, setName] = useState('');
  const [lat, setLat] = useState('');
  const [lng, setLng] = useState('');
  const [duration, setDuration] = useState('');
  const [mode, setMode] = useState<TravelMode>('car');
  const [notes, setNotes] = useState('');
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const sensors = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 6 } }),
    useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
  );

  const handleDragEnd = async (event: DragEndEvent) => {
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = ordered.findIndex((s) => s.id === active.id);
    const newIndex = ordered.findIndex((s) => s.id === over.id);
    if (oldIndex !== -1 && newIndex !== -1) {
      await onReorderStops(oldIndex, newIndex);
    }
  };

  const openInsertModal = (idx: number) => {
    setInsertIndex(idx);
    setName('');
    setLat('');
    setLng('');
    setDuration('');
    setNotes('');
    setMode('car');
    setSaveError(null);
    setModalOpen(true);
  };

  const handleSaveStop = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    setSaveError(null);
    try {
      let latitude = lat.trim() ? Number(lat) : null;
      let longitude = lng.trim() ? Number(lng) : null;
      const hasValidLatitude =
        latitude !== null && Number.isFinite(latitude) && latitude >= -90 && latitude <= 90;
      const hasValidLongitude =
        longitude !== null && Number.isFinite(longitude) && longitude >= -180 && longitude <= 180;
      if (!hasValidLatitude || !hasValidLongitude) {
        const coordinates = await geocodeCity(name.trim());
        if (!hasValidLatitude) latitude = coordinates?.latitude ?? null;
        if (!hasValidLongitude) longitude = coordinates?.longitude ?? null;
      }
      await onInsertStop(
        {
          name: name.trim(),
          latitude,
          longitude,
          durationHours: duration ? Number(duration) : null,
          travelModeToNext: mode,
          notes: notes.trim() || null,
        },
        insertIndex
      );
      setModalOpen(false);
    } catch (error) {
      setSaveError(getSaveErrorMessage(error));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-lg font-semibold text-text-primary">
            Multi-Stop Route Planner
          </h3>
          <p className="text-xs text-text-secondary">
            Drag handles to reorder stops, insert intermediate cities, or switch travel modes per leg.
          </p>
        </div>
        <Button onClick={() => openInsertModal(Math.max(1, ordered.length - 1))}>
          <Plus className="h-4 w-4" /> Add Stop
        </Button>
      </div>

      <RouteMap stops={ordered} />

      <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <SortableContext items={ordered.map((s) => s.id)} strategy={verticalListSortingStrategy}>
          <div className="space-y-1">
            {ordered.map((stop, idx) => (
              <SortableStopCard
                key={stop.id}
                stop={stop}
                nextStop={ordered[idx + 1]}
                index={idx}
                total={ordered.length}
                onChangeMode={onChangeTravelMode}
                onInsertAfter={openInsertModal}
                onDelete={onDeleteStop}
              />
            ))}
          </div>
        </SortableContext>
      </DndContext>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title="Add Route Stop"
        subtitle={`Inserting at stop position #${insertIndex + 1}`}
      >
        <form onSubmit={handleSaveStop} className="space-y-4">
          <div>
            <label htmlFor="route-stop-name" className="block text-xs font-medium text-text-secondary mb-1">
              Stop / City Name *
            </label>
            <Input
              id="route-stop-name"
              required
              placeholder="e.g. Ajmer"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </div>

          <details className="rounded-xl border border-separator px-3 py-2">
            <summary className="cursor-pointer text-xs font-medium text-text-secondary">
              Advanced coordinates (optional)
            </summary>
            <div className="mt-3 grid grid-cols-2 gap-3">
              <div>
                <label htmlFor="route-stop-latitude" className="block text-xs font-medium text-text-secondary mb-1">
                  Latitude
                </label>
                <Input
                  id="route-stop-latitude"
                  type="number"
                  step="any"
                  placeholder="26.4499"
                  value={lat}
                  onChange={(e) => setLat(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="route-stop-longitude" className="block text-xs font-medium text-text-secondary mb-1">
                  Longitude
                </label>
                <Input
                  id="route-stop-longitude"
                  type="number"
                  step="any"
                  placeholder="74.6399"
                  value={lng}
                  onChange={(e) => setLng(e.target.value)}
                />
              </div>
            </div>
          </details>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label htmlFor="route-travel-mode" className="block text-xs font-medium text-text-secondary mb-1">
                Travel Mode to Next Stop
              </label>
              <Select
                id="route-travel-mode"
                value={mode}
                onChange={(e) => {
                  if (isTravelMode(e.target.value)) setMode(e.target.value);
                }}
              >
                {ALLOWED_TRAVEL_MODES.map((m) => (
                  <option key={m} value={m}>
                    {TRAVEL_MODE_META[m].label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label htmlFor="route-stop-duration" className="block text-xs font-medium text-text-secondary mb-1">
                Planned Stay (hours)
              </label>
              <Input
                id="route-stop-duration"
                type="number"
                step="0.5"
                min="0"
                placeholder="4.5"
                value={duration}
                onChange={(e) => setDuration(e.target.value)}
              />
            </div>
          </div>

          <div>
            <label htmlFor="route-stop-notes" className="block text-xs font-medium text-text-secondary mb-1">
              Notes
            </label>
            <Input
              id="route-stop-notes"
              placeholder="Hotel check-in, train number, or lunch stop notes..."
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
            />
          </div>

          {saveError && (
            <p role="alert" className="rounded-xl bg-error/10 p-3 text-xs text-error">
              {saveError}
            </p>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" disabled={saving}>
              {saving ? 'Saving...' : 'Save Stop'}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
