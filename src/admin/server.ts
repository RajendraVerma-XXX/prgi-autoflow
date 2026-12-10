import http, { type IncomingMessage, type ServerResponse } from "node:http";
import fs from "node:fs";
import path from "node:path";
import { spawn, type ChildProcess } from "node:child_process";
import { randomBytes, timingSafeEqual } from "node:crypto";
import { listWorkflows, getWorkflow } from "../workflows/registry";
import { prgiModules } from "../modules/prgi/registry";
import { DEFAULT_TEST_DATA, TEST_DATA } from "../../test-data";
import {
  RUNTIME_OVERRIDES_PATH,
  mergeRuntimeOverrides,
  readRuntimeOverrides,
  saveRuntimeOverrides,
} from "../config/runtime-data";
import { environment } from "../config/environment";
import { adminReportService } from "../infrastructure/reporting/admin-report-service";
import { logger } from "../infrastructure/logging/logger";
import { buildPlaywrightFilter, normalizeAdminRunParameters, type AdminRunParameters } from "./run-parameters";
import { getSuite, listSuites } from "../config/suites";
import { listModulesWithDataBindings } from "../config/module-test-data";
import { MODULE_DATA_BINDINGS } from "../config/module-test-data-registry";
import { readModuleRuntimeData, saveModuleRuntimeData, listModuleRuntimeDataFiles } from "../config/module-runtime-data";

type Job = {
  id: string;
  workflow: string;
  title: string;
  status: "running" | "passed" | "failed" | "stopped";
  startedAt: string;
  finishedAt?: string;
  exitCode?: number | null;
  output: string[];
  parameters: { headed: boolean; noDeps: boolean; grep?: string; tag?: string; workers: number; retries: number };
  reportFile?: string;
  process?: ChildProcess;
};
const jobs = new Map<string, Job>();
const publicCandidates = [
  path.resolve(process.cwd(), "public"),
  path.resolve(__dirname, "../../../public"),
];
const publicDir =
  publicCandidates.find((candidate) => fs.existsSync(candidate)) ||
  publicCandidates[0];
const host = process.env.ADMIN_HOST?.trim() || "127.0.0.1";
const port = Number(process.env.ADMIN_PORT || "4173");
const remote = host !== "127.0.0.1" && host !== "localhost";
const secureCookies =
  remote || /^(1|true|yes|on)$/i.test(process.env.ADMIN_SECURE_COOKIES || "");
const token =
  process.env.ADMIN_TOKEN?.trim() ||
  (remote ? randomBytes(24).toString("hex") : "");

function send(res: ServerResponse, status: number, value: unknown): void {
  res.writeHead(status, {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
  });
  res.end(JSON.stringify(value));
}
function authorized(req: IncomingMessage): boolean {
  if (!token) return true;
  const supplied = req.headers.authorization?.replace(/^Bearer\s+/i, "") || "";
  const a = Buffer.from(supplied),
    b = Buffer.from(token);
  return a.length === b.length && timingSafeEqual(a, b);
}
async function readBody(req: IncomingMessage): Promise<any> {
  const chunks: Buffer[] = [];
  let size = 0;
  for await (const chunk of req) {
    const part = Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk);
    size += part.length;
    if (size > 2_000_000) throw new Error("Request body exceeds 2 MB.");
    chunks.push(part);
  }
  return JSON.parse(Buffer.concat(chunks).toString("utf8"));
}
function redactOutput(value: string): string {
  return value
    .replace(/(password|passwd|otp|captcha|access[_ -]?token|refresh[_ -]?token)\s*([:=])\s*([^\s,;]+)/gi, "$1$2[REDACTED]")
    .replace(/(authorization\s*:\s*bearer\s+)[^\s]+/gi, "$1[REDACTED]")
    .replace(/(bearer\s+)[A-Za-z0-9._~-]{16,}/gi, "$1[REDACTED]");
}

