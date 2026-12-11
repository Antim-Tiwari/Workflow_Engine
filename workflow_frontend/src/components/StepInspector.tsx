import { useEffect, useState } from 'react';
import { HelpCircle, Trash2, X } from 'lucide-react';
import type {
  StepConfig,
  WorkflowStep,
  WorkFlowStepsType,
} from '../types/workflow';

interface StepInspectorProps {
  step: WorkflowStep;
  allSteps: WorkflowStep[];
  onChange: (updated: WorkflowStep) => void;
  onDelete: (stepOrder: number) => void;
  onClose: () => void;
}

const BUILTIN_HANDLERS: {
  name: string;
  hint: string;
  exampleParams: Record<string, unknown>;
}[] = [
  {
    name: 'transform',
    hint: 'Reshape fields from previous steps into a new output object.',
    exampleParams: {
      mapping: {
        name: '{{previousOutput.data.name}}',
        email: '{{previousOutput.data.email}}',
      },
    },
  },
  {
    name: 'math',
    hint: 'Perform arithmetic (add, subtract, multiply, divide, round) on a & b or values[].',
    exampleParams: { operation: 'multiply', a: 10, b: 2 },
  },
  {
    name: 'formatDate',
    hint: 'Format a date (or current time) into ISO, unix, date, and locale strings. Supports offsetDays / offsetMs.',
    exampleParams: { offsetDays: 1 },
  },
  {
    name: 'generateId',
    hint: 'Generate a real UUID v4 with an optional prefix.',
    exampleParams: { prefix: 'req' },
  },
  {
    name: 'hash',
    hint: 'Compute a SHA-256 hash or HMAC signature of params.value.',
    exampleParams: { value: '{{previousOutput.data.email}}', algorithm: 'sha256' },
  },
  {
    name: 'text',
    hint: 'String operations: uppercase, lowercase, trim, split, replace, slice.',
    exampleParams: { operation: 'uppercase', value: '{{previousOutput.data.name}}' },
  },
  {
    name: 'echo',
    hint: 'Returns params and inputData as-is for debugging.',
    exampleParams: {},
  },
];

function FieldHint({
  text,
  align = 'left',
}: {
  text: string;
  align?: 'left' | 'right';
}) {
  return (
    <span className="group/hint relative inline-flex items-center align-middle">
      <button
        type="button"
        tabIndex={0}
        aria-label={text}
        className="ml-1.5 text-slate-500 transition hover:text-indigo-400 focus:text-indigo-400 focus:outline-none"
      >
        <HelpCircle className="h-3.5 w-3.5" />
      </button>
      <span
        role="tooltip"
        className={`pointer-events-none absolute bottom-full z-50 mb-1.5 w-56 rounded-lg border border-slate-700 bg-slate-900 px-2.5 py-2 text-[11px] leading-relaxed font-normal text-slate-200 shadow-xl opacity-0 transition-opacity duration-150 group-hover/hint:opacity-100 group-focus-within/hint:opacity-100 ${
          align === 'right' ? 'right-0' : 'left-0'
        }`}
      >
        {text}
      </span>
    </span>
  );
}

