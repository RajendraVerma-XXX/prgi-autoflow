
import type { Page } from "@playwright/test";
import type { PrgiPage } from "./module-base";
import { SignupPage } from "./signup/pages";
import { PublisherProfilePage } from "./publisher-profile/pages";
import { RegistrationPartAPage } from "./registration/part-a/pages";
import { RegistrationPartBPage } from "./registration/part-b/pages";
import { RegistrationRevisePage } from "./registration/revise/pages";
import { PrinterKeeperPage } from "./printer-keeper/pages";
import { PrinterKeeperSubmitSaPage } from "./printer-keeper/submit-sa/pages";
import { NewEditionPage } from "./new-edition/pages";
import { NewEditionPrinterPage } from "./new-edition/printer/pages";
import { NewEditionOwnerEsignPage } from "./new-edition/owner-esign/pages";
import { OwnershipTransferPage } from "./ownership-transfer/pages";
import { CeasingPage } from "./ceasing/pages";
import { RegularityPage } from "./regularity/pages";
import { HelpDeskPage } from "./help-desk/pages";
import { ScannerPage } from "./scanner/pages";

const factories: Record<string, (page: Page) => PrgiPage> = {
  signup: (page) => new SignupPage(page),
  "publisher-profile": (page) => new PublisherProfilePage(page),
  "registration/part-a": (page) => new RegistrationPartAPage(page),
  "registration/part-b": (page) => new RegistrationPartBPage(page),
  "registration/revise": (page) => new RegistrationRevisePage(page),
  "printer-keeper": (page) => new PrinterKeeperPage(page),
  "printer-keeper/submit-sa": (page) => new PrinterKeeperSubmitSaPage(page),
  "new-edition": (page) => new NewEditionPage(page),
  "new-edition/printer": (page) => new NewEditionPrinterPage(page),
  "new-edition/owner-esign": (page) => new NewEditionOwnerEsignPage(page),
  "ownership-transfer": (page) => new OwnershipTransferPage(page),
  ceasing: (page) => new CeasingPage(page),
  regularity: (page) => new RegularityPage(page),
  "help-desk": (page) => new HelpDeskPage(page),
  scanner: (page) => new ScannerPage(page),
};

export function createPrgiPage(moduleId: string, page: Page): PrgiPage {
  const factory = factories[moduleId];

  if (!factory) {
    throw new Error(
      `No PRGI page object is registered for module '${moduleId}'. Available: ${Object.keys(factories).join(", ")}`,
    );
  }

  return factory(page);
}

export function getPrgiModuleIdForProject(projectName: string): string | undefined {
  const projectMap: Record<string, string> = {
    signup: "signup",
    "application-signup": "signup",
    "publisher-profile": "publisher-profile",
    "registration-part-a": "registration/part-a",
    "application-title-registration": "registration/part-a",
    "title-verification-invite-publisher": "registration/part-a",
    "title-verification-full": "registration/part-a",
    "pr-verification-flow": "registration/part-a",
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
    regularity: "regularity",
    "help-desk": "help-desk",
    "help-desk-gr": "help-desk",
    scanner: "scanner",
  };

  return projectMap[projectName];
}
