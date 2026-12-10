import { logger } from "../infrastructure/logging/logger";

import type { Page, Locator } from "@playwright/test";
import { faker } from "@faker-js/faker";

export enum ControlType {
  INPUT = "INPUT",
  TEXTAREA = "TEXTAREA",
  SELECT = "SELECT",
  MAT_SELECT = "MAT_SELECT",
  P_DROPDOWN = "P_DROPDOWN",
  P_MULTISELECT = "P_MULTISELECT",
  AUTOCOMPLETE = "AUTOCOMPLETE",
  CHECKBOX = "CHECKBOX",
  RADIO = "RADIO",
  SLIDE_TOGGLE = "SLIDE_TOGGLE",
  DATE = "DATE",
  FILE = "FILE",
  CONTENT_EDITABLE = "CONTENT_EDITABLE",
  UNKNOWN = "UNKNOWN",
}

export interface ElementMetadata {
  locator: Locator;
  tagName: string;
  type: string;
  name: string;
  id: string;
  formControlName: string;
  placeholder: string;
  ariaLabel: string;
  role: string;
  labelText: string;
  isDisabled: boolean;
  isReadonly: boolean;
  isRequired: boolean;
  controlType: ControlType;
  rawContext: string;
}

export interface EngineOptions {
  rootSelector?: string;
  enableTimeoutMs?: number;
  dependencyTimeoutMs?: number;
  typingDelayMs?: number;
  autoSubmit?: boolean;
  maxSteps?: number;
  valueGenerator?: (meta: ElementMetadata) => string | null;
  logger?: FormLogger;
}

export interface FormLogger {
  info(tag: string, message: string): void;
  warn(tag: string, message: string): void;
  error(tag: string, message: string): void;
  success(tag: string, message: string): void;
}

const DEFAULT_OPTIONS: Required<
  Omit<EngineOptions, "rootSelector" | "valueGenerator" | "logger">
> = {
  enableTimeoutMs: 15_000,
  dependencyTimeoutMs: 20_000,
  typingDelayMs: 40,
  autoSubmit: false,
  maxSteps: 8,
};

const GENERIC_PDF_BUFFER = Buffer.from(
  "%PDF-1.4\n1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] >>\nendobj\nxref\n0 4\n0000000000 65535 f \n0000000009 00000 n \n0000000058 00000 n \n0000000115 00000 n \ntrailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n190\n%%EOF"
);

const DEPENDENT_CONTROL_NAMES = new Set([
  "stateid",
  "state",
  "state_id",
  "districtid",
  "district",
  "district_id",
  "city",
  "cityid",
  "city_id",
  "mobileno",
  "mobile",
  "mobile_no",
  "emailid",
  "email",
  "email_id",
]);

const GEOGRAPHIC_FALLBACK = {
  states: ["Uttar Pradesh", "Delhi", "Maharashtra", "Karnataka", "Tamil Nadu"],
  districts: {
    "Uttar Pradesh": ["Gautam Buddha Nagar", "Ghaziabad", "Lucknow", "Kanpur"],
    Delhi: ["New Delhi", "Central Delhi", "South Delhi"],
    Maharashtra: ["Mumbai", "Pune", "Nagpur"],
  } as Record<string, string[]>,
  cities: {
    "Gautam Buddha Nagar": ["Noida", "Greater Noida"],
    Ghaziabad: ["Ghaziabad", "Indirapuram"],
    "New Delhi": ["Connaught Place", "Chanakyapuri"],
  } as Record<string, string[]>,
};

class ConsoleFormLogger implements FormLogger {
  private fmt(tag: string, message: string): string {
    return `[${tag}] ${message}`;
  }
  info(tag: string, message: string): void {
    console.log(this.fmt(tag, message));
  }
  warn(tag: string, message: string): void {
    console.warn(this.fmt(tag, message));
  }
  error(tag: string, message: string): void {
    console.error(this.fmt(tag, message));
  }
  success(tag: string, message: string): void {
    console.log(this.fmt(tag, message));
  }
}

class ValueGenerator {
  constructor(private custom?: (meta: ElementMetadata) => string | null) { }

  generate(meta: ElementMetadata): string {
    if (this.custom) {
      const custom = this.custom(meta);
      if (custom !== null && custom !== undefined) return custom;
    }

    const ctx = meta.rawContext;

    if (this.matches(ctx, ["pincode", "pin code", "pin_code", "postal", "zipcode", "zip"])) {
      return "201307";
    }
    if (this.matches(ctx, ["gst", "gstin", "gstno", "gst_no"])) {
      return "09AAAAA0000A1Z5";
    }
    if (this.matches(ctx, ["pan", "panno", "pan_no"])) {
      return "ABCDE1234F";
    }
    if (this.matches(ctx, ["aadhaar", "aadhar", "uid"])) {
      return "234567890123";
    }
    if (this.matches(ctx, ["phone", "mobile", "contact", "tel"])) {
      return "9" + faker.string.numeric(9);
    }
    if (this.matches(ctx, ["email", "mail"])) {
      return faker.internet.email({ provider: "example.com" }).toLowerCase();
    }
    if (this.matches(ctx, ["username", "user_name", "login"])) {
      return faker.internet.userName().toLowerCase();
    }
    if (this.matches(ctx, ["password", "pwd", "pass"])) {
      return "Test@1234";
    }
    if (this.matches(ctx, ["name", "author", "person", "fullname", "full_name"])) {
      return faker.person.fullName();
    }
    if (this.matches(ctx, ["address", "street", "addr"])) {
      return faker.location.streetAddress();
    }
    if (this.matches(ctx, ["registration", "license", "licence", "regno"])) {
      return "CA" + faker.string.numeric(6);
    }
    if (this.matches(ctx, ["code"]) || meta.type === "number") {
      return faker.string.numeric({ length: 3 });
    }
    if (meta.type === "number" || meta.type === "tel") {
      return faker.string.numeric({ length: 6 });
    }
    if (meta.type === "url") {
      return "https://example.com";
    }
    if (
      meta.controlType === ControlType.TEXTAREA ||
      meta.controlType === ControlType.CONTENT_EDITABLE
    ) {
      return faker.lorem.sentence();
    }

    return faker.word.noun();
  }

  private matches(ctx: string, keys: string[]): boolean {
    return keys.some((k) => ctx.includes(k));
  }
}

