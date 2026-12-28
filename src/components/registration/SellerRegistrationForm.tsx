import { useRef, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  Loader2,
  MapPin,
  PackageCheck,
  UserRound,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import {
  RegistrationApiError,
  submitSellerRegistration,
} from '../../services/registrationApi';
import { Button, ButtonLink } from '../ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../ui/Card';
import {
  FormField,
  SelectInput,
  TextAreaInput,
  TextInput,
} from '../ui/FormFields';
import {
  INDIAN_STATES_AND_UTS,
  MATERIAL_CATEGORIES,
  SELLER_BUSINESS_TYPES,
  SUPPLY_FREQUENCIES,
  type MaterialCategory,
  type SellerFormErrors,
  type SellerFormFieldName,
  type SellerRegistrationFormData,
} from '../../types/sellerRegistration';
import {
  INITIAL_SELLER_FORM_DATA,
  SELLER_VALIDATED_FIELDS,
  validateSellerField,
  validateSellerForm,
} from '../../utils/sellerValidation';

function getAriaDescribedBy(
  id: string,
  error?: string,
  hasHint?: boolean,
): string | undefined {
  if (error) return `${id}-error`;
  if (hasHint) return `${id}-hint`;
  return undefined;
}

export function SellerRegistrationForm() {
  const navigate = useNavigate();
  const [formData, setFormData] = useState<SellerRegistrationFormData>(
    INITIAL_SELLER_FORM_DATA,
  );
  const [errors, setErrors] = useState<SellerFormErrors>({});
  const [touched, setTouched] = useState<
    Partial<Record<SellerFormFieldName, boolean>>
  >({});
  const [hasAttemptedSubmit, setHasAttemptedSubmit] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const isSubmittingRef = useRef(false);
  const submitErrorRef = useRef<HTMLDivElement>(null);
  const idempotencyKeyRef = useRef<string>(crypto.randomUUID());

  const isOtherBusinessType = formData.businessType === 'Other';
  const isOtherMaterialSelected = formData.materialCategories.includes('Other');

  function updateField<K extends SellerFormFieldName>(
    field: K,
    value: SellerRegistrationFormData[K],
  ) {
    idempotencyKeyRef.current = crypto.randomUUID();
    const nextData: SellerRegistrationFormData = {
      ...formData,
      [field]: value,
      ...(field === 'businessType' && value !== 'Other'
        ? { otherBusinessType: '' }
        : {}),
    };
    setFormData(nextData);

    setErrors((prev) => {
      const updated = { ...prev };

      if (touched[field] || hasAttemptedSubmit) {
        const nextError = validateSellerField(field, nextData);
        if (nextError) {
          updated[field] = nextError;
        } else {
          delete updated[field];
        }
      }

      if (field === 'businessType' && value !== 'Other') {
        delete updated.otherBusinessType;
      }

      return updated;
    });
  }

  function handleBlur(field: SellerFormFieldName) {
    setTouched((prev) => ({ ...prev, [field]: true }));
    const fieldError = validateSellerField(field, formData);
    setErrors((prev) => {
      const updated = { ...prev };
      if (fieldError) {
        updated[field] = fieldError;
      } else {
        delete updated[field];
      }
      return updated;
    });
  }

  function handleCategoryToggle(category: MaterialCategory) {
    idempotencyKeyRef.current = crypto.randomUUID();
    const exists = formData.materialCategories.includes(category);
    const nextCategories = exists
      ? formData.materialCategories.filter((item) => item !== category)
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
      const updated = { ...prev };
      const categoryError = validateSellerField('materialCategories', nextData);
      if (categoryError) {
        updated.materialCategories = categoryError;
      } else {
        delete updated.materialCategories;
      }

      if (!nextCategories.includes('Other')) {
        delete updated.otherMaterialDetails;
      } else if (touched.otherMaterialDetails || hasAttemptedSubmit) {
        const otherError = validateSellerField('otherMaterialDetails', nextData);
        if (otherError) {
          updated.otherMaterialDetails = otherError;
        } else {
          delete updated.otherMaterialDetails;
        }
      }

      return updated;
    });
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmittingRef.current) return;

    setHasAttemptedSubmit(true);
    setSubmitError(null);

    const allTouched: Partial<Record<SellerFormFieldName, boolean>> = {};
    for (const field of SELLER_VALIDATED_FIELDS) {
      allTouched[field] = true;
    }
    setTouched((prev) => ({ ...prev, ...allTouched }));

    const validationErrors = validateSellerForm(formData);
    setErrors(validationErrors);

    const firstInvalidField = SELLER_VALIDATED_FIELDS.find(
      (field) => Boolean(validationErrors[field]),
    );

    if (firstInvalidField) {
      const elementId =
        firstInvalidField === 'materialCategories'
          ? 'seller-material-category-0'
          : firstInvalidField;
      const target = document.getElementById(elementId);
      if (target) {
        target.scrollIntoView({ behavior: 'smooth', block: 'center' });
        target.focus({ preventScroll: true });
      }
      return;
    }

    isSubmittingRef.current = true;
    setIsSubmitting(true);

    try {
      const registration = await submitSellerRegistration(
        formData,
        idempotencyKeyRef.current,
      );
      navigate('/register/success?role=seller', {
        state: { registration },
      });
    } catch (error) {
      if (error instanceof RegistrationApiError) {
        if (error.fieldErrors && Object.keys(error.fieldErrors).length > 0) {
          setErrors((prev) => ({
            ...prev,
            ...(error.fieldErrors as SellerFormErrors),
          }));
        }
        setSubmitError(error.message);
      } else {
        setSubmitError(
          'An unexpected error occurred while submitting your registration. Your entered details have been kept—please try again.',
        );
      }

      requestAnimationFrame(() => {
        submitErrorRef.current?.scrollIntoView({
          behavior: 'smooth',
          block: 'center',
        });
      });
    } finally {
      isSubmittingRef.current = false;
      setIsSubmitting(false);
    }
  }

  const errorCount = Object.keys(errors).length;

  return (
    <form onSubmit={handleSubmit} noValidate className="space-y-6">
      {hasAttemptedSubmit && errorCount > 0 && (
        <div
          role="alert"
          className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900"
        >
          <AlertCircle
            className="mt-0.5 h-5 w-5 shrink-0 text-red-700"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold">
              Please review {errorCount}{' '}
              {errorCount === 1 ? 'field' : 'fields'} before submitting.
            </p>
            <p className="mt-0.5 text-xs text-red-800">
              Required details or formatting fixes are highlighted in each
              section below.
            </p>
          </div>
        </div>
      )}

      {/* SECTION 1 — COMPANY DETAILS */}
      <Card className="border-cream-200 shadow-xs">
        <CardHeader className="border-b border-cream-200/70">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-forest-50 text-forest-800">
              <Building2 className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-forest-700">
                Section 01
              </p>
              <CardTitle className="font-display text-lg text-charcoal-900">
                Company Details
              </CardTitle>
            </div>
          </div>
          <CardDescription className="mt-2 text-charcoal-600">
            Provide your organisation&apos;s legal identity and primary
            recycling or manufacturing activity.
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-6">
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField
              id="companyName"
              label="Company / Organisation Name"
              required
              error={errors.companyName}
              className="sm:col-span-2"
            >
              <TextInput
                id="companyName"
                name="companyName"
                type="text"
                autoComplete="organization"
                placeholder="e.g. GreenCycle Polymers Pvt. Ltd."
                value={formData.companyName}
                hasError={Boolean(errors.companyName)}
                aria-describedby={getAriaDescribedBy(
                  'companyName',
                  errors.companyName,
                )}
                onChange={(e) => updateField('companyName', e.target.value)}
                onBlur={() => handleBlur('companyName')}
              />
            </FormField>

            <FormField
              id="businessType"
              label="Business Type"
              required
              error={errors.businessType}
            >
              <SelectInput
                id="businessType"
                name="businessType"
                value={formData.businessType}
                hasError={Boolean(errors.businessType)}
                aria-describedby={getAriaDescribedBy(
                  'businessType',
                  errors.businessType,
                )}
                onChange={(e) =>
                  updateField(
                    'businessType',
                    e.target.value as SellerRegistrationFormData['businessType'],
                  )
                }
                onBlur={() => handleBlur('businessType')}
              >
                <option value="">Select business type</option>
                {SELLER_BUSINESS_TYPES.map((type) => (
                  <option key={type} value={type}>
                    {type}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField
              id="industrySector"
              label="Industry / Sector"
              required
              error={errors.industrySector}
            >
              <TextInput
                id="industrySector"
                name="industrySector"
                type="text"
                placeholder="e.g. Polymer Recycling, Metal Recovery, Paper Mill"
                value={formData.industrySector}
                hasError={Boolean(errors.industrySector)}
                aria-describedby={getAriaDescribedBy(
                  'industrySector',
                  errors.industrySector,
                )}
                onChange={(e) => updateField('industrySector', e.target.value)}
                onBlur={() => handleBlur('industrySector')}
              />
            </FormField>

            {isOtherBusinessType && (
              <FormField
                id="otherBusinessType"
                label="Specify Business Type"
                required
                error={errors.otherBusinessType}
                className="sm:col-span-2"
              >
                <TextInput
                  id="otherBusinessType"
                  name="otherBusinessType"
                  type="text"
                  placeholder="e.g. Industrial Scrap Collector, Dismantling Facility"
                  value={formData.otherBusinessType}
                  hasError={Boolean(errors.otherBusinessType)}
                  aria-describedby={getAriaDescribedBy(
                    'otherBusinessType',
                    errors.otherBusinessType,
                  )}
                  onChange={(e) =>
                    updateField('otherBusinessType', e.target.value)
                  }
                  onBlur={() => handleBlur('otherBusinessType')}
                />
              </FormField>
            )}

            <FormField
              id="companyWebsite"
              label="Company Website"
              hint="Include your domain or full URL (e.g. https://www.company.in)."
              error={errors.companyWebsite}
              className="sm:col-span-2"
            >
              <TextInput
                id="companyWebsite"
                name="companyWebsite"
                type="url"
                autoComplete="url"
                placeholder="https://www.company.in"
                value={formData.companyWebsite}
                hasError={Boolean(errors.companyWebsite)}
                aria-describedby={getAriaDescribedBy(
                  'companyWebsite',
                  errors.companyWebsite,
                  true,
                )}
                onChange={(e) => updateField('companyWebsite', e.target.value)}
                onBlur={() => handleBlur('companyWebsite')}
              />
            </FormField>
          </div>
        </CardContent>
      </Card>

      {/* SECTION 2 — CONTACT DETAILS */}
      <Card className="border-cream-200 shadow-xs">
        <CardHeader className="border-b border-cream-200/70">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-forest-50 text-forest-800">
              <UserRound className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-forest-700">
                Section 02
              </p>
              <CardTitle className="font-display text-lg text-charcoal-900">
                Contact Details
              </CardTitle>
            </div>
          </div>
          <CardDescription className="mt-2 text-charcoal-600">
            Specify the authorised sales or plant operations contact for buyer
            introductions.
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-6">
          <div className="grid gap-5 sm:grid-cols-2">
            <FormField
              id="contactName"
              label="Contact Person Name"
              required
              error={errors.contactName}
            >
              <TextInput
                id="contactName"
                name="contactName"
                type="text"
                autoComplete="name"
                placeholder="e.g. Ananya Deshmukh"
                value={formData.contactName}
                hasError={Boolean(errors.contactName)}
                aria-describedby={getAriaDescribedBy(
                  'contactName',
                  errors.contactName,
                )}
                onChange={(e) => updateField('contactName', e.target.value)}
                onBlur={() => handleBlur('contactName')}
              />
            </FormField>

            <FormField
              id="designation"
              label="Designation"
              error={errors.designation}
            >
              <TextInput
                id="designation"
                name="designation"
                type="text"
                autoComplete="organization-title"
                placeholder="e.g. Head of Commercial Sales"
                value={formData.designation}
                hasError={Boolean(errors.designation)}
                onChange={(e) => updateField('designation', e.target.value)}
              />
            </FormField>

            <FormField
              id="businessEmail"
              label="Business Email"
              required
              error={errors.businessEmail}
              className="sm:col-span-2"
            >
              <TextInput
                id="businessEmail"
                name="businessEmail"
                type="email"
                autoComplete="email"
                placeholder="e.g. sales@company.in"
                value={formData.businessEmail}
                hasError={Boolean(errors.businessEmail)}
                aria-describedby={getAriaDescribedBy(
                  'businessEmail',
                  errors.businessEmail,
                )}
                onChange={(e) => updateField('businessEmail', e.target.value)}
                onBlur={() => handleBlur('businessEmail')}
              />
            </FormField>

            <FormField
              id="phoneNumber"
              label="Phone Number"
              required
              hint="10-digit Indian mobile number (with or without +91)."
              error={errors.phoneNumber}
            >
              <TextInput
                id="phoneNumber"
                name="phoneNumber"
                type="tel"
                inputMode="tel"
                autoComplete="tel"
                placeholder="+91 98765 43210"
                value={formData.phoneNumber}
                hasError={Boolean(errors.phoneNumber)}
                aria-describedby={getAriaDescribedBy(
                  'phoneNumber',
                  errors.phoneNumber,
                  true,
                )}
                onChange={(e) => updateField('phoneNumber', e.target.value)}
                onBlur={() => handleBlur('phoneNumber')}
              />
            </FormField>

            <FormField
              id="alternatePhoneNumber"
              label="Alternate Phone Number"
              hint="Optional secondary contact number."
              error={errors.alternatePhoneNumber}
            >
              <TextInput
                id="alternatePhoneNumber"
                name="alternatePhoneNumber"
                type="tel"
                inputMode="tel"
                placeholder="+91 98765 00000"
                value={formData.alternatePhoneNumber}
                hasError={Boolean(errors.alternatePhoneNumber)}
                aria-describedby={getAriaDescribedBy(
                  'alternatePhoneNumber',
                  errors.alternatePhoneNumber,
                  true,
                )}
                onChange={(e) =>
                  updateField('alternatePhoneNumber', e.target.value)
                }
                onBlur={() => handleBlur('alternatePhoneNumber')}
              />
            </FormField>
          </div>
        </CardContent>
      </Card>

      {/* SECTION 3 — MATERIAL AVAILABILITY */}
      <Card className="border-cream-200 shadow-xs">
        <CardHeader className="border-b border-cream-200/70">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-forest-50 text-forest-800">
              <PackageCheck className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-forest-700">
                Section 03
              </p>
              <CardTitle className="font-display text-lg text-charcoal-900">
                Material Availability
              </CardTitle>
            </div>
          </div>
          <CardDescription className="mt-2 text-charcoal-600">
            Select all recycled material categories you can supply and describe
            available volumes, grades, and order minimums.
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-6 space-y-6">
          <fieldset>
            <legend className="text-sm font-medium text-charcoal-900">
              Material Categories{' '}
              <span className="text-red-700" aria-hidden="true">
                *
              </span>
            </legend>
            <p className="mt-1 text-xs text-charcoal-500">
              Select one or more recycled material categories you supply.
            </p>

            <div className="mt-3 grid gap-2.5 sm:grid-cols-2">
              {MATERIAL_CATEGORIES.map((category, index) => {
                const checked = formData.materialCategories.includes(category);
                const checkboxId = `seller-material-category-${index}`;
                return (
                  <label
                    key={category}
                    htmlFor={checkboxId}
                    className={`flex cursor-pointer items-center gap-3 rounded-md border px-3.5 py-2.5 text-sm transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-forest-700 has-[:focus-visible]:ring-offset-1 ${
                      checked
                        ? 'border-forest-700 bg-forest-50/80 font-medium text-forest-950'
                        : 'border-cream-300 bg-white text-charcoal-800 hover:border-forest-700/40 hover:bg-cream-50'
                    }`}
                  >
                    <input
                      id={checkboxId}
                      type="checkbox"
                      checked={checked}
                      onChange={() => handleCategoryToggle(category)}
                      className="sr-only"
                    />
                    <span
                      aria-hidden="true"
                      className={`flex h-4 w-4 shrink-0 items-center justify-center rounded border transition-colors ${
                        checked
                          ? 'border-forest-800 bg-forest-800 text-white'
                          : 'border-cream-300 bg-white'
                      }`}
                    >
                      {checked && <Check className="h-3 w-3" />}
                    </span>
                    <span className="leading-snug">{category}</span>
                  </label>
                );
              })}
            </div>

            {errors.materialCategories && (
              <p
                role="alert"
                className="mt-2 flex items-start gap-1.5 text-xs font-medium text-red-700"
              >
                <AlertCircle
                  className="mt-0.5 h-3.5 w-3.5 shrink-0"
                  aria-hidden="true"
                />
                <span>{errors.materialCategories}</span>
              </p>
            )}
          </fieldset>

          {isOtherMaterialSelected && (
            <FormField
              id="otherMaterialDetails"
              label="Specify Other Material"
              required
              hint="Describe the recycled material category not listed above."
              error={errors.otherMaterialDetails}
            >
              <TextInput
                id="otherMaterialDetails"
                name="otherMaterialDetails"
                type="text"
                placeholder="e.g. Reclaimed industrial cotton textiles, wood pallets"
                value={formData.otherMaterialDetails}
                hasError={Boolean(errors.otherMaterialDetails)}
                aria-describedby={getAriaDescribedBy(
                  'otherMaterialDetails',
                  errors.otherMaterialDetails,
                  true,
                )}
                onChange={(e) =>
                  updateField('otherMaterialDetails', e.target.value)
                }
                onBlur={() => handleBlur('otherMaterialDetails')}
              />
            </FormField>
          )}

          <FormField
            id="materialSpecifications"
            label="Material Specifications / Grade"
            required
            hint="Include polymer/alloy grade, form (bales, flakes, pellets, cullet), colour, or purity details."
            error={errors.materialSpecifications}
          >
            <TextAreaInput
              id="materialSpecifications"
              name="materialSpecifications"
              rows={3}
              placeholder="e.g. Hot-washed clear PET flakes, <1% PVC contamination, packed in 500 kg jumbo bags"
              value={formData.materialSpecifications}
              hasError={Boolean(errors.materialSpecifications)}
              aria-describedby={getAriaDescribedBy(
                'materialSpecifications',
                errors.materialSpecifications,
                true,
              )}
              onChange={(e) =>
                updateField('materialSpecifications', e.target.value)
              }
              onBlur={() => handleBlur('materialSpecifications')}
            />
          </FormField>

          <div className="grid gap-5 sm:grid-cols-2">
            <FormField
              id="availableQuantity"
              label="Available Quantity"
              required
              error={errors.availableQuantity}
            >
              <TextInput
                id="availableQuantity"
                name="availableQuantity"
                type="number"
                min="0.01"
                step="any"
                inputMode="decimal"
                placeholder="e.g. 120"
                value={formData.availableQuantity}
                hasError={Boolean(errors.availableQuantity)}
                aria-describedby={getAriaDescribedBy(
                  'availableQuantity',
                  errors.availableQuantity,
                )}
                onChange={(e) =>
                  updateField('availableQuantity', e.target.value)
                }
                onBlur={() => handleBlur('availableQuantity')}
              />
            </FormField>

            <FormField id="unit" label="Unit" required>
              <TextInput
                id="unit"
                name="unit"
                type="text"
                value={formData.unit}
                readOnly
                disabled
                aria-readonly="true"
              />
            </FormField>

            <FormField
              id="minimumOrderQuantity"
              label="Minimum Order Quantity"
              required
              hint="Minimum dispatch lot size in tonnes."
              error={errors.minimumOrderQuantity}
            >
              <TextInput
                id="minimumOrderQuantity"
                name="minimumOrderQuantity"
                type="number"
                min="0.01"
                step="any"
                inputMode="decimal"
                placeholder="e.g. 10"
                value={formData.minimumOrderQuantity}
                hasError={Boolean(errors.minimumOrderQuantity)}
                aria-describedby={getAriaDescribedBy(
                  'minimumOrderQuantity',
                  errors.minimumOrderQuantity,
                  true,
                )}
                onChange={(e) =>
                  updateField('minimumOrderQuantity', e.target.value)
                }
                onBlur={() => handleBlur('minimumOrderQuantity')}
              />
            </FormField>

            <FormField
              id="supplyFrequency"
              label="Supply Frequency"
              required
              error={errors.supplyFrequency}
            >
              <SelectInput
                id="supplyFrequency"
                name="supplyFrequency"
                value={formData.supplyFrequency}
                hasError={Boolean(errors.supplyFrequency)}
                aria-describedby={getAriaDescribedBy(
                  'supplyFrequency',
                  errors.supplyFrequency,
                )}
                onChange={(e) =>
                  updateField(
                    'supplyFrequency',
                    e.target
                      .value as SellerRegistrationFormData['supplyFrequency'],
                  )
                }
                onBlur={() => handleBlur('supplyFrequency')}
              >
                <option value="">Select supply frequency</option>
                {SUPPLY_FREQUENCIES.map((freq) => (
                  <option key={freq} value={freq}>
                    {freq}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField
              id="indicativePrice"
              label="Indicative Selling Price (₹ per tonne)"
              error={errors.indicativePrice}
            >
              <TextInput
                id="indicativePrice"
                name="indicativePrice"
                type="text"
                placeholder="e.g. ₹48,000 – ₹52,000 ex-works"
                value={formData.indicativePrice}
                hasError={Boolean(errors.indicativePrice)}
                onChange={(e) =>
                  updateField('indicativePrice', e.target.value)
                }
              />
            </FormField>

            <FormField
              id="certifications"
              label="Certifications / Supporting Documentation"
              hint="List any applicable registrations or quality documents you hold."
            >
              <TextInput
                id="certifications"
                name="certifications"
                type="text"
                placeholder="e.g. SPCB consent, CPCB EPR registration, ISO 9001"
                value={formData.certifications}
                onChange={(e) => updateField('certifications', e.target.value)}
              />
            </FormField>
          </div>

          <FormField
            id="additionalMaterialInfo"
            label="Additional Material Information"
            hint="Optional details on packaging formats, loading facilities, or sample availability."
          >
            <TextAreaInput
              id="additionalMaterialInfo"
              name="additionalMaterialInfo"
              rows={3}
              placeholder="e.g. Samples available for lab testing; container or truck loading available"
              value={formData.additionalMaterialInfo}
              onChange={(e) =>
                updateField('additionalMaterialInfo', e.target.value)
              }
            />
          </FormField>
        </CardContent>
      </Card>

      {/* SECTION 4 — LOCATION & ADDITIONAL INFORMATION */}
      <Card className="border-cream-200 shadow-xs">
        <CardHeader className="border-b border-cream-200/70">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-forest-50 text-forest-800">
              <MapPin className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-forest-700">
                Section 04
              </p>
              <CardTitle className="font-display text-lg text-charcoal-900">
                Location &amp; Additional Information
              </CardTitle>
            </div>
          </div>
          <CardDescription className="mt-2 text-charcoal-600">
            Specify the dispatch facility or warehouse location for regional
            buyer matching.
          </CardDescription>
        </CardHeader>

        <CardContent className="pt-6 space-y-5">
          <div className="grid gap-5 sm:grid-cols-3">
            <FormField
              id="state"
              label="State"
              required
              error={errors.state}
            >
              <SelectInput
                id="state"
                name="state"
                value={formData.state}
                hasError={Boolean(errors.state)}
                aria-describedby={getAriaDescribedBy('state', errors.state)}
                onChange={(e) => updateField('state', e.target.value)}
                onBlur={() => handleBlur('state')}
              >
                <option value="">Select state / UT</option>
                {INDIAN_STATES_AND_UTS.map((stateName) => (
                  <option key={stateName} value={stateName}>
                    {stateName}
                  </option>
                ))}
              </SelectInput>
            </FormField>

            <FormField
              id="city"
              label="City"
              required
              error={errors.city}
            >
              <TextInput
                id="city"
                name="city"
                type="text"
                autoComplete="address-level2"
                placeholder="e.g. Ahmedabad"
                value={formData.city}
                hasError={Boolean(errors.city)}
                aria-describedby={getAriaDescribedBy('city', errors.city)}
                onChange={(e) => updateField('city', e.target.value)}
                onBlur={() => handleBlur('city')}
              />
            </FormField>

            <FormField
              id="pinCode"
              label="PIN Code"
              required
              error={errors.pinCode}
            >
              <TextInput
                id="pinCode"
                name="pinCode"
                type="text"
                inputMode="numeric"
                maxLength={6}
                autoComplete="postal-code"
                placeholder="e.g. 382445"
                value={formData.pinCode}
                hasError={Boolean(errors.pinCode)}
                aria-describedby={getAriaDescribedBy('pinCode', errors.pinCode)}
                onChange={(e) => {
                  const digitsOnly = e.target.value.replace(/\D/g, '').slice(0, 6);
                  updateField('pinCode', digitsOnly);
                }}
                onBlur={() => handleBlur('pinCode')}
              />
            </FormField>
          </div>

          <FormField
            id="facilityAddress"
            label="Facility / Warehouse Address"
            required
            error={errors.facilityAddress}
          >
            <TextAreaInput
              id="facilityAddress"
              name="facilityAddress"
              rows={3}
              autoComplete="street-address"
              placeholder="Plot / Survey No., GIDC / MIDC Industrial Estate, Street Address"
              value={formData.facilityAddress}
              hasError={Boolean(errors.facilityAddress)}
              aria-describedby={getAriaDescribedBy(
                'facilityAddress',
                errors.facilityAddress,
              )}
              onChange={(e) => updateField('facilityAddress', e.target.value)}
              onBlur={() => handleBlur('facilityAddress')}
            />
          </FormField>

          <FormField
            id="additionalInformation"
            label="Additional Information"
            hint="Any commercial preferences, dispatch lead times, or context for the Green Permits team."
          >
            <TextAreaInput
              id="additionalInformation"
              name="additionalInformation"
              rows={3}
              placeholder="Optional notes regarding dispatch schedules, payment preferences, or logistics arrangements"
              value={formData.additionalInformation}
              onChange={(e) =>
                updateField('additionalInformation', e.target.value)
              }
            />
          </FormField>
        </CardContent>
      </Card>

      {submitError && (
        <div
          ref={submitErrorRef}
          role="alert"
          aria-live="assertive"
          className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900"
        >
          <AlertCircle
            className="mt-0.5 h-5 w-5 shrink-0 text-red-700"
            aria-hidden="true"
          />
          <div>
            <p className="font-semibold">Unable to submit registration</p>
            <p className="mt-0.5 text-xs leading-relaxed text-red-800">
              {submitError}
            </p>
          </div>
        </div>
      )}

      {/* FORM SUBMISSION BAR */}
      <div className="rounded-lg border border-cream-200 bg-white p-5 sm:p-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <p className="max-w-xl text-xs leading-relaxed text-charcoal-600">
            Submitted seller material details are reviewed by the Green Permits
            team before making suitable business introductions.
          </p>

          <div className="flex flex-col-reverse gap-3 sm:flex-row sm:items-center sm:shrink-0">
            <ButtonLink
              to="/"
              variant="outline"
              size="lg"
              className="w-full sm:w-auto"
            >
              Back to Home
            </ButtonLink>
            <Button
              type="submit"
              variant="primary"
              size="lg"
              disabled={isSubmitting}
              aria-busy={isSubmitting}
              className="w-full sm:w-auto"
            >
              {isSubmitting ? (
                <>
                  <Loader2
                    className="h-4 w-4 animate-spin"
                    aria-hidden="true"
                  />
                  Submitting...
                </>
              ) : (
                <>
                  Submit Registration
                  <ArrowRight className="h-4 w-4" aria-hidden="true" />
                </>
              )}
            </Button>
          </div>
        </div>
      </div>
    </form>
  );
}
