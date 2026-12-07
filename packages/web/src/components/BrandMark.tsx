export interface BrandMarkProps {
  size?: number;
  className?: string;
}

/**
 * 拾讯品牌标识：精密脉冲光圈（Pulse Aperture）—— 哑光墨石方圆底座、同心刻度细环与朱砂信号点。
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
        <linearGradient id="shixun-ink-base" x1="0" y1="0" x2="32" y2="32" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="var(--brand-bg-2, #3a3935)" />
          <stop offset="100%" stopColor="var(--brand-bg, #181817)" />
        </linearGradient>
      </defs>

      <rect x="1" y="1" width="30" height="30" rx="9" fill="url(#shixun-ink-base)" />
      <rect x="1.5" y="1.5" width="29" height="29" rx="8.5" stroke="#ffffff" strokeOpacity="0.14" />

      {/* 精密经纬十字准星与内测距环 */}
      <line x1="16" y1="5.5" x2="16" y2="9" stroke="var(--brand-fg, #faf9f6)" strokeOpacity="0.22" strokeWidth="1" />
      <line x1="16" y1="23" x2="16" y2="26.5" stroke="var(--brand-fg, #faf9f6)" strokeOpacity="0.22" strokeWidth="1" />
      <line x1="5.5" y1="16" x2="9" y2="16" stroke="var(--brand-fg, #faf9f6)" strokeOpacity="0.22" strokeWidth="1" />
      <circle cx="16" cy="16" r="4.2" stroke="var(--brand-fg, #faf9f6)" strokeOpacity="0.32" strokeWidth="1.15" />

      {/* 开口脉冲主弧线与朱砂信号源 */}
      <path
        d="M20.9 8.9A8.6 8.6 0 1 0 24.1 18.8"
        stroke="var(--brand-fg, #faf9f6)"
        strokeOpacity="0.88"
        strokeWidth="1.5"
        strokeLinecap="round"
      />
      <circle cx="23.2" cy="10.2" r="2" fill="var(--brand-dot, #e06d4e)" />
    </svg>
  );
}
