import fs from "node:fs/promises";
import path from "node:path";

declare const require: (name: string) => any;

export type ReportFormat = "pdf" | "html" | "excel" | "json";
export type TestStatus = "passed" | "failed" | "skipped" | "blocked" | "timedOut" | "interrupted" | "unknown";

export interface TestResult {
  id?: string;
  title: string;
  suite?: string;
  module?: string;
  status: TestStatus;
  durationMs?: number;
  error?: string;
  file?: string;
  line?: number;
  retry?: number;
  attachments?: string[];
  tags?: string[];
}

export interface Defect {
  id?: string;
  title: string;
  severity?: "critical" | "high" | "medium" | "low" | string;
  priority?: string;
  status?: string;
  module?: string;
  owner?: string;
  description?: string;
}

export interface AuditFinding {
  id?: string;
  title: string;
  severity?: string;
  status?: string;
  recommendation?: string;
  evidence?: string[];
}

export interface QualityReportInput {
  projectName?: string;
  application?: string;
  environment?: string;
  executionName?: string;
  generatedAt?: string | Date;
  tests?: TestResult[];
  defects?: Defect[];
  findings?: AuditFinding[];
  evidence?: string[];
  notes?: string[];
  sourceFiles?: string[];
}

export interface ReportOptions {
  outputDirectory?: string;
  fileName?: string;
  formats?: ReportFormat[];
  includeEvidence?: boolean;
  maxEvidencePerTest?: number;
  branding?: {
    companyName?: string;
    productName?: string;
    primaryColor?: string;
    accentColor?: string;
    confidentialityLabel?: string;
    logoPath?: string;
  };
}

export interface ReportOutput {
  files: Partial<Record<ReportFormat, string>>;
  summary: {
    total: number;
    passed: number;
    failed: number;
    skipped: number;
    blocked: number;
    timedOut: number;
    interrupted: number;
    unknown: number;
    passRate: number | null;
    defects: number;
    criticalDefects: number;
    highDefects: number;
    recommendation: "GO" | "NO-GO" | "CONDITIONAL REVIEW" | "INSUFFICIENT DATA";
    unaccountedTests: number;
  };
}

