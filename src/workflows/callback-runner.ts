import type { Page, TestInfo } from "@playwright/test";

export type RecursiveWorkflowStatus = "running" | "completed" | "failed" | "skipped";

export interface RecursiveWorkflowContext {
  page: Page;
  testInfo?: TestInfo;
  values: Map<string, unknown>;
}

export interface RecursiveWorkflowNode {
  id: string;
  run?: (context: RecursiveWorkflowContext) => Promise<unknown>;
  children?: readonly RecursiveWorkflowNode[];
  when?: (context: RecursiveWorkflowContext) => boolean | Promise<boolean>;
}

export interface RecursiveWorkflowCallbacks {
  onStart?: (node: RecursiveWorkflowNode, depth: number, context: RecursiveWorkflowContext) => void | Promise<void>;
  onComplete?: (node: RecursiveWorkflowNode, depth: number, result: unknown, context: RecursiveWorkflowContext) => void | Promise<void>;
  onSkip?: (node: RecursiveWorkflowNode, depth: number, context: RecursiveWorkflowContext) => void | Promise<void>;
  onError?: (node: RecursiveWorkflowNode, depth: number, error: Error, context: RecursiveWorkflowContext) => void | Promise<void>;
  onFinally?: (node: RecursiveWorkflowNode, depth: number, status: RecursiveWorkflowStatus, context: RecursiveWorkflowContext) => void | Promise<void>;
}

export interface RecursiveWorkflowResult {
  completed: string[];
  skipped: string[];
  failed?: { id: string; message: string };
}

export async function runRecursiveWorkflow(
  nodes: readonly RecursiveWorkflowNode[],
  context: RecursiveWorkflowContext,
  callbacks: RecursiveWorkflowCallbacks = {},
): Promise<RecursiveWorkflowResult> {
  const result: RecursiveWorkflowResult = { completed: [], skipped: [] };

  const visit = async (node: RecursiveWorkflowNode, depth: number): Promise<boolean> => {
    if (node.when && !(await node.when(context))) {
      result.skipped.push(node.id);
      await callbacks.onSkip?.(node, depth, context);
      await callbacks.onFinally?.(node, depth, "skipped", context);
      return true;
    }

    let status: RecursiveWorkflowStatus = "running";
    try {
      await callbacks.onStart?.(node, depth, context);
      if (node.run) {
        const value = await node.run(context);
        context.values.set(node.id, value);
      }

      for (const child of node.children ?? []) {
        const success = await visit(child, depth + 1);
        if (!success) {
          status = "failed";
          return false;
        }
      }

      status = "completed";
      result.completed.push(node.id);
      await callbacks.onComplete?.(node, depth, context.values.get(node.id), context);
      return true;
    } catch (cause) {
      const error = cause instanceof Error ? cause : new Error(String(cause));
      status = "failed";
      result.failed = { id: node.id, message: error.message };
      await callbacks.onError?.(node, depth, error, context);
      return false;
    } finally {
      await callbacks.onFinally?.(node, depth, status, context);
    }
  };

  for (const node of nodes) {
    if (!(await visit(node, 0))) break;
  }
  return result;
}
