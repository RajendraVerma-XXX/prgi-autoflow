export interface WorkflowDefinition {
  id: WorkflowId;
  title: string;
  spec: string;
  project?: string;
  dependsOn: readonly WorkflowId[];
  contextFrom?: readonly WorkflowId[];
  contextKeys?: readonly string[];
  standalone: boolean;
}

export type ValidatedWorkflowDefinition<TId extends WorkflowId> = Omit<
  WorkflowDefinition,
  "id" | "dependsOn" | "contextFrom"
> & {
  id: TId;
  dependsOn: readonly Exclude<WorkflowId, TId>[];
  contextFrom?: readonly Exclude<WorkflowId, TId>[];
};

export type WorkflowRegistry = Readonly<Record<WorkflowId, WorkflowDefinition>>;

export interface WorkflowValidationIssue {
  workflowId: string;
  field:
    | "id"
    | "title"
    | "spec"
    | "dependsOn"
    | "contextFrom"
    | "contextKeys"
    | "standalone";
  message: string;
}

export class WorkflowRegistryError extends Error {
  public readonly issues: readonly WorkflowValidationIssue[];

  constructor(issues: readonly WorkflowValidationIssue[]) {
    const summary = issues
      .map((issue) => `[${issue.workflowId}.${issue.field}] ${issue.message}`)
      .join("; ");
    super(`Invalid workflow registry: ${summary}`);
    this.name = "WorkflowRegistryError";
    this.issues = issues;
  }
}

export interface WorkflowReadiness {
  ready: boolean;
  missingDependencies: WorkflowId[];
  satisfiedDependencies: WorkflowId[];
}

const ALL_WORKFLOW_IDS: readonly WorkflowId[] = [
  "signup",
  "publisher-profile",
  "registration-part-a",
  "registration-part-b",
  "printer-keeper",
  "new-edition",
  "new-edition-printer",
  "new-edition-printer-approval-owner-esign",
  "submit-sa",
  "revise-registration",
  "regularity",
  "help-desk",
  "help-desk-gr",
  "scanner",
  "owner-transfer-request",
  "ceasing-request",
  "new-edition-registration",
  "printer-publisher-submit",
  "printer-publisher-dm-approval",
  "application-signup",
  "application-title-registration",
  "title-verification-invite-publisher",
  "pr-verification-flow",
  "title-verification-full",
];

const WORKFLOW_ID_SET = new Set<string>(ALL_WORKFLOW_IDS);

export function isWorkflowId(value: unknown): value is WorkflowId {
  return typeof value === "string" && WORKFLOW_ID_SET.has(value);
}

function getDefinition(
  registry: Partial<Record<WorkflowId, WorkflowDefinition>>,
  id: WorkflowId,
): WorkflowDefinition {
  const def = registry[id];
  if (!def) {
    throw new Error(`Workflow definition not found for "${id}".`);
  }
  return def;
}

/**
 * Validates all workflow definitions for structural integrity, valid references,
 * non-self dependencies, and absence of dependency cycles.
 */
