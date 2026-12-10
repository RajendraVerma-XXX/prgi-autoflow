import { SELECTORS as ModuleSelectors } from "../selectors/index";
import { test } from "@playwright/test";
import type { Page as PlaywrightPage, BrowserContext as PlaywrightBrowserContext, Browser as PlaywrightBrowser, APIRequestContext as PlaywrightAPIRequestContext, TestInfo as PlaywrightTestInfo } from "@playwright/test";
import { expect } from "@playwright/test";
import { fs, path, performance, Status, RiskLevel, TestResult, PageScan, SuiteReport, TargetEnvironment, baseUrl, dashboardUrl, CONFIG, results, pages, loadStats, page, suiteContext, suiteBrowser, suiteStart, setLoadStats, setSuiteBrowser, setSuiteContext, setScannerPage, classifyRisk, record, enabled, validateConfig, resolveUrl, visibleSelector, findLoginEntry, describeVisibleInputs, login, qualityChecks, screenshot, writeReports, Page, Browser, BrowserContext } from "../processes/Prgi.webapplication.dom.Scanner.process";


export async function run_Prgi_webapplication_dom_Scanner_1(
  fixtures: Record<string, any>,
  _testInfo?: PlaywrightTestInfo
): Promise<void> {
  
  if (!enabled("functional")) {
        record("Functional", "canonical dashboard loads", "SKIPPED", 0, "Suite disabled");
        return;
      }
  const t0 = performance.now();
  try {
        const res = await page.goto(dashboardUrl, {
          waitUntil: "domcontentloaded",
          timeout: CONFIG.timeouts.navigationMs,
        });
        const status = res?.status() ?? 0;
        await expect(page.locator(ModuleSelectors.S0004)).toBeVisible();
        const title = await page.title();
        const ms = Math.round(performance.now() - t0);
        const ok = status < 400 && title.length > 0;
        record(
          "Functional",
          "canonical dashboard loads",
          ok ? "PASS" : "FAIL",
          ms,
          `HTTP ${status || "SPA"} | title="${title.slice(0, 60)}"`
        );
        if (!ok) expect(ok).toBeTruthy();
      } catch (e) {
        record("Functional", "canonical dashboard loads", "ERROR", Math.round(performance.now() - t0), String(e));
        throw e;
      }
}


export async function run_Prgi_webapplication_dom_Scanner_2(
  fixtures: Record<string, any>,
  _testInfo?: PlaywrightTestInfo
): Promise<void> {
  
  if (!enabled("functional")) {
        record("Functional", "authentication", "SKIPPED", 0);
        return;
      }
  const t0 = performance.now();
  try {
        const ms = Math.round(performance.now() - t0);
        if (!CONFIG.auth.enabled) {
          record("Functional", "authentication", "SKIPPED", ms, "Auth disabled");
        } else {
          record(
            "Functional",
            "authentication",
            authenticated ? "PASS" : "FAIL",
            ms,
            authenticated ? "Login completed in beforeAll" : "Login was not confirmed"
          );
          expect(authenticated, "Login must complete before functional tests").toBeTruthy();
        }
      } catch (e) {
        record("Functional", "authentication", "ERROR", Math.round(performance.now() - t0), String(e));
      }
}


export async function run_Prgi_webapplication_dom_Scanner_3(
  fixtures: Record<string, any>,
  _testInfo?: PlaywrightTestInfo
): Promise<void> {
  
  if (!enabled("functional")) {
        record("Functional", "start paths", "SKIPPED", 0);
        return;
      }
  for (const sp of CONFIG.startPaths) {
        const t0 = performance.now();
        const url = resolveUrl(sp) || `${CONFIG.baseUrl}${sp.startsWith("/") ? sp : "/" + sp}`;
        try {
          const res = await page.goto(url, {
            waitUntil: "domcontentloaded",
            timeout: CONFIG.timeouts.navigationMs,
          });
          await expect(page.locator(ModuleSelectors.S0004)).toBeVisible();
          const title = await page.title();
          const ms = Math.round(performance.now() - t0);
          const http = res?.status();
          const ok = !http || http < 400;
          record("Functional", `start path: ${sp}`, ok ? "PASS" : "FAIL", ms, `HTTP ${http ?? "SPA"} | ${title.slice(0, 40)}`);
          pages.push({
            url: page.url(),
            status: ok ? "PASS" : "FAIL",
            httpStatus: http,
            title,
            loadMs: ms,
          });
          if (!ok) expect(ok).toBeTruthy();
        } catch (e) {
          record("Functional", `start path: ${sp}`, "FAIL", Math.round(performance.now() - t0), String(e));
          pages.push({ url, status: "FAIL", error: String(e) });
        }
      }
}


export async function run_Prgi_webapplication_dom_Scanner_4(
  fixtures: Record<string, any>,
  _testInfo?: PlaywrightTestInfo
): Promise<void> {
  
  if (!enabled("regression")) {
        record("Regression", "UI landmarks", "SKIPPED", 0);
        return;
      }
  const t0 = performance.now();
  try {
        const start = dashboardUrl;
        await page.goto(start, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs });
  
        const landmarks = [
          { name: "navigation", sel: 'nav, [role="navigation"], .sidebar, .sidenav, .navbar, mat-sidenav' },
          { name: "main content", sel: 'main, [role="main"], .content, .main-content, #content, .page-content' },
          { name: "any heading", sel: "h1, h2, [role='heading']" },
        ];
        let found = 0;
        const details: string[] = [];
        for (const lm of landmarks) {
          const visible = await page.locator(lm.sel).first().isVisible().catch(() => false);
          if (visible) found++;
          details.push(`${lm.name}:${visible ? "yes" : "no"}`);
        }
        const ms = Math.round(performance.now() - t0);
        record(
          "Regression",
          "UI landmarks",
          found > 0 ? "PASS" : "WARN",
          ms,
          details.join(", ")
        );
      } catch (e) {
        record("Regression", "UI landmarks", "ERROR", Math.round(performance.now() - t0), String(e));
      }
}


export async function run_Prgi_webapplication_dom_Scanner_5(
  fixtures: Record<string, any>,
  _testInfo?: PlaywrightTestInfo
): Promise<void> {
  
  if (!enabled("regression")) {
        record("Regression", "console errors", "SKIPPED", 0);
        return;
      }
  const errors: string[] = [];
  page.on("pageerror", (err) => errors.push(err.message));
  page.on("console", (msg) => {
        if (msg.type() === "error") errors.push(msg.text());
      });
  const t0 = performance.now();
  try {
        for (const sp of CONFIG.startPaths.slice(0, 5)) {
          const url = resolveUrl(sp) || `${CONFIG.baseUrl}${sp}`;
          await page.goto(url, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs }).catch(() => { });
          await page.waitForTimeout(400);
        }
        const ms = Math.round(performance.now() - t0);
        const unique = [...new Set(errors)].slice(0, 5);
        record(
          "Regression",
          "console / page errors",
          errors.length === 0 ? "PASS" : "WARN",
          ms,
          errors.length === 0 ? "None" : `${errors.length} error(s): ${unique.join(" | ").slice(0, 200)}`
        );
      } catch (e) {
        record("Regression", "console / page errors", "ERROR", Math.round(performance.now() - t0), String(e));
      }
}


