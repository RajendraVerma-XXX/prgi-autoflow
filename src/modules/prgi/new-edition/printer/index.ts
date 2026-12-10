import { NewEditionPrinterWorkflow } from "./workflow";

export { NewEditionPrinterPage } from "./pages";
export { NewEditionPrinterWorkflow } from "./workflow";

export const workflow = new NewEditionPrinterWorkflow();
export const module = workflow.module;

export { suiteSpecs } from "./suite";

export * as processes from "./processes";
export * as pages from "./pages";
export * as components from "./components";
export * as models from "./models";
export * as workflows from "./workflows";
export * as selectors from "./selectors";
