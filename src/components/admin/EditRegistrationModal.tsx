import { useState, type FormEvent } from 'react';
import { AlertCircle, Check, Loader2, X } from 'lucide-react';
import { Button } from '../ui/Button';
import {
  FormField,
  SelectInput,
  TextAreaInput,
  TextInput,
} from '../ui/FormFields';
import {
  BUSINESS_TYPES,
  INDIAN_STATES_AND_UTS,
  MATERIAL_CATEGORIES,
  PURCHASE_FREQUENCIES,
  type BuyerFormErrors,
  type BuyerFormFieldName,
  type BuyerRegistrationFormData,
  type MaterialCategory,
} from '../../types/buyerRegistration';
import {
  SELLER_BUSINESS_TYPES,
  SUPPLY_FREQUENCIES,
  type SellerFormErrors,
  type SellerFormFieldName,
  type SellerRegistrationFormData,
} from '../../types/sellerRegistration';
import {
  BUYER_VALIDATED_FIELDS,
  validateBuyerField,
  validateBuyerForm,
} from '../../utils/buyerValidation';
import {
  SELLER_VALIDATED_FIELDS,
  validateSellerField,
  validateSellerForm,
} from '../../utils/sellerValidation';
import {
  EmployeeApiError,
  updateAdminBuyerRegistration,
  updateAdminSellerRegistration,
  type AdminBuyerDetail,
  type AdminRegistrationDetail,
  type AdminSellerDetail,
} from '../../services/employeeApi';

interface EditRegistrationModalProps {
  detail: AdminRegistrationDetail | null;
  isLoading: boolean;
  onClose: () => void;
  onSaved: (registrationId: string) => void;
  onUnauthorized: () => void;
}

function toBuyerFormData(detail: AdminBuyerDetail): BuyerRegistrationFormData {
  return {
    companyName: detail.companyName,
    businessType: detail.businessType,
    industrySector: detail.industrySector,
    companyWebsite: detail.companyWebsite ?? '',
    contactName: detail.contactName,
    designation: detail.designation ?? '',
    businessEmail: detail.businessEmail,
    phoneNumber: detail.phoneNumber,
    alternatePhoneNumber: detail.alternatePhoneNumber ?? '',
    materialCategories: detail.materialCategories,
    otherMaterialDetails: detail.otherMaterialDetails ?? '',
    materialSpecifications: detail.materialSpecifications,
    requiredQuantity: String(detail.requiredQuantity),
    unit: 'Tonnes per Month',
    purchaseFrequency: detail.purchaseFrequency,
    targetPriceRange: detail.targetPriceRange ?? '',
    additionalMaterialRequirements: detail.additionalMaterialRequirements ?? '',
    state: detail.state,
    city: detail.city,
    pinCode: detail.pinCode,
    deliveryAddress: detail.deliveryAddress,
    additionalInformation: detail.additionalInformation ?? '',
  };
}

function toSellerFormData(detail: AdminSellerDetail): SellerRegistrationFormData {
  return {
    companyName: detail.companyName,
    businessType: detail.businessType,
    otherBusinessType: detail.otherBusinessType ?? '',
    industrySector: detail.industrySector,
    companyWebsite: detail.companyWebsite ?? '',
    contactName: detail.contactName,
    designation: detail.designation ?? '',
    businessEmail: detail.businessEmail,
    phoneNumber: detail.phoneNumber,
    alternatePhoneNumber: detail.alternatePhoneNumber ?? '',
    materialCategories: detail.materialCategories,
    otherMaterialDetails: detail.otherMaterialDetails ?? '',
    materialSpecifications: detail.materialSpecifications,
    availableQuantity: String(detail.availableQuantity),
    unit: 'Tonnes per Month',
    minimumOrderQuantity: String(detail.minimumOrderQuantity),
    supplyFrequency: detail.supplyFrequency,
    indicativePrice: detail.indicativePrice ?? '',
    certifications: detail.certifications ?? '',
    additionalMaterialInfo: detail.additionalMaterialInfo ?? '',
    state: detail.state,
    city: detail.city,
    pinCode: detail.pinCode,
    facilityAddress: detail.facilityAddress,
    additionalInformation: detail.additionalInformation ?? '',
  };
}

