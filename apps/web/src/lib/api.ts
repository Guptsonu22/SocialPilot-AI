export const API_BASE_URL =
  process.env.NEXT_PUBLIC_API_URL || 'http://localhost:4000/api/v1';

export const WORKSPACE_STORAGE_KEY = 'sp_active_workspace_id';

export class ApiRequestError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

export function getActiveWorkspaceId(): string | null {
  if (typeof window === 'undefined') return null;
  return window.localStorage.getItem(WORKSPACE_STORAGE_KEY);
}

export function setActiveWorkspaceId(workspaceId: string | null): void {
  if (typeof window === 'undefined') return;
  if (workspaceId) {
    window.localStorage.setItem(WORKSPACE_STORAGE_KEY, workspaceId);
  } else {
    window.localStorage.removeItem(WORKSPACE_STORAGE_KEY);
  }
}

export async function apiFetch<T>(
  path: string,
  options: RequestInit & { workspaceId?: string | null } = {},
): Promise<T> {
  const { workspaceId, headers, ...rest } = options;
  const activeWs = workspaceId !== undefined ? workspaceId : getActiveWorkspaceId();

  const mergedHeaders: Record<string, string> = {
    ...(rest.body ? { 'Content-Type': 'application/json' } : {}),
    ...(activeWs ? { 'X-Workspace-Id': activeWs } : {}),
    ...(headers as Record<string, string> | undefined),
  };

  const res = await fetch(`${API_BASE_URL}${path}`, {
    ...rest,
    headers: mergedHeaders,
    credentials: 'include',
  });

  const payload = await res.json().catch(() => null);

  if (!res.ok) {
    const errMsg =
      payload?.error?.message ||
      payload?.message ||
      `Request failed with status ${res.status}`;
    const errCode = payload?.error?.code || 'API_ERROR';
    throw new ApiRequestError(res.status, errCode, errMsg, payload?.error?.details);
  }

  return payload.data as T;
}

export function getErrorMessage(err: unknown): string {
  if (err instanceof ApiRequestError) return err.message;
  if (err instanceof Error) return err.message;
  return 'An unexpected error occurred';
}
