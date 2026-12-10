import type { AgentTask } from "./types";

export class AgentTaskRegistry {
  private readonly tasks = new Map<string, AgentTask>();

  register(task: AgentTask): this {
    if (this.tasks.has(task.id)) throw new Error(`Agent task already registered: ${task.id}`);
    if (!/^[a-z0-9][a-z0-9._-]*$/i.test(task.id)) throw new Error(`Invalid agent task id: ${task.id}`);
    this.tasks.set(task.id, task);
    return this;
  }

  get(id: string): AgentTask {
    const task = this.tasks.get(id);
    if (!task) throw new Error(`Unknown agent task: ${id}`);
    return task;
  }

  list(): AgentTask[] {
    return [...this.tasks.values()];
  }

  resolve(taskIds: readonly string[]): AgentTask[] {
    const ordered: AgentTask[] = [];
    const visiting = new Set<string>();
    const visited = new Set<string>();

    const visit = (id: string) => {
      if (visited.has(id)) return;
      if (visiting.has(id)) throw new Error(`Circular agent task dependency detected at: ${id}`);
      visiting.add(id);
      const task = this.get(id);
      for (const dependency of task.dependsOn ?? []) visit(dependency);
      visiting.delete(id);
      visited.add(id);
      ordered.push(task);
    };

    for (const id of taskIds) visit(id);
    return ordered;
  }
}
