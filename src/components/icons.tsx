/**
 * Strata's single stroke-icon set — Feather-dialect: 24×24 grid, 1.75px
 * stroke, round caps/joins, no fills (except tiny dots). Every glyph in the
 * app comes from here; no emoji, no second icon system.
 *
 * Usage: <Icon.Play size={20} className="text-amber" /> — color inherits
 * from currentColor.
 */

import * as React from "react";

export interface IconProps extends React.SVGProps<SVGSVGElement> {
  size?: number;
}

function base(
  { size = 20, ...props }: IconProps,
  children: React.ReactNode,
  filled = false
) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth={1.75}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
      focusable="false"
      {...props}
    >
      {children}
    </svg>
  );
}

/* ── Transport ─────────────────────────────────────────────────────────── */

export const Play = (p: IconProps) =>
  base(p, <path d="M7 4.5v15l12-7.5-12-7.5z" fill="currentColor" stroke="none" />);

export const Pause = (p: IconProps) =>
  base(
    p,
    <>
      <rect x="6.5" y="4.5" width="3.5" height="15" rx="1" fill="currentColor" stroke="none" />
      <rect x="14" y="4.5" width="3.5" height="15" rx="1" fill="currentColor" stroke="none" />
    </>
  );

export const SkipBack = (p: IconProps) =>
  base(
    p,
    <>
      <path d="M12 4 A 8 8 0 1 0 20 12" />
      <path d="M12 1.5 L8.5 4 L12 6.5" fill="currentColor" stroke="none" />
      <text x="12" y="15" fontSize="7.5" fontFamily="inherit" fill="currentColor" stroke="none" textAnchor="middle">15</text>
    </>
  );

export const SkipForward = (p: IconProps) =>
  base(
    p,
    <>
      <path d="M12 4 A 8 8 0 1 1 4 12" />
      <path d="M12 1.5 L15.5 4 L12 6.5" fill="currentColor" stroke="none" />
      <text x="12" y="15" fontSize="7.5" fontFamily="inherit" fill="currentColor" stroke="none" textAnchor="middle">30</text>
    </>
  );

export const Previous = (p: IconProps) =>
  base(
    p,
    <>
      <path d="M17 5.5v13l-9-6.5 9-6.5z" fill="currentColor" stroke="none" />
      <line x1="6" y1="5.5" x2="6" y2="18.5" />
    </>
  );

export const Next = (p: IconProps) =>
  base(
    p,
    <>
      <path d="M7 5.5v13l9-6.5-9-6.5z" fill="currentColor" stroke="none" />
      <line x1="18" y1="5.5" x2="18" y2="18.5" />
    </>
  );

/* ── Audio & modes ─────────────────────────────────────────────────────── */

export const Moon = (p: IconProps) =>
  base(p, <path d="M20 13.5A8.5 8.5 0 0 1 10.5 4 8.5 8.5 0 1 0 20 13.5z" />);

export const Mic = (p: IconProps) =>
  base(
    p,
    <>
      <rect x="9" y="3" width="6" height="11" rx="3" />
      <path d="M5.5 11.5a6.5 6.5 0 0 0 13 0" />
      <line x1="12" y1="18" x2="12" y2="21" />
    </>
  );

export const Waves = (p: IconProps) =>
  base(
    p,
    <>
      <path d="M3 9.5c2 -1.8 4 -1.8 6 0s4 1.8 6 0 4 -1.8 6 0" />
      <path d="M3 15c2 -1.8 4 -1.8 6 0s4 1.8 6 0 4 -1.8 6 0" />
    </>
  );

export const Volume = (p: IconProps) =>
  base(
    p,
    <>
      <path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5H4z" fill="currentColor" stroke="none" />
      <path d="M15.5 9a4.5 4.5 0 0 1 0 6" />
      <path d="M18 6.5a8 8 0 0 1 0 11" />
    </>
  );

