'use client';

import { createContext, useCallback, useContext, useMemo, useState, type ReactNode } from 'react';
import { X, AlertTriangle, CheckCircle, Info } from 'lucide-react';

type DialogButton = { label: string; onClick?: () => void; variant?: 'primary' | 'danger' | 'ghost' };
type DialogState = {
  open: boolean;
  title: string;
  message: ReactNode;
  icon?: 'warn' | 'ok' | 'info';
  buttons?: DialogButton[];
};

type DialogApi = {
  alert: (title: string, message: ReactNode, icon?: 'warn' | 'ok' | 'info') => Promise<void>;
  confirm: (title: string, message: ReactNode, confirmLabel?: string) => Promise<boolean>;
  custom: (state: Omit<DialogState, 'open'>) => Promise<void>;
};

const DialogCtx = createContext<DialogApi | null>(null);

export function DialogProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<DialogState | null>(null);
  const [resolver, setResolver] = useState<((v: unknown) => void) | null>(null);

  const close = useCallback((value: unknown) => {
    setState(null);
    if (resolver) {
      resolver(value);
      setResolver(null);
    }
  }, [resolver]);

  const api = useMemo<DialogApi>(() => ({
    alert(title, message, icon = 'info') {
      return new Promise<void>((resolve) => {
        setState({ open: true, title, message, icon, buttons: [{ label: 'OK', variant: 'primary' }] });
        setResolver(() => resolve);
      });
    },
    custom(s) {
      return new Promise<void>((resolve) => {
        setState({ ...s, open: true });
        setResolver(() => resolve);
      });
    },
    confirm(title, message, confirmLabel = 'Confirm') {
      return new Promise<boolean>((resolve) => {
        setState({
          open: true,
          title,
          message,
          icon: 'warn',
          buttons: [
            { label: 'Cancel', variant: 'ghost' },
            { label: confirmLabel, variant: 'danger' },
          ],
        });
        setResolver(() => resolve);
      });
    },
  }), []);

  const iconEl =
    state?.icon === 'warn' ? (
      <AlertTriangle className="h-7 w-7 text-amber-400" />
    ) : state?.icon === 'ok' ? (
      <CheckCircle className="h-7 w-7 text-emerald-400" />
    ) : (
      <Info className="h-7 w-7 text-cyan-400" />
    );

  const btnClass = (variant?: string) =>
    variant === 'danger'
      ? 'bg-red-600 hover:bg-red-500 text-white'
      : variant === 'primary'
        ? 'bg-cyan-500 hover:bg-cyan-400 text-black font-semibold'
        : 'bg-zinc-800 hover:bg-zinc-700 text-zinc-200';

  return (
    <DialogCtx.Provider value={api}>
      {children}
      {state?.open && (
        <div
          className="fixed inset-0 z-[9999] flex items-center justify-center bg-black/70 p-4 max-sm:p-3"
          onKeyDown={(e) => {
            if (e.key === 'Enter' && state.buttons && state.buttons.length) {
              const primary = state.buttons.find((b) => b.variant === 'primary') ?? state.buttons[state.buttons.length - 1];
              primary.onClick?.();
              close(true);
            }
          }}
        >
          <div className="w-full max-w-md rounded-lg border border-zinc-700 bg-zinc-900 shadow-2xl flex max-h-[calc(100dvh-2rem)] flex-col max-sm:rounded-2xl">
            <div className="flex items-start justify-between border-b border-zinc-800 px-5 py-4 max-sm:gap-2 max-sm:px-4 max-sm:py-3">
              <div className="flex items-center gap-3 max-sm:min-w-0">
                {iconEl}
                <h3 className="font-semibold text-zinc-100 max-sm:min-w-0 max-sm:break-words">{state.title}</h3>
              </div>
              <button
                onClick={() => close(false)}
                className="rounded p-1 text-zinc-500 hover:bg-zinc-800 hover:text-zinc-200 max-sm:shrink-0 max-sm:p-2.5"
                aria-label="Close"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="px-5 py-4 text-sm leading-relaxed text-zinc-300 min-h-0 overflow-y-auto break-words max-sm:px-4">{state.message}</div>
            {state.buttons && state.buttons.length > 0 && (
              <div className="flex justify-end gap-2 border-t border-zinc-800 px-5 py-3 max-sm:px-4">
                {state.buttons.map((b, i) => (
                  <button
                    key={i}
                    onClick={() => {
                      b.onClick?.();
                      close(b.variant === 'ghost' ? false : true);
                    }}
                    className={`rounded px-4 py-2 text-sm transition-colors max-sm:min-h-11 max-sm:flex-1 ${btnClass(b.variant)}`}
                  >
                    {b.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </DialogCtx.Provider>
  );
}

export function useDialog(): DialogApi {
  const ctx = useContext(DialogCtx);
  if (!ctx) throw new Error('useDialog must be used inside DialogProvider');
  return ctx;
}