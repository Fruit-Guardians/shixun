import { apiPaths } from '#shared';
import type { ApiErrorBody, FeedResponse, ReportsResponse } from '#shared';
import { App } from '#web';
import { callApi } from './_host/api';

export const dynamic = 'force-dynamic';

/** 首屏数据：进程内并行预取，失败时将可读错误交给客户端展示并允许重试。 */
async function preloadJson<T>(path: string, fallbackError: string): Promise<{ data: T | null; error: string | null }> {
  try {
    const response = await callApi(path);
    const body: unknown = await response.json();
    if (!response.ok) return { data: null, error: (body as ApiErrorBody).error };
    return { data: body as T, error: null };
  } catch {
    return { data: null, error: fallbackError };
  }
}

export default async function Page() {
  const [initial, initialFeed] = await Promise.all([
    preloadJson<ReportsResponse>(apiPaths.reports, '归档暂时读取失败，请稍后刷新。'),
    preloadJson<FeedResponse>(apiPaths.feed, '信源暂时读取失败，请稍后刷新。'),
  ]);
  return <App initial={initial} initialFeed={initialFeed} />;
}