export function EditRegistrationModal({
  detail,
  isLoading,
  onClose,
  onSaved,
  onUnauthorized,
}: EditRegistrationModalProps) {
  if (!isLoading && !detail) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal-950/55 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[92vh] w-full max-w-3xl flex-col rounded-xl border border-cream-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-cream-200 p-5 sm:px-6">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-forest-700">
              Edit Registration
            </p>
            <h2
              id="edit-modal-title"
              className="mt-1 font-display text-lg font-semibold text-charcoal-900"
            >
              {detail
                ? `${detail.registrationType === 'buyer' ? 'Buyer' : 'Seller'} — ${detail.companyName}`
                : 'Loading registration...'}
            </h2>
            {detail && (
              <p className="mt-0.5 font-mono text-xs text-charcoal-500">
                ID: {detail.registrationId} (immutable)
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close edit dialog"
            className="cursor-pointer rounded-md p-1.5 text-charcoal-500 hover:bg-cream-100 hover:text-charcoal-900"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {isLoading || !detail ? (
          <div className="flex flex-col items-center justify-center py-16">
            <Loader2
              className="h-6 w-6 animate-spin text-forest-800"
              aria-hidden="true"
            />
            <p className="mt-3 text-sm text-charcoal-600">
              Loading registration fields...
            </p>
          </div>
        ) : detail.registrationType === 'buyer' ? (
          <BuyerEditFormBody
            key={detail.registrationId}
            detail={detail}
            onClose={onClose}
            onSaved={onSaved}
            onUnauthorized={onUnauthorized}
          />
        ) : (
          <SellerEditFormBody
            key={detail.registrationId}
            detail={detail}
            onClose={onClose}
            onSaved={onSaved}
            onUnauthorized={onUnauthorized}
          />
        )}
      </div>
    </div>
  );
}

function BuyerEditFormBody({
  detail,
  onClose,
  onSaved,
  onUnauthorized,
}: {
  detail: AdminBuyerDetail;
  onClose: () => void;
  onSaved: (registrationId: string) => void;
  onUnauthorized: () => void;
}) {
  const [formData, setFormData] = useState<BuyerRegistrationFormData>(() =>
    toBuyerFormData(detail),
  );
  const [errors, setErrors] = useState<BuyerFormErrors>({});
  const [touched, setTouched] = useState<
    Partial<Record<BuyerFormFieldName, boolean>>
  >({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  function updateField<K extends BuyerFormFieldName>(
    field: K,
    value: BuyerRegistrationFormData[K],
  ) {
    const nextData = { ...formData, [field]: value };
    setFormData(nextData);
    if (touched[field]) {
      const msg = validateBuyerField(field, nextData);
      setErrors((prev) => {
        const copy = { ...prev };
        if (msg) copy[field] = msg;
        else delete copy[field];
        return copy;
      });
    }
  }

  function handleBlur(field: BuyerFormFieldName) {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const msg = validateBuyerField(field, formData);
    setErrors((prev) => {
      const copy = { ...prev };
      if (msg) copy[field] = msg;
      else delete copy[field];
      return copy;
    });
  }

  function toggleCategory(category: MaterialCategory) {
    const exists = formData.materialCategories.includes(category);
    const nextCategories = exists
      ? formData.materialCategories.filter((c) => c !== category)
      : [...formData.materialCategories, category];
    const nextData: BuyerRegistrationFormData = {
      ...formData,
      materialCategories: nextCategories,
      otherMaterialDetails:
        category === 'Other' && exists ? '' : formData.otherMaterialDetails,
    };
    setFormData(nextData);
    setTouched((prev) => ({ ...prev, materialCategories: true }));
    setErrors((prev) => {
      const copy = { ...prev };
      const catErr = validateBuyerField('materialCategories', nextData);
      if (catErr) copy.materialCategories = catErr;
      else delete copy.materialCategories;
      if (!nextCategories.includes('Other')) delete copy.otherMaterialDetails;
      return copy;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;
    setSaveError(null);

    const allTouched: Partial<Record<BuyerFormFieldName, boolean>> = {};
    for (const f of BUYER_VALIDATED_FIELDS) allTouched[f] = true;
    setTouched(allTouched);

    const validationErrors = validateBuyerForm(formData);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      setSaveError('Please correct the highlighted validation errors.');
      return;
    }

    setIsSaving(true);
    try {
      await updateAdminBuyerRegistration(detail.registrationId, formData);
      onSaved(detail.registrationId);
    } catch (error) {
      if (error instanceof EmployeeApiError) {
        if (error.isUnauthorized) {
          onUnauthorized();
          return;
        }
        if (error.fieldErrors) {
          setErrors((prev) => ({
            ...prev,
            ...(error.fieldErrors as BuyerFormErrors),
          }));
        }
        setSaveError(error.message);
      } else {
        setSaveError('Failed to save buyer changes.');
      }
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:px-6">
        {saveError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
            <span>{saveError}</span>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="edit-buyer-companyName"
            label="Company / Organisation Name"
            required
            error={errors.companyName}
            className="sm:col-span-2"
          >
            <TextInput
              id="edit-buyer-companyName"
              value={formData.companyName}
              hasError={Boolean(errors.companyName)}
              onChange={(e) => updateField('companyName', e.target.value)}
              onBlur={() => handleBlur('companyName')}
            />
          </FormField>

          <FormField
            id="edit-buyer-businessType"
            label="Business Type"
            required
            error={errors.businessType}
          >
            <SelectInput
              id="edit-buyer-businessType"
              value={formData.businessType}
              hasError={Boolean(errors.businessType)}
              onChange={(e) =>
                updateField(
                  'businessType',
                  e.target.value as BuyerRegistrationFormData['businessType'],
                )
              }
              onBlur={() => handleBlur('businessType')}
            >
              {BUSINESS_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField
            id="edit-buyer-industrySector"
            label="Industry / Sector"
            required
            error={errors.industrySector}
          >
            <TextInput
              id="edit-buyer-industrySector"
              value={formData.industrySector}
              hasError={Boolean(errors.industrySector)}
              onChange={(e) => updateField('industrySector', e.target.value)}
              onBlur={() => handleBlur('industrySector')}
            />
          </FormField>

          <FormField
            id="edit-buyer-companyWebsite"
            label="Company Website"
            error={errors.companyWebsite}
            className="sm:col-span-2"
          >
            <TextInput
              id="edit-buyer-companyWebsite"
              value={formData.companyWebsite}
              hasError={Boolean(errors.companyWebsite)}
              onChange={(e) => updateField('companyWebsite', e.target.value)}
              onBlur={() => handleBlur('companyWebsite')}
            />
          </FormField>

          <FormField
            id="edit-buyer-contactName"
            label="Contact Person Name"
            required
            error={errors.contactName}
          >
            <TextInput
              id="edit-buyer-contactName"
              value={formData.contactName}
              hasError={Boolean(errors.contactName)}
              onChange={(e) => updateField('contactName', e.target.value)}
              onBlur={() => handleBlur('contactName')}
            />
          </FormField>

          <FormField id="edit-buyer-designation" label="Designation">
            <TextInput
              id="edit-buyer-designation"
              value={formData.designation}
              onChange={(e) => updateField('designation', e.target.value)}
            />
          </FormField>

          <FormField
            id="edit-buyer-businessEmail"
            label="Business Email"
            required
            error={errors.businessEmail}
            className="sm:col-span-2"
          >
            <TextInput
              id="edit-buyer-businessEmail"
              type="email"
              value={formData.businessEmail}
              hasError={Boolean(errors.businessEmail)}
              onChange={(e) => updateField('businessEmail', e.target.value)}
              onBlur={() => handleBlur('businessEmail')}
            />
          </FormField>

          <FormField
            id="edit-buyer-phoneNumber"
            label="Phone Number"
            required
            error={errors.phoneNumber}
          >
            <TextInput
              id="edit-buyer-phoneNumber"
              type="tel"
              value={formData.phoneNumber}
              hasError={Boolean(errors.phoneNumber)}
              onChange={(e) => updateField('phoneNumber', e.target.value)}
              onBlur={() => handleBlur('phoneNumber')}
            />
          </FormField>

          <FormField
            id="edit-buyer-alternatePhoneNumber"
            label="Alternate Phone Number"
            error={errors.alternatePhoneNumber}
          >
            <TextInput
              id="edit-buyer-alternatePhoneNumber"
              type="tel"
              value={formData.alternatePhoneNumber}
              hasError={Boolean(errors.alternatePhoneNumber)}
              onChange={(e) =>
                updateField('alternatePhoneNumber', e.target.value)
              }
              onBlur={() => handleBlur('alternatePhoneNumber')}
            />
          </FormField>
        </div>

        <fieldset>
          <legend className="text-sm font-medium text-charcoal-900">
            Material Categories <span className="text-red-700">*</span>
          </legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {MATERIAL_CATEGORIES.map((category) => {
              const checked = formData.materialCategories.includes(category);
              return (
                <label
                  key={category}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-xs transition-colors ${
                    checked
                      ? 'border-forest-700 bg-forest-50 font-medium text-forest-950'
                      : 'border-cream-300 bg-white text-charcoal-800'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleCategory(category)}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      checked
                        ? 'border-forest-800 bg-forest-800 text-white'
                        : 'border-cream-300 bg-white'
                    }`}
                  >
                    {checked && <Check className="h-3 w-3" />}
                  </span>
                  <span>{category}</span>
                </label>
              );
            })}
          </div>
          {errors.materialCategories && (
            <p className="mt-1.5 text-xs font-medium text-red-700">
              {errors.materialCategories}
            </p>
          )}
        </fieldset>

        {formData.materialCategories.includes('Other') && (
          <FormField
            id="edit-buyer-otherMaterialDetails"
            label="Specify Other Material"
            required
            error={errors.otherMaterialDetails}
          >
            <TextInput
              id="edit-buyer-otherMaterialDetails"
              value={formData.otherMaterialDetails}
              hasError={Boolean(errors.otherMaterialDetails)}
              onChange={(e) =>
                updateField('otherMaterialDetails', e.target.value)
              }
              onBlur={() => handleBlur('otherMaterialDetails')}
            />
          </FormField>
        )}

        <FormField
          id="edit-buyer-materialSpecifications"
          label="Material Specifications / Grade"
          required
          error={errors.materialSpecifications}
        >
          <TextAreaInput
            id="edit-buyer-materialSpecifications"
            rows={2}
            value={formData.materialSpecifications}
            hasError={Boolean(errors.materialSpecifications)}
            onChange={(e) =>
              updateField('materialSpecifications', e.target.value)
            }
            onBlur={() => handleBlur('materialSpecifications')}
          />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="edit-buyer-requiredQuantity"
            label="Required Quantity (Tonnes / Month)"
            required
            error={errors.requiredQuantity}
          >
            <TextInput
              id="edit-buyer-requiredQuantity"
              type="number"
              step="any"
              value={formData.requiredQuantity}
              hasError={Boolean(errors.requiredQuantity)}
              onChange={(e) => updateField('requiredQuantity', e.target.value)}
              onBlur={() => handleBlur('requiredQuantity')}
            />
          </FormField>

          <FormField
            id="edit-buyer-purchaseFrequency"
            label="Purchase Frequency"
            required
            error={errors.purchaseFrequency}
          >
            <SelectInput
              id="edit-buyer-purchaseFrequency"
              value={formData.purchaseFrequency}
              hasError={Boolean(errors.purchaseFrequency)}
              onChange={(e) =>
                updateField(
                  'purchaseFrequency',
                  e.target
                    .value as BuyerRegistrationFormData['purchaseFrequency'],
                )
              }
              onBlur={() => handleBlur('purchaseFrequency')}
            >
              {PURCHASE_FREQUENCIES.map((freq) => (
                <option key={freq} value={freq}>
                  {freq}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField
            id="edit-buyer-targetPriceRange"
            label="Target Price Range"
          >
            <TextInput
              id="edit-buyer-targetPriceRange"
              value={formData.targetPriceRange}
              onChange={(e) => updateField('targetPriceRange', e.target.value)}
            />
          </FormField>

          <FormField
            id="edit-buyer-additionalMaterialRequirements"
            label="Additional Material Requirements"
          >
            <TextInput
              id="edit-buyer-additionalMaterialRequirements"
              value={formData.additionalMaterialRequirements}
              onChange={(e) =>
                updateField('additionalMaterialRequirements', e.target.value)
              }
            />
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <FormField
            id="edit-buyer-state"
            label="State"
            required
            error={errors.state}
          >
            <SelectInput
              id="edit-buyer-state"
              value={formData.state}
              hasError={Boolean(errors.state)}
              onChange={(e) => updateField('state', e.target.value)}
              onBlur={() => handleBlur('state')}
            >
              {INDIAN_STATES_AND_UTS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField
            id="edit-buyer-city"
            label="City"
            required
            error={errors.city}
          >
            <TextInput
              id="edit-buyer-city"
              value={formData.city}
              hasError={Boolean(errors.city)}
              onChange={(e) => updateField('city', e.target.value)}
              onBlur={() => handleBlur('city')}
            />
          </FormField>

          <FormField
            id="edit-buyer-pinCode"
            label="PIN Code"
            required
            error={errors.pinCode}
          >
            <TextInput
              id="edit-buyer-pinCode"
              maxLength={6}
              value={formData.pinCode}
              hasError={Boolean(errors.pinCode)}
              onChange={(e) =>
                updateField(
                  'pinCode',
                  e.target.value.replace(/\D/g, '').slice(0, 6),
                )
              }
              onBlur={() => handleBlur('pinCode')}
            />
          </FormField>
        </div>

        <FormField
          id="edit-buyer-deliveryAddress"
          label="Delivery Location / Address"
          required
          error={errors.deliveryAddress}
        >
          <TextAreaInput
            id="edit-buyer-deliveryAddress"
            rows={2}
            value={formData.deliveryAddress}
            hasError={Boolean(errors.deliveryAddress)}
            onChange={(e) => updateField('deliveryAddress', e.target.value)}
            onBlur={() => handleBlur('deliveryAddress')}
          />
        </FormField>

        <FormField
          id="edit-buyer-additionalInformation"
          label="Additional Information"
        >
          <TextAreaInput
            id="edit-buyer-additionalInformation"
            rows={2}
            value={formData.additionalInformation}
            onChange={(e) =>
              updateField('additionalInformation', e.target.value)
            }
          />
        </FormField>
      </div>

      <div className="flex flex-col-reverse gap-2.5 border-t border-cream-200 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
        <Button
          variant="outline"
          size="md"
          onClick={onClose}
          disabled={isSaving}
        >
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="md" disabled={isSaving}>
          {isSaving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Saving Changes...
            </>
          ) : (
            'Save Changes'
          )}
        </Button>
      </div>
    </form>
  );
}

function SellerEditFormBody({
  detail,
  onClose,
  onSaved,
  onUnauthorized,
}: {
  detail: AdminSellerDetail;
  onClose: () => void;
  onSaved: (registrationId: string) => void;
  onUnauthorized: () => void;
}) {
  const [formData, setFormData] = useState<SellerRegistrationFormData>(() =>
    toSellerFormData(detail),
  );
  const [errors, setErrors] = useState<SellerFormErrors>({});
  const [touched, setTouched] = useState<
    Partial<Record<SellerFormFieldName, boolean>>
  >({});
  const [isSaving, setIsSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  function updateField<K extends SellerFormFieldName>(
    field: K,
    value: SellerRegistrationFormData[K],
  ) {
    const nextData: SellerRegistrationFormData = {
      ...formData,
      [field]: value,
      ...(field === 'businessType' && value !== 'Other'
        ? { otherBusinessType: '' }
        : {}),
    };
    setFormData(nextData);
    setErrors((prev) => {
      const copy = { ...prev };
      if (touched[field]) {
        const msg = validateSellerField(field, nextData);
        if (msg) copy[field] = msg;
        else delete copy[field];
      }
      if (field === 'businessType' && value !== 'Other') {
        delete copy.otherBusinessType;
      }
      return copy;
    });
  }

  function handleBlur(field: SellerFormFieldName) {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const msg = validateSellerField(field, formData);
    setErrors((prev) => {
      const copy = { ...prev };
      if (msg) copy[field] = msg;
      else delete copy[field];
      return copy;
    });
  }

  function toggleCategory(category: MaterialCategory) {
    const exists = formData.materialCategories.includes(category);
    const nextCategories = exists
      ? formData.materialCategories.filter((c) => c !== category)
      : [...formData.materialCategories, category];
    const nextData: SellerRegistrationFormData = {
      ...formData,
      materialCategories: nextCategories,
      otherMaterialDetails:
        category === 'Other' && exists ? '' : formData.otherMaterialDetails,
    };
    setFormData(nextData);
    setTouched((prev) => ({ ...prev, materialCategories: true }));
    setErrors((prev) => {
      const copy = { ...prev };
      const catErr = validateSellerField('materialCategories', nextData);
      if (catErr) copy.materialCategories = catErr;
      else delete copy.materialCategories;
      if (!nextCategories.includes('Other')) delete copy.otherMaterialDetails;
      return copy;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSaving) return;
    setSaveError(null);

    const allTouched: Partial<Record<SellerFormFieldName, boolean>> = {};
    for (const f of SELLER_VALIDATED_FIELDS) allTouched[f] = true;
    setTouched(allTouched);

    const validationErrors = validateSellerForm(formData);
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      setSaveError('Please correct the highlighted validation errors.');
      return;
    }

    setIsSaving(true);
    try {
      await updateAdminSellerRegistration(detail.registrationId, formData);
      onSaved(detail.registrationId);
    } catch (error) {
      if (error instanceof EmployeeApiError) {
        if (error.isUnauthorized) {
          onUnauthorized();
          return;
        }
        if (error.fieldErrors) {
          setErrors((prev) => ({
            ...prev,
            ...(error.fieldErrors as SellerFormErrors),
          }));
        }
        setSaveError(error.message);
      } else {
        setSaveError('Failed to save seller changes.');
      }
    } finally {
      setIsSaving(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="flex min-h-0 flex-1 flex-col">
      <div className="flex-1 space-y-5 overflow-y-auto p-5 sm:px-6">
        {saveError && (
          <div
            role="alert"
            className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-900"
          >
            <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" />
            <span>{saveError}</span>
          </div>
        )}

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="edit-seller-companyName"
            label="Company / Organisation Name"
            required
            error={errors.companyName}
            className="sm:col-span-2"
          >
            <TextInput
              id="edit-seller-companyName"
              value={formData.companyName}
              hasError={Boolean(errors.companyName)}
              onChange={(e) => updateField('companyName', e.target.value)}
              onBlur={() => handleBlur('companyName')}
            />
          </FormField>

          <FormField
            id="edit-seller-businessType"
            label="Business Type"
            required
            error={errors.businessType}
          >
            <SelectInput
              id="edit-seller-businessType"
              value={formData.businessType}
              hasError={Boolean(errors.businessType)}
              onChange={(e) =>
                updateField(
                  'businessType',
                  e.target.value as SellerRegistrationFormData['businessType'],
                )
              }
              onBlur={() => handleBlur('businessType')}
            >
              {SELLER_BUSINESS_TYPES.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField
            id="edit-seller-industrySector"
            label="Industry / Sector"
            required
            error={errors.industrySector}
          >
            <TextInput
              id="edit-seller-industrySector"
              value={formData.industrySector}
              hasError={Boolean(errors.industrySector)}
              onChange={(e) => updateField('industrySector', e.target.value)}
              onBlur={() => handleBlur('industrySector')}
            />
          </FormField>

          {formData.businessType === 'Other' && (
            <FormField
              id="edit-seller-otherBusinessType"
              label="Specify Business Type"
              required
              error={errors.otherBusinessType}
              className="sm:col-span-2"
            >
              <TextInput
                id="edit-seller-otherBusinessType"
                value={formData.otherBusinessType}
                hasError={Boolean(errors.otherBusinessType)}
                onChange={(e) =>
                  updateField('otherBusinessType', e.target.value)
                }
                onBlur={() => handleBlur('otherBusinessType')}
              />
            </FormField>
          )}

          <FormField
            id="edit-seller-companyWebsite"
            label="Company Website"
            error={errors.companyWebsite}
            className="sm:col-span-2"
          >
            <TextInput
              id="edit-seller-companyWebsite"
              value={formData.companyWebsite}
              hasError={Boolean(errors.companyWebsite)}
              onChange={(e) => updateField('companyWebsite', e.target.value)}
              onBlur={() => handleBlur('companyWebsite')}
            />
          </FormField>

          <FormField
            id="edit-seller-contactName"
            label="Contact Person Name"
            required
            error={errors.contactName}
          >
            <TextInput
              id="edit-seller-contactName"
              value={formData.contactName}
              hasError={Boolean(errors.contactName)}
              onChange={(e) => updateField('contactName', e.target.value)}
              onBlur={() => handleBlur('contactName')}
            />
          </FormField>

          <FormField id="edit-seller-designation" label="Designation">
            <TextInput
              id="edit-seller-designation"
              value={formData.designation}
              onChange={(e) => updateField('designation', e.target.value)}
            />
          </FormField>

          <FormField
            id="edit-seller-businessEmail"
            label="Business Email"
            required
            error={errors.businessEmail}
            className="sm:col-span-2"
          >
            <TextInput
              id="edit-seller-businessEmail"
              type="email"
              value={formData.businessEmail}
              hasError={Boolean(errors.businessEmail)}
              onChange={(e) => updateField('businessEmail', e.target.value)}
              onBlur={() => handleBlur('businessEmail')}
            />
          </FormField>

          <FormField
            id="edit-seller-phoneNumber"
            label="Phone Number"
            required
            error={errors.phoneNumber}
          >
            <TextInput
              id="edit-seller-phoneNumber"
              type="tel"
              value={formData.phoneNumber}
              hasError={Boolean(errors.phoneNumber)}
              onChange={(e) => updateField('phoneNumber', e.target.value)}
              onBlur={() => handleBlur('phoneNumber')}
            />
          </FormField>

          <FormField
            id="edit-seller-alternatePhoneNumber"
            label="Alternate Phone Number"
            error={errors.alternatePhoneNumber}
          >
            <TextInput
              id="edit-seller-alternatePhoneNumber"
              type="tel"
              value={formData.alternatePhoneNumber}
              hasError={Boolean(errors.alternatePhoneNumber)}
              onChange={(e) =>
                updateField('alternatePhoneNumber', e.target.value)
              }
              onBlur={() => handleBlur('alternatePhoneNumber')}
            />
          </FormField>
        </div>

        <fieldset>
          <legend className="text-sm font-medium text-charcoal-900">
            Material Categories <span className="text-red-700">*</span>
          </legend>
          <div className="mt-2 grid gap-2 sm:grid-cols-2">
            {MATERIAL_CATEGORIES.map((category) => {
              const checked = formData.materialCategories.includes(category);
              return (
                <label
                  key={category}
                  className={`flex cursor-pointer items-center gap-2.5 rounded-md border px-3 py-2 text-xs transition-colors ${
                    checked
                      ? 'border-forest-700 bg-forest-50 font-medium text-forest-950'
                      : 'border-cream-300 bg-white text-charcoal-800'
                  }`}
                >
                  <input
                    type="checkbox"
                    checked={checked}
                    onChange={() => toggleCategory(category)}
                    className="sr-only"
                  />
                  <span
                    aria-hidden="true"
                    className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                      checked
                        ? 'border-forest-800 bg-forest-800 text-white'
                        : 'border-cream-300 bg-white'
                    }`}
                  >
                    {checked && <Check className="h-3 w-3" />}
                  </span>
                  <span>{category}</span>
                </label>
              );
            })}
          </div>
          {errors.materialCategories && (
            <p className="mt-1.5 text-xs font-medium text-red-700">
              {errors.materialCategories}
            </p>
          )}
        </fieldset>

        {formData.materialCategories.includes('Other') && (
          <FormField
            id="edit-seller-otherMaterialDetails"
            label="Specify Other Material"
            required
            error={errors.otherMaterialDetails}
          >
            <TextInput
              id="edit-seller-otherMaterialDetails"
              value={formData.otherMaterialDetails}
              hasError={Boolean(errors.otherMaterialDetails)}
              onChange={(e) =>
                updateField('otherMaterialDetails', e.target.value)
              }
              onBlur={() => handleBlur('otherMaterialDetails')}
            />
          </FormField>
        )}

        <FormField
          id="edit-seller-materialSpecifications"
          label="Material Specifications / Grade"
          required
          error={errors.materialSpecifications}
        >
          <TextAreaInput
            id="edit-seller-materialSpecifications"
            rows={2}
            value={formData.materialSpecifications}
            hasError={Boolean(errors.materialSpecifications)}
            onChange={(e) =>
              updateField('materialSpecifications', e.target.value)
            }
            onBlur={() => handleBlur('materialSpecifications')}
          />
        </FormField>

        <div className="grid gap-4 sm:grid-cols-2">
          <FormField
            id="edit-seller-availableQuantity"
            label="Available Quantity (Tonnes / Month)"
            required
            error={errors.availableQuantity}
          >
            <TextInput
              id="edit-seller-availableQuantity"
              type="number"
              step="any"
              value={formData.availableQuantity}
              hasError={Boolean(errors.availableQuantity)}
              onChange={(e) => updateField('availableQuantity', e.target.value)}
              onBlur={() => handleBlur('availableQuantity')}
            />
          </FormField>

          <FormField
            id="edit-seller-minimumOrderQuantity"
            label="Minimum Order Quantity"
            required
            error={errors.minimumOrderQuantity}
          >
            <TextInput
              id="edit-seller-minimumOrderQuantity"
              type="number"
              step="any"
              value={formData.minimumOrderQuantity}
              hasError={Boolean(errors.minimumOrderQuantity)}
              onChange={(e) =>
                updateField('minimumOrderQuantity', e.target.value)
              }
              onBlur={() => handleBlur('minimumOrderQuantity')}
            />
          </FormField>

          <FormField
            id="edit-seller-supplyFrequency"
            label="Supply Frequency"
            required
            error={errors.supplyFrequency}
          >
            <SelectInput
              id="edit-seller-supplyFrequency"
              value={formData.supplyFrequency}
              hasError={Boolean(errors.supplyFrequency)}
              onChange={(e) =>
                updateField(
                  'supplyFrequency',
                  e.target.value as SellerRegistrationFormData['supplyFrequency'],
                )
              }
              onBlur={() => handleBlur('supplyFrequency')}
            >
              {SUPPLY_FREQUENCIES.map((freq) => (
                <option key={freq} value={freq}>
                  {freq}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField
            id="edit-seller-indicativePrice"
            label="Indicative Selling Price (₹ per tonne)"
          >
            <TextInput
              id="edit-seller-indicativePrice"
              value={formData.indicativePrice}
              onChange={(e) => updateField('indicativePrice', e.target.value)}
            />
          </FormField>

          <FormField
            id="edit-seller-certifications"
            label="Certifications / Supporting Documentation"
          >
            <TextInput
              id="edit-seller-certifications"
              value={formData.certifications}
              onChange={(e) => updateField('certifications', e.target.value)}
            />
          </FormField>

          <FormField
            id="edit-seller-additionalMaterialInfo"
            label="Additional Material Information"
          >
            <TextInput
              id="edit-seller-additionalMaterialInfo"
              value={formData.additionalMaterialInfo}
              onChange={(e) =>
                updateField('additionalMaterialInfo', e.target.value)
              }
            />
          </FormField>
        </div>

        <div className="grid gap-4 sm:grid-cols-3">
          <FormField
            id="edit-seller-state"
            label="State"
            required
            error={errors.state}
          >
            <SelectInput
              id="edit-seller-state"
              value={formData.state}
              hasError={Boolean(errors.state)}
              onChange={(e) => updateField('state', e.target.value)}
              onBlur={() => handleBlur('state')}
            >
              {INDIAN_STATES_AND_UTS.map((st) => (
                <option key={st} value={st}>
                  {st}
                </option>
              ))}
            </SelectInput>
          </FormField>

          <FormField
            id="edit-seller-city"
            label="City"
            required
            error={errors.city}
          >
            <TextInput
              id="edit-seller-city"
              value={formData.city}
              hasError={Boolean(errors.city)}
              onChange={(e) => updateField('city', e.target.value)}
              onBlur={() => handleBlur('city')}
            />
          </FormField>

          <FormField
            id="edit-seller-pinCode"
            label="PIN Code"
            required
            error={errors.pinCode}
          >
            <TextInput
              id="edit-seller-pinCode"
              maxLength={6}
              value={formData.pinCode}
              hasError={Boolean(errors.pinCode)}
              onChange={(e) =>
                updateField(
                  'pinCode',
                  e.target.value.replace(/\D/g, '').slice(0, 6),
                )
              }
              onBlur={() => handleBlur('pinCode')}
            />
          </FormField>
        </div>

        <FormField
          id="edit-seller-facilityAddress"
          label="Facility / Warehouse Address"
          required
          error={errors.facilityAddress}
        >
          <TextAreaInput
            id="edit-seller-facilityAddress"
            rows={2}
            value={formData.facilityAddress}
            hasError={Boolean(errors.facilityAddress)}
            onChange={(e) => updateField('facilityAddress', e.target.value)}
            onBlur={() => handleBlur('facilityAddress')}
          />
        </FormField>

        <FormField
          id="edit-seller-additionalInformation"
          label="Additional Information"
        >
          <TextAreaInput
            id="edit-seller-additionalInformation"
            rows={2}
            value={formData.additionalInformation}
            onChange={(e) =>
              updateField('additionalInformation', e.target.value)
            }
          />
        </FormField>
      </div>

      <div className="flex flex-col-reverse gap-2.5 border-t border-cream-200 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
        <Button
          variant="outline"
          size="md"
          onClick={onClose}
          disabled={isSaving}
        >
          Cancel
        </Button>
        <Button type="submit" variant="primary" size="md" disabled={isSaving}>
          {isSaving ? (
            <>
              <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
              Saving Changes...
            </>
          ) : (
            'Save Changes'
          )}
        </Button>
      </div>
    </form>
  );
}
