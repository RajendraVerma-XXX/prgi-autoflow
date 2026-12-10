import type { Locator, Page } from "@playwright/test";
import type { WorkflowModule } from "../../core/interfaces/automation";
import type { WorkflowId, WorkflowDefinition } from "../../core/types/workflow";
import { getWorkflow } from "../../workflows/registry";
import { runWorkflowSequence, type WorkflowRunOptions } from "../../workflows/runner";
import { FormEngine } from "../../automation/forms/form-engine";
import { PrgiComponentRegistry } from "../../automation/components/registry";
import type { UniversalFormEngine } from "../../playwright/UniversalFormEngine";
import { DropdownAutomation } from "../../automation/dropdowns/dropdown";
import { CheckboxAutomation } from "../../automation/checkboxes/checkbox";
import { DatePickerAutomation } from "../../automation/date-picker/date-picker";
import { FileUploadAutomation } from "../../automation/uploads/file-upload";
import { ESignAutomation } from "../../automation/esign/esign";
import { Authentication } from "../../automation/authentication/authentication";
import { getModuleDataValue, getModuleTestData } from "../../config/module-test-data";
import { workflowContext } from "../../workflows/context-store";
import { PRGI_SELECTORS } from "../../automation/selectors";

export abstract class PrgiPage<TData extends object = Record<string, unknown>> {
  readonly forms: FormEngine;
  readonly components: PrgiComponentRegistry;
  readonly universalForms: UniversalFormEngine;
  readonly dropdowns: DropdownAutomation;
  readonly checkboxes: CheckboxAutomation;
  readonly dates: DatePickerAutomation;
  readonly uploads: FileUploadAutomation;
  readonly esign: ESignAutomation;
  readonly authentication: Authentication;
  readonly context = workflowContext;

  protected constructor(
    readonly page: Page,
    readonly moduleId: string,
  ) {
    getModuleTestData(moduleId);
    this.forms = new FormEngine(page);
    this.components = new PrgiComponentRegistry(page);
    this.universalForms = this.components.forms.universal;
    this.dropdowns = new DropdownAutomation(page);
    this.checkboxes = new CheckboxAutomation();
    this.dates = new DatePickerAutomation(page);
    this.uploads = new FileUploadAutomation();
    this.esign = new ESignAutomation(page);
    this.authentication = new Authentication(page);
  }

  async processUniversalForm(rootSelector?: string): Promise<void> {
    await this.components.forms.processDiscoveredForm(rootSelector);
  }

  get testData(): Readonly<TData> {
    return getModuleTestData(this.moduleId) as TData;
  }

  dataValue(path: string): unknown {
    return getModuleDataValue(this.testData as Readonly<Record<string, unknown>>, path);
  }

  async fillConfiguredControls(
    bindings: Readonly<Record<string, string>>,
    requiredControls: readonly string[] = [],
  ): Promise<void> {
    for (const [controlName, dataPath] of Object.entries(bindings)) {
      const value = this.dataValue(dataPath);
      if (value === undefined || value === null || value === "") {
        if (requiredControls.includes(controlName)) {
          throw new Error(`[${this.moduleId}] Required test data '${dataPath}' for formcontrolname='${controlName}' is empty.`);
        }
        continue;
      }
      if (typeof value !== "string" && typeof value !== "number" && typeof value !== "boolean") {
        throw new Error(`[${this.moduleId}] Test data '${dataPath}' is not a scalar value and cannot fill '${controlName}'.`);
      }
      const locator = this.page.locator(PRGI_SELECTORS.formControl(controlName));
      const count = await locator.count();
      if (count !== 1) {
        if (!requiredControls.includes(controlName) && count === 0) continue;
        throw new Error(`[${this.moduleId}] Expected one form control '${controlName}', found ${count}. URL=${this.page.url()}`);
      }
      await this.fillField(locator, String(value), requiredControls.includes(controlName));
    }
  }

