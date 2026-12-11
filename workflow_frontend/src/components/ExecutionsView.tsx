import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  Loader2,
  RefreshCw,
  RotateCcw,
  XCircle,
} from 'lucide-react';
import type {
  StepExecution,
  WorkflowExecution,
  WorkflowExecutionStatus,
} from '../types/workflow';

interface ExecutionsViewProps {
  executions: WorkflowExecution[];
  selectedExecution: WorkflowExecution | null;
  onSelectExecution: (executionId: number) => void;
  onRefresh: () => void;
  onRetry: (executionId: number) => void;
  onCancel: (executionId: number) => void;
}

function StatusPill({ status }: { status: WorkflowExecutionStatus }) {
  switch (status) {
    case 'completed':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 px-2 py-0.5 text-[11px] font-medium text-emerald-400">
          <CheckCircle2 className="h-3 w-3" />
          completed
        </span>
      );
    case 'running':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-sky-500/15 px-2 py-0.5 text-[11px] font-medium text-sky-400">
          <Loader2 className="h-3 w-3 animate-spin" />
          running
        </span>
      );
    case 'failed':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-rose-500/15 px-2 py-0.5 text-[11px] font-medium text-rose-400">
          <XCircle className="h-3 w-3" />
          failed
        </span>
      );
    case 'cancelled':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-zinc-500/20 px-2 py-0.5 text-[11px] font-medium text-zinc-400">
          <Ban className="h-3 w-3" />
          cancelled
        </span>
      );
    case 'skipped':
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-slate-700/60 px-2 py-0.5 text-[11px] font-medium text-slate-400">
          skipped
        </span>
      );
    default:
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 px-2 py-0.5 text-[11px] font-medium text-amber-300">
          <Clock className="h-3 w-3" />
          {status}
        </span>
      );
  }
}

