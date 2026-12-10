const fs = require("node:fs");
const path = require("node:path");

class PlaywrightAgentReporter {
  constructor(options = {}) {
    this.outputDirectory = path.resolve(options.outputDirectory || "artifacts/agent-reports");
    this.events = [];
    this.startedAt = Date.now();
    this.runId = new Date().toISOString().replace(/[:.]/g, "-");
  }

  onTestEnd(test, result) {
    this.events.push({
      title: test.title,
      file: test.location?.file,
      project: test.parent?.project()?.name,
      status: result.status,
      durationMs: result.duration,
      errors: (result.errors || []).map((error) => error.message || String(error)),
    });
  }

  onEnd(run) {
    fs.mkdirSync(this.outputDirectory, { recursive: true });
    const report = {
      name: "PRGI Playwright Agent Run",
      runId: this.runId,
      startedAt: new Date(this.startedAt).toISOString(),
      finishedAt: new Date().toISOString(),
      durationMs: Date.now() - this.startedAt,
      status: run.status,
      summary: {
        total: this.events.length,
        passed: this.events.filter((item) => item.status === "passed").length,
        failed: this.events.filter((item) => item.status === "failed").length,
        skipped: this.events.filter((item) => item.status === "skipped").length,
      },
      tests: this.events,
    };
    fs.writeFileSync(path.join(this.outputDirectory, `agent-run-${this.runId}.json`), JSON.stringify(report, null, 2));
    fs.writeFileSync(path.join(this.outputDirectory, "latest.json"), JSON.stringify(report, null, 2));
  }
}

module.exports = PlaywrightAgentReporter;
