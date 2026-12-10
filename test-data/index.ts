import { mergeRuntimeOverrides, readRuntimeOverrides } from "../src/config/runtime-data";
import { readModuleRuntimeData } from "../src/config/module-runtime-data";
import { auth } from "./auth";
import { getDefaultSignupTestData } from "../src/modules/prgi/signup/test-data";
import { owner } from "./owner";
import { esign } from "./esign";
import { publisher } from "./publisher";
import { proposedPublication } from "./proposedPublication";
import { title } from "./title";
import { notary } from "./notary";
import { invitePublisher } from "./invitePublisher";
import { publisherProfile } from "./publisherProfile";
import { pricing } from "./pricing";
import { editor } from "./editor";
import { helpDeskAppointment } from "./helpDeskAppointment";
import { helpDeskGrievance } from "./helpDeskGrievance";
import { ownershipTransfer } from "./ownershipTransfer";
import { periodicalCeasing } from "./periodicalCeasing";
import { printingPress } from "./printingPress";
import { printingPressName } from "./printingPressName";
import { printerName } from "./printerName";

export const DEFAULT_TEST_DATA = {
  auth,
  signup: getDefaultSignupTestData(),
  owner,
  esign,
  publisher,
  proposedPublication,
  title,
  notary,
  invitePublisher,
  publisherProfile,
  pricing,
  editor,
  helpDeskAppointment,
  helpDeskGrievance,
  ownershipTransfer,
  periodicalCeasing,
  printingPress,
  printingPressName,
  printerName,
};

const SHARED_TEST_DATA = mergeRuntimeOverrides(DEFAULT_TEST_DATA, readRuntimeOverrides());
const ACTIVE_MODULE_ID = process.env.PRGI_MODULE_ID;
export const TEST_DATA = ACTIVE_MODULE_ID
  ? mergeRuntimeOverrides(SHARED_TEST_DATA, readModuleRuntimeData(ACTIVE_MODULE_ID))
  : SHARED_TEST_DATA;

export type TestData = typeof TEST_DATA;
