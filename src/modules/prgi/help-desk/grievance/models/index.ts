import type { HelpDeskModuleModel } from "../../models";

export type HelpDeskGrievanceModel = Pick<HelpDeskModuleModel, "helpDeskGrievance" | "auth">;
export type HelpDeskGrievanceInput = Readonly<HelpDeskGrievanceModel>;
export type HelpDeskGrievanceRuntimeOverrides = Partial<HelpDeskGrievanceModel>;