class ElementClassifier {
  classify(
    meta: Omit<ElementMetadata, "controlType" | "locator" | "rawContext">
  ): ControlType {
    const tag = meta.tagName;
    const type = meta.type;
    const role = meta.role;
    const fcn = meta.formControlName.toLowerCase();
    const label = meta.labelText.toLowerCase();
    const placeholder = meta.placeholder.toLowerCase();
    const combined = `${fcn} ${label} ${placeholder} ${meta.name} ${meta.id}`.toLowerCase();

    if (type === "file" || tag === "p-fileupload") {
      return ControlType.FILE;
    }

    if (
      type === "date" ||
      type === "datetime-local" ||
      type === "month" ||
      this.hasDateHint(combined) ||
      tag === "p-calendar" ||
      tag === "mat-datepicker"
    ) {
      return ControlType.DATE;
    }

    if (tag === "mat-select") return ControlType.MAT_SELECT;
    if (tag === "p-dropdown") return ControlType.P_DROPDOWN;
    if (tag === "p-multiselect") return ControlType.P_MULTISELECT;
    if (tag === "mat-checkbox" || (role === "checkbox" && tag !== "input"))
      return ControlType.CHECKBOX;
    if (tag === "mat-radio-button" || (role === "radio" && tag !== "input"))
      return ControlType.RADIO;
    if (tag === "mat-slide-toggle") return ControlType.SLIDE_TOGGLE;

    if (tag === "select") return ControlType.SELECT;
    if (tag === "textarea") return ControlType.TEXTAREA;

    if (role === "combobox") {
      if (combined.includes("auto") || this.isLikelyAutocomplete(meta)) {
        return ControlType.AUTOCOMPLETE;
      }
      return ControlType.MAT_SELECT;
    }
    if (role === "textbox" && tag !== "input" && tag !== "textarea") {
      return ControlType.CONTENT_EDITABLE;
    }
    if (role === "checkbox") return ControlType.CHECKBOX;
    if (role === "radio") return ControlType.RADIO;

    if (tag === "input") {
      if (type === "checkbox") return ControlType.CHECKBOX;
      if (type === "radio") return ControlType.RADIO;
      if (type === "file") return ControlType.FILE;
      if (this.isLikelyAutocomplete(meta)) return ControlType.AUTOCOMPLETE;
      return ControlType.INPUT;
    }

    if (
      meta.isReadonly === false &&
      (tag === "div" || tag === "span") &&
      role === "textbox"
    ) {
      return ControlType.CONTENT_EDITABLE;
    }

    return ControlType.UNKNOWN;
  }

  private hasDateHint(combined: string): boolean {
    return (
      combined.includes("date") ||
      combined.includes("dob") ||
      combined.includes("birth") ||
      combined.includes("expiry") ||
      combined.includes("expire") ||
      combined.includes("issue") ||
      combined.includes("certificate") ||
      combined.includes("dd/") ||
      combined.includes("mm/") ||
      combined.includes("yyyy") ||
      combined.includes("dd-") ||
      combined.includes("mm-")
    );
  }

  private isLikelyAutocomplete(
    meta: Omit<ElementMetadata, "controlType" | "locator" | "rawContext">
  ): boolean {
    const combined = `${meta.formControlName} ${meta.labelText} ${meta.placeholder} ${meta.name} ${meta.id} ${meta.ariaLabel}`.toLowerCase();
    return (
      combined.includes("auto") ||
      combined.includes("typeahead") ||
      combined.includes("suggest") ||
      (!!meta.role && meta.role === "combobox" && meta.tagName === "input")
    );
  }
}

class MetadataBuilder {
  constructor(private classifier: ElementClassifier) { }

  async build(locator: Locator): Promise<ElementMetadata | null> {
    try {
      const data = await locator.evaluate((el: HTMLElement) => {
        const getLabel = (): string => {
          if (el.id) {
            const byFor = document.querySelector(
              `label[for="${CSS.escape(el.id)}"]`
            );
            if (byFor && (byFor as HTMLElement).innerText?.trim()) {
              return (byFor as HTMLElement).innerText.trim();
            }
          }
          const parentGroup = el.closest(
            "mat-form-field, .p-field, .field, .form-group, .form-field, .p-float-label, td, .mat-mdc-form-field, mat-radio-group, .mat-radio-group"
          );
          if (parentGroup) {
            const labelEl = parentGroup.querySelector(
              "label, mat-label, .p-dropdown-label, .mat-mdc-floating-label, .p-float-label label"
            );
            if (labelEl && (labelEl as HTMLElement).innerText?.trim()) {
              return (labelEl as HTMLElement).innerText.trim();
            }
          }
          const aria = el.getAttribute("aria-label");
          if (aria?.trim()) return aria.trim();
          const labelledBy = el.getAttribute("aria-labelledby");
          if (labelledBy) {
            const ref = document.getElementById(labelledBy);
            if (ref?.innerText?.trim()) return ref.innerText.trim();
          }
          return (
            el.getAttribute("placeholder") ||
            (el as HTMLInputElement).name ||
            el.id ||
            ""
          );
        };

        const inputEl = el as HTMLInputElement;
        return {
          tagName: el.tagName.toLowerCase(),
          type: (inputEl.type || "").toLowerCase(),
          name: inputEl.name || "",
          id: el.id || "",
          formControlName:
            el.getAttribute("formcontrolname") ||
            el.getAttribute("formControlName") ||
            "",
          placeholder: el.getAttribute("placeholder") || "",
          ariaLabel: el.getAttribute("aria-label") || "",
          role: el.getAttribute("role") || "",
          labelText: getLabel(),
          isDisabled:
            el.hasAttribute("disabled") ||
            el.getAttribute("aria-disabled") === "true" ||
            el.classList.contains("p-disabled") ||
            el.classList.contains("mat-mdc-select-disabled"),
          isReadonly:
            el.hasAttribute("readonly") ||
            el.getAttribute("aria-readonly") === "true",
          isRequired:
            el.hasAttribute("required") ||
            el.getAttribute("aria-required") === "true",
        };
      });

      const controlType = this.classifier.classify(data);
      const rawContext = [
        data.formControlName,
        data.name,
        data.id,
        data.placeholder,
        data.ariaLabel,
        data.labelText,
        data.role,
        data.tagName,
        data.type,
      ]
        .join(" ")
        .toLowerCase();

      return {
        ...data,
        locator,
        controlType,
        rawContext,
      };
    } catch {
      return null;
    }
  }
}

class DependencyResolver {
  constructor(
    private page: Page,
    private options: Required<
      Omit<EngineOptions, "rootSelector" | "valueGenerator" | "logger">
    >,
    private logger: FormLogger
  ) { }

  async waitForPincodeDependents(container: Locator): Promise<void> {
    this.logger.info("WAIT", "Waiting for pincode-dependent controls to enable...");

    const deadline = Date.now() + this.options.dependencyTimeoutMs;
    const targets = [
      "stateId",
      "state",
      "districtId",
      "district",
      "city",
      "cityId",
      "mobileNo",
      "mobile",
      "emailId",
      "email",
    ];

    while (Date.now() < deadline) {
      let allReady = true;

      for (const name of targets) {
        const candidates = container.locator(
          `[formcontrolname="${name}" i], [formControlName="${name}" i], [name="${name}" i], [id="${name}" i]`
        );
        const count = await candidates.count();
        if (count === 0) continue;

        const el = candidates.first();
        try {
          const enabled = await el.isEnabled({ timeout: 500 }).catch(() => false);
          const visible = await el.isVisible().catch(() => false);
          if (visible && !enabled) {
            allReady = false;
            break;
          }
        } catch {
          // ignore
        }
      }

      if (allReady) {
        this.logger.success("WAIT", "Dependent controls are enabled / ready.");
        await this.page.waitForLoadState("networkidle").catch(() => undefined);
        await this.page.waitForTimeout(600);
        return;
      }

      await this.page.waitForTimeout(400);
    }

    this.logger.warn(
      "WAIT",
      "Dependency wait timed out — continuing with available controls."
    );
  }

  async waitUntilEnabled(
    locator: Locator,
    timeoutMs?: number
  ): Promise<boolean> {
    const timeout = timeoutMs ?? this.options.enableTimeoutMs;
    try {
      await locator.waitFor({
        state: "visible",
        timeout: Math.min(timeout, 5_000),
      });
      await this.page.waitForFunction(
        (el) => {
          if (!el) return false;
          const htmlEl = el as HTMLElement;
          return (
            !htmlEl.hasAttribute("disabled") &&
            htmlEl.getAttribute("aria-disabled") !== "true" &&
            !htmlEl.classList.contains("p-disabled") &&
            !(
              htmlEl.classList.contains("mat-mdc-select-disabled") ||
              htmlEl.classList.contains("mat-select-disabled")
            )
          );
        },
        await locator.elementHandle(),
        { timeout }
      );
      return true;
    } catch {
      return false;
    }
  }
}