export async function run_Prgi_webapplication_dom_Scanner_6(
  fixtures: Record<string, any>,
  _testInfo?: PlaywrightTestInfo
): Promise<void> {
  
  if (!enabled("validation")) {
        record("Validation", "form validation", "SKIPPED", 0);
        return;
      }
  const t0 = performance.now();
  try {
        const formUrl = dashboardUrl;
        await page.goto(formUrl, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs });
        const fields = page.locator(
          ModuleSelectors.S0009
        );
        const count = await fields.count().catch(() => 0);
        let requiredCount = 0;
        let invalidatable = 0;
        for (let i = 0; i < Math.min(count, 20); i++) {
          const field = fields.nth(i);
          if (!(await field.isVisible().catch(() => false))) continue;
          const info = await field
            .evaluate((el) => {
              const input = el as HTMLInputElement;
              return {
                required:
                  input.required ||
                  el.hasAttribute("required") ||
                  el.getAttribute("aria-required") === "true",
                type: (input.type || el.tagName).toLowerCase(),
                name: input.name || el.getAttribute("name") || "",
              };
            })
            .catch(() => null);
          if (!info) continue;
          if (info.required) requiredCount++;
          if (["text", "email", "password", "search", "tel", "url", "textarea"].includes(info.type)) {
            let previousValue = "";
            let valueCaptured = false;
            try {
              previousValue = await field.inputValue();
              valueCaptured = true;
              await field.fill("");
              const valid = await field.evaluate((el) => {
                const input = el as HTMLInputElement | HTMLTextAreaElement;
                return input.validity ? input.validity.valid : true;
              });
              if (!valid) invalidatable++;
            } catch {
            } finally {
              if (valueCaptured) await field.fill(previousValue).catch(() => undefined);
            }
          }
        }
        const ms = Math.round(performance.now() - t0);
        record(
          "Validation",
          "form validation signals",
          count > 0 ? "PASS" : "WARN",
          ms,
          count > 0
            ? `fields=${count}, required=${requiredCount}, showed-invalid-when-empty=${invalidatable}`
            : `No form fields were found on this page; validation was not exercised. URL=${page.url()}`
        );
      } catch (e) {
        record("Validation", "form validation", "ERROR", Math.round(performance.now() - t0), String(e));
      }
}


export async function run_Prgi_webapplication_dom_Scanner_7(
  fixtures: Record<string, any>,
  _testInfo?: PlaywrightTestInfo
): Promise<void> {
  
  if (!enabled("validation")) {
        record("Validation", "constraint attributes", "SKIPPED", 0);
        return;
      }
  const t0 = performance.now();
  try {
        const formUrl = dashboardUrl;
        await page.goto(formUrl, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs });
        const stats = await page
          .locator(ModuleSelectors.S0010)
          .evaluateAll((nodes) => {
            let withMaxLength = 0;
            let withPattern = 0;
            let withMinMax = 0;
            let withTypeEmail = 0;
            for (const n of nodes) {
              const el = n as HTMLInputElement;
              if (el.maxLength > 0 && el.maxLength < 524288) withMaxLength++;
              if (el.pattern) withPattern++;
              if (el.min || el.max) withMinMax++;
              if (el.type === "email") withTypeEmail++;
            }
            return { withMaxLength, withPattern, withMinMax, withTypeEmail, total: nodes.length };
          })
          .catch(() => ({ withMaxLength: 0, withPattern: 0, withMinMax: 0, withTypeEmail: 0, total: 0 }));
        const ms = Math.round(performance.now() - t0);
        record(
          "Validation",
          "constraint attributes",
          stats.total > 0 ? "PASS" : "WARN",
          ms,
          stats.total > 0
            ? `total=${stats.total}, maxlength=${stats.withMaxLength}, pattern=${stats.withPattern}, min/max=${stats.withMinMax}, type=email=${stats.withTypeEmail}`
            : `No eligible form fields found on this page; constraints were not assessed. URL=${page.url()}`
        );
      } catch (e) {
        record("Validation", "constraint attributes", "ERROR", Math.round(performance.now() - t0), String(e));
      }
}


export async function run_Prgi_webapplication_dom_Scanner_8(
  fixtures: Record<string, any>,
  _testInfo?: PlaywrightTestInfo
): Promise<void> {
  
  if (!enabled("accessibility")) {
        record("Accessibility", "quality heuristics", "SKIPPED", 0);
        return;
      }
  for (const sp of CONFIG.startPaths.slice(0, 8)) {
        const t0 = performance.now();
        const url = resolveUrl(sp) || `${CONFIG.baseUrl}${sp}`;
        try {
          await page.goto(url, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs });
          const checks = await qualityChecks(page);
          const fails = checks?.filter((c) => c.status === "FAIL") || [];
          const warns = checks?.filter((c) => c.status === "WARN") || [];
          const ms = Math.round(performance.now() - t0);
          const status: Status = fails.length ? "FAIL" : warns.length ? "WARN" : "PASS";
          record(
            "Accessibility",
            `quality: ${sp}`,
            status,
            ms,
            `fail=${fails.length} warn=${warns.length}`
          );
          const existing = pages.find((p) => p.url === page.url());
          if (existing) existing.quality = checks;
          else
            pages.push({
              url: page.url(),
              status,
              title: await page.title().catch(() => ""),
              quality: checks,
              loadMs: ms,
            });
          await screenshot(page, `a11y-${sp.replace(/\W+/g, "_")}`);
        } catch (e) {
          record("Accessibility", `quality: ${sp}`, "ERROR", Math.round(performance.now() - t0), String(e));
        }
      }
}


