import { credentialManager, resolveConfiguredCredentialIdentity } from "../../../../../core/security/credential-manager";
import { expect } from "@playwright/test";
import { SELECTORS as ModuleSelectors } from "../selectors/index";
import type { Page, Browser, BrowserContext } from "@playwright/test";

import fs from "node:fs/promises";
import path from "node:path";
import { performance } from "node:perf_hooks";
export type Status = "PASS" | "FAIL" | "WARN" | "SKIPPED" | "ERROR";
export type RiskLevel = "CRITICAL" | "HIGH" | "MEDIUM";
export interface TestResult {
  suite: string;
  name: string;
  status: Status;
  durationMs: number;
  detail?: string;
  meta?: Record<string, unknown>;
  risk: RiskLevel;
}
export interface PageScan {
  url: string;
  status: Status;
  httpStatus?: number;
  title?: string;
  loadMs?: number;
  links?: number;
  buttons?: number;
  quality?: Array<{ category: string; status: Status; detail: string }>;
  componentCounts?: Record<string, number>;
  depth?: number;
  trail?: string[];
  error?: string;
}
export interface SuiteReport {
  generatedAt: string;
  siteName: string;
  baseUrl: string;
  target: string;
  durationMs: number;
  summary: {
    total: number;
    passed: number;
    failed: number;
    warned: number;
    skipped: number;
    errors: number;
  };
  results: TestResult[];
  pages: PageScan[];
  loadStats?: {
    concurrentUsers: number;
    totalRequests: number;
    successCount: number;
    failCount: number;
    avgMs: number;
    p95Ms: number;
    maxMs: number;
  };
}
export type TargetEnvironment = "uat";
export const baseUrl = "http://35.244.3.22/rni-uat";
export const dashboardUrl = `${baseUrl}/#/auth/dashboard`;
export const CONFIG = {
  siteName: "PRGI Portal",
  target: "uat" as TargetEnvironment,
  baseUrl,
  startPaths: ["#/auth/dashboard"],
  enabledSuites: ["functional", "regression", "validation", "accessibility", "crawl", "load", "security"],
  auth: {
    enabled: true,
    captchaRequired: true,
    loginPath: "/",
    username: process.env.PRGI_USERNAME || "",
    selectors: {
      username: 'input[formcontrolname="username"], input[name="username"], input[name="email"], input[autocomplete="username"], input[type="email"], input[id*="user" i], input[id*="email" i], input[placeholder*="user" i], input[placeholder*="email" i]',
      password: 'input[formcontrolname="password"], input[name="password"], input[autocomplete="current-password"], input[type="password"]',
      captcha: 'input[formcontrolname*="captcha" i], input[name*="captcha" i], input[placeholder*="captcha" i], input[aria-label*="captcha" i], input[id*="captcha" i]',
      submit: 'button[type="submit"], input[type="submit"], button:has-text("Login"), button:has-text("Sign in"), button:has-text("Log in"), [data-testid="login-submit"]',
      authenticated: '[data-testid="dashboard"], [routerlink*="dashboard"], a[href*="dashboard"], .dashboard, #dashboard, [class*="dashboard"]',
      loginError: '[role="alert"], .alert-danger, .error-message, mat-error, .toast-error, .notification-error'
    }
  },
  timeouts: {
    navigationMs: 45000,
    elementMs: 15000,
    captchaMs: 1000000,
    suiteMs: 1800000
  },
  crawler: {
    maxPages: 200,
    maxSafeClicks: 500,
    maxElementsPerPage: 500,
    settleMs: 700,
    includeQuery: false,
    screenshots: true,
    screenshotDir: "test-results/professional-suite/screenshots",
    excludedPatterns: [
      /Press\s*&\s*Registration\s+of\s+Periodicals\s+Acts?,?\s*2003/i,
      /Press\s*&\s*Registration\s+of\s+Periodicals\s+Acts?,?\s*2024/i,
      /Press\s*&\s*Registration\s+of\s+Periodicals\s+Acts?,?\s*2004/i
    ]
  },
  load: {
    concurrentUsers: 2,
    requestsPerUser: 3,
    rampMs: 500,
    enabled: false
  },
  validation: {
    invalidSamples: {
      email: ["not-an-email", "a@", "@b.com", ""],
      text: ["", " "],
      password: [""]
    }
  },
  reports: {
    dir: "test-results/professional-suite",
    json: "test-results/professional-suite/report.json",
    csv: "test-results/professional-suite/report.csv",
    html: "test-results/professional-suite/report.html"
  },
  production: {
    readOnlyAcknowledged: true
  },
  blockedPatterns: [
    /log[\s-]?out/i, /sign[\s-]?out/i, /delete/i, /remove/i, /cancel/i,
    /submit/i, /save/i, /update/i, /approve/i, /reject/i, /payment/i,
    /\bpay\b/i, /download/i, /export/i, /publish/i, /upload/i, /confirm/i,
    /proceed/i, /complete/i, /reset/i, /password/i, /\botp\b/i,
    /e[\s-]?sign/i, /unsubscribe/i, /log\s*out/i, /sign\s*out/i
  ]
} as const;
export const results: TestResult[] = [];
export const pages: PageScan[] = [];
export let loadStats: SuiteReport["loadStats"] | undefined;
export let page: Page;
export let suiteContext: BrowserContext;
export let suiteBrowser: Browser;