class AngularValidationSync {
  constructor(private page: Page, private logger: FormLogger) { }

  async synchronize(locator: Locator): Promise<void> {
    try {
      await locator.focus({ timeout: 2_000 }).catch(() => undefined);
      await locator.evaluate((el: HTMLElement) => {
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
        el.dispatchEvent(new FocusEvent("blur", { bubbles: true }));
        if (typeof (el as any).blur === "function") (el as any).blur();
      });
      await this.page.waitForTimeout(150);
    } catch (err) {
      this.logger.warn(
        "VALIDATION",
        `Sync failed: ${(err as Error).message}`
      );
    }
  }

  async synchronizeAll(locators: Locator[]): Promise<void> {
    this.logger.info(
      "VALIDATION",
      `Synchronizing validation on ${locators.length} controls...`
    );
    for (const loc of locators) {
      try {
        if (await loc.isVisible().catch(() => false)) {
          await this.synchronize(loc);
        }
      } catch {

      }
    }
    await this.page.waitForLoadState("networkidle").catch(() => undefined);
    await this.page.waitForTimeout(400);
  }
}

abstract class BaseHandler {
  constructor(
    protected page: Page,
    protected options: Required<
      Omit<EngineOptions, "rootSelector" | "valueGenerator" | "logger">
    >,
    protected logger: FormLogger,
    protected dependencyResolver: DependencyResolver,
    protected validationSync: AngularValidationSync,
    protected valueGenerator: ValueGenerator
  ) { }

  abstract canHandle(meta: ElementMetadata): boolean;
  abstract handle(meta: ElementMetadata, container: Locator): Promise<void>;

  protected async safeScroll(locator: Locator): Promise<void> {
    await locator.scrollIntoViewIfNeeded().catch(() => undefined);
  }

  protected async isInteractable(locator: Locator): Promise<boolean> {
    try {
      if (!(await locator.isVisible({ timeout: 1_000 }).catch(() => false)))
        return false;
      if (!(await locator.isEnabled().catch(() => false))) return false;
      return true;
    } catch {
      return false;
    }
  }
}

class InputHandler extends BaseHandler {
  canHandle(meta: ElementMetadata): boolean {
    return (
      meta.controlType === ControlType.INPUT ||
      meta.controlType === ControlType.TEXTAREA ||
      meta.controlType === ControlType.CONTENT_EDITABLE
    );
  }

  async handle(meta: ElementMetadata, container: Locator): Promise<void> {
    const { locator, formControlName, controlType } = meta;

    if (
      this.isDependentControl(meta) &&
      !(await locator.isEnabled().catch(() => false))
    ) {
      this.logger.info(
        "INPUT",
        `Skipping disabled dependent: ${formControlName || meta.labelText}`
      );
      return;
    }

    if (meta.isReadonly) {
      this.logger.info(
        "INPUT",
        `Skipping readonly: ${formControlName || meta.labelText}`
      );
      return;
    }

    if (!(await this.isInteractable(locator))) {
      const enabled = await this.dependencyResolver.waitUntilEnabled(locator);
      if (!enabled) {
        this.logger.warn(
          "INPUT",
          `Control remained disabled — skip: ${formControlName || meta.labelText}`
        );
        return;
      }
    }

    const value = this.valueGenerator.generate(meta);
    await this.safeScroll(locator);

    if (controlType === ControlType.CONTENT_EDITABLE) {
      await locator.click({ force: true });
      await locator.evaluate((el, val) => {
        el.innerHTML = `<p>${val}</p>`;
        el.dispatchEvent(new Event("input", { bubbles: true }));
        el.dispatchEvent(new Event("change", { bubbles: true }));
      }, value);
      this.logger.success("INPUT", `ContentEditable filled: "${value}"`);
      return;
    }

    await locator.click({ force: true });
    await locator.fill("");
    await locator.type(value, { delay: this.options.typingDelayMs });
    await locator.press("Tab").catch(() => undefined);

    await this.validationSync.synchronize(locator);

    this.logger.success(
      "INPUT",
      `Filled "${value}" → ${formControlName || meta.labelText || meta.id}`
    );

    if (this.isPincode(meta)) {
      await this.dependencyResolver.waitForPincodeDependents(container);
    }
  }

  private isPincode(meta: ElementMetadata): boolean {
    const ctx = meta.rawContext;
    return (
      ctx.includes("pincode") ||
      ctx.includes("pin code") ||
      ctx.includes("pin_code") ||
      ctx.includes("postal") ||
      ctx.includes("zipcode") ||
      ctx.includes("zip")
    );
  }

  private isDependentControl(meta: ElementMetadata): boolean {
    const name = (meta.formControlName || meta.name || meta.id || "")
      .toLowerCase()
      .replace(/[_-]/g, "");
    return (
      DEPENDENT_CONTROL_NAMES.has(name) ||
      DEPENDENT_CONTROL_NAMES.has(meta.formControlName.toLowerCase())
    );
  }
}

class RadioHandler extends BaseHandler {
  canHandle(meta: ElementMetadata): boolean {
    return meta.controlType === ControlType.RADIO;
  }

  async handle(meta: ElementMetadata, _container: Locator): Promise<void> {
    const { locator, formControlName, labelText } = meta;

    if (!(await this.isInteractable(locator))) {
      const enabled = await this.dependencyResolver.waitUntilEnabled(locator);
      if (!enabled) {
        this.logger.warn(
          "RADIO",
          `Disabled — skip: ${formControlName || labelText}`
        );
        return;
      }
    }

    if (await this.isChecked(locator)) {
      this.logger.info(
        "RADIO",
        `Already selected: ${formControlName || labelText}`
      );
      return;
    }

    await this.safeScroll(locator);

    const nativeInput = locator.locator('input[type="radio"]').first();
    if ((await nativeInput.count()) > 0) {
      try {
        await nativeInput.check({ force: true });
        await this.page.waitForTimeout(180);
        if (await this.isChecked(locator)) {
          this.logger.success(
            "RADIO",
            `Selected via native input: ${formControlName || labelText}`
          );
          await this.validationSync.synchronize(locator);
          return;
        }
      } catch {
        /* fall through */
      }
    }

    const label = locator.locator("label").first();
    if ((await label.count()) > 0) {
      await label.click({ force: true });
      await this.page.waitForTimeout(180);
      if (await this.isChecked(locator)) {
        this.logger.success(
          "RADIO",
          `Selected via label: ${formControlName || labelText}`
        );
        await this.validationSync.synchronize(locator);
        return;
      }
    }

    await locator.click({ force: true });
    await locator.evaluate((el: HTMLElement) => {
      const input = el.querySelector(
        'input[type="radio"]'
      ) as HTMLInputElement | null;
      if (input) {
        input.checked = true;
        input.dispatchEvent(new Event("change", { bubbles: true }));
        input.dispatchEvent(new Event("input", { bubbles: true }));
      }
      el.dispatchEvent(new Event("click", { bubbles: true }));
      el.dispatchEvent(new Event("change", { bubbles: true }));
    });
    await this.page.waitForTimeout(220);

    if (await this.isChecked(locator)) {
      this.logger.success(
        "RADIO",
        `Selected via force-events: ${formControlName || labelText}`
      );
    } else {
      this.logger.warn(
        "RADIO",
        `All strategies failed: ${formControlName || labelText}`
      );
    }

    await this.validationSync.synchronize(locator);
  }