  async selectConfiguredControls(
    bindings: Readonly<Record<string, string>>,
    requiredControls: readonly string[] = [],
  ): Promise<void> {
    for (const [controlName, dataPath] of Object.entries(bindings)) {
      const value = this.dataValue(dataPath);
      if (value === undefined || value === null || value === "") {
        if (requiredControls.includes(controlName)) {
          throw new Error(`[${this.moduleId}] Required selection data '${dataPath}' is empty.`);
        }
        continue;
      }
      if (typeof value !== "string" && typeof value !== "number") {
        throw new Error(`[${this.moduleId}] Selection data '${dataPath}' must be a string or number.`);
      }
      const locator = this.page.locator(PRGI_SELECTORS.formControl(controlName));
      const count = await locator.count();
      if (count !== 1) {
        if (!requiredControls.includes(controlName) && count === 0) continue;
        throw new Error(`[${this.moduleId}] Expected one dropdown '${controlName}', found ${count}. URL=${this.page.url()}`);
      }
      await this.selectDropdown(locator, String(value), true);
    }
  }

  async setConfiguredCheckboxes(
    bindings: Readonly<Record<string, string>>,
    requiredControls: readonly string[] = [],
  ): Promise<void> {
    for (const [controlName, dataPath] of Object.entries(bindings)) {
      const value = this.dataValue(dataPath);
      if (typeof value !== "boolean") {
        if (requiredControls.includes(controlName)) {
          throw new Error(`[${this.moduleId}] Required checkbox data '${dataPath}' must be boolean.`);
        }
        continue;
      }
      const locator = this.page.locator(PRGI_SELECTORS.formControl(controlName));
      const count = await locator.count();
      if (count !== 1) {
        if (!requiredControls.includes(controlName) && count === 0) continue;
        throw new Error(`[${this.moduleId}] Expected one checkbox '${controlName}', found ${count}. URL=${this.page.url()}`);
      }
      await this.setCheckbox(locator, value);
    }
  }

  locator(selector: string): Locator {
    return this.page.locator(selector);
  }

  async clickExactButton(name: string, timeout = 15_000): Promise<void> {
    const locator = this.page.getByRole("button", { name, exact: true });
    const count = await locator.count();
    if (count !== 1) {
      throw new Error(`[${this.moduleId}] Expected one button named "${name}", found ${count}. URL=${this.page.url()}`);
    }
    await locator.waitFor({ state: "visible", timeout });
    await locator.click({ timeout });
  }

  async fillControl(controlName: string, value: string, required = true): Promise<void> {
    const locator = this.page.locator(PRGI_SELECTORS.formControl(controlName)).first();
    await this.fillField(locator, value, required);
  }

  async selectMaterialControl(controlName: string, option: string): Promise<void> {
    const locator = this.page.locator(PRGI_SELECTORS.formControl(controlName)).first();
    await this.selectDropdown(locator, option, true);
  }

  async setControlCheckbox(controlName: string, checked: boolean): Promise<void> {
    const locator = this.page.locator(PRGI_SELECTORS.formControl(controlName)).first();
    await this.setCheckbox(locator, checked);
  }

  async uploadControl(controlName: string, filePath: string): Promise<void> {
    const locator = this.page.locator(PRGI_SELECTORS.formControl(controlName)).first();
    await this.uploadFile(locator, filePath);
  }

  async executeFormPlan(
    plan: readonly ({ action: "fill" | "select" | "checkbox" | "upload"; control: string; data: string; required?: boolean })[],
  ): Promise<void> {
    for (const step of plan) {
      const value = this.dataValue(step.data);
      if (value === undefined || value === null || value === "") {
        if (step.required) throw new Error(`[${this.moduleId}] Required module data '${step.data}' is empty for '${step.control}'.`);
        continue;
      }
      const locator = this.page.locator(`[formcontrolname="${step.control}"]`);
      const count = await locator.count();
      if (count !== 1) {
        throw new Error(`[${this.moduleId}] Form plan expected one control '${step.control}', found ${count}. URL=${this.page.url()}`);
      }
      if (step.action === "checkbox") {
        if (typeof value !== "boolean") throw new Error(`[${this.moduleId}] '${step.data}' must be boolean for checkbox '${step.control}'.`);
        await this.setCheckbox(locator, value);
        continue;
      }
      if (typeof value !== "string" && typeof value !== "number") {
        throw new Error(`[${this.moduleId}] '${step.data}' must be a string or number for '${step.control}'.`);
      }
      if (step.action === "select") {
        await this.selectDropdown(locator, String(value), true);
      } else if (step.action === "upload") {
        await this.uploadFile(locator, String(value));
      } else {
        await this.fillField(locator, String(value), step.required ?? true);
      }
    }
  }

