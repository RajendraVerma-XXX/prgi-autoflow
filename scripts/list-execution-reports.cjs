const fs = require("node:fs");
const path = require("node:path");

const root = path.resolve(process.cwd(), "artifacts", "admin-reports");
if (!fs.existsSync(root)) {
  process.stdout.write("No admin execution reports found.\n");
  process.exit(0);
}

const reports = fs.readdirSync(root)
  .filter((name) => /^[a-f0-9]{16}\.json$/i.test(name))
  .map((name) => {
    try {
      return JSON.parse(fs.readFileSync(path.join(root, name), "utf8"));
    } catch {
      return undefined;
    }
  })
  .filter(Boolean)
  .sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt)));

if (!reports.length) {
  process.stdout.write("No valid admin execution reports found.\n");
  process.exit(0);
}

for (const report of reports.slice(0, 100)) {
  process.stdout.write([
    report.startedAt,
    String(report.status).toUpperCase().padEnd(8),
    String(report.workflow).padEnd(38),
    `${report.durationMs}ms`,
    `exit=${report.exitCode}`
  ].join(" | ") + "\n");
}