  private async isChecked(locator: Locator): Promise<boolean> {
    try {
      const native = locator.locator('input[type="radio"]').first();
      if ((await native.count()) > 0) {
        return await native.isChecked();
      }
      const aria = await locator.getAttribute("aria-checked");
      if (aria === "true") return true;
      if (aria === "false") return false;
      const cls = (await locator.getAttribute("class")) || "";
      return (
        cls.includes("mat-mdc-radio-checked") ||
        cls.includes("mat-radio-checked")
      );
    } catch {
      return false;
    }
  }
}

class CheckboxHandler extends BaseHandler {
  canHandle(meta: ElementMetadata): boolean {
    return meta.controlType === ControlType.CHECKBOX;
  }

  async handle(meta: ElementMetadata, _container: Locator): Promise<void> {
    const { locator, formControlName, labelText } = meta;

    if (!(await this.isInteractable(locator))) {
      const enabled = await this.dependencyResolver.waitUntilEnabled(locator);
      if (!enabled) {
        this.logger.warn(
          "CHECKBOX",
          `Disabled — skip: ${formControlName || labelText}`
        );
        return;
      }
    }

    if (await this.isChecked(locator)) {
      this.logger.info(
        "CHECKBOX",
        `Already checked: ${formControlName || labelText}`
      );
      return;
    }

    await this.safeScroll(locator);
    const native = locator.locator('input[type="checkbox"]').first();
    if ((await native.count()) > 0) {
      try {
        await native.check({ force: true });
        await this.page.waitForTimeout(120);
        if (await this.isChecked(locator)) {
          this.logger.success(
            "CHECKBOX",
            `Checked via native: ${formControlName || labelText}`
          );
          await this.validationSync.synchronize(locator);
          return;
        }
      } catch {

      }
    }

    const label = locator.locator("label").first();
    const clickTarget = (await label.count()) > 0 ? label : locator;
    await clickTarget.click({ force: true });
    if (await this.isChecked(locator)) {
      this.logger.success(
        "CHECKBOX",
        `Checked: ${formControlName || labelText}`
      );
    } else {
      this.logger.warn(
        "CHECKBOX",
        `Failed to check: ${formControlName || labelText}`
      );
    }

    await this.validationSync.synchronize(locator);
  }

  private async isChecked(locator: Locator): Promise<boolean> {
    try {
      const aria = await locator.getAttribute("aria-checked");
      if (aria === "true") return true;
      if (aria === "false") return false;

      if (
        await locator.evaluate(
          (el) => (el as HTMLInputElement).type === "checkbox"
        )
      ) {
        return await locator.isChecked();
      }

      const nested = locator.locator('input[type="checkbox"]');
      if ((await nested.count()) > 0) {
        return await nested.first().isChecked();
      }

      const cls = (await locator.getAttribute("class")) || "";
      return (
        cls.includes("mat-mdc-checkbox-checked") ||
        cls.includes("p-checkbox-checked")
      );
    } catch {
      return false;
    }
  }
}

class SlideToggleHandler extends BaseHandler {
  canHandle(meta: ElementMetadata): boolean {
    return meta.controlType === ControlType.SLIDE_TOGGLE;
  }

  async handle(meta: ElementMetadata, _container: Locator): Promise<void> {
    const { locator, formControlName, labelText } = meta;

    if (!(await this.isInteractable(locator))) {
      const enabled = await this.dependencyResolver.waitUntilEnabled(locator);
      if (!enabled) {
        this.logger.warn(
          "SLIDE_TOGGLE",
          `Disabled — skip: ${formControlName || labelText}`
        );
        return;
      }
    }

    if (await this.isOn(locator)) {
      this.logger.info(
        "SLIDE_TOGGLE",
        `Already ON: ${formControlName || labelText}`
      );
      return;
    }

    await this.safeScroll(locator);
    await locator.click({ force: true });

    if (await this.isOn(locator)) {
      this.logger.success(
        "SLIDE_TOGGLE",
        `Toggled ON: ${formControlName || labelText}`
      );
    } else {
      this.logger.warn(
        "SLIDE_TOGGLE",
        `Toggle failed: ${formControlName || labelText}`
      );
    }

    await this.validationSync.synchronize(locator);
  }

  private async isOn(locator: Locator): Promise<boolean> {
    try {
      const aria = await locator.getAttribute("aria-checked");
      if (aria === "true") return true;
      if (aria === "false") return false;
      const cls = (await locator.getAttribute("class")) || "";
      return (
        cls.includes("mat-mdc-slide-toggle-checked") ||
        cls.includes("mat-checked")
      );
    } catch {
      return false;
    }
  }
}

class DropdownHandler extends BaseHandler {
  private activeState = "Uttar Pradesh";
  private activeDistrict = "Gautam Buddha Nagar";

  canHandle(meta: ElementMetadata): boolean {
    return (
      meta.controlType === ControlType.SELECT ||
      meta.controlType === ControlType.MAT_SELECT ||
      meta.controlType === ControlType.P_DROPDOWN ||
      meta.controlType === ControlType.P_MULTISELECT
    );
  }

  async handle(meta: ElementMetadata, container: Locator): Promise<void> {
    const { locator, formControlName, controlType, labelText } = meta;

    if (!(await this.isInteractable(locator))) {
      const enabled = await this.dependencyResolver.waitUntilEnabled(locator);
      if (!enabled) {
        this.logger.warn(
          "DROPDOWN",
          `Disabled — skip: ${formControlName || labelText}`
        );
        return;
      }
    }

    await this.safeScroll(locator);

    if (controlType === ControlType.SELECT) {
      await this.handleNativeSelect(meta);
      return;
    }
    if (controlType === ControlType.MAT_SELECT) {
      await this.handleMatSelect(meta, container);
      return;
    }
    if (
      controlType === ControlType.P_DROPDOWN ||
      controlType === ControlType.P_MULTISELECT
    ) {
      await this.handlePrimeDropdown(meta, container);
      return;
    }
  }

  private async handleNativeSelect(meta: ElementMetadata): Promise<void> {
    const { locator, formControlName, labelText, rawContext } = meta;
    const options = await locator.locator("option").allInnerTexts();
    const preferred = this.pickPreferredOption(options, rawContext);

    if (preferred.index < 0) {
      this.logger.warn(
        "DROPDOWN",
        `No valid native option for ${formControlName || labelText}`
      );
      return;
    }

    await locator.selectOption({ index: preferred.index });
    this.logger.success(
      "DROPDOWN",
      `Native select → "${preferred.text}" (${formControlName || labelText})`
    );
    await this.validationSync.synchronize(locator);
  }

