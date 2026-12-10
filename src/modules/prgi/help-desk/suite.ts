export interface ModuleSuiteSpec {
  readonly id: string;
  readonly source: string;
  readonly runner: string;
  readonly runnerPath: string;
  readonly migrated: true;
}

export const suiteSpecs: readonly ModuleSuiteSpec[] = [
  {
    id: "Prgi.webapplication.Help.Desk",
    source: "processes/Prgi.webapplication.Help.Desk.process.ts",
    runner: "src/modules/prgi/help-desk/specs/Prgi.webapplication.Help.Desk.spec.ts",
    runnerPath: "src/modules/prgi/help-desk/specs/Prgi.webapplication.Help.Desk.spec.ts",
    migrated: true,
  },
  {
    id: "Prgi.webapplication.Help.Desk.grievance",
    source: "grievance/processes/Prgi.webapplication.Help.Desk.grievance.process.ts",
    runner: "src/modules/prgi/help-desk/grievance/specs/Prgi.webapplication.Help.Desk.grievance.spec.ts",
    runnerPath: "src/modules/prgi/help-desk/grievance/specs/Prgi.webapplication.Help.Desk.grievance.spec.ts",
    migrated: true,
  },
] as const;
