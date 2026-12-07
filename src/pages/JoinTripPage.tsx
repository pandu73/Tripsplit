import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { Ticket } from 'lucide-react';
import { useAuth } from '@/contexts/AuthContext';
import { tripService } from '@/services/tripService';
import { AppShell } from '@/components/layout/AppShell';
import { Button, Card } from '@/components/ui/primitives';

export function JoinTripPage() {
  const { code } = useParams<{ code: string }>();
  const { user, enterDemoMode } = useAuth();
  const navigate = useNavigate();
  const [error, setError] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);

  const attemptJoin = async () => {
    if (!code) return;
    let activeUser = user;
    if (!activeUser) {
      enterDemoMode();
      activeUser = {
        id: 'demo-user-guest',
        email: 'guest.demo@tripsplit.example',
        displayName: 'Guest Traveler',
      };
    }
    setJoining(true);
    setError(null);
    try {
      const tripId = await tripService.joinTripByCode(code, activeUser);
      navigate(`/trips/${tripId}`);
    } catch (err: any) {
      setError(err?.message ?? 'Invalid invitation link');
    } finally {
      setJoining(false);
    }
  };

  useEffect(() => {
    if (user && code) {
      attemptJoin();
    }
  }, [user, code]);

  return (
    <AppShell>
      <div className="mx-auto max-w-md py-12">
        <Card className="p-6 text-center space-y-4">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-indigo-500/15 text-indigo-500">
            <Ticket className="h-6 w-6" />
          </div>
          <h1 className="text-lg font-bold text-slate-900 dark:text-white">
            Trip Invitation: <span className="font-mono text-indigo-500">{code}</span>
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            Your exact join timestamp will be recorded so you are not automatically charged for earlier trip expenses.
          </p>
          {error && (
            <p className="rounded-xl bg-rose-500/10 p-3 text-xs text-rose-500">{error}</p>
          )}
          <Button className="w-full" onClick={attemptJoin} disabled={joining}>
            {joining ? 'Joining Trip...' : 'Accept & Join Trip'}
          </Button>
        </Card>
      </div>
    </AppShell>
  );
}
