import type { StepPosition, WorkflowStep } from '../types/workflow';

/**
 * Computes clean left-to-right topological positions for workflow steps
 * based on dependsOn / nextStepOrder / onFailureStepOrder edges.
 */
export function computeDagLayout(
  steps: WorkflowStep[],
  force = false,
): Map<number, StepPosition> {
  const positions = new Map<number, StepPosition>();
  if (steps.length === 0) return positions;

  if (!force && steps.every((s) => s.config?.position)) {
    for (const s of steps) {
      if (s.config?.position) {
        positions.set(s.stepOrder, s.config.position);
      }
    }
    return positions;
  }

  const orderSet = new Set(steps.map((s) => s.stepOrder));
  const parents = new Map<number, Set<number>>();
  for (const order of orderSet) {
    parents.set(order, new Set());
  }

  for (const step of steps) {
    const deps = step.config?.dependsOn ?? [];
    for (const dep of deps) {
      if (orderSet.has(dep) && dep !== step.stepOrder) {
        parents.get(step.stepOrder)?.add(dep);
      }
    }
    if (
      typeof step.config?.nextStepOrder === 'number' &&
      orderSet.has(step.config.nextStepOrder)
    ) {
      parents.get(step.config.nextStepOrder)?.add(step.stepOrder);
    }
    if (
      typeof step.config?.onFailureStepOrder === 'number' &&
      orderSet.has(step.config.onFailureStepOrder)
    ) {
      parents.get(step.config.onFailureStepOrder)?.add(step.stepOrder);
    }
  }

  // Fallback to sequential order if no explicit edges exist
  const hasAnyEdges = Array.from(parents.values()).some((p) => p.size > 0);
  const sorted = [...steps].sort((a, b) => a.stepOrder - b.stepOrder);

  if (!hasAnyEdges) {
    sorted.forEach((step, idx) => {
      positions.set(step.stepOrder, {
        x: 120 + idx * 260,
        y: 220,
      });
    });
    return positions;
  }

  const depth = new Map<number, number>();
  const visiting = new Set<number>();

  const getDepth = (order: number): number => {
    if (depth.has(order)) return depth.get(order)!;
    if (visiting.has(order)) return 0;
    visiting.add(order);
    let maxParent = -1;
    for (const p of parents.get(order) ?? []) {
      maxParent = Math.max(maxParent, getDepth(p));
    }
    visiting.delete(order);
    const d = maxParent + 1;
    depth.set(order, d);
    return d;
  };

  for (const s of sorted) {
    getDepth(s.stepOrder);
  }

  const columns = new Map<number, number[]>();
  for (const s of sorted) {
    const col = depth.get(s.stepOrder) ?? 0;
    const list = columns.get(col) ?? [];
    list.push(s.stepOrder);
    columns.set(col, list);
  }

  const X_START = 100;
  const X_GAP = 320;
  const Y_CENTER = 240;
  const Y_GAP = 155;

  for (const [col, orders] of columns.entries()) {
    const totalHeight = (orders.length - 1) * Y_GAP;
    orders.forEach((order, rowIdx) => {
      positions.set(order, {
        x: X_START + col * X_GAP,
        y: Y_CENTER - totalHeight / 2 + rowIdx * Y_GAP,
      });
    });
  }

  return positions;
}

