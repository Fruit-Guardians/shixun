import type { FeedItem } from '#shared';

export interface ReaderFeedLookup {
  byUrl: ReadonlyMap<string, FeedItem>;
  byIdentifier: ReadonlyMap<string, readonly FeedItem[]>;
}

export const EMPTY_READER_LOOKUP: ReaderFeedLookup = {
  byUrl: new Map(),
  byIdentifier: new Map(),
};

export function normalizeLookupUrl(rawUrl: string): string {
  try {
    const u = new URL(rawUrl);
    u.hash = '';
    for (const key of [...u.searchParams.keys()]) {
      if (key.toLowerCase().startsWith('utm_')) u.searchParams.delete(key);
    }
    const normalized = u.toString();
    return normalized.endsWith('/') ? normalized.slice(0, -1) : normalized;
  } catch {
    return rawUrl.trim();
  }
}

const ID_PATTERN = /\b(?:CVE-\d{4}-\d{4,7}|GHSA-[a-z0-9]{4}-[a-z0-9]{4}-[a-z0-9]{4})\b/gi;

export function buildReaderFeedLookup(items: readonly FeedItem[]): ReaderFeedLookup {
  if (items.length === 0) return EMPTY_READER_LOOKUP;
  const byUrl = new Map<string, FeedItem>();
  const byIdentifier = new Map<string, FeedItem[]>();

  for (const item of items) {
    const primary = normalizeLookupUrl(item.url);
    if (primary && !byUrl.has(primary)) byUrl.set(primary, item);
    if (item.discussionUrl) {
      const disc = normalizeLookupUrl(item.discussionUrl);
      if (disc && !byUrl.has(disc)) byUrl.set(disc, item);
    }

    const haystack = `${item.title} ${item.tags.join(' ')} ${item.summary}`;
    const matched = new Set((haystack.match(ID_PATTERN) ?? []).map((m) => m.toUpperCase()));
    for (const code of matched) {
      const list = byIdentifier.get(code);
      if (list) {
        if (list.length < 4) list.push(item);
      } else {
        byIdentifier.set(code, [item]);
      }
    }
  }

  return { byUrl, byIdentifier };
}
