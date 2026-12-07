'use client';

import { Menu, Moon, RefreshCw, Search, Settings, Sun } from 'lucide-react';
import { Kbd } from '@/components/ui/kbd';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { cn } from '@/lib/utils';
import { PALETTES } from '../lib/theme.ts';
import type { Palette, Theme } from '../lib/theme.ts';
import type { View } from '../state/browse.ts';
import BrandMark from './BrandMark.tsx';

interface TopbarProps {
  view: View;
  reading: boolean;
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

/** 1:1 复刻 designeer.xyz 52px 精工顶栏。 */
export default function Topbar({
  view,
  reading,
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
  return (
    <header className="sticky top-0 z-30 flex h-[52px] shrink-0 items-center gap-3 border-b border-dashed border-[var(--line-strong)] bg-background/92 px-4 backdrop-blur-md sm:px-6 lg:grid lg:grid-cols-[1fr_auto_1fr]">
      {/* Left: Feather-porcelain pill + Favourites + Info plain links */}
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
          <BrandMark size={26} />
          <span className="font-[family-name:var(--display)] text-[16px] font-semibold tracking-[-0.01em] text-foreground">拾讯</span>
        </button>

        <button
          className={cn(
            'surface hidden h-[30px] items-center rounded-full px-3.5 text-[12.5px] font-medium sm:inline-flex',
            view === 'today' && !reading ? 'surface-primary text-white' : 'surface-outline text-foreground',
          )}
          onClick={() => onNavigate('today')}
        >
          每日观察
        </button>

        <button
          className={cn(
            'hidden h-[30px] items-center gap-1 rounded-full px-2.5 text-[12px] font-medium transition-colors sm:inline-flex',
            view === 'saved' && !reading ? 'bg-[var(--wash)] font-semibold text-foreground' : 'text-muted-foreground hover:bg-[var(--wash)] hover:text-foreground',
          )}
          onClick={() => onNavigate('saved')}
        >
          <span>稍后阅读</span>
          {savedCount > 0 && <span className="font-mono text-[10.5px] tabular-nums opacity-75">({savedCount})</span>}
        </button>

        <button
          className={cn(
            'hidden h-[30px] items-center rounded-full px-2.5 text-[12px] font-medium transition-colors sm:inline-flex',
            view === 'sources' && !reading ? 'bg-[var(--wash)] font-semibold text-foreground' : 'text-muted-foreground hover:bg-[var(--wash)] hover:text-foreground',
          )}
          onClick={() => onNavigate('sources')}
        >
          信息源库
        </button>
      </div>

      {/* Exact Dead-Center Feather-Porcelain Search Pill */}
      {onCommand ? (
        <button
          className="surface surface-outline mx-auto inline-flex h-[30px] items-center justify-center gap-1.5 justify-self-center rounded-full px-3.5 text-[12px] font-medium text-foreground"
          aria-label="打开命令面板"
          aria-keyshortcuts="Meta+K Control+K"
          onClick={onCommand}
        >
          <Search className="size-[13.5px] stroke-[1.55] text-muted-foreground" />
          <span>搜索</span>
          <Kbd className="ml-0.5 hidden h-[18px] px-1 text-[10px] sm:inline-flex">⌘K</Kbd>
        </button>
      ) : (
        <div className="hidden lg:block" aria-hidden="true" />
      )}

      {/* 右侧：数据与同步 · 归档目录（所有者为导入日报）· 外观设置 */}
      <div className="ml-auto flex items-center justify-end gap-2.5">
        {onOpenSync && (
          <button
            className="surface surface-outline hidden size-[27px] items-center justify-center rounded-full text-foreground sm:inline-flex"
            aria-label="数据与同步"
            title="数据与同步"
            onClick={onOpenSync}
          >
            <RefreshCw className="size-[13px] stroke-[1.7]" />
          </button>
        )}

        {/* 1:1 designeer.xyz 2-Layer 3D Mechanical Keycap */}
        {onImport ? (
          <button
            className="keycap-btn inline-flex shrink-0 items-center justify-center text-[12px] font-medium"
            aria-label="导入 Markdown"
            onClick={onImport}
          >
            <span>导入日报</span>
          </button>
        ) : (
          <button
            className="keycap-btn inline-flex shrink-0 items-center justify-center text-[12px] font-medium"
            onClick={() => onNavigate('archive')}
          >
            <span>归档目录</span>
          </button>
        )}

        {/* Settings Tray with Recessed Segmented Controls */}
        {palette && onPalette ? (
          <Popover>
            <PopoverTrigger asChild>
              <button
                className="surface surface-outline inline-flex size-[27px] items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
                aria-label="外观与主题设置"
                title="外观与主题设置"
              >
                <Settings className="size-[14.5px] stroke-[1.55]" />
              </button>
            </PopoverTrigger>
            <PopoverContent align="end" className="w-[276px] space-y-2.5 p-3">
              <div className="flex items-center justify-between gap-3">
                <span className="shrink-0 text-[12px] font-medium whitespace-nowrap text-muted-foreground">主题模式</span>
                <div className="layer-well flex shrink-0 items-center gap-0.5 rounded-full p-1" role="radiogroup" aria-label="主题模式">
                  <button
                    type="button"
                    role="radio"
                    aria-checked={theme === 'light'}
                    aria-label="明亮模式"
                    onClick={() => theme !== 'light' && onToggleTheme()}
                    className={cn(
                      'grid h-7 w-9 cursor-pointer place-items-center rounded-full transition-colors',
                      theme === 'light' ? 'surface surface-outline text-foreground' : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Sun className="size-3.5 stroke-[1.7]" />
                  </button>
                  <button
                    type="button"
                    role="radio"
                    aria-checked={theme === 'dark'}
                    aria-label="深色模式"
                    onClick={() => theme !== 'dark' && onToggleTheme()}
                    className={cn(
                      'grid h-7 w-9 cursor-pointer place-items-center rounded-full transition-colors',
                      theme === 'dark' ? 'surface surface-outline text-foreground' : 'text-muted-foreground hover:text-foreground',
                    )}
                  >
                    <Moon className="size-3.5 stroke-[1.7]" />
                  </button>
                </div>
              </div>

              <div className="h-px bg-[var(--line)]" />

              <div className="flex items-center justify-between gap-3">
                <span className="shrink-0 text-[12px] font-medium whitespace-nowrap text-muted-foreground">配色风格</span>
                <div className="layer-well flex shrink-0 items-center gap-0.5 rounded-full p-1" role="radiogroup" aria-label="配色风格">
                  {PALETTES.map((p) => {
                    const active = palette === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        role="radio"
                        aria-checked={active}
                        title={`${p.label} · ${p.hint}`}
                        onClick={() => onPalette(p.id)}
                        className={cn(
                          'inline-flex h-7 cursor-pointer items-center gap-1 rounded-full px-2 text-[11.5px] font-medium transition-colors',
                          active ? 'surface surface-outline text-foreground' : 'text-muted-foreground hover:text-foreground',
                        )}
                      >
                        <span className="palette-swatch !size-3" data-p={p.id} aria-hidden="true" />
                        <span>{p.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </PopoverContent>
          </Popover>
        ) : (
          <button
            className="surface surface-outline inline-flex size-[27px] items-center justify-center rounded-full text-muted-foreground hover:text-foreground"
            aria-label={theme === 'dark' ? '切换到浅色模式' : '切换到深色模式'}
            onClick={onToggleTheme}
          >
            {theme === 'dark' ? <Sun className="size-[14.5px]" /> : <Moon className="size-[14.5px]" />}
          </button>
        )}
      </div>
    </header>
  );
}
