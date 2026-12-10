import type { WorkflowId } from "../core/types/workflow";
import { workflowContext, type PrgiWorkflowContext } from "./context-store";

export interface ContextTransportCallbacks<T = unknown> {
  onSend?: (workflowId: WorkflowId, payload: T) => void | Promise<void>;
  onReceive?: (workflowId: WorkflowId, context: Readonly<PrgiWorkflowContext>) => void | Promise<void>;
}

export class PrgiContextTransport {
  constructor(private readonly store = workflowContext) {}

  async send<T extends Partial<PrgiWorkflowContext>>(
    workflowId: WorkflowId,
    payload: T,
    callbacks: ContextTransportCallbacks<T> = {},
  ): Promise<PrgiWorkflowContext> {
    const next = this.store.merge(workflowId, payload);
    await callbacks.onSend?.(workflowId, payload);
    return next;
  }

  async receive<T = unknown>(
    workflowId: WorkflowId,
    requiredKeys: readonly string[] = [],
    callbacks: ContextTransportCallbacks<T> = {},
  ): Promise<Readonly<PrgiWorkflowContext>> {
    const context = requiredKeys.length ? this.store.require(requiredKeys) : this.store.read();
    await callbacks.onReceive?.(workflowId, context);
    return context;
  }

  async transfer<T extends Partial<PrgiWorkflowContext>>(
    producer: WorkflowId,
    consumer: WorkflowId,
    payload: T,
    callbacks: ContextTransportCallbacks<T> = {},
  ): Promise<Readonly<PrgiWorkflowContext>> {
    await this.send(producer, payload, callbacks);
    return this.receive<T>(consumer, [], callbacks);
  }
}

export const prgiContextTransport = new PrgiContextTransport();