export async function run_Prgi_webapplication_dom_Scanner_9(
  fixtures: Record<string, any>,
  _testInfo?: PlaywrightTestInfo
): Promise<void> {
  
  if (!enabled("functional") && !enabled("regression") && !enabled("crawl")) {
        record("Dashboard Tiles", "recursive application exploration", "SKIPPED", 0, "Relevant suites are disabled");
        return;
      }
  const started = performance.now();
  const maxDepth = 10;
  const maxViews = Math.min(CONFIG.crawler.maxPages, 200);
  const maxClicks = Math.min(CONFIG.crawler.maxSafeClicks, 500);
  const tileSelector = ".rni-box, mat-card, .mat-mdc-card, .dashboard-card, .tile, [class~='tile'], [class*='tile-card'], [class*='dashboard-card'], a.tile, button.tile, [role='link'].tile, [role='button'].tile, [data-testid*='tile' i]";
  const visitedStates = new Set<string>();
  const attemptedActions = new Set<string>();
  const pageSignatures = new Set<string>();
  let views = 0;
  let tilesDiscovered = 0;
  let clicks = 0;
  let componentsScanned = 0;
  let childBranches = 0;
  let warnings = 0;
  let safetySkips = 0;
  let depthLimitHits = 0;
  let viewLimitHits = 0;
  const canonical = (raw: string) => {
        const u = new URL(raw);
        u.search = "";
        return u.toString().replace(/\/$/, "");
      };
  const snapshotPage = async () => page.evaluate(() => {
        const visible = (el: Element) => {
          const h = el as HTMLElement;
          const r = h.getBoundingClientRect();
          const s = getComputedStyle(h);
          return r.width > 0 && r.height > 0 && s.display !== "none" && s.visibility !== "hidden" && h.getAttribute("aria-hidden") !== "true";
        };
        const clean = (v: string | null | undefined) => (v || "").replace(/\s+/g, " ").trim();
        const text = (el: Element) => clean((el as HTMLElement).innerText || el.textContent).slice(0, 180);
        const countVisible = (selector: string) => [...document.querySelectorAll(selector)].filter(visible).length;
        const elements = [...document.querySelectorAll("input, textarea, select, button, a[href], [routerlink], [routerLink], [role='button'], [role='link'], [role='tab'], [role='menuitem'], [role='treeitem'], [role='option'], mat-select, mat-checkbox, mat-radio-button, mat-slide-toggle, mat-datepicker-toggle, mat-autocomplete, mat-chip, mat-chip-option, mat-expansion-panel-header, mat-icon, svg, i[class*='icon'], table, [role='table'], [role='grid'], form, fieldset, [role='dialog'], [role='alertdialog'], h1, h2, h3, h4, [role='heading'], img, [contenteditable='true']")]
          .filter(visible)
          .map((el, index) => {
            const h = el as HTMLElement;
            const input = el as HTMLInputElement;
            const label = clean([text(el), el.getAttribute("aria-label"), el.getAttribute("title"), el.getAttribute("placeholder"), el.getAttribute("name"), el.getAttribute("formcontrolname")].filter(Boolean).join(" | "));
            return {
              index,
              tag: el.tagName.toLowerCase(),
              role: el.getAttribute("role") || "",
              label: label.slice(0, 180),
              type: input.type || "",
              required: Boolean(input.required || el.hasAttribute("required") || el.getAttribute("aria-required") === "true"),
              disabled: Boolean(input.disabled || el.hasAttribute("disabled") || el.getAttribute("aria-disabled") === "true"),
              href: el.getAttribute("href") || el.getAttribute("routerlink") || el.getAttribute("routerLink") || "",
              id: el.id || "",
              className: typeof h.className === "string" ? h.className.slice(0, 140) : ""
            };
          });
        const tiles = [...document.querySelectorAll(".rni-box, mat-card, .mat-mdc-card, .dashboard-card, .tile, [class~='tile'], [class*='tile-card'], [class*='dashboard-card']")]
          .map((el, index) => ({ el: el as HTMLElement, index }))
          .filter(({ el }) => visible(el))
          .filter(({ el }) => {
            const parent = el.parentElement?.closest(".rni-box, mat-card, .mat-mdc-card, .dashboard-card, .tile, [class~='tile'], [class*='tile-card'], [class*='dashboard-card']");
            return !parent || !visible(parent);
          })
          .map(({ el, index }) => {
            const action = el.matches("a[href], [routerlink], [routerLink], button, [role='button']") ? el : el.querySelector("a[href], [routerlink], [routerLink], button, [role='button']") as HTMLElement | null;
            const target = action || el;
            const rect = target.getBoundingClientRect();
            return {
              index,
              label: text(el) || text(target) || clean(target.getAttribute("aria-label")) || clean(target.getAttribute("title")),
              href: target.getAttribute("href") || target.getAttribute("routerlink") || target.getAttribute("routerLink") || el.getAttribute("href") || "",
              id: target.id || el.id || "",
              testId: target.getAttribute("data-testid") || el.getAttribute("data-testid") || "",
              disabled: Boolean((target as HTMLButtonElement).disabled || target.hasAttribute("disabled") || target.getAttribute("aria-disabled") === "true"),
              x: Math.round(rect.x),
              y: Math.round(rect.y),
              className: typeof el.className === "string" ? el.className.slice(0, 160) : ""
            };
          }).filter(t => t.label || t.href);
        return {
          title: document.title,
          url: location.href,
          signature: `${location.pathname}${location.hash}|${tiles.map(t => `${t.label}:${t.href}`).join(";")}`,
          metrics: {
            visibleElements: elements.length,
            inputs: countVisible("input:not([type='hidden']), textarea, select, mat-select"),
            buttons: countVisible("button, [role='button'], input[type='button'], input[type='submit']"),
            links: countVisible("a[href], [role='link']"),
            icons: countVisible("mat-icon, svg, i, [class*='icon']"),
            forms: countVisible("form"),
            tables: countVisible("table, [role='table'], [role='grid']"),
            headings: countVisible("h1, h2, h3, [role='heading']"),
            dialogs: countVisible("[role='dialog'], [role='alertdialog']"),
            images: countVisible("img, picture"),
            tiles: tiles.length,
            dropdowns: countVisible("select, mat-select, [role='combobox'], [aria-haspopup='listbox']"),
            checkboxes: countVisible("input[type='checkbox'], mat-checkbox, [role='checkbox']"),
            radios: countVisible("input[type='radio'], mat-radio-button, [role='radio']"),
            datePickers: countVisible("input[type='date'], mat-datepicker-toggle, [class*='datepicker']"),
            tabs: countVisible("[role='tab'], mat-tab-label"),
            menus: countVisible("[role='menu'], [role='menuitem'], [role='treeitem']"),
            tableRows: countVisible("tr, [role='row']"),
            imagesWithoutAlt: [...document.querySelectorAll("img")].filter(img => visible(img) && !(img as HTMLImageElement).alt.trim()).length
          },
          elements,
          tiles
        };
      });
  const scanComponents = async (depth: number, trail: string[]) => {
        const snap = await snapshotPage();
        const signature = `${canonical(page.url())}|${snap.signature}`;
        const stateKey = `${signature}|${trail.join(" > ")}`;
        if (visitedStates.has(stateKey)) return snap;
        visitedStates.add(stateKey);
        if (!pageSignatures.has(signature)) {
          pageSignatures.add(signature);
          views++;
          componentsScanned += snap.elements.length;
          const counts = snap.metrics;
          const detail = Object.entries(counts).map(([k, v]) => `${k}=${v}`).join(", ");
          record("Page Components", `scan page: ${trail.join(" > ")}`.slice(0, 180), "PASS", 0, detail, {
            url: page.url(), depth, trail, title: snap.title,
            components: snap.elements.slice(0, 250)
          }, "MEDIUM");
          await screenshot(page, `component-scan-${views}-${depth}`);
          const missingLabels = snap.elements.filter(e => /^(button|a|input|textarea|select|mat-select)$/.test(e.tag) && !e.label && !e.href && !e.id).length;
          const unlabeledImages = await page.locator(ModuleSelectors.S0011).evaluateAll(imgs => imgs.filter(img => !(img as HTMLImageElement).alt.trim()).length).catch(() => 0);
          record("Page Components", `quality checks: ${trail.join(" > ")}`.slice(0, 180), missingLabels || unlabeledImages ? "WARN" : "PASS", 0,
            `interactiveElementsWithoutAccessibleIdentity=${missingLabels}, imagesWithoutAlt=${unlabeledImages}`, { url: page.url(), depth });
          const pageUrl = page.url();
          const existingPage = pages.find(p => p.url === pageUrl && p.depth === depth && (p.trail || []).join(" > ") === trail.join(" > "));
          if (!existingPage) {
            pages.push({
              url: pageUrl,
              status: missingLabels || unlabeledImages ? "WARN" : "PASS",
              title: snap.title,
              links: snap.metrics.links,
              buttons: snap.metrics.buttons,
              loadMs: 0,
              componentCounts: snap.metrics,
              depth,
              trail: [...trail]
            });
          }
        }
        return snap;
      };
  const clickTile = async (tile: Awaited<ReturnType<typeof snapshotPage>>["tiles"][number]) => {
        const locatorIndex = await page.evaluate(({ selector, expected }) => {
          const clean = (value: string | null | undefined) => (value || "").replace(/\s+/g, " ").trim();
          const visible = (element: Element) => {
            const node = element as HTMLElement;
            const rect = node.getBoundingClientRect();
            const style = getComputedStyle(node);
            return rect.width > 0 && rect.height > 0 && style.display !== "none" && style.visibility !== "hidden" && node.getAttribute("aria-hidden") !== "true";
          };
          const nodes = [...document.querySelectorAll(selector)];
          const candidates = nodes.map((node, index) => ({ node: node as HTMLElement, index }))
            .filter(({ node }) => visible(node))
            .filter(({ node }) => {
              const parent = node.parentElement?.closest(selector);
              return !parent || !visible(parent);
            });
          const label = (element: HTMLElement) => clean([element.innerText || element.textContent, element.getAttribute("aria-label"), element.getAttribute("title")].filter(Boolean).join(" ")).slice(0, 180);
          const href = (element: HTMLElement) => element.getAttribute("href") || element.getAttribute("routerlink") || element.getAttribute("routerLink") || "";
          let candidate = candidates.find(({ node }) => expected.testId && (node.getAttribute("data-testid") === expected.testId || node.querySelector(`[data-testid="${CSS.escape(expected.testId)}"]`)));
          if (!candidate && expected.id) candidate = candidates.find(({ node }) => node.id === expected.id || node.querySelector(`#${CSS.escape(expected.id)}`));
          if (!candidate) candidate = candidates.find(({ node }) => {
            const action = node.matches("a[href], [routerlink], [routerLink], button, [role='button'], [role='link']") ? node : node.querySelector("a[href], [routerlink], [routerLink], button, [role='button'], [role='link']") as HTMLElement | null;
            const target = action || node;
            const rect = target.getBoundingClientRect();
            return label(node) === expected.label && href(target) === expected.href && Math.abs(rect.x - expected.x) <= 12 && Math.abs(rect.y - expected.y) <= 12;
          });
          return candidate ? nodes.indexOf(candidate.node) : -1;
        }, { selector: tileSelector, expected: tile });
        if (locatorIndex < 0) throw new Error(`Could not uniquely re-identify tile: ${tile.label}`);
        const card = page.locator(tileSelector).nth(locatorIndex);
        await card.scrollIntoViewIfNeeded();
        const actions = card.locator(ModuleSelectors.S0012);
        const actionCount = await actions.count().catch(() => 0);
        for (let index = 0; index < actionCount; index++) {
          const action = actions.nth(index);
          if (await action.isVisible().catch(() => false) && await action.isEnabled().catch(() => false)) {
            await action.scrollIntoViewIfNeeded().catch(() => undefined);
            await action.click({ timeout: 7000, noWaitAfter: true });
            return;
          }
        }
        await card.click({ timeout: 7000, noWaitAfter: true, force: false });
      };
  const explore = async (url: string, depth: number, trail: string[], ancestorStates: Set<string>): Promise<void> => {
        if (depth > maxDepth) {
          depthLimitHits++;
          record("Dashboard Tiles", `depth limit: ${trail.join(" > ")}`.slice(0, 180), "WARN", 0, `Maximum depth ${maxDepth} reached`);
          return;
        }
        if (views >= maxViews) {
          viewLimitHits++;
          return;
        }
        if (canonical(page.url()) !== canonical(url)) {
          await page.goto(url, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs });
        }
        await page.waitForTimeout(CONFIG.crawler.settleMs);
        let snap = await scanComponents(depth, trail);
        const branchSignature = `${canonical(page.url())}|${snap.tiles.map(t => `${t.label}:${t.href}`).join(";")}`;
        if (ancestorStates.has(branchSignature)) {
          record("Dashboard Tiles", `cycle detected: ${trail.join(" > ")}`.slice(0, 180), "SKIPPED", 0, "The same route and tile state already exists in this branch");
          return;
        }
        const nextAncestors = new Set(ancestorStates);
        nextAncestors.add(branchSignature);
        const siblings = [...snap.tiles];
        tilesDiscovered += siblings.length;
        record("Dashboard Tiles", `tile level ${depth}: ${trail.join(" > ")}`.slice(0, 180), siblings.length ? "PASS" : "WARN", 0,
          `Tiles at this level=${siblings.length}`, { url: page.url(), depth, tiles: siblings.map(t => t.label) });
  
        for (const tile of siblings) {
          if (clicks >= maxClicks || views >= maxViews) break;
          const label = tile.label.trim().slice(0, 160) || `unnamed tile ${tile.index}`;
          const identity = `${canonical(page.url())}|${trail.join(" > ")}|${label}|${tile.href}|${tile.id}|${tile.testId}`;
          if (attemptedActions.has(identity)) continue;
          attemptedActions.add(identity);
          const safetyText = `${label} ${tile.href}`.replace(/\s+/g, " ").trim();
          const destructiveTileAction = /^(log ?out|sign ?out|delete|remove|approve|reject|make payment|pay now|confirm payment|publish now|upload file|submit application|save changes|update record|reset password|unsubscribe)$/i.test(label) || /\/(logout|signout|delete|remove|approve|reject|payment|publish|upload|submit|save|update|reset-password)(?:[/?#]|$)/i.test(tile.href || "");
          if (tile.disabled || destructiveTileAction) {
            safetySkips++;
            record("Dashboard Tiles", `safety skip: ${label}`.slice(0, 180), "SKIPPED", 0, "Disabled or potentially state-changing action blocked by safety policy", { trail, url: page.url() });
            continue;
          }
          if (tile.href && !resolveUrl(tile.href, page.url())) {
            safetySkips++;
            record("Dashboard Tiles", `out-of-scope skip: ${label}`.slice(0, 180), "SKIPPED", 0, `Navigation target is outside the configured application scope: ${tile.href}`, { trail });
            continue;
          }
          const beforeUrl = page.url();
          const beforeSignature = snap.signature;
          clicks++;
          try {
            await clickTile(tile);
            await page.waitForTimeout(CONFIG.crawler.settleMs);
            const afterUrl = page.url();
            const after = await snapshotPage();
            const afterSignature = `${canonical(afterUrl)}|${after.signature}`;
            const nextTrail = [...trail, label];
            const routeChanged = canonical(afterUrl) !== canonical(beforeUrl);
            const stateChanged = afterSignature !== `${canonical(beforeUrl)}|${beforeSignature}`;
            if (routeChanged || stateChanged) {
              childBranches++;
              record("Dashboard Tiles", `open child branch: ${label}`.slice(0, 180), "PASS", 0,
                `routeChanged=${routeChanged}, viewStateChanged=${stateChanged}, nextTiles=${after.tiles.length}`, { from: beforeUrl, to: afterUrl, depth, trail: nextTrail });
              if (routeChanged) {
                const nextUrl = resolveUrl(afterUrl, beforeUrl);
                if (nextUrl) await explore(nextUrl, depth + 1, nextTrail, nextAncestors);
              } else {
                await scanComponents(depth + 1, nextTrail);
                const changedTileLabels = after.tiles.map(t => t.label).join("|");
                const previousTileLabels = snap.tiles.map(t => t.label).join("|");
                if (after.tiles.length && changedTileLabels !== previousTileLabels) {
                  await explore(afterUrl, depth + 1, nextTrail, nextAncestors);
                  const backControls = page.locator(ModuleSelectors.S0013);
                  const backCount = await backControls.count().catch(() => 0);
                  let restored = false;
                  for (let backIndex = 0; backIndex < Math.min(backCount, 80); backIndex++) {
                    const control = backControls.nth(backIndex);
                    const labelText = `${await control.innerText().catch(() => "")} ${await control.getAttribute("aria-label").catch(() => "")} ${await control.getAttribute("title").catch(() => "")}`.replace(/\s+/g, " ").trim();
                    if (!/^(back|go back|return|dashboard|home|back to dashboard|close)$/i.test(labelText)) continue;
                    if (!(await control.isEnabled().catch(() => false))) continue;
                    await control.click({ timeout: 2500 }).catch(() => undefined);
                    await page.waitForTimeout(CONFIG.crawler.settleMs);
                    const restoredSnap = await snapshotPage();
                    if (restoredSnap.tiles.map(t => t.label).join("|") === previousTileLabels) {
                      restored = true;
                      break;
                    }
                  }
                  if (!restored) {
                    warnings++;
                    record("Dashboard Tiles", `parent view restore warning: ${label}`.slice(0, 180), "WARN", 0,
                      "Nested same-route view had no detectable back control; reloading the route to continue sibling coverage", { url: page.url(), trail: nextTrail });
                    await page.goto(beforeUrl, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs }).catch(() => undefined);
                    await page.waitForTimeout(CONFIG.crawler.settleMs);
                  }
                }
              }
            } else {
              record("Dashboard Tiles", `tile did not expose child view: ${label}`.slice(0, 180), "WARN", 0,
                "Click completed but no route or meaningful DOM/tile state change was detected", { url: afterUrl, depth, trail: nextTrail });
            }
          } catch (error) {
            warnings++;
            record("Dashboard Tiles", `tile interaction error: ${label}`.slice(0, 180), "WARN", 0,
              error instanceof Error ? error.message.slice(0, 260) : String(error), { url: beforeUrl, depth, trail });
          }
          if (canonical(page.url()) !== canonical(beforeUrl)) {
            await page.goto(beforeUrl, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs }).catch(() => undefined);
            await page.waitForTimeout(CONFIG.crawler.settleMs);
          }
          snap = await snapshotPage();
        }
        record("Dashboard Tiles", `completed branch: ${trail.join(" > ")}`.slice(0, 180), "PASS", 0,
          "Explored this branch before proceeding to its next sibling", { depth, url: page.url(), siblingCount: siblings.length });
      };
  try {
        await explore(dashboardUrl, 0, ["Dashboard"], new Set<string>());
        const duration = Math.round(performance.now() - started);
        const limited = depthLimitHits > 0 || viewLimitHits > 0 || clicks >= maxClicks;
        record("Dashboard Tiles", "recursive application exploration summary", views > 0 && tilesDiscovered > 0 ? (limited || warnings ? "WARN" : "PASS") : "FAIL", duration,
          `uniquePageStates=${pageSignatures.size}, views=${views}, parentTiles=${tilesDiscovered}, siblingTilesVisited=${attemptedActions.size}, clicks=${clicks}, childBranches=${childBranches}, componentsScanned=${componentsScanned}, safetySkips=${safetySkips}, warnings=${warnings}, depthLimitHits=${depthLimitHits}, viewLimitHits=${viewLimitHits}, maxDepth=${maxDepth}, maxViews=${maxViews}, maxClicks=${maxClicks}`,
          { maxDepth, maxViews, maxClicks, pages: [...pageSignatures] });
        expect(views, "At least one application view must be scanned").toBeGreaterThan(0);
        expect(tilesDiscovered, "Dashboard tiles must be discovered").toBeGreaterThan(0);
        await page.goto(dashboardUrl, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs }).catch(() => undefined);
      } catch (error) {
        record("Dashboard Tiles", "recursive application exploration", "ERROR", Math.round(performance.now() - started), error instanceof Error ? error.message : String(error));
        throw error;
      }
}


