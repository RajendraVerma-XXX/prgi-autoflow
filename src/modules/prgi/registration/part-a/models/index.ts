import type { TestData } from "../../../../../../test-data/index";

export type RegistrationPartADataKey = "invitePublisher" | "title" | "proposedPublication" | "publisher" | "publisherProfile" | "owner" | "notary" | "esign" | "auth";
export type RegistrationPartAModuleModel = Pick<TestData, RegistrationPartADataKey>;
export type RegistrationPartAInput = Readonly<RegistrationPartAModuleModel>;
export type RegistrationPartARuntimeOverrides = Partial<RegistrationPartAModuleModel>;
