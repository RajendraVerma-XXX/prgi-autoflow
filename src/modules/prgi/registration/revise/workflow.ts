import { PrgiModuleWorkflow } from "../../module-base";

export class RegistrationReviseWorkflow extends PrgiModuleWorkflow {
  constructor() {
    super("registration/revise", "Revise Registration", ["revise-registration"]);
  }
}
