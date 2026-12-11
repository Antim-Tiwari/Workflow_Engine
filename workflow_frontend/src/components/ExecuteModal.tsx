import { useState } from 'react';
import { Play, X } from 'lucide-react';
import type { ExecuteWorkflowPayload } from '../types/workflow';

interface ExecuteModalProps {
  workflowName: string;
  isSubmitting: boolean;
  onExecute: (payload: ExecuteWorkflowPayload) => Promise<void>;
  onClose: () => void;
}

export function ExecuteModal({
  workflowName,
  isSubmitting,
  onExecute,
  onClose,
}: ExecuteModalProps) {
  const [delayMs, setDelayMs] = useState('');
  const [cron, setCron] = useState('');
  const [idempotencyKey] = useState(() => crypto.randomUUID());
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    try {
      await onExecute({
        delayMs: delayMs.trim() ? Number(delayMs) : undefined,
        cron: cron.trim() || undefined,
        idempotencyKey,
      });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Execution failed');
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 p-4 backdrop-blur-xs">
      <div className="w-full max-w-lg rounded-xl border border-slate-800 bg-[#111827] shadow-2xl">
        <div className="flex items-center justify-between border-b border-slate-800 px-5 py-3.5">
          <div>
            <h3 className="text-sm font-semibold text-slate-100">
              Run Pipeline
            </h3>
            <p className="text-xs text-slate-400">{workflowName}</p>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5 text-xs">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block font-medium text-slate-300">
                Delay (ms, optional)
              </label>
              <input
                type="number"
                min={0}
                placeholder="e.g. 5000"
                value={delayMs}
                onChange={(e) => setDelayMs(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-[#0b0f17] px-2.5 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-300">
                Cron (optional)
              </label>
              <input
                type="text"
                placeholder="e.g. */5 * * * *"
                value={cron}
                onChange={(e) => setCron(e.target.value)}
                className="w-full rounded-md border border-slate-700 bg-[#0b0f17] px-2.5 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </div>

          {error && (
            <div className="rounded-md bg-rose-500/15 px-3 py-2 text-rose-400">
              {error}
            </div>
          )}

          <div className="flex justify-end gap-2 pt-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-md border border-slate-700 px-3.5 py-1.5 font-medium text-slate-300 hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSubmitting}
              className="flex items-center gap-1.5 rounded-md bg-indigo-600 px-4 py-1.5 font-semibold text-white hover:bg-indigo-500 disabled:opacity-50"
            >
              <Play className="h-3.5 w-3.5" />
              {isSubmitting ? 'Starting...' : 'Run Pipeline'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

