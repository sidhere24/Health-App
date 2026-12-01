import { Download, Menu, Type } from 'lucide-react';
import type { TextSizeMode } from '../types/nutrition';
import { PWAInstallButton } from './PWAInstallButton';
import type { ActiveTab } from './SidebarNav';
import { BrandMark } from './ui/BrandMark';

interface TopBarProps {
  activeTab: ActiveTab;
  textSize: TextSizeMode;
  onToggleTextSize: () => void;
  onOpenMobileMenu: () => void;
  onExportGroceryCsv: () => void;
}

const TAB_TITLES: Record<ActiveTab, { full: string; mobile: string }> = {
  overview: { full: 'Daily Tracker', mobile: 'Daily Tracker' },
  weekly: { full: 'Next & Weekly Prep', mobile: 'Weekly Prep' },
  grocery: { full: 'Grocery List', mobile: 'Grocery List' },
  labs: { full: 'Lab Tests & AI', mobile: 'Lab Tests AI' },
  foods: { full: 'Food Index', mobile: 'Food Index' },
};

export function TopBar({
  activeTab,
  textSize,
  onToggleTextSize,
  onOpenMobileMenu,
  onExportGroceryCsv,
}: TopBarProps) {
  const isLarge = textSize === 'large';

  return (
    <header className="sticky top-0 z-30 pt-safe bg-white/85 backdrop-blur-md border-b border-slate-900/[0.07]">
      <div className="h-14 px-4 sm:px-6 lg:px-8 flex items-center justify-between gap-3 max-w-[1240px] w-full mx-auto">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileMenu}
            aria-label="Open navigation and profile menu"
            className="lg:hidden p-2 -ml-2 rounded-lg text-slate-600 hover:text-slate-950 hover:bg-slate-900/[0.05] min-h-[44px] min-w-[44px] flex items-center justify-center transition-colors"
          >
            <Menu className="w-5 h-5" />
          </button>

          <div className="flex items-center gap-2 text-sm min-w-0">
            <BrandMark className="lg:hidden w-7 h-7 shrink-0" />
            <span className="hidden lg:inline font-medium text-slate-400 whitespace-nowrap shrink-0">
              HydraPrep
            </span>
            <span className="hidden lg:inline text-slate-300" aria-hidden="true">
              /
            </span>
            <h1 className="font-display text-[15px] sm:text-base font-semibold text-slate-900 truncate">
              <span className="sm:hidden">{TAB_TITLES[activeTab].mobile}</span>
              <span className="hidden sm:inline">{TAB_TITLES[activeTab].full}</span>
            </h1>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <PWAInstallButton />

          <button
            type="button"
            onClick={onToggleTextSize}
            aria-pressed={isLarge}
            aria-label={isLarge ? 'Switch to standard text size' : 'Switch to larger comfortable text size'}
            title="Toggle larger, easier-to-read text"
            className={`inline-flex items-center gap-1.5 px-3 py-1.5 min-h-[44px] lg:min-h-[36px] text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 ${
              isLarge
                ? 'bg-slate-900 text-white border-slate-900'
                : 'bg-white text-slate-700 border-slate-900/[0.11] hover:bg-slate-50 hover:text-slate-950 shadow-[0_1px_2px_rgba(15,23,42,0.03)]'
            }`}
          >
            <Type className={`w-3.5 h-3.5 ${isLarge ? 'text-white' : 'text-slate-500'}`} />
            <span className="hidden sm:inline">{isLarge ? 'Large Text: On' : 'Large Text'}</span>
            <span className="sm:hidden">{isLarge ? 'A+' : 'Aa'}</span>
          </button>

          <button
            type="button"
            onClick={onExportGroceryCsv}
            className="hp-btn-secondary lg:min-h-[36px] px-3 sm:px-3.5 text-xs"
          >
            <Download className="w-3.5 h-3.5 text-slate-500 shrink-0" />
            <span className="hidden sm:inline">Export CSV</span>
            <span className="sm:hidden">CSV</span>
          </button>
        </div>
      </div>
    </header>
  );
}
