import { FEED_SEVERITIES } from '#shared';
import type { FeedItem, FeedSeverity } from '#shared';
import type { FeedFetch } from '../services/feed.ts';

const WEBHOOK_TIMEOUT_MS = 8_000;
const MAX_ALERT_ITEMS = 10;

function severityRank(severity: FeedSeverity | null): number {
  if (!severity) return 0;
  const idx = FEED_SEVERITIES.indexOf(severity);
  return idx < 0 ? 0 : FEED_SEVERITIES.length - idx;
}

export function parseMinSeverity(value: string | undefined): FeedSeverity {
  const lower = (value ?? '').trim().toLowerCase();
  return (FEED_SEVERITIES as readonly string[]).includes(lower) ? (lower as FeedSeverity) : 'critical';
}

export function parseWebhookKeywords(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((k) => k.trim().toLowerCase())
    .filter(Boolean);
}

/** 筛出应触发实时推送的新条目：CISA KEV 始终命中，高危漏洞达到阈值命中，或命中配置关键词。 */
export function selectAlertItems(items: readonly FeedItem[], config: { minSeverity: FeedSeverity; keywords: readonly string[] }): FeedItem[] {
  const minRank = severityRank(config.minSeverity);
  return items.filter((item) => {
    if (item.source === 'kev') return true;
    if (severityRank(item.severity) >= minRank) return true;
    if (config.keywords.length === 0) return false;
    const haystack = `${item.title}\n${item.summary}\n${item.tags.join(' ')}`.toLowerCase();
    return config.keywords.some((kw) => haystack.includes(kw));
  });
}

function isValidWebhookUrl(raw: string): boolean {
  try {
    const parsed = new URL(raw.trim());
    return parsed.protocol === 'https:';
  } catch {
    return false;
  }
}

/** 发送合并后的高危信号 Webhook（只接受 https://，8 秒超时，失败只记日志不抛错）。 */
export async function sendFeedWebhook(fetcher: FeedFetch, rawUrl: string | undefined, items: readonly FeedItem[], now: Date): Promise<boolean> {
  if (!rawUrl || items.length === 0 || !isValidWebhookUrl(rawUrl)) return false;
  const batch = items.slice(0, MAX_ALERT_ITEMS);
  const lines = [
    `[拾讯高危速递] 新增 ${items.length} 条高优先信号`,
    ...batch.map((item) => `• [${item.channelName}${item.severity ? `/${item.severity.toUpperCase()}` : ''}] ${item.title}\n  ${item.url}`),
  ];
  if (items.length > batch.length) lines.push(`…另有 ${items.length - batch.length} 条，请前往拾讯查看。`);

  try {
    const response = await fetcher(rawUrl.trim(), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'User-Agent': 'shixun-feed/1.0' },
      body: JSON.stringify({
        event: 'shixun.feed.alert',
        sentAt: now.toISOString(),
        count: items.length,
        text: lines.join('\n'),
        items: batch.map((item) => ({
          id: item.id,
          source: item.source,
          channel: item.channel,
          channelName: item.channelName,
          title: item.title,
          url: item.url,
          severity: item.severity,
          tags: item.tags,
          publishedAt: item.publishedAt,
        })),
      }),
      redirect: 'manual',
      signal: AbortSignal.timeout(WEBHOOK_TIMEOUT_MS),
    });
    await response.body?.cancel().catch(() => undefined);
    if (!response.ok) {
      console.error('feed webhook failed', response.status);
      return false;
    }
    return true;
  } catch (error) {
    console.error('feed webhook error', error);
    return false;
  }
}
