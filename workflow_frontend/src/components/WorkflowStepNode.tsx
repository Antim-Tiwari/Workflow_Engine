import { Handle, Position, type NodeProps, type Node } from '@xyflow/react';
import {
  Clock,
  Code2,
  Globe,
  Mail,
  MessageSquare,
  GitBranch,
  CheckCircle2,
  XCircle,
  Loader2,
  Ban,
} from 'lucide-react';
import type {
  WorkflowExecutionStatus,
  WorkflowStep,
  WorkFlowStepsType,
} from '../types/workflow';

export interface WorkflowNodeData extends Record<string, unknown> {
  step: WorkflowStep;
  executionStatus?: WorkflowExecutionStatus;
  attempt?: number;
}

export type WorkflowFlowNode = Node<WorkflowNodeData, 'workflowStep'>;

const TYPE_META: Record<
  WorkFlowStepsType,
  {
    icon: typeof Globe;
    accentBg: string;
    accentText: string;
    topBar: string;
    badge: string;
    label: string;
  }
> = {
  FUNCTION: {
    icon: Code2,
    accentBg: 'bg-violet-500/15 border-violet-500/30',
    accentText: 'text-violet-400',
    topBar: 'bg-violet-500',
    badge: 'text-violet-300 bg-violet-500/10 border-violet-500/20',
    label: 'FUNCTION',
  },
  HTTP: {
    icon: Globe,
    accentBg: 'bg-cyan-500/15 border-cyan-500/30',
    accentText: 'text-cyan-400',
    topBar: 'bg-cyan-500',
    badge: 'text-cyan-300 bg-cyan-500/10 border-cyan-500/20',
    label: 'HTTP',
  },
  EMAIL: {
    icon: Mail,
    accentBg: 'bg-emerald-500/15 border-emerald-500/30',
    accentText: 'text-emerald-400',
    topBar: 'bg-emerald-500',
    badge: 'text-emerald-300 bg-emerald-500/10 border-emerald-500/20',
    label: 'EMAIL',
  },
  DELAY: {
    icon: Clock,
    accentBg: 'bg-amber-500/15 border-amber-500/30',
    accentText: 'text-amber-400',
    topBar: 'bg-amber-500',
    badge: 'text-amber-300 bg-amber-500/10 border-amber-500/20',
    label: 'DELAY',
  },
  DISCORD: {
    icon: MessageSquare,
    accentBg: 'bg-indigo-500/15 border-indigo-500/30',
    accentText: 'text-indigo-400',
    topBar: 'bg-indigo-500',
    badge: 'text-indigo-300 bg-indigo-500/10 border-indigo-500/20',
    label: 'DISCORD',
  },
  CONDITION: {
    icon: GitBranch,
    accentBg: 'bg-pink-500/15 border-pink-500/30',
    accentText: 'text-pink-400',
    topBar: 'bg-pink-500',
    badge: 'text-pink-300 bg-pink-500/10 border-pink-500/20',
    label: 'CONDITION',
  },
};

function getSubtitle(step: WorkflowStep): string {
  const cfg = step.config ?? {};
  switch (step.type) {
    case 'FUNCTION':
      return cfg.handler ? `handler: ${cfg.handler}` : 'custom function';
    case 'HTTP':
      return cfg.url
        ? `${(cfg.method ?? 'GET').toUpperCase()} ${cfg.url}`
        : 'HTTP Request';
    case 'EMAIL':
      return cfg.to ? `to: ${cfg.to}` : 'Send Email';
    case 'DELAY':
      return typeof cfg.delayMs === 'number' ? `wait ${cfg.delayMs} ms` : 'Delay';
    case 'DISCORD':
      return cfg.content ? String(cfg.content).slice(0, 32) : 'Discord Webhook';
    case 'CONDITION':
      return cfg.operator
        ? `${String(cfg.left ?? '?')} ${cfg.operator} ${String(cfg.right ?? '')}`.trim()
        : 'If / Else Branch';
    default:
      return step.type;
  }
}

