import { AlertTriangle, Loader2, X } from 'lucide-react';
import { Button } from '../ui/Button';
import type { AdminRegistrationSummary } from '../../services/employeeApi';

interface ArchiveConfirmModalProps {
  target: AdminRegistrationSummary | null;
  isSubmitting: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}

export function ArchiveConfirmModal({
  target,
  isSubmitting,
  onCancel,
  onConfirm,
}: ArchiveConfirmModalProps) {
  if (!target) return null;

  const sheetTabName = target.registrationType === 'buyer' ? 'Buyers' : 'Sellers';

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="archive-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal-950/55 p-4 backdrop-blur-xs"
    >
      <div className="w-full max-w-lg rounded-xl border border-cream-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-cream-200 p-5 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg bg-red-50 text-red-700">
              <AlertTriangle className="h-5 w-5" aria-hidden="true" />
            </span>
            <div>
              <h2
                id="archive-modal-title"
                className="font-display text-lg font-semibold text-charcoal-900"
              >
                Archive Registration
              </h2>
              <p className="font-mono text-xs text-charcoal-500">
                {target.registrationId}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onCancel}
            disabled={isSubmitting}
            aria-label="Close confirmation dialog"
            className="cursor-pointer rounded-md p-1.5 text-charcoal-500 hover:bg-cream-100 hover:text-charcoal-900 disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-3 p-5 text-sm leading-relaxed text-charcoal-700 sm:px-6">
          <p>
            Are you sure you want to archive{' '}
            <strong className="text-charcoal-900">{target.companyName}</strong>?
          </p>
          <ul className="space-y-1.5 rounded-lg border border-cream-200 bg-cream-50 p-3.5 text-xs text-charcoal-700">
            <li>
              &bull; The record will be soft-deleted (archived) in SQLite and
              kept for future restoration.
            </li>
            <li>
              &bull; It will be removed from active dashboard totals and default
              Excel exports.
            </li>
            <li>
              &bull; Its row will be removed from the{' '}
              <strong>{sheetTabName}</strong> worksheet in Google Sheets.
            </li>
          </ul>
        </div>

        <div className="flex flex-col-reverse gap-2.5 border-t border-cream-200 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
          <Button
            variant="outline"
            size="md"
            onClick={onCancel}
            disabled={isSubmitting}
          >
            Cancel
          </Button>
          <button
            type="button"
            onClick={onConfirm}
            disabled={isSubmitting}
            className="inline-flex h-10 cursor-pointer items-center justify-center gap-2 rounded-md bg-red-700 px-4.5 text-sm font-medium text-white transition-colors hover:bg-red-800 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-red-700 focus-visible:ring-offset-2 disabled:opacity-50"
          >
            {isSubmitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                Archiving...
              </>
            ) : (
              'Confirm Archive'
            )}
          </button>
        </div>
      </div>
    </div>
  );
}