export function setLoadStats(value: SuiteReport["loadStats"] | undefined): void {
  loadStats = value;
}

export function setSuiteBrowser(value: Browser): void {
  suiteBrowser = value;
}

export function setSuiteContext(value: BrowserContext): void {
  suiteContext = value;
}

export function setScannerPage(value: Page): void {
  page = value;
}
export const suiteStart = performance.now();

export function classifyRisk(suite: string, name: string, status: Status, detail = ""): RiskLevel {
  const text = `${suite} ${name} ${detail}`.toLowerCase();
  if (/authentication|authorization|security|data loss|delete|payment|privacy|credential|privilege|production outage|critical failure/.test(text)) return "CRITICAL";
  if (/functional|regression|navigation|route|form submission|validation|api|server error|page error|broken|exception|timeout|accessibility|failed/.test(text) || status === "FAIL" || status === "ERROR") return "HIGH";
  return "MEDIUM";
}

export function record(
  suite: string,
  name: string,
  status: Status,
  durationMs: number,
  detail?: string,
  meta?: Record<string, unknown>,
  risk: RiskLevel = classifyRisk(suite, name, status, detail)
): void {
  results.push({ suite, name, status, durationMs, detail, meta, risk });
  const icon = status === "PASS" ? "✓" : status === "FAIL" || status === "ERROR" ? "✗" : "⚠";
  console.log(`  [${icon}] [${suite}] ${name} (${durationMs}ms)${detail ? " – " + detail : ""}`);
}

export function enabled(suite: string): boolean {
  const enabledSuites: readonly string[] = CONFIG.enabledSuites;
  return enabledSuites.includes(suite.toLowerCase());
}

export function validateConfig(): void {
  if (!CONFIG.baseUrl) throw new Error("A base URL must be configured in CONFIG.");
  try {
    new URL(CONFIG.baseUrl);
  } catch {
    throw new Error(`Invalid BASE_URL: ${CONFIG.baseUrl}`);
  }
  if (CONFIG.auth.enabled && !CONFIG.auth.username) {
    throw new Error("Set PRGI_USERNAME to the account enrolled in Windows Credential Manager.");
  }
}

export function resolveUrl(raw: string, current = dashboardUrl): string | undefined {
  const value = (raw || "").trim();
  if (!value || value === "#" || /^javascript:/i.test(value) || /^(mailto|tel|sms|blob|data):/i.test(value)) {
    return undefined;
  }

  try {
    const base = new URL(CONFIG.baseUrl);
    const appRoot = `${base.origin}${base.pathname.replace(/\/+$/, "")}`;
    let resolved: URL;

    if (/^https?:\/\//i.test(value)) {
      resolved = new URL(value);
    } else if (value.startsWith("#")) {
      resolved = new URL(`${appRoot}/${value}`);
    } else if (value.startsWith("/")) {
      resolved = new URL(`${appRoot}/${value}`);
    } else {
      resolved = new URL(value, current);
    }

    if (resolved.origin !== base.origin) return undefined;

    const basePath = base.pathname.replace(/\/+$/, "");
    if (resolved.pathname.replace(/\/+$/, "") !== basePath &&
        !resolved.pathname.startsWith(`${basePath}/`)) {
      return undefined;
    }

    const excludedText = decodeURIComponent(`${resolved.pathname} ${resolved.search} ${resolved.hash}`);
    if (CONFIG.crawler.excludedPatterns.some((pattern) => pattern.test(excludedText))) return undefined;
    if (!CONFIG.crawler.includeQuery) resolved.search = "";
    return resolved.toString();
  } catch {
    return undefined;
  }
}

