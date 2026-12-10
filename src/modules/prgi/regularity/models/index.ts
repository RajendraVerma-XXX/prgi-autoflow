import type { TestData } from "../../../../../test-data/index";

export type RegularityDataKey = "publisher" | "proposedPublication" | "auth";
export type RegularityModuleModel = Pick<TestData, RegularityDataKey>;
export type RegularityInput = Readonly<RegularityModuleModel>;
export type RegularityRuntimeOverrides = Partial<RegularityModuleModel>;