  private async handleMatSelect(
    meta: ElementMetadata,
    _container: Locator
  ): Promise<void> {
    const { locator, formControlName, labelText, rawContext } = meta;

    const trigger = locator.locator(
      ".mat-mdc-select-trigger, .mat-select-trigger"
    ).first();

    if (await trigger.count()) {
      await trigger.click({ force: true });
    }
    else {
      await locator.click({ force: true });
    }

    await this.page.waitForTimeout(500);
    const panel = this.page
      .locator(".mat-mdc-select-panel, .mat-select-panel, [role='listbox']")
      .last();
    try {
      await panel.waitFor({ state: "visible", timeout: 5_000 });
    } catch {
      this.logger.warn(
        "DROPDOWN",
        `mat-select panel did not open: ${formControlName || labelText}`
      );
      return;
    }

    const options = panel.locator("mat-option, [role='option']");
    const count = await options.count();
    if (count === 0) {
      this.logger.warn(
        "DROPDOWN",
        `No mat-option rendered: ${formControlName || labelText}`
      );
      await this.page.keyboard.press("Escape").catch(() => undefined);
      return;
    }

    const texts: string[] = [];
    for (let i = 0; i < count; i++) {
      texts.push((await options.nth(i).innerText()).trim());
    }

    const preferred = this.pickPreferredOption(texts, rawContext);
    if (preferred.index < 0) {
      this.logger.warn(
        "DROPDOWN",
        `No suitable mat-option: ${formControlName || labelText}`
      );
      await this.page.keyboard.press("Escape").catch(() => undefined);
      return;
    }

    await options.nth(preferred.index).click({ force: true });
    this.logger.success(
      "DROPDOWN",
      `mat-select → "${preferred.text}" (${formControlName || labelText})`
    );

    await this.page.keyboard.press("Escape").catch(() => undefined);
    await this.page.waitForLoadState("networkidle").catch(() => undefined);
    await this.page.waitForTimeout(300);
    await this.validationSync.synchronize(locator);

    this.trackGeoSelection(rawContext, preferred.text);
  }

  private async handlePrimeDropdown(
    meta: ElementMetadata,
    _container: Locator
  ): Promise<void> {
    const { locator, formControlName, labelText, rawContext, controlType } =
      meta;

    const trigger = locator
      .locator(".p-dropdown-trigger, .p-multiselect-trigger")
      .first();
    if ((await trigger.count()) > 0) {
      await trigger.click({ force: true });
    } else {
      await locator.click({ force: true });
    }

    const panel = this.page
      .locator(
        ".p-dropdown-panel, .p-multiselect-panel, .p-dropdown-items-wrapper"
      )
      .last();
    try {
      await panel.waitFor({ state: "visible", timeout: 5_000 });
    } catch {
      this.logger.warn(
        "DROPDOWN",
        `Prime panel did not open: ${formControlName || labelText}`
      );
      return;
    }

    const items = panel.locator(
      ".p-dropdown-item, .p-multiselect-item, li[role='option'], .p-dropdown-item-label"
    );
    const count = await items.count();
    if (count === 0) {
      this.logger.warn(
        "DROPDOWN",
        `No Prime items: ${formControlName || labelText}`
      );
      await this.page.keyboard.press("Escape").catch(() => undefined);
      return;
    }

    const texts: string[] = [];
    for (let i = 0; i < count; i++) {
      texts.push((await items.nth(i).innerText()).trim());
    }

    const preferred = this.pickPreferredOption(texts, rawContext);
    if (preferred.index < 0) {
      this.logger.warn(
        "DROPDOWN",
        `No suitable Prime option: ${formControlName || labelText}`
      );
      await this.page.keyboard.press("Escape").catch(() => undefined);
      return;
    }

    await items.nth(preferred.index).click({ force: true });

    if (controlType === ControlType.P_MULTISELECT) {
      await this.page.keyboard.press("Escape").catch(() => undefined);
    }

    this.logger.success(
      "DROPDOWN",
      `Prime dropdown → "${preferred.text}" (${formControlName || labelText})`
    );
    await this.page.waitForLoadState("networkidle").catch(() => undefined);
    await this.page.waitForTimeout(300);
    await this.validationSync.synchronize(locator);

    this.trackGeoSelection(rawContext, preferred.text);
  }

  private pickPreferredOption(
    options: string[],
    context: string
  ): { index: number; text: string } {
    const isPlaceholder = (t: string) => {
      const l = t.toLowerCase().trim();
      return (
        !l ||
        l.includes("select") ||
        l.includes("choose") ||
        l.includes("--") ||
        l === "none" ||
        l === "n/a"
      );
    };

    if (context.includes("status")) {
      for (let i = 0; i < options.length; i++) {
        const l = options[i].toLowerCase();
        if (isPlaceholder(options[i])) continue;
        if (
          ["active", "approved", "enabled", "submitted", "yes"].some((s) =>
            l.includes(s)
          )
        ) {
          return { index: i, text: options[i] };
        }
      }
    }

    if (context.includes("state") || context.includes("stateid")) {
      for (let i = 0; i < options.length; i++) {
        if (isPlaceholder(options[i])) continue;
        if (
          GEOGRAPHIC_FALLBACK.states.some(
            (s) => s.toLowerCase() === options[i].toLowerCase()
          )
        ) {
          return { index: i, text: options[i] };
        }
      }
    }
    if (context.includes("district") || context.includes("districtid")) {
      const districts = GEOGRAPHIC_FALLBACK.districts[this.activeState] || [];
      for (let i = 0; i < options.length; i++) {
        if (isPlaceholder(options[i])) continue;
        if (
          districts.some((d) => d.toLowerCase() === options[i].toLowerCase())
        ) {
          return { index: i, text: options[i] };
        }
      }
    }
    if (context.includes("city") || context.includes("cityid")) {
      const cities = GEOGRAPHIC_FALLBACK.cities[this.activeDistrict] || [];
      for (let i = 0; i < options.length; i++) {
        if (isPlaceholder(options[i])) continue;
        if (cities.some((c) => c.toLowerCase() === options[i].toLowerCase())) {
          return { index: i, text: options[i] };
        }
      }
    }

    for (let i = 0; i < options.length; i++) {
      if (!isPlaceholder(options[i])) {
        return { index: i, text: options[i] };
      }
    }

    return { index: -1, text: "" };
  }

  private trackGeoSelection(context: string, text: string): void {
    if (context.includes("state") || context.includes("stateid")) {
      this.activeState = text;
    }
    if (context.includes("district") || context.includes("districtid")) {
      this.activeDistrict = text;
    }
  }
}

class AutocompleteHandler extends BaseHandler {
  canHandle(meta: ElementMetadata): boolean {
    return meta.controlType === ControlType.AUTOCOMPLETE;
  }
  async handle(meta: ElementMetadata, _container: Locator): Promise<void> {
    const { locator, formControlName, labelText } = meta;

    if (!(await this.isInteractable(locator))) {
      const enabled = await this.dependencyResolver.waitUntilEnabled(locator);
      if (!enabled) {
        this.logger.warn(
          "AUTOCOMPLETE",
          `Disabled — skip: ${formControlName || labelText}`
        );
        return;
      }
    }

    const searchTerm = this.valueGenerator.generate(meta).slice(0, 4) || "a";
    await this.safeScroll(locator);
    await locator.click({ force: true });
    await locator.fill("");
    await locator.type(searchTerm, { delay: this.options.typingDelayMs });

    const panel = this.page
      .locator(
        ".mat-mdc-autocomplete-panel, .mat-autocomplete-panel, .p-autocomplete-panel, [role='listbox']"
      )
      .last();

    try {
      await panel.waitFor({ state: "visible", timeout: 5_000 });
    } catch {
      this.logger.warn(
        "AUTOCOMPLETE",
        `Panel did not open for ${formControlName || labelText}`
      );
      await this.validationSync.synchronize(locator);
      return;
    }
    const options = panel.locator(
      "mat-option, .p-autocomplete-item, [role='option'], li.p-autocomplete-item"
    );
    const count = await options.count();
    if (count === 0) {
      this.logger.warn(
        "AUTOCOMPLETE",
        `No options for ${formControlName || labelText}`
      );
      await this.page.keyboard.press("Escape").catch(() => undefined);
      return;
    }

    let chosen = -1;
    for (let i = 0; i < count; i++) {
      const text = (await options.nth(i).innerText()).trim();
      if (text && !text.toLowerCase().includes("no results")) {
        chosen = i;
        break;
      }
    }
    if (chosen < 0) {
      this.logger.warn(
        "AUTOCOMPLETE",
        `No valid option: ${formControlName || labelText}`
      );
      await this.page.keyboard.press("Escape").catch(() => undefined);
      return;
    }
    const selectedText = (await options.nth(chosen).innerText()).trim();
    await options.nth(chosen).click({ force: true });
    this.logger.success(
      "AUTOCOMPLETE",
      `Selected "${selectedText}" (${formControlName || labelText})`
    );
    await this.page.waitForTimeout(300);
    await this.validationSync.synchronize(locator);
  }
}

