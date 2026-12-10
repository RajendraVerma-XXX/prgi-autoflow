
import { PrgiModuleWorkflow } from "../../module-base";

export class RegistrationPartAWorkflow extends PrgiModuleWorkflow {
  static readonly workflowId = "registration/part-a";

  static readonly displayName = "Registration Part A";

  static readonly dependencies = [
    "registration-part-a",
    "application-title-registration",
    "title-verification-invite-publisher",
    "pr-verification-flow",
    "title-verification-full",
  ] as const;

  constructor() {
    super(
      RegistrationPartAWorkflow.workflowId,
      RegistrationPartAWorkflow.displayName,
      [...RegistrationPartAWorkflow.dependencies],
    );
  }

  static getMetadata() {
    return {
      id: RegistrationPartAWorkflow.workflowId,
      name: RegistrationPartAWorkflow.displayName,
      dependencies: [...RegistrationPartAWorkflow.dependencies],
      dependencyCount: RegistrationPartAWorkflow.dependencies.length,
    };
  }

  static getDependencyIds(): string[] {
    return [...RegistrationPartAWorkflow.dependencies];
  }

  static hasDependency(workflowId: string): boolean {
    return RegistrationPartAWorkflow.dependencies.includes(
      workflowId as (typeof RegistrationPartAWorkflow.dependencies)[number],
    );
  }
}
