import { API_BASE_URL } from '../config/api';
import type { BuyerRegistrationFormData } from '../types/buyerRegistration';
import type { SellerRegistrationFormData } from '../types/sellerRegistration';

export type RegistrationType = 'buyer' | 'seller';

export interface RegistrationSuccessResponse {
  registrationId: string;
  registrationType: RegistrationType;
  submittedAt: string;
  status: string;
}

export interface BuyerRegistrationPayload
  extends Omit<BuyerRegistrationFormData, 'requiredQuantity'> {
  requiredQuantity: number;
}

export interface SellerRegistrationPayload
  extends Omit<
    SellerRegistrationFormData,
    'availableQuantity' | 'minimumOrderQuantity'
  > {
  availableQuantity: number;
  minimumOrderQuantity: number;
}

export class RegistrationApiError extends Error {
  statusCode?: number;
  fieldErrors?: Record<string, string>;

  constructor(
    message: string,
    statusCode?: number,
    fieldErrors?: Record<string, string>,
  ) {
    super(message);
    this.name = 'RegistrationApiError';
    this.statusCode = statusCode;
    this.fieldErrors = fieldErrors;
  }
}

interface FastApiValidationDetail {
  loc?: Array<string | number>;
  msg?: string;
}

interface FastApiErrorBody {
  detail?: string | FastApiValidationDetail[];
}

function cleanValidationMessage(rawMsg: string): string {
  return rawMsg.replace(/^Value error,\s*/i, '').trim();
}

function parseFastApiValidationErrors(
  body: FastApiErrorBody | null,
): { message: string; fieldErrors: Record<string, string> } {
  const fieldErrors: Record<string, string> = {};

  if (body && Array.isArray(body.detail)) {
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
            : 'Some registration details could not be validated. Please review the highlighted fields.',
        fieldErrors,
      };
    }
  }

  return {
    message:
      'Some registration details could not be validated. Please review your entries and try again.',
    fieldErrors,
  };
}

function isValidSuccessPayload(
  data: unknown,
): data is RegistrationSuccessResponse {
  if (!data || typeof data !== 'object') return false;
  const candidate = data as Record<string, unknown>;
  return (
    typeof candidate.registrationId === 'string' &&
    candidate.registrationId.length > 0 &&
    (candidate.registrationType === 'buyer' ||
      candidate.registrationType === 'seller') &&
    typeof candidate.submittedAt === 'string' &&
    typeof candidate.status === 'string'
  );
}

async function postRegistration<TPayload>(
  endpoint: string,
  payload: TPayload,
): Promise<RegistrationSuccessResponse> {
  let response: Response;

  try {
    response = await fetch(`${API_BASE_URL}${endpoint}`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify(payload),
    });
  } catch {
    throw new RegistrationApiError(
      'Unable to connect to the registration service. Please check your connection or ensure the backend server is running, then try again.',
    );
  }

  let parsedBody: unknown = null;
  try {
    parsedBody = await response.json();
  } catch {
    parsedBody = null;
  }

  if (response.status === 422) {
    const { message, fieldErrors } = parseFastApiValidationErrors(
      parsedBody as FastApiErrorBody | null,
    );
    throw new RegistrationApiError(message, 422, fieldErrors);
  }

  if (!response.ok) {
    throw new RegistrationApiError(
      'The registration service could not save your submission right now. Your entered details have been kept—please try again.',
      response.status,
    );
  }

  if (response.status !== 201 || !isValidSuccessPayload(parsedBody)) {
    throw new RegistrationApiError(
      'Received an unexpected response from the registration service. Your entered details have been kept—please try again.',
      response.status,
    );
  }

  return parsedBody;
}

export async function submitBuyerRegistration(
  formData: BuyerRegistrationFormData,
): Promise<RegistrationSuccessResponse> {
  const payload: BuyerRegistrationPayload = {
    ...formData,
    requiredQuantity: Number(formData.requiredQuantity),
  };

  return postRegistration('/api/registrations/buyers', payload);
}

export async function submitSellerRegistration(
  formData: SellerRegistrationFormData,
): Promise<RegistrationSuccessResponse> {
  const payload: SellerRegistrationPayload = {
    ...formData,
    availableQuantity: Number(formData.availableQuantity),
    minimumOrderQuantity: Number(formData.minimumOrderQuantity),
  };

  return postRegistration('/api/registrations/sellers', payload);
}