export async function run_Prgi_webapplication_dom_Scanner_10(
  fixtures: Record<string, any>,
  _testInfo?: PlaywrightTestInfo
): Promise<void> {
  
  if (!enabled("crawl")) {
        record("Crawl", "recursive safe exploration", "SKIPPED", 0, "Suite disabled");
        return;
      }
  const t0 = performance.now();
  const visitedRoutes = new Set<string>();
  const queuedRoutes = new Set<string>();
  const routeQueue: string[] = [dashboardUrl];
  const testedControls = new Set<string>();
  let safeClicks = 0;
  let nestedControlsFound = 0;
  let clickFailures = 0;
  let blockedControls = 0;
  const normalizeRoute = (raw: string): string => {
        const u = new URL(raw);
        u.search = "";
        return u.toString().replace(/\/$/, "");
      };
  const enqueueRoute = (raw: string, current: string): void => {
        const resolved = resolveUrl(raw, current);
        if (!resolved) return;
        const key = normalizeRoute(resolved);
        if (!visitedRoutes.has(key) && !queuedRoutes.has(key) && routeQueue.length < CONFIG.crawler.maxPages * 3) {
          routeQueue.push(resolved);
          queuedRoutes.add(key);
        }
      };
  const getControls = async () => page.locator(
        ModuleSelectors.S0014
      );
  const readControl = async (locator: ReturnType<typeof page.locator>, index: number) => {
        const item = locator.nth(index);
        return item.evaluate((node) => {
          const el = node as HTMLElement;
          const text = (el.innerText || el.textContent || "").replace(/\s+/g, " ").trim();
          const attrs = ["aria-label", "title", "href", "routerlink", "routerLink", "data-testid", "name", "id", "role"];
          const values = attrs.map((name) => `${name}=${el.getAttribute(name) || ""}`).join("|");
          const cls = typeof el.className === "string" ? el.className : "";
          const parentText = (el.parentElement?.innerText || "").replace(/\s+/g, " ").trim().slice(0, 120);
          const label = [text, values, cls, parentText].filter(Boolean).join(" ").replace(/\s+/g, " ").trim();
          const href = el.getAttribute("href") || el.getAttribute("routerlink") || el.getAttribute("routerLink") || "";
          return {
            tag: el.tagName.toLowerCase(),
            text: text.slice(0, 160),
            label: label.slice(0, 500),
            href,
            disabled: Boolean((el as HTMLButtonElement).disabled) ||
              el.getAttribute("aria-disabled") === "true" ||
              el.hasAttribute("disabled"),
            visible: Boolean(el.getClientRects().length) && getComputedStyle(el).visibility !== "hidden",
            expanded: el.getAttribute("aria-expanded") || "",
            role: el.getAttribute("role") || "",
            index
          };
        }).catch(() => null);
      };
  const isBlockedControl = (text: string, tag: string, href: string): boolean => {
        if (/^(submit|reset)$/i.test(tag)) return true;
        if (/^(log ?out|sign ?out|delete|remove|approve|reject|make payment|pay now|confirm payment|publish now|upload file|submit application|save changes|update record|reset password|unsubscribe)$/i.test(text.trim())) return true;
        if (/\/(logout|signout|delete|remove|approve|reject|payment|publish|upload|submit|save|update|reset-password)(?:[/?#]|$)/i.test(href)) return true;
        return false;
      };
  const exploreCurrentPage = async (): Promise<void> => {
        const routeBefore = page.url();
        const limit = CONFIG.crawler.maxElementsPerPage;
        const routeControlKeys = new Set<string>();
        for (let i = 0; i < limit && safeClicks < CONFIG.crawler.maxSafeClicks; i++) {
          const controls = await getControls();
          const countNow = await controls.count().catch(() => 0);
          if (i >= countNow) break;
          const info = await readControl(controls, i);
          if (!info || !info.visible || info.disabled) continue;
          const label = info.label.trim();
          const text = info.text.trim();
          const identity = `${routeBefore}|${info.tag}|${label}|${i}`;
          if (testedControls.has(identity)) continue;
          const looksInteractive =
            /^(a|button|input)$/.test(info.tag) ||
            Boolean(info.href) ||
            Boolean(info.role) ||
            /tile|card|icon|click|menu|nav|expand|accordion|tab|dropdown/i.test(label) ||
            info.expanded !== "";
          if (!looksInteractive) continue;
          if (isBlockedControl(text, info.tag, info.href)) {
            blockedControls++;
            testedControls.add(identity);
            continue;
          }
          const resolvedHref = info.href ? resolveUrl(info.href, routeBefore) : undefined;
          if (info.href && !resolvedHref) {
            testedControls.add(identity);
            continue;
          }
          const routeKey = `${info.tag}|${text}|${info.href}|${info.role}`;
          if (routeControlKeys.has(routeKey)) {
            testedControls.add(identity);
            continue;
          }
          routeControlKeys.add(routeKey);
          testedControls.add(identity);
          nestedControlsFound++;
          const beforeUrl = page.url();
          const beforeTitle = await page.title().catch(() => "");
          let clicked = false;
          try {
            const currentControls = await getControls();
            const currentInfo = await readControl(currentControls, i);
            if (!currentInfo || !currentInfo.visible || currentInfo.disabled) continue;
            if (currentInfo.tag !== info.tag || currentInfo.text !== info.text || currentInfo.href !== info.href || currentInfo.role !== info.role) {
              record("Crawl", `stale control skipped: ${text || info.tag}`.slice(0, 180), "WARN", 0,
                "DOM changed after discovery; refusing to click a different element at the old index", { url: beforeUrl, selectorIndex: i, expected: { tag: info.tag, text: info.text, href: info.href, role: info.role }, current: currentInfo });
              continue;
            }
            await currentControls.nth(i).scrollIntoViewIfNeeded({ timeout: 2000 }).catch(() => undefined);
            await currentControls.nth(i).click({ timeout: 4000, noWaitAfter: true });
            clicked = true;
            safeClicks++;
            await page.waitForTimeout(CONFIG.crawler.settleMs);
            const afterUrl = page.url();
            if (afterUrl !== beforeUrl && resolveUrl(afterUrl, beforeUrl)) {
              enqueueRoute(afterUrl, beforeUrl);
              pages.push({
                url: afterUrl,
                status: "PASS",
                title: await page.title().catch(() => ""),
                links: await page.locator(ModuleSelectors.S0015).count().catch(() => 0),
                buttons: await page.locator(ModuleSelectors.S0016).count().catch(() => 0)
              });
              await screenshot(page, `nested-${safeClicks}`);
              await page.goto(beforeUrl, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs }).catch(() => undefined);
              await page.waitForTimeout(CONFIG.crawler.settleMs);
            } else {
              const expanded = await page.locator(ModuleSelectors.S0017).count().catch(() => 0);
              if (expanded > 0) {
                const afterCount = await (await getControls()).count().catch(() => 0);
                if (afterCount > countNow) {
                  console.log(`[CRAWL] Nested controls exposed on ${page.url()}: ${afterCount - countNow}`);
                }
              }
              const links = await page.locator(ModuleSelectors.S0015).evaluateAll((els) =>
                els.map((el) => (el as HTMLElement).getAttribute("href") ||
                  (el as HTMLElement).getAttribute("routerlink") ||
                  (el as HTMLElement).getAttribute("routerLink") || "").filter(Boolean)
              ).catch(() => [] as string[]);
              for (const raw of links) enqueueRoute(raw, page.url());
            }
          } catch (error) {
            clickFailures++;
            record(
              "Crawl",
              `safe control click: ${text || info.tag || `control-${i}`}`.slice(0, 180),
              "WARN",
              0,
              error instanceof Error ? error.message.slice(0, 300) : String(error).slice(0, 300),
              { url: beforeUrl, selectorIndex: i, label: label.slice(0, 200), clicked }
            );
          }
          if (page.url() !== beforeUrl && page.url() !== routeBefore && resolveUrl(page.url(), beforeUrl)) {
            enqueueRoute(page.url(), beforeUrl);
          }
          if (safeClicks % 20 === 0 && safeClicks > 0) {
            console.log(`[CRAWL] Safe clicks=${safeClicks}, discovered controls=${nestedControlsFound}, queued routes=${routeQueue.length}`);
          }
          if (page.url() !== routeBefore && !resolveUrl(page.url(), routeBefore)) {
            await page.goto(routeBefore, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs }).catch(() => undefined);
          }
        }
      };
  try {
        await page.goto(dashboardUrl, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs });
        await page.waitForTimeout(CONFIG.crawler.settleMs);
        let routesScanned = 0;
        while (routeQueue.length > 0 && routesScanned < CONFIG.crawler.maxPages) {
          const rawUrl = routeQueue.shift()!;
          const key = normalizeRoute(rawUrl);
          queuedRoutes.delete(key);
          if (visitedRoutes.has(key)) continue;
          visitedRoutes.add(key);
          routesScanned++;
  
          const pageStart = performance.now();
          try {
            await page.goto(rawUrl, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs });
            await page.waitForTimeout(CONFIG.crawler.settleMs);
            const actualUrl = page.url();
            const title = await page.title().catch(() => "");
            const links = await page.locator(ModuleSelectors.S0015).count().catch(() => 0);
            const buttons = await page.locator(ModuleSelectors.S0016).count().catch(() => 0);
            pages.push({
              url: actualUrl,
              status: resolveUrl(actualUrl, rawUrl) ? "PASS" : "SKIPPED",
              title,
              loadMs: Math.round(performance.now() - pageStart),
              links,
              buttons
            });
            const routeLinks = await page.locator(ModuleSelectors.S0015).evaluateAll((els) =>
              els.map((el) => (el as HTMLElement).getAttribute("href") ||
                (el as HTMLElement).getAttribute("routerlink") ||
                (el as HTMLElement).getAttribute("routerLink") || "").filter(Boolean)
            ).catch(() => [] as string[]);
            for (const link of routeLinks) enqueueRoute(link, actualUrl);
  
            await exploreCurrentPage();
            if (CONFIG.crawler.screenshots && routesScanned <= 50) {
              await screenshot(page, `route-${routesScanned}`);
            }
          } catch (error) {
            pages.push({
              url: rawUrl,
              status: "FAIL",
              error: error instanceof Error ? error.message : String(error),
              loadMs: Math.round(performance.now() - pageStart)
            });
            record("Crawl", `route scan ${rawUrl}`, "FAIL", Math.round(performance.now() - pageStart), String(error));
          }
        }
        const durationMs = Math.round(performance.now() - t0);
        record(
          "Crawl",
          "recursive safe exploration",
          clickFailures === 0 && routesScanned > 0 && nestedControlsFound > 0 && safeClicks > 0 ? "PASS" : "WARN",
          durationMs,
          `routes=${routesScanned}, controlsDiscovered=${nestedControlsFound}, safeClicks=${safeClicks}, clickWarnings=${clickFailures}, blocked=${blockedControls}, queuedRemaining=${routeQueue.length}`
        );
      } catch (error) {
        record("Crawl", "recursive safe exploration", "ERROR", Math.round(performance.now() - t0), error instanceof Error ? error.message : String(error));
      }
}


