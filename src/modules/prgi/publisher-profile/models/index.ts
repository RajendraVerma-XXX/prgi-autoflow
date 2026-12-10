import type { TestData } from "../../../../../test-data/index";

export type PublisherProfileDataKey = "publisherProfile" | "publisher" | "auth";
export type PublisherProfileModuleModel = Pick<TestData, PublisherProfileDataKey>;
export type PublisherProfileInput = Readonly<PublisherProfileModuleModel>;
export type PublisherProfileRuntimeOverrides = Partial<PublisherProfileModuleModel>;
