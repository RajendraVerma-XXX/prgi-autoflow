export const PRGI_SELECTORS = Object.freeze({
  body: "body",
  formControl: (name: string) => `[formcontrolname="${name.replace(/["\\\\]/g, "\\\\$&")}"]`,
  visibleTextInputs: 'input:visible:not([type="file"]):not([type="hidden"]):not([type="radio"]):not([type="checkbox"]):not([type="submit"]):not([type="button"]), textarea:visible',
  validationErrors: '[aria-invalid="true"], .mat-mdc-form-field-error, .mat-error, .invalid-feedback',
  loadingIndicators: '.p-progress-spinner:visible, mat-spinner:visible, .loading:visible, [aria-busy="true"]:visible',
  visibleDialogs: 'mat-dialog-container:visible, .mat-mdc-dialog-container:visible, p-dialog:visible, .modal.show, [role="dialog"]:visible',
});