export function visibleSelector(selector: string): string {
  return selector.split(",").map((part) => `${part.trim()}:visible`).join(", ");
}

export async function findLoginEntry(page: Page): Promise<void> {
  const passwordSelector = visibleSelector(CONFIG.auth.selectors.password);
  if (await page.locator(passwordSelector).first().isVisible().catch(() => false)) return;

  const loginEntry = page.locator(ModuleSelectors.S0001);
  const count = await loginEntry.count().catch(() => 0);
  for (let i = 0; i < Math.min(count, 80); i++) {
    const item = loginEntry.nth(i);
    const label = [
      await item.innerText().catch(() => ""),
      await item.getAttribute("aria-label").catch(() => ""),
      await item.getAttribute("title").catch(() => ""),
      await item.getAttribute("href").catch(() => "")
    ].join(" ").trim();
    if (!/log\s*in|sign\s*in|login|authenticate/i.test(label)) continue;
    await item.click({ timeout: 2500 }).catch(() => undefined);
    await page.waitForTimeout(500);
    if (await page.locator(passwordSelector).first().isVisible().catch(() => false)) return;
  }

  const base = new URL(CONFIG.baseUrl);
  const root = `${base.origin}${base.pathname.replace(/\/+$/, "")}`;
  const candidates = [
    `${root}/login`,
    `${root}/signin`,
    `${root}/sign-in`,
    `${root}/auth/login`,
    `${root}/account/login`
  ];
  for (const candidate of candidates) {
    await page.goto(candidate, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs }).catch(() => undefined);
    await page.waitForTimeout(350);
    if (await page.locator(passwordSelector).first().isVisible().catch(() => false)) return;
  }

  await page.goto(CONFIG.baseUrl, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs }).catch(() => undefined);
}

export async function describeVisibleInputs(page: Page): Promise<string> {
  return page.locator(ModuleSelectors.S0002).evaluateAll((nodes) =>
    nodes.map((node, index) => {
      const el = node as HTMLInputElement;
      const labels = el.labels ? Array.from(el.labels).map((label) => label.innerText).join(" ") : "";
      return `${index}:type=${el.type || "text"},name=${el.name || ""},id=${el.id || ""},placeholder=${el.placeholder || ""},aria=${el.getAttribute("aria-label") || ""},label=${labels}`;
    }).join(" || ")
  ).catch(() => "Unable to inspect visible inputs");
}

