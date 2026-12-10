export interface ModuleSuiteSpec {
  readonly id: string;
  readonly source: string;
  readonly runner: string;
  readonly migrated: true;
}

export const suiteSpecs: readonly ModuleSuiteSpec[] = [
  { id: "Prgi.webapplication.revise.registration.spec", source: "processes/Prgi.webapplication.revise.registration.process.ts", runner: "src/modules/prgi/signup/specs/Prgi.webapplication.revise.registration.spec.ts", migrated: true },
] as const;
