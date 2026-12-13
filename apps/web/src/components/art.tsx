// Drawn illustrations used wherever there is no photograph. They are original
// artwork (no stock or third-party images) and take their colours from the
// theme tokens, so they work in light and dark mode.

const tones: Record<string, string> = {
  dates: "bg-terra-soft",
  vegetables: "bg-olive-soft",
  fruit: "bg-surface-2",
  herbs: "bg-olive-soft",
  honey: "bg-terra-soft",
  eggs: "bg-surface-2",
  dairy: "bg-surface-2",
  other: "bg-olive-soft",
  farm: "bg-surface-2",
};

function Drawing({ kind }: { kind: string }) {
  const green = "var(--primary)";
  const olive = "var(--olive)";
  const terra = "var(--terra)";
  const paper = "var(--surface)";
  switch (kind) {
    case "dates":
      return (
        <>
          <path d="M60 8v20M60 28c-10 6-18 16-20 30M60 28c0 10 0 22 0 34M60 28c10 6 18 16 20 30" stroke={olive} strokeWidth="2.5" fill="none" strokeLinecap="round" />
          {[[40, 60], [47, 48], [52, 66], [60, 64], [60, 50], [68, 66], [73, 48], [80, 60], [45, 72], [75, 72], [60, 78]].map(([x, y]) => (
            <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="5" ry="7.5" fill={terra} />
          ))}
        </>
      );
    case "vegetables":
      return (
        <>
          <circle cx="44" cy="52" r="20" fill={terra} />
          <path d="M44 34c-5-5-10-4-12 0 5 0 8 2 12 0zm0 0c5-5 10-4 12 0-5 0-8 2-12 0zm0 0v-7" stroke={green} strokeWidth="3" fill={green} strokeLinecap="round" />
          <rect x="66" y="26" width="17" height="52" rx="8.5" fill={green} transform="rotate(18 74 52)" />
          <path d="M70 40l6 2M68 52l6 2M66 64l6 2" stroke={paper} strokeWidth="1.5" strokeLinecap="round" transform="rotate(18 74 52)" opacity=".6" />
        </>
      );
    case "fruit":
      return (
        <>
          <path d="M22 44a38 38 0 0076 0z" fill={green} />
          <path d="M28 44a32 32 0 0064 0z" fill={paper} />
          <path d="M31 44a29 29 0 0058 0z" fill={terra} />
          {[[46, 54], [60, 60], [74, 54], [53, 64], [67, 66]].map(([x, y]) => (
            <ellipse key={`${x}-${y}`} cx={x} cy={y} rx="1.6" ry="2.6" fill="var(--ink)" />
          ))}
          <circle cx="92" cy="26" r="11" fill={olive} />
          <path d="M92 15c2-5 6-6 9-5-1 4-4 6-9 5z" fill={green} />
        </>
      );
    case "herbs":
      return (
        <>
          <path d="M60 82V22" stroke={olive} strokeWidth="2.5" strokeLinecap="round" />
          {[28, 42, 56, 70].map((y, i) => (
            <g key={y}>
              <path d={`M60 ${y}c-${14 - i} -${10 - i} -${24 - i * 2} -6 -${26 - i * 2} 4 10 4 20 2 ${26 - i * 2} -4z`} fill={green} />
              <path d={`M60 ${y}c${14 - i} -${10 - i} ${24 - i * 2} -6 ${26 - i * 2} 4 -10 4 -20 2 -${26 - i * 2} -4z`} fill={green} />
            </g>
          ))}
          <path d="M60 22c-5-8-3-14 0-16 3 2 5 8 0 16z" fill={green} />
        </>
      );
    case "honey":
      return (
        <>
          <rect x="38" y="18" width="44" height="10" rx="3" fill={olive} />
          <path d="M40 28h40c6 6 8 12 8 22v18a10 10 0 01-10 10H42a10 10 0 01-10-10V50c0-10 2-16 8-22z" fill={paper} stroke={olive} strokeWidth="2" />
          <path d="M34 50h52v18a8 8 0 01-8 8H42a8 8 0 01-8-8z" fill={terra} />
          <path d="M52 38h16" stroke={olive} strokeWidth="2" strokeLinecap="round" />
          <path d="M96 20l6 4v7l-6 4-6-4v-7z" fill="none" stroke={terra} strokeWidth="2" />
        </>
      );
    case "eggs":
      return (
        <>
          <path d="M18 62h84l-6 16H24z" fill={olive} />
          {[36, 60, 84].map((x) => (
            <ellipse key={x} cx={x} cy="48" rx="11" ry="15" fill={paper} stroke={olive} strokeWidth="2" />
          ))}
          <path d="M18 62h84" stroke={green} strokeWidth="3" strokeLinecap="round" />
        </>
      );
    case "dairy":
      return (
        <>
          <path d="M40 12h16v12c6 6 8 10 8 18v30a6 6 0 01-6 6H38a6 6 0 01-6-6V42c0-8 2-12 8-18z" fill={paper} stroke={olive} strokeWidth="2" />
          <rect x="39" y="8" width="18" height="7" rx="2" fill={terra} />
          <path d="M33 48h30v24a5 5 0 01-5 5H38a5 5 0 01-5-5z" fill={olive} opacity=".25" />
          <path d="M74 40h22l-3 34a4 4 0 01-4 4h-8a4 4 0 01-4-4z" fill={paper} stroke={olive} strokeWidth="2" />
          <path d="M76 52h18l-2 22a3 3 0 01-3 3h-8a3 3 0 01-3-3z" fill={olive} opacity=".25" />
        </>
      );
    case "farm":
      return (
        <>
          <circle cx="92" cy="24" r="10" fill={terra} opacity=".55" />
          <path d="M0 70c20-14 40-14 60-4s40 8 60-4v28H0z" fill={olive} opacity=".35" />
          <path d="M0 78c24-10 44-8 62 0s38 6 58-2v14H0z" fill={green} opacity=".5" />
          {[[34, 62, 1], [58, 66, 0.8]].map(([x, y, s]) => (
            <g key={x} transform={`translate(${x} ${y}) scale(${s})`}>
              <path d="M0 0c-1-12 0-24 2-34" stroke={olive} strokeWidth="3" fill="none" strokeLinecap="round" />
              <path d="M2-34c-10-6-18-4-22 2 8-2 14 0 22-2zm0 0c10-6 18-4 22 2-8-2-14 0-22-2zm0 0c-8-10-16-10-20-8 6 2 12 4 20 8zm0 0c8-10 16-10 20-8-6 2-12 4-20 8zm0 0c-2-10 0-14 2-16 2 4 2 10-2 16z" fill={green} />
            </g>
          ))}
        </>
      );
    default:
      return (
        <>
          <path d="M22 44h76l-8 32a6 6 0 01-6 5H36a6 6 0 01-6-5z" fill={olive} />
          <path d="M34 44c0-18 12-28 26-28s26 10 26 28" fill="none" stroke={olive} strokeWidth="3" />
          <path d="M34 54h52M38 66h44" stroke={paper} strokeWidth="2" opacity=".5" />
          <circle cx="48" cy="38" r="8" fill={terra} />
          <circle cx="64" cy="36" r="9" fill={green} />
          <circle cx="78" cy="40" r="6" fill={terra} />
        </>
      );
  }
}

