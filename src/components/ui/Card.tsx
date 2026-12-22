import type { ReactNode } from 'react';

interface CardSlotProps {
  children: ReactNode;
  className?: string;
}

export function Card({ children, className = '' }: CardSlotProps) {
  return (
    <div
      className={`rounded-xl border border-slate-200 bg-white ${className}`}
    >
      {children}
    </div>
  );
}

export function CardHeader({ children, className = '' }: CardSlotProps) {
  return <div className={`p-6 pb-4 ${className}`}>{children}</div>;
}

export function CardTitle({ children, className = '' }: CardSlotProps) {
  return (
    <h2 className={`text-lg font-semibold text-slate-900 ${className}`}>
      {children}
    </h2>
  );
}

export function CardDescription({ children, className = '' }: CardSlotProps) {
  return (
    <p className={`mt-1.5 text-sm leading-relaxed text-slate-600 ${className}`}>
      {children}
    </p>
  );
}

export function CardContent({ children, className = '' }: CardSlotProps) {
  return <div className={`px-6 pb-6 ${className}`}>{children}</div>;
}

export function CardFooter({ children, className = '' }: CardSlotProps) {
  return (
    <div
      className={`flex flex-wrap items-center gap-3 border-t border-slate-100 px-6 py-4 ${className}`}
    >
      {children}
    </div>
  );
}
