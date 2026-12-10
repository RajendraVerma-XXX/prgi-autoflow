
import "./src/config/load-environment";

import { defineConfig } from "@playwright/test";
import fs from "node:fs";
import path from "node:path";

import { environment } from "./src/config/environment";
import { createPrgiProjects } from "./src/playwright/config/projects";

function getRequiredBaseUrl(): string {
  const rawUrl = process.env.BASE_URL?.trim();

  if (!rawUrl) {
    throw new Error(
      `BASE_URL is missing in .env.${environment.testEnv}.`,
    );
  }

  let parsed: URL;

  try {
    parsed = new URL(rawUrl);
  } catch {
    throw new Error("BASE_URL must be a valid absolute URL.");
  }

  if (!["http:", "https:"].includes(parsed.protocol)) {
    throw new Error("BASE_URL must use HTTP or HTTPS.");
  }

  return parsed.toString();
}

const BASE_URL = getRequiredBaseUrl();
const IS_CI = environment.isCi;
const HEADLESS = environment.headless;
const REUSE_AUTH = environment.reuseAuth;
const TEST_ENV = environment.testEnv;

const IS_DEV_MODE =
  !IS_CI &&
  (process.env.DEV_MODE === "true" ||
    environment.nodeEnv === "development");

const USE_CLEAN_DEV_PROFILE =
  IS_DEV_MODE &&
  process.env.DEV_CLEAN_PROFILE !== "false";

const ARTIFACTS_ROOT = path.resolve(
  process.cwd(),
  "artifacts",
);

const ARTIFACTS_DIR = path.join(
  ARTIFACTS_ROOT,
  TEST_ENV,
);

const DEV_PROFILE_DIR = path.join(
  ARTIFACTS_DIR,
  "dev-browser-profile",
);

const STORAGE_STATE_PATH = path.join(
  ARTIFACTS_DIR,
  "storageState.json",
);

const TEST_RESULTS_DIR = path.join(
  ARTIFACTS_DIR,
  "test-results",
);

const REPORT_DIR = path.resolve(
  process.cwd(),
  "playwright-report",
  TEST_ENV,
);

const DASHBOARD_DIR = path.join(
  ARTIFACTS_ROOT,
  "prgi-dashboard",
);

const EMPTY_STORAGE_STATE = {
  cookies: [],
  origins: [],
};

function ensureDirectory(directory: string): void {
  fs.mkdirSync(directory, {
    recursive: true,
  });
}

function prepareCleanDevProfileDir(): void {
  if (!USE_CLEAN_DEV_PROFILE) {
    return;
  }

  fs.rmSync(DEV_PROFILE_DIR, {
    recursive: true,
    force: true,
  });

  ensureDirectory(DEV_PROFILE_DIR);
}

function getTargetOrigin(rawUrl: string): string {
  return new URL(rawUrl).origin;
}

function buildBrowserArgs(baseUrl: string): string[] {
  const origin = getTargetOrigin(baseUrl);

  const args = [
    "--start-maximized",
    "--allow-insecure-localhost",
    "--ignore-certificate-errors",
    "--ignore-ssl-errors",
    "--disable-features=BlockInsecurePrivateNetworkRequests,HttpsUpgrades,HttpsFirstBalancedModeAutoEnable",
  ];

  if (origin.startsWith("http://")) {
    args.push(
      `--unsafely-treat-insecure-origin-as-secure=${origin}`,
    );
  }

  if (USE_CLEAN_DEV_PROFILE) {
    args.push(
      "--no-first-run",
      "--no-default-browser-check",
    );
  }

  return args;
}

function writeEmptyStorageState(): void {
  ensureDirectory(path.dirname(STORAGE_STATE_PATH));

  fs.writeFileSync(
    STORAGE_STATE_PATH,
    JSON.stringify(EMPTY_STORAGE_STATE, null, 2),
    "utf8",
  );
}

function isValidStorageState(
  value: unknown,
): value is {
  cookies: unknown[];
  origins: unknown[];
} {
  if (!value || typeof value !== "object") {
    return false;
  }

  const state = value as Record<string, unknown>;

  return (
    Array.isArray(state.cookies) &&
    Array.isArray(state.origins)
  );
}

