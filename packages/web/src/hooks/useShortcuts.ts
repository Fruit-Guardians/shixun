import { useEffect } from 'react';
import type { View } from '../state/browse.ts';

const VIEW_KEYS: Record<string, View> = { '1': 'feed', '2': 'today', '3': 'archive', '4': 'saved', '5': 'sources' };

interface Shortcuts {
  /** ⌘K / Ctrl+K：命令面板。 */
  onCommand: () => void;
  /** `/`：聚焦搜索框。 */
  onSearch: () => void;
  /** 1 / 2 / 3 / 4 / 5：切换主视图。 */
  onView: (view: View) => void;
  /** Esc：关闭移动端导航或抽屉（对话框自己处理 Esc）。 */
  onEscape: () => void;
  /** `j`：信源流下一条。 */
  onNextItem?: () => void;
  /** `k`：信源流上一条。 */
  onPrevItem?: () => void;
  /** `o`：新标签页打开当前选中条目原文。 */
  onOpenItem?: () => void;
  /** `s`：收藏/取消收藏当前选中条目。 */
  onSaveItem?: () => void;
  /** `r`：刷新当前信源流。 */
  onReloadFeed?: () => void;
}

/** 正在输入或有对话框打开时，单键快捷键不生效。 */
function typingOrModal(event: KeyboardEvent): boolean {
  const el = event.target as HTMLElement | null;
  if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return true;
  return document.querySelector('[role="dialog"]') !== null;
}

export function useShortcuts({
  onCommand,
  onSearch,
  onView,
  onEscape,
  onNextItem,
  onPrevItem,
  onOpenItem,
  onSaveItem,
  onReloadFeed,
}: Shortcuts) {
  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        onCommand();
        return;
      }
      if (event.key === 'Escape') {
        onEscape();
        return;
      }
      if (event.metaKey || event.ctrlKey || event.altKey || typingOrModal(event)) return;
      if (event.key === '/') {
        event.preventDefault();
        onSearch();
      } else if (VIEW_KEYS[event.key]) {
        onView(VIEW_KEYS[event.key]);
      } else if (event.key === 'j' && onNextItem) {
        event.preventDefault();
        onNextItem();
      } else if (event.key === 'k' && onPrevItem) {
        event.preventDefault();
        onPrevItem();
      } else if (event.key === 'o' && onOpenItem) {
        event.preventDefault();
        onOpenItem();
      } else if (event.key === 's' && onSaveItem) {
        event.preventDefault();
        onSaveItem();
      } else if (event.key === 'r' && onReloadFeed) {
        event.preventDefault();
        onReloadFeed();
      }
    };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [onCommand, onSearch, onView, onEscape, onNextItem, onPrevItem, onOpenItem, onSaveItem, onReloadFeed]);
}