export const Focus = (p: IconProps) =>
  base(
    p,
    <>
      <circle cx="12" cy="12" r="8.5" />
      <circle cx="12" cy="12" r="2" fill="currentColor" stroke="none" />
    </>
  );

export const Gauge = (p: IconProps) =>
  base(
    p,
    <>
      <path d="M4 15a8 8 0 1 1 16 0" />
      <line x1="12" y1="15" x2="15.5" y2="9.5" />
    </>
  );

/* ── Content ───────────────────────────────────────────────────────────── */

export const BookOpen = (p: IconProps) =>
  base(
    p,
    <>
      <path d="M12 6.5C10.5 5 8.5 4.2 5.5 4.2c-1 0-2 .12-2.5.3v14c.5-.18 1.5-.3 2.5-.3 3 0 5 .8 6.5 2.3 1.5-1.5 3.5-2.3 6.5-2.3 1 0 2 .12 2.5 .3v-14c-.5-.18-1.5-.3-2.5-.3-3 0-5 .8-6.5 2.3z" />
      <line x1="12" y1="6.5" x2="12" y2="20.5" />
    </>
  );

export const Library = (p: IconProps) =>
  base(
    p,
    <>
      <path d="M4 19.5V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v14.5" />
      <path d="M9.5 19.5V5a1 1 0 0 1 1-1h2a1 1 0 0 1 1 1v14.5" />
      <path d="M15 6l3.8-1 3.4 14-3.8 1z" />
      <line x1="2.5" y1="20" x2="21.5" y2="20" />
    </>
  );

export const Note = (p: IconProps) =>
  base(
    p,
    <>
      <path d="M5 4.5A1.5 1.5 0 0 1 6.5 3h11A1.5 1.5 0 0 1 19 4.5v15A1.5 1.5 0 0 1 17.5 21h-11A1.5 1.5 0 0 1 5 19.5v-15z" />
      <line x1="8.5" y1="8" x2="15.5" y2="8" />
      <line x1="8.5" y1="12" x2="15.5" y2="12" />
      <line x1="8.5" y1="16" x2="12.5" y2="16" />
    </>
  );

export const Highlighter = (p: IconProps) =>
  base(
    p,
    <>
      <path d="M9.5 17.5 4 20l2.5-5.5L15.5 5.5a2.1 2.1 0 0 1 3 3L9.5 17.5z" />
      <line x1="13.5" y1="7.5" x2="16.5" y2="10.5" />
    </>
  );

export const Chat = (p: IconProps) =>
  base(
    p,
    <path d="M21 12a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-2.9-.37-4.1-1.03L3 21l1.53-5.4A8.5 8.5 0 1 1 21 12z" />
  );

export const Quote = (p: IconProps) =>
  base(
    p,
    <>
      <path d="M9.5 7.5c-2.5.8-4 2.7-4 5.5v3.5H10V11H7.8c.15-1.5 1-2.5 2.2-3z" fill="currentColor" stroke="none" />
      <path d="M18.5 7.5c-2.5.8-4 2.7-4 5.5v3.5H19V11h-2.2c.15-1.5 1-2.5 2.2-3z" fill="currentColor" stroke="none" />
    </>
  );

export const Star = (p: IconProps) =>
  base(p, <path d="M12 3.5l2.6 5.4 5.9.8-4.3 4.1 1.05 5.85L12 16.85l-5.25 2.8L7.8 13.8 3.5 9.7l5.9-.8L12 3.5z" />);

export const Flame = (p: IconProps) =>
  base(
    p,
    <path d="M12 21c3.9 0 6.5-2.5 6.5-6.2 0-2.6-1.5-4.5-2.9-6.3-.6-.8-1.3-1.7-1.7-2.6-1 .8-1.6 1.9-1.7 3.1-1.2-1-2-2.6-2.2-4.5C7.4 6.1 5.5 9 5.5 12.3 5.5 18 8.1 21 12 21z" />
  );

