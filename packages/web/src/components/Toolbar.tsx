'use client';

import { LayoutGrid, List, RefreshCw, Search, X } from 'lucide-react';
import type { RefObject } from 'react';
import { CATEGORIES, MAX_SEARCH_CHARS } from '#shared';
import type { Category, ReportSummary } from '#shared';
import { Input } from '@/components/ui/input';
import { Kbd } from '@/components/ui/kbd';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { cn } from '@/lib/utils';
import { topicLabel } from '../lib/labels.ts';
import type { Density } from '../lib/preferences.ts';

interface ToolbarProps {
  title: string;
  count: number;
  density: Density;
  query: string;
  refreshing: boolean;
  searchRef: RefObject<HTMLInputElement | null>;
  onDensity: (density: Density) => void;
  onQuery: (query: string) => void;
  onRefresh: () => void;
}

export function Toolbar({ title, count, density, query, refreshing, searchRef, onDensity, onQuery, onRefresh }: ToolbarProps) {
  return (
    <div className="flex flex-wrap items-center gap-2.5">
      <div className="flex items-center gap-2">
        <h2 className="text-sm font-semibold tracking-tight text-foreground">{title}</h2>
        <span className="font-mono text-xs text-muted-foreground">{count}</span>
      </div>

      <div className="ml-auto flex flex-1 flex-wrap items-center justify-end gap-2 sm:flex-initial">
        <div className="relative min-w-[180px] flex-1 sm:w-56 sm:flex-initial">
          <Search className="pointer-events-none absolute top-1/2 left-3 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            ref={searchRef}
            value={query}
            maxLength={MAX_SEARCH_CHARS}
            onChange={(e) => onQuery(e.target.value)}
            placeholder="搜索主题、作者或项目…"
            aria-label="搜索主题、作者、项目"
            className="h-8 rounded-full pr-8 pl-8 text-xs"
          />
          {query ? (
            <button
              className="absolute top-1/2 right-2.5 -translate-y-1/2 text-muted-foreground hover:text-foreground"
              onClick={() => onQuery('')}
              aria-label="清除搜索"
            >
              <X className="size-3.5" />
            </button>
          ) : (
            <Kbd className="pointer-events-none absolute top-1/2 right-2 h-[18px] -translate-y-1/2 px-1 text-[10px]">/</Kbd>
          )}
        </div>

        <div className="layer-well hidden h-8 items-center gap-0.5 rounded-full p-1 sm:inline-flex" role="group" aria-label="阅读布局">
          <button
            aria-label="卡片布局"
            aria-pressed={density === 'grid'}
            className={cn(
              'inline-flex size-6.5 items-center justify-center rounded-full transition-colors',
              density === 'grid' ? 'surface surface-outline text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
            onClick={() => onDensity('grid')}
          >
            <LayoutGrid className="size-3.5" />
          </button>
          <button
            aria-label="列表布局"
            aria-pressed={density === 'list'}
            className={cn(
              'inline-flex size-6.5 items-center justify-center rounded-full transition-colors',
              density === 'list' ? 'surface surface-outline text-foreground' : 'text-muted-foreground hover:text-foreground',
            )}
            onClick={() => onDensity('list')}
          >
            <List className="size-3.5" />
          </button>
        </div>

        <button
          className="surface surface-outline inline-flex size-8 items-center justify-center rounded-full text-muted-foreground hover:text-foreground disabled:opacity-45"
          aria-label="刷新归档"
          disabled={refreshing}
          onClick={onRefresh}
        >
          <RefreshCw className={cn('size-3.5', refreshing && 'animate-spin')} />
        </button>
      </div>
    </div>
  );
}

interface FilterRowProps {
  category: Category;
  counts?: Record<Category, number>;
  onCategory: (category: Category) => void;
  editions?: { reports: ReportSummary[]; activeId: string; onChange: (id: string) => void };
}

export function FilterRow({ category, counts, onCategory, editions }: FilterRowProps) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-2">
      <div className="flex flex-wrap items-center gap-1.5">
        {CATEGORIES.map((c) => {
          const active = category === c;
          return (
            <button
              key={c}
              className={cn(
                'surface inline-flex h-[30px] items-center gap-1.5 rounded-full px-3.5 text-[13px] font-medium',
                active ? 'surface-primary text-white' : 'surface-outline text-muted-foreground hover:text-foreground',
              )}
              aria-pressed={active}
              onClick={() => onCategory(c)}
            >
              {c}
              {counts && <span className="font-mono text-[10.5px] opacity-75">{counts[c] ?? 0}</span>}
            </button>
          );
        })}
      </div>

      {editions && editions.reports.length > 0 && (
        <Select value={editions.activeId} onValueChange={editions.onChange}>
          <SelectTrigger size="sm" className="h-[31px] w-auto gap-2 px-3.5 text-[13px]" aria-label="选择日报">
            <SelectValue placeholder="选择日报" />
          </SelectTrigger>
          <SelectContent align="end">
            {editions.reports.map((r) => (
              <SelectItem key={r.id} value={r.id}>
                {r.date} · {topicLabel(r.topic)}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      )}
    </div>
  );
}
