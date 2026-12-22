import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, ArrowLeft, Loader2, Lock, LogIn } from 'lucide-react';
import { useLocation, useNavigate } from 'react-router-dom';
import { Button, ButtonLink } from '../components/ui/Button';
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from '../components/ui/Card';
import { FormField, TextInput } from '../components/ui/FormFields';
import {
  EmployeeApiError,
  getEmployeeSession,
  loginEmployee,
} from '../services/employeeApi';

interface LoginLocationState {
  sessionMessage?: string;
}

export function EmployeeLoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const locationState = location.state as LoginLocationState | null;

  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [checkingSession, setCheckingSession] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(
    locationState?.sessionMessage ?? null,
  );

  useEffect(() => {
    let active = true;
    getEmployeeSession()
      .then(() => {
        if (active) {
          navigate('/employee/dashboard', { replace: true });
        }
      })
      .catch(() => {
        if (active) {
          setCheckingSession(false);
        }
      });

    return () => {
      active = false;
    };
  }, [navigate]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setErrorMessage('Enter both your employee username and password.');
      return;
    }

    setErrorMessage(null);
    setIsSubmitting(true);

    try {
      await loginEmployee(trimmedUser, password);
      setPassword('');
      navigate('/employee/dashboard', { replace: true });
    } catch (error) {
      if (error instanceof EmployeeApiError) {
        setErrorMessage(error.message);
      } else {
        setErrorMessage('Unable to sign in right now. Please try again.');
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  if (checkingSession) {
    return (
      <div className="bg-cream-50">
        <div className="mx-auto flex max-w-md flex-col items-center justify-center px-4 py-24 text-center sm:px-6">
          <Loader2
            className="h-7 w-7 animate-spin text-forest-800"
            aria-hidden="true"
          />
          <p className="mt-3 text-sm text-charcoal-600">
            Checking employee session...
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="bg-cream-50">
      <div className="mx-auto max-w-md px-4 py-14 sm:px-6 sm:py-20">
        <div className="mb-6">
          <ButtonLink to="/" variant="ghost" size="sm" className="-ml-3">
            <ArrowLeft className="h-4 w-4" aria-hidden="true" />
            Back to Public Portal
          </ButtonLink>
        </div>

        <Card className="border-cream-200 shadow-xs">
          <CardHeader className="border-b border-cream-200/70">
            <div className="flex items-center gap-3">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-md bg-forest-50 text-forest-800">
                <Lock className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-forest-700">
                  Internal Access
                </p>
                <CardTitle className="font-display text-xl text-charcoal-900">
                  Employee Portal Login
                </CardTitle>
              </div>
            </div>
            <CardDescription className="mt-2 text-charcoal-600">
              Sign in with your Green Permits employee account to view
              registration statistics and download Excel workbooks.
            </CardDescription>
          </CardHeader>

          <CardContent className="pt-6">
            <form onSubmit={handleSubmit} noValidate className="space-y-5">
              {errorMessage && (
                <div
                  role="alert"
                  aria-live="assertive"
                  className="flex items-start gap-2.5 rounded-lg border border-red-200 bg-red-50 p-3.5 text-sm text-red-900"
                >
                  <AlertCircle
                    className="mt-0.5 h-4 w-4 shrink-0 text-red-700"
                    aria-hidden="true"
                  />
                  <span>{errorMessage}</span>
                </div>
              )}

              <FormField id="employee-username" label="Username" required>
                <TextInput
                  id="employee-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  placeholder="Enter employee username"
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  disabled={isSubmitting}
                />
              </FormField>

              <FormField id="employee-password" label="Password" required>
                <TextInput
                  id="employee-password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  placeholder="Enter employee password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  disabled={isSubmitting}
                />
              </FormField>

              <Button
                type="submit"
                variant="primary"
                size="lg"
                disabled={isSubmitting}
                aria-busy={isSubmitting}
                className="w-full"
              >
                {isSubmitting ? (
                  <>
                    <Loader2
                      className="h-4 w-4 animate-spin"
                      aria-hidden="true"
                    />
                    Signing in...
                  </>
                ) : (
                  <>
                    <LogIn className="h-4 w-4" aria-hidden="true" />
                    Log In
                  </>
                )}
              </Button>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