const safeName = (value: string): string =>
  value.trim().replace(/[<>:"/\\|?*\x00-\x1F]/g, "-").replace(/\s+/g, "-").slice(0, 100) || "quality-report";

const escapeHtml = (value: unknown): string =>
  String(value ?? "").replace(/[&<>"']/g, (char) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[char] as string));

const asText = (value: unknown): string => {
  if (typeof value === "string") return value;
  if (value == null) return "";
  try { return JSON.stringify(value); } catch { return String(value); }
};

const normalizeStatus = (value: unknown): TestStatus => {
  const status = String(value ?? "").toLowerCase().replace(/[\s_-]/g, "");
  if (["passed", "pass", "success", "succeeded"].includes(status)) return "passed";
  if (["failed", "fail", "failure", "error"].includes(status)) return "failed";
  if (["skipped", "skip", "notrun", "notexecuted"].includes(status)) return "skipped";
  if (["blocked", "block"].includes(status)) return "blocked";
  if (["timedout", "timeout"].includes(status)) return "timedOut";
  if (["interrupted", "cancelled", "canceled"].includes(status)) return "interrupted";
  return "unknown";
};

const pick = (obj: any, keys: string[]): any => {
  for (const key of keys) if (obj?.[key] !== undefined && obj?.[key] !== null) return obj[key];
  return undefined;
};

function flattenPlaywrightSuites(suites: any[], output: TestResult[] = []): TestResult[] {
  for (const suite of suites ?? []) {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests ?? []) {
        const results = test.results ?? [];
        const last = results[results.length - 1] ?? {};
        const rawStatus = last.status ?? test.status ?? "unknown";
        const attachments = (last.attachments ?? []).map((item: any) => item.path).filter(Boolean);
        output.push({
          title: [spec.title, test.title].filter(Boolean).join(" — ") || "Untitled test",
          suite: suite.title,
          module: suite.title,
          status: normalizeStatus(rawStatus),
          durationMs: Number(last.duration ?? 0),
          error: last.error?.message ?? last.errors?.map((e: any) => e.message).filter(Boolean).join("\n"),
          file: spec.file,
          line: spec.line,
          retry: Number(test.results?.length > 1 ? test.results.length - 1 : 0),
          attachments
        });
      }
    }
    flattenPlaywrightSuites(suite.suites ?? [], output);
  }
  return output;
}

function normalizeObject(raw: any): QualityReportInput {
  if (Array.isArray(raw)) {
    return { tests: raw.map((item, index) => ({
      id: String(item.id ?? index + 1),
      title: String(pick(item, ["title", "name", "test", "testName", "description"]) ?? `Test ${index + 1}`),
      suite: pick(item, ["suite", "describe", "group"]),
      module: pick(item, ["module", "component", "feature"]),
      status: normalizeStatus(pick(item, ["status", "result", "outcome"])),
      durationMs: Number(pick(item, ["durationMs", "duration", "time"]) ?? 0),
      error: asText(pick(item, ["error", "message", "failureMessage"])),
      file: pick(item, ["file", "spec", "fileName"]),
      attachments: Array.isArray(item.attachments) ? item.attachments : []
    })) };
  }

  if (raw?.suites && Array.isArray(raw.suites)) {
    return {
      projectName: raw.config?.projects?.[0]?.name,
      tests: flattenPlaywrightSuites(raw.suites)
    };
  }

  const testsRaw = pick(raw, ["tests", "testResults", "results", "cases", "items"]);
  const tests = Array.isArray(testsRaw) ? normalizeObject(testsRaw).tests ?? [] : [];
  return {
    projectName: pick(raw, ["projectName", "project", "name"]),
    application: pick(raw, ["application", "app"]),
    environment: pick(raw, ["environment", "env"]),
    executionName: pick(raw, ["executionName", "runName", "title"]),
    generatedAt: pick(raw, ["generatedAt", "timestamp", "date"]),
    tests,
    defects: Array.isArray(raw.defects) ? raw.defects.map((d: any) => ({
      id: d.id ?? d.key,
      title: String(d.title ?? d.summary ?? d.name ?? "Untitled defect"),
      severity: d.severity ?? d.impact,
      priority: d.priority,
      status: d.status ?? d.state,
      module: d.module ?? d.component,
      owner: d.owner ?? d.assignee,
      description: d.description
    })) : [],
    findings: Array.isArray(raw.findings) ? raw.findings : Array.isArray(raw.auditFindings) ? raw.auditFindings : [],
    evidence: Array.isArray(raw.evidence) ? raw.evidence : [],
    notes: Array.isArray(raw.notes) ? raw.notes.map(asText) : [],
    sourceFiles: Array.isArray(raw.sourceFiles) ? raw.sourceFiles : []
  };
}

function parseCsv(text: string): any[] {
  const lines = text.replace(/^\uFEFF/, "").split(/\r?\n/).filter((line) => line.trim());
  if (lines.length < 2) return [];
  const parseLine = (line: string): string[] => {
    const cells: string[] = [];
    let cell = "", quoted = false;
    for (let i = 0; i < line.length; i++) {
      const char = line[i];
      if (char === '"' && line[i + 1] === '"' && quoted) { cell += '"'; i++; }
      else if (char === '"') quoted = !quoted;
      else if (char === "," && !quoted) { cells.push(cell); cell = ""; }
      else cell += char;
    }
    cells.push(cell);
    return cells;
  };
  const headers = parseLine(lines[0]).map((v) => v.trim());
  return lines.slice(1).map((line) => {
    const values = parseLine(line);
    return Object.fromEntries(headers.map((header, index) => [header, values[index] ?? ""]));
  });
}

function parseJUnit(xml: string): QualityReportInput {
  const tests: TestResult[] = [];
  const caseRegex = /<testcase\b([^>]*?)(?:\/>|>([\s\S]*?)<\/testcase>)/gi;
  const attr = (source: string, name: string): string | undefined =>
    new RegExp(`${name}=["']([^"']*)["']`, "i").exec(source)?.[1];
  let match: RegExpExecArray | null;
  while ((match = caseRegex.exec(xml))) {
    const attrs = match[1];
    const body = match[2] ?? "";
    const failed = /<(failure|error)\b/i.test(body);
    const skipped = /<skipped\b/i.test(body);
    tests.push({
      title: attr(attrs, "name") ?? "Unnamed test",
      suite: attr(attrs, "classname"),
      status: failed ? "failed" : skipped ? "skipped" : "passed",
      durationMs: Number(attr(attrs, "time") ?? 0) * 1000,
      error: /<(?:failure|error)\b[^>]*>([\s\S]*?)<\/(?:failure|error)>/i.exec(body)?.[1]
    });
  }
  return { tests };
}

export async function loadReportInput(filePath: string): Promise<QualityReportInput> {
  const fullPath = path.resolve(filePath);
  const extension = path.extname(fullPath).toLowerCase();
  const content = await fs.readFile(fullPath, extension === ".xlsx" || extension === ".xlsm" ? undefined : "utf8");
  if ([".json"].includes(extension)) return normalizeObject(JSON.parse(content.toString()));
  if ([".xml"].includes(extension)) return parseJUnit(content.toString());
  if ([".csv"].includes(extension)) return normalizeObject(parseCsv(content.toString()));
  if ([".txt", ".log"].includes(extension)) {
    const lines = content.toString().split(/\r?\n/).filter(Boolean);
    const tests = lines.map((line, index) => {
      const status = /\b(pass(?:ed)?|fail(?:ed)?|skip(?:ped)?|blocked|timeout)\b/i.exec(line)?.[1] ?? "unknown";
      return { id: String(index + 1), title: line.slice(0, 240), status: normalizeStatus(status) };
    });
    return { tests, notes: ["Text logs are interpreted using simple status keyword matching. Review normalized results before distribution."], sourceFiles: [fullPath] };
  }
  if ([".xlsx", ".xlsm"].includes(extension)) {
    const ExcelJS = require("exceljs");
    const workbook = new ExcelJS.Workbook();
    await workbook.xlsx.load(content);
    const sheet = workbook.getWorksheet("Test Results") ?? workbook.worksheets[0];
    if (!sheet) throw new Error("No worksheet found in Excel input.");
    const headers: string[] = [];
    sheet.getRow(1).eachCell((cell: any, col: number) => headers[col - 1] = String(cell.value ?? "").trim());
    const rows: any[] = [];
    sheet.eachRow((row: any, rowNumber: number) => {
      if (rowNumber === 1) return;
      const item: any = {};
      row.eachCell((cell: any, col: number) => item[headers[col - 1] || `column${col}`] = cell.value);
      rows.push(item);
    });
    return { ...normalizeObject(rows), sourceFiles: [fullPath] };
  }
  throw new Error(`Unsupported input extension "${extension}". Supported: JSON, XML, CSV, XLSX, XLSM, TXT and LOG.`);
}

function summarize(input: QualityReportInput): ReportOutput["summary"] {
  const tests = input.tests ?? [];
  const count = (status: TestStatus) => tests.filter((test) => test.status === status).length;
  const passed = count("passed"), failed = count("failed"), skipped = count("skipped");
  const blocked = count("blocked"), timedOut = count("timedOut"), interrupted = count("interrupted"), unknown = count("unknown");
  const criticalDefects = (input.defects ?? []).filter((d) => String(d.severity).toLowerCase() === "critical" && !/closed|resolved|done/i.test(String(d.status))).length;
  const highDefects = (input.defects ?? []).filter((d) => String(d.severity).toLowerCase() === "high" && !/closed|resolved|done/i.test(String(d.status))).length;
  const unaccountedTests = Math.max(0, tests.length - (passed + failed + skipped + blocked + timedOut + interrupted + unknown));
  const executed = passed + failed + timedOut + interrupted;
  const recommendation = tests.length === 0
    ? "INSUFFICIENT DATA"
    : criticalDefects > 0
      ? "NO-GO"
      : failed + timedOut + interrupted > 0 || highDefects > 0 || blocked > 0
        ? "CONDITIONAL REVIEW"
        : unknown > 0 || skipped > 0
          ? "INSUFFICIENT DATA"
          : "GO";
  return {
    total: tests.length, passed, failed, skipped, blocked, timedOut, interrupted, unknown,
    passRate: executed ? Math.round((passed / executed) * 1000) / 10 : null,
    defects: input.defects?.length ?? 0, criticalDefects, highDefects, recommendation, unaccountedTests
  };
}

function buildHtml(input: QualityReportInput, summary: ReportOutput["summary"], options: ReportOptions): string {
  const brand = options.branding ?? {};
  const color = brand.primaryColor ?? "#183153";
  const accent = brand.accentColor ?? "#2878b5";
  const tests = input.tests ?? [];
  const rows = tests.map((t) => `<tr><td>${escapeHtml(t.title)}</td><td>${escapeHtml(t.module ?? t.suite ?? "")}</td><td>${escapeHtml(t.status)}</td><td>${Math.round(t.durationMs ?? 0)} ms</td><td>${escapeHtml(t.error ?? "")}</td></tr>`).join("");
  const defects = (input.defects ?? []).map((d) => `<tr><td>${escapeHtml(d.id ?? "")}</td><td>${escapeHtml(d.title)}</td><td>${escapeHtml(d.severity ?? "Unspecified")}</td><td>${escapeHtml(d.status ?? "Unspecified")}</td></tr>`).join("");
  const evidence = options.includeEvidence === false ? "" : (input.evidence ?? []).map((file) => {
    try {
      const ext = path.extname(file).toLowerCase();
      if (![".png", ".jpg", ".jpeg", ".gif", ".webp"].includes(ext)) return `<li>${escapeHtml(file)}</li>`;
      const mime = ext === ".jpg" ? "image/jpeg" : `image/${ext.slice(1)}`;
      return `<figure><img src="data:${mime};base64,${require("node:fs").readFileSync(file).toString("base64")}" alt="Evidence"><figcaption>${escapeHtml(path.basename(file))}</figcaption></figure>`;
    } catch { return `<li>Unavailable evidence: ${escapeHtml(file)}</li>`; }
  }).join("");
  const findings = (input.findings ?? []).map((f) => `<tr><td>${escapeHtml(f.id ?? "")}</td><td>${escapeHtml(f.title)}</td><td>${escapeHtml(f.severity ?? "")}</td><td>${escapeHtml(f.status ?? "")}</td><td>${escapeHtml(f.recommendation ?? "")}</td></tr>`).join("");
  const metric = (label: string, value: string | number) => `<div class="metric"><small>${escapeHtml(label)}</small><strong>${escapeHtml(value)}</strong></div>`;
  return `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Quality Execution Report</title><style>
  *{box-sizing:border-box}body{font:14px Arial,sans-serif;color:#243247;background:#f3f6fa;margin:0;padding:24px}.page{max-width:1100px;margin:auto;background:white;padding:28px;border:1px solid #d9e1ec}.banner{background:${color};color:white;padding:18px 22px;margin:-28px -28px 24px}.banner h1{margin:0;font-size:24px}.muted{color:#68778b}.grid{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}.metric{border:1px solid #dce4ee;padding:14px;border-radius:6px;background:#fbfcfe}.metric small{display:block;color:#64748b}.metric strong{display:block;font-size:26px;margin-top:6px}.section{margin-top:26px}.section h2{font-size:17px;border-bottom:2px solid ${accent};padding-bottom:8px;color:${color}}table{width:100%;border-collapse:collapse;font-size:12px}th,td{text-align:left;padding:9px;border-bottom:1px solid #e5eaf0;vertical-align:top}th{background:#edf2f8} .decision{font-size:24px;font-weight:bold;color:${summary.recommendation === "GO" ? "#16834a" : "#bd2929"}}.bar{height:14px;background:#e7edf4;display:flex;border-radius:10px;overflow:hidden}.bar span{height:100%}figure{display:inline-block;width:220px;margin:8px}figure img{width:100%;max-height:180px;object-fit:contain;border:1px solid #ddd}figcaption{font-size:11px;color:#667}.footer{margin-top:30px;padding-top:12px;border-top:1px solid #ddd;font-size:11px;color:#667}@media(max-width:700px){.grid{grid-template-columns:repeat(2,1fr)}body{padding:8px}.page{padding:16px}}
  </style></head><body><main class="page"><header class="banner"><h1>TEST EXECUTION & QUALITY REPORT</h1><div>${escapeHtml(brand.companyName ?? "Quality Engineering")} · ${escapeHtml(input.projectName ?? "Project not specified")}</div></header>
  <p><b>Application:</b> ${escapeHtml(input.application ?? "Not specified")} &nbsp; <b>Environment:</b> ${escapeHtml(input.environment ?? "Not specified")}<br><b>Execution:</b> ${escapeHtml(input.executionName ?? "Execution report")} &nbsp; <b>Generated:</b> ${escapeHtml(new Date(input.generatedAt ?? Date.now()).toLocaleString())}</p>
  <section class="section"><h2>Test Summary</h2><div class="grid">${metric("Total Tests",summary.total)}${metric("Passed",summary.passed)}${metric("Failed",summary.failed)}${metric("Blocked",summary.blocked)}${metric("Skipped",summary.skipped)}${metric("Timed Out",summary.timedOut)}${metric("Interrupted",summary.interrupted)}${metric("Pass Rate",summary.passRate === null ? "N/A" : `${summary.passRate}%`)}</div></section>
  <section class="section"><h2>Test Execution Progress</h2><div class="bar"><span style="width:${summary.total ? summary.passed/summary.total*100 : 0}%;background:#209b62"></span><span style="width:${summary.total ? summary.failed/summary.total*100 : 0}%;background:#c92e35"></span><span style="width:${summary.total ? summary.blocked/summary.total*100 : 0}%;background:#e5a51c"></span><span style="flex:1;background:#8491a1"></span></div><p>Passed ${summary.passed} · Failed ${summary.failed} · Blocked ${summary.blocked} · Other ${summary.total-summary.passed-summary.failed-summary.blocked}</p></section>
  <section class="section"><h2>Open Defects</h2><div class="grid">${metric("Total Defects",summary.defects)}${metric("Critical Open",summary.criticalDefects)}${metric("High Open",summary.highDefects)}</div><table><thead><tr><th>ID</th><th>Defect</th><th>Severity</th><th>Status</th></tr></thead><tbody>${defects || "<tr><td colspan=4>No defect records supplied.</td></tr>"}</tbody></table></section>
  <section class="section"><h2>Audit Findings</h2><table><thead><tr><th>ID</th><th>Finding</th><th>Severity</th><th>Status</th><th>Recommendation</th></tr></thead><tbody>${findings || "<tr><td colspan=5>No audit findings supplied.</td></tr>"}</tbody></table></section>
  <section class="section"><h2>Release Decision</h2><div class="decision">${summary.recommendation}</div><p class="muted">Rule-based advisory only. Final release approval remains with the authorized owner.</p></section>
  <section class="section"><h2>Testing Insights & Data Quality</h2><ul>${(input.notes ?? []).map((n) => `<li>${escapeHtml(n)}</li>`).join("")}<li>Unclassified tests: ${summary.unknown}</li><li>Unaccounted test records: ${summary.unaccountedTests}</li><li>Skipped tests are excluded from the pass-rate denominator.</li></ul></section>
  <section class="section"><h2>Test Details</h2><table><thead><tr><th>Test</th><th>Module / Suite</th><th>Status</th><th>Duration</th><th>Error / Details</th></tr></thead><tbody>${rows || "<tr><td colspan=5>No test records supplied.</td></tr>"}</tbody></table></section>
  ${evidence ? `<section class="section"><h2>Execution Evidence</h2>${evidence}</section>` : ""}
  <div class="footer">${escapeHtml(brand.confidentialityLabel ?? "Internal Use")} · ${escapeHtml(brand.productName ?? "Universal Quality Reporting Utility")}</div></main></body></html>`;
}

function xmlEscape(value: unknown): string {
  return escapeHtml(value).replace(/&#39;/g, "&apos;");
}

async function writePdf(html: string, destination: string, input: QualityReportInput, summary: ReportOutput["summary"], options: ReportOptions): Promise<void> {
  const PDFDocument = require("pdfkit");
  const doc = new PDFDocument({ size: "A4", margin: 42, bufferPages: true, info: { Title: "Test Execution & Quality Report", Author: options.branding?.companyName ?? "Quality Engineering" } });
  const stream = (await import("node:fs")).createWriteStream(destination);
  doc.pipe(stream);
  const navy = options.branding?.primaryColor ?? "#183153";
  doc.rect(0, 0, 595, 92).fill(navy);
  doc.fillColor("#ffffff").fontSize(19).text("TEST EXECUTION & QUALITY REPORT", 42, 30, { width: 510 });
  doc.fontSize(10).text(`${options.branding?.companyName ?? "Quality Engineering"} | ${input.projectName ?? "Project not specified"}`, 42, 60);
  doc.fillColor("#243247").fontSize(10);
  doc.moveDown(4);
  doc.text(`Application: ${input.application ?? "Not specified"}    Environment: ${input.environment ?? "Not specified"}`);
  doc.text(`Execution: ${input.executionName ?? "Execution report"}    Generated: ${new Date(input.generatedAt ?? Date.now()).toLocaleString()}`);
  doc.moveDown();
  const section = (title: string) => { doc.moveDown(0.7); doc.fillColor(navy).fontSize(14).text(title); doc.moveTo(42, doc.y + 3).lineTo(553, doc.y + 3).stroke(options.branding?.accentColor ?? "#2878b5"); doc.moveDown(0.5); doc.fillColor("#243247").fontSize(9); };
  section("Test Summary");
  const metrics = [["Total", summary.total], ["Passed", summary.passed], ["Failed", summary.failed], ["Blocked", summary.blocked], ["Skipped", summary.skipped], ["Timed Out", summary.timedOut], ["Pass Rate", summary.passRate === null ? "N/A" : `${summary.passRate}%`]];
  let x = 42, y = doc.y;
  for (const [label, value] of metrics) {
    doc.roundedRect(x, y, 95, 43, 4).stroke("#cbd5e1");
    doc.fillColor("#64748b").fontSize(8).text(String(label), x + 7, y + 7, { width: 82 });
    doc.fillColor(navy).fontSize(16).text(String(value), x + 7, y + 21, { width: 82 });
    x += 101;
    if (x > 450) { x = 42; y += 50; }
  }
  doc.y = y + 54;
  section("Execution Progress");
  const total = Math.max(summary.total, 1), barY = doc.y;
  const segments = [[summary.passed, "#209b62"], [summary.failed, "#c92e35"], [summary.blocked, "#e5a51c"], [summary.total-summary.passed-summary.failed-summary.blocked, "#8491a1"]];
  let bx = 42;
  for (const [count, color] of segments) {
    const width = 510 * Number(count) / total;
    if (width > 0) doc.rect(bx, barY, width, 13).fill(String(color));
    bx += width;
  }
  doc.y = barY + 23;
  doc.text(`Passed ${summary.passed} | Failed ${summary.failed} | Blocked ${summary.blocked} | Other ${summary.total-summary.passed-summary.failed-summary.blocked}`);
  section("Defect Summary");
  doc.text(`Total defects: ${summary.defects} | Critical open: ${summary.criticalDefects} | High open: ${summary.highDefects}`);
  for (const defect of input.defects ?? []) doc.text(`${defect.id ?? "-"} | ${defect.title} | ${defect.severity ?? "Unspecified"} | ${defect.status ?? "Unspecified"}`, { width: 510 });
  section("Audit Findings");
  for (const finding of input.findings ?? []) doc.text(`${finding.id ?? "-"} | ${finding.title} | ${finding.severity ?? "Unspecified"} | ${finding.status ?? "Unspecified"}${finding.recommendation ? ` | ${finding.recommendation}` : ""}`, { width: 510 });
  section("Release Decision");
  doc.fillColor(summary.recommendation === "GO" ? "#16834a" : "#bd2929").fontSize(20).text(summary.recommendation);
  doc.fillColor("#64748b").fontSize(8).text("Advisory only. Final release approval remains with the authorized owner.");
  section("Test Details");
  for (const test of input.tests ?? []) {
    const text = `${test.status.toUpperCase()} | ${test.title} | ${test.module ?? test.suite ?? ""} | ${Math.round(test.durationMs ?? 0)} ms`;
    doc.fillColor("#243247").fontSize(8).text(text, { width: 510 });
    if (test.error) doc.fillColor("#9b2424").text(`  ${test.error}`, { width: 500 });
    doc.moveDown(0.2);
    if (doc.y > 735) doc.addPage();
  }
  if (options.includeEvidence !== false) {
    const evidence = [...(input.evidence ?? []), ...(input.tests ?? []).flatMap((test) => test.attachments ?? [])];
    for (const file of evidence) {
      if (!/\.(png|jpe?g)$/i.test(file)) continue;
      try {
        await fs.access(file);
        if (doc.y > 620) doc.addPage();
        section("Execution Evidence");
        doc.fontSize(8).text(path.basename(file));
        doc.image(file, { fit: [490, 300], align: "center" });
      } catch { doc.fontSize(8).fillColor("#9b2424").text(`Evidence unavailable: ${file}`); }
    }
  }
  const range = doc.bufferedPageRange();
  for (let i = range.start; i < range.start + range.count; i++) {
    doc.switchToPage(i);
    doc.fontSize(8).fillColor("#718096").text(`${options.branding?.confidentialityLabel ?? "Internal Use"} | Page ${i + 1} of ${range.count}`, 42, 805, { width: 510, align: "center" });
  }
  doc.end();
  await new Promise<void>((resolve, reject) => {
    stream.on("finish", resolve);
    stream.on("error", reject);
  });
}

async function writeExcel(input: QualityReportInput, summary: ReportOutput["summary"], destination: string): Promise<void> {
  const ExcelJS = require("exceljs");
  const workbook = new ExcelJS.Workbook();
  workbook.creator = "Universal Quality Reporting Utility";
  const dashboard = workbook.addWorksheet("Dashboard");
  dashboard.addRows([
    ["TEST EXECUTION & QUALITY REPORT"],
    ["Project", input.projectName ?? "Not specified"],
    ["Application", input.application ?? "Not specified"],
    ["Environment", input.environment ?? "Not specified"],
    ["Generated", new Date(input.generatedAt ?? Date.now()).toISOString()],
    [],
    ["Metric", "Value"],
    ...Object.entries(summary).map(([key, value]) => [key, value ?? "N/A"]),
    ["Release Recommendation", summary.recommendation]
  ]);
  dashboard.getRow(1).font = { bold: true, size: 16, color: { argb: "FFFFFFFF" } };
  dashboard.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF183153" } };
  dashboard.columns = [{ width: 30 }, { width: 32 }];
  const tests = workbook.addWorksheet("Test Results");
  tests.addRow(["ID", "Title", "Module", "Suite", "Status", "Duration (ms)", "File", "Line", "Error"]);
  for (const t of input.tests ?? []) tests.addRow([t.id, t.title, t.module, t.suite, t.status, t.durationMs, t.file, t.line, t.error]);
  const defects = workbook.addWorksheet("Defects");
  defects.addRow(["ID", "Title", "Severity", "Priority", "Status", "Module", "Owner", "Description"]);
  for (const d of input.defects ?? []) defects.addRow([d.id, d.title, d.severity, d.priority, d.status, d.module, d.owner, d.description]);
  const audit = workbook.addWorksheet("Audit Findings");
  audit.addRow(["ID", "Title", "Severity", "Status", "Recommendation"]);
  for (const f of input.findings ?? []) audit.addRow([f.id, f.title, f.severity, f.status, f.recommendation]);
  for (const sheet of workbook.worksheets) {
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF183153" } };
    sheet.columns.forEach((column: any) => { column.width = Math.min(Math.max(column.width ?? 14, 14), 48); });
  }
  await workbook.xlsx.writeFile(destination);
}

export async function generateReports(inputValue: QualityReportInput | any, options: ReportOptions = {}): Promise<ReportOutput> {
  const input = normalizeObject(inputValue);
  const summary = summarize(input);
  const outputDirectory = path.resolve(options.outputDirectory ?? "./reports");
  await fs.mkdir(outputDirectory, { recursive: true });
  const baseName = safeName(options.fileName ?? `${input.projectName ?? "quality"}-${new Date().toISOString().replace(/[:.]/g, "-")}`);
  const formats = options.formats ?? ["pdf", "html", "excel", "json"];
  const files: ReportOutput["files"] = {};
  const reportData = { ...input, generatedAt: input.generatedAt ?? new Date().toISOString(), summary };
  if (formats.includes("json")) {
    files.json = path.join(outputDirectory, `${baseName}.json`);
    await fs.writeFile(files.json, JSON.stringify(reportData, null, 2), "utf8");
  }
  if (formats.includes("html")) {
    files.html = path.join(outputDirectory, `${baseName}.html`);
    await fs.writeFile(files.html, buildHtml(input, summary, options), "utf8");
  }
  if (formats.includes("pdf")) {
    files.pdf = path.join(outputDirectory, `${baseName}.pdf`);
    await writePdf("", files.pdf, input, summary, options);
  }
  if (formats.includes("excel")) {
    files.excel = path.join(outputDirectory, `${baseName}.xlsx`);
    await writeExcel(input, summary, files.excel);
  }
  return { files, summary };
}

export async function createQualityReportFromFile(filePath: string, options: ReportOptions = {}): Promise<ReportOutput> {
  const input = await loadReportInput(filePath);
  input.sourceFiles = [...(input.sourceFiles ?? []), path.resolve(filePath)];
  return generateReports(input, options);
}

export class UniversalPlaywrightReporter {
  private tests: TestResult[] = [];
  private projectName = "Playwright";
  private startedAt?: Date;
  constructor(private options: ReportOptions & { projectName?: string; application?: string; environment?: string } = {}) {}
  onBegin(config: any): void {
    this.startedAt = new Date();
    this.projectName = this.options.projectName ?? config.projects?.[0]?.name ?? "Playwright";
  }
  onTestEnd(test: any, result: any): void {
    const status = normalizeStatus(result.status);
    this.tests.push({
      title: test.titlePath?.().filter(Boolean).join(" › ") ?? test.title ?? "Untitled test",
      suite: test.parent?.title,
      module: test.location?.file ? path.basename(test.location.file) : undefined,
      status,
      durationMs: result.duration,
      error: result.error?.message ?? result.errors?.map((e: any) => e.message).filter(Boolean).join("\n"),
      file: test.location?.file,
      line: test.location?.line,
      retry: result.retry,
      attachments: (result.attachments ?? []).map((a: any) => a.path).filter(Boolean)
    });
  }
  async onEnd(): Promise<void> {
    await generateReports({
      projectName: this.projectName,
      application: this.options.application,
      environment: this.options.environment,
      executionName: "Playwright execution",
      generatedAt: new Date(),
      tests: this.tests
    }, this.options);
  }
}

export const createPlaywrightReporter = (options: ConstructorParameters<typeof UniversalPlaywrightReporter>[0] = {}) =>
  new UniversalPlaywrightReporter(options);

export default {
  loadReportInput,
  generateReports,
  createQualityReportFromFile,
  createPlaywrightReporter,
  UniversalPlaywrightReporter
};
