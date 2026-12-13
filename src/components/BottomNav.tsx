import { Dumbbell, Ruler, SlidersHorizontal, TrendingUp } from 'lucide-react';

export type TabId = 'workout' | 'progress' | 'measurements' | 'settings';

interface BottomNavProps {
  activeTab: TabId;
  onChange: (tab: TabId) => void;
}

const TABS: { id: TabId; label: string; icon: typeof Dumbbell }[] = [
  { id: 'workout', label: 'Тренировка', icon: Dumbbell },
  { id: 'progress', label: 'Прогресс', icon: TrendingUp },
  { id: 'measurements', label: 'Замеры', icon: Ruler },
  { id: 'settings', label: 'План', icon: SlidersHorizontal }
];

export function BottomNav({ activeTab, onChange }: BottomNavProps) {
  return (
    <nav
      aria-label="Основная навигация"
      className="fixed bottom-0 inset-x-0 z-40 border-t border-[#26262A] bg-[#0C0C0E]/95 backdrop-blur-md safe-bottom"
    >
      <div className="mx-auto flex max-w-lg items-center justify-around px-2 pt-1.5">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onChange(tab.id)}
              className={`flex min-h-[48px] min-w-[68px] flex-col items-center justify-center gap-1 rounded-xl px-2 py-1 text-[11px] font-medium transition-colors ${
                active
                  ? 'text-emerald-400'
                  : 'text-zinc-500 hover:text-zinc-300 active:text-zinc-100'
              }`}
            >
              <Icon
                className={`h-5 w-5 transition-transform ${active ? 'scale-105' : ''}`}
                strokeWidth={active ? 2.2 : 1.8}
              />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
