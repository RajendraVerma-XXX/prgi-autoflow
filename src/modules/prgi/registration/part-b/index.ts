import { RegistrationPartBWorkflow } from "./workflow";

export { RegistrationPartBPage } from "./pages";
export { RegistrationPartBWorkflow } from "./workflow";

export const workflow = new RegistrationPartBWorkflow();
export const module = workflow.module;

export { suiteSpecs } from "./suite";

export * as processes from "./processes";
export * as pages from "./pages";
export * as components from "./components";
export * as models from "./models";
export * as selectors from "./selectors";
export * as workflows from "./workflows";
