import type { TestData } from "../../../../../test-data/index";

export type OwnershipTransferDataKey = "ownershipTransfer" | "owner" | "esign" | "auth";
export type OwnershipTransferModuleModel = Pick<TestData, OwnershipTransferDataKey>;
export type OwnershipTransferInput = Readonly<OwnershipTransferModuleModel>;
export type OwnershipTransferRuntimeOverrides = Partial<OwnershipTransferModuleModel>;
