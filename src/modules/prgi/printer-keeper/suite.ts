export interface ModuleSuiteSpec {
  readonly id: string;
  readonly source: string;
  readonly runner: string;
  readonly runnerPath: string;
  readonly migrated: true;
}

export const suiteSpecs: readonly ModuleSuiteSpec[] = [
  {
    "id": "Prgi.webapplication.printerkeeper.submit",
    "source": "processes/Prgi.webapplication.printerkeeper.submit.process.ts",
    "runner": "src/modules/prgi/printer-keeper/specs/Prgi.webapplication.printerkeeper.submit.spec.ts",
    "runnerPath": "src/modules/prgi/printer-keeper/specs/Prgi.webapplication.printerkeeper.submit.spec.ts",
    "migrated": true
  },
  {
    "id": "Prgi.webapplication.printerkeeperpublisher.submit.dm.approval",
    "source": "processes/Prgi.webapplication.printerkeeperpublisher.submit.dm.approval.process.ts",
    "runner": "src/modules/prgi/printer-keeper/specs/Prgi.webapplication.printerkeeperpublisher.submit.dm.approval.spec.ts",
    "runnerPath": "src/modules/prgi/printer-keeper/specs/Prgi.webapplication.printerkeeperpublisher.submit.dm.approval.spec.ts",
    "migrated": true
  },
  {
    "id": "Prgi.webapplication.printerkeeperpublisher.submit",
    "source": "processes/Prgi.webapplication.printerkeeperpublisher.submit.process.ts",
    "runner": "src/modules/prgi/printer-keeper/specs/Prgi.webapplication.printerkeeperpublisher.submit.spec.ts",
    "runnerPath": "src/modules/prgi/printer-keeper/specs/Prgi.webapplication.printerkeeperpublisher.submit.spec.ts",
    "migrated": true
  },
  {
    "id": "Prgi.webapplication.printerkeeperpublisher.submit.sa",
    "source": "submit-sa/processes/Prgi.webapplication.printerkeeperpublisher.submit.sa.process.ts",
    "runner": "src/modules/prgi/printer-keeper/submit-sa/specs/Prgi.webapplication.printerkeeperpublisher.submit.sa.spec.ts",
    "runnerPath": "src/modules/prgi/printer-keeper/submit-sa/specs/Prgi.webapplication.printerkeeperpublisher.submit.sa.spec.ts",
    "migrated": true
  }
] as const;
