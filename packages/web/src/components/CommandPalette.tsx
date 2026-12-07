'use client';

import {
  Archive,
  Bookmark,
  Download,
  FileText,
  Filter,
  Moon,
  Newspaper,
  Plus,
  Radio,
  RefreshCw,
  Rss,
  Search,
  Sparkles,
  Sun,
  Webhook,
} from 'lucide-react';
import { useState } from 'react';
import { CATEGORIES, FEED_PRESETS } from '#shared';
import type { Category, FeedPreset, ReportSummary } from '#shared';
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
  CommandShortcut,
} from '@/components/ui/command';
import { Kbd } from '@/components/ui/kbd';
import { searchTerm } from '../lib/command.ts';
import { CATEGORY_LABELS, FEED_PRESET_LABELS, tagCode, topicLabel } from '../lib/labels.ts';
import { PALETTES } from '../lib/theme.ts';
import type { Palette, Theme } from '../lib/theme.ts';
import type { View } from '../state/browse.ts';

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  reports: ReportSummary[];
  theme: Theme;
  palette: Palette;
  onNavigate: (view: View) => void;
  onOpenReport: (id: string) => void;
  onCategory: (category: Category) => void;
  onSearch: (query: string) => void;
  onPalette: (palette: Palette) => void;
  onToggleTheme: () => void;
  onImport?: () => void;
  onOpenSync: () => void;
  onRefresh: () => void;
  onFeedPreset?: (preset: FeedPreset) => void;
  onCopyRss?: () => void;
  exportMdUrl?: string;
}

const VIEWS: { view: View; label: string; shortcut: string; keywords: string[]; Icon: typeof Radio }[] = [
  { view: 'feed', label: '前往：发现信号', shortcut: '1', keywords: ['feed', 'rss', 'hacker news', 'github', 'cve', '漏洞', '信源', 'home'], Icon: Radio },
  { view: 'today', label: '前往：每日观察', shortcut: '2', keywords: ['today', 'daily', '日报'], Icon: Newspaper },
  { view: 'archive', label: '前往：日报归档', shortcut: '3', keywords: ['archive', '归档', '历史'], Icon: Archive },
  { view: 'saved', label: '前往：稍后阅读', shortcut: '4', keywords: ['saved', '收藏', 'bookmark'], Icon: Bookmark },
  { view: 'sources', label: '前往：信息源库', shortcut: '5', keywords: ['sources', 'about', '来源', '频道', '博客', '安全'], Icon: Rss },
];

