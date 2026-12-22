import { useEffect, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Loader2,
  RefreshCw,
  X,
} from 'lucide-react';
import { Badge } from '../ui/Badge';
import { Button } from '../ui/Button';
import type {
  ReconciliationMismatchItem,
  ReconciliationPreviewResponse,
  RegistrationType,
} from '../../services/employeeApi';

interface ReconciliationModalProps {
  isOpen: boolean;
  isLoading: boolean;
  isArchiving: boolean;
  errorMessage: string | null;
  preview: ReconciliationPreviewResponse | null;
  onClose: () => void;
  onRefresh: () => void;
  onArchiveSelected: (
    items: Array<{ registrationType: RegistrationType; registrationId: string }>,
  ) => void;
}

export function ReconciliationModal({
  isOpen,
  isLoading,
  isArchiving,
  errorMessage,
  preview,
  onClose,
  onRefresh,
  onArchiveSelected,
}: ReconciliationModalProps) {
  const [selectedIds, setSelectedIds] = useState<string[]>([]);

  useEffect(() => {
    setSelectedIds([]);
  }, [preview, isOpen]);

  if (!isOpen) return null;

  const mismatches = preview?.mismatches ?? [];

  function toggleId(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id],
    );
  }

  function toggleAll() {
    if (selectedIds.length === mismatches.length) {
      setSelectedIds([]);
    } else {
      setSelectedIds(mismatches.map((m) => m.registrationId));
    }
  }

  function handleArchiveClick() {
    const selectedItems = mismatches
      .filter((m) => selectedIds.includes(m.registrationId))
      .map((m) => ({
        registrationType: m.registrationType,
        registrationId: m.registrationId,
      }));
    if (selectedItems.length > 0) {
      onArchiveSelected(selectedItems);
    }
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="reconciliation-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-charcoal-950/55 p-4 backdrop-blur-xs"
    >
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col rounded-xl border border-cream-200 bg-white shadow-xl">
        <div className="flex items-start justify-between gap-4 border-b border-cream-200 p-5 sm:px-6">
          <div>
            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-forest-700">
              Admin Reconciliation
            </p>
            <h2
              id="reconciliation-modal-title"
              className="mt-1 font-display text-lg font-semibold text-charcoal-900"
            >
              Compare Active SQLite Records with Google Sheets
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-charcoal-600">
              Identifies active SQLite registrations whose IDs are missing from
              the Buyers or Sellers Google Sheets tabs. Nothing is modified
              until you confirm archiving selected records.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={isArchiving}
            aria-label="Close reconciliation dialog"
            className="cursor-pointer rounded-md p-1.5 text-charcoal-500 hover:bg-cream-100 hover:text-charcoal-900 disabled:opacity-50"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="flex-1 space-y-4 overflow-y-auto p-5 sm:px-6">
          {isLoading ? (
            <div className="flex flex-col items-center justify-center py-12 text-center">
              <Loader2
                className="h-6 w-6 animate-spin text-forest-800"
                aria-hidden="true"
              />
              <p className="mt-3 text-sm text-charcoal-600">
                Reading Buyers and Sellers registration IDs from Google Sheets...
              </p>
            </div>
          ) : errorMessage ? (
            <div
              role="alert"
              className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900"
            >
              <AlertCircle
                className="mt-0.5 h-5 w-5 shrink-0 text-red-700"
                aria-hidden="true"
              />
              <div>
                <p className="font-semibold">Comparison unavailable</p>
                <p className="mt-0.5 text-xs leading-relaxed text-red-800">
                  {errorMessage}
                </p>
              </div>
            </div>
          ) : preview ? (
            <>
              <div className="grid gap-3 sm:grid-cols-4">
                <div className="rounded-lg border border-cream-200 bg-cream-50 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-charcoal-500">
                    Active SQLite Buyers
                  </p>
                  <p className="mt-1 font-display text-xl font-bold text-charcoal-900">
                    {preview.activeBuyerCount}
                  </p>
                </div>
                <div className="rounded-lg border border-cream-200 bg-cream-50 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-charcoal-500">
                    Sheets Buyers Tab
                  </p>
                  <p className="mt-1 font-display text-xl font-bold text-charcoal-900">
                    {preview.sheetBuyerCount}
                  </p>
                </div>
                <div className="rounded-lg border border-cream-200 bg-cream-50 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-charcoal-500">
                    Active SQLite Sellers
                  </p>
                  <p className="mt-1 font-display text-xl font-bold text-charcoal-900">
                    {preview.activeSellerCount}
                  </p>
                </div>
                <div className="rounded-lg border border-cream-200 bg-cream-50 p-3">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-charcoal-500">
                    Sheets Sellers Tab
                  </p>
                  <p className="mt-1 font-display text-xl font-bold text-charcoal-900">
                    {preview.sheetSellerCount}
                  </p>
                </div>
              </div>

              {mismatches.length === 0 ? (
                <div className="flex items-center gap-3 rounded-lg border border-forest-200 bg-forest-50 p-4 text-sm text-forest-900">
                  <CheckCircle2
                    className="h-5 w-5 shrink-0 text-forest-700"
                    aria-hidden="true"
                  />
                  <span>
                    All active SQLite buyer and seller registrations are present
                    in Google Sheets. No mismatches found.
                  </span>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-sm font-medium text-charcoal-900">
                      {mismatches.length} active registration
                      {mismatches.length === 1 ? '' : 's'} missing from Google
                      Sheets:
                    </p>
                    <button
                      type="button"
                      onClick={toggleAll}
                      className="cursor-pointer text-xs font-semibold text-forest-800 hover:underline"
                    >
                      {selectedIds.length === mismatches.length
                        ? 'Deselect all'
                        : 'Select all'}
                    </button>
                  </div>

                  <div className="divide-y divide-cream-200 rounded-lg border border-cream-200">
                    {mismatches.map((item: ReconciliationMismatchItem) => {
                      const checked = selectedIds.includes(item.registrationId);
                      return (
                        <label
                          key={item.registrationId}
                          className={`flex cursor-pointer items-start gap-3 p-3.5 text-sm transition-colors ${
                            checked ? 'bg-forest-50/70' : 'hover:bg-cream-50'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() => toggleId(item.registrationId)}
                            className="sr-only"
                          />
                          <span
                            aria-hidden="true"
                            className={`mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded border ${
                              checked
                                ? 'border-forest-800 bg-forest-800 text-white'
                                : 'border-cream-300 bg-white'
                            }`}
                          >
                            {checked && <Check className="h-3 w-3" />}
                          </span>
                          <div className="min-w-0 flex-1">
                            <div className="flex flex-wrap items-center gap-2">
                              <span className="font-mono text-xs font-semibold text-forest-900">
                                {item.registrationId}
                              </span>
                              <Badge
                                variant={
                                  item.registrationType === 'buyer'
                                    ? 'emerald'
                                    : 'neutral'
                                }
                              >
                                {item.registrationType === 'buyer'
                                  ? 'Buyer'
                                  : 'Seller'}
                              </Badge>
                              {item.syncStatus && (
                                <Badge variant="amber">
                                  Sync: {item.syncStatus}
                                </Badge>
                              )}
                            </div>
                            <p className="mt-1 font-medium text-charcoal-900">
                              {item.companyName}
                            </p>
                            <p className="text-xs text-charcoal-600">
                              {item.contactName} &middot; {item.city},{' '}
                              {item.state}
                            </p>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>

        <div className="flex flex-col-reverse gap-2.5 border-t border-cream-200 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <Button
            variant="outline"
            size="md"
            onClick={onRefresh}
            disabled={isLoading || isArchiving}
          >
            <RefreshCw
              className={`h-4 w-4 ${isLoading ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            Re-check Sheets
          </Button>

          <div className="flex flex-col-reverse gap-2.5 sm:flex-row">
            <Button
              variant="ghost"
              size="md"
              onClick={onClose}
              disabled={isArchiving}
            >
              Close
            </Button>
            {mismatches.length > 0 && (
              <Button
                variant="primary"
                size="md"
                onClick={handleArchiveClick}
                disabled={selectedIds.length === 0 || isArchiving || isLoading}
              >
                {isArchiving ? (
                  <>
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    Archiving...
                  </>
                ) : (
                  `Archive Selected (${selectedIds.length})`
                )}
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
