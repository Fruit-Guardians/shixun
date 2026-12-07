export interface BrandMarkProps {
  size?: number;
  className?: string;
}

/**
 * 拾讯品牌标识：1:1 对标 designeer.xyz 梦幻雾蓝-薰衣草像素云球体（Atmospheric Pixel-Cloud Orb）。
 */
export default function BrandMark({ size = 32, className }: BrandMarkProps) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 32 32"
      fill="none"
      aria-hidden="true"
      className={className ? `brand-mark ${className}` : 'brand-mark'}
    >
      <defs>
        <radialGradient id="shixun-orb-sky" cx="68%" cy="72%" r="82%">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="32%" stopColor="#dbeafe" />
          <stop offset="68%" stopColor="var(--brand-bg-2, #60a5fa)" />
          <stop offset="100%" stopColor="var(--brand-bg, #2563eb)" />
        </radialGradient>
        <radialGradient id="shixun-orb-bloom" cx="24%" cy="24%" r="62%">
          <stop offset="0%" stopColor="#38bdf8" stopOpacity="0.78" />
          <stop offset="55%" stopColor="#818cf8" stopOpacity="0.45" />
          <stop offset="100%" stopColor="#c4b5fd" stopOpacity="0" />
        </radialGradient>
        <clipPath id="shixun-orb-clip">
          <rect width="32" height="32" rx="16" />
        </clipPath>
      </defs>

      <g clipPath="url(#shixun-orb-clip)">
        <rect width="32" height="32" rx="16" fill="url(#shixun-orb-sky)" />
        <rect width="32" height="32" rx="16" fill="url(#shixun-orb-bloom)" />

        {/* Atmospheric pixel-dither cloud clusters */}
        <g shapeRendering="crispEdges">
          <rect x="6" y="5" width="3" height="3" fill="#3b82f6" fillOpacity="0.55" />
          <rect x="9" y="5" width="3" height="3" fill="#60a5fa" fillOpacity="0.45" />
          <rect x="4" y="8" width="3" height="3" fill="#2563eb" fillOpacity="0.5" />
          <rect x="7" y="8" width="3" height="3" fill="#93c5fd" fillOpacity="0.5" />
          <rect x="5" y="11" width="3" height="3" fill="#60a5fa" fillOpacity="0.45" />
          <rect x="14" y="10" width="3" height="3" fill="#ffffff" fillOpacity="0.6" />
          <rect x="17" y="13" width="3" height="3" fill="#ffffff" fillOpacity="0.72" />
          <rect x="20" y="13" width="3" height="3" fill="#e0f2fe" fillOpacity="0.7" />
          <rect x="14" y="16" width="3" height="3" fill="#ffffff" fillOpacity="0.78" />
          <rect x="17" y="16" width="3" height="3" fill="#ffffff" fillOpacity="0.88" />
          <rect x="20" y="19" width="3" height="3" fill="#ede9fe" fillOpacity="0.8" />
          <rect x="15" y="21" width="3" height="3" fill="#ddd6fe" fillOpacity="0.72" />
          <rect x="11" y="19" width="3" height="3" fill="#bae6fd" fillOpacity="0.6" />
          <rect x="8" y="22" width="3" height="3" fill="#93c5fd" fillOpacity="0.5" />
        </g>

        {/* Subtle Pulse Aperture whisper arc */}
        <path
          d="M21.8 10.4A8.2 8.2 0 1 0 23.6 17.8"
          stroke="#ffffff"
          strokeOpacity="0.52"
          strokeWidth="1.35"
          strokeLinecap="round"
        />
        <circle cx="23.2" cy="10.2" r="2" fill="#ffffff" fillOpacity="0.68" />
      </g>

      <rect x="0.5" y="0.5" width="31" height="31" rx="15.5" stroke="#000000" strokeOpacity="0.05" />
      <rect x="0.5" y="0.5" width="31" height="31" rx="15.5" stroke="#ffffff" strokeOpacity="0.45" />
    </svg>
  );
}
