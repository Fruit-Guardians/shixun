import { diffLines } from 'diff';

export interface DiffLineItem {
  readonly kind: 'line';
  readonly op: 'context' | 'add' | 'remove';
  readonly oldNo: number | null;
  readonly newNo: number | null;
  readonly text: string;
}

export interface DiffFoldItem {
  readonly kind: 'fold';
  readonly id: string;
  readonly count: number;
  readonly lines: readonly DiffLineItem[];
}

export type DiffChunk = DiffLineItem | DiffFoldItem;

export interface VersionDiffModel {
  readonly added: number;
  readonly removed: number;
  readonly identical: boolean;
  readonly chunks: readonly DiffChunk[];
}

function splitCleanLines(chunkValue: string): string[] {
  const normalized = chunkValue.replace(/\r\n/g, '\n');
  const trimmed = normalized.endsWith('\n') ? normalized.slice(0, -1) : normalized;
  if (!trimmed && normalized === '') return [];
  return trimmed.split('\n');
}

/**
 * 纯函数构建版本历史校样级行级对比模型。
 * 连续超过 `contextRadius * 2 + 2` 行的未改动上下文自动折叠为可展开的 `fold` 判别联合块。
 */
export function computeVersionDiff(oldRaw: string, newRaw: string, contextRadius = 3): VersionDiffModel {
  const parts = diffLines(oldRaw.replace(/\r\n/g, '\n'), newRaw.replace(/\r\n/g, '\n'));
  const rawLines: DiffLineItem[] = [];
  let oldNo = 1;
  let newNo = 1;
  let added = 0;
  let removed = 0;

  for (const part of parts) {
    const lines = splitCleanLines(part.value);
    for (const text of lines) {
      if (part.added) {
        added++;
        rawLines.push({ kind: 'line', op: 'add', oldNo: null, newNo: newNo++, text });
      } else if (part.removed) {
        removed++;
        rawLines.push({ kind: 'line', op: 'remove', oldNo: oldNo++, newNo: null, text });
      } else {
        rawLines.push({ kind: 'line', op: 'context', oldNo: oldNo++, newNo: newNo++, text });
      }
    }
  }

  if (added === 0 && removed === 0) {
    return { added: 0, removed: 0, identical: true, chunks: [] };
  }

  const chunks: DiffChunk[] = [];
  const minFoldLen = contextRadius * 2 + 2;
  let i = 0;

  while (i < rawLines.length) {
    if (rawLines[i].op !== 'context') {
      chunks.push(rawLines[i]);
      i++;
      continue;
    }

    let j = i;
    while (j < rawLines.length && rawLines[j].op === 'context') j++;
    const run = rawLines.slice(i, j);
    const atStart = i === 0;
    const atEnd = j === rawLines.length;

    if (run.length >= minFoldLen) {
      const leadKeep = atStart ? 0 : contextRadius;
      const tailKeep = atEnd ? 0 : contextRadius;
      const folded = run.slice(leadKeep, run.length - tailKeep);
      for (const line of run.slice(0, leadKeep)) chunks.push(line);
      if (folded.length > 0) {
        chunks.push({
          kind: 'fold',
          id: `fold-${i}-${j}`,
          count: folded.length,
          lines: folded,
        });
      }
      for (const line of run.slice(run.length - tailKeep)) chunks.push(line);
    } else {
      for (const line of run) chunks.push(line);
    }
    i = j;
  }

  return {
    added,
    removed,
    identical: false,
    chunks,
  };
}
