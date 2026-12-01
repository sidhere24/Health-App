import { CalendarDays, CheckSquare, FlaskConical, ShoppingBag, SlidersHorizontal } from 'lucide-react';
import type { ActiveTab } from './SidebarNav';

interface MobileBottomNavProps {
  activeTab: ActiveTab;
  onSelectTab: (tab: ActiveTab) => void;
  onOpenProfileDrawer: () => void;
}

const TABS: Array<{ id: ActiveTab; label: string; icon: typeof CheckSquare }> = [
  { id: 'overview', label: 'Today', icon: CheckSquare },
  { id: 'weekly', label: 'Weekly', icon: CalendarDays },
  { id: 'grocery', label: 'Grocery', icon: ShoppingBag },
  { id: 'labs', label: 'Labs AI', icon: FlaskConical },
];

export function MobileBottomNav({
  activeTab,
  onSelectTab,
  onOpenProfileDrawer,
}: MobileBottomNavProps) {
  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 pb-safe bg-white/95 backdrop-blur-md border-t border-slate-200/90 shadow-[0_-4px_16px_rgba(15,23,42,0.05)]"
    >
      <div className="h-16 grid grid-cols-5 items-center px-1.5">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center min-h-[48px] rounded-xl transition-colors ${
                active
                  ? 'text-teal-800 font-semibold bg-teal-50/75'
                  : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              {active && (
                <span
                  className="absolute top-1 w-5 h-0.5 rounded-full bg-teal-700"
                  aria-hidden="true"
                />
              )}
              <Icon className={`w-5 h-5 ${active ? 'text-teal-700' : 'text-slate-500'}`} />
              <span className="text-[11px] tracking-tight mt-0.5 leading-none whitespace-nowrap">
                {tab.label}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenProfileDrawer}
          aria-label="Open Food Index, Profile and Settings"
          className={`relative flex flex-col items-center justify-center min-h-[48px] rounded-xl transition-colors ${
            activeTab === 'foods'
              ? 'text-teal-800 font-semibold bg-teal-50/75'
              : 'text-slate-500 hover:text-slate-900 hover:bg-slate-50'
          }`}
        >
          {activeTab === 'foods' && (
            <span
              className="absolute top-1 w-5 h-0.5 rounded-full bg-teal-700"
              aria-hidden="true"
            />
          )}
          <SlidersHorizontal
            className={`w-5 h-5 ${activeTab === 'foods' ? 'text-teal-700' : 'text-slate-500'}`}
          />
          <span className="text-[11px] tracking-tight mt-0.5 leading-none whitespace-nowrap">
            More
          </span>
        </button>
      </div>
    </nav>
  );
}
