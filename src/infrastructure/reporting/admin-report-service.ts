import fs from "node:fs";
import path from "node:path";

export type AdminReportStatus = "running" | "passed" | "failed" | "stopped";

export interface AdminRunReport {
  id: string;
  workflow: string;
  title: string;
  status: AdminReportStatus;
  startedAt: string;
  finishedAt: string;
  durationMs: number;
  exitCode: number | null;
  parameters: {
    headed: boolean;
    noDeps: boolean;
    grep?: string;
    tag?: string;
    workers: number;
    retries: number;
  };
  message: string | null;
  output: string[];
  htmlReport: string | null;
}

export class AdminReportService {
  private readonly root: string;

  constructor(root = path.resolve(process.cwd(), "artifacts", "admin-reports")) {
    this.root = path.resolve(root);
    fs.mkdirSync(this.root, { recursive: true });
  }

  write(report: AdminRunReport): string {
    const file = this.resolve(`${report.id}.json`);
    const temporary = `${file}.${process.pid}.tmp`;
    fs.writeFileSync(temporary, `${JSON.stringify(report, null, 2)}\n`, {
      encoding: "utf8",
      mode: 0o600,
    });
    fs.renameSync(temporary, file);
    return file;
  }

  get(id: string): AdminRunReport | undefined {
    if (!/^[a-f0-9]{16}$/i.test(id)) return undefined;
    const file = this.resolve(`${id}.json`);
    if (!fs.existsSync(file)) return undefined;
    return JSON.parse(fs.readFileSync(file, "utf8")) as AdminRunReport;
  }

  list(limit = 50): AdminRunReport[] {
    const safeLimit = Math.max(1, Math.min(200, Math.floor(limit)));
    return fs.readdirSync(this.root)
      .filter((name) => /^[a-f0-9]{16}\.json$/i.test(name))
      .map((name) => {
        try {
          return JSON.parse(fs.readFileSync(this.resolve(name), "utf8")) as AdminRunReport;
        } catch {
          return undefined;
        }
      })
      .filter((item): item is AdminRunReport => Boolean(item))
      .sort((a, b) => b.startedAt.localeCompare(a.startedAt))
      .slice(0, safeLimit);
  }

  private resolve(name: string): string {
    const target = path.resolve(this.root, name);
    if (!target.startsWith(`${this.root}${path.sep}`)) {
      throw new Error("Admin report path escapes report storage.");
    }
    return target;
  }
}

export const adminReportService = new AdminReportService();
