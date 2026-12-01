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
      className={`inline-flex items-center p-0.5 bg-base-300 border border-base-content/10 rounded-[10px] gap-0.5 ${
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
                ? 'bg-base-200 text-base-content shadow-xs ring-1 ring-base-content/10 font-semibold'
                : 'text-base-content/65 hover:text-base-content font-medium'
            }`}
          >
            {opt.label}
          </button>
        );
      })}
    </div>
  );
}