class DateHandler extends BaseHandler {
  canHandle(meta: ElementMetadata): boolean {
    return meta.controlType === ControlType.DATE;
  }
  private getDefaultDate(): {
    year: string;
    month: string;
    monthNumber: string;
    day: string;
  } {
    const date = new Date();

    date.setDate(date.getDate() + 30);
    return {
      year: String(date.getFullYear()),
      month: date.toLocaleString("en-US", {
        month: "long"
      }).toUpperCase(),
      monthNumber: String(date.getMonth() + 1).padStart(2, "0"),
      day: String(date.getDate())
    };
  }

  private async getMaterialDateValue(
    locator: Locator
  ): Promise<string> {

    const value = await locator.inputValue()
      .catch(() => "");

    if (value) {
      return value;
    }
    const attributes =
      await locator.evaluate((el) => {
        return {
          placeholder: el.getAttribute("placeholder") || "",
          aria: el.getAttribute("aria-label") || "",
          value: (el as HTMLInputElement).value || ""
        };

      });

    const context =
      `${attributes.placeholder}
     ${attributes.aria}
     ${attributes.value}`
        .toLowerCase();

    if (
      context.includes("dd/mm") ||
      context.includes("dd-mm")
    ) {
      const target = this.getDefaultDate();

      return `${target.day}/${target.monthNumber}/${target.year}`;
    }

    if (
      context.includes("mm/dd") ||
      context.includes("mm-dd")
    ) {
      const target = this.getDefaultDate();
      return `${target.day}/${target.monthNumber}/${target.year}`;
    }

    const target = this.getDefaultDate();
    return `${target.day}/${target.monthNumber}/${target.year}`;
  }
  async handle(meta: ElementMetadata, _container: Locator): Promise<void> {
    const {
      locator,
      formControlName,
      labelText,
      type
    } = meta;
    const fieldName = formControlName || labelText;
    if (!(await this.isInteractable(locator))) {
      const enabled =
        await this.dependencyResolver.waitUntilEnabled(locator);
      if (!enabled) {
        this.logger.warn(
          "DATE",
          `Disabled — skip: ${fieldName}`
        );
        return;
      }
    }
    await this.safeScroll(locator);
    if (
      type === "date" ||
      type === "datetime-local" ||
      type === "month"
    ) {

     const value = this.defaultIsoDate(type);
      await locator.fill(value);
      await locator.press("Tab")
        .catch(() => undefined);
      await this.validationSync.synchronize(locator);
      this.logger.success(
        "DATE",
        `Native date set → ${value} (${fieldName})`
      );
      return;
    }
    if (
      await this.tryMaterialDatepicker(
        locator,
        fieldName
      )
    ) {
      return;
    }
    if (
      await this.tryPrimeCalendar(
        locator,
        fieldName
      )
    ) {
      return;
    }
    const fallback = await this.getMaterialDateValue(locator);

    await locator.click({
      force: true
    });

    await locator.fill(fallback);
    await locator.press("Tab")
      .catch(() => undefined);
    await this.validationSync.synchronize(locator);
    await locator.press("Tab")
      .catch(() => undefined);
    await this.validationSync.synchronize(locator);
    this.logger.success(
      "DATE",
      `Fallback typed → ${fallback} (${fieldName})`
    );

  }

  private defaultIsoDate(type: string): string {
    const date = this.getDefaultDate();
    if (type === "month") {
      return `${date.year}-${date.monthNumber}`;
    }
    if (type === "datetime-local") {
      return `${date.year}-${date.monthNumber}-${date.day}T10:00`;
    }

   return `${date.year}-${date.monthNumber}-${date.day}`;
  }

  private async tryMaterialDatepicker(
    locator: Locator,
    label: string
  ): Promise<boolean> {

    try {

      const target = this.getDefaultDate();

      const toggle = locator
        .locator(
          "xpath=ancestor::mat-form-field[1]"
        )
        .locator(
          "button.mat-datepicker-toggle-button," +
          "button.mat-datepicker-toggle," +
          "button[aria-label*='Open calendar']"
        )
        .first();

      if (await toggle.count()) {
        await toggle.click({ force: true });
      }
      else {
        await locator.click({ force: true });
      }

      const calendar = this.page.locator(
        ".mat-datepicker-content, .mat-calendar, .mat-mdc-calendar"
      ).last();

      await calendar.waitFor({
        state: "visible",
        timeout: 8000
      });

      const periodButton = calendar.locator(
        ".mat-calendar-period-button"
      ).first();

      if (await periodButton.count()) {

        await periodButton.click({
          force: true
        });

        await this.page.waitForTimeout(500);

        const yearLocator =
          this.page.locator(
            `.mat-calendar-body-cell-content:text-is("${target.year}")`
          );

        if (await yearLocator.count()) {

          await yearLocator.first()
            .click({
              force: true
            });

        }

        await this.page.waitForTimeout(500);

        const monthLocator =
          this.page.locator(
            `.mat-calendar-body-cell-content:text-is("${target.month.substring(0, 3)}")`
          );

        if (await monthLocator.count()) {

          await monthLocator.first()
            .click({
              force: true
            });

        }

        await this.page.waitForTimeout(500);

      }

      const dayLocator =
        calendar.locator(
          `.mat-calendar-body-cell-content:text-is("${target.day}")`
        )
          .filter({
            has: calendar.locator(
              ".mat-calendar-body-cell:not(.mat-calendar-body-disabled)"
            )
          })
          .first();

      if (await dayLocator.count() === 0) {

        throw new Error(
          `Date not available ${target.day}-${target.month}-${target.year}`
        );

      }

      await dayLocator.click({
        force: true
      });

      await locator.press("Tab")
        .catch(() => undefined);

      await this.validationSync.synchronize(locator);

      this.logger.success(
        "DATE",
        `Material calendar selected → ${target.day}-${target.month}-${target.year} (${label})`
      );

      return true;

    }
    catch (error) {

      this.logger.warn(
        "DATE",
        `Material calendar failed → ${(error as Error).message}`
      );

      await this.page.keyboard.press("Escape")
        .catch(() => undefined);

      return false;

    }

  }

  private async tryPrimeCalendar(
    locator: Locator,
    label: string
  ): Promise<boolean> {

    try {

      const trigger =
        locator.locator(
          ".p-datepicker-trigger"
        )
          .first();

      if (await trigger.count())
        await trigger.click({
          force: true
        });
      else
        await locator.click({
          force: true
        });

      const panel =
        this.page.locator(
          ".p-datepicker"
        )
          .last();

      await panel.waitFor({
        state: "visible",
        timeout: 5000
      });

      const target = this.getDefaultDate();

      const day =
        panel.locator(
          `td:not(.p-datepicker-other-month) span:text-is("${target.day}")`
        )
          .first();

      await day.click({
        force: true
      });

      await this.validationSync.synchronize(locator);

      this.logger.success(
        "DATE",
        `Prime calendar → 22/07/2026 (${label})`
      );

      return true;

    }
    catch (error) {

      return false;

    }

  }

}

