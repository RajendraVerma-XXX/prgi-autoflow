import { PrgiModuleWorkflow } from "../../module-base";

export class NewEditionOwnerEsignWorkflow extends PrgiModuleWorkflow {
  constructor() {
    super("new-edition/owner-esign", "New Edition Owner eSign", ["new-edition-printer-approval-owner-esign"]);
  }
}
