import {
  AlertCircle,
  Archive,
  Building2,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Download,
  FileSpreadsheet,
  GitCompareArrows,
  Layers,
  Loader2,
  LogOut,
  PackageCheck,
  Pencil,
  RefreshCw,
  RotateCcw,
  Search,
  Trash2,
} from 'lucide-react';
import { ArchiveConfirmModal } from '../components/admin/ArchiveConfirmModal';
import { EditRegistrationModal } from '../components/admin/EditRegistrationModal';
import { ReconciliationModal } from '../components/admin/ReconciliationModal';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../components/ui/Card';
import { useEmployeeDashboard } from '../hooks/useEmployeeDashboard';
import { formatSubmissionTimestamp } from '../utils/dateFormat';

export function EmployeeDashboardPage() {
  const {
    session,
    stats,
    isAdmin,
    loading,
    refreshing,
    activeExport,
    errorMessage,
    bannerMessage,
    setBannerMessage,
    activeTab,
    setActiveTab,
    viewArchived,
    setViewArchived,
    searchInput,
    setSearchInput,
    appliedSearch,
    setAppliedSearch,
    page,
    setPage,
    listData,
    listLoading,
    editDetail,
    setEditDetail,
    editLoading,
    setEditLoading,
    archiveTarget,
    setArchiveTarget,
    isArchiving,
    restoringId,
    reconcileOpen,
    setReconcileOpen,
    reconcileLoading,
    reconcileArchiving,
    reconcileError,
    reconcilePreview,
    redirectToLogin,
    loadRegistrationsList,
    refreshAll,
    handleDownload,
    handleOpenEdit,
    handleSavedEdit,
    handleConfirmArchive,
    handleRestore,
    runReconciliationCheck,
    handleReconcileArchive,
    handleLogout,
  } = useEmployeeDashboard();

  if (loading || !session) {
    return (
      <div className="bg-cream-50">
        <div className="mx-auto flex max-w-4xl flex-col items-center justify-center px-4 py-24 text-center sm:px-6">
          <Loader2
            className="h-7 w-7 animate-spin text-forest-800"
            aria-hidden="true"
          />
          <p className="mt-3 text-sm text-charcoal-600">
            Verifying employee access and loading registration statistics...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-cream-50">
      <div className="border-b border-cream-200 bg-cream-100">
        <div className="mx-auto flex max-w-6xl flex-col justify-between gap-4 px-4 py-10 sm:flex-row sm:items-end sm:px-6 lg:px-8">
          <div>
            <div className="flex flex-wrap items-center gap-2.5">
              <span className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-forest-700">
                <span
                  className="h-1.5 w-1.5 rounded-full bg-forest-700"
                  aria-hidden="true"
                />
                Internal Employee Portal
              </span>
              <Badge variant="emerald">
                Signed in as {session.username} ({session.role})
              </Badge>
            </div>
            <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-charcoal-900 sm:text-4xl">
              Registration Dashboard
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-charcoal-700">
              Monitor active buyer and seller registrations, manage records,
              reconcile with Google Sheets, and download formatted Excel
              workbooks from the database.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            {isAdmin && (
              <Button
                variant="outline"
                size="md"
                onClick={() => void runReconciliationCheck()}
              >
                <GitCompareArrows className="h-4 w-4" aria-hidden="true" />
                Compare with Google Sheets
              </Button>
            )}
            <Button
              variant="outline"
              size="md"
              onClick={() => void refreshAll()}
              disabled={refreshing}
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </Button>
            <Button
              variant="secondary"
              size="md"
              onClick={() => void handleLogout()}
            >
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Logout
            </Button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
        {bannerMessage && (
          <div
            role="status"
            className="flex items-start justify-between gap-3 rounded-lg border border-forest-200 bg-forest-50 p-4 text-sm text-forest-900"
          >
            <div className="flex items-start gap-2.5">
              <CheckCircle2
                className="mt-0.5 h-5 w-5 shrink-0 text-forest-700"
                aria-hidden="true"
              />
              <span>{bannerMessage}</span>
            </div>
            <button
              type="button"
              onClick={() => setBannerMessage(null)}
              className="cursor-pointer text-xs font-semibold text-forest-800 hover:underline"
            >
              Dismiss
            </button>
          </div>
        )}

        {errorMessage && (
          <div
            role="alert"
            aria-live="assertive"
            className="flex items-start gap-3 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-900"
          >
            <AlertCircle
              className="mt-0.5 h-5 w-5 shrink-0 text-red-700"
              aria-hidden="true"
            />
            <span>{errorMessage}</span>
          </div>
        )}

        {stats && (
          <>
            {/* Summary Registration Metrics */}
            <section aria-labelledby="registration-counts-heading">
              <h2 id="registration-counts-heading" className="sr-only">
                Active Registration Counts
              </h2>
              <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
                <Card className="border-cream-200 shadow-xs">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-charcoal-500">
                        Total Buyer Registrations
                      </span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-md bg-forest-50 text-forest-800">
                        <Building2 className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="font-display text-3xl font-bold text-charcoal-900">
                      {stats.totalBuyerRegistrations}
                    </p>
                    <p className="mt-1.5 text-xs text-charcoal-600">
                      {stats.recentBuyerRegistrations} active in last{' '}
                      {stats.recentWindowDays} days &middot;{' '}
                      {stats.archivedBuyerRegistrations} archived
                    </p>
                  </CardContent>
                </Card>

                <Card className="border-cream-200 shadow-xs">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-charcoal-500">
                        Total Seller Registrations
                      </span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-md bg-forest-50 text-forest-800">
                        <PackageCheck className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="font-display text-3xl font-bold text-charcoal-900">
                      {stats.totalSellerRegistrations}
                    </p>
                    <p className="mt-1.5 text-xs text-charcoal-600">
                      {stats.recentSellerRegistrations} active in last{' '}
                      {stats.recentWindowDays} days &middot;{' '}
                      {stats.archivedSellerRegistrations} archived
                    </p>
                  </CardContent>
                </Card>

                <Card className="border-cream-200 shadow-xs sm:col-span-2 lg:col-span-1">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-charcoal-500">
                        Total Active Registrations
                      </span>
                      <span className="flex h-8 w-8 items-center justify-center rounded-md bg-forest-50 text-forest-800">
                        <Layers className="h-4 w-4" aria-hidden="true" />
                      </span>
                    </div>
                  </CardHeader>
                  <CardContent>
                    <p className="font-display text-3xl font-bold text-forest-900">
                      {stats.totalRegistrations}
                    </p>
                    <p className="mt-1.5 text-xs text-charcoal-600">
                      Active buyer &amp; seller records stored in primary
                      database
                    </p>
                  </CardContent>
                </Card>
              </div>
            </section>

            {/* Google Sheets Sync Health */}
            <Card className="border-cream-200 shadow-xs">
              <CardHeader className="border-b border-cream-200/70">
                <CardTitle className="font-display text-lg text-charcoal-900">
                  Google Sheets Synchronisation Status
                </CardTitle>
                <CardDescription className="text-charcoal-600">
                  Outbox sync jobs are processed by the background worker (
                  <code className="rounded bg-cream-100 px-1.5 py-0.5 font-mono text-xs text-charcoal-800">
                    python -m app.worker
                  </code>
                  ) or retried manually via{' '}
                  <code className="rounded bg-cream-100 px-1.5 py-0.5 font-mono text-xs text-charcoal-800">
                    python -m app.sync_pending
                  </code>
                  .
                </CardDescription>
              </CardHeader>
              <CardContent className="pt-6">
                <div className="grid gap-4 sm:grid-cols-3">
                  <div className="flex items-center justify-between rounded-lg border border-cream-200 bg-cream-50 px-4 py-3.5">
                    <div className="flex items-center gap-2.5">
                      <CheckCircle2
                        className="h-4 w-4 text-forest-700"
                        aria-hidden="true"
                      />
                      <span className="text-sm font-medium text-charcoal-800">
                        Synced
                      </span>
                    </div>
                    <span className="font-display text-lg font-bold text-forest-900">
                      {stats.syncedGoogleSheetsSyncs}
                    </span>
                  </div>

                  <div
                    className={`flex items-center justify-between rounded-lg border px-4 py-3.5 ${
                      stats.pendingGoogleSheetsSyncs > 0
                        ? 'border-amber-200 bg-amber-50'
                        : 'border-cream-200 bg-cream-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <Clock
                        className={`h-4 w-4 ${
                          stats.pendingGoogleSheetsSyncs > 0
                            ? 'text-amber-700'
                            : 'text-charcoal-500'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="text-sm font-medium text-charcoal-800">
                        Pending Syncs
                      </span>
                    </div>
                    <span className="font-display text-lg font-bold text-charcoal-900">
                      {stats.pendingGoogleSheetsSyncs}
                    </span>
                  </div>

                  <div
                    className={`flex items-center justify-between rounded-lg border px-4 py-3.5 ${
                      stats.failedGoogleSheetsSyncs > 0
                        ? 'border-red-200 bg-red-50'
                        : 'border-cream-200 bg-cream-50'
                    }`}
                  >
                    <div className="flex items-center gap-2.5">
                      <AlertCircle
                        className={`h-4 w-4 ${
                          stats.failedGoogleSheetsSyncs > 0
                            ? 'text-red-700'
                            : 'text-charcoal-500'
                        }`}
                        aria-hidden="true"
                      />
                      <span className="text-sm font-medium text-charcoal-800">
                        Failed Syncs
                      </span>
                    </div>
                    <span className="font-display text-lg font-bold text-charcoal-900">
                      {stats.failedGoogleSheetsSyncs}
                    </span>
                  </div>
                </div>
              </CardContent>
            </Card>

            {/* Excel Workbook Exports */}
            <Card className="border-cream-200 shadow-xs">
              <CardHeader className="border-b border-cream-200/70">
                <div className="flex items-center gap-3">
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-md bg-forest-50 text-forest-800">
                    <FileSpreadsheet className="h-4 w-4" aria-hidden="true" />
                  </span>
                  <div>
                    <CardTitle className="font-display text-lg text-charcoal-900">
                      Excel Exports (.xlsx)
                    </CardTitle>
                    <CardDescription className="mt-0.5 text-charcoal-600">
                      Exports active (non-archived) registrations directly from
                      the database with frozen headers, filters, and
                      formula-safe text cells.
                    </CardDescription>
                  </div>
                </div>
              </CardHeader>

              <CardContent className="pt-6">
                <div className="grid gap-4 md:grid-cols-3">
                  <Button
                    variant="outline"
                    size="lg"
                    onClick={() => void handleDownload('buyers')}
                    disabled={activeExport !== null}
                    className="w-full justify-between"
                  >
                    <span className="flex items-center gap-2">
                      {activeExport === 'buyers' ? (
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <Download className="h-4 w-4" aria-hidden="true" />
                      )}
                      {activeExport === 'buyers'
                        ? 'Generating...'
                        : 'Download Buyer Excel'}
                    </span>
                  </Button>

                  <Button
                    variant="outline"
                    size="lg"
                    onClick={() => void handleDownload('sellers')}
                    disabled={activeExport !== null}
                    className="w-full justify-between"
                  >
                    <span className="flex items-center gap-2">
                      {activeExport === 'sellers' ? (
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <Download className="h-4 w-4" aria-hidden="true" />
                      )}
                      {activeExport === 'sellers'
                        ? 'Generating...'
                        : 'Download Seller Excel'}
                    </span>
                  </Button>

                  <Button
                    variant="primary"
                    size="lg"
                    onClick={() => void handleDownload('all')}
                    disabled={activeExport !== null}
                    className="w-full justify-between"
                  >
                    <span className="flex items-center gap-2">
                      {activeExport === 'all' ? (
                        <Loader2
                          className="h-4 w-4 animate-spin"
                          aria-hidden="true"
                        />
                      ) : (
                        <Download className="h-4 w-4" aria-hidden="true" />
                      )}
                      {activeExport === 'all'
                        ? 'Generating...'
                        : 'Download All Registrations'}
                    </span>
                  </Button>
                </div>
              </CardContent>
            </Card>

            {/* Registration Management (Admin) */}
            {isAdmin && (
              <Card className="border-cream-200 shadow-xs">
                <CardHeader className="border-b border-cream-200/70">
                  <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                    <div>
                      <CardTitle className="font-display text-lg text-charcoal-900">
                        Registration Management
                      </CardTitle>
                      <CardDescription className="mt-1 text-charcoal-600">
                        Search, inspect, edit, archive, or restore buyer and
                        seller registrations. Changes save to the database first
                        and queue Google Sheets sync.
                      </CardDescription>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('buyer');
                          setPage(1);
                        }}
                        className={`cursor-pointer rounded-md px-3.5 py-2 text-sm font-medium transition-colors ${
                          activeTab === 'buyer'
                            ? 'bg-forest-800 text-white'
                            : 'border border-cream-300 bg-white text-charcoal-700 hover:bg-cream-50'
                        }`}
                      >
                        Buyer Registrations
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setActiveTab('seller');
                          setPage(1);
                        }}
                        className={`cursor-pointer rounded-md px-3.5 py-2 text-sm font-medium transition-colors ${
                          activeTab === 'seller'
                            ? 'bg-forest-800 text-white'
                            : 'border border-cream-300 bg-white text-charcoal-700 hover:bg-cream-50'
                        }`}
                      >
                        Seller Registrations
                      </button>
                    </div>
                  </div>
                </CardHeader>

                <CardContent className="space-y-5 pt-6">
                  {/* Controls bar */}
                  <div className="flex flex-col justify-between gap-3 md:flex-row md:items-center">
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        setPage(1);
                        setAppliedSearch(searchInput);
                      }}
                      className="flex w-full max-w-md items-center gap-2"
                    >
                      <div className="relative flex-1">
                        <Search
                          className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-charcoal-500"
                          aria-hidden="true"
                        />
                        <input
                          type="search"
                          aria-label="Search by registration ID or company name"
                          placeholder="Search by Registration ID or Company..."
                          value={searchInput}
                          onChange={(e) => {
                            setSearchInput(e.target.value);
                            if (e.target.value === '' && appliedSearch !== '') {
                              setAppliedSearch('');
                              setPage(1);
                            }
                          }}
                          className="h-10 w-full rounded-md border border-cream-300 bg-white pr-3 pl-9 text-sm text-charcoal-900 placeholder:text-charcoal-500/75 focus:border-forest-700 focus:ring-2 focus:ring-forest-700/20 focus:outline-none"
                        />
                      </div>
                      <Button type="submit" variant="outline" size="md">
                        Search
                      </Button>
                    </form>

                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setViewArchived((prev) => !prev);
                          setPage(1);
                        }}
                        className={`inline-flex h-10 cursor-pointer items-center gap-2 rounded-md border px-3.5 text-sm font-medium transition-colors ${
                          viewArchived
                            ? 'border-amber-300 bg-amber-50 text-amber-900'
                            : 'border-cream-300 bg-white text-charcoal-700 hover:bg-cream-50'
                        }`}
                      >
                        <Archive className="h-4 w-4" aria-hidden="true" />
                        {viewArchived ? 'Viewing Archived' : 'View Archived'}
                      </button>
                      <Button
                        variant="ghost"
                        size="md"
                        onClick={() =>
                          void loadRegistrationsList(
                            activeTab,
                            viewArchived,
                            appliedSearch,
                            page,
                          )
                        }
                        disabled={listLoading}
                      >
                        <RefreshCw
                          className={`h-4 w-4 ${listLoading ? 'animate-spin' : ''}`}
                          aria-hidden="true"
                        />
                        Refresh List
                      </Button>
                    </div>
                  </div>

                  {/* Table / Mobile Cards */}
                  {listLoading && !listData ? (
                    <div className="flex items-center justify-center py-12">
                      <Loader2
                        className="h-6 w-6 animate-spin text-forest-800"
                        aria-hidden="true"
                      />
                    </div>
                  ) : !listData || listData.items.length === 0 ? (
                    <div className="rounded-lg border border-cream-200 bg-cream-50 p-8 text-center text-sm text-charcoal-600">
                      {viewArchived
                        ? `No archived ${activeTab} registrations found.`
                        : `No active ${activeTab} registrations match your current filter.`}
                    </div>
                  ) : (
                    <>
                      <div className="hidden overflow-x-auto rounded-lg border border-cream-200 lg:block">
                        <table className="w-full border-collapse text-left text-sm">
                          <thead className="border-b border-cream-200 bg-cream-100/80 text-xs font-semibold uppercase tracking-wider text-charcoal-600">
                            <tr>
                              <th className="px-4 py-3">Registration ID</th>
                              <th className="px-4 py-3">Company</th>
                              <th className="px-4 py-3">Contact</th>
                              <th className="px-4 py-3">Materials</th>
                              <th className="px-4 py-3">Location</th>
                              <th className="px-4 py-3">Submitted</th>
                              <th className="px-4 py-3 text-right">Actions</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-cream-200 bg-white">
                            {listData.items.map((item) => (
                              <tr
                                key={item.registrationId}
                                className="hover:bg-cream-50/70"
                              >
                                <td className="px-4 py-3.5 align-top">
                                  <div className="font-mono text-xs font-semibold text-forest-900">
                                    {item.registrationId}
                                  </div>
                                  {item.syncStatus && (
                                    <span className="mt-1 inline-block text-[11px] text-charcoal-500">
                                      Sheets: {item.syncStatus}
                                    </span>
                                  )}
                                </td>
                                <td className="px-4 py-3.5 align-top font-medium text-charcoal-900">
                                  {item.companyName}
                                </td>
                                <td className="px-4 py-3.5 align-top text-charcoal-700">
                                  {item.contactName}
                                </td>
                                <td className="max-w-xs px-4 py-3.5 align-top text-xs text-charcoal-700">
                                  {item.materialCategories.join(', ')}
                                </td>
                                <td className="px-4 py-3.5 align-top text-xs text-charcoal-700">
                                  {item.city}, {item.state}
                                </td>
                                <td className="whitespace-nowrap px-4 py-3.5 align-top text-xs text-charcoal-600">
                                  {formatSubmissionTimestamp(item.submittedAt)}
                                </td>
                                <td className="px-4 py-3.5 align-top text-right">
                                  <div className="inline-flex items-center gap-1.5">
                                    <Button
                                      variant="outline"
                                      size="sm"
                                      onClick={() => void handleOpenEdit(item)}
                                    >
                                      <Pencil
                                        className="h-3.5 w-3.5"
                                        aria-hidden="true"
                                      />
                                      Edit
                                    </Button>
                                    {item.isDeleted ? (
                                      <Button
                                        variant="primary"
                                        size="sm"
                                        disabled={
                                          restoringId === item.registrationId
                                        }
                                        onClick={() => void handleRestore(item)}
                                      >
                                        {restoringId === item.registrationId ? (
                                          <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                        ) : (
                                          <RotateCcw
                                            className="h-3.5 w-3.5"
                                            aria-hidden="true"
                                          />
                                        )}
                                        Restore
                                      </Button>
                                    ) : (
                                      <button
                                        type="button"
                                        onClick={() => setArchiveTarget(item)}
                                        className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 text-xs font-medium text-red-700 transition-colors hover:bg-red-50"
                                      >
                                        <Trash2
                                          className="h-3.5 w-3.5"
                                          aria-hidden="true"
                                        />
                                        Delete
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>

                      {/* Mobile / Tablet cards */}
                      <div className="grid gap-3 lg:hidden">
                        {listData.items.map((item) => (
                          <div
                            key={item.registrationId}
                            className="space-y-3 rounded-lg border border-cream-200 bg-white p-4"
                          >
                            <div className="flex flex-wrap items-start justify-between gap-2">
                              <div>
                                <p className="font-mono text-xs font-semibold text-forest-900">
                                  {item.registrationId}
                                </p>
                                <p className="mt-1 font-medium text-charcoal-900">
                                  {item.companyName}
                                </p>
                              </div>
                              {item.isDeleted && (
                                <Badge variant="amber">Archived</Badge>
                              )}
                            </div>
                            <div className="space-y-1 text-xs text-charcoal-600">
                              <p>
                                <strong className="text-charcoal-800">
                                  Contact:
                                </strong>{' '}
                                {item.contactName}
                              </p>
                              <p>
                                <strong className="text-charcoal-800">
                                  Materials:
                                </strong>{' '}
                                {item.materialCategories.join(', ')}
                              </p>
                              <p>
                                <strong className="text-charcoal-800">
                                  Location:
                                </strong>{' '}
                                {item.city}, {item.state}
                              </p>
                              <p>
                                <strong className="text-charcoal-800">
                                  Submitted:
                                </strong>{' '}
                                {formatSubmissionTimestamp(item.submittedAt)}
                              </p>
                            </div>
                            <div className="flex flex-wrap gap-2 border-t border-cream-200 pt-3">
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => void handleOpenEdit(item)}
                              >
                                <Pencil className="h-3.5 w-3.5" />
                                Edit
                              </Button>
                              {item.isDeleted ? (
                                <Button
                                  variant="primary"
                                  size="sm"
                                  disabled={restoringId === item.registrationId}
                                  onClick={() => void handleRestore(item)}
                                >
                                  <RotateCcw className="h-3.5 w-3.5" />
                                  Restore
                                </Button>
                              ) : (
                                <button
                                  type="button"
                                  onClick={() => setArchiveTarget(item)}
                                  className="inline-flex h-9 cursor-pointer items-center gap-1.5 rounded-md border border-red-200 bg-white px-3 text-xs font-medium text-red-700 hover:bg-red-50"
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                  Delete
                                </button>
                              )}
                            </div>
                          </div>
                        ))}
                      </div>

                      {/* Pagination */}
                      <div className="flex flex-col items-center justify-between gap-3 border-t border-cream-200 pt-4 text-xs text-charcoal-600 sm:flex-row">
                        <p>
                          Showing page{' '}
                          <strong className="text-charcoal-900">
                            {listData.page}
                          </strong>{' '}
                          of{' '}
                          <strong className="text-charcoal-900">
                            {listData.totalPages}
                          </strong>{' '}
                          ({listData.total} total{' '}
                          {viewArchived ? 'archived' : 'active'} {activeTab}
                          {listData.total === 1 ? '' : 's'})
                        </p>
                        <div className="flex items-center gap-2">
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={listData.page <= 1 || listLoading}
                            onClick={() => setPage((p) => Math.max(1, p - 1))}
                          >
                            <ChevronLeft className="h-4 w-4" />
                            Previous
                          </Button>
                          <Button
                            variant="outline"
                            size="sm"
                            disabled={
                              listData.page >= listData.totalPages || listLoading
                            }
                            onClick={() => setPage((p) => p + 1)}
                          >
                            Next
                            <ChevronRight className="h-4 w-4" />
                          </Button>
                        </div>
                      </div>
                    </>
                  )}
                </CardContent>
              </Card>
            )}
          </>
        )}
      </div>

      <EditRegistrationModal
        detail={editDetail}
        isLoading={editLoading}
        onClose={() => {
          setEditDetail(null);
          setEditLoading(false);
        }}
        onSaved={(regId) => void handleSavedEdit(regId)}
        onUnauthorized={() =>
          redirectToLogin('Your session has expired. Please log in again.')
        }
      />

      <ArchiveConfirmModal
        target={archiveTarget}
        isSubmitting={isArchiving}
        onCancel={() => setArchiveTarget(null)}
        onConfirm={() => void handleConfirmArchive()}
      />

      <ReconciliationModal
        isOpen={reconcileOpen}
        isLoading={reconcileLoading}
        isArchiving={reconcileArchiving}
        errorMessage={reconcileError}
        preview={reconcilePreview}
        onClose={() => setReconcileOpen(false)}
        onRefresh={() => void runReconciliationCheck()}
        onArchiveSelected={(items) => void handleReconcileArchive(items)}
      />
    </div>
  );
}