export async function run_Prgi_webapplication_dom_Scanner_11(
  fixtures: Record<string, any>,
  _testInfo?: PlaywrightTestInfo
): Promise<void> {
  
  if (!enabled("crawl")) {
        record("Component Discovery", "dropdowns downloads and icons", "SKIPPED", 0, "Crawl suite disabled");
        return;
      }
  const started = performance.now();
  const downloadDir = path.join(CONFIG.reports.dir, "downloads");
  await fs.mkdir(downloadDir, { recursive: true });
  const seenDropdowns = new Set<string>();
  const seenDownloads = new Set<string>();
  const seenIcons = new Set<string>();
  let dropdownCount = 0;
  let optionCount = 0;
  let downloadCount = 0;
  let iconCount = 0;
  let warnings = 0;
  const maxItems = 120;
  const safeIdentity = (value: string) => value.replace(/\s+/g, " ").trim().slice(0, 180);
  const isVisible = async (locator: import("@playwright/test").Locator) => locator.isVisible().catch(() => false);
  try {
        await page.goto(dashboardUrl, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs });
        await page.waitForTimeout(CONFIG.crawler.settleMs);
        const start = performance.now();
        const routeQueue = [page.url()];
        const visited = new Set<string>();
        while (routeQueue.length && visited.size < Math.min(CONFIG.crawler.maxPages, 80)) {
          const route = routeQueue.shift()!;
          const routeKey = route.split("?")[0].replace(/\/$/, "");
          if (visited.has(routeKey)) continue;
          visited.add(routeKey);
          if (page.url() !== route) {
            await page.goto(route, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs }).catch(() => undefined);
            await page.waitForTimeout(CONFIG.crawler.settleMs);
          }
          const pageUrl = page.url();
          const routeLinks = await page.locator(ModuleSelectors.S0015).evaluateAll(nodes => nodes.map(node => {
            const el = node as HTMLElement;
            return el.getAttribute("href") || el.getAttribute("routerlink") || el.getAttribute("routerLink") || "";
          })).catch(() => [] as string[]);
          for (const href of routeLinks) {
            const resolved = resolveUrl(href, pageUrl);
            if (resolved && !visited.has(resolved.split("?")[0].replace(/\/$/, "")) && routeQueue.length < 300) routeQueue.push(resolved);
          }
  
          const dropdowns = page.locator(ModuleSelectors.S0018);
          const dropdownTotal = Math.min(await dropdowns.count().catch(() => 0), maxItems);
          for (let i = 0; i < dropdownTotal; i++) {
            const dropdown = dropdowns.nth(i);
            if (!(await isVisible(dropdown))) continue;
            const meta = await dropdown.evaluate(el => {
              const e = el as HTMLElement;
              return {
                tag: e.tagName.toLowerCase(),
                id: e.id || "",
                name: e.getAttribute("name") || e.getAttribute("formcontrolname") || "",
                label: (e.innerText || e.getAttribute("aria-label") || e.getAttribute("placeholder") || e.getAttribute("name") || e.getAttribute("formcontrolname") || "").replace(/\s+/g, " ").trim().slice(0, 140),
                options: e instanceof HTMLSelectElement ? [...e.options].map(o => ({ text: o.text.trim(), value: o.value, disabled: o.disabled })) : []
              };
            }).catch(() => null);
            if (!meta) continue;
            const identity = `${pageUrl}|${meta.tag}|${meta.id}|${meta.name}|${meta.label}|${i}`;
            if (seenDropdowns.has(identity)) continue;
            seenDropdowns.add(identity);
            dropdownCount++;
            let options = meta.options;
            if (meta.tag !== "select") {
              try {
                await dropdown.scrollIntoViewIfNeeded({ timeout: 1500 });
                await dropdown.click({ timeout: 2500 });
                await page.waitForTimeout(150);
                options = await page.locator(ModuleSelectors.S0019).evaluateAll(nodes => nodes.slice(0, 200).map(node => ({
                  text: ((node as HTMLElement).innerText || node.textContent || "").replace(/\s+/g, " ").trim().slice(0, 160),
                  value: node.getAttribute("value") || node.getAttribute("data-value") || "",
                  disabled: node.getAttribute("aria-disabled") === "true" || node.hasAttribute("disabled")
                }))).catch(() => [] as Array<{text:string;value:string;disabled:boolean}>);
                await page.keyboard.press("Escape").catch(() => undefined);
              } catch (error) {
                warnings++;
                record("Dropdown Inventory", `inspect options: ${meta.label || meta.name || meta.tag}`.slice(0, 180), "WARN", 0,
                  error instanceof Error ? error.message.slice(0, 180) : String(error), { url: pageUrl, dropdown: meta });
              }
            }
            optionCount += options.length;
            record("Dropdown Inventory", `dropdown: ${meta.label || meta.name || meta.tag}`.slice(0, 180), options.length ? "PASS" : "WARN", 0,
              `options=${options.length}; ${options.slice(0, 60).map(o => `${o.text || "(blank)"}[value=${o.value}]${o.disabled ? "[disabled]" : ""}`).join(" | ") || "No options captured"}`,
              { url: pageUrl, dropdown: meta, options: options.slice(0, 200) });
          }
          const downloadCandidates = page.locator(ModuleSelectors.S0020);
          const downloadTotal = Math.min(await downloadCandidates.count().catch(() => 0), maxItems);
          for (let i = 0; i < downloadTotal; i++) {
            const item = downloadCandidates.nth(i);
            if (!(await isVisible(item))) continue;
            const info = await item.evaluate(el => {
              const e = el as HTMLElement;
              const label = [e.innerText, e.getAttribute("aria-label"), e.getAttribute("title"), e.getAttribute("mattooltip")].filter(Boolean).join(" ").replace(/\s+/g, " ").trim().slice(0, 180);
              return { label, href: e.getAttribute("href") || "", download: e.getAttribute("download") || "", tag: e.tagName.toLowerCase(), disabled: Boolean((e as HTMLButtonElement).disabled) || e.getAttribute("aria-disabled") === "true" };
            }).catch(() => null);
            if (!info || info.disabled) continue;
            const candidate = Boolean(info.download) || /download|export|excel|spreadsheet|pdf|csv|report|print/i.test(info.label) || /\.(pdf|csv|xlsx?|docx?|zip|png|jpe?g)(?:$|[?#])/i.test(info.href);
            if (!candidate) continue;
            const identity = `${pageUrl}|${info.label}|${info.href}|${info.download}`;
            if (seenDownloads.has(identity)) continue;
            seenDownloads.add(identity);
            const combined = `${info.label} ${info.href}`;
            if (CONFIG.blockedPatterns.some(pattern => pattern.test(combined) && !/download|export/i.test(pattern.source))) continue;
            if (info.href && /^(javascript:|data:|blob:)/i.test(info.href)) {
              record("Downloads", `download candidate: ${info.label || info.href}`.slice(0, 180), "WARN", 0, "Dynamic download target detected; automatic click skipped", { url: pageUrl, ...info });
              continue;
            }
            try {
              await item.scrollIntoViewIfNeeded({ timeout: 1500 });
              const downloadPromise = page.waitForEvent("download", { timeout: 3500 }).catch(() => null);
              const popupPromise = page.waitForEvent("popup", { timeout: 1200 }).catch(() => null);
              await item.click({ timeout: 2500, noWaitAfter: true });
              const download = await downloadPromise;
              const popup = await popupPromise;
              if (download) {
                const suggested = download.suggestedFilename().replace(/[^a-z0-9._-]/gi, "_").slice(0, 140) || `download-${downloadCount + 1}`;
                const target = path.join(downloadDir, `${String(downloadCount + 1).padStart(3, "0")}-${suggested}`);
                await download.saveAs(target);
                downloadCount++;
                record("Downloads", `downloaded: ${suggested}`.slice(0, 180), "PASS", 0, `Saved ${target}`, { url: pageUrl, label: info.label, href: info.href, path: target });
              } else if (popup) {
                const popupUrl = popup.url();
                const title = await popup.title().catch(() => "");
                record("Downloads", `opened file preview: ${info.label || info.href}`.slice(0, 180), "WARN", 0,
                  `No browser download event; opened new page instead. URL=${popupUrl}; title=${title}`, { url: pageUrl, ...info, previewUrl: popupUrl });
                await popup.close().catch(() => undefined);
              } else {
                record("Downloads", `download candidate: ${info.label || info.href}`.slice(0, 180), "WARN", 0,
                  "Click completed but no browser download event or popup was detected; inspect the captured link/response", { url: pageUrl, ...info });
              }
            } catch (error) {
              warnings++;
              record("Downloads", `download check: ${info.label || info.href}`.slice(0, 180), "WARN", 0,
                error instanceof Error ? error.message.slice(0, 200) : String(error), { url: pageUrl, ...info });
            }
          }
  
          const icons = page.locator(ModuleSelectors.S0021);
          const iconTotal = Math.min(await icons.count().catch(() => 0), maxItems);
          for (let i = 0; i < iconTotal; i++) {
            const icon = icons.nth(i);
            if (!(await isVisible(icon))) continue;
            const info = await icon.evaluate(el => {
              const e = el as HTMLElement;
              const actionable = e.closest("button, a[href], [routerlink], [routerLink], [role='button'], [role='link'], [tabindex='0']") as HTMLElement | null;
              const owner = actionable || e;
              const label = [owner.innerText, owner.getAttribute("aria-label"), owner.getAttribute("title"), owner.getAttribute("mattooltip"), e.getAttribute("aria-label"), e.getAttribute("title")].filter(Boolean).join(" ").replace(/\s+/g, " ").trim().slice(0, 180);
              return { label, tag: e.tagName.toLowerCase(), iconText: (e.innerText || e.textContent || "").trim().slice(0, 60), ownerTag: owner.tagName.toLowerCase(), ownerHref: owner.getAttribute("href") || owner.getAttribute("routerlink") || owner.getAttribute("routerLink") || "", ownerId: owner.id || "", actionable: Boolean(actionable), disabled: Boolean((owner as HTMLButtonElement).disabled) || owner.getAttribute("aria-disabled") === "true" };
            }).catch(() => null);
            if (!info || !info.actionable || info.disabled) continue;
            const identity = `${pageUrl}|${info.ownerTag}|${info.ownerId}|${info.ownerHref}|${info.label}|${info.iconText}`;
            if (seenIcons.has(identity)) continue;
            seenIcons.add(identity);
            if (!info.label || /^(log ?out|sign ?out|delete|remove|approve|reject|make payment|pay now|confirm payment|publish now|upload file|submit application|save changes|update record|reset password|unsubscribe)$/i.test(info.label.trim())) {
              record("Icon Checks", `safety skip icon: ${info.label || info.iconText || info.tag}`.slice(0, 180), "SKIPPED", 0,
                "Unlabeled or potentially state-changing icon action skipped", { url: pageUrl, ...info });
              continue;
            }
            const owner = icon.locator(ModuleSelectors.S0022).first();
            const beforeUrl = page.url();
            const beforeText = (await page.locator(ModuleSelectors.S0004).innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 1200);
            try {
              await owner.scrollIntoViewIfNeeded({ timeout: 1500 });
              await owner.click({ timeout: 2500, noWaitAfter: true });
              await page.waitForTimeout(250);
              const afterUrl = page.url();
              const afterText = (await page.locator(ModuleSelectors.S0004).innerText().catch(() => "")).replace(/\s+/g, " ").slice(0, 1200);
              const changed = beforeUrl !== afterUrl || beforeText !== afterText || await page.locator(ModuleSelectors.S0023).count().catch(() => 0) > 0;
              iconCount++;
              record("Icon Checks", `icon: ${info.label}`.slice(0, 180), changed ? "PASS" : "WARN", 0,
                `actionable icon clicked; observableViewChange=${changed}; urlChanged=${beforeUrl !== afterUrl}`, { url: beforeUrl, afterUrl, ...info });
              if (afterUrl !== beforeUrl && resolveUrl(afterUrl, beforeUrl)) {
                await page.goto(beforeUrl, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs }).catch(() => undefined);
                await page.waitForTimeout(CONFIG.crawler.settleMs);
              } else if (afterUrl !== beforeUrl) {
                record("Icon Checks", `out-of-scope icon navigation: ${info.label}`.slice(0, 180), "WARN", 0, `Navigation moved outside configured scope: ${afterUrl}`, { beforeUrl, afterUrl });
                await page.goto(beforeUrl, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs }).catch(() => undefined);
              } else {
                await page.keyboard.press("Escape").catch(() => undefined);
              }
            } catch (error) {
              warnings++;
              record("Icon Checks", `icon interaction: ${info.label}`.slice(0, 180), "WARN", 0,
                error instanceof Error ? error.message.slice(0, 200) : String(error), { url: pageUrl, ...info });
            }
          }
        }
        const duration = Math.round(performance.now() - started);
        const status: Status = warnings ? "WARN" : visited.size ? "PASS" : "FAIL";
        record("Component Discovery", "dropdown values downloads and icons summary", status, duration,
          `routes=${visited.size}, dropdowns=${dropdownCount}, options=${optionCount}, downloadedFiles=${downloadCount}, actionableIconsChecked=${iconCount}, warnings=${warnings}, downloadDirectory=${downloadDir}`,
          { routes: [...visited], dropdowns: [...seenDropdowns], downloads: [...seenDownloads], icons: [...seenIcons], downloadDir });
        await page.goto(dashboardUrl, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs }).catch(() => undefined);
      } catch (error) {
        record("Component Discovery", "dropdown values downloads and icons summary", "ERROR", Math.round(performance.now() - started), error instanceof Error ? error.message : String(error));
        throw error;
      }
}