export async function login(page: Page): Promise<boolean> {
  if (!CONFIG.auth.enabled || !CONFIG.auth.username) {
    throw new Error("Authentication is required. Configure PRGI_USERNAME for the enrolled account.");
  }
  const storedCredentials = await credentialManager.get(CONFIG.auth.username, resolveConfiguredCredentialIdentity("admin"));

  const loginUrl = CONFIG.auth.loginPath === "/" ? CONFIG.baseUrl : (resolveUrl(CONFIG.auth.loginPath) || CONFIG.baseUrl);
  console.log(`[AUTH] → ${loginUrl}`);
  await page.goto(loginUrl, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs });
  await page.waitForLoadState("networkidle", { timeout: 8000 }).catch(() => undefined);
  await page.waitForTimeout(700);

  const passwordSelector = visibleSelector(CONFIG.auth.selectors.password);
  if (await page.locator(visibleSelector(CONFIG.auth.selectors.authenticated)).first().isVisible().catch(() => false)) {
    console.log("[AUTH] Already authenticated");
    return true;
  }

  await findLoginEntry(page);

  const visibleInputs = page.locator(ModuleSelectors.S0002);
  const inputDetails = await visibleInputs.evaluateAll((nodes) => nodes.map((node) => {
    const el = node as HTMLInputElement;
    const labels = el.labels ? Array.from(el.labels).map((label) => label.innerText).join(" ") : "";
    return {
      type: (el.type || "text").toLowerCase(),
      name: el.name || "",
      id: el.id || "",
      placeholder: el.placeholder || "",
      aria: el.getAttribute("aria-label") || "",
      label: labels
    };
  })).catch(() => []);

  const passBySelector = page.locator(passwordSelector).first();
  let pass = passBySelector;
  if (!(await pass.isVisible().catch(() => false))) {
    const passIndex = inputDetails.findIndex((item) =>
      item.type === "password" || /password|passwd|passcode/i.test(`${item.name} ${item.id} ${item.placeholder} ${item.aria} ${item.label}`)
    );
    if (passIndex >= 0) pass = visibleInputs.nth(passIndex);
  }

  const userSelector = visibleSelector(CONFIG.auth.selectors.username);
  let user = page.locator(userSelector).first();
  if (!(await user.isVisible().catch(() => false))) {
    const userIndex = inputDetails.findIndex((item) =>
      item.type !== "password" &&
      !/captcha|security code|verification code|one.?time password|\botp\b/i.test(`${item.name} ${item.id} ${item.placeholder} ${item.aria} ${item.label}`) &&
      /user|email|login|account|employee|userid|user id/i.test(`${item.name} ${item.id} ${item.placeholder} ${item.aria} ${item.label}`)
    );
    if (userIndex >= 0) user = visibleInputs.nth(userIndex);
    else {
      const fallbackIndex = inputDetails.findIndex((item) =>
        !["password", "hidden", "submit", "button", "checkbox", "radio"].includes(item.type) &&
        !/captcha|security code|verification code|one.?time password|\botp\b/i.test(`${item.name} ${item.id} ${item.placeholder} ${item.aria} ${item.label}`)
      );
      if (fallbackIndex >= 0) user = visibleInputs.nth(fallbackIndex);
    }
  }

  if (!(await user.isVisible().catch(() => false)) || !(await pass.isVisible().catch(() => false))) {
    const details = await describeVisibleInputs(page);
    const title = await page.title().catch(() => "");
    throw new Error(`Login form not detected after opening login entry points. URL=${page.url()} | title=${title || "(empty)"} | visible inputs=${details || "(none)"}. Confirm the application URL/login route or update CONFIG.auth.selectors.`);
  }

  await user.fill(CONFIG.auth.username);
  await pass.fill(storedCredentials.password);

  let captcha = page.locator(visibleSelector(CONFIG.auth.selectors.captcha)).first();
  let captchaVisible = await captcha.isVisible().catch(() => false);
  if (!captchaVisible) {
    const captchaIndex = inputDetails.findIndex((item) =>
      /captcha|security code|verification code/i.test(`${item.name} ${item.id} ${item.placeholder} ${item.aria} ${item.label}`)
    );
    if (captchaIndex >= 0) {
      captcha = visibleInputs.nth(captchaIndex);
      captchaVisible = await captcha.isVisible().catch(() => false);
    }
  }

  if (CONFIG.auth.captchaRequired && !captchaVisible) {
    throw new Error(`CAPTCHA is required, but its input was not found. URL=${page.url()} | visible inputs=${await describeVisibleInputs(page)}`);
  }

  const usernameValue = await user.inputValue().catch(() => "");
  const passwordValue = await pass.inputValue().catch(() => "");
  if (usernameValue !== CONFIG.auth.username || !passwordValue) {
    throw new Error(`Login credentials were not populated correctly. Username populated=${Boolean(usernameValue)} | password populated=${Boolean(passwordValue)} | URL=${page.url()}`);
  }

  const submitSelector = visibleSelector(CONFIG.auth.selectors.submit);
  const submit = page.locator(submitSelector).first();
  const submitVisible = await submit.isVisible().catch(() => false);
  const buttonInventory = await page.locator(ModuleSelectors.S0003).evaluateAll((nodes) => nodes.map((node) => {
    const el = node as HTMLElement;
    return `${el.tagName.toLowerCase()}:${(el.innerText || el.textContent || "").replace(/\s+/g, " ").trim().slice(0, 80)}:${el.getAttribute("aria-label") || ""}:${el.getAttribute("type") || ""}`;
  })).catch(() => [] as string[]);
  if (!submitVisible) console.warn(`[AUTH] Configured login selector is not currently visible. Visible controls: ${buttonInventory.join(" | ") || "none detected"}. Waiting for a manual login action without requiring a specific button locator.`);

  await page.evaluate(() => {
    const win = window as Window & { __prgiManualLoginSubmitted?: boolean; __prgiLoginListenerInstalled?: boolean };
    win.__prgiManualLoginSubmitted = false;
    if (win.__prgiLoginListenerInstalled) return;
    win.__prgiLoginListenerInstalled = true;
    const markLoginAction = (event: Event) => {
      const target = event.target;
      if (!(target instanceof Element)) return;
      const control = target.closest('button, input[type="submit"], input[type="button"], [role="button"], a');
      if (!control) return;
      const label = [control.textContent, control.getAttribute("aria-label"), control.getAttribute("title"), control.getAttribute("value")].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
      const form = control.closest("form");
      const loginForm = Boolean(form?.querySelector('input[type="password"]'));
      const submitControl = control.matches('button[type="submit"], input[type="submit"]');
      if (/log\s*in|login|sign\s*in|authenticate/i.test(label) || (loginForm && submitControl)) {
        win.__prgiManualLoginSubmitted = true;
      }
    };
    document.addEventListener("click", markLoginAction, true);
    document.addEventListener("submit", (event) => {
      const form = event.target;
      if (form instanceof HTMLFormElement && form.querySelector('input[type="password"]')) win.__prgiManualLoginSubmitted = true;
    }, true);
  });

  const maxCaptchaAttempts = 3;
  for (let attempt = 1; attempt <= maxCaptchaAttempts; attempt++) {
    if (captchaVisible) {
      if (attempt > 1) {
        console.log(`[AUTH] Attempt ${attempt}/${maxCaptchaAttempts}: enter the refreshed CAPTCHA, then click Login manually when ready.`);
        await expect.poll(async () => (await captcha.inputValue().catch(() => "")).trim(), {
          timeout: CONFIG.timeouts.captchaMs,
          message: "Timed out waiting for the refreshed CAPTCHA"
        }).not.toBe("");
      } else {
        console.log(`[AUTH] Attempt ${attempt}/${maxCaptchaAttempts}: enter the CAPTCHA in the opened browser. There is no automatic submit; click Login only when ready.`);
        await expect.poll(async () => (await captcha.inputValue().catch(() => "")).trim(), {
          timeout: CONFIG.timeouts.captchaMs,
          message: "Timed out waiting for manual CAPTCHA entry"
        }).not.toBe("");
      }
      const enteredCaptcha = (await captcha.inputValue().catch(() => "")).trim();
      if (!enteredCaptcha) {
        throw new Error("CAPTCHA field is empty. Enter the CAPTCHA before submitting the login form.");
      }
    }

    await page.evaluate(() => {
      (window as Window & { __prgiManualLoginSubmitted?: boolean }).__prgiManualLoginSubmitted = false;
    });
    console.log("[AUTH] Waiting for you to click Login manually. The script will not submit the form automatically and does not depend on a specific button locator.");

    await expect.poll(async () => {
      const manualSubmit = await page.evaluate(() => Boolean((window as Window & { __prgiManualLoginSubmitted?: boolean }).__prgiManualLoginSubmitted)).catch(() => false);
      const authenticatedNow = await page.locator(visibleSelector(CONFIG.auth.selectors.authenticated)).first().isVisible().catch(() => false);
      const passwordNowVisible = await pass.isVisible().catch(() => false);
      const currentUrl = page.url();
      const leftLoginRoute = !/login|signin|sign-in/i.test(currentUrl) && !passwordNowVisible;
      return manualSubmit || authenticatedNow || leftLoginRoute;
    }, { timeout: CONFIG.timeouts.captchaMs, message: "Timed out waiting for manual Login button click or login result" }).toBe(true);

    await page.waitForTimeout(1000);
    const authenticatedVisible = await page.locator(visibleSelector(CONFIG.auth.selectors.authenticated)).first().isVisible().catch(() => false);
    const passwordStillVisible = await pass.isVisible().catch(() => false);
    const bodyText = await page.locator(ModuleSelectors.S0004).innerText().catch(() => "");
    const errors = await page.locator(CONFIG.auth.selectors.loginError).allTextContents().catch(() => []);
    const errorText = [...errors, bodyText].join(" | ").replace(/\s+/g, " ").trim();

    if (authenticatedVisible || (!passwordStillVisible && !/invalid captcha|fill required details|captcha.*invalid/i.test(errorText))) {
      console.log("[AUTH] Login successful");
      return true;
    }

    const captchaRejected = /invalid captcha|captcha.*invalid|please fill required details|required details/i.test(errorText);
    if (captchaVisible && captchaRejected && attempt < maxCaptchaAttempts) {
      console.warn(`[AUTH] Portal rejected the CAPTCHA or required fields on attempt ${attempt}. Refresh the CAPTCHA, enter it again, and click Login manually when ready.`);
      await captcha.fill("").catch(() => undefined);
      continue;
    }

    if (!captchaVisible || attempt === maxCaptchaAttempts) {
      throw new Error(`Login was rejected after ${attempt} attempt(s). URL=${page.url()} | visible inputs=${await describeVisibleInputs(page)} | message=${errorText.slice(0, 700) || "No explicit error message detected"}`);
    }
  }

  throw new Error(`Login could not be verified at ${page.url()} after ${maxCaptchaAttempts} CAPTCHA attempts. Visible inputs=${await describeVisibleInputs(page)}`);
}