export function validateWorkflowRegistry(
  registry: Partial<Record<WorkflowId, WorkflowDefinition>>,
): WorkflowValidationIssue[] {
  const issues: WorkflowValidationIssue[] = [];

  for (const id of ALL_WORKFLOW_IDS) {
    const def = registry[id];

    if (!def) {
      issues.push({
        workflowId: id,
        field: "id",
        message: "Missing workflow definition in registry.",
      });
      continue;
    }

    if (def.id !== id) {
      issues.push({
        workflowId: id,
        field: "id",
        message: `Definition id "${String(def.id)}" does not match registry key "${id}".`,
      });
    }

    if (typeof def.title !== "string" || def.title.trim().length === 0) {
      issues.push({
        workflowId: id,
        field: "title",
        message: "Workflow title must be a non-empty string.",
      });
    }

    if (typeof def.spec !== "string" || def.spec.trim().length === 0) {
      issues.push({
        workflowId: id,
        field: "spec",
        message: "Workflow spec must be a non-empty string.",
      });
    }

    if (!Array.isArray(def.dependsOn)) {
      issues.push({
        workflowId: id,
        field: "dependsOn",
        message: "dependsOn must be an array of WorkflowId values.",
      });
    } else {
      const seenDeps = new Set<string>();
      for (const dep of def.dependsOn) {
        if (!isWorkflowId(dep)) {
          issues.push({
            workflowId: id,
            field: "dependsOn",
            message: `Invalid dependency "${String(dep)}".`,
          });
          continue;
        }
        if (dep === id) {
          issues.push({
            workflowId: id,
            field: "dependsOn",
            message: "Workflow cannot depend on itself.",
          });
        }
        if (seenDeps.has(dep)) {
          issues.push({
            workflowId: id,
            field: "dependsOn",
            message: `Duplicate dependency "${dep}".`,
          });
        }
        seenDeps.add(dep);
      }

      if (!def.standalone && def.dependsOn.length === 0) {
        issues.push({
          workflowId: id,
          field: "standalone",
          message:
            "Non-standalone workflow should declare at least one dependency in dependsOn.",
        });
      }
    }

    if (def.contextFrom !== undefined) {
      if (!Array.isArray(def.contextFrom)) {
        issues.push({
          workflowId: id,
          field: "contextFrom",
          message: "contextFrom must be an array of WorkflowId values.",
        });
      } else {
        const seenSources = new Set<string>();
        for (const source of def.contextFrom) {
          if (!isWorkflowId(source)) {
            issues.push({
              workflowId: id,
              field: "contextFrom",
              message: `Invalid context source "${String(source)}".`,
            });
            continue;
          }
          if (source === id) {
            issues.push({
              workflowId: id,
              field: "contextFrom",
              message: "Workflow cannot read context from itself.",
            });
          }
          if (seenSources.has(source)) {
            issues.push({
              workflowId: id,
              field: "contextFrom",
              message: `Duplicate context source "${source}".`,
            });
          }
          seenSources.add(source);
        }
      }
    }

    if (def.contextKeys !== undefined) {
      if (!Array.isArray(def.contextKeys)) {
        issues.push({
          workflowId: id,
          field: "contextKeys",
          message: "contextKeys must be an array of strings.",
        });
      } else {
        const seenKeys = new Set<string>();
        for (const key of def.contextKeys) {
          if (typeof key !== "string" || key.trim().length === 0) {
            issues.push({
              workflowId: id,
              field: "contextKeys",
              message: "Context key must be a non-empty string.",
            });
            continue;
          }
          if (seenKeys.has(key)) {
            issues.push({
              workflowId: id,
              field: "contextKeys",
              message: `Duplicate context key "${key}".`,
            });
          }
          seenKeys.add(key);
        }
      }
    }
  }

  // Cycle detection across all valid definitions
  const state = new Map<WorkflowId, "visiting" | "visited">();
  const stack: WorkflowId[] = [];

  function detectCycle(current: WorkflowId): void {
    const currentState = state.get(current);
    if (currentState === "visited") return;

    const currentDef = registry[current];
    if (!currentDef || !Array.isArray(currentDef.dependsOn)) return;

    if (currentState === "visiting") {
      const cycleStart = stack.indexOf(current);
      const cyclePath = [...stack.slice(cycleStart), current].join(" -> ");
      issues.push({
        workflowId: current,
        field: "dependsOn",
        message: `Circular dependency detected: ${cyclePath}`,
      });
      return;
    }

    state.set(current, "visiting");
    stack.push(current);

    for (const dep of currentDef.dependsOn) {
      if (isWorkflowId(dep) && registry[dep]) {
        detectCycle(dep);
      }
    }

    stack.pop();
    state.set(current, "visited");
  }

  for (const id of ALL_WORKFLOW_IDS) {
    if (registry[id]) {
      detectCycle(id);
    }
  }

  return issues;
}

/**
 * Defines and validates a complete WorkflowRegistry at startup.
 * Throws WorkflowRegistryError if any definition is invalid or cyclic.
 */
export function defineWorkflows(workflows: {
  [K in WorkflowId]: ValidatedWorkflowDefinition<K>;
}): WorkflowRegistry {
  const issues = validateWorkflowRegistry(workflows);
  if (issues.length > 0) {
    throw new WorkflowRegistryError(issues);
  }
  return Object.freeze({ ...workflows });
}

