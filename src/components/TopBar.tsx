import { Bell, Download, Menu, Moon, Sun, Type, UserCheck } from 'lucide-react';
import { useTheme } from '../hooks/useTheme';
import type { AuthUserSummary } from '../services/apiClient';
import type { TextSizeMode } from '../types/nutrition';
import { PWAInstallButton } from './PWAInstallButton';
import type { ActiveTab } from './SidebarNav';
import { BrandMark } from './ui/BrandMark';

interface TopBarProps {
  activeTab: ActiveTab;
  textSize: TextSizeMode;
  authUser: AuthUserSummary | null;
  unreadNotifications: number;
  onToggleTextSize: () => void;
  onOpenMobileMenu: () => void;
  onOpenAuthModal: () => void;
  onOpenNotifications: () => void;
  onExportGroceryCsv: () => void;
}

const TAB_TITLES: Record<ActiveTab, { full: string; mobile: string }> = {
  overview: { full: 'Daily Tracker', mobile: 'Today' },
  weekly: { full: 'Next & Weekly Prep', mobile: 'Weekly Prep' },
  analytics: { full: 'Nutrition Analytics', mobile: 'Analytics' },
  grocery: { full: 'Grocery List', mobile: 'Grocery' },
  labs: { full: 'Lab Tests & AI', mobile: 'Lab Tests' },
  foods: { full: 'Food Discovery', mobile: 'Foods' },
  notifications: { full: 'Notifications', mobile: 'Alerts' },
  subscription: { full: 'Plans & Tiers', mobile: 'Plans' },
  settings: { full: 'Settings & Privacy', mobile: 'Settings' },
  support: { full: 'Help & Support', mobile: 'Support' },
};

export function TopBar({
  activeTab,
  textSize,
  authUser,
  unreadNotifications,
  onToggleTextSize,
  onOpenMobileMenu,
  onOpenAuthModal,
  onOpenNotifications,
  onExportGroceryCsv,
}: TopBarProps) {
  const { resolved, setTheme } = useTheme();
  const isLarge = textSize === 'large';

  return (
    <header className="sticky top-0 z-30 pt-safe bg-base-200/88 backdrop-blur-md border-b border-base-content/10">
      <div className="h-14 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-2 sm:gap-3 max-w-[1240px] w-full mx-auto">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation and profile menu"
            className="lg:hidden btn btn-ghost btn-square btn-sm min-h-[44px] min-w-[44px]"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 text-sm min-w-0">
            <BrandMark className="lg:hidden w-7 h-7 shrink-0" />
            <span className="hidden lg:inline font-medium text-base-content/50 whitespace-nowrap shrink-0">
              HydraPrep
            </span>
            <span className="hidden lg:inline text-base-content/30" aria-hidden="true">
              /
            </span>
            <h1 className="font-display text-[15px] sm:text-base font-semibold text-base-content truncate">
              <span className="sm:hidden">{TAB_TITLES[activeTab].mobile}</span>
              <span className="hidden sm:inline">{TAB_TITLES[activeTab].full}</span>
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton />

          <button
            type="button"
            onClick={() => setTheme(resolved === 'dark' ? 'light' : 'dark')}
            aria-label={`Switch to ${resolved === 'dark' ? 'light' : 'dark'} theme`}
            title={`Switch to ${resolved === 'dark' ? 'light' : 'dark'} theme`}
            className="btn btn-ghost btn-sm btn-square min-h-[44px] lg:min-h-[36px] min-w-[44px] lg:min-w-[36px]"
          >
            {resolved === 'dark' ? (
              <Sun className="w-4 h-4 text-accent" />
            ) : (
              <Moon className="w-4 h-4 text-base-content/70" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenNotifications}
            aria-label="Open notifications"
            className="relative btn btn-ghost btn-sm btn-square min-h-[44px] lg:min-h-[36px] min-w-[44px] lg:min-w-[36px]"
          >
            <Bell className="w-4 h-4 text-base-content/70" />
            {unreadNotifications > 0 && (
              <span className="inline-flex items-center justify-center min-w-[18px] h-[18px] px-1 rounded-full bg-primary text-primary-content text-[10px] font-mono font-semibold absolute top-0.5 right-0.5">
                {unreadNotifications}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleTextSize}
            aria-pressed={isLarge}
            aria-label={isLarge ? 'Switch to standard text size' : 'Switch to larger comfortable text size'}
            className={`hidden md:inline-flex btn btn-sm min-h-[36px] gap-1.5 ${
              isLarge ? 'btn-neutral' : 'btn-outline border-base-content/15'
            }`}
          >
            <Type className="w-3.5 h-3.5" />
            <span>{isLarge ? 'Large Text: On' : 'Large Text'}</span>
          </button>

          <button
            type="button"
            onClick={onExportGroceryCsv}
            className="hp-btn-secondary lg:min-h-[36px] px-2.5 sm:px-3.5 text-xs"
          >
            <Download className="w-3.5 h-3.5 text-base-content/60 shrink-0" />
            <span className="hidden sm:inline">CSV</span>
          </button>

          <button
            type="button"
            onClick={onOpenAuthModal}
            className={`btn btn-sm min-h-[44px] lg:min-h-[36px] text-xs gap-1.5 ${
              authUser ? 'btn-soft btn-primary' : 'btn-primary'
            }`}
          >
            <UserCheck className="w-3.5 h-3.5 shrink-0" />
            <span className="hidden sm:inline">
              {authUser ? authUser.displayName : 'Sign In'}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
