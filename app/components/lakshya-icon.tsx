import type { ReactElement } from "react";

const paths: Record<string, ReactElement[]> = {
  home: [<path key="1" d="m3 10 9-7 9 7" />, <path key="2" d="M5 9.5V21h14V9.5" />, <path key="3" d="M9 21v-7h6v7" />],
  book: [<path key="1" d="M4 5.5A2.5 2.5 0 0 1 6.5 3H11v17H6.5A2.5 2.5 0 0 0 4 22z" />, <path key="2" d="M20 5.5A2.5 2.5 0 0 0 17.5 3H13v17h4.5A2.5 2.5 0 0 1 20 22z" />],
  practice: [<rect key="1" x="4.5" y="3.5" width="15" height="17" rx="2.5" />, <path key="2" d="m8 12 2.3 2.3L16.5 8" />, <path key="3" d="M8 7h2M8 17h2" />],
  music: [<path key="1" d="M9 18V5l12-2v13M9 18a3 3 0 1 1-3-3c1.7 0 3 1.3 3 3zM21 16a3 3 0 1 1-3-3c1.7 0 3 1.3 3 3z" />],
  timer: [<circle key="1" cx="12" cy="13" r="7.5" />, <path key="2" d="M9 2h6M12 2v3M17.5 7.5 19 6" />],
  note: [<path key="1" d="M6 3.5h9.5L19 7v13.5H6z" />, <path key="2" d="M15 3.5V8h4M9 12h7M9 16h5" />],
  chart: [<path key="1" d="M4 19.5V10M10 19.5V6M16 19.5V12M22 19.5V3.5" />],
  users: [<circle key="1" cx="9" cy="8" r="3.2" />, <path key="2" d="M3.5 20c.4-3.7 2.2-5.8 5.5-5.8s5.1 2.1 5.5 5.8M16.2 10a2.6 2.6 0 1 0 0-5.2M16 14.5c2.7-.2 4.6 1.6 5 4.5" />],
  "user-plus": [<circle key="1" cx="9" cy="8" r="3.2" />, <path key="2" d="M3.5 20c.4-3.7 2.2-5.8 5.5-5.8s5.1 2.1 5.5 5.8M18 11v7M14.5 14.5h7" />],
  message: [<path key="1" d="M4 5.5h16v11H9l-5 4z" />, <path key="2" d="M8 9h8M8 12h5" />],
  groups: [<path key="1" d="M7 5.5a3 3 0 1 1 0 6 3 3 0 0 1 0-6zM17 6.5a2.5 2.5 0 1 1 0 5" />, <path key="2" d="M1.5 20c.5-3.8 2.4-5.5 5.5-5.5s5 1.7 5.5 5.5M14 15c2.6-.8 5.8.8 6.8 5" />],
  target: [<circle key="1" cx="12" cy="12" r="8" />, <circle key="2" cx="12" cy="12" r="4" />, <circle key="3" cx="12" cy="12" r="1.2" fill="currentColor" stroke="none" />],
  refresh: [<path key="1" d="M20 11a8 8 0 0 0-13.8-4L4 10" />, <path key="2" d="M4 5v5h5M4 13a8 8 0 0 0 13.8 4L20 14" />, <path key="3" d="M20 19v-5h-5" />],
  trophy: [<path key="1" d="M8 4h8v4a4 4 0 0 1-8 0zM5 6H3v2a4 4 0 0 0 4 4M19 6h2v2a4 4 0 0 1-4 4M12 12v5M8 21h8M9 17h6" />],
  bell: [<path key="1" d="M6 10a6 6 0 0 1 12 0c0 5 2 5 2 7H4c0-2 2-2 2-7z" />, <path key="2" d="M10 21h4" />],
  briefcase: [<rect key="1" x="3" y="7" width="18" height="13" rx="2" />, <path key="2" d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2M3 12h18M10 12v2h4v-2" />],
  settings: [<path key="1" d="M12 8a4 4 0 1 0 0 8 4 4 0 0 0 0-8z" />, <path key="2" d="m4 15 1-2-1-2 2-1 .5-2.2 2.3.1 1.3-1.8 1.9 1 1.9-1 1.3 1.8 2.3-.1L19 9l2 1-1 2 1 2-2 1-.5 2.2-2.3-.1-1.3 1.8-1.9-1-1.9 1-1.3-1.8-2.3.1L7 17z" />],
  search: [<circle key="1" cx="10.5" cy="10.5" r="6.5" />, <path key="2" d="m16 16 5 5" />],
  sparkles: [<path key="1" d="m12 2 1.4 4.7L18 8l-4.6 1.3L12 14l-1.4-4.7L6 8l4.6-1.3z" />, <path key="2" d="m19 14 .8 2.2L22 17l-2.2.8L19 20l-.8-2.2L16 17l2.2-.8z" />],
  help: [<circle key="1" cx="12" cy="12" r="9" />, <path key="2" d="M9.5 9a2.5 2.5 0 1 1 4.3 1.8c-1.1 1-1.8 1.3-1.8 2.7M12 17h.01" />],
  notebook: [<path key="1" d="M6 3h12v18H6zM9 3v18" />, <path key="2" d="M3 7h3M3 12h3M3 17h3M12 7h3M12 11h4M12 15h3" />],
  map: [<path key="1" d="m3 6 6-3 6 3 6-3v15l-6 3-6-3-6 3z" />, <path key="2" d="M9 3v15M15 6v15" />],
  calendar: [<rect key="1" x="3" y="5" width="18" height="16" rx="2" />, <path key="2" d="M7 3v4M17 3v4M3 10h18M7 14h.01M11 14h.01M15 14h.01M7 18h.01M11 18h.01" />],
  graduation: [<path key="1" d="m3 9 9-5 9 5-9 5z" />, <path key="2" d="M7 11v5c2.6 2 9.4 2 12 0v-5M21 9v7" />],
  location: [<path key="1" d="M12 21s6-5.2 6-11a6 6 0 1 0-12 0c0 5.8 6 11 6 11z" />, <circle key="2" cx="12" cy="10" r="2.2" />],
  clock: [<circle key="1" cx="12" cy="12" r="8.5" />, <path key="2" d="M12 7v5l3 2" />],
  image: [<rect key="1" x="3" y="4" width="18" height="16" rx="2" />, <circle key="2" cx="8" cy="9" r="1.5" />, <path key="3" d="m4 17 5-5 4 4 2-2 5 5" />],
  download: [<path key="1" d="M12 3v12M7 10l5 5 5-5M4 20h16" />],
  save: [<path key="1" d="M5 3h11l3 3v15H5z" />, <path key="2" d="M8 3v6h7V3M8 17h8" />],
  lightbulb: [<path key="1" d="M9 18h6M10 21h4" />, <path key="2" d="M8 15.5c-1.2-1.1-2-2.6-2-4.3A6 6 0 0 1 18 11.2c0 1.7-.8 3.2-2 4.3-.7.7-1 1.2-1.2 2.5h-5.6c-.2-1.3-.5-1.8-1.2-2.5z" />],
  brain: [<path key="1" d="M9 5.5A3 3 0 0 0 4 8a3 3 0 0 0 1 5.6A3 3 0 0 0 8 19a3 3 0 0 0 4-2.5 3 3 0 0 0 4 2.5 3 3 0 0 0 3-5.4A3 3 0 0 0 20 8a3 3 0 0 0-5-2.5A3 3 0 0 0 9 5.5z" />, <path key="2" d="M12 4v16M8 9h4M12 14h4" />],
  list: [<path key="1" d="M8 6h12M8 12h12M8 18h12" />, <path key="2" d="M4 6h.01M4 12h.01M4 18h.01" />],
  pen: [<path key="1" d="m5 19 3.5-.8L19 7.7a2.1 2.1 0 0 0-3-3L5.8 15.2z" />, <path key="2" d="m14 6 4 4" />],
  bolt: [<path key="1" d="m13 2-8 12h6l-1 8 8-12h-6z" />],
  file: [<path key="1" d="M6 3h8l4 4v14H6zM14 3v5h5M9 13h6M9 17h6" />],
  "chevron-down": [<path key="1" d="m6 9 6 6 6-6" />],
  "chevron-right": [<path key="1" d="m9 6 6 6-6 6" />],
  "chevron-left": [<path key="1" d="m15 6-6 6 6 6" />],
  "arrow-right": [<path key="1" d="M4 12h16M13 6l6 6-6 6" />],
  "arrow-up-right": [<path key="1" d="M5 19 19 5M9 5h10v10" />],
  plus: [<path key="p" d="M12 5v14M5 12h14"/>],
  close: [<path key="1" d="m6 6 12 12M18 6 6 18" />],
  more: [<circle key="1" cx="5" cy="12" r="1.1" fill="currentColor" stroke="none" />, <circle key="2" cx="12" cy="12" r="1.1" fill="currentColor" stroke="none" />, <circle key="3" cx="19" cy="12" r="1.1" fill="currentColor" stroke="none" />],
  check: [<path key="1" d="m5 12 4 4L19 6" />],
  alert: [<path key="1" d="M12 3 2.5 20h19z" />, <path key="2" d="M12 9v5M12 17h.01" />],
  external: [<path key="1" d="M14 4h6v6M20 4l-9 9" />, <path key="2" d="M18 13v5a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V9a2 2 0 0 1 2-2h5" />],
  lock: [<rect key="1" x="5" y="10" width="14" height="10" rx="2" />, <path key="2" d="M8 10V7a4 4 0 0 1 8 0v3" />],
  crown: [<path key="1" d="m4 7 3 3 5-6 5 6 3-3-2 12H6z" />, <path key="2" d="M7 19h10" />],
  heart: [<path key="1" d="M20 8.5c0 5-8 10-8 10s-8-5-8-10A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 1.5z" />],
  comment: [<path key="1" d="M4 5.5h16v11H9l-5 4z" />],
  share: [<circle key="1" cx="18" cy="5" r="2.3" />, <circle key="2" cx="6" cy="12" r="2.3" />, <circle key="3" cx="18" cy="19" r="2.3" />, <path key="4" d="m8 11 8-4M8 13l8 4" />],
  send: [<path key="1" d="m3 11 18-8-7 18-3.5-7z" />, <path key="2" d="M10.5 14 21 3" />],
  rotate: [<path key="1" d="M20 11a8 8 0 0 0-13.8-4L4 10M4 10V5M4 10h5M4 13a8 8 0 0 0 13.8 4L20 14M20 14v5M20 14h-5" />],
  user: [<circle key="1" cx="12" cy="8" r="3.2" />, <path key="2" d="M5 21c.5-4.2 2.7-6.2 7-6.2s6.5 2 7 6.2" />],
  folder: [<path key="1" d="M3 6h7l2 2h9v10.5A2.5 2.5 0 0 1 18.5 21h-14A2.5 2.5 0 0 1 2 18.5V6z" />],
  flask: [<path key="f" d="M9 2h6M10 2v5l-4.5 8A3 3 0 0 0 8.2 19h7.6a3 3 0 0 0 2.7-4l-4.5-8V2M8 13h8" />],
  play: [<polygon key="1" points="6 4 20 12 6 20 6 4" fill="currentColor" stroke="none" />],
  pause: [<rect key="1" x="6" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none" />, <rect key="2" x="14" y="4" width="4" height="16" rx="1" fill="currentColor" stroke="none" />],
  stop: [<rect key="1" x="6" y="6" width="12" height="12" rx="2" fill="currentColor" stroke="none" />],
  "heart-solid": [<path key="1" d="M20 8.5c0 5-8 10-8 10s-8-5-8-10A4.5 4.5 0 0 1 12 7a4.5 4.5 0 0 1 8 1.5z" fill="currentColor" />],
  bookmark: [<path key="1" d="M6 3h12v18l-6-4-6 4z" />],
  upload: [<path key="1" d="M12 15V4M7 9l5-5 5 5M4 20h16" />],
  camera: [<path key="1" d="M4 7h3l2-2h6l2 2h3v12H4z" />, <circle key="2" cx="12" cy="13" r="3.5" />],
  trash: [<path key="1" d="M4 6h16M9 6V4h6v2M6 6l1 14h10l1-14M10 10v6M14 10v6" />],
  edit: [<path key="1" d="M11 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-6" />, <path key="2" d="M18.5 2.5a2.1 2.1 0 0 1 3 3L12 15l-4 1 1-4z" />],
  award: [<circle key="1" cx="12" cy="8.5" r="5.5" />, <path key="2" d="M8.5 13 7 22l5-2.5L17 22l-1.5-9" />],
  flame: [<path key="1" d="M12 2c.5 4-3 5.5-3 9.5a4.5 4.5 0 0 0 9 0c0-2.5-1.5-4.5-2.5-5.5-.3 1.8-1.5 2.5-2.5 2.5C12.5 6.5 13 4 12 2z" />],
  compass: [<circle key="1" cx="12" cy="12" r="9" />, <polygon key="2" points="16 8 13.5 13.5 8 16 10.5 10.5 16 8" />],
  layers: [<polygon key="1" points="12 3 21 8 12 13 3 8 12 3" />, <path key="2" d="m3 13 9 5 9-5M3 17.5l9 5 9-5" />],
  terminal: [<polyline key="1" points="4 17 10 11 4 5" />, <line key="2" x1="12" y1="19" x2="20" y2="19" />],
  globe: [<circle key="1" cx="12" cy="12" r="9" />, <path key="2" d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18" />],
  leaf: [<path key="1" d="M19 4C11 4 5 10 5 18c8 0 14-6 14-14z" />, <path key="2" d="M5 19c2-4 5-7 9-9" />],
  mic: [<rect key="1" x="9" y="3" width="6" height="10" rx="3" />, <path key="2" d="M5 11a7 7 0 0 0 14 0M12 18v3M8 21h8" />],
  cog: [<circle key="1" cx="12" cy="12" r="3" />, <path key="2" d="M19.4 15a1.65 1.65 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.65 1.65 0 0 0-1.8-.3 1.65 1.65 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.65 1.65 0 0 0-1-1.5 1.65 1.65 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.65 1.65 0 0 0 .3-1.8 1.65 1.65 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.65 1.65 0 0 0 1.5-1 1.65 1.65 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.65 1.65 0 0 0 1.8.3H9a1.65 1.65 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.65 1.65 0 0 0 1 1.5 1.65 1.65 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.65 1.65 0 0 0-.3 1.8V9a1.65 1.65 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.65 1.65 0 0 0-1.5 1z" />],
  shield: [<path key="1" d="M12 3 4 6.5v5.5c0 4.6 3.4 8.5 8 9.5 4.6-1 8-4.9 8-9.5V6.5z" />, <path key="2" d="m9 12 2 2 4-4" />],
  puzzle: [<path key="1" d="M14 4a2 2 0 0 0-4 0H6v4.5a2 2 0 0 1 0 4V18h4.5a2 2 0 0 1 4 0H19v-5.5a2 2 0 0 0 0-4V4z" />],
  grid: [<rect key="1" x="3.5" y="3.5" width="7" height="7" rx="1.5" />, <rect key="2" x="13.5" y="3.5" width="7" height="7" rx="1.5" />, <rect key="3" x="3.5" y="13.5" width="7" height="7" rx="1.5" />, <rect key="4" x="13.5" y="13.5" width="7" height="7" rx="1.5" />],
  hourglass: [<path key="1" d="M6 3h12M6 21h12M7 3c0 5 5 6 5 9s-5 4-5 9M17 3c0 5-5 6-5 9s5 4 5 9" />],
  percent: [<line key="1" x1="19" y1="5" x2="5" y2="19" />, <circle key="2" cx="7" cy="7" r="2.2" />, <circle key="3" cx="17" cy="17" r="2.2" />],
  calculator: [<rect key="1" x="5" y="3" width="14" height="18" rx="2" />, <path key="2" d="M8.5 7h7M8.5 12h1M12 12h1M15.5 12h1M8.5 16h1M12 16h1M15.5 16h1" />],
  activity: [<polyline key="1" points="3 12 7 12 10 5 14 19 17 12 21 12" />],
  "arrow-left": [<path key="1" d="M20 12H4M11 6l-6 6 6 6" />],
  eye: [<path key="1" d="M2 12s3.8-6.5 10-6.5S22 12 22 12s-3.8 6.5-10 6.5S2 12 2 12z" />, <circle key="2" cx="12" cy="12" r="2.8" />],
  "eye-off": [<path key="1" d="M3 3l18 18M10.6 10.6a2.8 2.8 0 0 0 3.8 3.8M9.9 5.3A10.7 10.7 0 0 1 12 5.5c6.2 0 10 6.5 10 6.5a18 18 0 0 1-3.3 4.2M6.2 6.8C3.6 8.7 2 12 2 12s3.8 6.5 10 6.5c1.5 0 2.9-.3 4.1-.8" />],
  sliders: [<path key="1" d="M4 7h16M4 17h16M8 4v6M15 14v6" />],
  atom: [<circle key="1" cx="12" cy="12" r="1.6" fill="currentColor" stroke="none" />, <ellipse key="2" cx="12" cy="12" rx="9" ry="3.8" transform="rotate(35 12 12)" />, <ellipse key="3" cx="12" cy="12" rx="9" ry="3.8" transform="rotate(-35 12 12)" />],
  magnet: [<path key="1" d="M6 4v7a6 6 0 0 0 12 0V4h-3.5v7a2.5 2.5 0 0 1-5 0V4z" />, <path key="2" d="M6 8h3.5M14.5 8H18" />],
  ruler: [<path key="1" d="m4 15 11-11 5 5-11 11z" />, <path key="2" d="m11 8 2 2M8.5 10.5l2 2M13.5 5.5l2 2" />],
  sigma: [<path key="1" d="M18 5H6l6 7-6 7h12" />],
  scale: [<path key="1" d="M12 3v18M6 21h12M4 7h16M6 7l-2.5 6h5zM18 7l-2.5 6h5z" />],
  hash: [<path key="1" d="M5 9h14M4 15h14M10 4 8 20M16 4l-2 16" />],
};

export function LakshyaIcon({
  name,
  size = 20,
  strokeWidth = 1.9,
  label,
  className,
}: {
  name: string;
  size?: number;
  strokeWidth?: number;
  label?: string;
  className?: string;
}) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
      className={className}
      style={{ flexShrink: 0, display: "inline-block", verticalAlign: "middle" }}
      aria-hidden={label ? undefined : true}
      aria-label={label}
    >
      {paths[name] || []}
    </svg>
  );
}

export function GoogleMark({ size = 18 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" style={{ flexShrink: 0, display: "inline-block" }}>
      <path fill="#4285F4" d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5a5.6 5.6 0 0 1-2.4 3.7v3h3.9c2.3-2.1 3.5-5.2 3.5-8.9z" />
      <path fill="#34A853" d="M12 24c3.2 0 6-1.1 8-3l-3.9-3c-1.1.7-2.5 1.2-4.1 1.2-3.2 0-5.9-2.1-6.9-5H1.1v3.1A12 12 0 0 0 12 24z" />
      <path fill="#FBBC05" d="M5.1 14.2a7.2 7.2 0 0 1 0-4.4V6.7H1.1a12 12 0 0 0 0 10.6l4-3.1z" />
      <path fill="#EA4335" d="M12 4.8c1.8 0 3.4.6 4.6 1.8l3.5-3.5C18 1.2 15.2 0 12 0A12 12 0 0 0 1.1 6.7l4 3.1c1-2.9 3.7-5 6.9-5z" />
    </svg>
  );
}
