import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

const root = path.resolve(process.cwd(), "artifacts", "test-results");

function findTraces(directory: string): string[] {
  if (!fs.existsSync(directory)) return [];
  const found: string[] = [];
  for (const entry of fs.readdirSync(directory, { withFileTypes: true })) {
    const fullPath = path.join(directory, entry.name);
    if (entry.isDirectory()) found.push(...findTraces(fullPath));
    else if (entry.isFile() && entry.name === "trace.zip") found.push(fullPath);
  }
  return found;
}

const latest = findTraces(root)
  .map((file) => ({ file, modified: fs.statSync(file).mtimeMs }))
  .sort((a, b) => b.modified - a.modified)[0];

if (!latest) {
  process.stderr.write(`No Playwright trace.zip found under ${root}\n`);
  process.exitCode = 1;
} else {
  const result = spawnSync(process.platform === "win32" ? "cmd.exe" : "npx", process.platform === "win32"
    ? ["/d", "/s", "/c", "npx", "playwright", "show-trace", latest.file]
    : ["playwright", "show-trace", latest.file], { stdio: "inherit" });
  if (result.error) throw result.error;
  process.exitCode = result.status ?? 1;
}