function addOutput(job: Job, chunk: Buffer | string, callbacks: AdminJobCallbacks = {}): void {
  for (const line of String(chunk).replace(/\r/g, "").split("\n")) {
    if (!line) continue;
    const normalized = redactOutput(line).slice(0, 4000);
    job.output.push(normalized);
    callbacks.onOutput?.(job, normalized);
  }
  if (job.output.length > 1200) job.output.splice(0, job.output.length - 1200);
}
function publicJob(job: Job): Omit<Job, "process"> {
  const { process: child, ...result } = job;
  void child;
  return result;
}
function stopChild(child: ChildProcess): void {
  if (process.platform === "win32" && child.pid) {
    const killer = spawn("taskkill", ["/PID", String(child.pid), "/T", "/F"], {
      windowsHide: true,
      stdio: "ignore",
    });
    killer.unref();
    return;
  }
  if (child.pid) {
    try {
      process.kill(-child.pid, "SIGTERM");
      return;
    } catch {}
  }
  child.kill("SIGTERM");
}
interface AdminJobCallbacks {
  onStarted?: (job: Readonly<Job>) => void;
  onOutput?: (job: Readonly<Job>, line: string) => void;
  onFinalized?: (job: Readonly<Job>) => void;
}

function persistJobReport(job: Job, message?: string): void {
  const report = {
    id: job.id,
    workflow: job.workflow,
    title: job.title,
    status: job.status,
    startedAt: job.startedAt,
    finishedAt: job.finishedAt ?? new Date().toISOString(),
    durationMs: new Date(job.finishedAt ?? Date.now()).getTime() - new Date(job.startedAt).getTime(),
    exitCode: job.exitCode ?? null,
    parameters: job.parameters,
    message: message ?? null,
    output: job.output.slice(-300),
    htmlReport: (() => {
      const htmlPath = path.resolve(process.cwd(), "playwright-report", "index.html");
      if (!fs.existsSync(htmlPath)) return null;
      return fs.statSync(htmlPath).mtimeMs >= new Date(job.startedAt).getTime()
        ? "/reports/index.html"
        : null;
    })(),
  };
  const reportFile = adminReportService.write(report);
  job.reportFile = path.relative(process.cwd(), reportFile);
}

function finalizeJob(job: Job, status: Job["status"], exitCode: number | null, message?: string, callbacks: AdminJobCallbacks = {}): void {
  job.status = status;
  job.exitCode = exitCode;
  job.finishedAt = new Date().toISOString();
  job.process = undefined;
  if (message) addOutput(job, message, callbacks);
  persistJobReport(job, message);
  callbacks.onFinalized?.(job);
}

