import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  addEdge,
  Background,
  BackgroundVariant,
  Controls,
  MiniMap,
  ReactFlow,
  useReactFlow,
  type Connection,
  type Edge,
  type NodeChange,
  type EdgeChange,
} from '@xyflow/react';
import {
  Clock,
  Code2,
  Globe,
  LayoutGrid,
  Mail,
  Menu,
  MessageSquare,
  GitBranch,
  Play,
  Plus,
  Save,
  Workflow as WorkflowIcon,
  X,
} from 'lucide-react';
import { workflowApi } from './api/client';
import {
  WorkflowStepNode,
  type WorkflowFlowNode,
} from './components/WorkflowStepNode';
import { StepInspector } from './components/StepInspector';
import { ExecuteModal } from './components/ExecuteModal';
import { ExecutionsView } from './components/ExecutionsView';
import { SchedulesView } from './components/SchedulesView';
import { computeDagLayout } from './utils/dagLayout';
import type {
  ExecuteWorkflowPayload,
  WorkFlowStepsType,
  Workflow,
  WorkflowExecution,
  WorkflowSchedule,
  WorkflowStep,
} from './types/workflow';

const nodeTypes = {
  workflowStep: WorkflowStepNode,
};

type ActiveTab = 'editor' | 'executions' | 'schedules';

function createStarterStep(
  type: WorkFlowStepsType,
  stepOrder: number,
  x: number,
  y: number,
): WorkflowStep {
  const baseConfig = { position: { x, y } };
  switch (type) {
    case 'FUNCTION':
      return {
        name: `Function ${stepOrder}`,
        type,
        stepOrder,
        config: { ...baseConfig, handler: 'echo', params: {} },
      };
    case 'HTTP':
      return {
        name: `HTTP ${stepOrder}`,
        type,
        stepOrder,
        config: {
          ...baseConfig,
          method: 'GET',
          url: 'https://httpbin.org/get',
        },
      };
    case 'EMAIL':
      return {
        name: `Email ${stepOrder}`,
        type,
        stepOrder,
        config: {
          ...baseConfig,
          to: '',
          subject: 'Workflow Notification',
        },
      };
    case 'DELAY':
      return {
        name: `Delay ${stepOrder}`,
        type,
        stepOrder,
        config: { ...baseConfig, delayMs: 2000 },
      };
    case 'DISCORD':
      return {
        name: `Discord ${stepOrder}`,
        type,
        stepOrder,
        config: {
          ...baseConfig,
          webhookUrl: '',
          content: 'Workflow step {{workflowInput.orderId}} completed!',
        },
      };
    case 'CONDITION':
      return {
        name: `Condition ${stepOrder}`,
        type,
        stepOrder,
        config: {
          ...baseConfig,
          left: '{{previousOutput.statusCode}}',
          operator: 'eq',
          right: '200',
          condition: {},
        },
      };
  }
}

