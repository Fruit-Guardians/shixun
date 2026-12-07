'use client';

import { Archive, Menu, Moon, Plus, RefreshCw, Search, Settings, Sun } from 'lucide-react';
import { Kbd } from '@/components/ui/kbd';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group';
import { cn } from '@/lib/utils';
import { PALETTES } from '../lib/theme.ts';
import type { Palette, Theme } from '../lib/theme.ts';
import type { View } from '../state/browse.ts';
import BrandMark from './BrandMark.tsx';

const VIEW_TITLES: Record<View, { title: string; subtitle: string }> = {
  feed: { title: '发现信号', subtitle: '138 公开信源直连' },
  today: { title: '每日观察', subtitle: 'Agent 简报精选' },
  archive: { title: '日报归档', subtitle: '按日检索与回溯' },
  sources: { title: '信息源库', subtitle: '频道目录与健康度' },
  saved: { title: '稍后阅读', subtitle: '本机离线书签' },
};

interface TopbarProps {
  view: View;
  reading: boolean;
  readingLabel?: string;
  savedCount: number;
  theme: Theme;
  palette?: Palette;
  onPalette?: (next: Palette) => void;
  onNavigate: (view: View) => void;
  onToggleTheme: () => void;
  onToggleMobileNav?: () => void;
  /** 只有所有者才传：访客看不到导入按钮。 */
  onImport?: () => void;
  /** 打开 ⌘K 命令面板。 */
  onCommand?: () => void;
  onOpenSync?: () => void;
}

