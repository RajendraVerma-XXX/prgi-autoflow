import type { TestData } from "../../../../../test-data/index";

export type SignupDataKey = "signup" | "auth";
export type SignupModuleModel = Pick<TestData, SignupDataKey>;
export type SignupInput = Readonly<SignupModuleModel>;
export type SignupRuntimeOverrides = Partial<SignupModuleModel>;