/**
 * Returns prerequisite workflows followed by `targetId` in execution order.
 * Throws a descriptive error if a cycle or missing workflow is encountered.
 */
export function resolveExecutionOrder(
  targetId: WorkflowId,
  registry: WorkflowRegistry,
): WorkflowId[] {
  if (!isWorkflowId(targetId)) {
    throw new Error(`Invalid workflow ID "${String(targetId)}".`);
  }

  const visited = new Set<WorkflowId>();
  const activePath: WorkflowId[] = [];
  const order: WorkflowId[] = [];

  function dfs(id: WorkflowId): void {
    if (visited.has(id)) return;

    const cycleIndex = activePath.indexOf(id);
    if (cycleIndex !== -1) {
      const cycle = [...activePath.slice(cycleIndex), id].join(" -> ");
      throw new Error(`Cannot resolve execution order due to cycle: ${cycle}`);
    }

    const def = getDefinition(registry, id);
    activePath.push(id);

    for (const dep of def.dependsOn ?? []) {
      if (!isWorkflowId(dep)) {
        throw new Error(
          `Workflow "${id}" references invalid dependency "${String(dep)}".`,
        );
      }
      dfs(dep);
    }

    activePath.pop();
    visited.add(id);
    order.push(id);
  }

  dfs(targetId);
  return order;
}

/**
 * Evaluates whether a workflow's direct dependencies are satisfied.
 * Ignores unknown/untrusted entries in `completedWorkflows`.
 */
export function evaluateWorkflowReadiness(
  targetId: WorkflowId,
  completedWorkflows: Iterable<unknown>,
  registry: WorkflowRegistry,
): WorkflowReadiness {
  const def = getDefinition(registry, targetId);

  const completedSet = new Set<WorkflowId>();
  for (const item of completedWorkflows) {
    if (isWorkflowId(item)) {
      completedSet.add(item);
    }
  }

  const uniqueDeps = Array.from(new Set(def.dependsOn ?? []));
  const satisfiedDependencies = uniqueDeps.filter((dep) =>
    completedSet.has(dep),
  );
  const missingDependencies = uniqueDeps.filter(
    (dep) => !completedSet.has(dep),
  );

  return {
    ready: missingDependencies.length === 0,
    missingDependencies,
    satisfiedDependencies,
  };
}

/**
 * Collects unique context keys declared by `targetId` and any workflows
 * listed in its `contextFrom` array.
 */
export function collectContextKeys(
  targetId: WorkflowId,
  registry: WorkflowRegistry,
): string[] {
  const def = getDefinition(registry, targetId);
  const keys = new Set<string>();

  for (const sourceId of def.contextFrom ?? []) {
    if (!isWorkflowId(sourceId)) {
      throw new Error(
        `Workflow "${targetId}" references invalid context source "${String(sourceId)}".`,
      );
    }
    const sourceDef = registry[sourceId];
    for (const key of sourceDef?.contextKeys ?? []) {
      if (typeof key === "string" && key.trim().length > 0) {
        keys.add(key);
      }
    }
  }

  for (const key of def.contextKeys ?? []) {
    if (typeof key === "string" && key.trim().length > 0) {
      keys.add(key);
    }
  }

  return Array.from(keys);
}

export type WorkflowId =
  | "signup"
  | "publisher-profile"
  | "registration-part-a"
  | "registration-part-b"
  | "printer-keeper"
  | "new-edition"
  | "new-edition-printer"
  | "new-edition-printer-approval-owner-esign"
  | "submit-sa"
  | "revise-registration"
  | "regularity"
  | "help-desk"
  | "help-desk-gr"
  | "scanner"
  | "owner-transfer-request"
  | "ceasing-request"
  | "new-edition-registration"
  | "printer-publisher-submit"
  | "printer-publisher-dm-approval"
  | "application-signup"
  | "application-title-registration"
  | "title-verification-invite-publisher"
  | "pr-verification-flow"
  | "title-verification-full";