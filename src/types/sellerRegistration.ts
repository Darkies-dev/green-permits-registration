import {
  INDIAN_STATES_AND_UTS,
  MATERIAL_CATEGORIES,
  PURCHASE_FREQUENCIES,
  type MaterialCategory,
  type PurchaseFrequency,
} from './buyerRegistration';

export const SELLER_BUSINESS_TYPES = [
  'Registered Recycler',
  'Waste Processor',
  'Manufacturer',
  'Material Aggregator / Trader',
  'Other',
] as const;

export type SellerBusinessType = (typeof SELLER_BUSINESS_TYPES)[number];

export const SUPPLY_FREQUENCIES = PURCHASE_FREQUENCIES;
export type SupplyFrequency = PurchaseFrequency;

export { INDIAN_STATES_AND_UTS, MATERIAL_CATEGORIES, type MaterialCategory };

export interface SellerRegistrationFormData {
  // Section 1: Company Details
  companyName: string;
  businessType: SellerBusinessType | '';
  otherBusinessType: string;
  industrySector: string;
  companyWebsite: string;

  // Section 2: Contact Details
  contactName: string;
  designation: string;
  businessEmail: string;
  phoneNumber: string;
  alternatePhoneNumber: string;

  // Section 3: Material Availability
  materialCategories: MaterialCategory[];
  otherMaterialDetails: string;
  materialSpecifications: string;
  availableQuantity: string;
  unit: 'Tonnes per Month';
  minimumOrderQuantity: string;
  supplyFrequency: SupplyFrequency | '';
  indicativePrice: string;
  certifications: string;
  additionalMaterialInfo: string;

  // Section 4: Location & Additional Information
  state: string;
  city: string;
  pinCode: string;
  facilityAddress: string;
  additionalInformation: string;
}

export type SellerFormFieldName = keyof SellerRegistrationFormData;

export type SellerFormErrors = Partial<Record<SellerFormFieldName, string>>;
