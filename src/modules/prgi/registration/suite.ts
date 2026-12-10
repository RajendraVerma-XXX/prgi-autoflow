export interface ModuleSuiteSpec {
  readonly id: string;
  readonly source: string;
  readonly runner: string;
  readonly runnerPath: string;
  readonly migrated: true;
}

export const suiteSpecs: readonly ModuleSuiteSpec[] = [
  {
    "id": "Application-Title-Registration",
    "source": "part-a/processes/Application-Title-Registration.process.ts",
    "runner": "src/modules/prgi/registration/part-a/specs/Application-Title-Registration.spec.ts",
    "runnerPath": "src/modules/prgi/registration/part-a/specs/Application-Title-Registration.spec.ts",
    "migrated": true
  },
  {
    "id": "Registration-PartA",
    "source": "part-a/processes/Registration-PartA.process.ts",
    "runner": "src/modules/prgi/registration/part-a/specs/Registration-PartA.spec.ts",
    "runnerPath": "src/modules/prgi/registration/part-a/specs/Registration-PartA.spec.ts",
    "migrated": true
  },
  {
    "id": "Title-verification.invitePublisher.full",
    "source": "part-a/processes/Title-verification.invitePublisher.full.process.ts",
    "runner": "src/modules/prgi/registration/part-a/specs/Title-verification.invitePublisher.full.spec.ts",
    "runnerPath": "src/modules/prgi/registration/part-a/specs/Title-verification.invitePublisher.full.spec.ts",
    "migrated": true
  },
  {
    "id": "pr-verification-flow",
    "source": "part-a/processes/pr-verification-flow.process.ts",
    "runner": "src/modules/prgi/registration/part-a/specs/pr-verification-flow.spec.ts",
    "runnerPath": "src/modules/prgi/registration/part-a/specs/pr-verification-flow.spec.ts",
    "migrated": true
  },
  {
    "id": "title-verification.full",
    "source": "part-a/processes/title-verification.full.process.ts",
    "runner": "src/modules/prgi/registration/part-a/specs/title-verification.full.spec.ts",
    "runnerPath": "src/modules/prgi/registration/part-a/specs/title-verification.full.spec.ts",
    "migrated": true
  },
  {
    "id": "Registration-PartB",
    "source": "part-b/processes/Registration-PartB.process.ts",
    "runner": "src/modules/prgi/registration/part-b/specs/Registration-PartB.spec.ts",
    "runnerPath": "src/modules/prgi/registration/part-b/specs/Registration-PartB.spec.ts",
    "migrated": true
  },
  {
    "id": "Prgi.webapplication.revise.registration",
    "source": "revise/processes/Prgi.webapplication.revise.registration.process.ts",
    "runner": "src/modules/prgi/registration/revise/specs/Prgi.webapplication.revise.registration.spec.ts",
    "runnerPath": "src/modules/prgi/registration/revise/specs/Prgi.webapplication.revise.registration.spec.ts",
    "migrated": true
  }
] as const;
