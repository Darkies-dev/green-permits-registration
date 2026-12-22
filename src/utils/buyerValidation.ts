import type {
  BuyerFormErrors,
  BuyerFormFieldName,
  BuyerRegistrationFormData,
} from '../types/buyerRegistration';

export const INITIAL_BUYER_FORM_DATA: BuyerRegistrationFormData = {
  companyName: '',
  businessType: '',
  industrySector: '',
  companyWebsite: '',

  contactName: '',
  designation: '',
  businessEmail: '',
  phoneNumber: '',
  alternatePhoneNumber: '',

  materialCategories: [],
  otherMaterialDetails: '',
  materialSpecifications: '',
  requiredQuantity: '',
  unit: 'Tonnes per Month',
  purchaseFrequency: '',
  targetPriceRange: '',
  additionalMaterialRequirements: '',

  state: '',
  city: '',
  pinCode: '',
  deliveryAddress: '',
  additionalInformation: '',
};

const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const INDIAN_PHONE_PATTERN = /^(?:\+91|91|0)?[6-9]\d{9}$/;
const PIN_CODE_PATTERN = /^[1-9]\d{5}$/;

function isValidOptionalUrl(raw: string): boolean {
  const trimmed = raw.trim();
  if (!trimmed) return true;

  const candidate = /^https?:\/\//i.test(trimmed)
    ? trimmed
    : `https://${trimmed}`;

  try {
    const parsed = new URL(candidate);
    return (
      (parsed.protocol === 'http:' || parsed.protocol === 'https:') &&
      parsed.hostname.includes('.') &&
      parsed.hostname.length >= 4
    );
  } catch {
    return false;
  }
}

function normalizePhone(raw: string): string {
  return raw.replace(/[\s\-()]/g, '');
}

export function validateBuyerField(
  field: BuyerFormFieldName,
  data: BuyerRegistrationFormData,
): string | undefined {
  switch (field) {
    case 'companyName': {
      const value = data.companyName.trim();
      if (!value) return 'Company or organisation name is required.';
      if (value.length < 2) {
        return 'Enter at least 2 characters for the company name.';
      }
      return undefined;
    }

    case 'businessType':
      return data.businessType ? undefined : 'Select a business type.';

    case 'industrySector': {
      const value = data.industrySector.trim();
      if (!value) return 'Industry or sector is required.';
      if (value.length < 2) {
        return 'Enter at least 2 characters for the industry or sector.';
      }
      return undefined;
    }

    case 'companyWebsite':
      return isValidOptionalUrl(data.companyWebsite)
        ? undefined
        : 'Enter a valid website URL (e.g. https://www.company.in).';

    case 'contactName': {
      const value = data.contactName.trim();
      if (!value) return 'Contact person name is required.';
      if (value.length < 2) {
        return 'Enter at least 2 characters for the contact name.';
      }
      return undefined;
    }

    case 'businessEmail': {
      const value = data.businessEmail.trim();
      if (!value) return 'Business email address is required.';
      if (!EMAIL_PATTERN.test(value)) {
        return 'Enter a valid business email address.';
      }
      return undefined;
    }

    case 'phoneNumber': {
      const value = data.phoneNumber.trim();
      if (!value) return 'Phone number is required.';
      if (!INDIAN_PHONE_PATTERN.test(normalizePhone(value))) {
        return 'Enter a valid 10-digit Indian mobile number (e.g. +91 98765 43210 or 9876543210).';
      }
      return undefined;
    }

    case 'alternatePhoneNumber': {
      const value = data.alternatePhoneNumber.trim();
      if (!value) return undefined;
      if (!INDIAN_PHONE_PATTERN.test(normalizePhone(value))) {
        return 'Enter a valid 10-digit Indian mobile number (e.g. +91 98765 43210).';
      }
      return undefined;
    }

    case 'materialCategories':
      return data.materialCategories.length > 0
        ? undefined
        : 'Select at least one material category.';

    case 'otherMaterialDetails': {
      if (!data.materialCategories.includes('Other')) return undefined;
      const value = data.otherMaterialDetails.trim();
      if (!value) {
        return 'Please specify the other recycled material required.';
      }
      if (value.length < 2) {
        return 'Enter at least 2 characters describing the material.';
      }
      return undefined;
    }

    case 'materialSpecifications': {
      const value = data.materialSpecifications.trim();
      if (!value) return 'Material specifications or grade details are required.';
      if (value.length < 3) {
        return 'Provide a brief specification or grade description.';
      }
      return undefined;
    }

    case 'requiredQuantity': {
      const raw = data.requiredQuantity.trim();
      if (!raw) return 'Required quantity is required.';
      const parsed = Number(raw);
      if (!Number.isFinite(parsed) || parsed <= 0) {
        return 'Enter a valid quantity greater than 0.';
      }
      return undefined;
    }

    case 'purchaseFrequency':
      return data.purchaseFrequency
        ? undefined
        : 'Select a purchase frequency.';

    case 'state':
      return data.state ? undefined : 'Select a state or union territory.';

    case 'city': {
      const value = data.city.trim();
      if (!value) return 'City is required.';
      if (value.length < 2) {
        return 'Enter a valid city name.';
      }
      return undefined;
    }

    case 'pinCode': {
      const value = data.pinCode.trim();
      if (!value) return 'PIN code is required.';
      if (!PIN_CODE_PATTERN.test(value)) {
        return 'Enter a valid 6-digit Indian PIN code (e.g. 411001).';
      }
      return undefined;
    }

    case 'deliveryAddress': {
      const value = data.deliveryAddress.trim();
      if (!value) return 'Delivery location or plant address is required.';
      if (value.length < 5) {
        return 'Enter a complete delivery location or address.';
      }
      return undefined;
    }

    default:
      return undefined;
  }
}

export const BUYER_VALIDATED_FIELDS: BuyerFormFieldName[] = [
  'companyName',
  'businessType',
  'industrySector',
  'companyWebsite',
  'contactName',
  'businessEmail',
  'phoneNumber',
  'alternatePhoneNumber',
  'materialCategories',
  'otherMaterialDetails',
  'materialSpecifications',
  'requiredQuantity',
  'purchaseFrequency',
  'state',
  'city',
  'pinCode',
  'deliveryAddress',
];

export function validateBuyerForm(
  data: BuyerRegistrationFormData,
): BuyerFormErrors {
  const errors: BuyerFormErrors = {};

  for (const field of BUYER_VALIDATED_FIELDS) {
    const message = validateBuyerField(field, data);
    if (message) {
      errors[field] = message;
    }
  }

  return errors;
}
