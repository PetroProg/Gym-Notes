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
          err instanceof Error ? err.message : 'Ошибка инициализации базы.'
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
    }, 2600);
  }, []);

  if (initError) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0C0C0E] p-6 text-center text-sm text-rose-300">
        {initError}
      </div>
    );
  }

  if (!ready) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-2 bg-[#0C0C0E] text-zinc-400">
        <div className="h-7 w-7 animate-spin rounded-full border-2 border-zinc-800 border-t-emerald-400" />
        <span className="text-xs">Загрузка...</span>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#0C0C0E] text-[#F4F4F5] safe-top">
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
