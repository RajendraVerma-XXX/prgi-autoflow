import fs from "node:fs";
import path from "node:path";
import type { WorkflowId } from "../core/types/workflow";

export interface PrgiWorkflowContext {
  publisher?: {
    email?: string;
    mobile?: string;
    name?: string;
    [key: string]: unknown;
  };
  publication?: {
    title?: string;
    language?: string;
    periodicity?: string;
    [key: string]: unknown;
  };
  registration?: {
    registrationNumber?: string;
    applicationNumber?: string;
    status?: string;
    [key: string]: unknown;
  };
  currentOwner?: Record<string, unknown>;
  newOwner?: Record<string, unknown>;
  application?: Record<string, unknown>;
  grievance?: Record<string, unknown>;
  esign?: Record<string, unknown>;
  updatedAt?: string;
  updatedBy?: WorkflowId;
  [key: string]: unknown;
}

const SENSITIVE_KEY_PATTERN =
  /password|passwd|secret|token|otp|credential|private.?key|access.?key|authorization/i;

export class WorkflowContextStore {
  constructor(
    readonly filePath = path.resolve(
      process.env.PRGI_WORKFLOW_CONTEXT_PATH ||
        path.join("artifacts", "workflow-context.json"),
    ),
  ) {}

  read(): PrgiWorkflowContext {
    if (!fs.existsSync(this.filePath)) return {};

    const raw = fs.readFileSync(this.filePath, "utf8").trim();

    if (!raw) return {};

    const parsed: unknown = JSON.parse(raw);

    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error(
        "[PRGI CONTEXT] Workflow context must be a JSON object",
      );
    }

    this.assertNoSensitiveData(parsed);

    return parsed as PrgiWorkflowContext;
  }

  merge(
    workflowId: WorkflowId,
    patch: Partial<PrgiWorkflowContext>,
  ): PrgiWorkflowContext {
    this.assertNoSensitiveData(patch);

    const current = this.read();
    const next = this.deepMerge(current, patch);

    next.updatedAt = new Date().toISOString();
    next.updatedBy = workflowId;

    this.write(next);

    return next;
  }

  require(keys: readonly string[]): PrgiWorkflowContext {
    const context = this.read();

    const missing = keys.filter((key) => {
      const value = key.split(".").reduce<unknown>((current, part) => {
        if (!current || typeof current !== "object") return undefined;

        return (current as Record<string, unknown>)[part];
      }, context);

      return value === undefined || value === null || value === "";
    });

    if (missing.length) {
      throw new Error(
        `[PRGI CONTEXT] Missing workflow context: ${missing.join(", ")}`,
      );
    }

    return context;
  }

  write(context: PrgiWorkflowContext): void {
    this.assertNoSensitiveData(context);

    const serialized = `${JSON.stringify(context, null, 2)}\n`;
    const directory = path.dirname(this.filePath);

    fs.mkdirSync(directory, { recursive: true });

    const temporaryPath = `${this.filePath}.${process.pid}.tmp`;

    fs.writeFileSync(temporaryPath, serialized, {
      encoding: "utf8",
      mode: 0o600,
    });

    fs.renameSync(temporaryPath, this.filePath);
  }

  clear(): void {
    if (fs.existsSync(this.filePath)) {
      fs.unlinkSync(this.filePath);
    }
  }

  private assertNoSensitiveData(value: unknown, currentPath = "context"): void {
    if (!value || typeof value !== "object") return;

    if (Array.isArray(value)) {
      value.forEach((item, index) => {
        this.assertNoSensitiveData(item, `${currentPath}[${index}]`);
      });

      return;
    }

    for (const [key, nestedValue] of Object.entries(
      value as Record<string, unknown>,
    )) {
      if (SENSITIVE_KEY_PATTERN.test(key)) {
        throw new Error(
          `[PRGI CONTEXT] Sensitive field is not permitted: ${currentPath}.${key}. Use the secure credential vault.`,
        );
      }

      this.assertNoSensitiveData(nestedValue, `${currentPath}.${key}`);
    }
  }

  private deepMerge<T extends Record<string, unknown>>(
    target: T,
    source: Partial<T>,
  ): T {
    const result: Record<string, unknown> = { ...target };

    for (const [key, value] of Object.entries(source)) {
      const existing = result[key];

      if (
        value &&
        typeof value === "object" &&
        !Array.isArray(value) &&
        existing &&
        typeof existing === "object" &&
        !Array.isArray(existing)
      ) {
        result[key] = this.deepMerge(
          existing as Record<string, unknown>,
          value as Record<string, unknown>,
        );
      } else if (value !== undefined) {
        result[key] = value;
      }
    }

    return result as T;
  }
}

export const workflowContext = new WorkflowContextStore();
