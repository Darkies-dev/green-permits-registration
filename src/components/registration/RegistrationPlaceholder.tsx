import { ArrowLeft, ArrowRight, Clock } from 'lucide-react';
import { Badge } from '../ui/Badge';
import { ButtonLink } from '../ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardFooter,
  CardHeader,
  CardTitle,
} from '../ui/Card';
import type { ParticipantRole, PlannedSection } from '../../types/registration';

interface RegistrationPlaceholderProps {
  role: ParticipantRole;
  title: string;
  subtitle: string;
  plannedSections: PlannedSection[];
}

export function RegistrationPlaceholder({
  role,
  title,
  subtitle,
  plannedSections,
}: RegistrationPlaceholderProps) {
  const roleLabel = role === 'buyer' ? 'Buyer Track' : 'Seller Track';
  const alternatePath =
    role === 'buyer' ? '/register/seller' : '/register/buyer';
  const alternateLabel =
    role === 'buyer'
      ? 'Switch to Seller Registration'
      : 'Switch to Buyer Registration';

  return (
    <div className="mx-auto max-w-4xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="mb-8">
        <LinkBack />
        <div className="mt-4 flex flex-wrap items-center gap-2.5">
          <Badge variant="emerald">{roleLabel}</Badge>
          <Badge variant="amber">
            <Clock className="h-3 w-3" aria-hidden="true" />
            Placeholder Page
          </Badge>
        </div>
        <h1 className="mt-3 text-3xl font-bold tracking-tight text-slate-900 sm:text-4xl">
          {title}
        </h1>
        <p className="mt-3 max-w-2xl text-base leading-relaxed text-slate-600">
          {subtitle}
        </p>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Upcoming Registration Form</CardTitle>
          <CardDescription>
            This registration route is wired up and ready. Interactive form
            inputs, validation, and submission handling will be added in the
            next milestone.
          </CardDescription>
        </CardHeader>

        <CardContent>
          <div className="grid gap-4 sm:grid-cols-2">
            {plannedSections.map((section) => (
              <div
                key={section.title}
                className="rounded-lg border border-slate-200 bg-slate-50/70 p-4"
              >
                <h3 className="text-sm font-semibold text-slate-900">
                  {section.title}
                </h3>
                <p className="mt-1 text-xs leading-relaxed text-slate-600">
                  {section.description}
                </p>
                <ul className="mt-3 space-y-1.5">
                  {section.fields.map((field) => (
                    <li
                      key={field}
                      className="flex items-center gap-2 text-xs text-slate-700"
                    >
                      <span
                        className="h-1.5 w-1.5 rounded-full bg-emerald-600"
                        aria-hidden="true"
                      />
                      {field}
                    </li>
                  ))}
                </ul>
              </div>
            ))}
          </div>
        </CardContent>

        <CardFooter className="justify-between">
          <ButtonLink to={alternatePath} variant="outline" size="md">
            {alternateLabel}
          </ButtonLink>
          <ButtonLink
            to={`/register/success?role=${role}`}
            variant="primary"
            size="md"
          >
            Preview Success Page
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </ButtonLink>
        </CardFooter>
      </Card>
    </div>
  );
}

function LinkBack() {
  return (
    <ButtonLink to="/" variant="ghost" size="sm" className="-ml-3">
      <ArrowLeft className="h-4 w-4" aria-hidden="true" />
      Back to Portal Home
    </ButtonLink>
  );
}
