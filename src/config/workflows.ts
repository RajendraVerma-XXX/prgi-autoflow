import type { WorkflowDefinition, WorkflowId } from "../core/types/workflow";

export const workflows: Readonly<Record<WorkflowId, WorkflowDefinition>> = {
  signup: { id: "signup", title: "Signup", spec: "src/modules/prgi/signup/specs/signup.spec.ts", dependsOn: [], standalone: true },
  "publisher-profile": { id: "publisher-profile", title: "Publisher Profile", spec: "src/modules/prgi/publisher-profile/specs/publisher-profile.spec.ts", dependsOn: ["signup"], contextFrom: ["signup"], contextKeys: ["publisher", "credentials"], standalone: true },
  "registration-part-a": { id: "registration-part-a", title: "Registration Part-A", spec: "src/modules/prgi/registration/part-a/specs/Registration-PartA.spec.ts", dependsOn: ["publisher-profile"], contextFrom: ["publisher-profile"], contextKeys: ["publisher", "profile"], standalone: true },
  "registration-part-b": { id: "registration-part-b", title: "Registration Part-B", spec: "src/modules/prgi/registration/part-b/specs/Registration-PartB.spec.ts", dependsOn: ["registration-part-a"], contextFrom: ["registration-part-a"], contextKeys: ["publisher", "publication", "registration"], standalone: true },
  "printer-keeper": { id: "printer-keeper", title: "Printer Keeper", spec: "src/modules/prgi/printer-keeper/specs/Prgi.webapplication.printerkeeper.submit.spec.ts", dependsOn: ["registration-part-b"], contextFrom: ["registration-part-b"], contextKeys: ["publication", "registration", "publisher"], standalone: true },
  // "new-edition": { id: "new-edition", title: "New Edition", spec: "src/modules/prgi/new-edition/specs/Prgi.webapplication.new.edition.spec.ts", dependsOn: ["registration-part-b"], contextFrom: ["registration-part-b"], contextKeys: ["publication", "registration", "publisher"], standalone: true },
  "new-edition-printer": { id: "new-edition-printer", title: "New Edition Printer", spec: "src/modules/prgi/new-edition/printer/specs/Prgi.webapplication.printerkeeper.submit.new.edition.spec.ts", dependsOn: ["new-edition"], contextFrom: ["new-edition"], contextKeys: ["publication", "registration"], standalone: true },
  "new-edition-printer-approval-owner-esign": { id: "new-edition-printer-approval-owner-esign", title: "New Edition Printer Approval Owner eSign", spec: "src/modules/prgi/new-edition/owner-esign/specs/Prgi.webapplication.new.edition.printer.approval.owner.esign.spec.ts", dependsOn: ["new-edition-printer"], contextFrom: ["new-edition-printer"], contextKeys: ["publication", "owner", "esign"], standalone: true },
  "submit-sa": { id: "submit-sa", title: "Submit SA", spec: "src/modules/prgi/printer-keeper/submit-sa/specs/Prgi.webapplication.printerkeeperpublisher.submit.sa.spec.ts", dependsOn: ["printer-keeper"], standalone: true },
  "revise-registration": { id: "revise-registration", title: "Revise Registration", spec: "src/modules/prgi/registration/revise/specs/Prgi.webapplication.revise.registration.spec.ts", dependsOn: ["registration-part-b"], contextFrom: ["registration-part-b"], contextKeys: ["publication", "registration", "publisher"], standalone: true },
  regularity: { id: "regularity", title: "Regularity", spec: "src/modules/prgi/regularity/specs/Prgi.webapplication.regularity.spec.ts", dependsOn: ["registration-part-b"], contextFrom: ["registration-part-b"], contextKeys: ["publication", "registration", "publisher"], standalone: true },
  "help-desk": { id: "help-desk", title: "Help Desk", spec: "src/modules/prgi/help-desk/specs/Prgi.webapplication.Help.Desk.spec.ts", dependsOn: ["registration-part-b"], contextFrom: ["signup", "registration-part-b"], contextKeys: ["publisher", "registration", "application"], standalone: true },
  "help-desk-gr": { id: "help-desk-gr", title: "Help Desk Grievance", spec: "src/modules/prgi/help-desk/grievance/specs/Prgi.webapplication.Help.Desk.grievance.spec.ts", project: "help-desk-gr", dependsOn: ["help-desk"], standalone: true },
  scanner: { id: "scanner", title: "DOM Scanner", spec: "src/modules/prgi/scanner/specs/Prgi.webapplication.dom.Scanner.spec.ts", dependsOn: [], standalone: true },
  "owner-transfer-request": { id: "owner-transfer-request", title: "Owner Transfer", spec: "src/modules/prgi/ownership-transfer/specs/Prgi.webapplication.Ownertransfer.request.spec.ts", dependsOn: ["registration-part-b"], contextFrom: ["registration-part-b"], contextKeys: ["publication", "registration", "currentOwner", "newOwner"], standalone: true },
  "ceasing-request": { id: "ceasing-request", title: "Periodical Ceasing", spec: "src/modules/prgi/ceasing/specs/Prgi.webapplication.ceasing.request.spec.ts", project: "ceasing-request", dependsOn: ["registration-part-b"], contextFrom: ["registration-part-b"], contextKeys: ["publication", "registration", "publisher"], standalone: true },
  "new-edition-registration": { id: "new-edition-registration", title: "New Edition Registration", spec: "src/modules/prgi/new-edition/specs/Prgi.webapplication.new.edition.spec.ts", project: "new-edition", dependsOn: ["registration-part-b"], contextFrom: ["registration-part-b"], contextKeys: ["publication", "registration", "publisher"], standalone: true },
  "printer-publisher-submit": { id: "printer-publisher-submit", title: "Printer Publisher Submit", spec: "src/modules/prgi/printer-keeper/specs/Prgi.webapplication.printerkeeperpublisher.submit.spec.ts", dependsOn: ["printer-keeper"], standalone: true },
  "printer-publisher-dm-approval": { id: "printer-publisher-dm-approval", title: "Printer Publisher DM Approval", spec: "src/modules/prgi/printer-keeper/specs/Prgi.webapplication.printerkeeperpublisher.submit.dm.approval.spec.ts", dependsOn: ["printer-publisher-submit"], standalone: true },
  "application-signup": { id: "application-signup", title: "Application Signup", spec: "src/modules/prgi/signup/specs/Application-singup.spec.ts", dependsOn: [], standalone: true },
  "application-title-registration": { id: "application-title-registration", title: "Application Title Registration", spec: "src/modules/prgi/registration/part-a/specs/Application-Title-Registration.spec.ts", dependsOn: [], standalone: true },
  "title-verification-invite-publisher": { id: "title-verification-invite-publisher", title: "Title Verification Invite Publisher", spec: "src/modules/prgi/registration/part-a/specs/Title-verification.invitePublisher.full.spec.ts", dependsOn: [], standalone: true },
  "pr-verification-flow": { id: "pr-verification-flow", title: "PR Verification Flow", spec: "src/modules/prgi/registration/part-a/specs/pr-verification-flow.spec.ts", dependsOn: [], standalone: true },
  "title-verification-full": { id: "title-verification-full", title: "Title Verification Full", spec: "src/modules/prgi/registration/part-a/specs/title-verification.full.spec.ts", dependsOn: [], standalone: true },
  "new-edition": {
  id: "new-edition",
  title: "New Edition",
  spec: "src/modules/prgi/new-edition/specs/Prgi.webapplication.new.edition.spec.ts",
  dependsOn: [],
  standalone: true,
},
};

export function getWorkflow(id: WorkflowId): WorkflowDefinition {
  return workflows[id];
}
