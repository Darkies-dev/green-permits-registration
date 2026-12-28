import { API_BASE_URL } from '../config/api';

export class ApiError extends Error {
  statusCode?: number;
  isUnauthorized: boolean;
  fieldErrors?: Record<string, string>;
  requestId?: string;

  constructor(
    message: string,
    statusCode?: number,
    fieldErrors?: Record<string, string>,
    requestId?: string,
  ) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.isUnauthorized = statusCode === 401;
    this.fieldErrors = fieldErrors;
    this.requestId = requestId;
  }
}

interface ValidationDetailItem {
  loc?: Array<string | number>;
  msg?: string;
}

interface FastApiErrorPayload {
  detail?: string | ValidationDetailItem[];
  requestId?: string;
}

export function cleanValidationMessage(rawMsg: string): string {
  return rawMsg.replace(/^Value error,\s*/i, '').trim();
}

export async function parseApiErrorResponse(
  response: Response,
  fallback: string,
): Promise<{
  message: string;
  fieldErrors?: Record<string, string>;
  requestId?: string;
}> {
  const headerReqId = response.headers.get('X-Request-ID') ?? undefined;
  try {
    const body = (await response.json()) as FastApiErrorPayload | null;
    const requestId = body?.requestId || headerReqId;

    if (typeof body?.detail === 'string' && body.detail.trim()) {
      return { message: body.detail, requestId };
    }

    if (Array.isArray(body?.detail)) {
      const fieldErrors: Record<string, string> = {};
      const messages: string[] = [];

      for (const item of body.detail) {
        if (!item || typeof item.msg !== 'string') continue;
        const cleanMsg = cleanValidationMessage(item.msg);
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
              : 'Some details could not be validated. Please review the highlighted fields.',
          fieldErrors,
          requestId,
        };
      }
    }

    return { message: fallback, requestId };
  } catch {
    return { message: fallback, requestId: headerReqId };
  }
}

export async function apiFetch(
  path: string,
  init: RequestInit = {},
  networkErrorMessage = 'Unable to connect to the server. Please check your connection and try again.',
): Promise<Response> {
  try {
    return await fetch(`${API_BASE_URL}${path}`, init);
  } catch {
    throw new ApiError(networkErrorMessage);
  }
}

export function extractDownloadFilename(
  contentDisposition: string | null,
  fallback: string,
): string {
  if (!contentDisposition) return fallback;
  const match = /filename="?([^";]+)"?/i.exec(contentDisposition);
  return match?.[1]?.trim() || fallback;
}
