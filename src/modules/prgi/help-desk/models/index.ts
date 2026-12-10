import type { TestData } from "../../../../../test-data/index";

export type HelpDeskDataKey = "helpDeskAppointment" | "helpDeskGrievance" | "auth";
export type HelpDeskModuleModel = Pick<TestData, HelpDeskDataKey>;
export type HelpDeskInput = Readonly<HelpDeskModuleModel>;
export type HelpDeskRuntimeOverrides = Partial<HelpDeskModuleModel>;
