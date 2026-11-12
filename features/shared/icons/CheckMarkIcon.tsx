export function CheckMarkIcon({
  size = 14,
  withCircle = true,
}: {
  size?: number;
  withCircle?: boolean;
}) {
  return (
    <svg
      viewBox="0 0 16 16"
      width={size}
      height={size}
      aria-hidden="true"
      fill="none"
    >
      {withCircle ? (
        <circle
          cx="8"
          cy="8"
          r="6.75"
          stroke="currentColor"
          strokeWidth="1.35"
        />
      ) : null}
      {withCircle ? (
        <path
          d="M5.85 8.2 7.35 9.65 10.3 6.55"
          stroke="currentColor"
          strokeWidth="1.45"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      ) : (
        <path
          d="M4.4 8.2 6.9 10.6 11.6 5.2"
          stroke="currentColor"
          strokeWidth="1.7"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      )}
    </svg>
  );
}
