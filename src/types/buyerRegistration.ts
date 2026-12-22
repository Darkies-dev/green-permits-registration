export const BUSINESS_TYPES = [
  'Manufacturer',
  'Packaging Company',
  'Recycling Business',
  'Trading Company',
  'Other',
] as const;

export type BusinessType = (typeof BUSINESS_TYPES)[number];

export const MATERIAL_CATEGORIES = [
  'Recycled Plastics',
  'Paper & Cardboard',
  'Recovered Metals',
  'Recycled Glass',
  'Recycled Rubber',
  'Recovered Battery Materials',
  'Recycled Construction & Demolition Materials',
  'Other',
] as const;

export type MaterialCategory = (typeof MATERIAL_CATEGORIES)[number];

export const PURCHASE_FREQUENCIES = [
  'One-time',
  'Weekly',
  'Monthly',
  'Ongoing',
] as const;

export type PurchaseFrequency = (typeof PURCHASE_FREQUENCIES)[number];

export const INDIAN_STATES_AND_UTS = [
  'Andhra Pradesh',
  'Arunachal Pradesh',
  'Assam',
  'Bihar',
  'Chhattisgarh',
  'Goa',
  'Gujarat',
  'Haryana',
  'Himachal Pradesh',
  'Jharkhand',
  'Karnataka',
  'Kerala',
  'Madhya Pradesh',
  'Maharashtra',
  'Manipur',
  'Meghalaya',
  'Mizoram',
  'Nagaland',
  'Odisha',
  'Punjab',
  'Rajasthan',
  'Sikkim',
  'Tamil Nadu',
  'Telangana',
  'Tripura',
  'Uttar Pradesh',
  'Uttarakhand',
  'West Bengal',
  'Andaman and Nicobar Islands',
  'Chandigarh',
  'Dadra and Nagar Haveli and Daman and Diu',
  'Delhi',
  'Jammu and Kashmir',
  'Ladakh',
  'Lakshadweep',
  'Puducherry',
] as const;

export interface BuyerRegistrationFormData {
  // Section 1: Company Details
  companyName: string;
  businessType: BusinessType | '';
  industrySector: string;
  companyWebsite: string;

  // Section 2: Contact Details
  contactName: string;
  designation: string;
  businessEmail: string;
  phoneNumber: string;
  alternatePhoneNumber: string;

  // Section 3: Procurement Requirements
  materialCategories: MaterialCategory[];
  otherMaterialDetails: string;
  materialSpecifications: string;
  requiredQuantity: string;
  unit: 'Tonnes per Month';
  purchaseFrequency: PurchaseFrequency | '';
  targetPriceRange: string;
  additionalMaterialRequirements: string;

  // Section 4: Location & Additional Information
  state: string;
  city: string;
  pinCode: string;
  deliveryAddress: string;
  additionalInformation: string;
}

export type BuyerFormFieldName = keyof BuyerRegistrationFormData;

export type BuyerFormErrors = Partial<Record<BuyerFormFieldName, string>>;
