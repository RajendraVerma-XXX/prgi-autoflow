export interface ModuleSuiteSpec {
  readonly id: string;
  readonly source: string;
  readonly runner: string;
  readonly runnerPath: string;
  readonly migrated: true;
}

export const suiteSpecs: readonly ModuleSuiteSpec[] = [
  {
    "id": "publisher-profile",
    "source": "processes/publisher-profile.process.ts",
    "runner": "src/modules/prgi/publisher-profile/specs/publisher-profile.spec.ts",
    "runnerPath": "src/modules/prgi/publisher-profile/specs/publisher-profile.spec.ts",
    "migrated": true
  }
] as const;
