import { useCallback, useSyncExternalStore } from 'react';
import { parseReportId, reportHash } from '../lib/route.ts';

const ROUTE_EVENT = 'shixun:route';

function subscribe(listener: () => void): () => void {
  addEventListener('hashchange', listener);
  addEventListener(ROUTE_EVENT, listener);
  return () => {
    removeEventListener('hashchange', listener);
    removeEventListener(ROUTE_EVENT, listener);
  };
}

const getSnapshot = () => parseReportId(location.hash);

/** 阅读页的原文是异步读取的：等条目渲染出来再滚动，最多等 STORY_SCROLL_TIMEOUT_MS。 */
const STORY_SCROLL_TIMEOUT_MS = 5_000;
/** 平滑滚动后等待多久再做一次位置校正。 */
const STORY_SCROLL_SETTLE_MS = 700;
let pendingScrollFrame: number | null = null;

function cancelPendingScroll(): void {
  if (pendingScrollFrame !== null) {
    cancelAnimationFrame(pendingScrollFrame);
    pendingScrollFrame = null;
  }
}

function scrollToStoryWhenReady(storyIndex: number): void {
  cancelPendingScroll();
  const deadline = performance.now() + STORY_SCROLL_TIMEOUT_MS;
  const tick = () => {
    pendingScrollFrame = null;
    const target = document.getElementById(`story-${storyIndex}`);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
      // 平滑滚动期间正文还可能继续排版（字体、代码块、图片），导致停在半途；
      // 滚动结束后校正一次，确保条目标题落在吸顶栏下方（偏移量由 CSS scroll-margin-top 决定）。
      setTimeout(() => {
        const margin = Number.parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
        if (Math.abs(target.getBoundingClientRect().top - margin) > 8) target.scrollIntoView({ behavior: 'auto', block: 'start' });
      }, STORY_SCROLL_SETTLE_MS);
    } else if (performance.now() < deadline) pendingScrollFrame = requestAnimationFrame(tick);
  };
  pendingScrollFrame = requestAnimationFrame(tick);
}
const getServerSnapshot = () => '';

/** 当前正在阅读的日报 id（空串表示列表页），以及打开 / 关闭 / 生成分享链接。 */
export function useReportRoute() {
  const reportId = useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);

  const open = useCallback((id: string, storyIndex?: number) => {
    cancelPendingScroll();
    location.hash = reportHash(id);
    if (storyIndex === undefined) pendingScrollFrame = requestAnimationFrame(() => { pendingScrollFrame = null; scrollTo({ top: 0, behavior: 'smooth' }); });
    else scrollToStoryWhenReady(storyIndex);
  }, []);

  const close = useCallback(() => {
    cancelPendingScroll();
    if (!location.hash) return;
    // replaceState 不会触发 hashchange，需要手动通知订阅者。
    history.replaceState(null, '', location.pathname + location.search);
    dispatchEvent(new Event(ROUTE_EVENT));
  }, []);

  const linkTo = useCallback((id: string) => `${location.origin}${location.pathname}#${reportHash(id)}`, []);

  return { reportId, open, close, linkTo };
}
