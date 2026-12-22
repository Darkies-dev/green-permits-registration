import type {
  InputHTMLAttributes,
  ReactNode,
  SelectHTMLAttributes,
  TextareaHTMLAttributes,
} from 'react';
import { AlertCircle } from 'lucide-react';

interface FormFieldProps {
  id: string;
  label: string;
  required?: boolean;
  hint?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}

export function FormField({
  id,
  label,
  required = false,
  hint,
  error,
  children,
  className = '',
}: FormFieldProps) {
  return (
    <div className={className}>
      <label
        htmlFor={id}
        className="block text-sm font-medium text-charcoal-900"
      >
        {label}
        {required ? (
          <span className="ml-1 text-red-700" aria-hidden="true">
            *
          </span>
        ) : (
          <span className="ml-1.5 text-xs font-normal text-charcoal-500">
            (Optional)
          </span>
        )}
      </label>

      <div className="mt-1.5">{children}</div>

      {hint && !error && (
        <p id={`${id}-hint`} className="mt-1.5 text-xs text-charcoal-500">
          {hint}
        </p>
      )}

      {error && (
        <p
          id={`${id}-error`}
          role="alert"
          className="mt-1.5 flex items-start gap-1.5 text-xs font-medium text-red-700"
        >
          <AlertCircle
            className="mt-0.5 h-3.5 w-3.5 shrink-0"
            aria-hidden="true"
          />
          <span>{error}</span>
        </p>
      )}
    </div>
  );
}

function getControlClasses(hasError: boolean, className = ''): string {
  const borderStyles = hasError
    ? 'border-red-600 focus:border-red-700 focus:ring-red-600/20'
    : 'border-cream-300 focus:border-forest-700 focus:ring-forest-700/20';

  return `block w-full rounded-md border bg-white px-3.5 py-2.5 text-sm text-charcoal-900 placeholder:text-charcoal-500/70 transition-colors focus:outline-none focus:ring-2 disabled:cursor-not-allowed disabled:bg-cream-100 disabled:text-charcoal-600 ${borderStyles} ${className}`;
}

interface TextInputProps extends InputHTMLAttributes<HTMLInputElement> {
  hasError?: boolean;
}

export function TextInput({
  hasError = false,
  className = '',
  ...props
}: TextInputProps) {
  return (
    <input
      aria-invalid={hasError}
      className={getControlClasses(hasError, className)}
      {...props}
    />
  );
}

interface SelectInputProps extends SelectHTMLAttributes<HTMLSelectElement> {
  hasError?: boolean;
  children: ReactNode;
}

export function SelectInput({
  hasError = false,
  className = '',
  children,
  ...props
}: SelectInputProps) {
  return (
    <select
      aria-invalid={hasError}
      className={getControlClasses(hasError, className)}
      {...props}
    >
      {children}
    </select>
  );
}

interface TextAreaInputProps
  extends TextareaHTMLAttributes<HTMLTextAreaElement> {
  hasError?: boolean;
}

export function TextAreaInput({
  hasError = false,
  className = '',
  ...props
}: TextAreaInputProps) {
  return (
    <textarea
      aria-invalid={hasError}
      className={getControlClasses(hasError, `resize-y ${className}`)}
      {...props}
    />
  );
}
