import type { TestData } from "../../../../../test-data/index";

export type NewEditionDataKey = "proposedPublication" | "publisher" | "publisherProfile" | "owner" | "editor" | "title" | "notary" | "pricing" | "auth" | "esign";
export type NewEditionModuleModel = Pick<TestData, NewEditionDataKey>;
export type NewEditionInput = Readonly<NewEditionModuleModel>;
export type NewEditionRuntimeOverrides = Partial<NewEditionModuleModel>;
