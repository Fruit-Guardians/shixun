import { apiPaths } from '#shared';
import type {
  ApiErrorBody,
  DeleteReportResponse,
  FeedChannelsResponse,
  FeedExportFormat,
  FeedRange,
  FeedRefreshResponse,
  FeedResponse,
  FeedSeverity,
  FeedSource,
  ImportRequest,
  IngestResult,
  ReportVersionsResponse,
  ReportsResponse,
  SearchResponse,
  SessionResponse,
  SetupCredentialResponse,
} from '#shared';

export interface FeedQueryOptions {
  source?: FeedSource | null;
  sources?: readonly FeedSource[] | null;
  channel?: string | null;
  severity?: FeedSeverity | null;
  range?: FeedRange | null;
  q?: string | null;
  cursor?: string | null;
  limit?: number;
}

function buildFeedSearchParams(options: FeedQueryOptions): URLSearchParams {
  const params = new URLSearchParams();
  if (options.source) params.set('source', options.source);
  else if (options.sources && options.sources.length > 0) params.set('sources', options.sources.join(','));
  if (options.channel) params.set('channel', options.channel);
  if (options.severity) params.set('severity', options.severity);
  if (options.range) params.set('range', options.range);
  if (options.q?.trim()) params.set('q', options.q.trim());
  if (options.cursor) params.set('cursor', options.cursor);
  if (options.limit) params.set('limit', String(options.limit));
  return params;
}

/** 后端返回的错误，或网络层失败（status = 0）。 message 可直接展示给用户。 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string | undefined;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
  }
}

export type Fetcher = (input: string, init?: RequestInit) => Promise<Response>;

const defaultFetcher: Fetcher = (input, init) => fetch(input, init);

/**
 * 前端访问后端的唯一入口。只通过 HTTP 与 `#shared` 里的契约通信，
 * 不依赖 API 的任何实现，换成独立域名的后端只需改 `baseUrl`。
 */