export async function run_Prgi_webapplication_dom_Scanner_12(
  fixtures: Record<string, any>,
  _testInfo?: PlaywrightTestInfo
): Promise<void> {
  
  if (!enabled("load") || !CONFIG.load.enabled) {
        record("Load", "concurrent requests", "SKIPPED", 0);
        return;
      }
  const t0 = performance.now();
  const users = CONFIG.load.concurrentUsers;
  const perUser = CONFIG.load.requestsPerUser;
  const targetUrl = dashboardUrl;
  const latencies: number[] = [];
  let success = 0;
  let fail = 0;
  async function userSession(ctx: BrowserContext, id: number): Promise<void> {
        const page = await ctx.newPage();
        for (let i = 0; i < perUser; i++) {
          const start = performance.now();
          try {
            const res = await page.goto(targetUrl, {
              waitUntil: "domcontentloaded",
              timeout: CONFIG.timeouts.navigationMs,
            });
            const ms = Math.round(performance.now() - start);
            latencies.push(ms);
            if (res && res.status() >= 400) fail++;
            else success++;
          } catch {
            fail++;
            latencies.push(Math.round(performance.now() - start));
          }
          await page.waitForTimeout(CONFIG.load.rampMs);
        }
        await page.close();
      }
  try {
        const contexts: BrowserContext[] = [];
        for (let u = 0; u < users; u++) {
          contexts.push(await suiteBrowser.newContext({ baseURL: CONFIG.baseUrl, storageState: await suiteContext.storageState() }));
        }
        await Promise.all(contexts.map((ctx, i) => userSession(ctx, i)));
        await Promise.all(contexts.map((c) => c.close()));
  
        latencies.sort((a, b) => a - b);
        const avg = latencies.length ? Math.round(latencies.reduce((a, b) => a + b, 0) / latencies.length) : 0;
        const p95 = latencies.length ? latencies[Math.floor(latencies.length * 0.95)] : 0;
        const max = latencies.length ? latencies[latencies.length - 1] : 0;
  
        setLoadStats({
          concurrentUsers: users,
          totalRequests: users * perUser,
          successCount: success,
          failCount: fail,
          avgMs: avg,
          p95Ms: p95,
          maxMs: max,
        });
  
        const ms = Math.round(performance.now() - t0);
        record(
          "Load",
          "concurrent requests",
          fail === 0 ? "PASS" : "WARN",
          ms,
          `users=${users}, reqs=${users * perUser}, ok=${success}, fail=${fail}, avg=${avg}ms, p95=${p95}ms, max=${max}ms`
        );
      } catch (e) {
        record("Load", "concurrent requests", "ERROR", Math.round(performance.now() - t0), String(e));
      }
}


