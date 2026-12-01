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

const SECONDARY_SET: Set<ActiveTab> = new Set([
  'analytics',
  'foods',
  'notifications',
  'subscription',
  'settings',
  'support',
]);

export function MobileBottomNav({
  activeTab,
  onSelectTab,
  onOpenProfileDrawer,
}: MobileBottomNavProps) {
  const isMoreActive = SECONDARY_SET.has(activeTab);

  return (
    <nav
      aria-label="Mobile Bottom Navigation"
      className="lg:hidden fixed bottom-0 left-0 right-0 z-40 pb-safe bg-base-200/95 backdrop-blur-lg border-t border-base-content/10"
    >
      <div className="h-[60px] grid grid-cols-5 items-center px-1">
        {TABS.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => onSelectTab(tab.id)}
              aria-current={active ? 'page' : undefined}
              className={`relative flex flex-col items-center justify-center min-h-[48px] rounded-lg transition-colors ${
                active
                  ? 'text-primary font-semibold'
                  : 'text-base-content/60 hover:text-base-content'
              }`}
            >
              {active && (
                <span
                  className="absolute top-0.5 w-6 h-[2.5px] rounded-full bg-primary"
                  aria-hidden="true"
                />
              )}
              <Icon className={`w-[20px] h-[20px] ${active ? 'text-primary' : 'text-base-content/45'}`} />
              <span className="text-[10.5px] tracking-tight mt-1 leading-none whitespace-nowrap">
                {tab.label}
              </span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={onOpenProfileDrawer}
          aria-label="Open Analytics, Food Discovery, Profile and Settings"
          className={`relative flex flex-col items-center justify-center min-h-[48px] rounded-lg transition-colors ${
            isMoreActive
              ? 'text-primary font-semibold'
              : 'text-base-content/60 hover:text-base-content'
          }`}
        >
          {isMoreActive && (
            <span
              className="absolute top-0.5 w-6 h-[2.5px] rounded-full bg-primary"
              aria-hidden="true"
            />
          )}
          <SlidersHorizontal
            className={`w-[20px] h-[20px] ${isMoreActive ? 'text-primary' : 'text-base-content/45'}`}
          />
          <span className="text-[10.5px] tracking-tight mt-1 leading-none whitespace-nowrap">
            More
          </span>
        </button>
      </div>
    </nav>
  );
}
