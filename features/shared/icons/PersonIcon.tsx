export function PersonIcon({ size = 14 }: { size?: number }) {
  return (
    <svg
      viewBox="0 0 24 24"
      width={size}
      height={size}
      aria-hidden="true"
      fill="currentColor"
    >
      {/* Fills a circular crop like Clerk: large head, shoulders clipped */}
      <circle cx="12" cy="7.5" r="5" />
      <path d="M2.5 23.5c0-5.2 3.9-8.5 9.5-8.5s9.5 3.3 9.5 8.5V25H2.5z" />
    </svg>
  );
}