function startJob(workflowId: string, rawParameters: AdminRunParameters, callbacks: AdminJobCallbacks = {}): Job {
  const suiteId = workflowId.startsWith("suite:") ? workflowId.slice("suite:".length) : undefined;
  const suite = suiteId ? getSuite(suiteId) : undefined;
  const workflow = suite
    ? { id: `suite:${suite.id}`, title: suite.title, spec: "", project: suite.id, dependsOn: [], standalone: true }
    : getWorkflow(workflowId);
  const parameters = normalizeAdminRunParameters({
    ...rawParameters,
    noDeps: rawParameters.noDeps ?? suite?.defaultNoDeps ?? false,
  });
  const active = [...jobs.values()].find((item) => item.status === "running");
  if (active) throw new Error(`Another workflow is running: ${active.title}.`);
  const job: Job = {
    id: randomBytes(8).toString("hex"),
    workflow: workflow.id,
    title: workflow.title,
    status: "running",
    startedAt: new Date().toISOString(),
    output: [],
    parameters,
  };
  jobs.set(job.id, job);
  const packaged = Boolean((process as NodeJS.Process & { pkg?: boolean }).pkg);
  const tsxCli = path.resolve(process.cwd(), "node_modules", "tsx", "dist", "cli.mjs");
  const grepFilter = buildPlaywrightFilter(parameters);
  const commandArgs = packaged
    ? [
        suite ? "suite" : "run",
        suite ? `--suite=${suite.id}` : `--workflow=${workflow.id}`,
        ...(parameters.headed ? ["--headed"] : []),
        ...(parameters.noDeps ? ["--no-deps"] : []),
        `--workers=${parameters.workers}`,
        `--retries=${parameters.retries}`,
        ...(grepFilter ? [`--grep=${grepFilter}`] : []),
      ]
    : [
        tsxCli,
        "src/index.ts",
        suite ? "suite" : "run",
        suite ? `--suite=${suite.id}` : `--workflow=${workflow.id}`,
        ...(parameters.headed ? ["--headed"] : []),
        ...(parameters.noDeps ? ["--no-deps"] : []),
        `--workers=${parameters.workers}`,
        `--retries=${parameters.retries}`,
        ...(grepFilter ? [`--grep=${grepFilter}`] : []),
      ];
  const child = spawn(process.execPath, commandArgs, {
    cwd: process.cwd(),
    env: { ...process.env, HEADLESS: parameters.headed ? "false" : "true" },
    windowsHide: true,
    detached: process.platform !== "win32",
  });
  job.process = child;
  child.stdout?.on("data", (data: Buffer) => addOutput(job, data));
  child.stderr?.on("data", (data: Buffer) => addOutput(job, data));
  child.on("error", (error) => {
    addOutput(job, error.message, callbacks);
    finalizeJob(job, "failed", 1, error.message, callbacks);
  });
  child.on("close", (code, signal) => {
    if (job.status === "stopped") return;
    const exitCode = code ?? 1;
    const status = exitCode === 0 ? "passed" : "failed";
    finalizeJob(job, status, exitCode, signal ? `Process closed with signal ${signal}` : undefined, callbacks);
  });
  addOutput(job, `Started ${workflow.title} (${workflow.id})`, callbacks);
  addOutput(job, `Parameters: ${JSON.stringify(parameters)}`, callbacks);
  callbacks.onStarted?.(job);
  return job;
}

function getModuleDefaultData(moduleId: string): Record<string, unknown> {
  const sections = MODULE_DATA_BINDINGS[moduleId];
  if (!sections) throw new Error(`Unknown module data binding '${moduleId}'.`);
  const result: Record<string, unknown> = {};
  for (const section of sections) {
    result[section] = DEFAULT_TEST_DATA[section as keyof typeof DEFAULT_TEST_DATA];
  }
  return result;
}

function serveDashboard(res: ServerResponse): void {
  const file = path.join(publicDir, "admin.html");
  if (!fs.existsSync(file))
    return send(res, 404, {
      error: "Admin page missing. Reinstall the project package.",
    });
  res.writeHead(200, {
    "content-type": "text/html; charset=utf-8",
    "cache-control": "no-store",
  });
  fs.createReadStream(file).pipe(res);
}

