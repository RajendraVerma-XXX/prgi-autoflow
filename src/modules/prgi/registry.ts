import { SignupWorkflow } from "./signup/workflow";
import { PublisherProfileWorkflow } from "./publisher-profile/workflow";
import { RegistrationPartAWorkflow } from "./registration/part-a/workflow";
import { RegistrationPartBWorkflow } from "./registration/part-b/workflow";
import { RegistrationReviseWorkflow } from "./registration/revise/workflow";
import { PrinterKeeperWorkflow } from "./printer-keeper/workflow";
import { PrinterKeeperSubmitSaWorkflow } from "./printer-keeper/submit-sa/workflow";

import { ScannerWorkflow } from "./scanner/workflow";
import { CeasingWorkflow } from "../prgi/ceasing";

export const prgiModules = [
  new SignupWorkflow(),
  new PublisherProfileWorkflow(),
  new RegistrationPartAWorkflow(),
  new RegistrationPartBWorkflow(),
  new PrinterKeeperWorkflow(),
  new PrinterKeeperSubmitSaWorkflow(),
  new ScannerWorkflow(),
  new CeasingWorkflow()
];

export function getPrgiModule(id: string) {
  const selected = prgiModules.find((item) => item.moduleId === id);
  if (!selected) {
    throw new Error(`Unknown PRGI module '${id}'. Available: ${prgiModules.map((item) => item.moduleId).join(", ")}`);
  }
  return selected;
}