export function createApiClient(options: { baseUrl?: string; fetcher?: Fetcher } = {}) {
  const baseUrl = options.baseUrl ?? '';
  const fetcher = options.fetcher ?? defaultFetcher;

  /** 发请求；非 2xx 统一转成 ApiError（优先使用服务端给出的 JSON 错误信息）。 */
  async function send(path: string, init: RequestInit = {}): Promise<Response> {
    let response: Response;
    try {
      response = await fetcher(baseUrl + path, { cache: 'no-store', credentials: 'same-origin', ...init });
    } catch (error) {
      if (init.signal?.aborted) throw error;
      throw new ApiError('网络连接失败，请检查网络后重试。', 0, 'network');
    }
    if (!response.ok) {
      const failure = ((await response.json().catch(() => null)) ?? {}) as Partial<ApiErrorBody>;
      throw new ApiError(failure.error ?? `请求失败（${response.status}）。`, response.status, failure.code);
    }
    return response;
  }

  async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
    const response = await send(path, init);
    return (await response.json().catch(() => null)) as T;
  }

  const postJson = (path: string, payload: unknown): Promise<unknown> =>
    request(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(payload) });

  return {
    async listReports(): Promise<ReportsResponse> {
      const data = await request<Partial<ReportsResponse> | null>(apiPaths.reports);
      if (!data || !Array.isArray(data.reports)) throw new ApiError('归档返回格式异常。', 200, 'bad_response');
      return data as ReportsResponse;
    },
    /** 某一期的 Markdown 原文（列表里不含原文，阅读时按需读取）。 */
    async getReportText(id: string, signal?: AbortSignal): Promise<string> {
      const response = await send(apiPaths.report(id), { signal });
      return response.text();
    },
    /** 某个历史版本的 Markdown 原文（供版本校样对比按需读取）。 */
    async getVersionText(id: string, versionId: string, signal?: AbortSignal): Promise<string> {
      const response = await send(apiPaths.reportVersion(id, versionId), { signal });
      return response.text();
    },
    /** 在全部动态的标题与正文里搜索，返回命中的动态 id。 */
    async search(query: string, signal?: AbortSignal): Promise<SearchResponse> {
      const data = await request<Partial<SearchResponse>>(`${apiPaths.search}?${new URLSearchParams({ q: query })}`, { signal });
      if (!data || !Array.isArray(data.storyIds)) throw new ApiError('搜索返回格式异常。', 200, 'bad_response');
      return data as SearchResponse;
    },
    /** 当前访客是否登录、是否所有者；只决定界面显示哪些按钮。 */
    async getSession(signal?: AbortSignal): Promise<SessionResponse> {
      const data = await request<Partial<SessionResponse> | null>(apiPaths.session, { signal });
      if (!data || typeof data.owner !== 'boolean') throw new ApiError('身份返回格式异常。', 200, 'bad_response');
      return { signedIn: Boolean(data.signedIn), owner: data.owner, email: data.email ?? null, loginPath: data.loginPath ?? null, logoutPath: data.logoutPath ?? null };
    },
    /** 信源速递的一页（按发布时间倒序）；`cursor` 取上一页的 nextCursor。 */
    async getFeed(options: FeedQueryOptions = {}, signal?: AbortSignal): Promise<FeedResponse> {
      const query = buildFeedSearchParams(options).toString();
      const data = await request<Partial<FeedResponse> | null>(query ? `${apiPaths.feed}?${query}` : apiPaths.feed, { signal });
      if (!data || !Array.isArray(data.items) || !Array.isArray(data.channels)) throw new ApiError('信源返回格式异常。', 200, 'bad_response');
      return { items: data.items, channels: data.channels, nextCursor: data.nextCursor ?? null };
    },
    /** 信息源页面：全部频道的介绍、抓取频率与最近状态。 */
    async getFeedChannels(signal?: AbortSignal): Promise<FeedChannelsResponse> {
      const data = await request<Partial<FeedChannelsResponse> | null>(apiPaths.feedChannels, { signal });
      if (!data || !Array.isArray(data.channels)) throw new ApiError('信息源列表返回格式异常。', 200, 'bad_response');
      return { channels: data.channels };
    },
    /** 所有者立即抓取：不指定频道时按过期程度抓取一批，指定时只抓这一个。 */
    async refreshFeed(channel?: string): Promise<FeedRefreshResponse> {
      const data = (await postJson(apiPaths.feedRefresh, channel ? { channel } : {})) as Partial<FeedRefreshResponse> | null;
      if (!data || !Array.isArray(data.channels)) throw new ApiError('信源刷新返回格式异常。', 200, 'bad_response');
      return { channels: data.channels };
    },
    async importReport(input: ImportRequest): Promise<IngestResult> {
      const data = (await postJson(apiPaths.reports, input)) as Partial<IngestResult> | null;
      if (!data || typeof data.id !== 'string' || typeof data.status !== 'string') throw new ApiError('导入返回格式异常。', 200, 'bad_response');
      return data as IngestResult;
    },
    /** 当前版本与历史版本的元数据。 */
    async listVersions(id: string, signal?: AbortSignal): Promise<ReportVersionsResponse> {
      const data = await request<Partial<ReportVersionsResponse>>(apiPaths.reportVersions(id), { signal });
      if (!data || !data.current || !Array.isArray(data.versions)) throw new ApiError('版本历史返回格式异常。', 200, 'bad_response');
      return data as ReportVersionsResponse;
    },
    /** 所有者把某个历史版本恢复为当前版本（作为新版本写入）。 */
    async restoreVersion(id: string, versionId: string): Promise<IngestResult> {
      const data = (await postJson(apiPaths.restoreVersion(id, versionId), {})) as Partial<IngestResult> | null;
      if (!data || typeof data.id !== 'string' || typeof data.status !== 'string') throw new ApiError('恢复返回格式异常。', 200, 'bad_response');
      return data as IngestResult;
    },
    /** 所有者删除一期；当前版本仍保留在库内历史里。 */
    async deleteReport(id: string): Promise<DeleteReportResponse> {
      const data = await request<Partial<DeleteReportResponse> | null>(apiPaths.report(id), { method: 'DELETE' });
      if (!data || data.deleted !== true || typeof data.id !== 'string') throw new ApiError('删除返回格式异常。', 200, 'bad_response');
      return { id: data.id, deleted: true };
    },
    async setupCredential(): Promise<string> {
      const data = (await postJson(apiPaths.setupCredential, {})) as Partial<SetupCredentialResponse> | null;
      if (!data || typeof data !== 'object') throw new ApiError('凭证返回格式异常。', 200, 'bad_response');
      if (typeof data.token !== 'string' || !data.token) throw new ApiError('凭证尚未配置', 503, 'not_configured');
      return data.token;
    },
    /** 原文下载地址；用于 <a href>，不发请求。 */
    reportUrl: (id: string): string => baseUrl + apiPaths.report(id),
    /** 历史版本下载地址。 */
    versionUrl: (id: string, versionId: string): string => baseUrl + apiPaths.reportVersion(id, versionId),
    /** 信源导出地址（Markdown / JSON）。 */
    feedExportUrl: (options: Omit<FeedQueryOptions, 'cursor' | 'limit'> & { format?: FeedExportFormat; cluster?: boolean } = {}): string => {
      const params = buildFeedSearchParams(options);
      if (options.format) params.set('format', options.format);
      if (options.cluster === false) params.set('cluster', '0');
      const query = params.toString();
      return baseUrl + (query ? `${apiPaths.feedExport}?${query}` : apiPaths.feedExport);
    },
    /** RSS 2.0 订阅地址（同源时优先使用站点根路径 /feed.xml）。 */
    feedRssUrl: (options: Omit<FeedQueryOptions, 'cursor' | 'limit'> = {}): string => {
      const query = buildFeedSearchParams(options).toString();
      const path = baseUrl ? apiPaths.feedRss : apiPaths.feedXml;
      return baseUrl + (query ? `${path}?${query}` : path);
    },
  };
}

export type ApiClient = ReturnType<typeof createApiClient>;

export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof Error && error.message ? error.message : fallback;
}
