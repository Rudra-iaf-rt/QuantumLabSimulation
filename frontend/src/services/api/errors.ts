import axios from "axios";

/** Normalised error produced by every API call in the application. */
export class ApiError extends Error {
  readonly status: number | null;
  readonly errorType: string;
  readonly isNetworkError: boolean;
  readonly isTimeout: boolean;
  readonly details: string[];

  constructor(init: {
    message: string;
    status?: number | null;
    errorType?: string;
    isNetworkError?: boolean;
    isTimeout?: boolean;
    details?: string[];
  }) {
    super(init.message);
    this.name = "ApiError";
    this.status = init.status ?? null;
    this.errorType = init.errorType ?? "client_error";
    this.isNetworkError = init.isNetworkError ?? false;
    this.isTimeout = init.isTimeout ?? false;
    this.details = init.details ?? [];
  }
}

interface PydanticIssue {
  loc?: unknown;
  msg?: string;
  type?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function formatLocation(loc: unknown): string {
  if (!Array.isArray(loc)) return "";
  return loc
    .filter((part) => part !== "body" && part !== "query" && part !== "path")
    .map((part) => String(part))
    .join(".");
}

function describePayload(payload: unknown): {
  message: string | null;
  errorType: string | null;
  details: string[];
} {
  if (typeof payload === "string" && payload.trim().length > 0) {
    const trimmed = payload.trim();
    if (trimmed.startsWith("<")) {
      return {
        message: "The server returned an HTML error page instead of JSON.",
        errorType: "invalid_response",
        details: [],
      };
    }
    return { message: trimmed, errorType: null, details: [] };
  }

  if (!isRecord(payload)) {
    return { message: null, errorType: null, details: [] };
  }

  const rawDetail = payload.detail;

  if (Array.isArray(rawDetail)) {
    const issues = rawDetail.filter(isRecord) as PydanticIssue[];
    const details = issues.map((issue) => {
      const location = formatLocation(issue.loc);
      const message = issue.msg ?? "Invalid value";
      return location ? `${location}: ${message}` : message;
    });
    return {
      message:
        details.length > 0
          ? `Request validation failed (${details.length} issue${
              details.length === 1 ? "" : "s"
            }).`
          : "Request validation failed.",
      errorType:
        typeof payload.error_type === "string"
          ? payload.error_type
          : "validation_error",
      details,
    };
  }

  if (typeof rawDetail === "string") {
    return {
      message: rawDetail,
      errorType:
        typeof payload.error_type === "string" ? payload.error_type : null,
      details: [],
    };
  }

  if (typeof payload.message === "string") {
    return {
      message: payload.message,
      errorType:
        typeof payload.error_type === "string" ? payload.error_type : null,
      details: [],
    };
  }

  return { message: null, errorType: null, details: [] };
}

const STATUS_FALLBACK: Record<number, string> = {
  400: "The request was rejected by the server.",
  401: "Authentication is required.",
  403: "The request is not permitted.",
  404: "The requested resource was not found.",
  408: "The server timed out while handling the request.",
  413: "The request payload is too large.",
  422: "The server rejected the circuit definition.",
  429: "Too many requests. Wait before retrying.",
  500: "The simulation engine raised an internal error.",
  502: "The API gateway returned an invalid response.",
  503: "The backend service is unavailable.",
  504: "The backend did not respond in time.",
};

/** Convert any thrown value into an {@link ApiError} with a readable message. */
export function toApiError(error: unknown): ApiError {
  if (error instanceof ApiError) return error;

  if (axios.isAxiosError(error)) {
    const response = error.response;
    const status = response?.status ?? null;

    if (error.code === "ECONNABORTED" || error.code === "ETIMEDOUT") {
      return new ApiError({
        message: "The request timed out before the backend responded.",
        status,
        errorType: "timeout",
        isTimeout: true,
      });
    }

    if (!response) {
      return new ApiError({
        message:
          "Cannot reach the simulator API. Confirm the backend is running and the base URL is correct.",
        status: null,
        errorType: "connection_error",
        isNetworkError: true,
      });
    }

    const described = describePayload(response.data);
    return new ApiError({
      message:
        described.message ??
        (status !== null ? STATUS_FALLBACK[status] : undefined) ??
        `The request failed with HTTP ${status ?? "unknown"}.`,
      status,
      errorType: described.errorType ?? "http_error",
      details: described.details,
    });
  }

  if (error instanceof Error) {
    return new ApiError({
      message: error.message || "An unexpected client error occurred.",
      errorType: "client_error",
    });
  }

  return new ApiError({
    message: "An unexpected error occurred.",
    errorType: "unknown_error",
  });
}

/** Compact single-line rendering for console rows. */
export function formatApiError(error: ApiError): string {
  const status = error.status === null ? "" : `HTTP ${error.status} · `;
  const type = error.errorType ? `${error.errorType} · ` : "";
  return `${status}${type}${error.message}`;
}
