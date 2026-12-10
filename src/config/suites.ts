import type { WorkflowId } from "../core/types/workflow";
import { listWorkflows } from "../workflows/registry";

export type SuiteId = "signup" | "registration" | "full";

export interface SuiteDefinition {
  id: SuiteId;
  title: string;
  workflows: readonly WorkflowId[];
  defaultNoDeps: boolean;
}

const suites: Readonly<Record<SuiteId, SuiteDefinition>> = {
  signup: {
    id: "signup",
    title: "Prgi Signup Automation Testing",
    workflows: ["signup"],
    defaultNoDeps: true,
  },
  registration: {
    id: "registration",
    title: "Prgi Registration Automation Testing ",
    workflows: ["registration-part-a", "registration-part-b"],
    defaultNoDeps: true,
  },
  full: {
    id: "full",
    title: "Prgi complete Automation Testing",
    workflows: listWorkflows().map((workflow) => workflow.id),
    defaultNoDeps: false,
  },
};

export function getSuite(id: string): SuiteDefinition {
  if (!Object.prototype.hasOwnProperty.call(suites, id)) {
    throw new Error(`Unknown suite '${id}'. Available: ${Object.keys(suites).join(", ")}`);
  }
  return suites[id as SuiteId];
}

export function listSuites(): SuiteDefinition[] {
  return Object.values(suites);
}