/** 精工顶栏：左侧上下文位置面包屑（消除与侧栏重复的导航项），居中宽幅命令检索框，右侧克制工具组。 */
export default function Topbar({
  view,
  reading,
  readingLabel,
  savedCount,
  theme,
  palette,
  onPalette,
  onNavigate,
  onToggleTheme,
  onToggleMobileNav,
  onImport,
  onCommand,
  onOpenSync,
}: TopbarProps) {
  const currentMeta = VIEW_TITLES[view];

  return (
    <header className="sticky top-0 z-30 flex h-[52px] shrink-0 items-center gap-3 border-b border-[var(--line-strong)] bg-background/90 px-4 backdrop-blur-md sm:px-6 lg:grid lg:grid-cols-[1fr_auto_1fr]">
      {/* Left: Mobile menu + Brand (mobile) + Desktop Contextual Breadcrumb */}
      <div className="flex min-w-0 items-center gap-2">
        {onToggleMobileNav && (
          <button
            className="surface surface-outline mr-0.5 inline-flex size-7 items-center justify-center rounded-full text-foreground lg:hidden"
            aria-label="展开导航"
            onClick={onToggleMobileNav}
          >
            <Menu className="size-3.5" />
          </button>
        )}

        <button className="mr-1 flex items-center gap-2 lg:hidden" onClick={() => onNavigate('feed')} aria-label="拾讯首页">
          <BrandMark size={25} />
          <span className="font-[family-name:var(--display)] text-[15.5px] font-semibold tracking-[-0.015em] text-foreground">拾讯</span>
        </button>

        {/* Desktop Breadcrumb: clean editorial context without duplicating the left sidebar */}
        <div className="hidden min-w-0 items-center gap-2 text-[12.5px] lg:flex">
          {reading ? (
            <>
              <button
                type="button"
                onClick={() => onNavigate('archive')}
                className="text-muted-foreground transition-colors hover:text-foreground"
              >
                日报归档
              </button>
              <span className="font-mono text-foreground/25" aria-hidden="true">
                /
              </span>
              <span className="truncate font-mono text-[12px] font-medium text-foreground">
                {readingLabel ?? '专著阅读'}
              </span>
            </>
          ) : (
            <>
              <span className="font-medium text-foreground">{currentMeta.title}</span>
              <span className="font-mono text-foreground/22" aria-hidden="true">
                /
              </span>
              <span className="truncate text-[12px] text-muted-foreground">
                {view === 'saved' && savedCount > 0 ? `已保存 ${savedCount} 条` : currentMeta.subtitle}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Center: Wide Command & Search Trigger */}
      {onCommand ? (
        <button
          className="surface surface-outline mx-auto inline-flex h-[31px] items-center justify-between gap-3 justify-self-center rounded-full px-3.5 text-[12px] text-muted-foreground transition-colors hover:text-foreground sm:w-64 lg:w-76"
          aria-label="打开命令面板"
          aria-keyshortcuts="Meta+K Control+K"
          onClick={onCommand}
        >
          <span className="inline-flex items-center gap-2 truncate">
            <Search className="size-[13.5px] shrink-0 stroke-[1.6] text-muted-foreground" />
            <span className="truncate">搜索简报、信源或命令…</span>
          </span>
          <Kbd className="hidden h-[18px] shrink-0 px-1.5 text-[10px] sm:inline-flex">⌘K</Kbd>
        </button>
      ) : (
        <div className="hidden lg:block" aria-hidden="true" />
      )}

      {/* Right: Sync · Owner Import (or Archive quick jump) · Appearance */}
      <div className="ml-auto flex items-center justify-end gap-2">
        {onOpenSync && (
          <button
            className="surface surface-outline hidden h-[29px] items-center gap-1.5 rounded-full px-3 text-[12px] font-medium text-muted-foreground hover:text-foreground sm:inline-flex"
            aria-label="数据与同步"
            title="数据与同步"
            onClick={onOpenSync}
          >
            <RefreshCw className="size-3 stroke-[1.65]" />
            <span>同步</span>
          </button>
        )}

        {onImport ? (
          <button
            className="surface surface-primary inline-flex h-[29px] shrink-0 items-center gap-1 rounded-full px-3.5 text-[12px] font-medium"
            aria-label="导入 Markdown"
            onClick={onImport}
          >
            <Plus className="size-3.5 stroke-[1.8]" />
            <span>导入日报</span>
          </button>
        ) : (
          view !== 'archive' && (
            <button
              className="surface surface-outline hidden h-[29px] shrink-0 items-center gap-1.5 rounded-full px-3 text-[12px] font-medium text-foreground sm:inline-flex"
              onClick={() => onNavigate('archive')}
            >
              <Archive className="size-3 text-muted-foreground" />
              <span>归档目录</span>
            </button>
          )
        )}

        {palette && onPalette ? (
          <Popover>
            <PopoverTrigger asChild>
              <button
                className="surface surface-outline inline-flex size-[29px] items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
                aria-label="外观与主题设置"
                title="外观与主题设置"
              >
                <Settings className="size-[14px] stroke-[1.6]" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[276px] space-y-2.5 rounded-2xl p-3">
              <div className="flex items-center justify-between gap-3">
                <span className="shrink-0 text-[12px] font-medium whitespace-nowrap text-muted-foreground">主题模式</span>
                <ToggleGroup
                  type="single"
                  value={theme}
                  onValueChange={(next) => next && next !== theme && onToggleTheme()}
                  aria-label="主题模式"
                  spacing={1}
                  className="layer-well shrink-0 rounded-full p-1"
                >
                  <ToggleGroupItem
                    value="light"
                    aria-label="明亮模式"
                    className={cn(
                      'grid !h-7 !w-9 cursor-pointer place-items-center !rounded-full !px-0 transition-colors',
                      theme === 'light'
                        ? 'surface surface-outline !bg-transparent text-foreground'
                        : '!bg-transparent text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Sun className="size-3.5 stroke-[1.7]" />
                  </ToggleGroupItem>
                  <ToggleGroupItem
                    value="dark"
                    aria-label="深色模式"
                    className={cn(
                      'grid !h-7 !w-9 cursor-pointer place-items-center !rounded-full !px-0 transition-colors',
                      theme === 'dark'
                        ? 'surface surface-outline !bg-transparent text-foreground'
                        : '!bg-transparent text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Moon className="size-3.5 stroke-[1.7]" />
                  </ToggleGroupItem>
                </ToggleGroup>
              </div>

              <div className="h-px bg-[var(--line)]" />

              <div className="flex items-center justify-between gap-3">
                <span className="shrink-0 text-[12px] font-medium whitespace-nowrap text-muted-foreground">配色风格</span>
                <ToggleGroup
                  type="single"
                  value={palette}
                  onValueChange={(next) => next && onPalette(next as Palette)}
                  aria-label="配色风格"
                  spacing={1}
                  className="layer-well shrink-0 rounded-full p-1"
                >
                  {PALETTES.map((p) => {
                    const active = palette === p.id;
                    return (
                      <ToggleGroupItem
                        key={p.id}
                        value={p.id}
                        title={`${p.label} · ${p.hint}`}
                        className={cn(
                          'inline-flex !h-7 cursor-pointer items-center gap-1 !rounded-full !px-2 text-[11.5px] font-medium transition-colors',
                          active
                            ? 'surface surface-outline !bg-transparent text-foreground'
                            : '!bg-transparent text-muted-foreground hover:text-foreground',
                        )}
                      >
                        <span className="palette-swatch !size-3" data-p={p.id} aria-hidden="true" />
                        <span>{p.label}</span>
                      </ToggleGroupItem>
                    );
                  })}
                </ToggleGroup>
              </div>
            </PopoverContent>
          </Popover>
        ) : (
          <button
            className="surface surface-outline inline-flex size-[29px] items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
            aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
            onClick={onToggleTheme}
          >
            {theme === 'dark' ? <Sun className="size-[14px]" /> : <Moon className="size-[14px]" />}
          </button>
        )}
      </div>
    </header>
  );
}
