'use client';

import type { ReactNode } from 'react';
import { cn } from '@/lib/utils';
import { useColumnCount } from '../hooks/useColumnCount.ts';

interface MasonryProps<T> {
  items: readonly T[];
  renderItem: (item: T, index: number) => ReactNode;
  /** 列之间的横向间距（Tailwind gap-x-* 类）。 */
  columnGapClassName?: string;
  /** 同一列内卡片的纵向间距（Tailwind gap-y-* 类）。 */
  rowGapClassName?: string;
  /** 分栏预览展开时限制最大列数，避免窄主栏被挤成 3 列。 */
  maxColumns?: 1 | 2 | 3;
}

/**
 * 瀑布流：列数随视口变化（1 / 2 / 3），条目按“行优先”轮流放进各列。
 * 这样第一行就是最新的几条，单列（手机）时完全保持原始时间顺序；
 * 不用 CSS columns，因为它是“列优先”，会把 #01 #02 #03 竖着排在第一列。
 */
export default function Masonry<T>({
  items,
  renderItem,
  columnGapClassName = 'gap-x-3',
  rowGapClassName = 'gap-y-3',
  maxColumns,
}: MasonryProps<T>) {
  const viewportColumns = useColumnCount();
  const columnCount = maxColumns ? Math.min(viewportColumns, maxColumns) : viewportColumns;
  const cols: { item: T; index: number }[][] = Array.from({ length: columnCount }, () => []);
  items.forEach((item, index) => {
    cols[index % columnCount].push({ item, index });
  });
  return (
    <div className={cn('grid items-start', columnGapClassName)} style={{ gridTemplateColumns: `repeat(${columnCount}, minmax(0, 1fr))` }}>
      {cols.map((col, colIdx) => (
        <div key={colIdx} className={cn('flex min-w-0 flex-col', rowGapClassName)}>
          {col.map(({ item, index }) => renderItem(item, index))}
        </div>
      ))}
    </div>
  );
}
