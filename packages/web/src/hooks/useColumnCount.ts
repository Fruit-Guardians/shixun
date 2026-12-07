import { useSyncExternalStore } from 'react';

const QUERIES = ['(min-width: 1280px)', '(min-width: 768px)'] as const;

function subscribe(onChange: () => void): () => void {
  const lists = QUERIES.map((q) => matchMedia(q));
  lists.forEach((l) => l.addEventListener('change', onChange));
  return () => lists.forEach((l) => l.removeEventListener('change', onChange));
}

function getSnapshot(): number {
  if (matchMedia(QUERIES[0]).matches) return 3;
  if (matchMedia(QUERIES[1]).matches) return 2;
  return 1;
}

/**
 * 瀑布流列数，与 Tailwind 的 md / xl 断点保持一致（1 / 2 / 3 列）。
 * 服务端快照固定为 3 列（桌面首屏最常见）；水合后按真实视口切换。
 */
export function useColumnCount(): number {
  return useSyncExternalStore(subscribe, getSnapshot, () => 3);
}
