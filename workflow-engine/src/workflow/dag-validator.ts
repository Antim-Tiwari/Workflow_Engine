import { BadRequestException } from '@nestjs/common';

export interface ValidatableStep {
  stepOrder: number;
  config?: Record<string, unknown>;
}

/**
 * Validates that workflow steps form a valid, acyclic directed graph (DAG):
 * - At least one step is defined
 * - All stepOrder values are unique
 * - All dependsOn / branching references point to existing stepOrders
 * - No cycles exist in dependency or routing edges
 */
export function validateWorkflowDag(steps: ValidatableStep[]): void {
  if (!steps || steps.length === 0) {
    throw new BadRequestException('Workflow must contain at least one step');
  }

  const orderSet = new Set<number>();
  for (const step of steps) {
    if (orderSet.has(step.stepOrder)) {
      throw new BadRequestException(
        `Duplicate stepOrder ${step.stepOrder} in workflow definition`,
      );
    }
    orderSet.add(step.stepOrder);
  }

  // Adjacency list for cycle detection (from -> to[])
  const edges = new Map<number, number[]>();
  for (const order of orderSet) {
    edges.set(order, []);
  }

  const addEdge = (from: number, to: number, label: string) => {
    if (!orderSet.has(to)) {
      throw new BadRequestException(
        `Step ${from} references unknown ${label} stepOrder ${to}`,
      );
    }
    if (from === to) {
      throw new BadRequestException(
        `Step ${from} cannot reference itself in ${label}`,
      );
    }
    edges.get(from)!.push(to);
  };

  for (const step of steps) {
    const config = step.config ?? {};

    if (config.dependsOn !== undefined) {
      if (!Array.isArray(config.dependsOn)) {
        throw new BadRequestException(
          `Step ${step.stepOrder} dependsOn must be an array of stepOrder numbers`,
        );
      }
      for (const dep of config.dependsOn) {
        if (typeof dep !== 'number' || !orderSet.has(dep)) {
          throw new BadRequestException(
            `Step ${step.stepOrder} dependsOn references unknown stepOrder ${String(dep)}`,
          );
        }
        if (dep === step.stepOrder) {
          throw new BadRequestException(
            `Step ${step.stepOrder} cannot depend on itself`,
          );
        }
        edges.get(dep)!.push(step.stepOrder);
      }
    }

    if (typeof config.nextStepOrder === 'number') {
      addEdge(step.stepOrder, config.nextStepOrder, 'nextStepOrder');
    }

    if (typeof config.onFailureStepOrder === 'number') {
      addEdge(step.stepOrder, config.onFailureStepOrder, 'onFailureStepOrder');
    }

    if (config.condition && typeof config.condition === 'object') {
      const cond = config.condition as Record<string, unknown>;
      if (typeof cond.trueStepOrder === 'number') {
        addEdge(step.stepOrder, cond.trueStepOrder, 'condition.trueStepOrder');
      }
      if (typeof cond.falseStepOrder === 'number') {
        addEdge(
          step.stepOrder,
          cond.falseStepOrder,
          'condition.falseStepOrder',
        );
      }
    }
  }

  // DFS cycle detection (0 = unvisited, 1 = visiting, 2 = visited)
  const state = new Map<number, number>();
  const hasCycle = (node: number): boolean => {
    state.set(node, 1);
    for (const next of edges.get(node) ?? []) {
      const nextState = state.get(next) ?? 0;
      if (nextState === 1) {
        return true;
      }
      if (nextState === 0 && hasCycle(next)) {
        return true;
      }
    }
    state.set(node, 2);
    return false;
  };

  for (const order of orderSet) {
    if ((state.get(order) ?? 0) === 0 && hasCycle(order)) {
      throw new BadRequestException(
        `Workflow definition contains a cycle involving stepOrder ${order}`,
      );
    }
  }
}
