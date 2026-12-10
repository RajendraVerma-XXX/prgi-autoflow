export function createPrgiProjects(commonUse: any, ownershipTransferUse: any): any[] {
  return [
  {
    name: "agent-smoke",
    testMatch: "**/agent/specs/**/*.spec.ts",
    use: commonUse,
  },
  {
    name: "signup",
    testMatch: "**/modules/prgi/signup/specs/signup.spec.ts",
    use: commonUse,
  },
  {
    name: "publisher-profile",
    testMatch: "**/modules/prgi/publisher-profile/specs/publisher-profile.spec.ts",
    use: commonUse,
  },
  {
    name: "registration-part-a",
    testMatch: "**/modules/prgi/registration/part-a/specs/Registration-PartA.spec.ts",
    use: commonUse,
  },
  {
    name: "registration-part-b",
    testMatch: "**/modules/prgi/registration/part-b/specs/Registration-PartB.spec.ts",
    use: commonUse,
  },
  {
    name: "printer-keeper",
    dependencies: ["registration-part-b"],
    testMatch: "**/modules/prgi/printer-keeper/specs/Prgi.webapplication.printerkeeper.submit.spec.ts",
    use: commonUse,
  },
  {
    name: "new-edition",
    testMatch: "**/modules/prgi/new-edition/specs/Prgi.webapplication.new.edition.spec.ts",
    use: commonUse,
  },
  {
    name: "new-edition-printer",
    testMatch: "**/modules/prgi/new-edition/printer/specs/Prgi.webapplication.printerkeeper.submit.new.edition.spec.ts",
    use: commonUse,
  },
  {
    name: "new-edition-printer-approval-owner-esign",
    testMatch: "**/modules/prgi/new-edition/owner-esign/specs/Prgi.webapplication.new.edition.printer.approval.owner.esign.spec.ts",
    use: commonUse,
  },
  {
    name: "submit-sa",
    testMatch: "**/modules/prgi/printer-keeper/submit-sa/specs/Prgi.webapplication.printerkeeperpublisher.submit.sa.spec.ts",
    use: commonUse,
  },
  {
    name: "revise-registration",
    testMatch: "**/modules/prgi/registration/revise/specs/Prgi.webapplication.revise.registration.spec.ts",
    use: commonUse,
  },
  {
    name: "regularity",
    testMatch: "**/modules/prgi/regularity/specs/Prgi.webapplication.regularity.spec.ts",
    use: commonUse,
  },
  {
    name: "help-desk",
    testMatch: "**/modules/prgi/help-desk/specs/Prgi.webapplication.Help.Desk.spec.ts",
    use: commonUse,
  },
  {
    name: "help-desk-gr",
    testMatch: "**/modules/prgi/help-desk/grievance/specs/Prgi.webapplication.Help.Desk.grievance.spec.ts",
    use: commonUse,
  },
  {
    name: "scanner",
    testMatch: "**/modules/prgi/scanner/specs/Prgi.webapplication.dom.Scanner.spec.ts",
    use: commonUse,
  },
  {
    name: "owner-transfer-request",
    testMatch: "**/modules/prgi/ownership-transfer/specs/Prgi.webapplication.Ownertransfer.request.spec.ts",
    use: ownershipTransferUse,
  },
  {
    name: "ceasing-request",
    testMatch: "**/modules/prgi/ceasing/specs/Prgi.webapplication.ceasing.request.spec.ts",
    use: commonUse,
  },
  {
    name: "application-signup",
    testMatch: "**/modules/prgi/signup/specs/Application-singup.spec.ts",
    use: commonUse,
  },
  {
    name: "application-title-registration",
    testMatch: "**/modules/prgi/registration/part-a/specs/Application-Title-Registration.spec.ts",
    use: commonUse,
  },
  {
    name: "printer-publisher-submit",
    testMatch: "**/modules/prgi/printer-keeper/specs/Prgi.webapplication.printerkeeperpublisher.submit.spec.ts",
    use: commonUse,
  },
  {
    name: "printer-publisher-dm-approval",
    testMatch: "**/modules/prgi/printer-keeper/specs/Prgi.webapplication.printerkeeperpublisher.submit.dm.approval.spec.ts",
    use: commonUse,
  },
  {
    name: "title-verification-invite-publisher",
    testMatch: "**/modules/prgi/registration/part-a/specs/Title-verification.invitePublisher.full.spec.ts",
    use: commonUse,
  },
  {
    name: "pr-verification-flow",
    testMatch: "**/modules/prgi/registration/part-a/specs/pr-verification-flow.spec.ts",
    use: commonUse,
  },
  {
    name: "title-verification-full",
    testMatch: "**/modules/prgi/registration/part-a/specs/title-verification.full.spec.ts",
    use: commonUse,
  },
  ];
}