export default function App() {
  const { fitView } = useReactFlow();

  const [workflows, setWorkflows] = useState<Workflow[]>([]);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState<number | null>(
    null,
  );
  const [draftName, setDraftName] = useState('New Workflow');
  const [draftDescription, setDraftDescription] = useState('');
  const [draftSteps, setDraftSteps] = useState<WorkflowStep[]>([]);
  const [isDirty, setIsDirty] = useState(false);
  const [mobileSidebarOpen, setMobileSidebarOpen] = useState(false);

  const [activeTab, setActiveTab] = useState<ActiveTab>('editor');
  const [selectedStepOrder, setSelectedStepOrder] = useState<number | null>(
    null,
  );
  const [showExecuteModal, setShowExecuteModal] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [isExecuting, setIsExecuting] = useState(false);
  const [toast, setToast] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  const [executions, setExecutions] = useState<WorkflowExecution[]>([]);
  const [selectedExecution, setSelectedExecution] =
    useState<WorkflowExecution | null>(null);
  const [schedules, setSchedules] = useState<WorkflowSchedule[]>([]);

  const showToast = useCallback(
    (type: 'success' | 'error', message: string) => {
      setToast({ type, message });
      setTimeout(() => setToast(null), 4000);
    },
    [],
  );

  const loadWorkflow = useCallback((wf: Workflow) => {
    setSelectedWorkflowId(wf.id);
    setDraftName(wf.name);
    setDraftDescription(wf.description ?? '');
    const layoutMap = computeDagLayout(wf.steps ?? [], false);
    const stepsWithPos = (wf.steps ?? []).map((s) => ({
      ...s,
      config: {
        ...(s.config ?? {}),
        position: layoutMap.get(s.stepOrder) ?? { x: 150, y: 200 },
      },
    }));
    setDraftSteps(stepsWithPos);
    setSelectedStepOrder(null);
    setIsDirty(false);
    setTimeout(() => fitView({ padding: 0.25, duration: 250 }), 50);
  }, [fitView]);

  const hasInitializedRef = useRef(false);

  const fetchWorkflows = useCallback(async () => {
    try {
      const list = await workflowApi.listWorkflows();
      setWorkflows(list);
      if (!hasInitializedRef.current && list.length > 0) {
        hasInitializedRef.current = true;
        loadWorkflow(list[0]);
      }
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Failed to load workflows',
      );
    }
  }, [loadWorkflow, showToast]);

  useEffect(() => {
    void fetchWorkflows();
  }, [fetchWorkflows]);

  const fetchExecutions = useCallback(async (workflowId: number) => {
    try {
      const list = await workflowApi.listExecutions(workflowId);
      setExecutions(list);
      if (list.length > 0) {
        const detail = await workflowApi.getExecution(list[0].id);
        setSelectedExecution(detail);
      } else {
        setSelectedExecution(null);
      }
    } catch {
      // ignore
    }
  }, []);

  const fetchSchedules = useCallback(async (workflowId: number) => {
    try {
      const list = await workflowApi.listSchedules(workflowId);
      setSchedules(list);
    } catch {
      // ignore
    }
  }, []);

  useEffect(() => {
    if (selectedWorkflowId !== null) {
      void fetchExecutions(selectedWorkflowId);
      void fetchSchedules(selectedWorkflowId);
    }
  }, [selectedWorkflowId, fetchExecutions, fetchSchedules]);

  // Convert draftSteps -> React Flow nodes & edges
  const nodes: WorkflowFlowNode[] = useMemo(() => {
    return draftSteps.map((step) => ({
      id: String(step.stepOrder),
      type: 'workflowStep',
      position: step.config?.position ?? { x: 120, y: 200 },
      selected: step.stepOrder === selectedStepOrder,
      data: {
        step,
      },
    }));
  }, [draftSteps, selectedStepOrder]);

  const edges: Edge[] = useMemo(() => {
    const result: Edge[] = [];
    for (const step of draftSteps) {
      const cfg = step.config ?? {};
      for (const dep of cfg.dependsOn ?? []) {
        result.push({
          id: `dep-${dep}->${step.stepOrder}`,
          source: String(dep),
          sourceHandle: 'success',
          target: String(step.stepOrder),
        });
      }
      if (typeof cfg.nextStepOrder === 'number') {
        const edgeId = `next-${step.stepOrder}->${cfg.nextStepOrder}`;
        if (
          !result.some(
            (e) =>
              e.source === String(step.stepOrder) &&
              e.target === String(cfg.nextStepOrder),
          )
        ) {
          result.push({
            id: edgeId,
            source: String(step.stepOrder),
            sourceHandle: 'success',
            target: String(cfg.nextStepOrder),
            style: { stroke: '#34d399' },
          });
        }
      }
      if (typeof cfg.onFailureStepOrder === 'number') {
        result.push({
          id: `fail-${step.stepOrder}->${cfg.onFailureStepOrder}`,
          source: String(step.stepOrder),
          sourceHandle: 'failure',
          target: String(cfg.onFailureStepOrder),
          label: 'onFailure',
          style: { stroke: '#fb7185', strokeDasharray: '5 3' },
        });
      }
    }
    return result;
  }, [draftSteps]);

  const handleNodesChange = useCallback((changes: NodeChange<WorkflowFlowNode>[]) => {
    for (const change of changes) {
      if (change.type === 'position' && change.position) {
        const order = Number(change.id);
        setDraftSteps((prev) =>
          prev.map((s) =>
            s.stepOrder === order
              ? {
                  ...s,
                  config: {
                    ...(s.config ?? {}),
                    position: change.position!,
                  },
                }
              : s,
          ),
        );
        setIsDirty(true);
      } else if (change.type === 'select') {
        if (change.selected) {
          setSelectedStepOrder(Number(change.id));
        }
      }
    }
  }, []);

  const handleEdgesChange = useCallback((changes: EdgeChange<Edge>[]) => {
    for (const change of changes) {
      if (change.type === 'remove') {
        const id = change.id;
        if (id.startsWith('dep-')) {
          const [fromStr, toStr] = id.replace('dep-', '').split('->');
          const from = Number(fromStr);
          const to = Number(toStr);
          setDraftSteps((prev) =>
            prev.map((s) => {
              if (s.stepOrder !== to) return s;
              const nextDeps = (s.config?.dependsOn ?? []).filter(
                (d) => d !== from,
              );
              return {
                ...s,
                config: {
                  ...(s.config ?? {}),
                  dependsOn: nextDeps.length > 0 ? nextDeps : undefined,
                },
              };
            }),
          );
          setIsDirty(true);
        } else if (id.startsWith('fail-')) {
          const [fromStr] = id.replace('fail-', '').split('->');
          const from = Number(fromStr);
          setDraftSteps((prev) =>
            prev.map((s) =>
              s.stepOrder === from
                ? {
                    ...s,
                    config: {
                      ...(s.config ?? {}),
                      onFailureStepOrder: undefined,
                    },
                  }
                : s,
            ),
          );
          setIsDirty(true);
        }
      }
    }
  }, []);

  const handleConnect = useCallback((connection: Connection) => {
    if (!connection.source || !connection.target) return;
    const from = Number(connection.source);
    const to = Number(connection.target);
    if (from === to) return;

    if (connection.sourceHandle === 'failure') {
      setDraftSteps((prev) =>
        prev.map((s) =>
          s.stepOrder === from
            ? {
                ...s,
                config: { ...(s.config ?? {}), onFailureStepOrder: to },
              }
            : s,
        ),
      );
    } else {
      setDraftSteps((prev) =>
        prev.map((s) => {
          if (s.stepOrder !== to) return s;
          const existing = s.config?.dependsOn ?? [];
          if (existing.includes(from)) return s;
          return {
            ...s,
            config: {
              ...(s.config ?? {}),
              dependsOn: [...existing, from],
            },
          };
        }),
      );
    }
    setIsDirty(true);
    addEdge(connection, []);
  }, []);

  const handleNewWorkflow = async () => {
    const starterStep = createStarterStep('FUNCTION', 1, 160, 220);
    try {
      const created = await workflowApi.createWorkflow({
        name: `Untitled Workflow ${workflows.length + 1}`,
        steps: [
          {
            name: starterStep.name,
            type: starterStep.type,
            stepOrder: starterStep.stepOrder,
            config: starterStep.config,
          },
        ],
      });
      await fetchWorkflows();
      loadWorkflow(created);
      setSelectedStepOrder(1);
      setActiveTab('editor');
      showToast('success', `Created "${created.name}"`);
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Failed to create workflow',
      );
    }
  };

  const handleAddStep = (type: WorkFlowStepsType) => {
    const nextOrder =
      draftSteps.reduce((max, s) => Math.max(max, s.stepOrder), 0) + 1;
    const lastStep = draftSteps[draftSteps.length - 1];
    const x = lastStep?.config?.position
      ? lastStep.config.position.x + 250
      : 160;
    const y = lastStep?.config?.position ? lastStep.config.position.y : 220;

    const newStep = createStarterStep(type, nextOrder, x, y);
    if (lastStep) {
      newStep.config = {
        ...newStep.config,
        dependsOn: [lastStep.stepOrder],
      };
    }

    setDraftSteps((prev) => [...prev, newStep]);
    setSelectedStepOrder(nextOrder);
    setIsDirty(true);
  };

  const handleAutoLayout = () => {
    const map = computeDagLayout(draftSteps, true);
    setDraftSteps((prev) =>
      prev.map((s) => ({
        ...s,
        config: {
          ...(s.config ?? {}),
          position: map.get(s.stepOrder) ?? { x: 150, y: 200 },
        },
      })),
    );
    setIsDirty(true);
    setTimeout(() => fitView({ padding: 0.25, duration: 250 }), 50);
  };

  const handleSave = async (): Promise<Workflow | null> => {
    setIsSaving(true);
    try {
      const payload = {
        name: draftName.trim() || 'Untitled Workflow',
        description: draftDescription.trim() || undefined,
        steps: draftSteps.map((s) => ({
          name: s.name,
          type: s.type,
          stepOrder: s.stepOrder,
          config: s.config,
        })),
      };

      const saved =
        selectedWorkflowId !== null
          ? await workflowApi.updateWorkflow(selectedWorkflowId, payload)
          : await workflowApi.createWorkflow(payload);

      await fetchWorkflows();
      loadWorkflow(saved);
      showToast('success', `Saved "${saved.name}" (v${saved.version ?? 1})`);
      return saved;
    } catch (err) {
      showToast(
        'error',
        err instanceof Error ? err.message : 'Failed to save workflow',
      );
      return null;
    } finally {
      setIsSaving(false);
    }
  };

  const handleExecute = async (payload: ExecuteWorkflowPayload) => {
    setIsExecuting(true);
    try {
      let wfId = selectedWorkflowId;
      if (wfId === null || isDirty) {
        const saved = await handleSave();
        if (!saved) return;
        wfId = saved.id;
      }

      const res = await workflowApi.executeWorkflow(wfId, payload);
      setShowExecuteModal(false);

      if ('scheduled' in res) {
        showToast('success', `Cron schedule created (${res.cron})`);
        await fetchSchedules(wfId);
        setActiveTab('schedules');
      } else {
        showToast('success', `Execution #${res.execution.id} started`);
        await fetchExecutions(wfId);
        const detail = await workflowApi.getExecution(res.execution.id);
        setSelectedExecution(detail);
      }
    } finally {
      setIsExecuting(false);
    }
  };

  const selectedStep =
    draftSteps.find((s) => s.stepOrder === selectedStepOrder) ?? null;

  const currentWorkflow = workflows.find((w) => w.id === selectedWorkflowId);

  return (
    <div className="flex h-dvh w-full overflow-hidden bg-[#0b0f17] text-slate-100">
      {/* Mobile sidebar backdrop */}
      {mobileSidebarOpen && (
        <div
          onClick={() => setMobileSidebarOpen(false)}
          className="fixed inset-0 z-30 bg-black/60 backdrop-blur-xs md:hidden"
        />
      )}

      {/* Left Sidebar */}
      <aside
        className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-slate-800 bg-[#111827] transition-transform duration-200 md:static md:translate-x-0 ${
          mobileSidebarOpen ? 'translate-x-0' : '-translate-x-full'
        }`}
      >
        <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-indigo-500/20 text-indigo-400 ring-1 ring-indigo-500/30">
              <WorkflowIcon className="h-4 w-4" />
            </div>
            <div>
              <span className="block text-sm font-semibold tracking-tight text-slate-100">
                Orchestrator
              </span>
              <span className="block text-[10px] font-medium text-slate-400">
                DAG Studio
              </span>
            </div>
          </div>
          <div className="flex items-center gap-1.5">
            <button
              onClick={() => {
                handleNewWorkflow();
                setMobileSidebarOpen(false);
              }}
              title="New Pipeline"
              className="rounded-md border border-slate-700 bg-slate-800/80 p-1.5 text-slate-300 hover:border-indigo-500/60 hover:text-white"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
            <button
              onClick={() => setMobileSidebarOpen(false)}
              title="Close sidebar"
              className="rounded-md p-1.5 text-slate-400 hover:bg-slate-800 hover:text-slate-200 md:hidden"
            >
              <X className="h-4 w-4" />
            </button>
          </div>
        </div>

        <div className="px-4 pt-3.5 pb-1.5 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
          Pipelines ({workflows.length})
        </div>

        <div className="flex-1 space-y-1 overflow-y-auto px-2.5 pb-4">
          {workflows.map((wf) => {
            const active = wf.id === selectedWorkflowId;
            return (
              <button
                key={wf.id}
                onClick={() => {
                  loadWorkflow(wf);
                  setMobileSidebarOpen(false);
                }}
                className={`flex w-full items-center justify-between rounded-lg px-3 py-2 text-left text-xs transition ${
                  active
                    ? 'bg-indigo-500/15 text-indigo-200 font-medium ring-1 ring-indigo-500/30'
                    : 'text-slate-400 hover:bg-slate-800/60 hover:text-slate-200'
                }`}
              >
                <span className="truncate">{wf.name}</span>
                <span className="ml-2 shrink-0 rounded bg-slate-800 px-1.5 py-0.5 font-mono text-[10px] text-slate-400">
                  {wf.steps?.length ?? 0}
                </span>
              </button>
            );
          })}
        </div>
      </aside>

      {/* Main Content */}
      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        {/* Top Header */}
        <header className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-slate-800 bg-[#111827] px-3 py-2 md:h-14 md:flex-nowrap md:px-4 md:py-0">
          <div className="flex min-w-0 flex-1 items-center gap-2 md:flex-initial md:gap-3">
            <button
              onClick={() => setMobileSidebarOpen(true)}
              title="Open pipelines"
              className="shrink-0 rounded-md border border-slate-700 bg-slate-800/80 p-1.5 text-slate-300 hover:text-white md:hidden"
            >
              <Menu className="h-4 w-4" />
            </button>
            <input
              type="text"
              value={draftName}
              onChange={(e) => {
                setDraftName(e.target.value);
                setIsDirty(true);
              }}
              className="min-w-0 flex-1 rounded-md border border-transparent bg-transparent px-2 py-1 text-sm font-semibold text-slate-100 hover:border-slate-700 focus:border-indigo-500 focus:bg-[#0b0f17] focus:outline-none md:w-48 md:flex-initial lg:w-64"
            />
            {currentWorkflow?.version && (
              <span className="shrink-0 rounded bg-slate-800 px-2 py-0.5 font-mono text-[11px] text-slate-400">
                v{currentWorkflow.version}
              </span>
            )}
          </div>

          {/* Center Editor / Executions / Schedules tabs */}
          <div className="order-3 flex w-full items-center justify-center rounded-lg border border-slate-800 bg-[#0b0f17] p-0.5 text-xs md:order-2 md:w-auto">
            {(['editor', 'executions', 'schedules'] as ActiveTab[]).map(
              (tab) => (
                <button
                  key={tab}
                  onClick={() => setActiveTab(tab)}
                  className={`flex-1 rounded-md px-3 py-1 font-medium capitalize transition md:flex-initial md:px-3.5 ${
                    activeTab === tab
                      ? 'bg-indigo-600/20 text-indigo-300 ring-1 ring-indigo-500/30'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  {tab}
                </button>
              ),
            )}
          </div>

          {/* Right Save & Run buttons (hidden on Executions tab) */}
          {activeTab !== 'executions' && (
            <div className="order-2 flex shrink-0 items-center gap-1.5 md:order-3 md:gap-2.5">
              {isDirty && (
                <span className="hidden text-[11px] text-amber-400 sm:inline">
                  Unsaved
                </span>
              )}
              <button
                onClick={handleSave}
                disabled={isSaving || (!isDirty && selectedWorkflowId !== null)}
                className="flex items-center gap-1.5 rounded-md border border-slate-700 bg-slate-800/80 px-2.5 py-1.5 text-xs font-medium text-slate-200 hover:border-slate-500 hover:bg-slate-800 disabled:cursor-not-allowed disabled:opacity-40 md:px-3"
              >
                <Save className="h-3.5 w-3.5" />
                <span>{isSaving ? 'Saving...' : 'Save'}</span>
              </button>
              <button
                onClick={() => setShowExecuteModal(true)}
                className="flex items-center gap-1.5 rounded-md bg-indigo-600 px-2.5 py-1.5 text-xs font-semibold text-white shadow-sm shadow-indigo-600/30 transition hover:bg-indigo-500 md:px-3.5"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>Run</span>
              </button>
            </div>
          )}
        </header>

        {/* Body */}
        <div className="relative flex flex-1 overflow-hidden">
          {activeTab === 'editor' && (
            <>
              <div className="relative flex-1">
                <ReactFlow
                  nodes={nodes}
                  edges={edges}
                  nodeTypes={nodeTypes}
                  onNodesChange={handleNodesChange}
                  onEdgesChange={handleEdgesChange}
                  onConnect={handleConnect}
                  onPaneClick={() => {
                    setSelectedStepOrder(null);
                  }}
                  fitView
                  fitViewOptions={{ padding: 0.25 }}
                  deleteKeyCode={['Backspace', 'Delete']}
                >
                  <Background
                    variant={BackgroundVariant.Lines}
                    gap={28}
                    lineWidth={1}
                    color="#151e2e"
                  />
                  <Controls position="bottom-left" />
                  <MiniMap
                    className="hidden sm:block"
                    position="bottom-right"
                    nodeColor="#334155"
                    maskColor="rgba(11, 15, 23, 0.75)"
                  />
                </ReactFlow>

                {/* Top-left horizontal step palette bar */}
                <div className="absolute top-3 left-3 z-10 flex max-w-[calc(100%-1.5rem)] flex-nowrap items-center gap-1.5 overflow-x-auto rounded-xl border border-slate-800 bg-[#111827]/95 p-1.5 shadow-xl backdrop-blur-xs sm:top-4 sm:left-4 sm:max-w-[calc(100%-2rem)] sm:flex-wrap">
                  <span className="px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    Add
                  </span>
                  {(
                    [
                      {
                        type: 'FUNCTION',
                        label: 'Function',
                        icon: Code2,
                        color: 'text-violet-400',
                      },
                      {
                        type: 'HTTP',
                        label: 'HTTP',
                        icon: Globe,
                        color: 'text-cyan-400',
                      },
                      {
                        type: 'EMAIL',
                        label: 'Email',
                        icon: Mail,
                        color: 'text-emerald-400',
                      },
                      {
                        type: 'DELAY',
                        label: 'Delay',
                        icon: Clock,
                        color: 'text-amber-400',
                      },
                      {
                        type: 'DISCORD',
                        label: 'Discord',
                        icon: MessageSquare,
                        color: 'text-indigo-400',
                      },
                      {
                        type: 'CONDITION',
                        label: 'Condition',
                        icon: GitBranch,
                        color: 'text-pink-400',
                      },
                    ] as const
                  ).map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.type}
                        onClick={() => handleAddStep(item.type)}
                        className="flex items-center gap-1.5 rounded-lg border border-transparent bg-slate-800/70 px-2.5 py-1.5 text-xs font-medium text-slate-200 transition hover:border-slate-600 hover:bg-slate-800"
                      >
                        <Icon className={`h-3.5 w-3.5 ${item.color}`} />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}

                  <div className="mx-1 h-4 w-px bg-slate-800" />

                  <button
                    onClick={handleAutoLayout}
                    title="Auto-arrange DAG"
                    className="flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs text-slate-300 transition hover:bg-slate-800 hover:text-white"
                  >
                    <LayoutGrid className="h-3.5 w-3.5 text-indigo-400" />
                    Auto-layout
                  </button>
                </div>
              </div>

              {selectedStep && (
                <StepInspector
                  step={selectedStep}
                  allSteps={draftSteps}
                  onChange={(updated) => {
                    setDraftSteps((prev) =>
                      prev.map((s) =>
                        s.stepOrder === updated.stepOrder ? updated : s,
                      ),
                    );
                    setIsDirty(true);
                  }}
                  onDelete={(order) => {
                    setDraftSteps((prev) =>
                      prev
                        .filter((s) => s.stepOrder !== order)
                        .map((s) => ({
                          ...s,
                          config: {
                            ...(s.config ?? {}),
                            dependsOn: s.config?.dependsOn?.filter(
                              (d) => d !== order,
                            ),
                            nextStepOrder:
                              s.config?.nextStepOrder === order
                                ? undefined
                                : s.config?.nextStepOrder,
                            onFailureStepOrder:
                              s.config?.onFailureStepOrder === order
                                ? undefined
                                : s.config?.onFailureStepOrder,
                          },
                        })),
                    );
                    setSelectedStepOrder(null);
                    setIsDirty(true);
                  }}
                  onClose={() => setSelectedStepOrder(null)}
                />
              )}
            </>
          )}

          {activeTab === 'executions' && (
            <div className="flex-1 overflow-hidden">
              <ExecutionsView
                executions={executions}
                selectedExecution={selectedExecution}
                onSelectExecution={async (id) => {
                  const detail = await workflowApi.getExecution(id);
                  setSelectedExecution(detail);
                }}
                onRefresh={() => {
                  if (selectedWorkflowId !== null) {
                    void fetchExecutions(selectedWorkflowId);
                  }
                }}
                onRetry={async (id) => {
                  await workflowApi.retryExecution(id);
                  showToast('success', `Retrying execution #${id}`);
                  if (selectedWorkflowId !== null) {
                    await fetchExecutions(selectedWorkflowId);
                  }
                }}
                onCancel={async (id) => {
                  await workflowApi.cancelExecution(id);
                  showToast('success', `Cancelled execution #${id}`);
                  if (selectedWorkflowId !== null) {
                    await fetchExecutions(selectedWorkflowId);
                  }
                }}
              />
            </div>
          )}

          {activeTab === 'schedules' && (
            <div className="flex-1 overflow-hidden">
              <SchedulesView
                schedules={schedules}
                onDelete={async (schedulerId) => {
                  if (selectedWorkflowId === null) return;
                  await workflowApi.deleteSchedule(
                    selectedWorkflowId,
                    schedulerId,
                  );
                  showToast('success', `Removed schedule ${schedulerId}`);
                  await fetchSchedules(selectedWorkflowId);
                }}
              />
            </div>
          )}
        </div>
      </div>

      {showExecuteModal && (
        <ExecuteModal
          workflowName={draftName}
          isSubmitting={isExecuting}
          onExecute={handleExecute}
          onClose={() => setShowExecuteModal(false)}
        />
      )}

      {toast && (
        <div
          className={`fixed top-16 right-4 z-50 rounded-lg border px-4 py-2.5 text-xs font-medium shadow-xl ${
            toast.type === 'success'
              ? 'border-emerald-500/40 bg-emerald-950/90 text-emerald-300'
              : 'border-rose-500/40 bg-rose-950/90 text-rose-300'
          }`}
        >
          {toast.message}
        </div>
      )}
    </div>
  );
}

