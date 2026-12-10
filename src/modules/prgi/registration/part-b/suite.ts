export interface ModuleSuiteSpec {
  readonly id: string;
  readonly source: string;
  readonly runner: string;
  readonly migrated: true;
}

export const suiteSpecs: readonly ModuleSuiteSpec[] = [
  { id: "Registration-PartB.spec", source: "processes/Registration-PartB.process.ts", runner: "src/modules/prgi/registration/part-b/specs/Registration-PartB.spec.ts", migrated: true },
] as const;
