
import { PrgiModuleWorkflow } from "../module-base";

export class SignupWorkflow extends PrgiModuleWorkflow {
  static readonly workflowId = "signup";

  static readonly displayName = "Signup";

  static readonly dependencies = [
    "signup",
    "application-signup",
  ] as const;

  constructor() {
    super(
      SignupWorkflow.workflowId,
      SignupWorkflow.displayName,
      [...SignupWorkflow.dependencies],
    );
  }

  static getMetadata() {
    return {
      id: SignupWorkflow.workflowId,
      name: SignupWorkflow.displayName,
      dependencies: [...SignupWorkflow.dependencies],
      dependencyCount: SignupWorkflow.dependencies.length,
    };
  }

  static getDependencyIds(): string[] {
    return [...SignupWorkflow.dependencies];
  }

  static hasDependency(workflowId: string): boolean {
    return SignupWorkflow.dependencies.includes(
      workflowId as (typeof SignupWorkflow.dependencies)[number],
    );
  }
}
