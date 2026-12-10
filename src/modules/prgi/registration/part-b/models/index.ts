import type { TestData } from "../../../../../../test-data/index";

export type RegistrationPartBDataKey = "owner" | "printingPress" | "printingPressName" | "printerName" | "pricing" | "esign" | "publisher" | "publisherProfile" | "editor" | "title" | "proposedPublication" | "notary" | "auth";
export type RegistrationPartBModuleModel = Pick<TestData, RegistrationPartBDataKey>;
export type RegistrationPartBInput = Readonly<RegistrationPartBModuleModel>;
export type RegistrationPartBRuntimeOverrides = Partial<RegistrationPartBModuleModel>;