export async function qualityChecks(page: Page): Promise<PageScan["quality"]> {
  const checks: NonNullable<PageScan["quality"]> = [];
  const add = (category: string, status: Status, detail: string) => checks.push({ category, status, detail });

  const title = (await page.title().catch(() => "")).trim();
  add("document-title", title ? "PASS" : "WARN", title || "Empty title");

  const bodyOk = await page.locator(ModuleSelectors.S0004).isVisible().catch(() => false);
  add("rendering", bodyOk ? "PASS" : "FAIL", bodyOk ? "Body visible" : "Body not visible");

  const h1 = await page.locator(ModuleSelectors.S0005).count().catch(() => 0);
  add("heading-h1", h1 === 1 ? "PASS" : "WARN", `${h1} <h1> found`);

  const unlabeled = await page
    .locator(ModuleSelectors.S0006)
    .evaluateAll((nodes) =>
      nodes.filter((n) => {
        const el = n as HTMLElement;
        if (el.getAttribute("aria-hidden") === "true") return false;
        const aria = (el.getAttribute("aria-label") || "").trim();
        const labelledBy = (el.getAttribute("aria-labelledby") || "").trim();
        const hasLb =
          labelledBy &&
          labelledBy.split(/\s+/).some((id) => Boolean(document.getElementById(id)?.textContent?.trim()));
        const associated =
          el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement || el instanceof HTMLSelectElement
            ? Boolean(el.labels?.length)
            : false;
        const ph = (el.getAttribute("placeholder") || "").trim();
        const t = (el.getAttribute("title") || "").trim();
        return !(aria || hasLb || associated || ph || t);
      }).length
    )
    .catch(() => 0);
  add("form-labels", unlabeled === 0 ? "PASS" : "WARN", `${unlabeled} controls without accessible name`);

  const dups = await page
    .locator(ModuleSelectors.S0007)
    .evaluateAll((nodes) => {
      const m = new Map<string, number>();
      for (const n of nodes) {
        const id = (n as HTMLElement).id;
        if (id) m.set(id, (m.get(id) || 0) + 1);
      }
      return [...m.entries()].filter(([, c]) => c > 1).map(([id]) => id);
    })
    .catch(() => [] as string[]);
  add("duplicate-ids", dups.length === 0 ? "PASS" : "WARN", dups.length ? dups.slice(0, 10).join(", ") : "None");

  const imgs = await page
    .locator(ModuleSelectors.S0008)
    .evaluateAll((nodes) =>
      nodes.map((n) => {
        const img = n as HTMLImageElement;
        return { loaded: img.complete && img.naturalWidth > 0, alt: n.getAttribute("alt") };
      })
    )
    .catch(() => [] as Array<{ loaded: boolean; alt: string | null }>);
  const broken = imgs.filter((i) => !i.loaded).length;
  const noAlt = imgs.filter((i) => i.alt === null).length;
  add("images", broken === 0 ? "PASS" : "WARN", `${broken}/${imgs.length} broken`);
  add("image-alt", noAlt === 0 ? "PASS" : "WARN", `${noAlt} missing alt`);

  return checks;
}

