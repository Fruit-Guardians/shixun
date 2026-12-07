import { apiPaths } from '#shared';
import { handleApiRequest } from '../_host/api';

/** 站点根路径 /feed.xml：直接代理到 /api/feed/rss，保留全部筛选查询参数。 */
export const dynamic = 'force-dynamic';

export function GET(request: Request): Promise<Response> {
  const url = new URL(request.url);
  url.pathname = apiPaths.feedRss;
  return handleApiRequest(new Request(url, { method: 'GET', headers: request.headers }));
}
