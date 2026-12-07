import type { FeedItem, SavedFeedItem } from '#shared';
import { createLocalStore } from './storage.ts';

export type Density = 'grid' | 'list';

/** 卡片 / 列表布局。键名沿用旧版，用户已有的偏好不会丢。 */
export const densityStore = createLocalStore<Density>({
  key: 'shixun-layout',
  fallback: 'grid',
  decode: (raw) => (raw === 'list' ? 'list' : 'grid'),
  encode: (value) => value,
});

/** 稍后阅读的动态 id，仅保存在当前浏览器。 */
export const savedStore = createLocalStore<readonly string[]>({
  key: 'shixun-saved',
  fallback: [],
  decode: (raw) => {
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed.filter((id): id is string => typeof id === 'string') : [];
  },
  encode: (value) => JSON.stringify(value),
});

/** 稍后阅读的信源条目快照（最多保留 500 条），超过 30 天归档期仍可查看。 */
export const MAX_SAVED_FEEDS = 500;
export const savedFeedStore = createLocalStore<readonly SavedFeedItem[]>({
  key: 'shixun-saved-feed',
  fallback: [],
  decode: (raw) => {
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (item): item is SavedFeedItem =>
        Boolean(item) &&
        typeof item === 'object' &&
        typeof (item as SavedFeedItem).id === 'string' &&
        typeof (item as SavedFeedItem).title === 'string' &&
        typeof (item as SavedFeedItem).url === 'string',
    );
  },
  encode: (value) => JSON.stringify(value.slice(0, MAX_SAVED_FEEDS)),
});

/** 上次已读信源的时间戳（ISO），用于标出 NEW 增量条目。 */
export const feedVisitStore = createLocalStore<string | null>({
  key: 'shixun-feed-last-visit',
  fallback: null,
  decode: (raw) => (typeof raw === 'string' && !Number.isNaN(Date.parse(raw)) ? raw : null),
  encode: (value) => value ?? '',
});

export interface ChannelPrefs {
  pinned: readonly string[];
  muted: readonly string[];
}

const EMPTY_CHANNEL_PREFS: ChannelPrefs = { pinned: [], muted: [] };

/** 本机置顶与静音的频道列表，零后端成本定制阅读视角。 */
export const channelPrefsStore = createLocalStore<ChannelPrefs>({
  key: 'shixun-channel-prefs',
  fallback: EMPTY_CHANNEL_PREFS,
  decode: (raw) => {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return EMPTY_CHANNEL_PREFS;
    const obj = parsed as { pinned?: unknown; muted?: unknown };
    return {
      pinned: Array.isArray(obj.pinned) ? obj.pinned.filter((id): id is string => typeof id === 'string') : [],
      muted: Array.isArray(obj.muted) ? obj.muted.filter((id): id is string => typeof id === 'string') : [],
    };
  },
  encode: (value) => JSON.stringify(value),
});

export type ReaderFont = 'sans' | 'mono' | 'serif';
export type ReaderSize = 'sm' | 'md' | 'lg';

export interface ReaderPrefs {
  font: ReaderFont;
  size: ReaderSize;
}

const DEFAULT_READER_PREFS: ReaderPrefs = { font: 'sans', size: 'md' };

/** 日报阅读器专属排版偏好（字体：清晰阅读 / 极客等宽 / 经典衬线；字号：紧凑 / 标准 / 舒展）。 */
export const readerPrefsStore = createLocalStore<ReaderPrefs>({
  key: 'shixun-reader-prefs',
  fallback: DEFAULT_READER_PREFS,
  decode: (raw) => {
    const parsed: unknown = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object') return DEFAULT_READER_PREFS;
    const obj = parsed as { font?: unknown; size?: unknown };
    const font: ReaderFont = obj.font === 'mono' || obj.font === 'serif' ? obj.font : 'sans';
    const size: ReaderSize = obj.size === 'sm' || obj.size === 'lg' ? obj.size : 'md';
    return { font, size };
  },
  encode: (value) => JSON.stringify(value),
});

/* ───────────────────── 偏好原子变更动作 ───────────────────── */

export function toggleSavedStory(current: readonly string[], id: string): { added: boolean; persisted: boolean } {
  const added = !current.includes(id);
  const persisted = savedStore.set(added ? [...current, id] : current.filter((x) => x !== id));
  return { added, persisted };
}

export function toggleSavedFeedItem(
  current: readonly SavedFeedItem[],
  item: FeedItem,
): { added: boolean; persisted: boolean } {
  const exists = current.some((x) => x.id === item.id);
  const next: SavedFeedItem[] = exists
    ? current.filter((x) => x.id !== item.id)
    : [
        {
          id: item.id,
          source: item.source,
          channel: item.channel,
          channelName: item.channelName,
          title: item.title,
          url: item.url,
          discussionUrl: item.discussionUrl,
          summary: item.summary,
          severity: item.severity,
          tags: item.tags,
          publishedAt: item.publishedAt,
          savedAt: new Date().toISOString(),
        },
        ...current,
      ];
  return { added: !exists, persisted: savedFeedStore.set(next) };
}

export function removeSavedFeedItem(current: readonly SavedFeedItem[], id: string): void {
  savedFeedStore.set(current.filter((x) => x.id !== id));
}

export function markFeedVisited(latestPublishedAt?: string): void {
  feedVisitStore.set(latestPublishedAt ?? new Date().toISOString());
}

/** 置顶频道时自动解除静音，保证同一频道不会同时处于置顶与静音。 */
export function togglePinnedChannel(current: ChannelPrefs, channelId: string): { pinnedNow: boolean } {
  const wasPinned = current.pinned.includes(channelId);
  const pinned = wasPinned ? current.pinned.filter((id) => id !== channelId) : [...current.pinned, channelId];
  const muted = wasPinned ? current.muted : current.muted.filter((id) => id !== channelId);
  channelPrefsStore.set({ pinned, muted });
  return { pinnedNow: !wasPinned };
}

/** 静音频道时自动解除置顶。 */
export function toggleMutedChannel(current: ChannelPrefs, channelId: string): { mutedNow: boolean } {
  const wasMuted = current.muted.includes(channelId);
  const muted = wasMuted ? current.muted.filter((id) => id !== channelId) : [...current.muted, channelId];
  const pinned = wasMuted ? current.pinned : current.pinned.filter((id) => id !== channelId);
  channelPrefsStore.set({ pinned, muted });
  return { mutedNow: !wasMuted };
}

export function clearAllMutedChannels(current: ChannelPrefs): void {
  channelPrefsStore.set({ ...current, muted: [] });
}

export type BatchChannelAction = 'pin' | 'unpin' | 'mute' | 'unmute';

/** 批量置顶或静音频道（单次原子写入 localStorage，互斥关系与单项切换一致）。 */
export function batchUpdateChannelPrefs(
  current: ChannelPrefs,
  channelIds: readonly string[],
  action: BatchChannelAction,
): void {
  if (channelIds.length === 0) return;
  const pinned = new Set(current.pinned);
  const muted = new Set(current.muted);
  for (const id of channelIds) {
    if (action === 'pin') {
      pinned.add(id);
      muted.delete(id);
    } else if (action === 'unpin') {
      pinned.delete(id);
    } else if (action === 'mute') {
      muted.add(id);
      pinned.delete(id);
    } else {
      muted.delete(id);
    }
  }
  channelPrefsStore.set({ pinned: [...pinned], muted: [...muted] });
}
