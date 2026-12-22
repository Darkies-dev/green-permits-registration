import { API_BASE_URL } from '../config/api';
import type { BuyerRegistrationFormData } from '../types/buyerRegistration';
import type { SellerRegistrationFormData } from '../types/sellerRegistration';

export type RegistrationType = 'buyer' | 'seller';

export interface EmployeeSession {
  username: string;
  role: string;
  authenticated: boolean;
  expiresAt: string;
}

export interface DashboardStats {
  totalBuyerRegistrations: number;
  totalSellerRegistrations: number;
  totalRegistrations: number;
  recentBuyerRegistrations: number;
  recentSellerRegistrations: number;
  archivedBuyerRegistrations: number;
  archivedSellerRegistrations: number;
  recentWindowDays: number;
  pendingGoogleSheetsSyncs: number;
  failedGoogleSheetsSyncs: number;
  syncedGoogleSheetsSyncs: number;
}

export interface AdminRegistrationSummary {
  registrationId: string;
  registrationType: RegistrationType;
  status: string;
  submittedAt: string;
  companyName: string;
  contactName: string;
  materialCategories: string[];
  city: string;
  state: string;
  isDeleted: boolean;
  deletedAt: string | null;
  deletedBy: string | null;
  syncStatus: string | null;
  syncOperation: string | null;
}