export const Lightbulb = (p: IconProps) =>
  base(
    p,
    <>
      <path d="M9 17.5c-2.2-1.2-3.75-3.5-3.75-6.25A6.75 6.75 0 0 1 12 4.5a6.75 6.75 0 0 1 6.75 6.75c0 2.75-1.55 5.05-3.75 6.25" />
      <line x1="9.5" y1="20.5" x2="14.5" y2="20.5" />
      <line x1="9" y1="17.5" x2="15" y2="17.5" />
    </>
  );

export const Masks = (p: IconProps) =>
  base(
    p,
    <>
      <path d="M3.5 5.5c2.3.9 4.7.9 7 0v5.3c0 2.7-1.5 4.7-3.5 4.7s-3.5-2-3.5-4.7V5.5z" />
      <path d="M13.5 9c2.3-.9 4.7-.9 7 0v5.3c0 2.7-1.5 4.7-3.5 4.7-1.2 0-2.2-.7-2.9-1.8" />
      <path d="M5.5 12.3c.9.8 2.1.8 3 0" />
      <path d="M15.5 15.6c.9-.8 2.1-.8 3 0" />
    </>
  );

export const Mail = (p: IconProps) =>
  base(
    p,
    <>
      <rect x="3" y="5.5" width="18" height="13" rx="1.5" />
      <path d="M3.5 7 12 13l8.5-6" />
    </>
  );

export const Headphones = (p: IconProps) =>
  base(
    p,
    <>
      <path d="M4 14v-2a8 8 0 0 1 16 0v2" />
      <rect x="3.5" y="14" width="4" height="6" rx="1.5" />
      <rect x="16.5" y="14" width="4" height="6" rx="1.5" />
    </>
  );

/* ── UI chrome ─────────────────────────────────────────────────────────── */

export const ArrowLeft = (p: IconProps) =>
  base(
    p,
    <>
      <line x1="20" y1="12" x2="4" y2="12" />
      <path d="M10.5 5.5 4 12l6.5 6.5" />
    </>
  );

export const ArrowRight = (p: IconProps) =>
  base(
    p,
    <>
      <line x1="4" y1="12" x2="20" y2="12" />
      <path d="M13.5 5.5 20 12l-6.5 6.5" />
    </>
  );

export const ArrowUpRight = (p: IconProps) =>
  base(
    p,
    <>
      <line x1="6" y1="18" x2="18" y2="6" />
      <path d="M8.5 6H18v9.5" />
    </>
  );

export const Check = (p: IconProps) =>
  base(p, <path d="M4.5 12.5 10 18 19.5 6.5" />);

export const X = (p: IconProps) =>
  base(
    p,
    <>
      <line x1="6" y1="6" x2="18" y2="18" />
      <line x1="18" y1="6" x2="6" y2="18" />
    </>
  );

export const ChevronDown = (p: IconProps) =>
  base(p, <path d="M5.5 9 12 15.5 18.5 9" />);

export const ChevronUp = (p: IconProps) =>
  base(p, <path d="M5.5 15 12 8.5 18.5 15" />);

export const Warning = (p: IconProps) =>
  base(
    p,
    <>
      <path d="M12 3.5 22 20H2L12 3.5z" />
      <line x1="12" y1="9.5" x2="12" y2="14" />
      <circle cx="12" cy="17" r="0.5" fill="currentColor" stroke="none" />
    </>
  );

export const Hourglass = (p: IconProps) =>
  base(
    p,
    <>
      <path d="M6.5 3.5h11M6.5 20.5h11" />
      <path d="M8 3.5v3c0 2.5 4 4 4 5.5s-4 3-4 5.5v3" />
      <path d="M16 3.5v3c0 2.5-4 4-4 5.5s4 3 4 5.5v3" />
    </>
  );

export const Spinner = ({ size = 20, className = "", ...props }: IconProps) => (
  <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth={1.75}
    strokeLinecap="round"
    className={`animate-spin ${className}`}
    aria-hidden="true"
    focusable="false"
    {...props}
  >
    <path d="M12 3a9 9 0 1 0 9 9" />
  </svg>
);
