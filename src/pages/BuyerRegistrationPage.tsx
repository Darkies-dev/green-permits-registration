import { ArrowLeft } from 'lucide-react';
import { BuyerRegistrationForm } from '../components/registration/BuyerRegistrationForm';
import { ButtonLink } from '../components/ui/Button';

export function BuyerRegistrationPage() {
  return (
    <div className="bg-cream-50">
      <div className="border-b border-cream-200 bg-cream-100">
        <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
          <ButtonLink to="/" variant="ghost" size="sm" className="-ml-3">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Home
          </ButtonLink>

          <div className="mt-4 flex flex-wrap items-center gap-2.5">
            <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-forest-700">
              <span
                className="h-1.5 w-1.5 rounded-full bg-forest-700"
                aria-hidden="true"
              />
              Buyer Registration
            </span>
          </div>

          <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-charcoal-900 sm:text-4xl">
            Register Your Material Procurement Requirements
          </h1>
          <p className="mt-3 max-w-2xl text-base leading-relaxed text-charcoal-700">
            Complete the four sections below to submit your organisation&apos;s
            recycled material requirements. Green Permits reviews submitted
            buyer profiles before making suitable business introductions.
          </p>
        </div>
      </div>

      <div className="mx-auto max-w-4xl px-4 py-10 sm:px-6 sm:py-12 lg:px-8">
        <BuyerRegistrationForm />
      </div>
    </div>
  );
}
