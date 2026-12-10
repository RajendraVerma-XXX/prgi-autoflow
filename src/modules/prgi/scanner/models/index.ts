import type { TestData } from "../../../../../test-data/index";

export type ScannerDataKey = "auth";
export type ScannerModuleModel = Pick<TestData, ScannerDataKey>;
export type ScannerInput = Readonly<ScannerModuleModel>;
export type ScannerRuntimeOverrides = Partial<ScannerModuleModel>;
