import { FEED_FAILURE_WARN_THRESHOLD } from '#shared';
import type { FeedChannelStatus } from '#shared';
import { cn } from '@/lib/utils';
import { timeAgo } from '../../lib/format.ts';

/** 频道抓取状态（可折叠）。 */
export default function ChannelStatus({ channels, now }: { channels: FeedChannelStatus[]; now: number }) {
  const healthy = channels.filter((c) => c.ok).length;
  const failing = channels.filter((c) => c.consecutiveFailures >= FEED_FAILURE_WARN_THRESHOLD).length;
  return (
    <details className="layer-well rounded-[16px] px-4 py-2.5 text-xs text-muted-foreground">
      <summary className="cursor-pointer font-medium text-foreground/85">
        频道状态 · {healthy}/{channels.length} 个频道正常
        {failing > 0 && <span className="ml-1.5 font-semibold text-destructive">· {failing} 个连续故障</span>}
      </summary>
      <ul className="mt-3 grid grid-cols-1 gap-x-6 gap-y-1.5 sm:grid-cols-2 lg:grid-cols-3">
        {channels.map((channel) => (
          <li key={channel.id} className="flex min-w-0 items-center gap-2">
            <span
              className={cn(
                'size-2 shrink-0 rounded-full',
                channel.lastRunAt === null ? 'bg-amber-500' : channel.ok ? 'bg-emerald-500' : 'bg-destructive',
              )}
            />
            <strong className="truncate font-medium text-foreground">{channel.name}</strong>
            <span className="ml-auto shrink-0 font-mono text-[11px] text-muted-foreground">
              {channel.lastRunAt === null
                ? '尚未抓取'
                : `${timeAgo(channel.lastRunAt, now)} · ${channel.ok ? `${channel.fetched} 条` : `${channel.error ?? '失败'}${channel.consecutiveFailures >= FEED_FAILURE_WARN_THRESHOLD ? ` (×${channel.consecutiveFailures})` : ''}`}`}
            </span>
          </li>
        ))}
      </ul>
    </details>
  );
}

/** 拾讯信源标本画廊：由真实数据基因驱动五类物种标本卡（VULN / REPO / PAPER / PULSE / ESSAY）+ 物理跨源叠纸效果。 */
