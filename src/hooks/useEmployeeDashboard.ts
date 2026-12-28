import { useCallback, useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import {
  EmployeeApiError,
  archiveAdminRegistration,
  archiveReconciledRegistrations,
  checkSheetsReconciliation,
  downloadEmployeeExport,
  getAdminRegistrationDetail,
  getEmployeeDashboard,
  getEmployeeSession,
  listAdminRegistrations,
  logoutEmployee,
  restoreAdminRegistration,
  type AdminRegistrationDetail,
  type AdminRegistrationListResponse,
  type AdminRegistrationSummary,
  type DashboardStats,
  type EmployeeSession,
  type ExcelExportKind,
  type ReconciliationPreviewResponse,
  type RegistrationType,
} from '../services/employeeApi';

const PAGE_SIZE = 10;

export function useEmployeeDashboard() {
  const navigate = useNavigate();
  const [session, setSession] = useState<EmployeeSession | null>(null);
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [activeExport, setActiveExport] = useState<ExcelExportKind | null>(
    null,
  );
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);

  // Registration management state
  const [activeTab, setActiveTab] = useState<RegistrationType>('buyer');
  const [viewArchived, setViewArchived] = useState(false);
  const [searchInput, setSearchInput] = useState('');
  const [appliedSearch, setAppliedSearch] = useState('');
  const [page, setPage] = useState(1);
  const [listData, setListData] =
    useState<AdminRegistrationListResponse | null>(null);
  const [listLoading, setListLoading] = useState(false);

  // Edit modal state
  const [editDetail, setEditDetail] = useState<AdminRegistrationDetail | null>(
    null,
  );
  const [editLoading, setEditLoading] = useState(false);

  // Archive / Restore state
  const [archiveTarget, setArchiveTarget] =
    useState<AdminRegistrationSummary | null>(null);
  const [isArchiving, setIsArchiving] = useState(false);
  const [restoringId, setRestoringId] = useState<string | null>(null);

  // Reconciliation modal state
  const [reconcileOpen, setReconcileOpen] = useState(false);
  const [reconcileLoading, setReconcileLoading] = useState(false);
  const [reconcileArchiving, setReconcileArchiving] = useState(false);
  const [reconcileError, setReconcileError] = useState<string | null>(null);
  const [reconcilePreview, setReconcilePreview] =
    useState<ReconciliationPreviewResponse | null>(null);

  const isAdmin = session?.role === 'admin';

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

  const loadRegistrationsList = useCallback(
    async (
      tab: RegistrationType,
      archivedOnly: boolean,
      search: string,
      targetPage: number,
    ) => {
      setListLoading(true);
      try {
        const result = await listAdminRegistrations({
          type: tab,
          archivedOnly,
          search,
          page: targetPage,
          pageSize: PAGE_SIZE,
        });
        setListData(result);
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
            : 'Unable to load registration records.',
        );
      } finally {
        setListLoading(false);
      }
    },
    [redirectToLogin],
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

  useEffect(() => {
    if (session && isAdmin) {
      void loadRegistrationsList(activeTab, viewArchived, appliedSearch, page);
    }
  }, [
    session,
    isAdmin,
    activeTab,
    viewArchived,
    appliedSearch,
    page,
    loadRegistrationsList,
  ]);

  async function refreshAll() {
    await loadDashboard(true);
    if (isAdmin) {
      await loadRegistrationsList(activeTab, viewArchived, appliedSearch, page);
    }
  }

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

  async function handleOpenEdit(item: AdminRegistrationSummary) {
    setErrorMessage(null);
    setEditLoading(true);
    setEditDetail(null);
    try {
      const detail = await getAdminRegistrationDetail(
        item.registrationType,
        item.registrationId,
      );
      setEditDetail(detail);
    } catch (error) {
      if (error instanceof EmployeeApiError && error.isUnauthorized) {
        redirectToLogin('Your session has expired. Please log in again.');
        return;
      }
      setErrorMessage(
        error instanceof EmployeeApiError
          ? error.message
          : 'Unable to load registration details for editing.',
      );
    } finally {
      setEditLoading(false);
    }
  }

  async function handleSavedEdit(registrationId: string) {
    setEditDetail(null);
    setBannerMessage(
      `Updated registration ${registrationId} and queued Google Sheets sync.`,
    );
    await refreshAll();
  }

  async function handleConfirmArchive() {
    if (!archiveTarget || isArchiving) return;
    setIsArchiving(true);
    setErrorMessage(null);
    setBannerMessage(null);
    try {
      const result = await archiveAdminRegistration(
        archiveTarget.registrationType,
        archiveTarget.registrationId,
      );
      setArchiveTarget(null);
      setBannerMessage(
        `Archived ${result.registrationId} (Google Sheets sync: ${result.syncStatus}).`,
      );
      await refreshAll();
    } catch (error) {
      if (error instanceof EmployeeApiError && error.isUnauthorized) {
        redirectToLogin('Your session has expired. Please log in again.');
        return;
      }
      setErrorMessage(
        error instanceof EmployeeApiError
          ? error.message
          : 'Unable to archive registration.',
      );
      setArchiveTarget(null);
    } finally {
      setIsArchiving(false);
    }
  }

  async function handleRestore(item: AdminRegistrationSummary) {
    if (restoringId !== null) return;
    setRestoringId(item.registrationId);
    setErrorMessage(null);
    setBannerMessage(null);
    try {
      const result = await restoreAdminRegistration(
        item.registrationType,
        item.registrationId,
      );
      setBannerMessage(
        `Restored ${result.registrationId} (Google Sheets sync: ${result.syncStatus}).`,
      );
      await refreshAll();
    } catch (error) {
      if (error instanceof EmployeeApiError && error.isUnauthorized) {
        redirectToLogin('Your session has expired. Please log in again.');
        return;
      }
      setErrorMessage(
        error instanceof EmployeeApiError
          ? error.message
          : 'Unable to restore registration.',
      );
    } finally {
      setRestoringId(null);
    }
  }

  async function runReconciliationCheck() {
    setReconcileOpen(true);
    setReconcileLoading(true);
    setReconcileError(null);
    try {
      const result = await checkSheetsReconciliation();
      setReconcilePreview(result);
    } catch (error) {
      if (error instanceof EmployeeApiError && error.isUnauthorized) {
        setReconcileOpen(false);
        redirectToLogin('Your session has expired. Please log in again.');
        return;
      }
      setReconcileError(
        error instanceof EmployeeApiError
          ? error.message
          : 'Unable to reach Google Sheets for comparison.',
      );
    } finally {
      setReconcileLoading(false);
    }
  }

  async function handleReconcileArchive(
    items: Array<{ registrationType: RegistrationType; registrationId: string }>,
  ) {
    setReconcileArchiving(true);
    setReconcileError(null);
    try {
      const res = await archiveReconciledRegistrations(items);
      setReconcileOpen(false);
      setBannerMessage(res.message);
      await refreshAll();
    } catch (error) {
      if (error instanceof EmployeeApiError && error.isUnauthorized) {
        setReconcileOpen(false);
        redirectToLogin('Your session has expired. Please log in again.');
        return;
      }
      setReconcileError(
        error instanceof EmployeeApiError
          ? error.message
          : 'Failed to archive selected mismatches.',
      );
    } finally {
      setReconcileArchiving(false);
    }
  }

  async function handleLogout() {
    await logoutEmployee();
    setSession(null);
    setStats(null);
    navigate('/employee/login', { replace: true });
  }

  return {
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
  };
}
