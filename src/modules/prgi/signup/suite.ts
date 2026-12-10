export interface ModuleSuiteSpec {
  readonly id: string;
  readonly source: string;
  readonly runner: string;
  readonly runnerPath: string;
  readonly migrated: true;
}

export const suiteSpecs: readonly ModuleSuiteSpec[] = [
  {
    "id": "Application-singup",
    "source": "processes/Application-singup.process.ts",
    "runner": "src/modules/prgi/signup/specs/Application-singup.spec.ts",
    "runnerPath": "src/modules/prgi/signup/specs/Application-singup.spec.ts",
    "migrated": true
  },
  {
    "id": "signup",
    "source": "processes/signup-orchestrator.process.ts",
    "runner": "src/modules/prgi/signup/specs/signup.spec.ts",
    "runnerPath": "src/modules/prgi/signup/specs/signup.spec.ts",
    "migrated": true
  }
] as const;
