export interface ModuleSuiteSpec {
  readonly id: string;
  readonly source: string;
  readonly runner: string;
  readonly migrated: true;
}

export const suiteSpecs: readonly ModuleSuiteSpec[] = [
  { id: "Prgi.webapplication.printerkeeper.submit.new.edition.spec", source: "processes/Prgi.webapplication.printerkeeper.submit.new.edition.process.ts", runner: "src/modules/prgi/signup/specs/Prgi.webapplication.printerkeeper.submit.new.edition.spec.ts", migrated: true },
] as const;
