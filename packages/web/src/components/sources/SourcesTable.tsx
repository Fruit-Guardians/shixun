'use client';

import { Pin, RefreshCw, VolumeX } from 'lucide-react';
import type { FeedChannelStatus } from '#shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { timeAgo } from '../../lib/format.ts';
import { FEED_SOURCE_CODES } from '../../lib/labels.ts';
import { cadenceLabel, channelStatusDotClass, hostOf } from './SourceCard.tsx';

interface SourcesTableProps {
  channels: readonly FeedChannelStatus[];
  now: number;
  pinnedChannels?: ReadonlySet<string>;
  mutedChannels?: ReadonlySet<string>;
  refreshingChannelId?: string | null;
  onTogglePin?: (channelId: string) => void;
  onToggleMute?: (channelId: string) => void;
  onRefreshChannel?: (channelId: string) => Promise<void>;
}

export function SourcesTable({
  channels,
  now,
  pinnedChannels,
  mutedChannels,
  refreshingChannelId,
  onTogglePin,
  onToggleMute,
  onRefreshChannel,
}: SourcesTableProps) {
  return (
    <Card className="overflow-hidden rounded-[20px] py-0">
      <Table>
        <TableHeader>
          <TableRow>
            <TableHead>频道</TableHead>
            <TableHead>类型</TableHead>
            <TableHead>频率</TableHead>
            <TableHead>状态</TableHead>
            <TableHead className="text-right">操作</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          {channels.map((channel) => {
            const pinned = Boolean(pinnedChannels?.has(channel.id));
            const muted = Boolean(mutedChannels?.has(channel.id));
            const refreshing = refreshingChannelId === channel.id;
            return (
              <TableRow key={channel.id} className={cn(muted && 'opacity-60')}>
                <TableCell className="max-w-[260px]">
                  <a
                    className="font-medium text-foreground hover:text-[var(--signal)] hover:underline"
                    href={channel.homepage}
                    target="_blank"
                    rel="noopener noreferrer"
                  >
                    {channel.name}
                  </a>
                  <div className="truncate text-xs text-muted-foreground">{hostOf(channel.homepage)}</div>
                </TableCell>
                <TableCell>
                  <Badge variant="secondary" className="rounded-full font-mono text-[10.5px]">
                    {FEED_SOURCE_CODES[channel.source]}
                  </Badge>
                </TableCell>
                <TableCell className="font-mono text-xs text-muted-foreground">{cadenceLabel(channel.everyMinutes)}</TableCell>
                <TableCell className="text-xs">
                  <div className="flex items-center gap-2">
                    <span className={cn('size-2 shrink-0 rounded-full', channelStatusDotClass(channel))} />
                    <span>
                      {channel.lastRunAt === null
                        ? '尚未抓取'
                        : `${timeAgo(channel.lastRunAt, now)} · ${channel.ok ? `${channel.fetched} 条` : (channel.error ?? '失败')}`}
                    </span>
                  </div>
                </TableCell>
                <TableCell className="text-right">
                  <div className="inline-flex items-center gap-1">
                    {onTogglePin && (
                      <Button variant={pinned ? 'secondary' : 'ghost'} size="xs" className="rounded-full" onClick={() => onTogglePin(channel.id)}>
                        <Pin className="size-3" />
                      </Button>
                    )}
                    {onToggleMute && (
                      <Button variant={muted ? 'secondary' : 'ghost'} size="xs" className="rounded-full" onClick={() => onToggleMute(channel.id)}>
                        <VolumeX className="size-3" />
                      </Button>
                    )}
                    {onRefreshChannel && (
                      <Button variant="ghost" size="xs" className="rounded-full" disabled={refreshing} onClick={() => void onRefreshChannel(channel.id)}>
                        <RefreshCw className={cn('size-3', refreshing && 'animate-spin')} />
                      </Button>
                    )}
                  </div>
                </TableCell>
              </TableRow>
            );
          })}
        </TableBody>
      </Table>
    </Card>
  );
}
