export default function Logo({ size = 28 }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id="logo-grad" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop stopColor="#6b86ff" />
          <stop offset="1" stopColor="#3b5bf5" />
        </linearGradient>
      </defs>
      <rect width="32" height="32" rx="9" fill="url(#logo-grad)" />
      <path
        d="M7.5 19.8c2.7 0 3.7-5 6.6-5 2.3 0 2.7 2.7 4.6 2.7 1.6 0 2.3-1.5 2.3-2.9 0-1.6 1.4-2.6 3.1-2.6"
        stroke="#fff"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <circle cx="21.2" cy="12.4" r="1.2" fill="#fff" />
      <path d="M8 23.2c4.6 1.6 11.2 1.4 16-1" stroke="rgba(255,255,255,.65)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}