function StatusBadge({
  status,
  attempt,
}: {
  status?: WorkflowExecutionStatus;
  attempt?: number;
}) {
  if (!status) return null;
  const attemptSuffix = attempt && attempt > 1 ? ` · #${attempt}` : '';
  switch (status) {
    case 'completed':
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-emerald-500/15 px-1.5 py-0.5 text-[10px] font-medium text-emerald-400">
          <CheckCircle2 className="h-3 w-3" />
          Done{attemptSuffix}
        </span>
      );
    case 'running':
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-cyan-500/15 px-1.5 py-0.5 text-[10px] font-medium text-cyan-300">
          <Loader2 className="h-3 w-3 animate-spin" />
          Running{attemptSuffix}
        </span>
      );
    case 'failed':
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-rose-500/15 px-1.5 py-0.5 text-[10px] font-medium text-rose-400">
          <XCircle className="h-3 w-3" />
          Failed{attemptSuffix}
        </span>
      );
    case 'cancelled':
      return (
        <span className="inline-flex items-center gap-1 rounded-md bg-slate-500/20 px-1.5 py-0.5 text-[10px] font-medium text-slate-400">
          <Ban className="h-3 w-3" />
          Cancelled
        </span>
      );
    case 'pending':
      return (
        <span className="inline-flex items-center rounded-md bg-slate-700/60 px-1.5 py-0.5 text-[10px] font-medium text-slate-300">
          Pending
        </span>
      );
    default:
      return null;
  }
}

export function WorkflowStepNode({ data, selected }: NodeProps<WorkflowFlowNode>) {
  const { step, executionStatus, attempt } = data;
  const meta = TYPE_META[step.type] ?? TYPE_META.FUNCTION;
  const Icon = meta.icon;

  const statusBorder =
    executionStatus === 'running'
      ? 'border-cyan-400 ring-2 ring-cyan-400/25'
      : executionStatus === 'completed'
        ? 'border-emerald-500/70'
        : executionStatus === 'failed'
          ? 'border-rose-500/80 ring-2 ring-rose-500/25'
          : selected
            ? 'border-indigo-500 ring-2 ring-indigo-500/30'
            : 'border-slate-700/80 hover:border-slate-500';

  return (
    <div
      className={`group relative w-[236px] overflow-visible rounded-xl border bg-[#111827] shadow-xl transition-all ${statusBorder}`}
    >
      {/* Top accent bar */}
      <div className={`h-1 w-full rounded-t-[11px] ${meta.topBar}`} />

      {/* Input handle */}
      <Handle
        type="target"
        position={Position.Left}
        className="!h-3 !w-3 !border-2 !border-[#111827] !bg-slate-400 hover:!bg-indigo-400"
      />

      {/* Card Header */}
      <div className="flex items-center justify-between border-b border-slate-800/80 px-3 py-1.5">
        <span
          className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[9px] font-semibold tracking-wider ${meta.badge}`}
        >
          {meta.label}
        </span>
        <span className="font-mono text-[10px] font-medium text-slate-400">
          step #{step.stepOrder}
        </span>
      </div>

      {/* Card Body */}
      <div className="flex items-center gap-3 px-3 py-2.5">
        <div
          className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border ${meta.accentBg}`}
        >
          <Icon className={`h-4 w-4 ${meta.accentText}`} />
        </div>
        <div className="min-w-0 flex-1">
          <div className="truncate text-xs font-semibold text-slate-100">
            {step.name}
          </div>
          <div className="truncate font-mono text-[10px] text-slate-400">
            {getSubtitle(step)}
          </div>
        </div>
      </div>

      {/* Execution status footer (when active) */}
      {executionStatus && (
        <div className="flex items-center justify-between border-t border-slate-800/80 bg-[#0d1320] px-3 py-1.5 rounded-b-[11px]">
          <StatusBadge status={executionStatus} attempt={attempt} />
          <span className="text-[10px] text-slate-500">live</span>
        </div>
      )}

      {/* Success / Next output handle */}
      <Handle
        type="source"
        position={Position.Right}
        id="success"
        title="Next / Success"
        className="!h-3 !w-3 !border-2 !border-[#111827] !bg-emerald-400 hover:!bg-emerald-300"
      />

      {/* Failure route output handle */}
      <Handle
        type="source"
        position={Position.Bottom}
        id="failure"
        title="On Failure route"
        className="!h-2.5 !w-2.5 !border-2 !border-[#111827] !bg-rose-400 hover:!bg-rose-300"
      />
    </div>
  );
}
