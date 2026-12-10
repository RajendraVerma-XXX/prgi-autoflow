import type { TestData } from "../../../../../../test-data/index";

export type NewEditionOwnerEsignDataKey = "esign" | "auth";
export type NewEditionOwnerEsignModuleModel = Pick<TestData, NewEditionOwnerEsignDataKey>;
export type NewEditionOwnerEsignInput = Readonly<NewEditionOwnerEsignModuleModel>;
export type NewEditionOwnerEsignRuntimeOverrides = Partial<NewEditionOwnerEsignModuleModel>;
