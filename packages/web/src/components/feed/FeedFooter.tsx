'use client';

import { Download, RefreshCw, Rss } from 'lucide-react';
import type { FeedChannelStatus } from '#shared';
import { cn } from '@/lib/utils';
import ChannelStatus from './ChannelStatus.tsx';

interface FeedFooterProps {
  /** 是否已有实时信源条目；没有时导出与 RSS 没有内容，直接隐藏。 */
  hasLiveItems: boolean;
  loading: boolean;
  channels: FeedChannelStatus[];
  now: number;
  exportMdUrl?: string;
  exportJsonUrl?: string;
  rssUrl?: string;
  onCopyRss?: () => void;
  onReload: () => void;
  onRefreshAll?: () => void;
  refreshingAll?: boolean;
}

/** 信源页底部：导出 / RSS / 刷新 / 立即抓取（仅所有者）+ 频道状态。 */
export default function FeedFooter({
  hasLiveItems,
  loading,
  channels,
  now,
  exportMdUrl,
  exportJsonUrl,
  rssUrl,
  onCopyRss,
  onReload,
  onRefreshAll,
  refreshingAll,
}: FeedFooterProps) {
  return (
    <div className="space-y-3 border-t border-dashed border-[var(--line-strong)] pt-5 pb-8">
      <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {hasLiveItems && exportMdUrl && (
            <a
              className="surface surface-outline inline-flex h-7 items-center gap-1 rounded-full px-3 text-[11.5px] font-medium text-muted-foreground hover:text-foreground"
              href={exportMdUrl}
              download
            >
              <Download className="size-3" />
              导出 .md
            </a>
          )}
          {hasLiveItems && exportJsonUrl && (
            <a
              className="surface surface-outline inline-flex h-7 items-center rounded-full px-3 font-mono text-[11px] font-medium text-muted-foreground hover:text-foreground"
              href={exportJsonUrl}
              download
            >
              JSON
            </a>
          )}
          {hasLiveItems && rssUrl && (
            <a
              className="surface surface-outline inline-flex h-7 items-center gap-1 rounded-full px-3 text-[11.5px] font-medium text-muted-foreground hover:text-foreground"
              href={rssUrl}
              onClick={
                onCopyRss
                  ? (e) => {
                      e.preventDefault();
                      onCopyRss();
                    }
                  : undefined
              }
              title="复制当前筛选条件的 RSS 订阅地址"
            >
              <Rss className="size-3" />
              RSS
            </a>
          )}
          <button
            className="surface surface-outline inline-flex h-7 items-center gap-1 rounded-full px-3 text-[11.5px] font-medium text-muted-foreground hover:text-foreground disabled:opacity-45"
            onClick={onReload}
            disabled={loading}
          >
            <RefreshCw className={cn('size-3', loading && 'animate-spin')} />
            刷新
          </button>
          {onRefreshAll && (
            <button
              className="surface surface-primary inline-flex h-7 items-center rounded-full px-3.5 text-[11.5px] font-medium disabled:opacity-45"
              onClick={onRefreshAll}
              disabled={refreshingAll}
            >
              <span>{refreshingAll ? '抓取中…' : '立即抓取'}</span>
            </button>
          )}
        </div>
      </div>

      {channels.length > 0 && <ChannelStatus channels={channels} now={now} />}
    </div>
  );
}
