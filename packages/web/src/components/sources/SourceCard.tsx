'use client';

import { AlertTriangle, ArrowUpRight, Pin, RefreshCw, VolumeX } from 'lucide-react';
import { FEED_FAILURE_WARN_THRESHOLD } from '#shared';
import type { FeedChannelStatus, FeedSource } from '#shared';
import { Badge } from '@/components/ui/badge';
import { cn } from '@/lib/utils';
import { timeAgo } from '../../lib/format.ts';
import { FEED_SOURCE_CODES, FEED_SOURCE_COLORS, FEED_SOURCE_LABELS } from '../../lib/labels.ts';

/** 「每 30 分钟」「每 6 小时」「每天」。 */
export function cadenceLabel(everyMinutes: number): string {
  if (everyMinutes < 60) return `每 ${everyMinutes} 分钟`;
  if (everyMinutes % (24 * 60) === 0) return everyMinutes === 24 * 60 ? '每天' : `每 ${everyMinutes / (24 * 60)} 天`;
  return everyMinutes % 60 === 0 ? `每 ${everyMinutes / 60} 小时` : `每 ${everyMinutes} 分钟`;
}

export function hostOf(url: string): string {
  try {
    return new URL(url).host.replace(/^www\./, '');
  } catch {
    return url;
  }
}

export function channelStatusDotClass(channel: FeedChannelStatus): string {
  return channel.lastRunAt === null ? 'bg-amber-500' : channel.ok ? 'bg-emerald-500' : 'bg-destructive';
}

export interface SourceCardProps {
  channel: FeedChannelStatus;
  now: number;
  onOpenSource: (source: FeedSource) => void;
  onOpenChannel?: (channelId: string) => void;
  onRefreshChannel?: (channelId: string) => Promise<void>;
  refreshing: boolean;
  pinned: boolean;
  muted: boolean;
  onTogglePin?: (channelId: string) => void;
  onToggleMute?: (channelId: string) => void;
}

export function SourceCard({
  channel,
  now,
  onOpenSource,
  onOpenChannel,
  onRefreshChannel,
  refreshing,
  pinned,
  muted,
  onTogglePin,
  onToggleMute,
}: SourceCardProps) {
  const broken = channel.consecutiveFailures >= FEED_FAILURE_WARN_THRESHOLD;
  return (
    <li>
      <article
        className={cn(
          'layer-card flex h-full flex-col justify-between gap-4 rounded-[20px] p-5 transition-all duration-200 hover:-translate-y-0.5 hover:shadow-[0_14px_30px_-8px_rgba(0,0,0,0.09)]',
          pinned && 'ring-1 ring-[var(--signal)]',
          muted && 'opacity-55',
        )}
      >
        <div className="space-y-2.5">
          <div className="flex items-start justify-between gap-2">
            <a
              className="min-w-0 flex-1 text-[15px] leading-snug font-semibold text-foreground transition-colors hover:text-[var(--signal)]"
              href={channel.homepage}
              target="_blank"
              rel="noopener noreferrer"
            >
              {channel.name}
              <ArrowUpRight className="ml-1 inline size-3.5 align-[-2px] text-muted-foreground opacity-70" aria-hidden="true" />
            </a>
            <button
              className="inline-flex h-5 shrink-0 items-center rounded-full px-2 font-mono text-[10px] font-semibold"
              style={{
                color: FEED_SOURCE_COLORS[channel.source],
                backgroundColor: `color-mix(in srgb, ${FEED_SOURCE_COLORS[channel.source]} 11%, transparent)`,
              }}
              title={onOpenChannel ? `在发现信号里只看「${channel.name}」` : `在发现信号里看「${FEED_SOURCE_LABELS[channel.source]}」`}
              onClick={() => (onOpenChannel ? onOpenChannel(channel.id) : onOpenSource(channel.source))}
            >
              {FEED_SOURCE_CODES[channel.source]}
            </button>
          </div>

          <p className="text-[13px] leading-relaxed text-muted-foreground">{channel.description}</p>
        </div>

        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 font-mono text-[11px] text-muted-foreground">
            <span>{hostOf(channel.homepage)}</span>
            <span>·</span>
            <span>{cadenceLabel(channel.everyMinutes)}</span>
            {channel.latestAt && (
              <span>
                最新一篇 <time dateTime={channel.latestAt}>{timeAgo(channel.latestAt, now)}</time>
              </span>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <span className={cn('size-2 shrink-0 rounded-full', channelStatusDotClass(channel))} />
            {channel.lastRunAt === null ? (
              <span>尚未抓取</span>
            ) : (
              <span>
                <time dateTime={channel.lastRunAt}>{timeAgo(channel.lastRunAt, now)}</time>抓取 ·{' '}
                {channel.ok ? `${channel.fetched} 条` : (channel.error ?? '失败')}
              </span>
            )}
            {broken && (
              <Badge variant="destructive" className="h-4.5 gap-1 rounded-full px-2 text-[10.5px]" title="连续失败达到阈值，Cron 已自动指数退避">
                <AlertTriangle className="size-2.5" aria-hidden="true" />
                连续失败 {channel.consecutiveFailures} 次
              </Badge>
            )}
          </div>

          {(onTogglePin || onToggleMute || onRefreshChannel) && (
            <div className="flex flex-wrap gap-1.5 border-t border-dashed border-[var(--line-strong)] pt-3">
              {onTogglePin && (
                <button
                  className={cn(
                    'surface inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium',
                    pinned ? 'surface-primary text-white' : 'surface-outline text-muted-foreground hover:text-foreground',
                  )}
                  aria-pressed={pinned}
                  onClick={() => onTogglePin(channel.id)}
                >
                  <Pin className="size-3" />
                  {pinned ? '已置顶' : '置顶'}
                </button>
              )}
              {onToggleMute && (
                <button
                  className={cn(
                    'surface inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium',
                    muted ? 'bg-foreground text-background' : 'surface-outline text-muted-foreground hover:text-foreground',
                  )}
                  aria-pressed={muted}
                  onClick={() => onToggleMute(channel.id)}
                >
                  <VolumeX className="size-3" />
                  {muted ? '已静音' : '静音'}
                </button>
              )}
              {onRefreshChannel && (
                <button
                  className="surface surface-outline inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11.5px] font-medium text-muted-foreground hover:text-foreground disabled:opacity-45"
                  disabled={refreshing}
                  onClick={() => void onRefreshChannel(channel.id)}
                >
                  <RefreshCw className={cn('size-3', refreshing && 'animate-spin')} />
                  {refreshing ? '抓取中' : '单源刷新'}
                </button>
              )}
            </div>
          )}
        </div>
      </article>
    </li>
  );
}
