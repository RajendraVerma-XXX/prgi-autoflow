import type { TestData } from "../../../../../../test-data/index";

export type NewEditionPrinterDataKey = "printingPress" | "printingPressName" | "printerName" | "auth" | "esign" | "editor" | "owner" | "title" | "pricing" | "proposedPublication" | "publisher" | "publisherProfile";
export type NewEditionPrinterModuleModel = Pick<TestData, NewEditionPrinterDataKey>;
export type NewEditionPrinterInput = Readonly<NewEditionPrinterModuleModel>;
export type NewEditionPrinterRuntimeOverrides = Partial<NewEditionPrinterModuleModel>;
