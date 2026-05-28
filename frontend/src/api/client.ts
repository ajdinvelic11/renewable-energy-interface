export class ApiError extends Error {
  status?: number;
  details?: unknown;

  constructor(message: string, status?: number, details?: unknown) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.details = details;
  }
}

const configuredBaseUrl = import.meta.env.VITE_API_BASE_URL || "http://localhost:8000";
export const API_BASE_URL = configuredBaseUrl.replace(/\/$/, "");

export async function request<T>(path: string, options: RequestInit = {}): Promise<T> {
  const headers = new Headers(options.headers);
  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers,
      credentials: options.credentials ?? "include",
    });
  } catch (error) {
    throw new ApiError("Backend is not reachable. Check the API URL and network connection.", undefined, error);
  }

  if (!response.ok) {
    const payload = await response.json().catch(() => null);
    const message =
      payload?.detail && typeof payload.detail === "string"
        ? payload.detail
        : payload?.message || `Request failed with status ${response.status}.`;
    throw new ApiError(message, response.status, payload);
  }

  return (await response.json()) as T;
}
