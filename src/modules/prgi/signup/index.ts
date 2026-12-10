import { SignupWorkflow } from "./workflow";

export { SignupPage } from "./pages";
export { getSignupTestData } from "./test-data";
export type { SignupRegistrationData, SignupTestData } from "./test-data";
export { SignupWorkflow } from "./workflow";

export const workflow = new SignupWorkflow();
export const module = workflow.module;

export { suiteSpecs } from "./suite";

export { executeSignupRegistration } from "./processes/signup-registration-process";

export * as processes from "./processes";
export * as pages from "./pages";
export * as components from "./components";
export * as models from "./models";
export * as selectors from "./selectors";
export * as workflows from "./workflows";

export { executeSignupWorkflow } from "./processes/signup-orchestrator.process";
export type { SignupExecutionOptions } from "./processes/signup-orchestrator.process";
