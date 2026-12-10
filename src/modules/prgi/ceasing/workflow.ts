import { PrgiModuleWorkflow } from "../module-base";

export class CeasingWorkflow extends PrgiModuleWorkflow {
  constructor() {
    super("ceasing", "Periodical Ceasing", ["ceasing-request"]);
  }
}