function getSafeStorageState(): string | undefined {
  if (!REUSE_AUTH) {
    return undefined;
  }

  try {
    ensureDirectory(ARTIFACTS_DIR);

    if (!fs.existsSync(STORAGE_STATE_PATH)) {
      writeEmptyStorageState();
      return STORAGE_STATE_PATH;
    }

    const content = fs
      .readFileSync(STORAGE_STATE_PATH, "utf8")
      .trim();

    if (!content) {
      writeEmptyStorageState();
      return STORAGE_STATE_PATH;
    }

    const parsed: unknown = JSON.parse(content);

    if (!isValidStorageState(parsed)) {
      writeEmptyStorageState();
      return STORAGE_STATE_PATH;
    }

    return STORAGE_STATE_PATH;
  } catch {
    try {
      writeEmptyStorageState();
      return STORAGE_STATE_PATH;
    } catch {
      return undefined;
    }
  }
}

ensureDirectory(ARTIFACTS_DIR);
ensureDirectory(TEST_RESULTS_DIR);
ensureDirectory(REPORT_DIR);
ensureDirectory(DASHBOARD_DIR);

prepareCleanDevProfileDir();

const SAFE_STORAGE_STATE = getSafeStorageState();
const BROWSER_ARGS = buildBrowserArgs(BASE_URL);

const COMMON_USE = {
  baseURL: BASE_URL,

  channel:
    process.env.BROWSER_CHANNEL?.trim() ||
    (IS_DEV_MODE ? undefined : "chrome"),

  storageState: SAFE_STORAGE_STATE,
  headless: HEADLESS,

  screenshot: "on" as const,
  video: "on" as const,
  trace: "on" as const,

  actionTimeout: 30_000,
  navigationTimeout: 60_000,

  ignoreHTTPSErrors: true,
  viewport: null,

  launchOptions: {
    slowMo: 0,
    args: BROWSER_ARGS,
  },
};

const OWNERSHIP_TRANSFER_USE = {
  ...COMMON_USE,

  launchOptions: {
    ...COMMON_USE.launchOptions,
    slowMo: 300,
  },
};

const PROJECTS = createPrgiProjects(
  COMMON_USE,
  OWNERSHIP_TRANSFER_USE,
);

export default defineConfig({
  testDir: "./src",
  testMatch: "**/*.spec.ts",

  timeout: 180_000,

  expect: {
    timeout: 30_000,
  },

  fullyParallel: false,
  workers: 1,

  retries: IS_CI ? 2 : 0,
  forbidOnly: IS_CI,

  globalSetup: "./src/playwright/setup/prgi-voice-setup.ts",
  globalTeardown: "./src/playwright/setup/prgi-voice-teardown.ts",

  reporter: [
    [
      "./src/playwright/reporters/clean-console-reporter.cjs",
    ],
    [
      "html",
      {
        outputFolder: REPORT_DIR,
        open: "never",
      },
    ],
    [
      "./src/playwright/reporters/playwright-agent-reporter.cjs",
      {
        outputDirectory: path.join(
          DASHBOARD_DIR,
          "agent-runs",
        ),
      },
    ],
    [
      "./src/playwright/reporters/prgi-dashboard-reporter.cjs",
      {
        outputDirectory: DASHBOARD_DIR,
        historyDirectory: path.join(
          DASHBOARD_DIR,
          "history",
        ),
        historyLimit: 30,
        projectName: "PRGI Automation",
        application: "RNI Portal",
        environment: TEST_ENV,
        applicationVersion: environment.appVersion,
      },
    ],
  ],

  outputDir: TEST_RESULTS_DIR,
  preserveOutput: "always",

  use: COMMON_USE,
  projects: PROJECTS,
});

export {
  BASE_URL,
  STORAGE_STATE_PATH as STORAGE_STATE,
  DEV_PROFILE_DIR,
  USE_CLEAN_DEV_PROFILE,
  TEST_ENV,
};
