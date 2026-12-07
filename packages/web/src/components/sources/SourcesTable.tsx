'use client';

import {
  createColumnHelper,
  createSortedRowModel,
  rowSelectionFeature,
  rowSortingFeature,
  sortFns,
  tableFeatures,
  useTable,
} from '@tanstack/react-table';
import type { RowSelectionState, SortingState } from '@tanstack/react-table';
import { ArrowDown, ArrowUp, ArrowUpDown, ArrowUpRight, Filter, Pin, RefreshCw, VolumeX, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type { FeedChannelStatus } from '#shared';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { cn } from '@/lib/utils';
import { timeAgo } from '../../lib/format.ts';
import { FEED_SOURCE_CODES } from '../../lib/labels.ts';
import type { BatchChannelAction } from '../../lib/preferences.ts';
import { cadenceLabel, channelStatusDotClass, hostOf } from './SourceCard.tsx';

const features = tableFeatures({
  rowSortingFeature,
  rowSelectionFeature,
  sortedRowModel: createSortedRowModel(),
  sortFns,
});

const columnHelper = createColumnHelper<typeof features, FeedChannelStatus>();

interface SourcesTableProps {
  channels: readonly FeedChannelStatus[];
  now: number;
  pinnedChannels?: ReadonlySet<string>;
  mutedChannels?: ReadonlySet<string>;
  refreshingChannelId?: string | null;
  onOpenChannel?: (channelId: string) => void;
  onTogglePin?: (channelId: string) => void;
  onToggleMute?: (channelId: string) => void;
  onBatchChannels?: (channelIds: readonly string[], action: BatchChannelAction) => void;
  onRefreshChannel?: (channelId: string) => Promise<void>;
}

function SortHeaderButton({
  label,
  sorted,
  onToggle,
}: {
  label: string;
  sorted: false | 'asc' | 'desc';
  onToggle: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onToggle}
      className="inline-flex items-center gap-1 font-medium text-muted-foreground transition-colors hover:text-foreground"
    >
      <span>{label}</span>
      {sorted === 'asc' ? (
        <ArrowUp className="size-3 text-foreground" />
      ) : sorted === 'desc' ? (
        <ArrowDown className="size-3 text-foreground" />
      ) : (
        <ArrowUpDown className="size-3 opacity-45" />
      )}
    </button>
  );
}

