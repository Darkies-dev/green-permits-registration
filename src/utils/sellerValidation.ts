import type {
  SellerFormErrors,
  SellerFormFieldName,
  SellerRegistrationFormData,
} from '../types/sellerRegistration';

export const INITIAL_SELLER_FORM_DATA: SellerRegistrationFormData = {
  companyName: '',
  businessType: '',
  otherBusinessType: '',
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
  availableQuantity: '',
  unit: 'Tonnes per Month',
  minimumOrderQuantity: '',
  supplyFrequency: '',
  indicativePrice: '',
  certifications: '',
  additionalMaterialInfo: '',

  state: '',
  city: '',
  pinCode: '',
  facilityAddress: '',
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

function validatePositiveNumber(
  rawValue: string,
  requiredMessage: string,
  invalidMessage: string,
): string | undefined {
  const raw = rawValue.trim();
  if (!raw) return requiredMessage;
  const parsed = Number(raw);
  if (!Number.isFinite(parsed) || parsed <= 0) {
    return invalidMessage;
  }
  return undefined;
}

export function validateSellerField(
  field: SellerFormFieldName,
  data: SellerRegistrationFormData,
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

    case 'otherBusinessType': {
      if (data.businessType !== 'Other') return undefined;
      const value = data.otherBusinessType.trim();
      if (!value) return 'Please specify your business type.';
      if (value.length < 2) {
        return 'Enter at least 2 characters for your business type.';
      }
      return undefined;
    }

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
        return 'Please specify the other recycled material available.';
      }
      if (value.length < 2) {
        return 'Enter at least 2 characters describing the material.';
      }
      return undefined;
    }

    case 'materialSpecifications': {
      const value = data.materialSpecifications.trim();
      if (!value) {
        return 'Material specifications or grade details are required.';
      }
      if (value.length < 3) {
        return 'Provide a brief specification or grade description.';
      }
      return undefined;
    }

    case 'availableQuantity':
      return validatePositiveNumber(
        data.availableQuantity,
        'Available quantity is required.',
        'Enter a valid available quantity greater than 0.',
      );

    case 'minimumOrderQuantity':
      return validatePositiveNumber(
        data.minimumOrderQuantity,
        'Minimum order quantity is required.',
        'Enter a valid minimum order quantity greater than 0.',
      );

    case 'supplyFrequency':
      return data.supplyFrequency ? undefined : 'Select a supply frequency.';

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

    case 'facilityAddress': {
      const value = data.facilityAddress.trim();
      if (!value) return 'Facility or warehouse address is required.';
      if (value.length < 5) {
        return 'Enter a complete facility or warehouse address.';
      }
      return undefined;
    }

    default:
      return undefined;
  }
}

export const SELLER_VALIDATED_FIELDS: SellerFormFieldName[] = [
  'companyName',
  'businessType',
  'otherBusinessType',
  'industrySector',
  'companyWebsite',
  'contactName',
  'businessEmail',
  'phoneNumber',
  'alternatePhoneNumber',
  'materialCategories',
  'otherMaterialDetails',
  'materialSpecifications',
  'availableQuantity',
  'minimumOrderQuantity',
  'supplyFrequency',
  'state',
  'city',
  'pinCode',
  'facilityAddress',
];

export function validateSellerForm(
  data: SellerRegistrationFormData,
): SellerFormErrors {
  const errors: SellerFormErrors = {};

  for (const field of SELLER_VALIDATED_FIELDS) {
    const message = validateSellerField(field, data);
    if (message) {
      errors[field] = message;
    }
  }

  return errors;
}
