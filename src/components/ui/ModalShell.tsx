import { type ReactNode, useEffect } from 'react';
import { X } from 'lucide-react';

interface ModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  titleId: string;
  icon?: ReactNode;
  headerRight?: ReactNode;
  footer?: ReactNode;
  maxWidthClass?: string;
  children: ReactNode;
}

/**
 * Accessible, cross-platform modal shell: renders as a native-feeling bottom
 * sheet on mobile viewports and a centered elevated dialog on tablet/desktop.
 */
export function ModalShell({
  isOpen,
  onClose,
  title,
  subtitle,
  titleId,
  icon,
  headerRight,
  footer,
  maxWidthClass = 'sm:max-w-xl',
  children,
}: ModalShellProps) {
  useEffect(() => {
    if (!isOpen) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/55 backdrop-blur-[2px] flex items-end sm:items-center justify-center sm:p-4 hp-animate-fade"
      role="dialog"
      aria-modal="true"
      aria-labelledby={titleId}
      onClick={onClose}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className={`w-full ${maxWidthClass} max-h-[92vh] sm:max-h-[88vh] flex flex-col bg-white border border-slate-200/90 rounded-t-3xl sm:rounded-2xl shadow-[var(--hp-shadow-elevated)] overflow-hidden hp-animate-sheet pb-safe`}
      >
        <div className="sm:hidden pt-3 pb-1 flex justify-center shrink-0">
          <div className="w-10 h-1.5 bg-slate-300 rounded-full" aria-hidden="true" />
        </div>

        <div className="flex items-start justify-between gap-3 px-5 py-4 border-b border-slate-200/90 shrink-0">
          <div className="min-w-0">
            {subtitle && (
              <p className="text-xs text-slate-500 flex items-center gap-1.5 flex-wrap mb-0.5">
                {icon}
                <span>{subtitle}</span>
              </p>
            )}
            <div className="flex items-center gap-2">
              {!subtitle && icon}
              <h2
                id={titleId}
                className="font-display text-base sm:text-lg font-semibold text-slate-900 leading-snug"
              >
                {title}
              </h2>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {headerRight}
            <button
              type="button"
              onClick={onClose}
              aria-label={`Close ${title}`}
              className="p-2 min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
            >
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">{children}</div>

        {footer && (
          <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/90 shrink-0">
            {footer}
          </div>
        )}
      </div>
    </div>
  );
}
