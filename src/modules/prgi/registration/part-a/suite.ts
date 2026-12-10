export interface ModuleSuiteSpec {
  readonly id: string;
  readonly source: string;
  readonly runner: string;
  readonly migrated: true;
}

export const suiteSpecs: readonly ModuleSuiteSpec[] = [
  { id: "Application-Title-Registration.spec", source: "processes/Application-Title-Registration.process.ts", runner: "src/modules/prgi/registration/part-a/specs/Application-Title-Registration.spec.ts", migrated: true },
  { id: "Registration-PartA.spec", source: "processes/Registration-PartA.process.ts", runner: "src/modules/prgi/registration/part-a/specs/Registration-PartA.spec.ts", migrated: true },
  { id: "pr-verification-flow.spec", source: "processes/pr-verification-flow.process.ts", runner: "src/modules/prgi/registration/part-a/specs/pr-verification-flow.spec.ts", migrated: true },
  { id: "title-verification.full.spec", source: "processes/title-verification.full.process.ts", runner: "src/modules/prgi/registration/part-a/specs/title-verification.full.spec.ts", migrated: true },
  { id: "Title-verification.invitePublisher.full.spec", source: "processes/Title-verification.invitePublisher.full.process.ts", runner: "src/modules/prgi/registration/part-a/specs/Title-verification.invitePublisher.full.spec.ts", migrated: true },
] as const;
