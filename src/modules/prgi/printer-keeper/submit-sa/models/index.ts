import type { TestData } from "../../../../../../test-data/index";

export type PrinterKeeperSubmitSaDataKey = "printingPress" | "printingPressName" | "printerName" | "auth" | "esign" | "editor" | "owner" | "title" | "pricing" | "proposedPublication" | "publisher" | "publisherProfile";
export type PrinterKeeperSubmitSaModuleModel = Pick<TestData, PrinterKeeperSubmitSaDataKey>;
export type PrinterKeeperSubmitSaInput = Readonly<PrinterKeeperSubmitSaModuleModel>;
export type PrinterKeeperSubmitSaRuntimeOverrides = Partial<PrinterKeeperSubmitSaModuleModel>;
