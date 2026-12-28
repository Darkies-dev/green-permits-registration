import type { BuyerRegistrationFormData } from '../types/buyerRegistration';
import type { SellerRegistrationFormData } from '../types/sellerRegistration';
import { ApiError, apiFetch, parseApiErrorResponse } from './apiClient';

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

export const RegistrationApiError = ApiError;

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
  idempotencyKey?: string,
): Promise<RegistrationSuccessResponse> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (idempotencyKey) {
    headers['Idempotency-Key'] = idempotencyKey;
  }

  const response = await apiFetch(
    endpoint,
    {
      method: 'POST',
      headers,
      body: JSON.stringify(payload),
    },
    'Unable to connect to the registration service. Please check your connection or ensure the backend server is running, then try again.',
  );

  if (response.status === 422) {
    const parsed = await parseApiErrorResponse(
      response,
      'Some registration details could not be validated. Please review your entries and try again.',
    );
    throw new ApiError(
      parsed.message,
      422,
      parsed.fieldErrors,
      parsed.requestId,
    );
  }

  if (!response.ok) {
    const fallback =
      response.status === 429
        ? 'Too many registration requests. Please wait a few minutes and try again.'
        : 'The registration service could not save your submission right now. Your entered details have been kept—please try again.';
    const parsed = await parseApiErrorResponse(response, fallback);
    throw new ApiError(
      response.status >= 500 ? fallback : parsed.message,
      response.status,
      parsed.fieldErrors,
      parsed.requestId,
    );
  }

  let parsedBody: unknown = null;
  try {
    parsedBody = await response.json();
  } catch {
    parsedBody = null;
  }

  if (response.status !== 201 || !isValidSuccessPayload(parsedBody)) {
    throw new ApiError(
      'Received an unexpected response from the registration service. Your entered details have been kept—please try again.',
      response.status,
    );
  }

  return parsedBody;
}

export async function submitBuyerRegistration(
  formData: BuyerRegistrationFormData,
  idempotencyKey?: string,
): Promise<RegistrationSuccessResponse> {
  const payload: BuyerRegistrationPayload = {
    ...formData,
    requiredQuantity: Number(formData.requiredQuantity),
  };

  return postRegistration(
    '/api/v1/registrations/buyers',
    payload,
    idempotencyKey,
  );
}

export async function submitSellerRegistration(
  formData: SellerRegistrationFormData,
  idempotencyKey?: string,
): Promise<RegistrationSuccessResponse> {
  const payload: SellerRegistrationPayload = {
    ...formData,
    availableQuantity: Number(formData.availableQuantity),
    minimumOrderQuantity: Number(formData.minimumOrderQuantity),
  };

  return postRegistration(
    '/api/v1/registrations/sellers',
    payload,
    idempotencyKey,
  );
}
