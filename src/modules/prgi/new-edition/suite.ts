export interface ModuleSuiteSpec {
  readonly id: string;
  readonly source: string;
  readonly runner: string;
  readonly runnerPath: string;
  readonly migrated: true;
}

export const suiteSpecs: readonly ModuleSuiteSpec[] = [
  {
    "id": "Prgi.webapplication.printerkeeper.submit.new.edition",
    "source": "printer/processes/Prgi.webapplication.printerkeeper.submit.new.edition.process.ts",
    "runner": "src/modules/prgi/new-edition/printer/specs/Prgi.webapplication.printerkeeper.submit.new.edition.spec.ts",
    "runnerPath": "src/modules/prgi/new-edition/printer/specs/Prgi.webapplication.printerkeeper.submit.new.edition.spec.ts",
    "migrated": true
  },
  {
    "id": "Prgi.webapplication.new.edition",
    "source": "processes/Prgi.webapplication.new.edition.process.ts",
    "runner": "src/modules/prgi/new-edition/specs/Prgi.webapplication.new.edition.spec.ts",
    "runnerPath": "src/modules/prgi/new-edition/specs/Prgi.webapplication.new.edition.spec.ts",
    "migrated": true
  }
] as const;