/** 基于 @tanstack/react-table v9 的 138 频道数据台账：按需摇树多列排序与行多选批量置顶/静音。 */
export function SourcesTable({
  channels,
  now,
  pinnedChannels,
  mutedChannels,
  refreshingChannelId,
  onOpenChannel,
  onTogglePin,
  onToggleMute,
  onBatchChannels,
  onRefreshChannel,
}: SourcesTableProps) {
  const [sorting, setSorting] = useState<SortingState>([]);
  const [rowSelection, setRowSelection] = useState<RowSelectionState>({});

  const canBatch = Boolean(onBatchChannels);
  const data = useMemo(() => [...channels], [channels]);

  const columns = useMemo(() => {
    const baseCols = [
      columnHelper.accessor((row) => row.name, {
        id: 'name',
        header: ({ column }) => (
          <SortHeaderButton
            label="频道"
            sorted={column.getIsSorted()}
            onToggle={() => column.toggleSorting(column.getIsSorted() === 'asc')}
          />
        ),
        cell: ({ row }) => {
          const channel = row.original;
          const pinned = Boolean(pinnedChannels?.has(channel.id));
          return (
            <div className="max-w-[260px]">
              <div className="flex items-center gap-1.5">
                {pinned && <Pin className="size-3 shrink-0 text-[var(--signal)]" aria-hidden="true" />}
                <a
                  className="truncate font-medium text-foreground hover:text-[var(--signal)] hover:underline"
                  href={channel.homepage}
                  target="_blank"
                  rel="noopener noreferrer"
                >
                  {channel.name}
                  <ArrowUpRight className="ml-0.5 inline size-3 opacity-50" aria-hidden="true" />
                </a>
              </div>
              <div className="truncate font-mono text-[11px] text-muted-foreground">{hostOf(channel.homepage)}</div>
            </div>
          );
        },
      }),
      columnHelper.accessor((row) => FEED_SOURCE_CODES[row.source], {
        id: 'source',
        header: ({ column }) => (
          <SortHeaderButton
            label="类型"
            sorted={column.getIsSorted()}
            onToggle={() => column.toggleSorting(column.getIsSorted() === 'asc')}
          />
        ),
        cell: ({ row }) => (
          <Badge variant="secondary" className="rounded-full font-mono text-[10.5px]">
            {FEED_SOURCE_CODES[row.original.source]}
          </Badge>
        ),
      }),
      columnHelper.accessor((row) => row.everyMinutes, {
        id: 'cadence',
        header: ({ column }) => (
          <SortHeaderButton
            label="频率"
            sorted={column.getIsSorted()}
            onToggle={() => column.toggleSorting(column.getIsSorted() === 'asc')}
          />
        ),
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {cadenceLabel(row.original.everyMinutes)}
          </span>
        ),
      }),
      columnHelper.accessor((row) => (row.latestAt ? Date.parse(row.latestAt) : 0), {
        id: 'latestAt',
        header: ({ column }) => (
          <SortHeaderButton
            label="最新内容"
            sorted={column.getIsSorted()}
            onToggle={() => column.toggleSorting(column.getIsSorted() !== 'desc')}
          />
        ),
        cell: ({ row }) => (
          <span className="font-mono text-xs text-muted-foreground tabular-nums">
            {row.original.latestAt ? row.original.latestAt.slice(0, 10) : '—'}
          </span>
        ),
      }),
      columnHelper.accessor(
        (row) =>
          row.consecutiveFailures > 0
            ? -row.consecutiveFailures * 1_000_000_000_000
            : row.lastRunAt
              ? Date.parse(row.lastRunAt)
              : -1,
        {
          id: 'status',
          header: ({ column }) => (
            <SortHeaderButton
              label="最近抓取"
              sorted={column.getIsSorted()}
              onToggle={() => column.toggleSorting(column.getIsSorted() === 'asc')}
            />
          ),
          cell: ({ row }) => {
            const channel = row.original;
            return (
              <div className="flex items-center gap-2 text-xs">
                <span className={cn('size-2 shrink-0 rounded-full', channelStatusDotClass(channel))} />
                <span className="tabular-nums">
                  {channel.lastRunAt === null
                    ? '尚未抓取'
                    : `${timeAgo(channel.lastRunAt, now)} · ${channel.ok ? `${channel.fetched} 条` : (channel.error ?? '失败')}`}
                </span>
              </div>
            );
          },
        },
      ),
      columnHelper.display({
        id: 'actions',
        header: () => <span className="block text-right">操作</span>,
        cell: ({ row }) => {
          const channel = row.original;
          const pinned = Boolean(pinnedChannels?.has(channel.id));
          const muted = Boolean(mutedChannels?.has(channel.id));
          const refreshing = refreshingChannelId === channel.id;
          return (
            <div className="flex items-center justify-end gap-1">
              {onOpenChannel && (
                <Button
                  variant="ghost"
                  size="xs"
                  className="rounded-full"
                  title={`只看 ${channel.name} 的信号`}
                  aria-label={`查看 ${channel.name} 的信号`}
                  onClick={() => onOpenChannel(channel.id)}
                >
                  <Filter className="size-3" />
                </Button>
              )}
              {onTogglePin && (
                <Button
                  variant={pinned ? 'secondary' : 'ghost'}
                  size="xs"
                  className="rounded-full"
                  title={pinned ? '取消置顶' : '置顶该频道'}
                  aria-label={pinned ? `取消置顶 ${channel.name}` : `置顶 ${channel.name}`}
                  onClick={() => onTogglePin(channel.id)}
                >
                  <Pin className="size-3" />
                </Button>
              )}
              {onToggleMute && (
                <Button
                  variant={muted ? 'secondary' : 'ghost'}
                  size="xs"
                  className="rounded-full"
                  title={muted ? '取消静音' : '静音该频道'}
                  aria-label={muted ? `取消静音 ${channel.name}` : `静音 ${channel.name}`}
                  onClick={() => onToggleMute(channel.id)}
                >
                  <VolumeX className="size-3" />
                </Button>
              )}
              {onRefreshChannel && (
                <Button
                  variant="ghost"
                  size="xs"
                  className="rounded-full"
                  title="单源立即抓取"
                  aria-label={`刷新 ${channel.name}`}
                  disabled={refreshing}
                  onClick={() => void onRefreshChannel(channel.id)}
                >
                  <RefreshCw className={cn('size-3', refreshing && 'animate-spin')} />
                </Button>
              )}
            </div>
          );
        },
      }),
    ];

    if (!canBatch) return columnHelper.columns(baseCols);

    const selectCol = columnHelper.display({
      id: 'select',
      header: ({ table }) => (
        <Checkbox
          checked={table.getIsAllRowsSelected() || (table.getIsSomeRowsSelected() && 'indeterminate')}
          onCheckedChange={(val) => table.toggleAllRowsSelected(Boolean(val))}
          aria-label="全选当前列表频道"
        />
      ),
      cell: ({ row }) => (
        <Checkbox
          checked={row.getIsSelected()}
          onCheckedChange={(val) => row.toggleSelected(Boolean(val))}
          aria-label={`选择 ${row.original.name}`}
        />
      ),
    });

    return columnHelper.columns([selectCol, ...baseCols]);
  }, [canBatch, pinnedChannels, mutedChannels, refreshingChannelId, now, onOpenChannel, onTogglePin, onToggleMute, onRefreshChannel]);

  const table = useTable({
    features,
    data,
    columns,
    getRowId: (row) => row.id,
    state: { sorting, rowSelection },
    onSortingChange: setSorting,
    onRowSelectionChange: setRowSelection,
  });

  const selectedIds = Object.keys(rowSelection).filter((id) => rowSelection[id]);

  const runBatch = (action: BatchChannelAction) => {
    if (!onBatchChannels || selectedIds.length === 0) return;
    onBatchChannels(selectedIds, action);
    setRowSelection({});
  };

  return (
    <div className="space-y-2.5">
      {canBatch && selectedIds.length > 0 && (
        <div className="layer-well flex flex-wrap items-center justify-between gap-2 rounded-2xl px-4 py-2 text-xs">
          <span className="font-medium text-foreground">
            已选 <strong className="font-mono tabular-nums">{selectedIds.length}</strong> 个频道
          </span>
          <div className="flex flex-wrap items-center gap-1.5">
            <Button variant="outline" size="xs" className="rounded-full" onClick={() => runBatch('pin')}>
              <Pin className="size-3" />
              批量置顶
            </Button>
            <Button variant="outline" size="xs" className="rounded-full" onClick={() => runBatch('mute')}>
              <VolumeX className="size-3" />
              批量静音
            </Button>
            <Button variant="ghost" size="xs" className="rounded-full" onClick={() => runBatch('unmute')}>
              解除静音
            </Button>
            <Button variant="ghost" size="xs" className="rounded-full" onClick={() => setRowSelection({})}>
              <X className="size-3" />
              取消选择
            </Button>
          </div>
        </div>
      )}

      <Card className="overflow-hidden rounded-[20px] py-0">
        <Table>
          <TableHeader>
            {table.getHeaderGroups().map((headerGroup) => (
              <TableRow key={headerGroup.id}>
                {headerGroup.headers.map((header) => (
                  <TableHead key={header.id}>
                    {header.isPlaceholder ? null : <table.FlexRender header={header} />}
                  </TableHead>
                ))}
              </TableRow>
            ))}
          </TableHeader>
          <TableBody>
            {table.getRowModel().rows.map((row) => {
              const muted = Boolean(mutedChannels?.has(row.original.id));
              return (
                <TableRow
                  key={row.id}
                  data-state={row.getIsSelected() ? 'selected' : undefined}
                  className={cn(muted && 'opacity-60')}
                >
                  {row.getAllCells().map((cell) => (
                    <TableCell key={cell.id}>
                      <table.FlexRender cell={cell} />
                    </TableCell>
                  ))}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </Card>
    </div>
  );
}
