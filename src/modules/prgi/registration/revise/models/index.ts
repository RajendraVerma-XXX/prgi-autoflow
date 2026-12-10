import type { TestData } from "../../../../../../test-data/index";

export type RegistrationReviseDataKey = "publisher" | "title" | "pricing" | "auth";
export type RegistrationReviseModuleModel = Pick<TestData, RegistrationReviseDataKey>;
export type RegistrationReviseInput = Readonly<RegistrationReviseModuleModel>;
export type RegistrationReviseRuntimeOverrides = Partial<RegistrationReviseModuleModel>;
