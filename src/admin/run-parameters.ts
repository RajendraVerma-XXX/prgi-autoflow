export interface AdminRunParameters {
  headed?: boolean;
  noDeps?: boolean;
  grep?: string;
  tag?: string;
  workers?: number;
  retries?: number;
}

export interface NormalizedAdminRunParameters {
  headed: boolean;
  noDeps: boolean;
  workers: number;
  retries: number;
  grep?: string;
  tag?: string;
}

export function normalizeAdminRunParameters(value: AdminRunParameters): NormalizedAdminRunParameters {
  const workers = value.workers ?? 1;
  const retries = value.retries ?? 0;
  if (!Number.isInteger(workers) || workers < 1 || workers > 8) {
    throw new Error("workers must be an integer between 1 and 8.");
  }
  if (!Number.isInteger(retries) || retries < 0 || retries > 3) {
    throw new Error("retries must be an integer between 0 and 3.");
  }
  const grep = typeof value.grep === "string" ? value.grep.trim() : undefined;
  const tag = typeof value.tag === "string" ? value.tag.trim().replace(/^@/, "") : undefined;
  if (grep && (grep.length > 250 || /[\r\n]/.test(grep))) {
    throw new Error("grep must be at most 250 characters on one line.");
  }
  if (tag && (tag.length > 100 || /[\r\n]/.test(tag))) {
    throw new Error("tag must be at most 100 characters on one line.");
  }
  return {
    headed: value.headed !== false,
    noDeps: Boolean(value.noDeps),
    workers,
    retries,
    ...(grep ? { grep } : {}),
    ...(tag ? { tag } : {}),
  };
}

export function buildPlaywrightFilter(parameters: NormalizedAdminRunParameters): string | undefined {
  if (parameters.grep && parameters.tag) {
    return `(?=.*${parameters.grep})(?=.*@${parameters.tag})`;
  }
  if (parameters.grep) return parameters.grep;
  if (parameters.tag) return `@${parameters.tag}`;
  return undefined;
}
