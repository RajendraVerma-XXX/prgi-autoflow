
import { PrgiModuleWorkflow } from "../../module-base";

export class RegistrationPartBWorkflow extends PrgiModuleWorkflow {
  static readonly workflowId = "registration/part-b";

  static readonly displayName = "Registration Part B";

  static readonly dependencies = [
    "registration-part-b",
  ] as const;

  constructor() {
    super(
      RegistrationPartBWorkflow.workflowId,
      RegistrationPartBWorkflow.displayName,
      [...RegistrationPartBWorkflow.dependencies],
    );
  }

  static getMetadata() {
    return {
      id: RegistrationPartBWorkflow.workflowId,
      name: RegistrationPartBWorkflow.displayName,
      dependencies: [...RegistrationPartBWorkflow.dependencies],
    };
  }
}
