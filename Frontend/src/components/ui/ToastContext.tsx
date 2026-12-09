import React, { createContext, useCallback, useContext, useState } from 'react';
import { AlertCircle, CheckCircle2, Info, X } from 'lucide-react';

export type ToastVariant = 'success' | 'info' | 'error';

interface ToastItem {
  id: string;
  title: string;
  description?: string;
  variant: ToastVariant;
}

interface ToastContextValue {
  addToast: (toast: Omit<ToastItem, 'id'>) => void;
}

const ToastContext = createContext<ToastContextValue | undefined>(undefined);

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<ToastItem[]>([]);

  const dismiss = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  const addToast = useCallback(
    ({ title, description, variant }: Omit<ToastItem, 'id'>) => {
      const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setToasts((prev) => [...prev.slice(-3), { id, title, description, variant }]);
      window.setTimeout(() => {
        dismiss(id);
      }, 4200);
    },
    [dismiss]
  );

  return (
    <ToastContext.Provider value={{ addToast }}>
      {children}
      <div
        aria-live="polite"
        className="fixed bottom-5 right-5 z-50 flex flex-col gap-2.5 max-w-sm w-full pointer-events-none px-4 sm:px-0"
      >
        {toasts.map((toast) => {
          const isError = toast.variant === 'error';
          const isSuccess = toast.variant === 'success';

          return (
            <div
              key={toast.id}
              role="status"
              className={`pointer-events-auto rounded-xl px-4 py-3 shadow-lg border flex items-start gap-3 transition-all duration-150 ${
                isError
                  ? 'bg-[#FDECE9] border-[#E8412C] text-[#181A17]'
                  : isSuccess
                  ? 'bg-[#E5ECD9] border-[#7E9468] text-[#181A17]'
                  : 'bg-[#FCFBF8] border-[#9CAF88] text-[#181A17]'
              }`}
            >
              <div className="mt-0.5 shrink-0">
                {isSuccess && (
                  <CheckCircle2 className="w-4 h-4 text-[#39462D]" aria-hidden="true" />
                )}
                {toast.variant === 'info' && (
                  <Info className="w-4 h-4 text-[#52584D]" aria-hidden="true" />
                )}
                {isError && (
                  <AlertCircle className="w-4 h-4 text-[#E8412C]" aria-hidden="true" />
                )}
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-bold text-[#181A17]">{toast.title}</p>
                {toast.description && (
                  <p className="text-xs text-[#52584D] mt-0.5 leading-relaxed">{toast.description}</p>
                )}
              </div>
              <button
                type="button"
                onClick={() => dismiss(toast.id)}
                className="text-[#52584D] hover:text-[#181A17] hover:bg-[#181A17]/5 p-1 rounded-lg focus-visible:outline-2 focus-visible:outline-[#E8412C]"
                aria-label="Dismiss notification"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast must be used within ToastProvider');
  return ctx;
}
