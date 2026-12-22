import { API_BASE_URL } from '../config/api';

export interface EmployeeSession {
  username: string;
  authenticated: boolean;
  expiresAt: string;
}

export interface DashboardStats {
  totalBuyerRegistrations: number;
  totalSellerRegistrations: number;
  totalRegistrations: number;
  recentBuyerRegistrations: number;
  recentSellerRegistrations: number;
  recentWindowDays: number;
  pendingGoogleSheetsSyncs: number;
  failedGoogleSheetsSyncs: number;
  syncedGoogleSheetsSyncs: number;
}

export type ExcelExportKind = 'buyers' | 'sellers' | 'all';

export class EmployeeApiError extends Error {
  statusCode?: number;
  isUnauthorized: boolean;

  constructor(message: string, statusCode?: number) {
    super(message);
    this.name = 'EmployeeApiError';
    this.statusCode = statusCode;
    this.isUnauthorized = statusCode === 401;
  }
}

async function parseErrorDetail(
  response: Response,
  fallback: string,
): Promise<string> {
  try {
    const body = (await response.json()) as { detail?: unknown };
    if (typeof body?.detail === 'string' && body.detail.trim()) {
      return body.detail;
    }
  } catch {
    // Ignore non-JSON error bodies
  }
  return fallback;
}

async function employeeFetch(
  path: string,
  init: RequestInit = {},
): Promise<Response> {
  try {
    return await fetch(`${API_BASE_URL}${path}`, {
      ...init,
      credentials: 'include',
    });
  } catch {
    throw new EmployeeApiError(
      'Unable to reach the Green Permits server. Ensure the backend is running and try again.',
    );
  }
}

export async function loginEmployee(
  username: string,
  password: string,
): Promise<EmployeeSession> {
  const response = await employeeFetch('/api/employee/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ username, password }),
  });

  if (!response.ok) {
    const detail = await parseErrorDetail(
      response,
      response.status === 401
        ? 'Invalid username or password.'
        : 'Unable to sign in right now. Please try again.',
    );
    throw new EmployeeApiError(detail, response.status);
  }

  return (await response.json()) as EmployeeSession;
}

export async function logoutEmployee(): Promise<void> {
  try {
    await employeeFetch('/api/employee/logout', { method: 'POST' });
  } catch {
    // Clearing UI session proceeds even if server is unreachable
  }
}

export async function getEmployeeSession(): Promise<EmployeeSession> {
  const response = await employeeFetch('/api/employee/me', { method: 'GET' });
  if (!response.ok) {
    const detail = await parseErrorDetail(
      response,
      'Your session has expired. Please log in again.',
    );
    throw new EmployeeApiError(detail, response.status);
  }
  return (await response.json()) as EmployeeSession;
}

export async function getEmployeeDashboard(): Promise<DashboardStats> {
  const response = await employeeFetch('/api/employee/dashboard', {
    method: 'GET',
  });
  if (!response.ok) {
    const detail = await parseErrorDetail(
      response,
      response.status === 401
        ? 'Your session has expired. Please log in again.'
        : 'Unable to load registration statistics.',
    );
    throw new EmployeeApiError(detail, response.status);
  }
  return (await response.json()) as DashboardStats;
}

function extractFilename(
  contentDisposition: string | null,
  fallback: string,
): string {
  if (!contentDisposition) return fallback;
  const match = /filename="?([^";]+)"?/i.exec(contentDisposition);
  return match?.[1]?.trim() || fallback;
}

const DEFAULT_EXPORT_FILENAMES: Record<ExcelExportKind, string> = {
  buyers: 'green-permits-buyers.xlsx',
  sellers: 'green-permits-sellers.xlsx',
  all: 'green-permits-all-registrations.xlsx',
};

export async function downloadEmployeeExport(
  kind: ExcelExportKind,
): Promise<void> {
  const response = await employeeFetch(`/api/employee/exports/${kind}.xlsx`, {
    method: 'GET',
  });

  if (!response.ok) {
    const detail = await parseErrorDetail(
      response,
      response.status === 401
        ? 'Your session has expired. Please log in again.'
        : 'Failed to generate Excel export. Please try again.',
    );
    throw new EmployeeApiError(detail, response.status);
  }

  const blob = await response.blob();
  const filename = extractFilename(
    response.headers.get('Content-Disposition'),
    DEFAULT_EXPORT_FILENAMES[kind],
  );

  const objectUrl = URL.createObjectURL(blob);
  try {
    const link = document.createElement('a');
    link.href = objectUrl;
    link.download = filename;
    document.body.appendChild(link);
    link.click();
    link.remove();
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
