'use client';

import { Pin, Radio, X } from 'lucide-react';
import { useMemo } from 'react';
import { FEED_GROUPS } from '#shared';
import type { FeedChannelStatus } from '#shared';
import {
  Combobox,
  ComboboxCollection,
  ComboboxContent,
  ComboboxEmpty,
  ComboboxGroup,
  ComboboxInput,
  ComboboxItem,
  ComboboxLabel,
  ComboboxList,
  ComboboxTrigger,
} from '@/components/ui/combobox';
import { cn } from '@/lib/utils';
import { FEED_GROUP_LABELS, FEED_SOURCE_CODES } from '../../lib/labels.ts';

interface ChannelOption {
  id: string;
  value: string;
  label: string;
  code: string;
  pinned: boolean;
}

interface ChannelGroup {
  value: string;
  items: ChannelOption[];
}

interface ChannelComboboxProps {
  channels: readonly FeedChannelStatus[];
  activeChannelId: string | null;
  activeChannelName: string | null;
  pinnedChannels?: ReadonlySet<string>;
  onSelectChannel: (channelId: string | null) => void;
}

/** 基于 Base UI Combobox 的 138 频道分组快速检索器（弹出层内置搜索框）。 */
export default function ChannelCombobox({
  channels,
  activeChannelId,
  activeChannelName,
  pinnedChannels,
  onSelectChannel,
}: ChannelComboboxProps) {
  const { groups, selectedOption } = useMemo(() => {
    const toOption = (c: FeedChannelStatus): ChannelOption => ({
      id: c.id,
      value: c.id,
      label: `${c.name} ${c.id}`,
      code: FEED_SOURCE_CODES[c.source],
      pinned: Boolean(pinnedChannels?.has(c.id)),
    });

    const allOptions = channels.map(toOption);
    const byId = new Map(allOptions.map((o) => [o.id, o]));
    const result: ChannelGroup[] = [];

    const pinned = allOptions.filter((o) => o.pinned);
    if (pinned.length > 0) {
      result.push({ value: `已置顶 (${pinned.length})`, items: pinned });
    }

    for (const group of FEED_GROUPS) {
      const items = channels.filter((c) => c.group === group && !pinnedChannels?.has(c.id)).map(toOption);
      if (items.length > 0) {
        result.push({ value: `${FEED_GROUP_LABELS[group]} (${items.length})`, items });
      }
    }

    return {
      groups: result,
      selectedOption: activeChannelId ? (byId.get(activeChannelId) ?? null) : null,
    };
  }, [channels, activeChannelId, pinnedChannels]);

  if (channels.length === 0) return null;

  return (
    <div className="inline-flex items-center gap-1">
      <Combobox
        items={groups}
        value={selectedOption}
        onValueChange={(next: ChannelOption | null) => onSelectChannel(next?.id ?? null)}
      >
        <ComboboxTrigger
          aria-label="按具体频道检索与筛选"
          className={cn(
            'surface inline-flex h-[28px] items-center gap-1.5 rounded-full px-3 text-[12px] font-medium [&_svg[data-slot=combobox-trigger-icon]]:size-3 [&_svg[data-slot=combobox-trigger-icon]]:opacity-65',
            activeChannelId
              ? 'surface-primary text-white [&_svg[data-slot=combobox-trigger-icon]]:text-white/80'
              : 'surface-outline text-muted-foreground hover:text-foreground',
          )}
        >
          <Radio className="!size-3 shrink-0 opacity-75" aria-hidden="true" />
          <span className="max-w-[140px] truncate">{activeChannelName ?? `频道 (${channels.length})`}</span>
        </ComboboxTrigger>

        <ComboboxContent align="start" className="w-72 rounded-xl p-0">
          <ComboboxInput
            showTrigger={false}
            placeholder={`检索 ${channels.length} 个公开频道…`}
            className="text-xs"
          />
          <ComboboxEmpty className="py-4 text-xs">没有匹配的频道</ComboboxEmpty>
          <ComboboxList className="max-h-72">
            {(group: ChannelGroup) => (
              <ComboboxGroup key={group.value} items={group.items} className="pb-1 last:pb-0">
                <ComboboxLabel className="px-2.5 py-1 font-mono text-[10.5px] tracking-wide uppercase">
                  {group.value}
                </ComboboxLabel>
                <ComboboxCollection>
                  {(item: ChannelOption) => (
                    <ComboboxItem key={item.id} value={item} className="gap-2 rounded-md py-1.5 text-xs">
                      {item.pinned && <Pin className="!size-3 shrink-0 text-[var(--signal)]" />}
                      <span className="min-w-0 flex-1 truncate">{item.label.slice(0, -(item.id.length + 1))}</span>
                      <span className="shrink-0 font-mono text-[10px] text-muted-foreground">{item.code}</span>
                    </ComboboxItem>
                  )}
                </ComboboxCollection>
              </ComboboxGroup>
            )}
          </ComboboxList>
        </ComboboxContent>
      </Combobox>

      {activeChannelId && (
        <button
          type="button"
          onClick={() => onSelectChannel(null)}
          aria-label="清除频道筛选"
          title="清除频道筛选"
          className="surface surface-outline grid size-[26px] place-items-center rounded-full text-muted-foreground hover:text-foreground"
        >
          <X className="size-3" />
        </button>
      )}
    </div>
  );
}
