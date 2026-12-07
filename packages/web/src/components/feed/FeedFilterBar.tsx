'use client';

import { ChevronDown, LayoutGrid, List, Search, SlidersHorizontal, X } from 'lucide-react';
import { useMemo } from 'react';
import type { CSSProperties, RefObject } from 'react';
import { FEED_RANGES, FEED_SEVERITIES, FEED_SOURCES, MAX_SEARCH_CHARS } from '#shared';
import type { FeedChannelStatus, FeedRange, FeedSeverity, FeedSource } from '#shared';
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Kbd } from '@/components/ui/kbd';
import { Select, SelectContent, SelectGroup, SelectItem, SelectLabel, SelectSeparator, SelectTrigger, SelectValue } from '@/components/ui/select';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import type { FeedFilters } from '../../hooks/useFeed.ts';
import { FEED_PRESET_LABELS, FEED_RANGE_LABELS, FEED_SOURCE_COLORS, FEED_SOURCE_LABELS, SEVERITY_LABELS } from '../../lib/labels.ts';
import type { Density } from '../../lib/preferences.ts';
import { SIGNAL_SPECIES_META } from '../../lib/specimen.ts';
import type { SignalSpecies } from '../../lib/specimen.ts';
import ChannelCombobox from './ChannelCombobox.tsx';

const PRIMARY_SOURCES: readonly FeedSource[] = ['hackernews', 'github', 'security', 'papers'];
const SPECIES_LIST: readonly SignalSpecies[] = ['advisory', 'repo', 'paper', 'discussion', 'essay'];

/** 内容类型筛选：五类之一，或“多个信源都报道了”。只在前端生效，不进 URL。 */
export type SpeciesFilter = SignalSpecies | 'resonance' | null;

interface FeedFilterBarProps {
  source: FeedSource | null;
  filters: FeedFilters;
  channels?: readonly FeedChannelStatus[];
  pinnedChannels?: ReadonlySet<string>;
  speciesFilter: SpeciesFilter;
  onSpeciesFilter: (next: SpeciesFilter) => void;
  onFilter: (patch: Partial<FeedFilters>) => void;
  /** 宿主是否支持完整筛选（搜索、类型、时间范围）；否则只显示来源胶囊。 */
  canFilter: boolean;
  activeChannelName: string | null;
  searchRef?: RefObject<HTMLInputElement | null>;
  density: Density;
  onDensity?: (next: Density) => void;
}