/** A tinted tile with a drawing for a product category (or "farm"). */
export function CategoryArt({ kind, className = "" }: { kind: string; className?: string }) {
  return (
    <div className={`grid place-items-center ${tones[kind] ?? tones.other} ${className}`} aria-hidden="true">
      <svg viewBox="0 0 120 90" className="h-4/5 w-4/5">
        <Drawing kind={kind} />
      </svg>
    </div>
  );
}

/** Wide landscape for the home page: dunes, an oasis of palms and planted rows. */
export function HeroArt({ className = "" }: { className?: string }) {
  const palm = (x: number, y: number, s: number) => (
    <g key={`${x}-${y}`} transform={`translate(${x} ${y}) scale(${s})`}>
      <path d="M0 0c-2-22 0-44 4-62" stroke="var(--olive)" strokeWidth="5" fill="none" strokeLinecap="round" />
      <path d="M4-62c-18-12-34-8-42 4 14-4 26 0 42-4zm0 0c18-12 34-8 42 4-14-4-26 0-42-4zm0 0c-14-18-30-20-38-16 12 4 24 8 38 16zm0 0c14-18 30-20 38-16-12 4-24 8-38 16zm0 0c-4-18 0-28 4-30 4 6 4 18-4 30z" fill="var(--primary)" />
    </g>
  );
  return (
    <svg viewBox="0 0 800 300" preserveAspectRatio="xMidYMid slice" className={className} aria-hidden="true">
      <rect width="800" height="300" fill="var(--surface-2)" />
      <circle cx="640" cy="78" r="44" fill="var(--terra)" opacity=".35" />
      <path d="M0 170c90-50 170-60 260-30s170 30 270-10 190-30 270 10v160H0z" fill="var(--line)" />
      <path d="M0 205c120-40 220-30 320 0s220 20 480-25v120H0z" fill="var(--terra-soft)" />
      <path d="M0 240c160-26 300-22 420-6s250 10 380-14v80H0z" fill="var(--olive)" opacity=".55" />
      {[0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11].map((i) => (
        <path key={i} d={`M${420 + i * 34} 300l${-60 + i * 6}-62`} stroke="var(--primary)" strokeWidth="5" opacity=".45" />
      ))}
      {[palm(110, 250, 1.15), palm(190, 262, 0.9), palm(262, 248, 1.05), palm(340, 266, 0.75), palm(56, 270, 0.8)]}
    </svg>
  );
}

/** The Athar mark: a date palm over a dune with a low sun. Colours follow the theme. */
export function LogoMark({ className = "h-9 w-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 48 48" className={className} aria-hidden="true">
      <rect width="48" height="48" rx="11" fill="var(--primary)" />
      <circle cx="37" cy="12" r="3.2" fill="var(--terra)" />
      <path d="M9 37c9-5 21-5 30 0" stroke="var(--primary-ink)" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path d="M24 35.5c-1-7.5 0-13.5 1-19.5" stroke="var(--primary-ink)" strokeWidth="2.6" fill="none" strokeLinecap="round" />
      <path
        d="M25 16c-5-4-10-3-13 1 5-1 8 0 13-1zM25 16c5-4 10-3 13 1-5-1-8 0-13-1zM25 16c-4-6-9-7-12-6 4 1 8 3 12 6zM25 16c4-6 9-7 12-6-4 1-8 3-12 6zM25 16c-1.5-6 0-9 1-10 1.2 2 1.2 6-1 10z"
        fill="var(--primary-ink)"
      />
    </svg>
  );
}
