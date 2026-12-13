import { CheckCircle2, AlertCircle } from 'lucide-react';

export interface ToastState {
  message: string;
  tone?: 'success' | 'error';
}

export function Toast({ toast }: { toast: ToastState | null }) {
  if (!toast) return null;
  const isError = toast.tone === 'error';

  return (
    <div className="pointer-events-none fixed top-4 inset-x-0 z-50 flex justify-center px-4">
      <div
        className={`flex max-w-md items-center gap-2 rounded-2xl border px-4 py-2.5 text-sm font-medium shadow-xl backdrop-blur-md ${
          isError
            ? 'border-rose-500/40 bg-rose-950/90 text-rose-100'
            : 'border-emerald-500/35 bg-[#111824]/95 text-emerald-200'
        }`}
      >
        {isError ? (
          <AlertCircle className="h-4 w-4 shrink-0 text-rose-400" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
        )}
        <span>{toast.message}</span>
      </div>
    </div>
  );
}