/** 信源筛选栏：来源胶囊 · 138 频道检索器 · 搜索 · 卡片/列表 · 类型与严重度 · 时间范围。 */
export default function FeedFilterBar({
  source,
  filters,
  channels = [],
  pinnedChannels,
  speciesFilter,
  onSpeciesFilter,
  onFilter,
  canFilter,
  activeChannelName,
  searchRef,
  density,
  onDensity,
}: FeedFilterBarProps) {
  const visiblePrimarySources: FeedSource[] = useMemo(() => {
    const base = [...PRIMARY_SOURCES];
    if (source && !base.includes(source)) base.push(source);
    return base;
  }, [source]);
  const extraSources = useMemo(() => FEED_SOURCES.filter((s) => !visiblePrimarySources.includes(s)), [visiblePrimarySources]);

  const lensSelectValue = filters.severity
    ? `sev:${filters.severity}`
    : speciesFilter
      ? `sp:${speciesFilter}`
      : '__all__';

  const handleLensChange = (val: string) => {
    if (val === '__all__') {
      onSpeciesFilter(null);
      onFilter({ severity: null });
    } else if (val.startsWith('sp:')) {
      const sp = val.slice(3) as SpeciesFilter;
      onSpeciesFilter(sp);
      if (filters.severity) onFilter({ severity: null });
    } else if (val.startsWith('sev:')) {
      onSpeciesFilter(null);
      onFilter({ severity: val.slice(4) as FeedSeverity });
    }
  };

  const allActive = source === null && !filters.channel && filters.preset === 'all' && speciesFilter === null;

  return (
    <div className="flex flex-wrap items-center justify-between gap-2.5 pt-0.5">
      <div className="flex flex-wrap items-center gap-1.5" role="group" aria-label="按来源筛选">
        <button
          className={cn(
            'surface inline-flex h-[28px] items-center rounded-full px-3 text-[12px] font-medium',
            allActive ? 'surface-primary text-white' : 'surface-outline text-muted-foreground hover:text-foreground',
          )}
          aria-pressed={allActive}
          onClick={() => {
            onSpeciesFilter(null);
            onFilter({ preset: 'all', source: null, channel: null });
          }}
        >
          全部
        </button>

        {visiblePrimarySources.map((s) => {
          const active = source === s;
          return (
            <button
              key={s}
              className={cn(
                'filter-pill-clean surface inline-flex h-[28px] items-center rounded-full px-3 text-[12px] font-medium',
                active ? 'surface-primary text-white' : 'surface-outline text-muted-foreground hover:text-foreground',
              )}
              aria-pressed={active}
              onClick={() => onFilter({ preset: 'all', source: s, channel: null })}
            >
              <span className="tag-dot" style={{ '--tc': active ? '#ffffff' : FEED_SOURCE_COLORS[s] } as CSSProperties} />
              {FEED_SOURCE_LABELS[s]}
            </button>
          );
        })}

        {extraSources.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <button className="surface surface-outline inline-flex h-[28px] items-center gap-1 rounded-full px-3 text-[12px] font-medium text-muted-foreground hover:text-foreground">
                <span>更多 {extraSources.length}</span>
                <ChevronDown className="size-3 opacity-65" />
              </button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" className="w-48">
              {extraSources.map((s) => (
                <DropdownMenuItem
                  key={s}
                  onClick={() => onFilter({ preset: 'all', source: s, channel: null })}
                  className="gap-2 text-[12.5px]"
                >
                  <span className="tag-dot" style={{ '--tc': FEED_SOURCE_COLORS[s] } as CSSProperties} />
                  <span>{FEED_SOURCE_LABELS[s]}</span>
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}

        {canFilter && channels.length > 0 ? (
          <ChannelCombobox
            channels={channels}
            activeChannelId={filters.channel}
            activeChannelName={activeChannelName}
            pinnedChannels={pinnedChannels}
            onSelectChannel={(channelId) => onFilter({ channel: channelId, source: null, preset: 'all' })}
          />
        ) : (
          activeChannelName && (
            <span className="surface surface-primary inline-flex h-[28px] items-center gap-1.5 rounded-full px-3 text-[12px] font-medium text-white">
              {activeChannelName}
              <button onClick={() => onFilter({ channel: null })} aria-label="清除频道筛选">
                <X className="size-3" />
              </button>
            </span>
          )
        )}

        {filters.preset !== 'all' && !source && !activeChannelName && (
          <span className="surface surface-primary inline-flex h-[28px] items-center gap-1.5 rounded-full px-3 text-[12px] font-medium text-white">
            {FEED_PRESET_LABELS[filters.preset]}
            <button onClick={() => onFilter({ preset: 'all' })} aria-label="清除视角筛选">
              <X className="size-3" />
            </button>
          </span>
        )}
      </div>

      {/* Right: Search + ToggleGroup density + Species/Severity Lens + Range */}
      <div className="flex flex-wrap items-center gap-1.5">
        {canFilter && (
          <div className="relative w-full sm:w-[200px] lg:w-[220px]">
            <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
            <Input
              ref={searchRef}
              value={filters.query}
              maxLength={MAX_SEARCH_CHARS}
              onChange={(e) => onFilter({ query: e.target.value })}
              placeholder="筛选标题、摘要或 CVE…"
              aria-label="搜索信源条目"
              aria-keyshortcuts="/"
              className="!h-[28px] rounded-full pr-7 pl-8 text-[12px]"
            />
            {filters.query ? (
              <button
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
                onClick={() => onFilter({ query: '' })}
                aria-label="清除搜索"
              >
                <X className="size-3.5" />
              </button>
            ) : (
              <Kbd className="pointer-events-none absolute top-1/2 right-2 hidden h-[18px] -translate-y-1/2 px-1 text-[10px] sm:inline-flex">/</Kbd>
            )}
          </div>
        )}
        {onDensity && (
          <ToggleGroup
            type="single"
            value={density}
            onValueChange={(next) => next && onDensity(next as Density)}
            aria-label="显示方式"
            spacing={1}
            className="layer-well h-[28px] rounded-full p-0.5"
          >
            {(
              [
                ['grid', LayoutGrid, '卡片'],
                ['list', List, '列表'],
              ] as const
            ).map(([value, Icon, label]) => (
              <ToggleGroupItem
                key={value}
                value={value}
                aria-label={`${label}视图`}
                title={`${label}视图`}
                className={cn(
                  'grid !h-6 !w-7 place-items-center !rounded-full !px-0 transition-colors',
                  density === value
                    ? 'surface surface-outline !bg-transparent text-foreground'
                    : '!bg-transparent text-muted-foreground hover:text-foreground',
                )}
              >
                <Icon className="size-3.5" />
              </ToggleGroupItem>
            ))}
          </ToggleGroup>
        )}
        {canFilter && (
          <>
            <Select value={lensSelectValue} onValueChange={handleLensChange}>
              <SelectTrigger size="sm" className="!h-[28px] w-auto px-3 text-[12px]" aria-label="按内容类型或严重程度筛选">
                <SlidersHorizontal className="size-3 text-muted-foreground" aria-hidden="true" />
                <SelectValue placeholder="全部类型" />
              </SelectTrigger>
              <SelectContent align="end" className="w-52">
                <SelectItem value="__all__">全部类型</SelectItem>
                <SelectSeparator />
                <SelectGroup>
                  <SelectLabel>内容类型</SelectLabel>
                  <SelectItem value="sp:resonance">多个信源都报道了</SelectItem>
                  {SPECIES_LIST.map((sp) => (
                    <SelectItem key={sp} value={`sp:${sp}`}>
                      {SIGNAL_SPECIES_META[sp].filterLabel}
                    </SelectItem>
                  ))}
                </SelectGroup>
                <SelectSeparator />
                <SelectGroup>
                  <SelectLabel>漏洞严重度</SelectLabel>
                  {FEED_SEVERITIES.map((sev) => (
                    <SelectItem key={sev} value={`sev:${sev}`}>
                      仅看{SEVERITY_LABELS[sev]}漏洞
                    </SelectItem>
                  ))}
                </SelectGroup>
              </SelectContent>
            </Select>

            <Select value={filters.range} onValueChange={(val) => onFilter({ range: val as FeedRange })}>
              <SelectTrigger size="sm" className="!h-[28px] w-auto px-3 text-[12px]" aria-label="时间范围">
                <SelectValue />
              </SelectTrigger>
              <SelectContent align="end">
                {FEED_RANGES.map((r: FeedRange) => (
                  <SelectItem key={r} value={r}>
                    {r === '7d' ? '最新 · 7天' : FEED_RANGE_LABELS[r]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </>
        )}
      </div>
    </div>
  );
}
