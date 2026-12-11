import { CalendarClock, Trash2 } from 'lucide-react';
import type { WorkflowSchedule } from '../types/workflow';

interface SchedulesViewProps {
  schedules: WorkflowSchedule[];
  onDelete: (schedulerId: string) => void;
}

export function SchedulesView({ schedules, onDelete }: SchedulesViewProps) {
  return (
    <div className="h-full overflow-y-auto bg-[#0b0f17] p-3 sm:p-6">
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="flex items-center gap-2">
          <CalendarClock className="h-4 w-4 text-indigo-400" />
          <h2 className="text-sm font-semibold text-slate-100">
            Cron Schedules ({schedules.length})
          </h2>
        </div>

        {schedules.length === 0 ? (
          <div className="rounded-xl border border-slate-800 bg-[#111827] p-8 text-center text-xs text-slate-500">
            No cron schedules for this workflow. Click &ldquo;Run&rdquo;
            and enter a cron expression (e.g. <code>*/5 * * * *</code>) to
            create one.
          </div>
        ) : (
          <div className="space-y-3">
            {schedules.map((sch) => (
              <div
                key={sch.id}
                className="flex flex-col gap-3 rounded-xl border border-slate-800 bg-[#111827] p-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div>
                  <div className="flex items-center gap-2">
                    <code className="rounded bg-[#0b0f17] px-2 py-0.5 text-xs font-semibold text-cyan-300">
                      {sch.cron}
                    </code>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-medium ${
                        sch.active
                          ? 'bg-emerald-500/15 text-emerald-400'
                          : 'bg-slate-700 text-slate-400'
                      }`}
                    >
                      {sch.active ? 'active' : 'inactive'}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-slate-400">
                    Scheduler ID: {sch.schedulerId}
                  </p>
                </div>

                {sch.active && (
                  <button
                    onClick={() => onDelete(sch.schedulerId)}
                    className="flex items-center gap-1 rounded-md border border-rose-500/40 bg-rose-500/10 px-2.5 py-1.5 text-xs text-rose-400 hover:bg-rose-500/20"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    Remove
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

