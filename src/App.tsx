import { useCallback, useEffect, useRef, useState } from 'react';
import { BottomNav, type TabId } from './components/BottomNav';
import { Toast, type ToastState } from './components/Toast';
import { ensureSeeded } from './db/seed';
import { MeasurementsPage } from './pages/MeasurementsPage';
import { ProgressPage } from './pages/ProgressPage';
import { SettingsPage } from './pages/SettingsPage';
import { WorkoutPage } from './pages/WorkoutPage';

export function App() {
  const [ready, setReady] = useState(false);
  const [initError, setInitError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState<TabId>('workout');
  const [toast, setToast] = useState<ToastState | null>(null);
  const toastTimerRef = useRef<number | null>(null);

  useEffect(() => {
    ensureSeeded()
      .then(() => setReady(true))
      .catch((err: unknown) => {
        setInitError(
          err instanceof Error ? err.message : 'Ошибка инициализации локальной базы IndexedDB.'
        );
      });
  }, []);

  const notify = useCallback((message: string, tone: 'success' | 'error' = 'success') => {
    setToast({ message, tone });
    if (toastTimerRef.current !== null) {
      window.clearTimeout(toastTimerRef.current);
    }
    toastTimerRef.current = window.setTimeout(() => {
      setToast(null);
    }, 2800);
  }, []);

  if (initError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0B0D11] p-6 text-center text-sm text-rose-300">
        {initError}
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-2 bg-[#0B0D11] text-slate-400">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-slate-700 border-t-sky-400" />
        <span className="text-xs">Открываем локальную базу...</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0B0D11] text-[#F1F5F9] safe-top">
      <Toast toast={toast} />

      <main>
        {activeTab === 'workout' && <WorkoutPage onNotify={notify} />}
        {activeTab === 'progress' && <ProgressPage onNotify={notify} />}
        {activeTab === 'measurements' && <MeasurementsPage onNotify={notify} />}
        {activeTab === 'settings' && <SettingsPage onNotify={notify} />}
      </main>

      <BottomNav activeTab={activeTab} onChange={setActiveTab} />
    </div>
  );
}

export default App;
