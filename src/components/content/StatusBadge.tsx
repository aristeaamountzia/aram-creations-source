import React from 'react';

interface StatusBadgeProps {
  children: React.ReactNode;
  tone?: 'neutral' | 'success' | 'warning' | 'danger';
  className?: string;
}

const toneClasses = {
  neutral: 'bg-stone-900/90 text-stone-100 border-white/15',
  success: 'bg-emerald-50 text-emerald-800 border-emerald-200',
  warning: 'bg-amber-50 text-amber-900 border-amber-200',
  danger: 'bg-rose-50 text-rose-800 border-rose-200'
};

/**
 * Informational status label (for example "Πουλήθηκε"). It is not a control,
 * so it is styled as a quiet label rather than a pill button; available
 * products should not carry a badge at all.
 */
export function StatusBadge({ children, tone = 'neutral', className = '' }: StatusBadgeProps) {
  return (
    <span data-status-badge="" data-tone={tone}
      className={`status-badge status-badge--${tone} inline-flex items-center rounded-md border px-2 py-1 text-[11px] font-semibold leading-none ${toneClasses[tone]} ${className}`}>
      {children}
    </span>
  );
}
