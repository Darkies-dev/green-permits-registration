import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { PageLayout } from './components/layout/PageLayout';
import { BuyerRegistrationPage } from './pages/BuyerRegistrationPage';
import { EmployeeDashboardPage } from './pages/EmployeeDashboardPage';
import { EmployeeLoginPage } from './pages/EmployeeLoginPage';
import { LandingPage } from './pages/LandingPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RegistrationSuccessPage } from './pages/RegistrationSuccessPage';
import { SellerRegistrationPage } from './pages/SellerRegistrationPage';

function ScrollManager() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pathname, hash]);

  return null;
}

export function App() {
  return (
    <BrowserRouter>
      <ScrollManager />
      <PageLayout>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/register/buyer" element={<BuyerRegistrationPage />} />
          <Route path="/register/seller" element={<SellerRegistrationPage />} />
          <Route
            path="/register/success"
            element={<RegistrationSuccessPage />}
          />
          <Route path="/employee/login" element={<EmployeeLoginPage />} />
          <Route
            path="/employee/dashboard"
            element={<EmployeeDashboardPage />}
          />
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </PageLayout>
    </BrowserRouter>
  );
}

export default App;
