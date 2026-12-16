export interface ParticleIconProps {
  size?: number;
  className?: string;
}

export function ParticleIcon({ size = 14, className }: ParticleIconProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <circle cx="4" cy="12" r="2.3" />
      <circle cx="10" cy="9" r="1.7" />
      <circle cx="10" cy="15" r="1.7" />
      <circle cx="15.5" cy="6" r="1.5" />
      <circle cx="15.5" cy="12" r="1.8" />
      <circle cx="15.5" cy="18" r="1.5" />
      <circle cx="20.5" cy="4" r="1.1" />
      <circle cx="20.5" cy="9" r="1.2" />
      <circle cx="20.5" cy="15" r="1.2" />
      <circle cx="20.5" cy="20" r="1.1" />
    </svg>
  );
}
