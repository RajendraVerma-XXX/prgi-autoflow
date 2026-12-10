export interface ModuleSuiteSpec {
  readonly id: string;
  readonly source: string;
  readonly runner: string;
  readonly runnerPath: string;
  readonly migrated: true;
}

export const suiteSpecs: readonly ModuleSuiteSpec[] = [
  {
    "id": "Prgi.webapplication.dom.Scanner",
    "source": "processes/Prgi.webapplication.dom.Scanner.process.ts",
    "runner": "src/modules/prgi/scanner/specs/Prgi.webapplication.dom.Scanner.spec.ts",
    "runnerPath": "src/modules/prgi/scanner/specs/Prgi.webapplication.dom.Scanner.spec.ts",
    "migrated": true
  }
] as const;