/** ⌘K 命令面板（shadcn CommandDialog）：跳转视图、打开日报、筛选领域、搜索与切换配色。 */
export default function CommandPalette({
  open,
  onOpenChange,
  reports,
  theme,
  palette,
  onNavigate,
  onOpenReport,
  onCategory,
  onSearch,
  onPalette,
  onToggleTheme,
  onImport,
  onOpenSync,
  onRefresh,
  onFeedPreset,
  onCopyRss,
  exportMdUrl,
}: CommandPaletteProps) {
  const [input, setInput] = useState('');
  const term = searchTerm(input);

  const run = (action: () => void) => () => {
    onOpenChange(false);
    setInput('');
    action();
  };

  return (
    <CommandDialog
      open={open}
      onOpenChange={(next) => {
        if (!next) setInput('');
        onOpenChange(next);
      }}
      title="快捷命令"
      description="跳转视图、打开日报、切换配色或搜索动态"
      className="sm:max-w-xl"
    >
      <CommandInput value={input} onValueChange={setInput} placeholder="跳转视图、打开日报、切换配色或输入关键词…" />
      <CommandList className="max-h-[420px]">
        <CommandEmpty>没有找到匹配的命令：{input}</CommandEmpty>

        <CommandGroup heading="工作空间">
          {VIEWS.map(({ view, label, shortcut, keywords, Icon }) => (
            <CommandItem key={view} value={label} keywords={keywords} onSelect={run(() => onNavigate(view))}>
              <Icon className="size-4 text-muted-foreground" />
              <span>{label}</span>
              <CommandShortcut>{shortcut}</CommandShortcut>
            </CommandItem>
          ))}
        </CommandGroup>

        {onFeedPreset && (
          <>
            <CommandSeparator />
            <CommandGroup heading="信源视角">
              {FEED_PRESETS.map((preset) => (
                <CommandItem
                  key={preset}
                  value={`feed ${preset}`}
                  keywords={['信源', '视角', FEED_PRESET_LABELS[preset]]}
                  onSelect={run(() => onFeedPreset(preset))}
                >
                  <Sparkles className="size-4 text-muted-foreground" />
                  <span>{FEED_PRESET_LABELS[preset]}</span>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        {reports.length > 0 && (
          <>
            <CommandSeparator />
            <CommandGroup heading="最近日报">
              {reports.slice(0, 8).map((r) => (
                <CommandItem
                  key={r.id}
                  value={`${r.date} ${r.id}`}
                  keywords={[r.title, topicLabel(r.topic)]}
                  onSelect={run(() => onOpenReport(r.id))}
                >
                  <FileText className="size-4 text-muted-foreground" />
                  <span className="truncate">
                    {r.date} · {r.title}
                  </span>
                  <CommandShortcut>{topicLabel(r.topic)}</CommandShortcut>
                </CommandItem>
              ))}
            </CommandGroup>
          </>
        )}

        <CommandSeparator />
        <CommandGroup heading="领域筛选">
          {CATEGORIES.map((c) => (
            <CommandItem
              key={c}
              value={`filter ${c === '全部' ? 'all' : tagCode(c).toLowerCase()}`}
              keywords={[c, CATEGORY_LABELS[c]]}
              onSelect={run(() => onCategory(c))}
            >
              <Filter className="size-4 text-muted-foreground" />
              <span>{CATEGORY_LABELS[c]}</span>
              <CommandShortcut>{c === '全部' ? 'ALL' : tagCode(c)}</CommandShortcut>
            </CommandItem>
          ))}
        </CommandGroup>

        <CommandSeparator />
        <CommandGroup heading="外观与主题">
          {PALETTES.map((p) => (
            <CommandItem
              key={p.id}
              value={`theme ${p.id}`}
              keywords={[p.label, p.hint, '配色', 'palette']}
              onSelect={run(() => onPalette(p.id))}
            >
              <span className="palette-swatch" data-p={p.id} aria-hidden="true" />
              <span>配色：{p.label}</span>
              <CommandShortcut>{palette === p.id ? '当前' : p.hint}</CommandShortcut>
            </CommandItem>
          ))}
          <CommandItem
            value={`theme ${theme === 'dark' ? 'light' : 'dark'}`}
            keywords={['明暗', '深色', '浅色', 'mode']}
            onSelect={run(onToggleTheme)}
          >
            {theme === 'dark' ? <Sun className="size-4 text-muted-foreground" /> : <Moon className="size-4 text-muted-foreground" />}
            <span>{theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}</span>
          </CommandItem>
        </CommandGroup>

        <CommandSeparator />
        <CommandGroup heading="快捷操作">
          {onImport && (
            <CommandItem value="import markdown" keywords={['导入', 'upload', 'markdown']} onSelect={run(onImport)}>
              <Plus className="size-4 text-muted-foreground" />
              <span>导入 Markdown 日报</span>
            </CommandItem>
          )}
          {exportMdUrl && (
            <CommandItem
              value="export markdown"
              keywords={['导出', 'markdown', '素材', 'feed']}
              onSelect={run(() => {
                window.location.assign(exportMdUrl);
              })}
            >
              <Download className="size-4 text-muted-foreground" />
              <span>导出当前信源为 Markdown</span>
            </CommandItem>
          )}
          {onCopyRss && (
            <CommandItem value="copy rss" keywords={['订阅', 'rss', 'atom', 'xml']} onSelect={run(onCopyRss)}>
              <Rss className="size-4 text-muted-foreground" />
              <span>复制当前筛选的 RSS 订阅地址</span>
            </CommandItem>
          )}
          <CommandItem value="sync status" keywords={['同步', 'sync', 'google']} onSelect={run(onOpenSync)}>
            <Webhook className="size-4 text-muted-foreground" />
            <span>查看同步状态与配置</span>
          </CommandItem>
          <CommandItem value="refresh archive" keywords={['刷新', 'refresh', 'reload']} onSelect={run(onRefresh)}>
            <RefreshCw className="size-4 text-muted-foreground" />
            <span>刷新日报归档</span>
          </CommandItem>
        </CommandGroup>

        {term && (
          <>
            <CommandSeparator />
            <CommandGroup heading="全文搜索" forceMount>
              <CommandItem value={`search ${term}`} forceMount onSelect={run(() => onSearch(term))}>
                <Search className="size-4 text-muted-foreground" />
                <span>搜索日报动态 &quot;{term}&quot;</span>
              </CommandItem>
            </CommandGroup>
          </>
        )}
      </CommandList>
      <div className="mt-2.5 flex items-center gap-4 px-1.5 pb-0.5 text-[12px] text-muted-foreground" aria-hidden="true">
        <span className="inline-flex items-center gap-1">
          <Kbd>↑</Kbd>
          <Kbd>↓</Kbd>
          <span className="ml-0.5">移动</span>
        </span>
        <span className="inline-flex items-center gap-1">
          <Kbd>↵</Kbd>
          <span className="ml-0.5">打开</span>
        </span>
      </div>
    </CommandDialog>
  );
}