function formatDuration(
  start?: string | null,
  end?: string | null,
): string | null {
  if (!start || !end) return null;
  const ms = new Date(end).getTime() - new Date(start).getTime();
  if (Number.isNaN(ms) || ms < 0) return null;
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(2)} s`;
}

function formatLabel(key: string): string {
  return key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

function FormattedValue({ value }: { value: unknown }) {
  if (value === null || value === undefined) {
    return <span className="text-slate-500">—</span>;
  }
  if (typeof value === 'boolean') {
    return (
      <span
        className={`inline-flex rounded px-1.5 py-0.5 text-[11px] font-medium ${
          value
            ? 'bg-emerald-500/15 text-emerald-300'
            : 'bg-rose-500/15 text-rose-300'
        }`}
      >
        {value ? 'true' : 'false'}
      </span>
    );
  }
  if (typeof value === 'number' || typeof value === 'string') {
    return <span className="break-all text-slate-200">{String(value)}</span>;
  }
  if (Array.isArray(value)) {
    if (value.length === 0) {
      return <span className="text-slate-500">None</span>;
    }
    if (value.every((v) => typeof v !== 'object' || v === null)) {
      return (
        <div className="flex flex-wrap gap-1">
          {value.map((item, i) => (
            <span
              key={i}
              className="rounded bg-slate-800 px-1.5 py-0.5 text-[11px] text-slate-200"
            >
              {String(item)}
            </span>
          ))}
        </div>
      );
    }
  }
  if (typeof value === 'object') {
    const entries = Object.entries(value as Record<string, unknown>);
    if (entries.length === 0) {
      return <span className="text-slate-500">Empty</span>;
    }
    return (
      <div className="space-y-1.5 rounded-lg border border-slate-800/80 bg-[#0b0f17] p-2.5">
        {entries.map(([k, v]) => (
          <div
            key={k}
            className="grid grid-cols-1 gap-1 text-xs sm:grid-cols-[140px_1fr]"
          >
            <span className="font-medium text-slate-400">{formatLabel(k)}</span>
            <div>
              <FormattedValue value={v} />
            </div>
          </div>
        ))}
      </div>
    );
  }
  return <span className="text-slate-200">{String(value)}</span>;
}

function StepFormattedResult({ stepExecution }: { stepExecution: StepExecution }) {
  const [showRaw, setShowRaw] = useState(false);
  const output = stepExecution.output;

  if (!output || Object.keys(output).length === 0) {
    return (
      <div className="rounded-lg border border-slate-800 bg-[#0b0f17] p-4 text-xs text-slate-500">
        {stepExecution.status === 'skipped'
          ? 'This step was skipped.'
          : stepExecution.status === 'pending' || stepExecution.status === 'running'
            ? 'Waiting for step result...'
            : 'No output returned by this step.'}
      </div>
    );
  }

  // Order common summary fields first, then remaining fields
  const priorityKeys = [
    'message',
    'statusCode',
    'matched',
    'to',
    'from',
    'subject',
    'delayMs',
    'data',
  ];
  const hiddenKeys = new Set(['success']);
  const entries = Object.entries(output)
    .filter(([k]) => !hiddenKeys.has(k))
    .sort(([a], [b]) => {
      const ia = priorityKeys.indexOf(a);
      const ib = priorityKeys.indexOf(b);
      if (ia !== -1 && ib !== -1) return ia - ib;
      if (ia !== -1) return -1;
      if (ib !== -1) return 1;
      return a.localeCompare(b);
    });

  return (
    <div className="space-y-3">
      <div className="divide-y divide-slate-800/80 rounded-lg border border-slate-800 bg-[#0b0f17]">
        {entries.map(([key, val]) => (
          <div
            key={key}
            className="grid grid-cols-1 gap-1.5 px-3.5 py-2.5 text-xs sm:grid-cols-[160px_1fr]"
          >
            <span className="font-medium text-slate-400">
              {formatLabel(key)}
            </span>
            <div className="min-w-0">
              <FormattedValue value={val} />
            </div>
          </div>
        ))}
      </div>

      <div>
        <button
          type="button"
          onClick={() => setShowRaw((prev) => !prev)}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-slate-200"
        >
          {showRaw ? (
            <ChevronDown className="h-3.5 w-3.5" />
          ) : (
            <ChevronRight className="h-3.5 w-3.5" />
          )}
          {showRaw ? 'Hide Raw JSON' : 'View Raw JSON'}
        </button>
        {showRaw && (
          <pre className="mt-2 max-h-64 overflow-auto rounded-lg border border-slate-800 bg-[#0b0f17] p-3 font-mono text-[11px] text-emerald-300/90">
            {JSON.stringify(output, null, 2)}
          </pre>
        )}
      </div>
    </div>
  );
}

export function ExecutionsView({
  executions,
  selectedExecution,
  onSelectExecution,
  onRefresh,
  onRetry,
  onCancel,
}: ExecutionsViewProps) {
  const stepExecutions = selectedExecution?.stepExecutions ?? [];
  const [selectedStepExecId, setSelectedStepExecId] = useState<number | null>(
    null,
  );
  const [mobileShowDetail, setMobileShowDetail] = useState(false);

  // Auto-select the first step whenever the selected execution changes
  useEffect(() => {
    if (!selectedExecution) {
      setSelectedStepExecId(null);
      return;
    }
    const list = selectedExecution.stepExecutions ?? [];
    if (list.length === 0) {
      setSelectedStepExecId(null);
      return;
    }
    setSelectedStepExecId((prev) =>
      list.some((se) => se.id === prev) ? prev : list[0].id,
    );
  }, [selectedExecution]);

  const activeStepExec =
    stepExecutions.find((se) => se.id === selectedStepExecId) ??
    stepExecutions[0] ??
    null;

  return (
    <div className="flex h-full flex-col overflow-hidden bg-[#0b0f17] md:flex-row">
      {/* Left execution list */}
      <div
        className={`${
          mobileShowDetail ? 'hidden md:flex' : 'flex'
        } h-full w-full shrink-0 flex-col border-r border-slate-800 bg-[#111827] md:w-80`}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-400">
            Executions ({executions.length})
          </span>
          <button
            onClick={onRefresh}
            className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
            title="Refresh executions"
          >
            <RefreshCw className="h-3.5 w-3.5" />
          </button>
        </div>

        <div className="flex-1 divide-y divide-slate-800/70 overflow-y-auto">
          {executions.length === 0 ? (
            <div className="p-6 text-center text-xs text-slate-500">
              No executions yet. Click &ldquo;Run&rdquo; in the header to start
              one.
            </div>
          ) : (
            executions.map((ex) => {
              const isSelected = selectedExecution?.id === ex.id;
              return (
                <button
                  key={ex.id}
                  onClick={() => {
                    setMobileShowDetail(true);
                    onSelectExecution(ex.id);
                  }}
                  className={`flex w-full flex-col gap-1.5 px-4 py-3 text-left transition ${
                    isSelected
                      ? 'bg-[#1e293b] border-l-2 border-l-indigo-500'
                      : 'hover:bg-[#172033]'
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-semibold text-slate-100">
                      Execution #{ex.id}
                    </span>
                    <StatusPill status={ex.status} />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>v{ex.workflowVersion ?? 1}</span>
                    <span>
                      {ex.createdAt
                        ? new Date(ex.createdAt).toLocaleTimeString()
                        : ''}
                    </span>
                  </div>
                </button>
              );
            })
          )}
        </div>
      </div>

      {/* Right execution detail */}
      <div
        className={`${
          mobileShowDetail ? 'flex' : 'hidden md:flex'
        } flex-1 flex-col overflow-y-auto p-3 sm:p-6`}
      >
        <button
          onClick={() => setMobileShowDetail(false)}
          className="mb-3 flex w-fit items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-800 md:hidden"
        >
          <ArrowLeft className="h-3.5 w-3.5" />
          All Executions
        </button>
        {!selectedExecution ? (
          <div className="flex h-full items-center justify-center text-sm text-slate-500">
            Select an execution to inspect step results and attempts.
          </div>
        ) : (
          <div className="mx-auto max-w-4xl space-y-6">
            {/* Execution header */}
            <div className="flex flex-wrap items-center justify-between gap-4 rounded-xl border border-slate-800 bg-[#111827] p-4">
              <div>
                <div className="flex items-center gap-3">
                  <h2 className="text-base font-semibold text-slate-100">
                    Execution #{selectedExecution.id}
                  </h2>
                  <StatusPill status={selectedExecution.status} />
                  {selectedExecution.workflowVersion !== undefined && (
                    <span className="rounded bg-slate-800 px-2 py-0.5 text-[11px] text-slate-300">
                      v{selectedExecution.workflowVersion}
                    </span>
                  )}
                  {formatDuration(
                    selectedExecution.startedAt,
                    selectedExecution.completedAt,
                  ) && (
                    <span className="rounded bg-slate-800/80 px-2 py-0.5 text-[11px] text-slate-400">
                      {formatDuration(
                        selectedExecution.startedAt,
                        selectedExecution.completedAt,
                      )}
                    </span>
                  )}
                </div>
                <p className="mt-1 text-xs text-slate-400">
                  {selectedExecution.startedAt
                    ? `Started ${new Date(selectedExecution.startedAt).toLocaleString()}`
                    : 'Waiting to start'}
                  {selectedExecution.completedAt
                    ? ` · Completed ${new Date(selectedExecution.completedAt).toLocaleString()}`
                    : ''}
                </p>
              </div>

              <div className="flex items-center gap-2">
                {selectedExecution.status === 'failed' && (
                  <button
                    onClick={() => onRetry(selectedExecution.id)}
                    className="flex items-center gap-1.5 rounded-md border border-amber-500/40 bg-amber-500/20 px-3 py-1.5 text-xs font-medium text-amber-300 hover:bg-amber-500/30"
                  >
                    <RotateCcw className="h-3.5 w-3.5" />
                    Retry Failed
                  </button>
                )}
                {(selectedExecution.status === 'pending' ||
                  selectedExecution.status === 'running') && (
                  <button
                    onClick={() => onCancel(selectedExecution.id)}
                    className="flex items-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/15 px-3 py-1.5 text-xs font-medium text-rose-400 hover:bg-rose-500/25"
                  >
                    <Ban className="h-3.5 w-3.5" />
                    Cancel
                  </button>
                )}
              </div>
            </div>

            {/* Clickable Step Buttons */}
            <div className="space-y-3">
              <h3 className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                Steps Taken ({stepExecutions.length})
              </h3>

              {stepExecutions.length === 0 ? (
                <div className="rounded-xl border border-slate-800 bg-[#111827] p-6 text-center text-xs text-slate-500">
                  No steps recorded for this execution.
                </div>
              ) : (
                <>
                  <div className="flex flex-wrap gap-2">
                    {stepExecutions.map((se) => {
                      const isActive = activeStepExec?.id === se.id;
                      return (
                        <button
                          key={se.id}
                          type="button"
                          onClick={() => setSelectedStepExecId(se.id)}
                          className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-left text-xs transition ${
                            isActive
                              ? 'border-indigo-500 bg-indigo-500/15 text-slate-100 shadow-sm'
                              : 'border-slate-800 bg-[#111827] text-slate-300 hover:border-slate-700 hover:bg-[#172033]'
                          }`}
                        >
                          <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300">
                            #{se.workflowStep?.stepOrder ?? '?'}
                          </span>
                          <span className="font-medium">
                            {se.workflowStep?.name ??
                              `Step ${se.workflowStepId}`}
                          </span>
                          <StatusPill status={se.status} />
                        </button>
                      );
                    })}
                  </div>

                  {/* Selected Step Formatted Result */}
                  {activeStepExec && (
                    <div className="space-y-4 rounded-xl border border-slate-800 bg-[#111827] p-5">
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-800 pb-3">
                        <div className="flex items-center gap-2.5">
                          <span className="rounded bg-slate-800 px-2 py-0.5 text-xs font-semibold text-slate-300">
                            #{activeStepExec.workflowStep?.stepOrder ?? '?'}
                          </span>
                          <span className="text-sm font-semibold text-slate-100">
                            {activeStepExec.workflowStep?.name ??
                              `Step ${activeStepExec.workflowStepId}`}
                          </span>
                          {activeStepExec.workflowStep?.type && (
                            <span className="rounded bg-slate-800/80 px-2 py-0.5 text-[10px] font-medium text-slate-400">
                              {activeStepExec.workflowStep.type}
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-3">
                          {formatDuration(
                            activeStepExec.startedAt,
                            activeStepExec.completedAt,
                          ) && (
                            <span className="text-[11px] text-slate-400">
                              {formatDuration(
                                activeStepExec.startedAt,
                                activeStepExec.completedAt,
                              )}
                            </span>
                          )}
                          <span className="text-[11px] text-slate-400">
                            Attempt {activeStepExec.attempt}
                          </span>
                          <StatusPill status={activeStepExec.status} />
                        </div>
                      </div>

                      {(activeStepExec.startedAt || activeStepExec.workerId) && (
                        <div className="flex flex-wrap gap-x-4 gap-y-1 text-[11px] text-slate-500">
                          {activeStepExec.startedAt && (
                            <span>
                              Started:{' '}
                              {new Date(
                                activeStepExec.startedAt,
                              ).toLocaleTimeString()}
                            </span>
                          )}
                          {activeStepExec.completedAt && (
                            <span>
                              Completed:{' '}
                              {new Date(
                                activeStepExec.completedAt,
                              ).toLocaleTimeString()}
                            </span>
                          )}
                          {activeStepExec.workerId && (
                            <span className="font-mono">
                              Worker: {activeStepExec.workerId}
                            </span>
                          )}
                        </div>
                      )}

                      {activeStepExec.error && (
                        <div className="rounded-lg border border-rose-500/30 bg-rose-500/10 p-3 font-mono text-xs text-rose-300">
                          {activeStepExec.error}
                        </div>
                      )}

                      <div>
                        <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                          Result
                        </h4>
                        <StepFormattedResult stepExecution={activeStepExec} />
                      </div>

                      {activeStepExec.attemptHistory &&
                        activeStepExec.attemptHistory.length > 0 && (
                          <div>
                            <h4 className="mb-2 text-xs font-semibold uppercase tracking-wider text-slate-400">
                              Attempt History
                            </h4>
                            <div className="space-y-1.5 rounded-lg border border-slate-800 bg-[#0b0f17] p-3 text-xs">
                              {activeStepExec.attemptHistory.map(
                                (entry, idx) => (
                                  <div
                                    key={idx}
                                    className="flex flex-wrap items-center justify-between gap-2 text-slate-300"
                                  >
                                    <span>
                                      Attempt #{entry.attempt} ·{' '}
                                      <span
                                        className={
                                          entry.status === 'failed'
                                            ? 'text-rose-400'
                                            : 'text-emerald-400'
                                        }
                                      >
                                        {entry.status}
                                      </span>
                                      {entry.error ? ` — ${entry.error}` : ''}
                                    </span>
                                    {typeof entry.durationMs === 'number' && (
                                      <span className="text-slate-500">
                                        {entry.durationMs} ms
                                      </span>
                                    )}
                                  </div>
                                ),
                              )}
                            </div>
                          </div>
                        )}
                    </div>
                  )}
                </>
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
