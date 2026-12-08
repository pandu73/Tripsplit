import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { ArrowLeft } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { tripService } from '@/services/tripService';
import { geocodeCity } from '@/lib/geocoding';
import { rupeesToPaise } from '@/lib/finance';
import { getErrorMessage } from '@/lib/errors';
import { isCurrencyCode } from '@/lib/domainGuards';
import type { CurrencyCode } from '@/types/domain';
import { AppShell } from '@/components/layout/AppShell';
import { Button, Card, Input, Select } from '@/components/ui/primitives';

export function CreateTripPage() {
  const { user } = useAuth();
  const navigate = useNavigate();

  const [name, setName] = useState('');
  const [origin, setOrigin] = useState('');
  const [destination, setDestination] = useState('');
  const [startDate, setStartDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [endDate, setEndDate] = useState(() => {
    const d = new Date();
    d.setDate(d.getDate() + 5);
    return d.toISOString().slice(0, 10);
  });
  const [currency, setCurrency] = useState<CurrencyCode>('INR');
  const [budgetStr, setBudgetStr] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    if (endDate < startDate) {
      setError('End date cannot be earlier than start date.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      const [originCoordinates, destinationCoordinates] = await Promise.all([
        geocodeCity(origin.trim()),
        geocodeCity(destination.trim()),
      ]);
      const tripId = await tripService.createTrip(
        {
          name: name.trim(),
          origin: origin.trim(),
          destination: destination.trim(),
          originCoordinates,
          destinationCoordinates,
          startDate,
          endDate,
          baseCurrency: currency,
          overallBudgetPaise: budgetStr ? rupeesToPaise(budgetStr) : null,
        },
        user
      );
      navigate(`/trips/${tripId}`);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Failed to create trip'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-xl space-y-5">
        <button
          onClick={() => navigate(-1)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-text-secondary hover:text-primary"
        >
          <ArrowLeft className="h-3.5 w-3.5" /> Back
        </button>

        <Card className="p-6 sm:p-8">
          <h1 className="text-xl font-bold text-text-primary">
            Create a New Group Trip
          </h1>
          <p className="text-xs text-text-secondary mt-1">
            You will automatically become Trip Admin and receive a shareable join code.
          </p>

          {error && (
            <div className="mt-4 rounded-xl bg-error/10 p-3 text-xs text-error">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="mt-6 space-y-4">
            <div>
              <label htmlFor="trip-name" className="block text-xs font-medium text-text-secondary mb-1">
                Trip Name *
              </label>
              <Input
                id="trip-name"
                required
                placeholder="e.g. Rajasthan Winter Roadtrip"
                value={name}
                onChange={(e) => setName(e.target.value)}
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="origin-city" className="block text-xs font-medium text-text-secondary mb-1">
                  Origin City *
                </label>
                <Input
                  id="origin-city"
                  required
                  placeholder="Delhi"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="destination-city" className="block text-xs font-medium text-text-secondary mb-1">
                  Final Destination *
                </label>
                <Input
                  id="destination-city"
                  required
                  placeholder="Udaipur"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="start-date" className="block text-xs font-medium text-text-secondary mb-1">
                  Start Date *
                </label>
                <Input
                  id="start-date"
                  required
                  type="date"
                  value={startDate}
                  onChange={(e) => setStartDate(e.target.value)}
                />
              </div>
              <div>
                <label htmlFor="end-date" className="block text-xs font-medium text-text-secondary mb-1">
                  End Date *
                </label>
                <Input
                  id="end-date"
                  required
                  type="date"
                  value={endDate}
                  onChange={(e) => setEndDate(e.target.value)}
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label htmlFor="trip-currency" className="block text-xs font-medium text-text-secondary mb-1">
                  Base Currency
                </label>
                <Select
                  id="trip-currency"
                  value={currency}
                  onChange={(e) => {
                    if (isCurrencyCode(e.target.value)) setCurrency(e.target.value);
                  }}
                >
                  <option value="INR">INR (₹)</option>
                  <option value="USD">USD ($)</option>
                  <option value="EUR">EUR (€)</option>
                  <option value="GBP">GBP (£)</option>
                  <option value="AED">AED (د.إ)</option>
                  <option value="SGD">SGD (S$)</option>
                </Select>
              </div>
              <div>
                <label htmlFor="trip-budget" className="block text-xs font-medium text-text-secondary mb-1">
                  Overall Budget (optional)
                </label>
                <Input
                  id="trip-budget"
                  type="number"
                  min="0"
                  placeholder="25000"
                  value={budgetStr}
                  onChange={(e) => setBudgetStr(e.target.value)}
                />
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-3">
              <Button type="button" variant="secondary" onClick={() => navigate('/dashboard')}>
                Cancel
              </Button>
              <Button type="submit" disabled={saving}>
                {saving ? 'Creating...' : 'Create Trip & Open Workspace'}
              </Button>
            </div>
          </form>
        </Card>
      </div>
    </AppShell>
  );
}