const server = http.createServer(async (req, res) => {
  try {
    const url = new URL(
      req.url || "/",
      `http://${req.headers.host || "localhost"}`,
    );
    if (url.pathname === "/" && req.method === "GET")
      return serveDashboard(res);
    if (url.pathname === "/reports" || url.pathname.startsWith("/reports/")) {
      if (token) {
        const cookieToken =
          (req.headers.cookie || "")
            .split(";")
            .map((part) => part.trim())
            .find((part) => part.startsWith("prgi_admin="))
            ?.slice("prgi_admin=".length) || "";
        const supplied = cookieToken;
        const a = Buffer.from(supplied),
          b = Buffer.from(token);
        if (a.length !== b.length || !timingSafeEqual(a, b))
          return send(res, 401, {
            error: "Admin token required to view reports.",
          });
      }
      const reportRoot = path.resolve(process.cwd(), "playwright-report");
      const relative =
        url.pathname === "/reports" || url.pathname === "/reports/"
          ? "index.html"
          : decodeURIComponent(url.pathname.slice("/reports/".length));
      const reportFile = path.resolve(reportRoot, relative);
      if (
        !reportFile.startsWith(`${reportRoot}${path.sep}`) ||
        !fs.existsSync(reportFile) ||
        !fs.statSync(reportFile).isFile()
      )
        return send(res, 404, {
          error:
            "Report asset not found. Run a test with the configured HTML reporter first.",
        });
      const extension = path.extname(reportFile).toLowerCase();
      const contentType: Record<string, string> = {
        ".html": "text/html; charset=utf-8",
        ".js": "text/javascript; charset=utf-8",
        ".css": "text/css; charset=utf-8",
        ".json": "application/json; charset=utf-8",
        ".svg": "image/svg+xml",
        ".png": "image/png",
        ".jpg": "image/jpeg",
        ".woff2": "font/woff2",
      };
      res.writeHead(200, {
        "content-type": contentType[extension] || "application/octet-stream",
        "cache-control": "no-store",
      });
      fs.createReadStream(reportFile).pipe(res);
      return;
    }
    if (url.pathname === "/health" && req.method === "GET")
      return send(res, 200, { status: "ok" });
    if (url.pathname === "/api/auth" && req.method === "GET")
      return send(res, 200, { required: Boolean(token), remote });
    if (url.pathname.startsWith("/api/") && !authorized(req))
      return send(res, 401, { error: "Admin token required or invalid." });
    if (url.pathname === "/api/report-session" && req.method === "POST") {
      if (token)
        res.setHeader(
          "set-cookie",
          `prgi_admin=${encodeURIComponent(token)}; HttpOnly; SameSite=Strict; Path=/reports; ${secureCookies ? "Secure; " : ""}Max-Age=3600`,
        );
      return send(res, 200, { ready: true });
    }
    if (url.pathname === "/api/status" && req.method === "GET")
      return send(res, 200, {
        environment: environment.testEnv,
       baseURL: process.env.BASE_URL,
        node: process.version,
        platform: process.platform,
        activeJob:
          [...jobs.values()].find((job) => job.status === "running")?.id ||
          null,
        workflowCount: listWorkflows().length,
        moduleCount: prgiModules.length,
        runtimeOverrides: fs.existsSync(RUNTIME_OVERRIDES_PATH),
        overridePath: path.relative(process.cwd(), RUNTIME_OVERRIDES_PATH),
      });
    if (url.pathname === "/api/validate" && req.method === "POST") {
      const active = [...jobs.values()].find(
        (item) => item.status === "running",
      );
      if (active) throw new Error(`Another task is running: ${active.title}.`);
      const job: Job = {
        id: randomBytes(8).toString("hex"),
        workflow: "platform-validation",
        title: "Platform validation",
        status: "running",
        startedAt: new Date().toISOString(),
        output: [],
        parameters: { headed: false, noDeps: true, workers: 1, retries: 0 },
      };
      jobs.set(job.id, job);
      const scripts = [
        "Scripts/validate-platform.cjs",
        "Scripts/validate-typescript.cjs",
      ];
      const runNext = (index: number): void => {
        if (index >= scripts.length) {
          finalizeJob(job, "passed", 0);
          return;
        }
        const child = spawn(
          process.execPath,
          [path.resolve(process.cwd(), scripts[index])],
          {
            cwd: process.cwd(),
            windowsHide: true,
            detached: process.platform !== "win32",
          },
        );
        job.process = child;
        child.stdout?.on("data", (data: Buffer) => addOutput(job, data));
        child.stderr?.on("data", (data: Buffer) => addOutput(job, data));
        child.on("error", (error) => {
          addOutput(job, error.message);
          finalizeJob(job, "failed", 1, error.message);
        });
        child.on("close", (code) => {
          job.process = undefined;
          if (code !== 0) {
            finalizeJob(job, "failed", code ?? 1);
            return;
          }
          runNext(index + 1);
        });
      };
      runNext(0);
      return send(res, 202, publicJob(job));
    }
    if (url.pathname === "/api/events" && req.method === "GET") {
      res.writeHead(200, {
        "content-type": "text/event-stream; charset=utf-8",
        "cache-control": "no-cache, no-transform",
        connection: "keep-alive",
        "x-accel-buffering": "no",
      });
      const publish = () => {
        if (res.destroyed) return;
        const snapshot = [...jobs.values()].map(publicJob);
        res.write(`event: jobs\ndata: ${JSON.stringify(snapshot)}\n\n`);
      };
      publish();
      const interval = setInterval(publish, 1000);
      req.on("close", () => clearInterval(interval));
      return;
    }
    if (url.pathname === "/api/catalog" && req.method === "GET")
      return send(res, 200, {
        workflows: listWorkflows().map((w) => ({
          id: w.id,
          title: w.title,
          project: w.project || w.id,
          dependsOn: w.dependsOn,
          spec: w.spec,
        })),
        modules: [
          ...prgiModules.map((m) => ({
            id: m.moduleId,
            title: m.title,
            workflows: m.workflows.map((w) => w.id),
          })),
          ...listModulesWithDataBindings()
            .filter((moduleId) => !prgiModules.some((module) => module.moduleId === moduleId))
            .map((moduleId) => ({
              id: moduleId,
              title: moduleId.split("/").map((part) => part.replace(/-/g, " ").replace(/\b\w/g, (letter) => letter.toUpperCase())).join(" / "),
              workflows: [],
            })),
        ],
        suites: listSuites(),
      });
    if (url.pathname === "/api/module-data" && req.method === "GET") {
      const moduleId = url.searchParams.get("module") || "";
      if (!listModulesWithDataBindings().includes(moduleId)) {
        return send(res, 400, { error: "A valid module ID is required." });
      }
      const defaults = getModuleDefaultData(moduleId);
      const overrides = readModuleRuntimeData(moduleId);
      return send(res, 200, {
        module: moduleId,
        defaults,
        overrides,
        effective: mergeRuntimeOverrides(defaults, overrides),
        files: listModuleRuntimeDataFiles(),
      });
    }
    if (url.pathname === "/api/module-data" && req.method === "PUT") {
      const body = await readBody(req);
      if (!body || typeof body.module !== "string" || !listModulesWithDataBindings().includes(body.module)) {
        return send(res, 400, { error: "A valid module ID is required." });
      }
      const file = saveModuleRuntimeData(body.module, body.data);
      return send(res, 200, {
        saved: true,
        module: body.module,
        path: path.relative(process.cwd(), file),
        message: "Module data saved. It applies to the next run of this module.",
      });
    }
    if (url.pathname === "/api/data" && req.method === "GET") {
      const overrides = readRuntimeOverrides();
      return send(res, 200, {
        defaults: DEFAULT_TEST_DATA,
        effective: mergeRuntimeOverrides(DEFAULT_TEST_DATA, overrides),
        overrides,
      });
    }
    if (url.pathname === "/api/data" && req.method === "PUT") {
      const body = await readBody(req);
      saveRuntimeOverrides(body.overrides);
      return send(res, 200, {
        saved: true,
        path: path.relative(process.cwd(), RUNTIME_OVERRIDES_PATH),
        message: "Saved. New values apply to the next launched test run.",
      });
    }
    if (url.pathname === "/api/run" && req.method === "POST") {
      const body = await readBody(req);
      if (!body || typeof body !== "object" || Array.isArray(body) ||
        (typeof body.workflow !== "string" && typeof body.suite !== "string")) {
        return send(res, 400, { error: "A workflow ID or suite ID is required." });
      }
      const target = typeof body.suite === "string" ? `suite:${body.suite}` : body.workflow;
      return send(
        res,
        202,
        publicJob(
          startJob(target, body, {
            onStarted: (job) => logger.info("Admin workflow started", {
              jobId: job.id,
              workflow: job.workflow,
              parameters: job.parameters,
            }),
            onFinalized: (job) => logger.info("Admin workflow finalized", {
              jobId: job.id,
              workflow: job.workflow,
              status: job.status,
              exitCode: job.exitCode,
              reportFile: job.reportFile,
            }),
          }),
        ),
      );
    }
    if (url.pathname === "/api/reports" && req.method === "GET") {
      const requestedLimit = Number(url.searchParams.get("limit") || 50);
      if (!Number.isInteger(requestedLimit) || requestedLimit < 1 || requestedLimit > 200) {
        return send(res, 400, { error: "Report limit must be an integer between 1 and 200." });
      }
      const reports = adminReportService.list(requestedLimit).map(({ output, message, parameters, ...summary }) => summary);
      return send(res, 200, reports);
    }
    const reportMatch = url.pathname.match(/^\/api\/reports\/([a-f0-9]{16})$/i);
    if (reportMatch && req.method === "GET") {
      const report = adminReportService.get(reportMatch[1]);
      return report
        ? send(res, 200, report)
        : send(res, 404, { error: "Execution report not found." });
    }
    if (url.pathname === "/api/jobs" && req.method === "GET")
      return send(
        res,
        200,
        [...jobs.values()]
          .map(publicJob)
          .sort((a, b) => b.startedAt.localeCompare(a.startedAt)),
      );
    const match = url.pathname.match(/^\/api\/jobs\/([a-f0-9]+)$/);
    if (match && req.method === "GET") {
      const job = jobs.get(match[1]);
      return job
        ? send(res, 200, publicJob(job))
        : send(res, 404, { error: "Job not found." });
    }
    if (match && req.method === "DELETE") {
      const job = jobs.get(match[1]);
      if (!job || job.status !== "running" || !job.process)
        return send(res, 409, { error: "Job is not running." });
      const child = job.process;
      finalizeJob(job, "stopped", null, "Stop requested by local agent.");
      stopChild(child);
      return send(res, 200, publicJob(job));
    }
    return send(res, 404, { error: "Not found." });
  } catch (error) {
    const message = error instanceof Error ? error.message : String(error);
    const clientError = /Unknown workflow|Request body exceeds|Unexpected end|JSON/i.test(message);
    return send(res, clientError ? 400 : 500, { error: message });
  }
});
server.listen(port, host, () => {
  process.stdout.write(
    `PRGI Admin Dashboard: http://${host}:${port}\nEnvironment: ${environment.testEnv}\nWorkflows: ${listWorkflows().length} | Modules: ${prgiModules.length}\n`,
  );
  if (token) process.stdout.write(`Admin token: ${token}\n`);
  if (remote)
    process.stdout.write(
      "WARNING: Remote admin binding. Put behind HTTPS/IIS reverse proxy and use a strong ADMIN_TOKEN.\n",
    );
  if (!remote && process.env.ADMIN_OPEN_BROWSER !== "false") {
    const address = `http://${host}:${port}`;
    const opener =
      process.platform === "win32"
        ? { command: "cmd", args: ["/c", "start", "", address] }
        : process.platform === "darwin"
          ? { command: "open", args: [address] }
          : { command: "xdg-open", args: [address] };
    const browser = spawn(opener.command, opener.args, {
      detached: true,
      stdio: "ignore",
      windowsHide: true,
    });
    browser.on("error", () =>
      process.stdout.write(
        "Open the dashboard URL manually if a browser did not launch.\n",
      ),
    );
    browser.unref();
  }
});
process.on("SIGINT", () => server.close(() => process.exit(0)));
process.on("SIGTERM", () => server.close(() => process.exit(0)));
