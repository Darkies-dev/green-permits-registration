import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  Building2,
  CheckCircle2,
  Clock,
  Download,
  FileSpreadsheet,
  Layers,
  Loader2,
  LogOut,
  PackageCheck,
  RefreshCw,
} from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../components/ui/Card';
import {
  EmployeeApiError,
  downloadEmployeeExport,
  getEmployeeDashboard,
  getEmployeeSession,
  logoutEmployee,
  type DashboardStats,
  type EmployeeSession,
  type ExcelExportKind,
} from '../services/employeeApi';

export function EmployeeDashboardPage() {
  const navigate = useNavigate();
  const [session, setSession] = useState<EmployeeSession | null>(null);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeExport, setActiveExport] = useState<ExcelExportKind | null>(
    null,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const redirectToLogin = useCallback(
    (message: string) => {
      setSession(null);
      setStats(null);
      navigate('/employee/login', {
        replace: true,
        state: { sessionMessage: message },
      });
    },
    [navigate],
  );

  const loadDashboard = useCallback(
    async (isRefresh = false) => {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }
      setErrorMessage(null);

      try {
        const [activeSession, dashboardStats] = await Promise.all([
          getEmployeeSession(),
          getEmployeeDashboard(),
        ]);
        setSession(activeSession);
        setStats(dashboardStats);
      } catch (error) {
        if (error instanceof EmployeeApiError && error.isUnauthorized) {
          redirectToLogin(
            'Your employee session has expired or is invalid. Please log in again.',
          );
          return;
        }
        setErrorMessage(
          error instanceof EmployeeApiError
            ? error.message
            : 'Unable to load dashboard data right now.',
        );
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [redirectToLogin],
  );

  useEffect(() => {
    void loadDashboard(false);
  }, [loadDashboard]);

  async function handleDownload(kind: ExcelExportKind) {
    if (activeExport !== null) return;
    setErrorMessage(null);
    setActiveExport(kind);

    try {
      await downloadEmployeeExport(kind);
    } catch (error) {
      if (error instanceof EmployeeApiError && error.isUnauthorized) {
        redirectToLogin(
          'Your employee session has expired. Please log in again to download exports.',
        );
        return;
      }
      setErrorMessage(
        error instanceof EmployeeApiError
          ? error.message
          : 'Failed to download Excel file. Please try again.',
      );
    } finally {
      setActiveExport(null);
    }
  }

  async function handleLogout() {
    await logoutEmployee();
    setSession(null);
    setStats(null);
    navigate('/employee/login', { replace: true });
  }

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
              <Badge variant="emerald">Signed in as {session.username}</Badge>
            </div>
            <h1 className="mt-3 font-display text-3xl font-bold tracking-tight text-charcoal-900 sm:text-4xl">
              Registration Dashboard
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-relaxed text-charcoal-700">
              Monitor buyer and seller registration counts, Google Sheets sync
              health, and download formatted Excel workbooks directly from
              SQLite.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <Button
              variant="outline"
              size="md"
              onClick={() => void loadDashboard(true)}
              disabled={refreshing}
            >
              <RefreshCw
                className={`h-4 w-4 ${refreshing ? 'animate-spin' : ''}`}
                aria-hidden="true"
              />
              Refresh
            </Button>
            <Button variant="secondary" size="md" onClick={() => void handleLogout()}>
              <LogOut className="h-4 w-4" aria-hidden="true" />
              Logout
            </Button>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-6xl space-y-8 px-4 py-10 sm:px-6 lg:px-8">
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
              <h2
                id="registration-counts-heading"
                className="sr-only"
              >
                Registration Counts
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
                      {stats.recentBuyerRegistrations} received in the last{' '}
                      {stats.recentWindowDays} days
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
                      {stats.recentSellerRegistrations} received in the last{' '}
                      {stats.recentWindowDays} days
                    </p>
                  </CardContent>
                </Card>

                <Card className="border-cream-200 shadow-xs sm:col-span-2 lg:col-span-1">
                  <CardHeader className="pb-2">
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold uppercase tracking-wider text-charcoal-500">
                        Total Registrations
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
                      Combined buyer &amp; seller submissions stored in SQLite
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
                  SQLite remains the primary database. Pending or failed
                  synchronisations can be retried via{' '}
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
                      Generate formatted workbooks directly from SQLite with
                      frozen headers, filters, and formula-safe text cells.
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
          </>
        )}
      </div>
    </div>
  );
}
