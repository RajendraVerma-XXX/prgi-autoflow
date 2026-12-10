export interface ModuleSuiteSpec {
  readonly id: string;
  readonly source: string;
  readonly runner: string;
  readonly migrated: true;
}

export const suiteSpecs: readonly ModuleSuiteSpec[] = [
  { id: "Prgi.webapplication.printerkeeperpublisher.submit.sa.spec", source: "processes/Prgi.webapplication.printerkeeperpublisher.submit.sa.process.ts", runner: "src/modules/prgi/signup/specs/Prgi.webapplication.printerkeeperpublisher.submit.sa.spec.ts", migrated: true },
] as const;
