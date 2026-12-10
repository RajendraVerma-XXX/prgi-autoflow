const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');

class PrgiDashboardReporter {
  constructor(options = {}) {
    this.options = options;
    this.outputDirectory = path.resolve(options.outputDirectory || 'artifacts/prgi-dashboard');
    this.historyDirectory = path.resolve(options.historyDirectory || path.join(this.outputDirectory, 'history'));
    this.projectName = options.projectName || 'PRGI Automation';
    this.application = options.application || 'RNI Portal';
    this.environment = options.environment || process.env.TEST_ENV || 'UAT';
    this.build = options.build || process.env.BUILD_NUMBER || process.env.BUILD_ID || 'Local Execution';
    this.applicationVersion = options.applicationVersion || process.env.APP_VERSION || 'Not supplied';
    this.browserName = options.browserName || 'Playwright configured browser';
    this.runId = `${new Date().toISOString().replace(/[:.]/g, '-')}-${process.pid}`;
    this.tests = [];
    this.testRecords = new Map();
    this.activeTests = new Map();
    this.startedAt = new Date();
    this.totalDiscovered = 0;
    this.projectNames = [];
  }

  onBegin(config, suite) {
    this.startedAt = new Date();
    this.config = config;
    this.totalDiscovered = suite.allTests().length;
    this.projectNames = [...new Set(suite.allTests().map(test => {
      const project = typeof test.parent.project === 'function' ? test.parent.project() : undefined;
      return project && project.name ? project.name : 'Default';
    }))].sort();
  }

  onTestBegin(test, result) {
    this.activeTests.set(test.id, {
      startedAt: new Date(),
      retry: result.retry || 0
    });
  }

  onTestEnd(test, result) {
    const project = typeof test.parent.project === 'function' ? test.parent.project() : undefined;
    const outcome = typeof test.outcome === 'function' ? test.outcome() : result.status;
    let status = result.status;
    if (status === 'passed' && outcome === 'flaky') status = 'flaky';
    if (status === 'timedOut') status = 'timedOut';

    const errors = result.errors || [];
    const error = errors.map(item => item.message || '').filter(Boolean).join('\n');
    const stack = errors.map(item => item.stack || '').filter(Boolean).join('\n');
    const attachments = (result.attachments || []).map(item => ({
      name: item.name || 'Attachment',
      contentType: item.contentType || '',
      path: item.path || null,
      bodyBytes: item.body ? item.body.length : null
    }));

    const attempt = {
      retry: result.retry || 0,
      status,
      rawStatus: result.status,
      durationMs: result.duration || 0,
      error,
      stack,
      attachments,
      startedAt: this.activeTests.get(test.id)?.startedAt?.toISOString() || null,
      endedAt: new Date().toISOString()
    };
    const existing = this.testRecords.get(test.id);
    const record = {
      id: test.id,
      title: test.title,
      titlePath: test.titlePath(),
      suite: test.parent.titlePath().filter(Boolean).join(' / '),
      project: project && project.name ? project.name : 'Default',
      status,
      rawStatus: result.status,
      expectedStatus: test.expectedStatus,
      durationMs: (existing?.durationMs || 0) + (result.duration || 0),
      retry: result.retry || 0,
      location: test.location,
      error,
      stack,
      attachments: [...(existing?.attachments || []), ...attachments],
      tags: typeof test.tags === 'function' ? test.tags() : [],
      annotations: test.annotations || [],
      startedAt: existing?.startedAt || attempt.startedAt,
      endedAt: attempt.endedAt,
      attempts: [...(existing?.attempts || []), attempt],
      steps: this.flattenSteps(result.steps || [])
    };
    this.testRecords.set(test.id, record);
    this.activeTests.delete(test.id);
  }

  flattenSteps(steps, parent = '') {
    const flattened = [];
    for (const step of steps || []) {
      const title = parent ? `${parent} / ${step.title}` : step.title;
      flattened.push({
        title,
        category: step.category || '',
        durationMs: step.duration || 0,
        error: step.error?.message || '',
        location: step.location || null
      });
      flattened.push(...this.flattenSteps(step.steps || [], title));
    }
    return flattened;
  }

