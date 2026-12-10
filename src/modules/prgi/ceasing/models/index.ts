import type { TestData } from "../../../../../test-data/index";

export type CeasingDataKey = "periodicalCeasing" | "publisher" | "auth";
export type CeasingModuleModel = Pick<TestData, CeasingDataKey>;
export type CeasingInput = Readonly<CeasingModuleModel>;
export type CeasingRuntimeOverrides = Partial<CeasingModuleModel>;
