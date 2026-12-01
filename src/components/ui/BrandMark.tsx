interface BrandMarkProps {
  className?: string;
}

/**
 * Custom geometric HydraPrep emblem: balanced botanical leaf & steady vitality pulse.
 */
export function BrandMark({ className = 'w-7 h-7' }: BrandMarkProps) {
  return (
    <svg
      viewBox="0 0 32 32"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={className}
    >
      <rect width="32" height="32" rx="9" fill="#0D6E66" />
      <rect
        x="0.5"
        y="0.5"
        width="31"
        height="31"
        rx="8.5"
        stroke="white"
        strokeOpacity="0.16"
      />
      <path
        d="M16 7.5C11.4 10.6 9.5 14.3 9.5 18.2C9.5 21.8 12.4 24.5 16 24.5C19.6 24.5 22.5 21.8 22.5 18.2C22.5 14.3 20.6 10.6 16 7.5Z"
        stroke="white"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M16 12.2V21.5M16 17.6L19.1 15.1"
        stroke="white"
        strokeWidth="1.9"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}
