import { beforeEach, describe, it, vi } from 'vitest';
import assert from 'node:assert/strict';
import type { TripStop } from '../src/types/domain';

const supabaseMocks = vi.hoisted(() => ({
  from: vi.fn(),
  delete: vi.fn(),
  eq: vi.fn(),
  stopInsert: vi.fn(),
  activityInsert: vi.fn(),
}));

vi.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: { from: supabaseMocks.from },
}));

import { tripService } from '../src/services/tripService';

describe('tripService.saveStops', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    supabaseMocks.eq.mockResolvedValue({ error: null });
    supabaseMocks.delete.mockReturnValue({ eq: supabaseMocks.eq });
    supabaseMocks.stopInsert.mockResolvedValue({ error: null });
    supabaseMocks.activityInsert.mockResolvedValue({ error: null });
    supabaseMocks.from.mockImplementation((table: string) =>
      table === 'trip_stops'
        ? { delete: supabaseMocks.delete, insert: supabaseMocks.stopInsert }
        : { insert: supabaseMocks.activityInsert }
    );
  });

  it('lets PostgreSQL generate IDs for newly added stops in a bulk insert', async () => {
    const persistedId = 'c4b8db9e-d8a6-4b52-9f55-a3c12ba7cacf';
    const stops: TripStop[] = [
      {
        id: persistedId,
        tripId: 'trip-1',
        position: 0,
        name: 'Delhi',
        stopType: 'origin',
        version: 1,
      },
      {
        id: 'stop-local-id',
        tripId: 'trip-1',
        position: 1,
        name: 'Ajmer',
        stopType: 'intermediate',
        version: 1,
      },
    ];

    await tripService.saveStops('trip-1', stops, 'Admin', 'Added Ajmer', 'user-1');

    const [rows, options] = supabaseMocks.stopInsert.mock.calls[0];
    assert.equal(rows[0].id, persistedId);
    assert.equal('id' in rows[1], false);
    assert.deepEqual(options, { defaultToNull: false });
  });
});
