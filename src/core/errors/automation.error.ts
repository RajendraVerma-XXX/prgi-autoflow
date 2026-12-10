export class AutomationError extends Error {
  constructor(
    message: string,
    public readonly code: string,
    public readonly workflow?: string,
    options?: ErrorOptions,
  ) {
    super(message, options);
    this.name = "AutomationError";
  }
}
