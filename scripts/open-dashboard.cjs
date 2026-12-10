const { spawn } = require("node:child_process");
const path = require("node:path");
const fs = require("node:fs");

const file = path.resolve(process.cwd(), "artifacts/prgi-dashboard/index.html");
if (!fs.existsSync(file)) {
  process.stderr.write(`Dashboard not found: ${file}. Run a Playwright test first.\\n`);
  process.exit(1);
}

const command = process.platform === "win32" ? "cmd" : process.platform === "darwin" ? "open" : "xdg-open";
const args = process.platform === "win32" ? ["/c", "start", "", file] : [file];
const child = spawn(command, args, { detached: true, stdio: "ignore" });
child.unref();
