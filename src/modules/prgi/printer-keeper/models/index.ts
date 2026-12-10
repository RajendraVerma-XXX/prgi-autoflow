import type { TestData } from "../../../../../test-data/index";

export type PrinterKeeperDataKey = "printerName" | "printingPress" | "printingPressName" | "auth" | "esign" | "editor" | "owner" | "title" | "pricing" | "proposedPublication" | "publisher" | "publisherProfile";
export type PrinterKeeperModuleModel = Pick<TestData, PrinterKeeperDataKey>;
export type PrinterKeeperInput = Readonly<PrinterKeeperModuleModel>;
export type PrinterKeeperRuntimeOverrides = Partial<PrinterKeeperModuleModel>;