export interface AdminRegistrationListResponse {
  items: AdminRegistrationSummary[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface AdminBuyerDetail {
  registrationId: string;
  registrationType: 'buyer';
  status: string;
  submittedAt: string;
  isDeleted: boolean;
  deletedAt: string | null;
  deletedBy: string | null;
  syncStatus: string | null;
  companyName: string;
  businessType: BuyerRegistrationFormData['businessType'];
  industrySector: string;
  companyWebsite: string | null;
  contactName: string;
  designation: string | null;
  businessEmail: string;
  phoneNumber: string;
  alternatePhoneNumber: string | null;
  materialCategories: BuyerRegistrationFormData['materialCategories'];
  otherMaterialDetails: string | null;
  materialSpecifications: string;
  requiredQuantity: number;
  unit: 'Tonnes per Month';
  purchaseFrequency: BuyerRegistrationFormData['purchaseFrequency'];
  targetPriceRange: string | null;
  additionalMaterialRequirements: string | null;
  state: string;
  city: string;
  pinCode: string;
  deliveryAddress: string;
  additionalInformation: string | null;
}

export interface AdminSellerDetail {
  registrationId: string;
  registrationType: 'seller';
  status: string;
  submittedAt: string;
  isDeleted: boolean;
  deletedAt: string | null;
  deletedBy: string | null;
  syncStatus: string | null;
  companyName: string;
  businessType: SellerRegistrationFormData['businessType'];
  otherBusinessType: string | null;
  industrySector: string;
  companyWebsite: string | null;
  contactName: string;
  designation: string | null;
  businessEmail: string;
  phoneNumber: string;
  alternatePhoneNumber: string | null;
  materialCategories: SellerRegistrationFormData['materialCategories'];
  otherMaterialDetails: string | null;
  materialSpecifications: string;
  availableQuantity: number;
  unit: 'Tonnes per Month';
  minimumOrderQuantity: number;
  supplyFrequency: SellerRegistrationFormData['supplyFrequency'];
  indicativePrice: string | null;
  certifications: string | null;
  additionalMaterialInfo: string | null;
  state: string;
  city: string;
  pinCode: string;
  facilityAddress: string;
  additionalInformation: string | null;
}

export type AdminRegistrationDetail = AdminBuyerDetail | AdminSellerDetail;

export interface AdminMutationResponse {
  registrationId: string;
  registrationType: RegistrationType;
  action: 'edited' | 'archived' | 'restored';
  isDeleted: boolean;
  syncStatus: string;
  message: string;
}

export interface ReconciliationMismatchItem {
  registrationId: string;
  registrationType: RegistrationType;
  companyName: string;
  contactName: string;
  city: string;
  state: string;
  submittedAt: string;
  syncStatus: string | null;
}

export interface ReconciliationPreviewResponse {
  checkedAt: string;
  activeBuyerCount: number;
  activeSellerCount: number;
  sheetBuyerCount: number;
  sheetSellerCount: number;
  mismatches: ReconciliationMismatchItem[];
}

export interface ReconciliationArchiveResponse {
  archivedIds: string[];
  skippedIds: string[];
  message: string;
}

export type ExcelExportKind = 'buyers' | 'sellers' | 'all';

export class EmployeeApiError extends Error {
  statusCode?: number;
  isUnauthorized: boolean;
  fieldErrors?: Record<string, string>;

  constructor(
    message: string,
    statusCode?: number,
    fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = 'EmployeeApiError';
    this.statusCode = statusCode;
    this.isUnauthorized = statusCode === 401;
    this.fieldErrors = fieldErrors;
  }
}

interface ValidationDetailItem {
  loc?: Array<string | number>;
  msg?: string;
}

async function parseErrorResponse(
  response: Response,
  fallback: string,
): Promise<{ message: string; fieldErrors?: Record<string, string> }> {
  try {
    const body = (await response.json()) as {
      detail?: string | ValidationDetailItem[];
    };
    if (typeof body?.detail === 'string' && body.detail.trim()) {
      return { message: body.detail };
    }
    if (Array.isArray(body?.detail)) {
      const fieldErrors: Record<string, string> = {};
      const messages: string[] = [];
      for (const item of body.detail) {
        if (!item || typeof item.msg !== 'string') continue;
        const cleanMsg = item.msg.replace(/^Value error,\s*/i, '').trim();
        messages.push(cleanMsg);
        if (Array.isArray(item.loc) && item.loc.length > 0) {
          const lastKey = item.loc[item.loc.length - 1];
          if (typeof lastKey === 'string' && lastKey !== 'body') {
            fieldErrors[lastKey] = cleanMsg;
          }
        }
      }
      if (messages.length > 0) {
        return {
          message:
            messages.length === 1
              ? messages[0]
              : 'Some fields could not be validated. Please review the highlighted fields.',
          fieldErrors,
        };
      }
    }
  } catch {
    // Ignore non-JSON error bodies
  }
  return { message: fallback };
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

async function parseJsonOrThrow<T>(
  response: Response,
  fallbackError: string,
): Promise<T> {
  if (!response.ok) {
    const parsed = await parseErrorResponse(
      response,
      response.status === 401
        ? 'Your session has expired. Please log in again.'
        : fallbackError,
    );
    throw new EmployeeApiError(
      parsed.message,
      response.status,
      parsed.fieldErrors,
    );
  }
  return (await response.json()) as T;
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

  return parseJsonOrThrow<EmployeeSession>(
    response,
    response.status === 401
      ? 'Invalid username or password.'
      : 'Unable to sign in right now. Please try again.',
  );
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
  return parseJsonOrThrow<EmployeeSession>(
    response,
    'Your session has expired. Please log in again.',
  );
}

export async function getEmployeeDashboard(): Promise<DashboardStats> {
  const response = await employeeFetch('/api/employee/dashboard', {
    method: 'GET',
  });
  return parseJsonOrThrow<DashboardStats>(
    response,
    'Unable to load registration statistics.',
  );
}

export async function listAdminRegistrations(params: {
  type: RegistrationType;
  search?: string;
  page?: number;
  pageSize?: number;
  archivedOnly?: boolean;
}): Promise<AdminRegistrationListResponse> {
  const query = new URLSearchParams({
    type: params.type,
    page: String(params.page ?? 1),
    page_size: String(params.pageSize ?? 10),
    archived_only: params.archivedOnly ? 'true' : 'false',
    include_archived: params.archivedOnly ? 'true' : 'false',
  });
  if (params.search && params.search.trim()) {
    query.set('search', params.search.trim());
  }

  const response = await employeeFetch(
    `/api/admin/registrations?${query.toString()}`,
    { method: 'GET' },
  );
  return parseJsonOrThrow<AdminRegistrationListResponse>(
    response,
    'Unable to load registrations.',
  );
}

export async function getAdminRegistrationDetail(
  type: RegistrationType,
  registrationId: string,
): Promise<AdminRegistrationDetail> {
  const response = await employeeFetch(
    `/api/admin/registrations/${type}/${encodeURIComponent(registrationId)}`,
    { method: 'GET' },
  );
  return parseJsonOrThrow<AdminRegistrationDetail>(
    response,
    'Unable to load registration details.',
  );
}

export async function updateAdminBuyerRegistration(
  registrationId: string,
  formData: BuyerRegistrationFormData,
): Promise<AdminMutationResponse> {
  const response = await employeeFetch(
    `/api/admin/registrations/buyer/${encodeURIComponent(registrationId)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...formData,
        requiredQuantity: Number(formData.requiredQuantity),
      }),
    },
  );
  return parseJsonOrThrow<AdminMutationResponse>(
    response,
    'Unable to update buyer registration.',
  );
}

export async function updateAdminSellerRegistration(
  registrationId: string,
  formData: SellerRegistrationFormData,
): Promise<AdminMutationResponse> {
  const response = await employeeFetch(
    `/api/admin/registrations/seller/${encodeURIComponent(registrationId)}`,
    {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        ...formData,
        availableQuantity: Number(formData.availableQuantity),
        minimumOrderQuantity: Number(formData.minimumOrderQuantity),
      }),
    },
  );
  return parseJsonOrThrow<AdminMutationResponse>(
    response,
    'Unable to update seller registration.',
  );
}

export async function archiveAdminRegistration(
  type: RegistrationType,
  registrationId: string,
): Promise<AdminMutationResponse> {
  const response = await employeeFetch(
    `/api/admin/registrations/${type}/${encodeURIComponent(registrationId)}`,
    { method: 'DELETE' },
  );
  return parseJsonOrThrow<AdminMutationResponse>(
    response,
    'Unable to archive registration.',
  );
}

export async function restoreAdminRegistration(
  type: RegistrationType,
  registrationId: string,
): Promise<AdminMutationResponse> {
  const response = await employeeFetch(
    `/api/admin/registrations/${type}/${encodeURIComponent(registrationId)}/restore`,
    { method: 'POST' },
  );
  return parseJsonOrThrow<AdminMutationResponse>(
    response,
    'Unable to restore registration.',
  );
}

export async function checkSheetsReconciliation(): Promise<ReconciliationPreviewResponse> {
  const response = await employeeFetch('/api/admin/reconciliation/sheets', {
    method: 'GET',
  });
  return parseJsonOrThrow<ReconciliationPreviewResponse>(
    response,
    'Unable to compare active registrations with Google Sheets.',
  );
}

export async function archiveReconciledRegistrations(
  items: Array<{ registrationType: RegistrationType; registrationId: string }>,
): Promise<ReconciliationArchiveResponse> {
  const response = await employeeFetch('/api/admin/reconciliation/archive', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ items }),
  });
  return parseJsonOrThrow<ReconciliationArchiveResponse>(
    response,
    'Unable to archive selected registrations.',
  );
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
    const parsed = await parseErrorResponse(
      response,
      response.status === 401
        ? 'Your session has expired. Please log in again.'
        : 'Failed to generate Excel export. Please try again.',
    );
    throw new EmployeeApiError(parsed.message, response.status);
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
