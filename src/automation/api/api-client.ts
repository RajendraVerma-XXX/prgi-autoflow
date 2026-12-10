import axios, {
  AxiosError,
  type AxiosInstance,
  type AxiosRequestConfig,
  type AxiosResponse,
  type Method,
} from "axios";
import { randomUUID } from "node:crypto";

export interface ApiRetryPolicy {
  attempts?: number;
  baseDelayMs?: number;
  maxDelayMs?: number;
  retryableStatuses?: number[];
  retryableMethods?: Method[];
}

export interface ApiClientOptions {
  baseURL: string;
  timeout?: number;
  token?: string;
  headers?: Record<string, string>;
  retry?: ApiRetryPolicy;
}

export interface ApiErrorDetails {
  status?: number;
  method?: string;
  url?: string;
  correlationId?: string;
  responseBody?: unknown;
  code?: string;
}

export class ApiClientError extends Error {
  readonly details: ApiErrorDetails;

  constructor(message: string, details: ApiErrorDetails = {}) {
    super(message);
    this.name = "ApiClientError";
    this.details = details;
  }
}

const DEFAULT_RETRY_POLICY: Required<ApiRetryPolicy> = {
  attempts: 2,
  baseDelayMs: 300,
  maxDelayMs: 2_000,
  retryableStatuses: [408, 425, 429, 500, 502, 503, 504],
  retryableMethods: ["GET", "HEAD", "OPTIONS", "PUT", "DELETE"],
};

function normalizeOptions(
  options: string | ApiClientOptions,
  timeout: number,
  token?: string,
): ApiClientOptions {
  return typeof options === "string"
    ? { baseURL: options, timeout, token }
    : options;
}

function validateBaseUrl(baseURL: string): string {
  let parsed: URL;
  try {
    parsed = new URL(baseURL);
  } catch {
    throw new Error(`API base URL must be an absolute HTTP(S) URL: ${baseURL}`);
  }
  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error("API base URL must use HTTP or HTTPS");
  }
  return parsed.toString().replace(/\/+$/, "");
}

function wait(milliseconds: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, milliseconds));
}

function errorDetails(error: unknown): ApiErrorDetails {
  if (!axios.isAxiosError(error)) return {};
  const axiosError = error as AxiosError;
  const correlationId = axios.AxiosHeaders
    .from(axiosError.config?.headers)
    .get("X-Correlation-ID");
  return {
    status: axiosError.response?.status,
    method: axiosError.config?.method?.toUpperCase(),
    url: axiosError.config?.url,
    correlationId: correlationId ? String(correlationId) : undefined,
    responseBody: axiosError.response?.data,
    code: axiosError.code,
  };
}

export class ApiClient {
  private readonly client: AxiosInstance;
  private readonly retry: Required<ApiRetryPolicy>;

  constructor(
    options: string | ApiClientOptions,
    timeout = 30_000,
    token = process.env.PRGI_API_TOKEN,
  ) {
    const config = normalizeOptions(options, timeout, token);
    const baseURL = validateBaseUrl(config.baseURL);
    const requestToken = config.token ?? token;
    const requestTimeout = config.timeout ?? 30_000;

    if (!Number.isFinite(requestTimeout) || requestTimeout <= 0) {
      throw new Error("API timeout must be a positive number");
    }

    this.retry = {
      ...DEFAULT_RETRY_POLICY,
      ...config.retry,
      retryableStatuses: config.retry?.retryableStatuses ?? DEFAULT_RETRY_POLICY.retryableStatuses,
      retryableMethods: config.retry?.retryableMethods ?? DEFAULT_RETRY_POLICY.retryableMethods,
    };

    if (!Number.isInteger(this.retry.attempts) || this.retry.attempts < 0) {
      throw new Error("API retry attempts must be a non-negative integer");
    }
    if (!Number.isFinite(this.retry.baseDelayMs) || this.retry.baseDelayMs < 0) {
      throw new Error("API retry base delay must be a non-negative number");
    }
    if (!Number.isFinite(this.retry.maxDelayMs) || this.retry.maxDelayMs < 0) {
      throw new Error("API retry maximum delay must be a non-negative number");
    }
    this.retry.retryableMethods = this.retry.retryableMethods.map(
      (method) => method.toUpperCase() as Method,
    );

    this.client = axios.create({
      baseURL,
      timeout: requestTimeout,
      headers: {
        Accept: "application/json",
        "Content-Type": "application/json",
        ...config.headers,
        ...(requestToken ? { Authorization: `Bearer ${requestToken}` } : {}),
      },
    });

    this.client.interceptors.request.use((request) => {
      if (!request.headers.get("X-Correlation-ID")) {
        request.headers.set("X-Correlation-ID", randomUUID());
      }
      return request;
    });
  }

  setBearerToken(token: string): void {
    if (!token.trim()) throw new Error("Bearer token cannot be empty");
    this.client.defaults.headers.common.Authorization = `Bearer ${token}`;
  }

  clearAuthentication(): void {
    delete this.client.defaults.headers.common.Authorization;
  }

  async get<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    return (await this.request<T>({ ...config, method: "GET", url })).data;
  }

  async post<T, B = unknown>(url: string, body: B, config?: AxiosRequestConfig): Promise<T> {
    return (await this.request<T>({ ...config, method: "POST", url, data: body })).data;
  }

  async put<T, B = unknown>(url: string, body: B, config?: AxiosRequestConfig): Promise<T> {
    return (await this.request<T>({ ...config, method: "PUT", url, data: body })).data;
  }

  async patch<T, B = unknown>(url: string, body: B, config?: AxiosRequestConfig): Promise<T> {
    return (await this.request<T>({ ...config, method: "PATCH", url, data: body })).data;
  }

  async delete<T>(url: string, config?: AxiosRequestConfig): Promise<T> {
    return (await this.request<T>({ ...config, method: "DELETE", url })).data;
  }

  async request<T>(config: AxiosRequestConfig): Promise<AxiosResponse<T>> {
    const method = (config.method ?? "GET").toUpperCase() as Method;
    const retryAllowed = this.retry.retryableMethods.includes(method);
    const maxAttempts = retryAllowed ? this.retry.attempts + 1 : 1;
    let lastError: unknown;

    for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
      try {
        return await this.client.request<T>(config);
      } catch (error) {
        lastError = error;
        const status = axios.isAxiosError(error) ? error.response?.status : undefined;
        const retryable = axios.isAxiosError(error)
          ? !error.response || this.retry.retryableStatuses.includes(status ?? 0)
          : false;

        if (!retryAllowed || !retryable || attempt === maxAttempts) break;

        const delay = Math.min(
          this.retry.baseDelayMs * 2 ** (attempt - 1),
          this.retry.maxDelayMs,
        );
        await wait(delay);
      }
    }

    const details = errorDetails(lastError);
    const message = axios.isAxiosError(lastError)
      ? lastError.message
      : lastError instanceof Error
        ? lastError.message
        : "Unknown API request error";

    throw new ApiClientError(`API ${method} ${config.url ?? ""} failed: ${message}`, details);
  }

  async healthCheck(path = "/health"): Promise<boolean> {
    try {
      await this.get(path);
      return true;
    } catch {
      return false;
    }
  }
}