export async function run_Prgi_webapplication_dom_Scanner_13(
  fixtures: Record<string, any>,
  _testInfo?: PlaywrightTestInfo
): Promise<void> {
  
  if (!enabled("security")) {
        record("Security", "mixed content & sensitive paths", "SKIPPED", 0);
        return;
      }
  const t0 = performance.now();
  const mixed: string[] = [];
  page.on("response", (res) => {
        if (page.url().startsWith("https:") && res.url().startsWith("http:")) {
          mixed.push(res.url());
        }
      });
  try {
        const start = dashboardUrl;
        await page.goto(start, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs });
        const hrefs = await page
          .locator(ModuleSelectors.S0024)
          .evaluateAll((els) => els.map((e) => e.getAttribute("href") || ""))
          .catch(() => [] as string[]);
        const sensitive = hrefs.filter((h) =>
          /\/(\.env|config\.json|wp-config|phpinfo|admin\/setup|debug)/i.test(h)
        );
        const ms = Math.round(performance.now() - t0);
        const issues = mixed.length + sensitive.length;
        record(
          "Security",
          "mixed content & sensitive paths",
          issues === 0 ? "PASS" : "WARN",
          ms,
          `mixed-content=${mixed.length}, sensitive-links=${sensitive.length}`
        );
      } catch (e) {
        record("Security", "mixed content & sensitive paths", "ERROR", Math.round(performance.now() - t0), String(e));
      }
}


