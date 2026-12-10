export interface ModuleSuiteSpec {
  readonly id: string;
  readonly source: string;
  readonly runner: string;
  readonly runnerPath: string;
  readonly migrated: true;
}

export const suiteSpecs: readonly ModuleSuiteSpec[] = [
  {
    "id": "Prgi.webapplication.regularity",
    "source": "processes/Prgi.webapplication.regularity.process.ts",
    "runner": "src/modules/prgi/regularity/specs/Prgi.webapplication.regularity.spec.ts",
    "runnerPath": "src/modules/prgi/regularity/specs/Prgi.webapplication.regularity.spec.ts",
    "migrated": true
  }
] as const;
