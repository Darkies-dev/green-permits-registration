import {
  ArrowLeft,
  CheckCircle2,
  ClipboardCheck,
  Info,
} from 'lucide-react';
import { useLocation } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { ButtonLink } from '../components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '../components/ui/Card';
import type { RegistrationSuccessResponse } from '../services/registrationApi';

interface SuccessLocationState {
  registration?: RegistrationSuccessResponse;
}

function isValidRegistrationDetails(
  value: unknown,
): value is RegistrationSuccessResponse {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  return (
    typeof candidate.registrationId === 'string' &&
    candidate.registrationId.length > 0 &&
    (candidate.registrationType === 'buyer' ||
      candidate.registrationType === 'seller') &&
    typeof candidate.submittedAt === 'string' &&
    candidate.submittedAt.length > 0 &&
    typeof candidate.status === 'string' &&
    candidate.status.length > 0
  );
}

function formatSubmissionTimestamp(isoTimestamp: string): string {
  const hasTimezone = /(?:Z|[+-]\d{2}:\d{2})$/i.test(isoTimestamp);
  const normalized = hasTimezone ? isoTimestamp : `${isoTimestamp}Z`;
  const parsed = new Date(normalized);

  if (Number.isNaN(parsed.getTime())) {
    return isoTimestamp;
  }

  return new Intl.DateTimeFormat('en-IN', {
    dateStyle: 'medium',
    timeStyle: 'short',
  }).format(parsed);
}

function formatStatusLabel(status: string): string {
  if (!status) return 'Received';
  return status.charAt(0).toUpperCase() + status.slice(1);
}

export function RegistrationSuccessPage() {
  const location = useLocation();
  const state = location.state as SuccessLocationState | null;
  const registration = isValidRegistrationDetails(state?.registration)
    ? state.registration
    : null;

  if (!registration) {
    return (
      <div className="bg-cream-50">
        <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6 sm:py-18 lg:px-8">
          <Card className="border-cream-200 shadow-xs">
            <CardHeader className="text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-cream-100 text-forest-800">
                <Info className="h-6 w-6" aria-hidden="true" />
              </div>
              <CardTitle className="mt-4 font-display text-2xl font-bold text-charcoal-900">
                No Active Registration Confirmation
              </CardTitle>
              <CardDescription className="mx-auto max-w-md text-charcoal-600">
                Registration confirmation details are displayed immediately
                after submitting the Buyer or Seller form. If you opened this
                link directly or refreshed the page, no submission details are
                currently loaded.
              </CardDescription>
            </CardHeader>

            <CardFooter className="justify-center border-cream-200">
              <ButtonLink to="/" variant="primary">
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                Return to Home
              </ButtonLink>
              <ButtonLink to="/register/buyer" variant="outline">
                Buyer Registration
              </ButtonLink>
              <ButtonLink to="/register/seller" variant="outline">
                Seller Registration
              </ButtonLink>
            </CardFooter>
          </Card>
        </div>
      </div>
    );
  }

  const roleLabel =
    registration.registrationType === 'buyer' ? 'Buyer' : 'Seller';
  const formattedTime = formatSubmissionTimestamp(registration.submittedAt);
  const statusLabel = formatStatusLabel(registration.status);

  return (
    <div className="bg-cream-50">
      <div className="mx-auto max-w-2xl px-4 py-14 sm:px-6 sm:py-18 lg:px-8">
        <Card className="border-cream-200 shadow-xs">
          <CardHeader className="text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-forest-100 text-forest-800">
              <CheckCircle2 className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="mt-4 flex justify-center">
              <Badge variant="emerald">{roleLabel} Registration</Badge>
            </div>
            <CardTitle className="mt-3 font-display text-2xl font-bold text-charcoal-900 sm:text-3xl">
              Registration Successfully Received
            </CardTitle>
            <CardDescription className="mx-auto max-w-md text-charcoal-700">
              Green Permits has received your registration and will review the
              submitted information.
            </CardDescription>
          </CardHeader>

          <CardContent className="space-y-5">
            <dl className="divide-y divide-cream-200 rounded-lg border border-cream-200 bg-cream-50 px-4 sm:px-5">
              <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-xs font-medium uppercase tracking-wider text-charcoal-500">
                  Registration ID
                </dt>
                <dd className="font-mono text-sm font-semibold text-forest-900">
                  {registration.registrationId}
                </dd>
              </div>
              <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-xs font-medium uppercase tracking-wider text-charcoal-500">
                  Registration Type
                </dt>
                <dd className="text-sm font-medium text-charcoal-900">
                  {roleLabel}
                </dd>
              </div>
              <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-xs font-medium uppercase tracking-wider text-charcoal-500">
                  Submission Date &amp; Time
                </dt>
                <dd className="text-sm font-medium text-charcoal-900">
                  {formattedTime}
                </dd>
              </div>
              <div className="flex flex-col gap-1 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-xs font-medium uppercase tracking-wider text-charcoal-500">
                  Current Status
                </dt>
                <dd>
                  <Badge variant="emerald">{statusLabel}</Badge>
                </dd>
              </div>
            </dl>

            <div className="rounded-lg border border-cream-200 bg-white p-4">
              <div className="flex items-start gap-3">
                <ClipboardCheck
                  className="mt-0.5 h-5 w-5 shrink-0 text-forest-700"
                  aria-hidden="true"
                />
                <div className="space-y-1 text-sm">
                  <p className="font-semibold text-charcoal-900">
                    What happens next
                  </p>
                  <p className="leading-relaxed text-charcoal-600">
                    Our team will review your submitted profile details and
                    reach out using your provided contact information regarding
                    suitable business introductions.
                  </p>
                </div>
              </div>
            </div>
          </CardContent>

          <CardFooter className="justify-center border-cream-200">
            <ButtonLink to="/" variant="primary">
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              Return to Home
            </ButtonLink>
            <ButtonLink to="/register/buyer" variant="outline">
              Buyer Registration
            </ButtonLink>
            <ButtonLink to="/register/seller" variant="outline">
              Seller Registration
            </ButtonLink>
          </CardFooter>
        </Card>
      </div>
    </div>
  );
}
