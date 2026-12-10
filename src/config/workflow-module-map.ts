import type { WorkflowId } from "../core/types/workflow";

const workflowModules: Readonly<Partial<Record<WorkflowId, string>>> = {
  "signup": "signup",
  "application-signup": "signup",
  "publisher-profile": "publisher-profile",
  "registration-part-a": "registration/part-a",
  "application-title-registration": "registration/part-a",
  "title-verification-invite-publisher": "registration/part-a",
  "pr-verification-flow": "registration/part-a",
  "title-verification-full": "registration/part-a",
  "registration-part-b": "registration/part-b",
  "revise-registration": "registration/revise",
  "printer-keeper": "printer-keeper",
  "printer-publisher-submit": "printer-keeper",
  "printer-publisher-dm-approval": "printer-keeper",
  "submit-sa": "printer-keeper/submit-sa",
  "new-edition": "new-edition",
  "new-edition-registration": "new-edition",
  "new-edition-printer": "new-edition/printer",
  "new-edition-printer-approval-owner-esign": "new-edition/owner-esign",
  "owner-transfer-request": "ownership-transfer",
  "ceasing-request": "ceasing",
  "regularity": "regularity",
  "help-desk": "help-desk",
  "help-desk-gr": "help-desk",
  "scanner": "scanner",
};

export function getModuleIdForWorkflow(id: WorkflowId): string | undefined {
  return workflowModules[id];
}
