export interface ModuleSuiteSpec {
  readonly id: string;
  readonly source: string;
  readonly runner: string;
  readonly runnerPath: string;
  readonly migrated: true;
}

export const suiteSpecs: readonly ModuleSuiteSpec[] = [
  {
    "id": "Prgi.webapplication.Ownertransfer.request",
    "source": "processes/Prgi.webapplication.Ownertransfer.request.process.ts",
    "runner": "src/modules/prgi/ownership-transfer/specs/Prgi.webapplication.Ownertransfer.request.spec.ts",
    "runnerPath": "src/modules/prgi/ownership-transfer/specs/Prgi.webapplication.Ownertransfer.request.spec.ts",
    "migrated": true
  }
] as const;
