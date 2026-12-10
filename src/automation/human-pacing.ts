import type { Page } from "@playwright/test";

const DEFAULT_HUMAN_DELAY_MS = 500;

function readDelay(value: string | undefined): number {
  if (value === undefined || value.trim() === "") {
    return DEFAULT_HUMAN_DELAY_MS;
  }

  const parsed = Number(value);

  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error(`Invalid HUMAN_DELAY_MS value: ${value}`);
  }

  return parsed;
}

export const HUMAN_DELAY_MS = readDelay(process.env.HUMAN_DELAY_MS);

export async function humanPause(
  page: Page,
  delayMs: number = HUMAN_DELAY_MS
): Promise<void> {
  if (!Number.isFinite(delayMs) || delayMs < 0) {
    throw new Error(`Invalid delay value: ${delayMs}`);
  }

  if (!page.isClosed() && delayMs > 0) {
    await page.waitForTimeout(delayMs);
  }
}

export async function humanPauseBetween(
  page: Page,
  minMs: number,
  maxMs: number
): Promise<void> {
  if (
    !Number.isFinite(minMs) ||
    !Number.isFinite(maxMs) ||
    minMs < 0 ||
    maxMs < minMs
  ) {
    throw new Error(`Invalid delay range: ${minMs}-${maxMs}`);
  }

  const delay = minMs + Math.floor(Math.random() * (maxMs - minMs + 1));
  await humanPause(page, delay);
}
