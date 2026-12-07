import type { StopType, TravelMode, TripStop } from '@/types/domain';

export const ALLOWED_TRAVEL_MODES: readonly TravelMode[] = [
  'car',
  'bus',
  'train',
  'flight',
  'bike',
  'walking',
] as const;

export const TRAVEL_MODE_META: Record<
  TravelMode,
  { label: string; avgSpeedKmh: number; color: string }
> = {
  car: { label: 'Car / Cab', avgSpeedKmh: 55, color: '#3B82F6' },
  bus: { label: 'Bus', avgSpeedKmh: 45, color: '#F97316' },
  train: { label: 'Train', avgSpeedKmh: 65, color: '#6366F1' },
  flight: { label: 'Flight', avgSpeedKmh: 650, color: '#06B6D4' },
  bike: { label: 'Bike / Two-wheeler', avgSpeedKmh: 40, color: '#10B981' },
  walking: { label: 'Walking', avgSpeedKmh: 5, color: '#A855F7' },
};

export class ConcurrencyConflictError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'ConcurrencyConflictError';
  }
}

function normalizeStopOrder(stops: TripStop[]): TripStop[] {
  return stops.map((stop, idx) => {
    let stopType: StopType = 'intermediate';
    if (idx === 0) stopType = 'origin';
    else if (idx === stops.length - 1) stopType = 'destination';

    return {
      ...stop,
      position: idx,
      stopType,
      travelModeToNext:
        idx === stops.length - 1 ? null : stop.travelModeToNext ?? 'car',
    };
  });
}

/**
 * Inserts a new stop at a specific index (e.g. between Jaipur and Pushkar)
 * and re-normalizes positions, stopTypes, and travel modes cleanly.
 */
export function insertStopAt(
  currentStops: TripStop[],
  newStop: Omit<TripStop, 'position' | 'stopType' | 'version'>,
  insertIndex: number,
  expectedMaxVersion?: number
): TripStop[] {
  const ordered = [...currentStops].sort((a, b) => a.position - b.position);
  const currentVersion = ordered.reduce((max, s) => Math.max(max, s.version), 0);

  if (expectedMaxVersion !== undefined && expectedMaxVersion !== currentVersion) {
    throw new ConcurrencyConflictError(
      `Route was modified by another member (expected version ${expectedMaxVersion}, current ${currentVersion}). Please refresh and retry.`
    );
  }

  const clampedIdx = Math.max(0, Math.min(insertIndex, ordered.length));
  const nextVersion = currentVersion + 1;

  const inserted: TripStop = {
    ...newStop,
    position: clampedIdx,
    stopType: 'intermediate',
    travelModeToNext: newStop.travelModeToNext ?? 'car',
    version: nextVersion,
  };

  const next = [...ordered];
  next.splice(clampedIdx, 0, inserted);

  return normalizeStopOrder(next).map((s) => ({ ...s, version: nextVersion }));
}

/**
 * Reorders stops (e.g. from drag-and-drop) with optimistic concurrency control.
 */
export function reorderStops(
  currentStops: TripStop[],
  fromIndex: number,
  toIndex: number,
  expectedMaxVersion?: number
): TripStop[] {
  const ordered = [...currentStops].sort((a, b) => a.position - b.position);
  const currentVersion = ordered.reduce((max, s) => Math.max(max, s.version), 0);

  if (expectedMaxVersion !== undefined && expectedMaxVersion !== currentVersion) {
    throw new ConcurrencyConflictError(
      `Concurrent route edit detected (expected version ${expectedMaxVersion}, found ${currentVersion}).`
    );
  }

  if (
    fromIndex < 0 ||
    fromIndex >= ordered.length ||
    toIndex < 0 ||
    toIndex >= ordered.length
  ) {
    throw new Error(`Invalid reorder indices: from=${fromIndex}, to=${toIndex}`);
  }

  const next = [...ordered];
  const [moved] = next.splice(fromIndex, 1);
  next.splice(toIndex, 0, moved);
  const nextVersion = currentVersion + 1;

  return normalizeStopOrder(next).map((s) => ({ ...s, version: nextVersion }));
}

/**
 * Updates the travel mode for the journey leaving `stopId` to the next stop.
 */
export function updateStopTravelMode(
  currentStops: TripStop[],
  stopId: string,
  travelMode: TravelMode,
  expectedVersion?: number
): TripStop[] {
  if (!ALLOWED_TRAVEL_MODES.includes(travelMode)) {
    throw new Error(`Unsupported travel mode: "${travelMode}"`);
  }

  const ordered = [...currentStops].sort((a, b) => a.position - b.position);
  const targetIdx = ordered.findIndex((s) => s.id === stopId);
  if (targetIdx === -1) {
    throw new Error(`Stop "${stopId}" not found.`);
  }
  if (targetIdx === ordered.length - 1) {
    throw new Error('Cannot set travel mode on the final destination stop.');
  }

  const target = ordered[targetIdx];
  if (expectedVersion !== undefined && target.version !== expectedVersion) {
    throw new ConcurrencyConflictError(
      `Stop "${target.name}" was edited concurrently (expected v${expectedVersion}, found v${target.version}).`
    );
  }

  return ordered.map((stop, idx) =>
    idx === targetIdx
      ? { ...stop, travelModeToNext: travelMode, version: stop.version + 1 }
      : stop
  );
}

/**
 * Haversine distance in kilometers between two coordinate pairs (for travel time estimates).
 */
export function estimateDistanceKm(
  lat1?: number | null,
  lon1?: number | null,
  lat2?: number | null,
  lon2?: number | null
): number | null {
  if (lat1 == null || lon1 == null || lat2 == null || lon2 == null) return null;
  const R = 6371;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}
