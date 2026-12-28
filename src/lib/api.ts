import { cookieValue } from "./cookies";

export type SetupStage = "token" | "owner" | "tenant" | "workspace" | "complete";
export type Options = { bootstrap_required: boolean; oidc: boolean; setup_stage: SetupStage; setup_tenant_id: string };
export type Tenant = { id: string; name: string; role: string };
export type Me = { id: string; local: boolean; email?: string };
export type Workspace = { id: string; name: string; state: string };

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: string[];
  constructor(status: number, code = "", details: string[] = []) {
    super(String(status));
    this.name = "ApiError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}
export function csrf(): string {
  return cookieValue(document.cookie, "__Host-flenoq-csrf");
}
export async function api<T>(path: string, method = "GET", body?: unknown, extraHeaders?: Record<string, string>): Promise<T> {
  const response = await fetch(path, {
    method, credentials: "same-origin",
    headers: { ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
      ...(method !== "GET" ? { "X-CSRF-Token": csrf() } : {}), ...extraHeaders },
    body: body === undefined ? undefined : JSON.stringify(body),
    redirect: "error",
  });
  if (!response.ok) {
    const text = await response.text();
    let code = "";
    let details: string[] = [];
    try {
      const data = JSON.parse(text) as { code?: unknown; errors?: unknown };
      if (typeof data?.code === "string") code = data.code;
      if (Array.isArray(data?.errors)) details = data.errors.filter((item): item is string => typeof item === "string");
    } catch { /* plain-text errors keep an empty code */ }
    throw new ApiError(response.status, code, details);
  }
  if (response.status === 204) return undefined as T;
  const text = await response.text();
  return (text ? JSON.parse(text) : undefined) as T;
}