  classifyFailure(test) {
    const value = `${test.error}\n${test.stack}\n${test.title}`.toLowerCase();
    const rules = [
      ['Authentication / Authorization', /unauthorized|forbidden|login|sign.?in|authentication|session expired|invalid credential/],
      ['Network / Connectivity', /econnreset|econnrefused|enotfound|socket|network|net::|dns|connection timed out|request failed/],
      ['HTTP / API', /http.?4\d\d|http.?5\d\d|status code|response status|api request|bad gateway|service unavailable/],
      ['Timeout / Synchronization', /timeout|timed out|waiting for|exceeded.*ms|strict mode violation/],
      ['Element / Locator', /locator|selector|element.*not found|no element|not visible|not attached|intercept.*pointer/],
      ['Assertion / Functional', /expect\(|assertion|toequal|tobe|t contain|expected.*received/],
      ['File / Upload', /upload|file chooser|file input|attachment|enoent|no such file/],
      ['eSign / OTP', /otp|cdac|esign|e-sign|aadhaar|certificate|callback/],
      ['Browser / Infrastructure', /browser has been closed|target page.*closed|browser.*crash|out of memory|launch.*failed/]
    ];
    for (const [label, pattern] of rules) if (pattern.test(value)) return label;
    return 'Unclassified — review required';
  }

  async readHistory() {
    await fs.promises.mkdir(this.historyDirectory, { recursive: true });
    const files = (await fs.promises.readdir(this.historyDirectory))
      .filter(file => /^run-.*\.json$/.test(file))
      .sort()
      .slice(-Math.max(1, Number(this.options.historyLimit || 30)));
    const history = [];
    for (const file of files) {
      try {
        history.push(JSON.parse(await fs.promises.readFile(path.join(this.historyDirectory, file), 'utf8')));
      } catch {}
    }
    return history;
  }

  summarize(tests) {
    const counts = tests.reduce((acc, test) => {
      acc[test.status] = (acc[test.status] || 0) + 1;
      return acc;
    }, {});
    const total = tests.length;
    const passed = counts.passed || 0;
    const failed = counts.failed || 0;
    const skipped = counts.skipped || 0;
    const flaky = counts.flaky || 0;
    const timedOut = counts.timedOut || 0;
    const durations = tests.map(test => test.durationMs || 0).sort((a, b) => a - b);
    const sum = durations.reduce((a, b) => a + b, 0);
    const average = total ? sum / total : 0;
    const median = total ? durations[Math.floor((total - 1) / 2)] : 0;
    const passRate = total ? Number((passed / total * 100).toFixed(1)) : 0;
    const failureRate = total ? Number(((failed + timedOut) / total * 100).toFixed(1)) : 0;
    return {
      total, passed, failed, skipped, flaky, timedOut,
      passRate, failureRate, durationMs: sum,
      averageDurationMs: average, medianDurationMs: median,
      slowestDurationMs: durations[durations.length - 1] || 0
    };
  }

  async onEnd(result) {
    this.tests = [...this.testRecords.values()];
    await fs.promises.mkdir(this.outputDirectory, { recursive: true });
    await fs.promises.mkdir(this.historyDirectory, { recursive: true });

    const endedAt = new Date();
    const summary = this.summarize(this.tests);
    const previousHistory = await this.readHistory();
    const previousRun = previousHistory.length ? previousHistory[previousHistory.length - 1] : null;
    const projectSummary = [...new Set(this.tests.map(test => test.project))].sort().map(project => ({
      name: project,
      ...this.summarize(this.tests.filter(test => test.project === project))
    }));
    const failures = this.tests.filter(test => ['failed', 'timedOut'].includes(test.status)).map(test => ({
      ...test,
      category: this.classifyFailure(test)
    }));
    const categories = failures.reduce((acc, test) => {
      acc[test.category] = (acc[test.category] || 0) + 1;
      return acc;
    }, {});
    const flakyTests = this.tests.filter(test => test.status === 'flaky');
    const slowestTests = [...this.tests].sort((a, b) => b.durationMs - a.durationMs).slice(0, 10);
    const retryCount = this.tests.reduce((sum, test) => sum + (test.retry || 0), 0);
    const failedLike = summary.failed + summary.timedOut;
    const qualityGate = failedLike > 0 ? 'REVIEW REQUIRED' : (summary.total ? 'PASS' : 'NO DATA');
    const report = {
      metadata: {
        runId: this.runId,
        projectName: this.projectName,
        application: this.application,
        applicationVersion: this.applicationVersion,
        environment: this.environment,
        branch: process.env.BUILD_SOURCEBRANCHNAME || process.env.GIT_BRANCH || process.env.BRANCH_NAME || 'Not supplied',
        commit: process.env.BUILD_SOURCEVERSION || process.env.GIT_COMMIT || process.env.COMMIT_SHA || 'Not supplied',
        pipeline: process.env.BUILD_DEFINITIONNAME || process.env.PIPELINE_NAME || 'Local / unspecified',
        runUrl: process.env.BUILD_BUILDURI || process.env.CI_JOB_URL || 'Not supplied',
        build: this.build,
        host: os.hostname(),
        platform: `${os.platform()} ${os.release()}`,
        nodeVersion: process.version,
        playwrightVersion: this.getPlaywrightVersion(),
        workers: this.config ? this.config.workers : null,
        retriesConfigured: this.config ? this.config.retries : null,
        startedAt: this.startedAt.toISOString(),
        endedAt: endedAt.toISOString(),
        runnerStatus: result.status,
        discoveredTests: this.totalDiscovered,
        projects: this.projectNames
      },
      summary: { ...summary, discovered: this.totalDiscovered, notRun: Math.max(0, this.totalDiscovered - this.tests.length) },
      qualityGate: {
        status: qualityGate,
        failedOrTimedOut: failedLike,
        rule: this.options.qualityGateRule || 'Review required when failed or timed-out tests exist'
      },
      projectSummary,
      moduleSummary: this.buildModuleSummary(projectSummary),
      achievements: {
        uniqueAutomatedTestsInThisRun: new Set(this.tests.map(test => test.id)).size,
        workflowsRepresentedInThisRun: new Set(this.tests.map(test => test.suite).filter(Boolean)).size,
        projectsExecutedInThisRun: projectSummary.length,
        testsWithStepData: this.tests.filter(test => test.steps && test.steps.length).length,
        note: 'Execution-derived indicators only. Total application coverage and reusable-component counts require an independently maintained inventory.'
      },
      failureCategories: categories,
      failures,
      flakyTests,
      slowestTests,
      retryCount,
      previousRun: previousRun ? {
        runId: previousRun.metadata.runId,
        endedAt: previousRun.metadata.endedAt,
        summary: previousRun.summary
      } : null,
      tests: this.tests
    };

    const historyPath = path.join(this.historyDirectory, `run-${this.runId}.json`);
    const jsonPath = path.join(this.outputDirectory, `prgi-dashboard-${this.runId}.json`);
    const htmlPath = path.join(this.outputDirectory, `prgi-dashboard-${this.runId}.html`);
    const latestHtmlPath = path.join(this.outputDirectory, 'index.html');
    const csvPath = path.join(this.outputDirectory, `test-results-${this.runId}.csv`);
    const latestCsvPath = path.join(this.outputDirectory, 'test-results-latest.csv');
    const excelPath = path.join(this.outputDirectory, `prgi-dashboard-${this.runId}.xlsx`);
    const latestExcelPath = path.join(this.outputDirectory, 'prgi-dashboard-latest.xlsx');
    const pdfPath = path.join(this.outputDirectory, `prgi-dashboard-${this.runId}.pdf`);
    const latestPdfPath = path.join(this.outputDirectory, 'prgi-dashboard-latest.pdf');

    await fs.promises.writeFile(historyPath, JSON.stringify(report, null, 2), 'utf8');
    await fs.promises.writeFile(jsonPath, JSON.stringify(report, null, 2), 'utf8');
    const html = this.renderHtml(report, previousHistory);
    await fs.promises.writeFile(htmlPath, html, 'utf8');
    await fs.promises.writeFile(latestHtmlPath, html, 'utf8');
    const csv = this.renderCsv(this.tests);
    await fs.promises.writeFile(csvPath, csv, 'utf8');
    await fs.promises.writeFile(latestCsvPath, csv, 'utf8');
    await this.writeExcel(report, excelPath);
    await fs.promises.copyFile(excelPath, latestExcelPath);
    const pdfCreated = await this.writePdf(latestHtmlPath, pdfPath);
    if (pdfCreated) await fs.promises.copyFile(pdfPath, latestPdfPath);

    console.log(`\n[PRGI DASHBOARD] HTML: ${latestHtmlPath}`);
    console.log(`[PRGI DASHBOARD] JSON: ${jsonPath}`);
    console.log(`[PRGI DASHBOARD] History: ${historyPath}`);
    console.log(`[PRGI DASHBOARD] CSV: ${latestCsvPath}\n`);
  }


  buildModuleSummary(projectSummary) {
    const groups = {
      "Signup & Authentication": /signup/,
      "Publisher Profile": /publisher-profile/,
      "Registration Part A": /registration-part-a|application-title-registration|title-verification/,
      "Registration Part B": /registration-part-b|revise-registration|pr-verification/,
      "Printer Keeper & Submission": /printer-keeper|submit-sa|printer-publisher/,
      "New Edition": /new-edition/,
      "Ownership Transfer": /owner-transfer/,
      "Periodical Ceasing": /ceasing/,
      "Help Desk & Grievance": /help-desk/,
      "Regularity": /regularity/,
      "Application Scanner": /scanner/
    };
    return Object.entries(groups).map(([module, pattern]) => {
      const matching = projectSummary.filter(item => pattern.test(item.name));
      if (!matching.length) return null;
      const totals = matching.reduce((sum, item) => {
        for (const key of ["total", "passed", "failed", "skipped", "flaky", "timedOut", "durationMs"]) {
          sum[key] += item[key] || 0;
        }
        return sum;
      }, { total: 0, passed: 0, failed: 0, skipped: 0, flaky: 0, timedOut: 0, durationMs: 0 });
      totals.passRate = totals.total ? Number((totals.passed / totals.total * 100).toFixed(1)) : 0;
      totals.failureRate = totals.total ? Number(((totals.failed + totals.timedOut) / totals.total * 100).toFixed(1)) : 0;
      return { module, projects: matching.map(item => item.name), ...totals };
    }).filter(Boolean);
  }

  async writeExcel(report, filePath) {
    const XLSX = require("xlsx");
    const workbook = XLSX.utils.book_new();
    const summaryRows = [
      ["PRGI Automation Execution Summary", ""],
      ["Project", report.metadata.projectName],
      ["Application", report.metadata.application],
      ["Environment", report.metadata.environment],
      ["Build", report.metadata.build],
      ["Run ID", report.metadata.runId],
      ["Started", report.metadata.startedAt],
      ["Ended", report.metadata.endedAt],
      ["Runner status", report.metadata.runnerStatus],
      ["Quality gate", report.qualityGate.status],
      [],
      ["Metric", "Value"],
      ...Object.entries(report.summary).map(([key, value]) => [key, value])
    ];
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.aoa_to_sheet(summaryRows), "Summary");
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(report.moduleSummary), "Modules");
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(report.projectSummary), "Projects");
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(report.tests.map(test => ({
      id: test.id, title: test.title, suite: test.suite, project: test.project,
      status: test.status, durationMs: test.durationMs, retry: test.retry,
      file: test.location?.file || "", line: test.location?.line || "",
      error: test.error, failureCategory: ["failed", "timedOut"].includes(test.status) ? this.classifyFailure(test) : ""
    }))), "Test Results");
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(report.failures.map(test => ({
      title: test.title, project: test.project, status: test.status,
      category: test.category, file: test.location?.file || "", error: test.error, stack: test.stack
    }))), "Failures");
    XLSX.utils.book_append_sheet(workbook, XLSX.utils.json_to_sheet(report.tests.flatMap(test =>
      (test.attachments || []).map(item => ({
        test: test.title, project: test.project, attachment: item.name,
        contentType: item.contentType, path: item.path || ""
      }))
    )), "Evidence");
    XLSX.writeFile(workbook, filePath);
  }

  async writePdf(htmlPath, pdfPath) {
    let browser;
    try {
      const { chromium } = require("@playwright/test");
      browser = await chromium.launch({ headless: true });
      const page = await browser.newPage();
      await page.goto(require("node:url").pathToFileURL(htmlPath).href, { waitUntil: "load", timeout: 30000 });
      await page.pdf({ path: pdfPath, format: "A4", landscape: true, printBackground: true, preferCSSPageSize: true });
      return true;
    } catch (error) {
      console.warn(`[PRGI DASHBOARD] PDF export skipped: ${error.message}`);
      return false;
    } finally {
      if (browser) await browser.close().catch(() => {});
    }
  }

  getPlaywrightVersion() {
    try {
      return require('playwright/package.json').version;
    } catch {
      try { return require('@playwright/test/package.json').version; } catch { return 'Unavailable'; }
    }
  }

  renderCsv(tests) {
    const quote = value => `"${String(value == null ? '' : value).replace(/"/g, '""').replace(/\r?\n/g, ' ')}"`;
    const header = ['Project', 'Suite', 'Test', 'Status', 'DurationMs', 'Attempts', 'Retry', 'File', 'Line', 'FailureCategory', 'Error'];
    const rows = tests.map(test => [
      test.project, test.suite, test.title, test.status, test.durationMs, test.attempts?.length || 1, test.retry,
      test.location?.file, test.location?.line,
      ['failed', 'timedOut'].includes(test.status) ? this.classifyFailure(test) : '',
      test.error
    ]);
    return [header, ...rows].map(row => row.map(quote).join(',')).join('\r\n');
  }

  renderHtml(report, history) {
    const esc = value => String(value == null ? '' : value).replace(/[&<>"']/g, c => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
    const s = report.summary;
    const pct = n => s.total ? n / s.total * 100 : 0;
    const failedLike = s.failed + s.timedOut;
    const fmt = ms => ms >= 3600000 ? `${(ms / 3600000).toFixed(1)}h` : ms >= 60000 ? `${(ms / 60000).toFixed(1)}m` : `${(ms / 1000).toFixed(1)}s`;
    const statusClass = status => status === 'passed' ? 'passed' : ['failed', 'timedOut'].includes(status) ? 'failed' : status === 'flaky' ? 'flaky' : status === 'skipped' ? 'skipped' : 'other';
    const moduleCards = (report.moduleSummary || []).map(p => `
      <article class="project-card">
        <div class="project-top"><span class="project-icon">PR</span><span class="muted">${p.total} tests</span></div>
        <h3>${esc(p.module)}</h3><div class="project-rate">${p.passRate}% <small>pass rate</small></div>
        <div class="bar"><i style="width:${p.passRate}%"></i></div>
        <div class="mini-stats"><span class="green">${p.passed} passed</span><span class="red">${p.failed + p.timedOut} failed</span><span>${p.skipped} skipped</span><span>${p.flaky} flaky</span></div>
      </article>`).join('');
    const projectCards = report.projectSummary.map(p => `
      <article class="project-card">
        <div class="project-top"><span class="project-icon">${esc(p.name.slice(0, 2).toUpperCase())}</span><span class="muted">${p.total} tests</span></div>
        <h3>${esc(p.name)}</h3><div class="project-rate">${p.passRate}% <small>pass rate</small></div>
        <div class="bar"><i style="width:${p.passRate}%"></i></div>
        <div class="mini-stats"><span class="green">${p.passed} passed</span><span class="red">${p.failed + p.timedOut} failed</span><span>${p.skipped} skipped</span><span>${p.flaky} flaky</span></div>
      </article>`).join('');
    const failureRows = report.failures.slice(0, 8).map(t => `
      <div class="failure-row"><span class="severity-dot"></span><div class="failure-main"><b>${esc(t.title)}</b><small>${esc(t.project)} · ${esc(path.basename(t.location?.file || 'unknown'))} · ${esc(t.category)}</small></div><span class="pill failed">${esc(t.status)}</span></div>`).join('');
    const categoryRows = Object.entries(report.failureCategories).map(([name, count]) => `<div class="category-row"><span>${esc(name)}</span><b>${count}</b></div>`).join('');
    const slowRows = report.slowestTests.map(t => `<tr><td>${esc(t.title)}</td><td>${esc(t.project)}</td><td>${fmt(t.durationMs)}</td><td><span class="pill ${statusClass(t.status)}">${esc(t.status)}</span></td></tr>`).join('');
    const testRows = report.tests.map((t, i) => {
      const evidence = t.attachments.map(a => a.path
        ? `<a href="${esc(path.relative(this.outputDirectory, path.resolve(a.path)).split(path.sep).join('/'))}" target="_blank" rel="noreferrer">${esc(a.name)}</a>`
        : `<span class="muted">${esc(a.name)}${a.bodyBytes ? ` (${a.bodyBytes} bytes)` : ''}</span>`).join(' · ');
      const category = ['failed', 'timedOut'].includes(t.status) ? this.classifyFailure(t) : '';
      const error = `${t.error}\n${t.stack}`.trim();
      return `<tr data-status="${esc(t.status)}" data-project="${esc(t.project)}" data-search="${esc([t.title,t.suite,t.location.file,t.error,t.project,category].join(' ').toLowerCase())}">
        <td>${i + 1}</td><td><b>${esc(t.title)}</b><small>${esc(t.suite)}</small></td>
        <td>${esc(t.project)}</td><td><span class="pill ${statusClass(t.status)}">${esc(t.status)}</span></td>
        <td>${fmt(t.durationMs)}</td><td>${t.retry}</td><td>${esc(path.basename(t.location?.file || 'unknown'))}:${(t.location?.line || '-')}</td>
        <td>${evidence || '<span class="muted">No attachments</span>'}</td>
        <td>${error ? `<details><summary>View details</summary><div class="error-box"><b>Category:</b> ${esc(category || 'Not applicable')}<pre>${esc(error)}</pre>${t.steps?.length ? `<b>Captured steps:</b><ol>${t.steps.map(step => `<li>${esc(step.title)} · ${fmt(step.durationMs)} ${step.error ? `· ${esc(step.error)}` : ''}</li>`).join('')}</ol>` : ''}</div></details>` : '<span class="muted">—</span>'}</td>
      </tr>`;
    }).join('');
    const trend = history.slice(-12).concat([{ metadata: report.metadata, summary: report.summary }]);
    const trendLabels = trend.map(item => new Date(item.metadata.endedAt).toLocaleDateString());
    const trendValues = trend.map(item => item.summary.passRate);
    const historyRows = trend.map(item => `<tr><td>${esc(new Date(item.metadata.endedAt).toLocaleString())}</td><td>${esc(item.metadata.build)}</td><td>${item.summary.total}</td><td class="green">${item.summary.passed}</td><td class="red">${item.summary.failed + item.summary.timedOut}</td><td>${item.summary.passRate}%</td></tr>`).join('');
    const previous = report.previousRun;
    const delta = previous ? (s.passRate - previous.summary.passRate) : null;
    const deltaText = delta === null ? 'First recorded run' : `${delta > 0 ? '+' : ''}${delta.toFixed(1)} percentage points vs previous run`;
    const attachmentCount = report.tests.reduce((sum, t) => sum + t.attachments.length, 0);
    const evidenceCoverage = report.tests.length ? (report.tests.filter(t => t.attachments.length).length / report.tests.length * 100).toFixed(0) : 0;
    const metadata = report.metadata;

    return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${esc(metadata.projectName)} | QA Dashboard</title>
<style>
:root{font-family:Inter,"Segoe UI",Arial,sans-serif;color:#1d2d45;background:#f3f6fb;font-synthesis:none}*{box-sizing:border-box}body{margin:0;background:#f3f6fb}.shell{max-width:1680px;margin:auto;padding:25px 30px 40px}
.hero{background:linear-gradient(115deg,#102b52,#174e86 60%,#2879bd);color:#fff;border-radius:17px;padding:25px 28px;box-shadow:0 10px 28px #173c6818;position:relative;overflow:hidden}.hero:after{content:"";position:absolute;width:310px;height:310px;border:1px solid #ffffff20;border-radius:50%;right:8%;top:-205px;box-shadow:0 0 0 34px #ffffff09,0 0 0 70px #ffffff06}
.hero-main{display:flex;justify-content:space-between;align-items:center;gap:18px;flex-wrap:wrap;position:relative;z-index:1}.brand{display:flex;align-items:center;gap:13px}.logo{width:46px;height:46px;border-radius:12px;background:#ffffff1c;border:1px solid #ffffff40;display:grid;place-items:center;font-weight:850;font-size:17px}.hero h1{font-size:24px;letter-spacing:.3px;margin:0}.hero p{margin:5px 0 0;color:#d6e6f7;font-size:12px}.chips{display:flex;gap:8px;flex-wrap:wrap}.chip{border:1px solid #ffffff40;background:#ffffff12;border-radius:30px;padding:7px 11px;font-size:10px}.hero-meta{display:flex;gap:18px;flex-wrap:wrap;border-top:1px solid #ffffff25;margin-top:20px;padding-top:13px;color:#d6e6f7;font-size:11px;position:relative;z-index:1}
.section-head{display:flex;justify-content:space-between;align-items:center;gap:12px;margin:25px 0 12px}.section-head h2{font-size:15px;margin:0;color:#203752}.section-head span{font-size:10px;color:#8592a5}
.kpis{display:grid;grid-template-columns:repeat(6,minmax(120px,1fr));gap:12px}.kpi{background:#fff;border:1px solid #e4eaf2;border-radius:12px;padding:15px 16px;min-height:105px;position:relative;box-shadow:0 3px 12px #243d5b08}.kpi:before{content:"";position:absolute;left:0;top:14px;bottom:14px;width:3px;border-radius:0 4px 4px 0;background:#9aaac0}.kpi.pass:before{background:#1b9a68}.kpi.fail:before{background:#d94c53}.kpi.skip:before{background:#e5a42c}.kpi.flaky:before{background:#8a70c9}.kpi.rate:before{background:#3478c7}.k-label{font-size:10px;color:#7c899c;font-weight:700;text-transform:uppercase;letter-spacing:.5px}.k-value{font-size:27px;font-weight:800;margin-top:8px;letter-spacing:-.7px}.k-foot{font-size:10px;color:#9aa5b4;margin-top:3px}
.grid-3{display:grid;grid-template-columns:1fr 1.45fr .85fr;gap:13px}.panel{background:#fff;border:1px solid #e4eaf2;border-radius:13px;padding:18px;box-shadow:0 3px 12px #243d5b08;min-width:0}.panel-title{font-size:12px;font-weight:750;margin:0 0 15px;display:flex;justify-content:space-between;gap:8px}.panel-title small{font-size:10px;color:#98a3b2;font-weight:500}
.donut-area{display:flex;align-items:center;justify-content:center;gap:18px;min-height:160px;flex-wrap:wrap}.donut{width:142px;height:142px;border-radius:50%;background:conic-gradient(#1d9b68 0 ${pct(s.passed)}%,#d94c53 ${pct(s.passed)}% ${pct(s.passed+s.failed)}%,#e5a42c ${pct(s.passed+s.failed)}% ${pct(s.passed+s.failed+s.skipped)}%,#8a70c9 ${pct(s.passed+s.failed+s.skipped)}% ${pct(s.passed+s.failed+s.skipped+s.flaky)}%,#9aa6b6 ${pct(s.passed+s.failed+s.skipped+s.flaky)}% 100%);display:grid;place-items:center;position:relative}.donut:before{content:"";position:absolute;width:96px;height:96px;border-radius:50%;background:white}.donut-center{z-index:1;text-align:center}.donut-center b{display:block;font-size:25px}.donut-center small{font-size:9px;color:#8995a8;text-transform:uppercase}.legend{display:grid;gap:9px;min-width:105px}.legend-item{display:flex;align-items:center;gap:7px;font-size:10px;color:#68778e}.legend-item b{margin-left:auto;color:#273c58}.swatch{width:8px;height:8px;border-radius:3px}
.progress-list{display:grid;gap:15px}.progress-row{display:grid;grid-template-columns:68px 1fr 28px;align-items:center;gap:9px;font-size:10px;color:#6d7b90}.track,.bar{height:9px;background:#edf1f6;border-radius:10px;overflow:hidden}.track i,.bar i{display:block;height:100%;border-radius:10px}.gate-status{text-align:center;padding:14px 8px;border-radius:10px;font-weight:850;font-size:17px;margin:10px 0 12px;background:${failedLike ? '#fff3e8' : s.total ? '#eaf7f0' : '#f0f2f5'};color:${failedLike ? '#a85e16' : s.total ? '#16764d' : '#69778a'}}.gate p{font-size:10px;line-height:1.6;color:#77869a;margin:0}.gate-note{font-size:9px;color:#9aa4b4;margin-top:12px}
.project-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(205px,1fr));gap:11px}.project-card{background:#fff;border:1px solid #e4eaf2;border-radius:12px;padding:15px}.project-top{display:flex;justify-content:space-between;align-items:center}.project-icon{width:31px;height:31px;border-radius:9px;background:#eaf1fb;color:#2c65a2;display:grid;place-items:center;font-size:10px;font-weight:800}.muted{color:#a0aaba;font-size:10px}.project-card h3{font-size:12px;margin:11px 0 0;overflow-wrap:anywhere}.project-rate{font-size:22px;font-weight:800;color:#19885d;margin-top:7px}.project-rate small{font-size:10px;color:#8995a7;font-weight:500}.project-card .bar{margin-top:8px;height:7px}.project-card .bar i{background:linear-gradient(90deg,#18875b,#39b782)}.mini-stats{display:flex;gap:9px;flex-wrap:wrap;font-size:9px;color:#8995a7;margin-top:10px}.green{color:#168354}.red{color:#c9444b}
.grid-2{display:grid;grid-template-columns:1fr 1fr;gap:13px}.failure-row{display:flex;align-items:center;gap:9px;padding:10px 0;border-bottom:1px solid #edf0f5}.failure-row:last-child{border:0}.severity-dot{width:8px;height:8px;border-radius:50%;background:#d94c53;flex:none}.failure-main{min-width:0;flex:1}.failure-main b{font-size:10px;display:block;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}.failure-main small{font-size:9px;color:#96a0af;display:block;margin-top:4px}.category-row{display:flex;justify-content:space-between;padding:9px 0;border-bottom:1px solid #edf0f5;font-size:10px;color:#69788e}.category-row:last-child{border:0}.empty{font-size:11px;color:#8794a7;padding:12px 0}.insight-grid{display:grid;grid-template-columns:repeat(4,1fr);gap:10px}.insight-card{background:#f8fafd;border:1px solid #edf1f5;border-radius:10px;padding:13px}.insight-card b{font-size:19px;display:block}.insight-card span{font-size:9px;color:#8390a3}
.table-panel{padding:0;overflow:hidden}.toolbar{padding:13px;border-bottom:1px solid #e9edf3;display:flex;gap:8px;flex-wrap:wrap}.toolbar input,.toolbar select{border:1px solid #dce3ed;border-radius:8px;padding:9px 10px;font:inherit;font-size:10px;color:#30445f;background:white}.toolbar input{flex:1;min-width:200px}.table-wrap{overflow:auto}table{width:100%;min-width:1120px;border-collapse:collapse;font-size:10px}th{background:#f8fafd;color:#77859a;text-align:left;font-size:9px;text-transform:uppercase;letter-spacing:.4px;padding:11px;position:sticky;top:0}td{padding:11px;border-top:1px solid #edf1f5;vertical-align:top;color:#596b83}td b{color:#263c58}td small{display:block;color:#9aa5b4;margin-top:4px}.pill{display:inline-block;padding:4px 7px;border-radius:20px;font-size:9px;font-weight:800;text-transform:uppercase;background:#eef1f5;color:#64748b}.pill.passed{background:#e7f6ee;color:#16774e}.pill.failed{background:#fdeced;color:#b72f39}.pill.skipped{background:#fff5df;color:#9b6a16}.pill.flaky{background:#f1edfb;color:#7454a9}.pill.other{background:#edf1f6;color:#65758b}.evidence a{color:#2867a8;text-decoration:none}.evidence a:hover{text-decoration:underline}details summary{cursor:pointer;color:#316ca8;font-weight:650}.error-box{max-width:460px}.error-box pre{white-space:pre-wrap;max-height:220px;overflow:auto;background:#f7f9fc;border:1px solid #e8edf4;padding:9px;border-radius:7px;font-size:9px;color:#9c343c}.history-table{min-width:650px}.footer{padding:18px 2px;color:#a0aaba;font-size:9px;display:flex;justify-content:space-between;gap:10px;flex-wrap:wrap}
@media(max-width:1100px){.kpis{grid-template-columns:repeat(3,1fr)}.grid-3{grid-template-columns:1fr 1fr}.grid-3 .gate{grid-column:1/-1}.insight-grid{grid-template-columns:repeat(2,1fr)}}@media(max-width:700px){.shell{padding:13px}.hero{padding:20px}.kpis{grid-template-columns:repeat(2,1fr)}.grid-3,.grid-2{grid-template-columns:1fr}.grid-3 .gate{grid-column:auto}.insight-grid{grid-template-columns:repeat(2,1fr)}}@media print{body{background:white}.shell{max-width:none;padding:8px}.hero,.panel,.kpi,.project-card{box-shadow:none;break-inside:avoid}.toolbar{display:none}.table-wrap{overflow:visible}table{min-width:0;font-size:7px}th,td{padding:5px}}
</style></head>
<body><main class="shell">
<header class="hero"><div class="hero-main"><div class="brand"><div class="logo">QA</div><div><h1> PRGI QUALITY ASSURANCE & TEST EXECUTION </h1><p>${esc(metadata.application)} · ${esc(metadata.projectName)} · Quality Engineering</p></div></div><div class="chips"><span class="chip">${esc(metadata.environment)} ENVIRONMENT</span><span class="chip">${esc(metadata.build)}</span><span class="chip">${esc(report.qualityGate.status)}</span></div></div>
<div class="hero-meta"><span>Run ID: ${esc(metadata.runId)}</span><span>Started ${esc(new Date(metadata.startedAt).toLocaleString())}</span><span>Completed ${esc(new Date(metadata.endedAt).toLocaleString())}</span><span>Runner: ${esc(metadata.runnerStatus)}</span></div></header>

<div class="section-head"><h2>01 · Executive Quality Scorecard</h2><span>${metadata.discoveredTests} discovered · ${s.total} executed</span></div>
<section class="kpis">
<div class="kpi"><div class="k-label">Total executed</div><div class="k-value">${s.total}</div><div class="k-foot">Test cases in this run</div></div>
<div class="kpi pass"><div class="k-label">Passed</div><div class="k-value green">${s.passed}</div><div class="k-foot">${pct(s.passed).toFixed(1)}% of executed tests</div></div>
<div class="kpi fail"><div class="k-label">Failed</div><div class="k-value red">${s.failed}</div><div class="k-foot">Failed final outcomes</div></div>
<div class="kpi skip"><div class="k-label">Skipped</div><div class="k-value">${s.skipped}</div><div class="k-foot">Not executed by runner</div></div>
<div class="kpi flaky"><div class="k-label">Flaky / timed out</div><div class="k-value">${s.flaky + s.timedOut}</div><div class="k-foot">${s.flaky} flaky · ${s.timedOut} timed out</div></div>
<div class="kpi rate"><div class="k-label">Pass rate</div><div class="k-value">${s.passRate}%</div><div class="k-foot">${esc(deltaText)}</div></div>
</section>

<div class="section-head"><h2>02 · Execution Health & Release Readiness</h2><span>Outcome distribution and automated quality signal</span></div>
<section class="grid-3">
<article class="panel"><h3 class="panel-title">Execution distribution <small>Outcomes</small></h3><div class="donut-area"><div class="donut"><div class="donut-center"><b>${s.passRate}%</b><small>Passed</small></div></div><div class="legend">
<div class="legend-item"><i class="swatch" style="background:#1d9b68"></i>Passed <b>${s.passed}</b></div><div class="legend-item"><i class="swatch" style="background:#d94c53"></i>Failed <b>${s.failed}</b></div><div class="legend-item"><i class="swatch" style="background:#e5a42c"></i>Skipped <b>${s.skipped}</b></div><div class="legend-item"><i class="swatch" style="background:#8a70c9"></i>Flaky <b>${s.flaky}</b></div><div class="legend-item"><i class="swatch" style="background:#9aa6b6"></i>Timed out <b>${s.timedOut}</b></div></div></div></article>
<article class="panel"><h3 class="panel-title">Execution status <small>Count by outcome</small></h3><div class="progress-list">
${[['Passed',s.passed,'#1d9b68'],['Failed',s.failed,'#d94c53'],['Skipped',s.skipped,'#e5a42c'],['Flaky',s.flaky,'#8a70c9'],['Timed out',s.timedOut,'#9aa6b6']].map(([name,count,color])=>`<div class="progress-row"><span>${name}</span><div class="track"><i style="width:${pct(count)}%;background:${color}"></i></div><b>${count}</b></div>`).join('')}
</div></article>
<article class="panel gate"><h3 class="panel-title">Release readiness <small>Automated signal</small></h3><div class="gate-status">${esc(report.qualityGate.status)}</div><p>${failedLike ? `${failedLike} failed or timed-out tests were recorded. Review failure impact and outstanding defects before making a release decision.` : s.total ? 'No failed or timed-out tests were recorded. Complete required reviews before approving release.' : 'No test execution data is available.'}</p><div class="gate-note">${esc(report.qualityGate.rule)}. This is not a production release approval.</div></article>
</section>

<div class="section-head"><h2>03 · Module-wise Execution Analytics</h2><span>${(report.moduleSummary || []).length} PRGI module(s) represented in this run</span></div><section class="project-grid">${moduleCards || '<div class="empty">No module execution data.</div>'}</section>
    <div class="section-head"><h2>Project-wise Execution Analytics</h2><span>${report.projectSummary.length} Playwright project(s) reported</span></div><section class="project-grid">${projectCards || '<div class="empty">No project data.</div>'}</section>

<div class="section-head"><h2>04 · Automation Programme Achievements</h2><span>Measured from tests discovered and executed in this run; not total product coverage</span></div>
<section class="insight-grid">
<div class="insight-card"><b>${report.achievements.uniqueAutomatedTestsInThisRun}</b><span>Unique automated tests executed</span></div>
<div class="insight-card"><b>${report.achievements.workflowsRepresentedInThisRun}</b><span>Distinct suites / workflows represented</span></div>
<div class="insight-card"><b>${report.achievements.projectsExecutedInThisRun}</b><span>Projects represented</span></div>
<div class="insight-card"><b>${this.tests.filter(t => t.steps && t.steps.length).length}</b><span>Tests with captured step data</span></div>
</section>
<div class="section-head"><h2>05 · Defect & Failure Intelligence</h2><span>Classifications inferred from available error text; validate before defect registration</span></div><section class="grid-2">
<article class="panel"><h3 class="panel-title">Failure watchlist <small>${report.failures.length} failed / timed-out</small></h3>${failureRows || '<div class="empty">No failed or timed-out tests in this run.</div>'}</article>
<article class="panel"><h3 class="panel-title">Failure category distribution <small>Heuristic classification</small></h3>${categoryRows || '<div class="empty">No failure categories to display.</div>'}</article>
</section>

<div class="section-head"><h2>06 · Test Reliability & Performance</h2><span>Duration, retry and evidence indicators</span></div><section class="insight-grid">
<div class="insight-card"><b>${fmt(s.durationMs)}</b><span>Cumulative test duration</span></div>
<div class="insight-card"><b>${fmt(s.averageDurationMs)}</b><span>Average test duration</span></div>
<div class="insight-card"><b>${fmt(s.medianDurationMs)}</b><span>Median test duration</span></div>
<div class="insight-card"><b>${report.retryCount}</b><span>Retry attempts represented in final results</span></div>
<div class="insight-card"><b>${report.flakyTests.length}</b><span>Flaky final outcomes</span></div>
<div class="insight-card"><b>${attachmentCount}</b><span>Attachments recorded</span></div>
<div class="insight-card"><b>${evidenceCoverage}%</b><span>Tests with one or more attachments</span></div>
<div class="insight-card"><b>${fmt(s.slowestDurationMs)}</b><span>Slowest test duration</span></div>
</section>
<div class="section-head"><h2>Slowest Test Cases</h2><span>Top 10 by duration</span></div><section class="panel table-panel"><div class="table-wrap"><table><thead><tr><th>Test case</th><th>Project</th><th>Duration</th><th>Status</th></tr></thead><tbody>${slowRows || '<tr><td colspan="4">No test results.</td></tr>'}</tbody></table></div></section>

<div class="section-head"><h2>07 · Historical Execution & Regression Trends</h2><span>${history.length} previous run(s) available</span></div><section class="panel table-panel"><div class="table-wrap"><table class="history-table"><thead><tr><th>Execution date</th><th>Build</th><th>Total</th><th>Passed</th><th>Failed / timeout</th><th>Pass rate</th></tr></thead><tbody>${historyRows}</tbody></table></div></section>

<div class="section-head"><h2>08 · Detailed Test Results & Evidence</h2><span>Search, filter and inspect recorded attachments</span></div><section class="panel table-panel">
<div class="toolbar"><input id="search" type="search" placeholder="Search test, suite, file, project or failure..."><select id="status"><option value="">All statuses</option><option value="passed">Passed</option><option value="failed">Failed</option><option value="skipped">Skipped</option><option value="flaky">Flaky</option><option value="timedOut">Timed out</option></select><select id="project"><option value="">All projects</option>${report.projectSummary.map(p=>`<option value="${esc(p.name)}">${esc(p.name)}</option>`).join('')}</select></div>
<div class="table-wrap"><table><thead><tr><th>#</th><th>Test case / Suite</th><th>Project</th><th>Status</th><th>Duration</th><th>Retry</th><th>Source</th><th>Evidence</th><th>Failure analysis</th></tr></thead><tbody id="testRows">${testRows || '<tr><td colspan="9">No tests executed.</td></tr>'}</tbody></table></div></section>

<div class="section-head"><h2>09 · Execution Environment & Audit Metadata</h2><span>Run provenance</span></div><section class="panel"><div class="insight-grid">
<div class="insight-card"><b>${esc(metadata.environment)}</b><span>Environment</span></div><div class="insight-card"><b>${esc(metadata.applicationVersion)}</b><span>Application version</span></div><div class="insight-card"><b>${esc(metadata.nodeVersion)}</b><span>Node.js version</span></div><div class="insight-card"><b>${esc(metadata.playwrightVersion)}</b><span>Playwright version</span></div><div class="insight-card"><b>${esc(metadata.host)}</b><span>Execution host</span></div><div class="insight-card"><b>${esc(metadata.platform)}</b><span>Operating system</span></div><div class="insight-card"><b>${esc(metadata.workers ?? 'N/A')}</b><span>Configured workers</span></div><div class="insight-card"><b>${esc(metadata.retriesConfigured ?? 'N/A')}</b><span>Configured retries</span></div>
<div class="insight-card"><b>${esc(metadata.branch)}</b><span>Source branch</span></div>
<div class="insight-card"><b>${esc(metadata.commit)}</b><span>Commit / revision</span></div>
<div class="insight-card"><b>${esc(metadata.pipeline)}</b><span>Pipeline</span></div>
</div><p class="muted">Run ID: ${esc(metadata.runId)} · Build: ${esc(metadata.build)} · Projects: ${esc(metadata.projects.join(', '))}</p></section>
<footer class="footer"><span>PRGI Quality Engineering · Playwright Dashboard Reporter</span><span>Generated ${esc(new Date(metadata.endedAt).toLocaleString())} · HTML / JSON / CSV</span></footer>
</main>
<script>
const search=document.getElementById('search'),status=document.getElementById('status'),project=document.getElementById('project');
function filterRows(){const q=search.value.toLowerCase(),s=status.value,p=project.value;document.querySelectorAll('#testRows tr[data-status]').forEach(row=>{row.hidden=!(row.dataset.search.includes(q)&&(!s||row.dataset.status===s)&&(!p||row.dataset.project===p));});}
search.addEventListener('input',filterRows);status.addEventListener('change',filterRows);project.addEventListener('change',filterRows);
</script></body></html>`;
  }

  printsToStdio() {
    return false;
  }
}

module.exports = PrgiDashboardReporter;
