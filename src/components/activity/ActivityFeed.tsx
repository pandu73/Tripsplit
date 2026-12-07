import React from 'react';
import {
  Activity,
  CheckCircle2,
  MapPin,
  Receipt,
  UserMinus,
  UserPlus,
  Flag,
} from 'lucide-react';
import type { ActivityLog } from '@/types/domain';
import { Card } from '@/components/ui/primitives';

function iconFor(actionType: string) {
  switch (actionType) {
    case 'expense_added':
      return <Receipt className="h-3.5 w-3.5 text-indigo-400" />;
    case 'member_joined':
      return <UserPlus className="h-3.5 w-3.5 text-emerald-400" />;
    case 'member_left':
      return <UserMinus className="h-3.5 w-3.5 text-amber-400" />;
    case 'stop_inserted':
    case 'route_updated':
      return <MapPin className="h-3.5 w-3.5 text-blue-400" />;
    case 'settlement_confirmed':
      return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400" />;
    case 'trip_closed':
      return <Flag className="h-3.5 w-3.5 text-orange-400" />;
    default:
      return <Activity className="h-3.5 w-3.5 text-slate-400" />;
  }
}

export function ActivityFeed({ activities }: { activities: ActivityLog[] }) {
  return (
    <Card className="p-5">
      <h4 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
        Trip Activity Timeline
      </h4>
      <div className="space-y-3">
        {activities.map((a) => (
          <div key={a.id} className="flex items-start gap-3">
            <div className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
              {iconFor(a.actionType)}
            </div>
            <div className="min-w-0 flex-1">
              <p className="text-xs font-medium text-slate-800 dark:text-slate-200">
                {a.summary}
              </p>
              <p className="text-[11px] text-slate-500 mt-0.5">
                {new Date(a.createdAt).toLocaleString('en-IN', {
                  dateStyle: 'medium',
                  timeStyle: 'short',
                })}
              </p>
            </div>
          </div>
        ))}
      </div>
    </Card>
  );
}