export async function run_Prgi_webapplication_dom_Scanner_14(
  fixtures: Record<string, any>,
  _testInfo?: PlaywrightTestInfo
): Promise<void> {
  
  const critical = results.filter(
        (r) =>
          (r.status === "FAIL" || r.status === "ERROR") &&
          (r.suite === "Functional" || r.name.includes("base URL"))
      );
  if (critical.length > 0) {
        expect(critical, "Critical functional failures detected").toHaveLength(0);
      } else {
        record(
          "Gate",
          "critical failure check",
          critical.length === 0 ? "PASS" : "WARN",
          0,
          critical.length === 0 ? "No critical failures" : `${critical.length} critical issue(s) – critical failures detected`
        );
      }
}


export async function run_Prgi_webapplication_dom_Scanner_beforeAll_1(fixtures: {browser: PlaywrightBrowser;[key:string]:any}, _testInfo?: PlaywrightTestInfo): Promise<void> {
const { browser } = fixtures;
validateConfig();
setSuiteBrowser(browser);
setSuiteContext(await browser.newContext({ baseURL: CONFIG.baseUrl }));
setScannerPage(await suiteContext.newPage());
page.setDefaultNavigationTimeout(CONFIG.timeouts.navigationMs);
page.setDefaultTimeout(CONFIG.timeouts.elementMs);
console.log("\n╔══════════════════════════════════════════════════════════╗");
console.log("║     PROFESSIONAL COMPLETE TESTING SUITE                  ║");
console.log("╚══════════════════════════════════════════════════════════╝");
console.log(`Site    : ${CONFIG.siteName}`);
console.log(`Base URL: ${CONFIG.baseUrl}`);
console.log(`Target  : ${CONFIG.target}`);
console.log(`Suites  : ${CONFIG.enabledSuites.join(", ")}`);
console.log("");
try {
      authenticated = await login(page);
      if (!authenticated) {
        record("Authentication", "login preflight", "FAIL", 0, "Authentication was not confirmed");
        throw new Error("Authentication failed. Testing is stopped to prevent unauthenticated execution.");
      }
      await page.goto(dashboardUrl, { waitUntil: "domcontentloaded", timeout: CONFIG.timeouts.navigationMs });
      await page.waitForTimeout(500);
      record("Authentication", "login preflight", "PASS", 0, "Login completed and canonical dashboard opened");
    } catch (error) {
      record("Authentication", "login preflight", "ERROR", 0, error instanceof Error ? error.message : String(error));
      await screenshot(page, "authentication-preflight-failed");
      throw error;
    }
}

export async function run_Prgi_webapplication_dom_Scanner_afterAll_2(fixtures: Record<string,any>, _testInfo?: PlaywrightTestInfo): Promise<void> {

try {
      await writeReports();
    } finally {
      if (suiteContext) await suiteContext.close().catch(() => undefined);
    }
}

let authenticated = false;
