import { useId, useState, type MouseEvent } from 'react';

interface KwartaKoEmblemProps {
  size?: number;
  interactive?: boolean;
  className?: string;
}

/**
 * 3D & Futuristic faceted emerald "K" emblem (strictly zero Peso sign).
 */
export function KwartaKoEmblem({
  size = 36,
  interactive = false,
  className = '',
}: KwartaKoEmblemProps) {
  const uid = useId().replace(/:/g, '');
  const [tilt, setTilt] = useState({ rx: 0, ry: 0 });

  const handleMouseMove = (e: MouseEvent<HTMLDivElement>) => {
    if (!interactive) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const px = (e.clientX - rect.left) / rect.width - 0.5;
    const py = (e.clientY - rect.top) / rect.height - 0.5;
    setTilt({
      rx: Number((-py * 14).toFixed(2)),
      ry: Number((px * 14).toFixed(2)),
    });
  };

  const handleMouseLeave = () => {
    if (!interactive) return;
    setTilt({ rx: 0, ry: 0 });
  };

  const baseBgId = `${uid}-base`;
  const rimGradId = `${uid}-rim`;
  const innerPlateId = `${uid}-plate`;
  const extrudeId = `${uid}-extrude`;
  const kTopId = `${uid}-ktop`;
  const kAccentId = `${uid}-kaccent`;
  const sheenId = `${uid}-sheen`;
  const shadowId = `${uid}-shadow`;

  const svg = (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="shrink-0 block select-none"
    >
      <defs>
        {/* Outer machined housing depth gradient */}
        <linearGradient id={baseBgId} x1="6" y1="4" x2="58" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#065F46" />
          <stop offset="45%" stopColor="#022C22" />
          <stop offset="100%" stopColor="#011B14" />
        </linearGradient>

        {/* Metallic futuristic chamfer rim */}
        <linearGradient id={rimGradId} x1="4" y1="4" x2="60" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#6EE7B7" />
          <stop offset="35%" stopColor="#00A651" />
          <stop offset="70%" stopColor="#0D9488" />
          <stop offset="100%" stopColor="#34D399" stopOpacity="0.85" />
        </linearGradient>

        {/* Recessed core prism plate */}
        <linearGradient id={innerPlateId} x1="10" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#00B85C" />
          <stop offset="55%" stopColor="#008F45" />
          <stop offset="100%" stopColor="#044E38" />
        </linearGradient>

        {/* 3D Extrusion side-wall */}
        <linearGradient id={extrudeId} x1="18" y1="14" x2="50" y2="52" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#064E3B" />
          <stop offset="100%" stopColor="#022019" />
        </linearGradient>

        {/* Front specular K face */}
        <linearGradient id={kTopId} x1="16" y1="12" x2="46" y2="50" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" />
          <stop offset="55%" stopColor="#ECFDF5" />
          <stop offset="100%" stopColor="#A7F3D0" />
        </linearGradient>

        {/* Faceted geometric K bevel wing */}
        <linearGradient id={kAccentId} x1="28" y1="14" x2="49" y2="49" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#D1FAE5" />
          <stop offset="50%" stopColor="#6EE7B7" />
          <stop offset="100%" stopColor="#10B981" />
        </linearGradient>

        {/* Diagonal glass specular sweep */}
        <linearGradient id={sheenId} x1="8" y1="6" x2="46" y2="42" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#FFFFFF" stopOpacity="0.34" />
          <stop offset="55%" stopColor="#FFFFFF" stopOpacity="0.06" />
          <stop offset="100%" stopColor="#FFFFFF" stopOpacity="0" />
        </linearGradient>

        <filter id={shadowId} x="-15%" y="-15%" width="130%" height="140%">
          <feDropShadow dx="0" dy="2.2" stdDeviation="1.8" floodColor="#011510" floodOpacity="0.55" />
        </filter>
      </defs>

      {/* Deep 3D Chassis Drop-Slab (bottom Z thickness) */}
      <path
        d="M16 7H48L58 17V50L48 60H16L6 50V17L16 7Z"
        fill="#011913"
      />

      {/* Main Chamfered Octagon Housing */}
      <path
        d="M15.5 4H48.5L59 14.5V47.5L48.5 58H15.5L5 47.5V14.5L15.5 4Z"
        fill={`url(#${baseBgId})`}
        stroke={`url(#${rimGradId})`}
        strokeWidth="1.6"
      />

      {/* Inner Precision Recessed Facet */}
      <path
        d="M17.5 7.5H46.5L55.5 16.5V45.5L46.5 54.5H17.5L8.5 45.5V16.5L17.5 7.5Z"
        fill={`url(#${innerPlateId})`}
        stroke="#6EE7B7"
        strokeOpacity="0.28"
        strokeWidth="0.9"
      />

      {/* Subtle Architectural Micro-Grid Lines */}
      <path
        d="M8.5 31H15M49 31H55.5M32 7.5V12.5M32 49.5V54.5"
        stroke="#A7F3D0"
        strokeOpacity="0.25"
        strokeWidth="1"
        strokeLinecap="round"
      />

      {/* 3D Extruded "K" Depth Layer (shifted down-right for isometric volume) */}
      <g transform="translate(2.5, 2.8)" opacity="0.9">
        <path
          d="M18 15H24.6V27.6L36.8 15H45.2L31.4 29.8L46.2 47H37.4L24.6 32.3V47H18V15Z"
          fill={`url(#${extrudeId})`}
        />
      </g>

      {/* Bevel Connector Step (intermediate depth edge) */}
      <g transform="translate(1.2, 1.4)">
        <path
          d="M18 15H24.6V27.6L36.8 15H45.2L31.4 29.8L46.2 47H37.4L24.6 32.3V47H18V15Z"
          fill="#065F46"
        />
      </g>

      {/* Primary Front 3D "K" Letterform (Split-Faceted Futuristic Geometry, No Peso Sign) */}
      <g filter={`url(#${shadowId})`}>
        {/* Vertical Spine Pillar */}
        <path
          d="M18 15H24.6V47H18V15Z"
          fill={`url(#${kTopId})`}
        />
        {/* Upper Kinetic Wing */}
        <path
          d="M24.6 27.6L36.8 15H45.4L30.2 30.8L24.6 27.6Z"
          fill={`url(#${kTopId})`}
        />
        {/* Lower Faceted Blade */}
        <path
          d="M24.6 32.3L30.2 28.4L46.2 47H37.4L24.6 32.3Z"
          fill={`url(#${kAccentId})`}
        />
        {/* Futuristic Spine Edge Highlight */}
        <path
          d="M18.4 15.4H24.2V20L18.4 24V15.4Z"
          fill="#FFFFFF"
          fillOpacity="0.7"
        />
      </g>

      {/* Glass Specular Diagonal Sweep */}
      <path
        d="M17.5 7.5H46.5L55.5 16.5V22.5L8.5 38.5V16.5L17.5 7.5Z"
        fill={`url(#${sheenId})`}
      />
    </svg>
  );

  if (!interactive) {
    return <span className={`inline-flex shrink-0 ${className}`}>{svg}</span>;
  }

  return (
    <div
      onMouseMove={handleMouseMove}
      onMouseLeave={handleMouseLeave}
      style={{ perspective: '760px' }}
      className={`inline-flex shrink-0 ${className}`}
    >
      <div
        style={{
          transform: `rotateX(${tilt.rx}deg) rotateY(${tilt.ry}deg) translateZ(0)`,
          transformStyle: 'preserve-3d',
        }}
        className="transition-transform duration-200 ease-out will-change-transform"
      >
        {svg}
      </div>
    </div>
  );
}

export function KwartaKoBrand({
  size = 36,
  showWordmark = true,
  interactive = false,
}: {
  size?: number;
  showWordmark?: boolean;
  interactive?: boolean;
}) {
  return (
    <div className="flex items-center gap-2.5">
      <KwartaKoEmblem size={size} interactive={interactive} />
      {showWordmark && (
        <span className="font-display text-base sm:text-lg font-bold tracking-tight text-slate-900 dark:text-white whitespace-nowrap shrink-0">
          Kwarta<span className="text-[#00A651]">Ko</span>
        </span>
      )}
    </div>
  );
}
