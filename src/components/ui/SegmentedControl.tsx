interface SegmentedOption<T extends string> {
  value: T;
  label: string;
}

interface SegmentedControlProps<T extends string> {
  label: string;
  value: T;
  options: Array<SegmentedOption<T>>;
  onChange: (next: T) => void;
  size?: 'sm' | 'md';
  fullWidth?: boolean;
}

/**
 * Unified accessible segmented control with 44px touch targets and crisp active pill.
 */
export function SegmentedControl<T extends string>({
  label,
  value,
  options,
  onChange,
  size = 'md',
  fullWidth = false,
}: SegmentedControlProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`inline-flex items-center p-0.5 bg-slate-200/60 border border-slate-900/[0.06] rounded-[10px] gap-0.5 ${
        fullWidth ? 'w-full grid' : ''
      }`}
      style={fullWidth ? { gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` } : undefined}
    >
      {options.map((opt) => {
        const active = value === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(opt.value)}
            className={`${
              size === 'sm' ? 'px-2.5 py-1.5 text-xs' : 'px-3.5 py-1.5 text-xs sm:text-sm'
            } min-h-[44px] lg:min-h-[34px] rounded-[8px] transition-all duration-150 whitespace-nowrap shrink-0 flex items-center justify-center ${
              active
                ? 'bg-white text-slate-950 shadow-[0_1px_2px_rgba(15,23,42,0.08)] ring-1 ring-slate-900/[0.05] font-semibold'
                : 'text-slate-600 hover:text-slate-900 font-medium'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
