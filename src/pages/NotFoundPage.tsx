import { ArrowLeft } from 'lucide-react';
import { ButtonLink } from '../components/ui/Button';

export function NotFoundPage() {
  return (
    <div className="mx-auto max-w-xl px-4 py-20 text-center sm:px-6">
      <p className="text-sm font-semibold text-emerald-700">404</p>
      <h1 className="mt-2 text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
        Page not found
      </h1>
      <p className="mt-3 text-sm text-slate-600">
        The route you visited does not exist in the Green Permits Registration
        Portal.
      </p>
      <div className="mt-6">
        <ButtonLink to="/" variant="primary">
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          Back to Portal Home
        </ButtonLink>
      </div>
    </div>
  );
}