class UploadHandler extends BaseHandler {
  canHandle(meta: ElementMetadata): boolean {
    return meta.controlType === ControlType.FILE;
  }

  async handle(meta: ElementMetadata, _container: Locator): Promise<void> {
    const { locator, formControlName, labelText } = meta;

    try {
      let fileInput = locator;
      if ((await locator.getAttribute("type")) !== "file") {
        const nested = locator.locator('input[type="file"]');
        if ((await nested.count()) > 0) {
          fileInput = nested.first();
        }
      }

      await fileInput.setInputFiles({
        name: "sample_document.pdf",
        mimeType: "application/pdf",
        buffer: GENERIC_PDF_BUFFER,
      });

      await fileInput.evaluate((el: HTMLInputElement) => {
        el.dispatchEvent(new Event("change", { bubbles: true }));
        el.dispatchEvent(new Event("input", { bubbles: true }));
      });

      this.logger.success(
        "UPLOAD",
        `File attached (native) → ${formControlName || labelText}`
      );
    } catch (err) {
      this.logger.warn(
        "UPLOAD",
        `Native upload failed: ${(err as Error).message}`
      );
    }
  }
}

class FileUploadProcessor {
  constructor(private page: Page, private logger: FormLogger) { }

  async process(container: Locator): Promise<void> {
    const nativeInputs = container.locator('input[type="file"]');
    const nativeCount = await nativeInputs.count();
    for (let i = 0; i < nativeCount; i++) {
      try {
        const input = nativeInputs.nth(i);
        if (!(await input.isEnabled().catch(() => false))) {
          this.logger.warn(
            "UPLOAD",
            `File input disabled skip #${i + 1}`
          );
          continue;
        }
        await input.setInputFiles({
          name: "sample_document.pdf",
          mimeType: "application/pdf",
          buffer: GENERIC_PDF_BUFFER,
        });
        await input.evaluate((el: HTMLInputElement) => {
          el.dispatchEvent(new Event("change", { bubbles: true }));
          el.dispatchEvent(new Event("input", { bubbles: true }));
        });
        this.logger.success(
          "UPLOAD",
          `Native file input #${i + 1} → sample_document.pdf`
        );
      } catch (err) {
        this.logger.warn(
          "UPLOAD",
          `Native #${i + 1} failed: ${(err as Error).message}`
        );
      }
    }

    const primeUploads = container.locator("p-fileupload");
    const primeCount = await primeUploads.count();
    for (let i = 0; i < primeCount; i++) {
      try {
        const component = primeUploads.nth(i);
        const hidden = component.locator('input[type="file"]');
        if ((await hidden.count()) > 0) {
          await hidden.first().setInputFiles({
            name: "sample_document.pdf",
            mimeType: "application/pdf",
            buffer: GENERIC_PDF_BUFFER,
          });
          this.logger.success(
            "UPLOAD",
            `PrimeNG p-fileupload #${i + 1} → sample_document.pdf`
          );
        }
      } catch (err) {
        this.logger.warn(
          "UPLOAD",
          `PrimeNG #${i + 1} failed: ${(err as Error).message}`
        );
      }
    }
  }
}

class SubmitHandler extends BaseHandler {
  canHandle(_meta: ElementMetadata): boolean {
    return false;
  }

  async handle(_meta: ElementMetadata, _container: Locator): Promise<void> {
    // not used
  }

  async submit(container: Locator): Promise<void> {
    this.logger.info(
      "SUBMIT",
      "Locating submit / save / next / update / e-sign button..."
    );

    const selectors = [

      'button:visible:has-text("Next")',
      'button:visible:has-text("Save")',
      'button:visible:has-text("Submit")',
      'button:visible:has-text("Continue")',
      'button[type="submit"]:visible'

    ]
    for (const sel of selectors) {
      const btn = container.locator(sel).first();
      const count = await btn.count();
      if (count === 0) continue;
      if (!(await btn.isVisible().catch(() => false))) continue;

      let enabled = await btn.isEnabled().catch(() => false);
      if (!enabled) {
        this.logger.warn(
          "SUBMIT",
          `Button "${sel}" disabled — waiting for validation...`
        );
        await this.page.waitForTimeout(900);
        enabled = await btn.isEnabled().catch(() => false);
      }

      if (!enabled) {
        this.logger.warn("SUBMIT", `Button still disabled: ${sel}`);
        continue;
      }

      await btn.scrollIntoViewIfNeeded().catch(() => undefined);
      await btn.click({ force: true });
      this.logger.success("SUBMIT", `Clicked: ${sel}`);

      await this.page.waitForLoadState("networkidle").catch(() => undefined);
      await this.page.waitForTimeout(800);
      return;
    }

    this.logger.warn("SUBMIT", "No suitable enabled submit button found.");
  }
}

class ElementDiscovery {
  private static readonly SELECTOR = [
    "input",
    "select",
    "textarea",
    "mat-select",
    "p-dropdown",
    "p-multiselect",
    "mat-checkbox",
    "mat-radio-button",
    "mat-slide-toggle",
    "p-calendar",
    "p-autocomplete",
    "p-fileupload",
    '[role="textbox"]',
    '[role="combobox"]',
    '[role="checkbox"]',
    '[role="radio"]',
    '[contenteditable="true"]',
  ].join(", ");

  async discover(container: Locator): Promise<Locator[]> {
    const all = await container.locator(ElementDiscovery.SELECTOR).all();
    const visible: Locator[] = [];
    for (const loc of all) {
      try {
        if (await loc.isVisible().catch(() => false)) {
          visible.push(loc);
        }
      } catch {
        // skip detached
      }
    }
    return visible;
  }
}

export class UniversalFormEngine {
  private options: Required<
    Omit<EngineOptions, "rootSelector" | "valueGenerator" | "logger">
  > & {
    rootSelector?: string;
    valueGenerator?: (meta: ElementMetadata) => string | null;
  };
  private logger: FormLogger;
  private valueGenerator: ValueGenerator;
  private classifier: ElementClassifier;
  private metadataBuilder: MetadataBuilder;
  private discovery: ElementDiscovery;

  private dependencyResolver!: DependencyResolver;
  private validationSync!: AngularValidationSync;
  private handlers!: BaseHandler[];
  private submitHandler!: SubmitHandler;
  private fileProcessor!: FileUploadProcessor;

  constructor(options: EngineOptions = {}) {
    this.options = {
      ...DEFAULT_OPTIONS,
      ...options,
    };
    this.logger = options.logger ?? new ConsoleFormLogger();
    this.valueGenerator = new ValueGenerator(options.valueGenerator);
    this.classifier = new ElementClassifier();
    this.metadataBuilder = new MetadataBuilder(this.classifier);
    this.discovery = new ElementDiscovery();
  }

