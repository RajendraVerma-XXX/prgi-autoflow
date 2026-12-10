
import fs from "node:fs";
import path from "node:path";
import type { Logger } from "../../core/interfaces/automation";

type LogMeta = Record<string, unknown>;

type LogLevel = "INFO" | "WARN" | "ERROR" | "DEBUG";

const SECRET_KEY =
  /(password|passwd|token|secret|authorization|cookie|aadhaar|otp|api[-_]?key|private[-_]?key)/i;

const LOG_DIRECTORY = path.resolve(process.cwd(), "artifacts/logs");
const LOG_FILE = path.join(LOG_DIRECTORY, "platform.log");

function redact(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map(redact);
  }

  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.entries(value as Record<string, unknown>).map(([key, item]) => [
        key,
        SECRET_KEY.test(key) ? "[REDACTED]" : redact(item),
      ]),
    );
  }

  if (typeof value === "string") {
    return value
      .replace(
        /((?:password|passwd|token|secret|authorization|cookie|aadhaar|otp|api[-_]?key)\s*[:=]\s*)[^,\s;]+/gi,
        "$1[REDACTED]",
      );
  }

  return value;
}

function write(
  level: LogLevel,
  message: string,
  meta?: LogMeta,
): void {
  const entry = {
    "prgi_auto": new Date().toISOString(),
    level,
    message: String(redact(message)),
    ...(meta ? { meta: redact(meta) } : {}),
  };

  const line = JSON.stringify(entry);

  if (level === "ERROR") {
    process.stderr.write(`${line}\n`);
  } else {
    process.stdout.write(`${line}\n`);
  }

  try {
    fs.mkdirSync(LOG_DIRECTORY, { recursive: true });
    fs.appendFileSync(LOG_FILE, `${line}\n`, "utf8");
  } catch {
    process.stderr.write("[PRGI LOGGER] Unable to persist log entry\n");
  }
}

export const logger: Logger = Object.freeze({
  info: (message: string, meta?: LogMeta): void =>
    write("INFO", message, meta),

  warn: (message: string, meta?: LogMeta): void =>
    write("WARN", message, meta),

  error: (message: string, meta?: LogMeta): void =>
    write("ERROR", message, meta),

  debug: (message: string, meta?: LogMeta): void => {
    if (process.env.DEBUG === "true") {
      write("DEBUG", message, meta);
    }
  },
});

export async function executeLoggedStep<T>(
  name: string,
  operation: () => Promise<T>,
  meta?: LogMeta,
): Promise<T> {
  const startedAt = Date.now();

  logger.info(`[STEP] ${name} started`, meta);

  try {
    const result = await operation();

    logger.info(`[STEP] ${name} completed`, {
      ...meta,
      durationMs: Date.now() - startedAt,
    });

    return result;
  } catch (error) {
    logger.error(`[STEP] ${name} failed`, {
      ...meta,
      durationMs: Date.now() - startedAt,
      error: error instanceof Error ? error.message : String(error),
      stack: error instanceof Error ? error.stack : undefined,
    });

    throw error;
  }
}

export function logWorkflowStart(
  workflow: string,
  meta?: LogMeta,
): void {
  logger.info(`[WORKFLOW] ${workflow} started`, meta);
}

export function logWorkflowComplete(
  workflow: string,
  startedAt: number,
  meta?: LogMeta,
): void {
  logger.info(`[WORKFLOW] ${workflow} completed`, {
    ...meta,
    durationMs: Date.now() - startedAt,
  });
}

export function logWorkflowFailure(
  workflow: string,
  error: unknown,
  meta?: LogMeta,
): void {
  logger.error(`[WORKFLOW] ${workflow} failed`, {
    ...meta,
    error: error instanceof Error ? error.message : String(error),
    stack: error instanceof Error ? error.stack : undefined,
  });
}