export function StepInspector({
  step,
  allSteps,
  onChange,
  onDelete,
  onClose,
}: StepInspectorProps) {
  const cfg = step.config ?? {};
  const [paramsText, setParamsText] = useState(
    JSON.stringify(cfg.params ?? {}, null, 2),
  );
  const [headersText, setHeadersText] = useState(
    JSON.stringify(cfg.headers ?? {}, null, 2),
  );
  const [bodyText, setBodyText] = useState(
    cfg.body !== undefined
      ? typeof cfg.body === 'string'
        ? cfg.body
        : JSON.stringify(cfg.body, null, 2)
      : '',
  );
  const [jsonError, setJsonError] = useState<string | null>(null);

  useEffect(() => {
    const c = step.config ?? {};
    setParamsText(JSON.stringify(c.params ?? {}, null, 2));
    setHeadersText(JSON.stringify(c.headers ?? {}, null, 2));
    setBodyText(
      c.body !== undefined
        ? typeof c.body === 'string'
          ? c.body
          : JSON.stringify(c.body, null, 2)
        : '',
    );
    setJsonError(null);
  }, [step.stepOrder]);

  const updateConfig = (patch: Partial<StepConfig>) => {
    onChange({
      ...step,
      config: {
        ...(step.config ?? {}),
        ...patch,
      },
    });
  };

  const otherSteps = allSteps.filter((s) => s.stepOrder !== step.stepOrder);
  const dependsOn = cfg.dependsOn ?? [];

  const toggleDependency = (depOrder: number) => {
    const next = dependsOn.includes(depOrder)
      ? dependsOn.filter((d) => d !== depOrder)
      : [...dependsOn, depOrder];
    updateConfig({ dependsOn: next.length > 0 ? next : undefined });
  };

  return (
    <aside className="fixed inset-0 z-40 flex h-full w-full shrink-0 flex-col border-l border-slate-800 bg-[#111827] md:static md:z-auto md:w-88">
      <div className="flex items-center justify-between border-b border-slate-800 px-4 py-3">
        <div>
          <h3 className="text-sm font-semibold text-slate-100">
            Step #{step.stepOrder}
          </h3>
          <p className="text-xs text-slate-400">Configure step parameters</p>
        </div>
        <button
          onClick={onClose}
          className="rounded-md p-1 text-slate-400 hover:bg-slate-800 hover:text-slate-200"
        >
          <X className="h-4 w-4" />
        </button>
      </div>

      <div className="flex-1 space-y-4 overflow-y-auto p-4 text-xs">
        <div>
          <label className="mb-1 block font-medium text-slate-300">Name</label>
          <input
            type="text"
            value={step.name}
            onChange={(e) => onChange({ ...step, name: e.target.value })}
            className="w-full rounded-md border border-slate-700 bg-[#0b0f17] px-2.5 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
          />
        </div>

        <div className="grid grid-cols-2 gap-3">
          <div>
            <label className="mb-1 block font-medium text-slate-300">Type</label>
            <select
              value={step.type}
              onChange={(e) =>
                onChange({
                  ...step,
                  type: e.target.value as WorkFlowStepsType,
                })
              }
              className="w-full rounded-md border border-slate-700 bg-[#0b0f17] px-2 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              <option value="FUNCTION">FUNCTION</option>
              <option value="HTTP">HTTP</option>
              <option value="EMAIL">EMAIL</option>
              <option value="DELAY">DELAY</option>
              <option value="DISCORD">DISCORD</option>
              <option value="CONDITION">CONDITION</option>
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-300">
              Step Order
            </label>
            <input
              type="number"
              min={1}
              value={step.stepOrder}
              disabled
              className="w-full rounded-md border border-slate-800 bg-[#0d1320] px-2.5 py-1.5 text-slate-500"
            />
          </div>
        </div>

        {/* Type-specific settings */}
        {step.type === 'FUNCTION' && (
          <>
            <div>
              <label className="mb-1 flex items-center font-medium text-slate-300">
                Handler
                <FieldHint
                  text={
                    BUILTIN_HANDLERS.find((h) => h.name === (cfg.handler ?? 'transform'))
                      ?.hint ?? 'Built-in utility function to execute.'
                  }
                />
              </label>
              <select
                value={cfg.handler ?? 'transform'}
                onChange={(e) => {
                  const selected = BUILTIN_HANDLERS.find(
                    (h) => h.name === e.target.value,
                  );
                  if (selected) {
                    setParamsText(JSON.stringify(selected.exampleParams, null, 2));
                    setJsonError(null);
                    updateConfig({
                      handler: selected.name,
                      params: selected.exampleParams,
                    });
                  } else {
                    updateConfig({ handler: e.target.value });
                  }
                }}
                className="w-full rounded-md border border-slate-700 bg-[#0b0f17] px-2 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
              >
                {BUILTIN_HANDLERS.map((h) => (
                  <option key={h.name} value={h.name}>
                    {h.name}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="mb-1 flex items-center font-medium text-slate-300">
                Params (JSON)
                <FieldHint text="JSON parameters passed to the selected handler. Supports {{previousOutput.*}} and {{steps.1.*}}." />
              </label>
              <textarea
                rows={5}
                value={paramsText}
                onChange={(e) => {
                  setParamsText(e.target.value);
                  try {
                    const parsed = JSON.parse(e.target.value || '{}');
                    setJsonError(null);
                    updateConfig({ params: parsed });
                  } catch {
                    setJsonError('Invalid params JSON');
                  }
                }}
                className="w-full rounded-md border border-slate-700 bg-[#0b0f17] p-2 font-mono text-[11px] text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </>
        )}

        {step.type === 'HTTP' && (
          <>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="mb-1 block font-medium text-slate-300">
                  Method
                </label>
                <select
                  value={(cfg.method ?? 'GET').toUpperCase()}
                  onChange={(e) => updateConfig({ method: e.target.value })}
                  className="w-full rounded-md border border-slate-700 bg-[#0b0f17] px-2 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="GET">GET</option>
                  <option value="POST">POST</option>
                  <option value="PUT">PUT</option>
                  <option value="PATCH">PATCH</option>
                  <option value="DELETE">DELETE</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="mb-1 flex items-center font-medium text-slate-300">
                  URL
                  <FieldHint
                    align="right"
                    text="Target endpoint. Supports variables like {{previousOutput.data.url}} or {{steps.1.data.id}}."
                  />
                </label>
                <input
                  type="text"
                  placeholder="https://httpbin.org/post"
                  value={cfg.url ?? ''}
                  onChange={(e) => updateConfig({ url: e.target.value })}
                  className="w-full rounded-md border border-slate-700 bg-[#0b0f17] px-2.5 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
                />
              </div>
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-300">
                Headers (JSON)
              </label>
              <textarea
                rows={3}
                value={headersText}
                onChange={(e) => {
                  setHeadersText(e.target.value);
                  try {
                    const parsed = JSON.parse(e.target.value || '{}');
                    setJsonError(null);
                    updateConfig({ headers: parsed });
                  } catch {
                    setJsonError('Invalid headers JSON');
                  }
                }}
                className="w-full rounded-md border border-slate-700 bg-[#0b0f17] p-2 font-mono text-[11px] text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 flex items-center font-medium text-slate-300">
                Body (JSON or string)
                <FieldHint text="Request payload. Use {{previousOutput.data}} or {{steps.1.data.name}} to pass data from earlier steps." />
              </label>
              <textarea
                rows={4}
                value={bodyText}
                onChange={(e) => {
                  const val = e.target.value;
                  setBodyText(val);
                  if (!val.trim()) {
                    setJsonError(null);
                    updateConfig({ body: undefined });
                    return;
                  }
                  try {
                    const parsed = JSON.parse(val);
                    setJsonError(null);
                    updateConfig({ body: parsed });
                  } catch {
                    // allow plain string body if not valid JSON
                    setJsonError(null);
                    updateConfig({ body: val });
                  }
                }}
                className="w-full rounded-md border border-slate-700 bg-[#0b0f17] p-2 font-mono text-[11px] text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </>
        )}

        {step.type === 'EMAIL' && (
          <>
            <div>
              <label className="mb-1 flex items-center font-medium text-slate-300">
                To
                <FieldHint text="Enter an email address directly (e.g. alice@example.com) or use {{previousOutput.data.email}}." />
              </label>
              <input
                type="text"
                placeholder="recipient@example.com"
                value={cfg.to ?? ''}
                onChange={(e) => updateConfig({ to: e.target.value })}
                className="w-full rounded-md border border-slate-700 bg-[#0b0f17] px-2.5 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-300">
                Subject
              </label>
              <input
                type="text"
                placeholder="Order {{workflowInput.orderId}} confirmed"
                value={cfg.subject ?? ''}
                onChange={(e) => updateConfig({ subject: e.target.value })}
                className="w-full rounded-md border border-slate-700 bg-[#0b0f17] px-2.5 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 flex items-center font-medium text-slate-300">
                Body (Text)
                <FieldHint text="Email body. Insert previous step data with {{previousOutput.data.name}} or {{steps.1.data}}." />
              </label>
              <textarea
                rows={3}
                placeholder="Hello, your order {{workflowInput.orderId}} is confirmed."
                value={cfg.text ?? ''}
                onChange={(e) => updateConfig({ text: e.target.value })}
                className="w-full rounded-md border border-slate-700 bg-[#0b0f17] px-2.5 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </>
        )}

        {step.type === 'DELAY' && (
          <div>
            <label className="mb-1 block font-medium text-slate-300">
              Delay (ms)
            </label>
            <input
              type="number"
              min={0}
              value={cfg.delayMs ?? 1000}
              onChange={(e) =>
                updateConfig({ delayMs: Math.max(0, Number(e.target.value)) })
              }
              className="w-full rounded-md border border-slate-700 bg-[#0b0f17] px-2.5 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
            />
          </div>
        )}

        {step.type === 'DISCORD' && (
          <>
            <div>
              <label className="mb-1 flex items-center font-medium text-slate-300">
                Webhook URL
                <FieldHint text="Discord channel Webhook URL (Server Settings → Integrations → Webhooks). Optional if DISCORD_WEBHOOK_URL is set in .env." />
              </label>
              <input
                type="text"
                placeholder="https://discord.com/api/webhooks/..."
                value={cfg.webhookUrl ?? ''}
                onChange={(e) => updateConfig({ webhookUrl: e.target.value })}
                className="w-full rounded-md border border-slate-700 bg-[#0b0f17] px-2.5 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 block font-medium text-slate-300">
                Username (optional)
              </label>
              <input
                type="text"
                placeholder="Workflow Bot"
                value={cfg.username ?? ''}
                onChange={(e) => updateConfig({ username: e.target.value })}
                className="w-full rounded-md border border-slate-700 bg-[#0b0f17] px-2.5 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div>
              <label className="mb-1 flex items-center font-medium text-slate-300">
                Message Content
                <FieldHint text="Message sent to Discord (max 2000 chars). Supports {{previousOutput.data.name}} or {{steps.1.data}}." />
              </label>
              <textarea
                rows={3}
                placeholder="Order {{workflowInput.orderId}} processed!"
                value={cfg.content ?? ''}
                onChange={(e) => updateConfig({ content: e.target.value })}
                className="w-full rounded-md border border-slate-700 bg-[#0b0f17] px-2.5 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
          </>
        )}

        {step.type === 'CONDITION' && (
          <>
            <div className="rounded-lg border border-pink-500/20 bg-pink-500/5 px-2.5 py-2 text-[11px] leading-relaxed text-slate-300">
              <p className="font-medium text-pink-300">How Condition works</p>
              <p className="mt-0.5 text-slate-400">
                Compare any value using{' '}
                <code className="text-slate-200">{'{{previousOutput.data.field}}'}</code>{' '}
                or{' '}
                <code className="text-slate-200">{'{{steps.1.data.field}}'}</code>
                , then choose which step runs when true or false.
              </p>
            </div>
            <div>
              <label className="mb-1 flex items-center font-medium text-slate-300">
                Left Value
                <FieldHint text="Value to check. Examples: {{previousOutput.data.email}}, {{previousOutput.statusCode}}, {{steps.1.data.amount}}, or a plain value." />
              </label>
              <input
                type="text"
                placeholder="{{previousOutput.data.status}}"
                value={cfg.left !== undefined ? String(cfg.left) : ''}
                onChange={(e) => updateConfig({ left: e.target.value })}
                className="w-full rounded-md border border-slate-700 bg-[#0b0f17] px-2.5 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
              />
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 flex items-center font-medium text-slate-300">
                  Operator
                  <FieldHint text="Comparison rule: Equals/Not Equals compare text or numbers; gt/lt compare numbers; Contains checks substrings; Is Truthy checks non-empty." />
                </label>
                <select
                  value={cfg.operator ?? 'eq'}
                  onChange={(e) => updateConfig({ operator: e.target.value })}
                  className="w-full rounded-md border border-slate-700 bg-[#0b0f17] px-2 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="eq">Equals (eq)</option>
                  <option value="neq">Not Equals (neq)</option>
                  <option value="gt">Greater Than (gt)</option>
                  <option value="gte">Greater or Equal (gte)</option>
                  <option value="lt">Less Than (lt)</option>
                  <option value="lte">Less or Equal (lte)</option>
                  <option value="contains">Contains</option>
                  <option value="truthy">Is Truthy</option>
                </select>
              </div>
              <div>
                <label className="mb-1 flex items-center font-medium text-slate-300">
                  Right Value
                  <FieldHint
                    align="right"
                    text="Value to compare against (e.g. 200, active, @gmail.com, or {{steps.1.data.id}}). Not needed for 'Is Truthy'."
                  />
                </label>
                <input
                  type="text"
                  placeholder="active"
                  value={cfg.right !== undefined ? String(cfg.right) : ''}
                  onChange={(e) => updateConfig({ right: e.target.value })}
                  disabled={(cfg.operator ?? 'eq') === 'truthy'}
                  className="w-full rounded-md border border-slate-700 bg-[#0b0f17] px-2.5 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none disabled:opacity-50"
                />
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="mb-1 flex items-center font-medium text-slate-300">
                  True → Step
                  <FieldHint text="Step to run if the condition is true. The False step will be skipped automatically." />
                </label>
                <select
                  value={cfg.condition?.trueStepOrder ?? ''}
                  onChange={(e) =>
                    updateConfig({
                      condition: {
                        ...(cfg.condition ?? {}),
                        trueStepOrder: e.target.value
                          ? Number(e.target.value)
                          : undefined,
                      },
                    })
                  }
                  className="w-full rounded-md border border-slate-700 bg-[#0b0f17] px-2 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">None</option>
                  {otherSteps.map((s) => (
                    <option key={s.stepOrder} value={s.stepOrder}>
                      #{s.stepOrder} {s.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="mb-1 flex items-center font-medium text-slate-300">
                  False → Step
                  <FieldHint
                    align="right"
                    text="Step to run if the condition is false. The True step will be skipped automatically."
                  />
                </label>
                <select
                  value={cfg.condition?.falseStepOrder ?? ''}
                  onChange={(e) =>
                    updateConfig({
                      condition: {
                        ...(cfg.condition ?? {}),
                        falseStepOrder: e.target.value
                          ? Number(e.target.value)
                          : undefined,
                      },
                    })
                  }
                  className="w-full rounded-md border border-slate-700 bg-[#0b0f17] px-2 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
                >
                  <option value="">None</option>
                  {otherSteps.map((s) => (
                    <option key={s.stepOrder} value={s.stepOrder}>
                      #{s.stepOrder} {s.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </>
        )}

        {jsonError && (
          <p className="rounded bg-rose-500/15 px-2 py-1 text-[11px] text-rose-400">
            {jsonError}
          </p>
        )}

        {/* DAG Routing */}
        <div className="border-t border-slate-800 pt-3">
          <label className="mb-1.5 block font-medium text-slate-300">
            Depends On (upstream steps)
          </label>
          {otherSteps.length === 0 ? (
            <p className="text-slate-500">No other steps in workflow.</p>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {otherSteps.map((other) => {
                const active = dependsOn.includes(other.stepOrder);
                return (
                  <button
                    key={other.stepOrder}
                    type="button"
                    onClick={() => toggleDependency(other.stepOrder)}
                    className={`rounded-md border px-2 py-1 text-[11px] transition ${
                      active
                        ? 'border-indigo-500 bg-indigo-500/15 text-indigo-300'
                        : 'border-slate-700 bg-[#0b0f17] text-slate-400 hover:border-slate-500'
                    }`}
                  >
                    #{other.stepOrder} {other.name}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="grid grid-cols-2 gap-2">
          <div>
            <label className="mb-1 block font-medium text-slate-300">
              Next Step Order
            </label>
            <select
              value={cfg.nextStepOrder ?? ''}
              onChange={(e) =>
                updateConfig({
                  nextStepOrder: e.target.value
                    ? Number(e.target.value)
                    : undefined,
                })
              }
              className="w-full rounded-md border border-slate-700 bg-[#0b0f17] px-2 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              <option value="">None</option>
              {otherSteps.map((s) => (
                <option key={s.stepOrder} value={s.stepOrder}>
                  #{s.stepOrder} {s.name}
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="mb-1 block font-medium text-slate-300">
              On Failure Step
            </label>
            <select
              value={cfg.onFailureStepOrder ?? ''}
              onChange={(e) =>
                updateConfig({
                  onFailureStepOrder: e.target.value
                    ? Number(e.target.value)
                    : undefined,
                })
              }
              className="w-full rounded-md border border-slate-700 bg-[#0b0f17] px-2 py-1.5 text-slate-100 focus:border-indigo-500 focus:outline-none"
            >
              <option value="">None</option>
              {otherSteps.map((s) => (
                <option key={s.stepOrder} value={s.stepOrder}>
                  #{s.stepOrder} {s.name}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="border-t border-slate-800 p-3">
        <button
          type="button"
          onClick={() => onDelete(step.stepOrder)}
          className="flex w-full items-center justify-center gap-1.5 rounded-md border border-rose-500/40 bg-rose-500/10 py-1.5 text-xs font-medium text-rose-400 hover:bg-rose-500/20"
        >
          <Trash2 className="h-3.5 w-3.5" />
          Delete Step
        </button>
      </div>
    </aside>
  );
}