  public async processForm(page: Page, rootSelector?: string): Promise<void> {
    this.logger.info("ENGINE", "=================================================");
    this.logger.info("ENGINE", "  UNIVERSAL ENTERPRISE FORM ENGINE — STARTING   ");
    this.logger.info("ENGINE", "=================================================");

    this.setupDialogHandlers(page);
    this.wireCollaborators(page);

    const maxSteps = this.options.maxSteps ?? 8;
    let step = 0;

    while (step < maxSteps) {
      step++;
      this.logger.info("ENGINE", `─── Form step ${step}/${maxSteps} ───`);

      const container = await this.resolveContainer(
        page,
        rootSelector ?? this.options.rootSelector
      );

      const elements = await this.discovery.discover(container);
      this.logger.info(
        "ENGINE",
        `Discovered ${elements.length} visible interactive elements.`
      );

      if (elements.length === 0) {
        this.logger.info("ENGINE", "No interactive elements left — stopping.");
        break;
      }

      const handledRadioGroups = await this.selectOneRadioPerGroup(
        elements,
        container
      );

      const processedLocators: Locator[] = [];
      for (const el of elements) {
        try {
          const meta = await this.metadataBuilder.build(el);
          if (!meta) continue;

          if (meta.controlType === ControlType.UNKNOWN) {
            this.logger.info(
              "ENGINE",
              `Unknown control skipped: ${meta.tagName} ${meta.formControlName || meta.id}`
            );
            continue;
          }

          if (meta.controlType === ControlType.FILE) continue;

          if (meta.controlType === ControlType.RADIO) {
            const key = (
              meta.formControlName ||
              meta.name ||
              meta.id ||
              meta.labelText
            ).toLowerCase();
            if (handledRadioGroups.has(key)) continue;
          }

          const handler = this.handlers.find((h) => h.canHandle(meta));
          if (!handler) {
            this.logger.warn(
              "ENGINE",
              `No handler for ${meta.controlType}: ${meta.formControlName || meta.labelText}`
            );
            continue;
          }

          await handler.handle(meta, container);
          processedLocators.push(meta.locator);
        } catch (err) {
          this.logger.error(
            "ENGINE",
            `Element processing error: ${(err as Error).message}`
          );
        }
      }

      await this.secondPassDependents(container);

      await this.fileProcessor.process(container);

      await this.validationSync.synchronizeAll(processedLocators);

      if (this.options.autoSubmit) {
        await this.submitHandler.submit(container);
      }

      const previousUrl = page.url();
      try {
        await page.waitForLoadState("networkidle", { timeout: 20_000 });
        await page.waitForTimeout(1500);
      } catch {
        // continue
      }

      const currentUrl = page.url();
      const stillHasFields = await this.hasFillableFields(container);

      if (!stillHasFields && currentUrl === previousUrl) {
        this.logger.success(
          "ENGINE",
          "No further fillable fields and no navigation — finished."
        );
        break;
      }

      if (currentUrl !== previousUrl) {
        this.logger.info(
          "ENGINE",
          `Navigated to new page: ${currentUrl} — continuing to next form.`
        );
      } else if (stillHasFields) {
        this.logger.info(
          "ENGINE",
          "New / remaining fields detected on same page — continuing."
        );
      }
    }

    this.logger.success("SUCCESS", "Multi-step form processing completed.");
  }

  private wireCollaborators(page: Page): void {
    this.dependencyResolver = new DependencyResolver(
      page,
      this.options,
      this.logger
    );
    this.validationSync = new AngularValidationSync(page, this.logger);
    this.fileProcessor = new FileUploadProcessor(page, this.logger);

    const common = [
      page,
      this.options,
      this.logger,
      this.dependencyResolver,
      this.validationSync,
      this.valueGenerator,
    ] as const;

    this.handlers = [
      new InputHandler(...common),
      new DropdownHandler(...common),
      new RadioHandler(...common),
      new CheckboxHandler(...common),
      new SlideToggleHandler(...common),
      new DateHandler(...common),
      new AutocompleteHandler(...common),
      new UploadHandler(...common),
    ];

    this.submitHandler = new SubmitHandler(...common);
  }

  private setupDialogHandlers(page: Page): void {
    page.on("dialog", async (dialog) => {
      this.logger.warn("DIALOG", `Dismissed during automated form processing: "${dialog.message()}"`);
      await dialog.dismiss().catch(() => undefined);
    });
  }

  private async resolveContainer(
    page: Page,
    rootSelector?: string
  ): Promise<Locator> {
    if (rootSelector) {
      const scoped = page.locator(rootSelector).first();
      if ((await scoped.count()) > 0) return scoped;
    }
    const form = page.locator("form").first();
    if ((await form.count()) > 0) return form;
    return page.locator("body");
  }

  private async selectOneRadioPerGroup(
    elements: Locator[],
    container: Locator
  ): Promise<Set<string>> {
    const handled = new Set<string>();
    const radioMetas: ElementMetadata[] = [];

    for (const el of elements) {
      const meta = await this.metadataBuilder.build(el);
      if (meta?.controlType === ControlType.RADIO) {
        radioMetas.push(meta);
      }
    }

    const groups = new Map<string, ElementMetadata[]>();
    for (const m of radioMetas) {
      const key = (
        m.formControlName ||
        m.name ||
        m.id ||
        "radio-group"
      ).toLowerCase();
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key)!.push(m);
    }

    for (const [key, radios] of groups) {
      const preferred =
        radios.find((r) =>
          /individual|yes|active|owner|self|male|female|primary/i.test(
            r.labelText + " " + r.rawContext
          )
        ) || radios[0];

      if (preferred) {
        const handler = this.handlers.find((h) => h.canHandle(preferred));
        if (handler) {
          await handler.handle(preferred, container);
          handled.add(key);
        }
      }
    }

    return handled;
  }

  private async secondPassDependents(container: Locator): Promise<void> {
    this.logger.info(
      "ENGINE",
      "Second pass — filling newly enabled dependent controls..."
    );

    const dependentSelectors = [
      '[formcontrolname="stateId" i]',
      '[formcontrolname="state" i]',
      '[formcontrolname="districtId" i]',
      '[formcontrolname="district" i]',
      '[formcontrolname="city" i]',
      '[formcontrolname="cityId" i]',
      '[formcontrolname="mobileNo" i]',
      '[formcontrolname="mobile" i]',
      '[formcontrolname="emailId" i]',
      '[formcontrolname="email" i]',
      'mat-select[formcontrolname="stateId" i]',
      'mat-select[formcontrolname="districtId" i]',
      'mat-select[formcontrolname="city" i]',
      'p-dropdown[formcontrolname="stateId" i]',
      'p-dropdown[formcontrolname="districtId" i]',
      'p-dropdown[formcontrolname="city" i]',
    ];

    for (const sel of dependentSelectors) {
      try {
        const locs = container.locator(sel);
        const count = await locs.count();
        for (let i = 0; i < count; i++) {
          const loc = locs.nth(i);
          if (!(await loc.isVisible().catch(() => false))) continue;
          if (!(await loc.isEnabled().catch(() => false))) continue;

          const meta = await this.metadataBuilder.build(loc);
          if (!meta || meta.controlType === ControlType.UNKNOWN) continue;

          const handler = this.handlers.find((h) => h.canHandle(meta));
          if (handler) {
            await handler.handle(meta, container);
          }
        }
      } catch (err) {
        this.logger.warn(
          "ENGINE",
          `Second-pass error on ${sel}: ${(err as Error).message}`
        );
      }
    }
  }

  private async hasFillableFields(container: Locator): Promise<boolean> {

    const fields = container.locator(
      'input:not([type="hidden"]), select, textarea, mat-select, p-dropdown'
    );

    const count = await fields.count();

    for (let i = 0; i < count; i++) {

      const field = fields.nth(i);

      if (
        await field.isVisible().catch(() => false) &&
        await field.isEnabled().catch(() => false)
      ) {
        return true;
      }

    }

    return false;

  }
}

export async function fillUniversalForm(
  page: Page,
  options?: EngineOptions
): Promise<void> {
  const engine = new UniversalFormEngine(options);
  await engine.processForm(page, options?.rootSelector);
}