export async function screenshot(page: Page, name: string): Promise<string | undefined> {
  if (!CONFIG.crawler.screenshots) return undefined;
  await fs.mkdir(CONFIG.crawler.screenshotDir, { recursive: true });
  const file = path.join(CONFIG.crawler.screenshotDir, `${name.replace(/[^a-z0-9_-]/gi, "_").slice(0, 80)}.png`);
  await page.screenshot({ path: file, fullPage: true }).catch(() => { });
  return file;
}

export async function writeReports(): Promise<void> {
  const durationMs = Math.round(performance.now() - suiteStart);
  const summary = {
    total: results.length,
    passed: results.filter((r) => r.status === "PASS").length,
    failed: results.filter((r) => r.status === "FAIL").length,
    warned: results.filter((r) => r.status === "WARN").length,
    skipped: results.filter((r) => r.status === "SKIPPED").length,
    errors: results.filter((r) => r.status === "ERROR").length,
  };

  const report: SuiteReport = {
    generatedAt: new Date().toISOString(),
    siteName: CONFIG.siteName,
    baseUrl: CONFIG.baseUrl,
    target: CONFIG.target,
    durationMs,
    summary,
    results,
    pages,
    loadStats,
  };

  await fs.mkdir(CONFIG.reports.dir, { recursive: true });
  await fs.writeFile(CONFIG.reports.json, JSON.stringify(report, null, 2), "utf8");
  const csvHeader = "suite,name,status,risk,durationMs,detail\n";
  const csvRows = results
    .map((r) =>
      [r.suite, r.name, r.status, r.risk, r.durationMs, (r.detail || "").replace(/"/g, '""')]
        .map((c) => `"${c}"`)
        .join(",")
    )
    .join("\n");
  await fs.writeFile(CONFIG.reports.csv, csvHeader + csvRows, "utf8");
  const statusColor = (s: Status) =>
    s === "PASS" ? "#16a34a" : s === "FAIL" || s === "ERROR" ? "#dc2626" : s === "WARN" ? "#d97706" : "#6b7280";

  const html = `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8"/>
<title>${CONFIG.siteName} – Professional Test Report</title>
<style>
  :root { --bg:#0f172a; --card:#1e293b; --text:#e2e8f0; --muted:#94a3b8; --accent:#38bdf8; }
  * { box-sizing:border-box; margin:0; padding:0; }
  body { font-family: system-ui, -apple-system, Segoe UI, Roboto, sans-serif; background:var(--bg); color:var(--text); line-height:1.5; padding:2rem; }
  h1 { font-size:1.75rem; margin-bottom:.25rem; }
  .meta { color:var(--muted); margin-bottom:1.5rem; font-size:.9rem; }
  .cards { display:grid; grid-template-columns:repeat(auto-fit,minmax(140px,1fr)); gap:1rem; margin-bottom:2rem; }
  .card { background:var(--card); border-radius:12px; padding:1.25rem; text-align:center; }
  .card .n { font-size:2rem; font-weight:700; }
  .card .l { font-size:.8rem; color:var(--muted); text-transform:uppercase; letter-spacing:.05em; }
  table { width:100%; border-collapse:collapse; background:var(--card); border-radius:12px; overflow:hidden; margin-bottom:2rem; }
  th, td { padding:.65rem 1rem; text-align:left; border-bottom:1px solid #334155; font-size:.875rem; }
  th { background:#334155; color:var(--muted); font-weight:600; text-transform:uppercase; font-size:.75rem; letter-spacing:.04em; }
  .badge { display:inline-block; padding:.15rem .55rem; border-radius:999px; font-size:.7rem; font-weight:600; color:#fff; }
  h2 { margin:1.5rem 0 .75rem; font-size:1.15rem; }
  a { color:var(--accent); }
</style>
</head>
<body>
  <h1>${CONFIG.siteName} – Test Report</h1>
  <p class="meta">
    ${CONFIG.baseUrl} &nbsp;·&nbsp; ${CONFIG.target} &nbsp;·&nbsp;
    Generated ${report.generatedAt} &nbsp;·&nbsp; Duration ${(durationMs / 1000).toFixed(1)}s
  </p>

  <div class="cards">
    <div class="card"><div class="n">${summary.total}</div><div class="l">Total</div></div>
    <div class="card"><div class="n" style="color:#16a34a">${summary.passed}</div><div class="l">Passed</div></div>
    <div class="card"><div class="n" style="color:#dc2626">${summary.failed + summary.errors}</div><div class="l">Failed</div></div>
    <div class="card"><div class="n" style="color:#d97706">${summary.warned}</div><div class="l">Warnings</div></div>
    <div class="card"><div class="n" style="color:#6b7280">${summary.skipped}</div><div class="l">Skipped</div></div>
  </div>

  <h2>Risk Classification</h2>
  <div class="cards">
    <div class="card"><div class="n" style="color:#f87171">${results.filter(r => r.risk === "CRITICAL").length}</div><div class="l">Critical Risk</div></div>
    <div class="card"><div class="n" style="color:#fb923c">${results.filter(r => r.risk === "HIGH").length}</div><div class="l">High Risk</div></div>
    <div class="card"><div class="n" style="color:#94a3b8">${results.filter(r => r.risk === "MEDIUM").length}</div><div class="l">Medium Risk</div></div>
  </div>

  <h2>Test Results</h2>
  <table>
    <thead><tr><th>Suite</th><th>Test</th><th>Status</th><th>Risk</th><th>Duration</th><th>Detail</th></tr></thead>
    <tbody>
      ${results
      .map(
        (r) =>
          `<tr>
              <td>${r.suite}</td>
              <td>${r.name}</td>
              <td><span class="badge" style="background:${statusColor(r.status)}">${r.status}</span></td>
              <td><span class="badge" style="background:${r.risk === "CRITICAL" ? "#991b1b" : r.risk === "HIGH" ? "#c2410c" : "#64748b"}">${r.risk}</span></td>
              <td>${r.durationMs} ms</td>
              <td>${(r.detail || "").replace(/</g, "&lt;")}</td>
            </tr>`
      )
      .join("\n")}
    </tbody>
  </table>

  ${pages.length
      ? `<h2>Pages Scanned (${pages.length})</h2>
  <table>
    <thead><tr><th>Status</th><th>Risk</th><th>Depth / Branch</th><th>URL</th><th>Title</th><th>Load</th><th>Links</th><th>Buttons</th><th>Components</th></tr></thead>
    <tbody>
      ${pages
        .map(
          (p) =>
            `<tr>
              <td><span class="badge" style="background:${statusColor(p.status)}">${p.status}</span></td>
              <td><span class="badge" style="background:${p.status === "FAIL" ? "#991b1b" : p.status === "WARN" ? "#c2410c" : "#64748b"}">${p.status === "FAIL" ? "HIGH" : "MEDIUM"}</span></td>
              <td>${p.depth ?? "—"} / ${(p.trail || []).join(" > ").replace(/</g, "&lt;").slice(0, 100)}</td>
              <td style="max-width:320px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${p.url}</td>
              <td>${(p.title || "").replace(/</g, "&lt;").slice(0, 60)}</td>
              <td>${p.loadMs ?? "—"} ms</td>
              <td>${p.links ?? "—"}</td>
              <td>${p.buttons ?? "—"}</td>
              <td>${p.componentCounts ? Object.values(p.componentCounts).reduce((a,b) => a + b, 0) : "—"}</td>
            </tr>`
        )
        .join("\n")}
    </tbody>
  </table>`
      : ""
    }

  ${loadStats
      ? `<h2>Load Test Summary</h2>
  <div class="cards">
    <div class="card"><div class="n">${loadStats.concurrentUsers}</div><div class="l">Users</div></div>
    <div class="card"><div class="n">${loadStats.totalRequests}</div><div class="l">Requests</div></div>
    <div class="card"><div class="n" style="color:#16a34a">${loadStats.successCount}</div><div class="l">Success</div></div>
    <div class="card"><div class="n" style="color:#dc2626">${loadStats.failCount}</div><div class="l">Failed</div></div>
    <div class="card"><div class="n">${loadStats.avgMs}</div><div class="l">Avg ms</div></div>
    <div class="card"><div class="n">${loadStats.p95Ms}</div><div class="l">P95 ms</div></div>
    <div class="card"><div class="n">${loadStats.maxMs}</div><div class="l">Max ms</div></div>
  </div>`
      : ""
    }

  <p class="meta" style="margin-top:2rem">JSON: ${CONFIG.reports.json} &nbsp;·&nbsp; CSV: ${CONFIG.reports.csv}</p>
</body>
</html>`;

  await fs.writeFile(CONFIG.reports.html, html, "utf8");
  console.log("\n========== REPORTS ==========");
  console.log(`JSON : ${CONFIG.reports.json}`);
  console.log(`CSV  : ${CONFIG.reports.csv}`);
  console.log(`HTML : ${CONFIG.reports.html}`);
  console.log(
    `Summary: ${summary.passed} passed, ${summary.failed + summary.errors} failed, ${summary.warned} warnings, ${summary.skipped} skipped (${durationMs}ms)`
  );
}
export { fs, path, performance, Page, Browser, BrowserContext };