  byTestId(testId: string): Locator {
    return this.page.getByTestId(testId);
  }

  byLabel(label: string, exact = true): Locator {
    return this.page.getByLabel(label, { exact });
  }

  byRole(role: Parameters<Page["getByRole"]>[0], name?: string): Locator {
    return name === undefined ? this.page.getByRole(role) : this.page.getByRole(role, { name });
  }

  async open(url: string): Promise<void> {
    if (!/^https?:\/\//i.test(url)) throw new Error(`Invalid PRGI module URL: ${url}`);
    await this.page.goto(url, { waitUntil: "domcontentloaded" });
  }

  async waitForReady(): Promise<void> {
    await this.page.locator(PRGI_SELECTORS.body).waitFor({ state: "visible" });
  }

  async click(locator: Locator): Promise<void> {
    await locator.waitFor({ state: "visible" });
    await locator.click();
  }

  async assertUrl(pattern: RegExp, timeout = 30_000): Promise<void> {
    await this.page.waitForURL(pattern, { timeout });
  }

  async fillField(locator: Locator, value: string, required = false): Promise<void> {
    await this.forms.fill(locator, value, { required });
  }

  async selectDropdown(trigger: Locator, option: string, angularMaterial = true): Promise<void> {
    if (angularMaterial) {
      await this.dropdowns.selectAngularMaterial(trigger, option);
    } else {
      await this.dropdowns.selectOption(trigger, option);
    }
  }

  async setCheckbox(locator: Locator, checked: boolean): Promise<void> {
    await this.checkboxes.set(locator, checked);
  }

  async setDate(locator: Locator, value: string): Promise<void> {
    await this.dates.fill(locator, value);
  }

  async uploadFile(locator: Locator, filePath: string): Promise<void> {
    await this.uploads.uploadAndVerify(locator, filePath);
  }

  async waitForEsignSuccess(successLocator: Locator, timeout = 60_000): Promise<void> {
    await this.esign.waitForSuccessLocator(successLocator, timeout);
  }
}

export abstract class PrgiModuleWorkflow {
  readonly workflows: readonly WorkflowDefinition[];
  readonly module: WorkflowModule;

  protected constructor(
    readonly moduleId: string,
    readonly title: string,
    workflowIds: readonly WorkflowId[],
  ) {
    if (!workflowIds.length) throw new Error(`Module '${moduleId}' has no workflows`);
    this.workflows = workflowIds.map(getWorkflow);
    const primary = this.workflows[0];
    const dependencies = [...new Set(this.workflows.flatMap((item) => item.dependsOn))];
    this.module = Object.freeze({
      id: moduleId,
      title,
      spec: primary.spec,
      dependsOn: dependencies,
      standalone: this.workflows.every((item) => item.standalone),
    });
  }

  execute(workflowId: string, options: WorkflowRunOptions = {}): number {
    return this.run({ ...options, workflowId });
  }

  run(options: WorkflowRunOptions & { workflowId?: string } = {}): number {
    const selected = options.workflowId
      ? this.workflows.filter((item) => item.id === options.workflowId)
      : [...this.workflows];

    if (!selected.length) {
      throw new Error(`Workflow '${options.workflowId}' is not part of module '${this.moduleId}'`);
    }

    const { workflowId: _workflowId, ...runOptions } = options;
    return runWorkflowSequence(selected, runOptions);
  }
}
