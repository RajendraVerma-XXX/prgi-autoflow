export interface ModuleSuiteSpec {
  readonly id: string;
  readonly source: string;
  readonly runner: string;
  readonly runnerPath: string;
  readonly migrated: true;
}

export const suiteSpecs: readonly ModuleSuiteSpec[] = [
  {
    "id": "Prgi.webapplication.ceasing.request",
    "source": "processes/Prgi.webapplication.ceasing.request.process.ts",
    "runner": "src/modules/prgi/ceasing/specs/Prgi.webapplication.ceasing.request.spec.ts",
    "runnerPath": "src/modules/prgi/ceasing/specs/Prgi.webapplication.ceasing.request.spec.ts",
    "migrated": true
  }
] as const;
