import type { ApiErrorBody } from '#shared';

/** 所有 API 响应都带的头：不缓存（含登录态与同步状态）、禁止 MIME 嗅探。 */
export const SAFE_HEADERS: Readonly<Record<string, string>> = { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' };

/** 携带 HTTP 状态码的错误；message 会原样返回给调用方，请勿放入内部细节。 */
export class HttpError extends Error {
  override readonly name = 'HttpError';
  readonly status: number;
  readonly code?: string;
  readonly headers?: Readonly<Record<string, string>>;

  constructor(status: number, message: string, options: { code?: string; headers?: Readonly<Record<string, string>> } = {}) {
    super(message);
    this.status = status;
    this.code = options.code;
    this.headers = options.headers;
  }
}

export function json(body: unknown, init: { status?: number; headers?: Readonly<Record<string, string>> } = {}): Response {
  return Response.json(body, { status: init.status ?? 200, headers: { ...SAFE_HEADERS, ...init.headers } });
}

export function errorResponse(error: HttpError): Response {
  const body: ApiErrorBody = error.code ? { error: error.message, code: error.code } : { error: error.message };
  return json(body, { status: error.status, headers: error.headers });
}

export interface ReadBodyOptions {
  maxBytes: number;
  tooLarge: string;
  invalid: string;
  /** 允许空请求体（0 字节时返回 undefined）。 */
  allowEmpty?: boolean;
}

/** 按上限流式读取请求体字节，超出 maxBytes 立即取消流并抛 413，避免分块大包打爆内存。 */
async function readBytesCapped(request: Request, maxBytes: number, tooLarge: string): Promise<Uint8Array> {
  if (!request.body) return new Uint8Array(0);
  const reader = request.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > maxBytes) {
        await reader.cancel().catch(() => undefined);
        throw new HttpError(413, tooLarge);
      }
      chunks.push(value);
    }
  } finally {
    reader.releaseLock();
  }
  const merged = new Uint8Array(total);
  let offset = 0;
  for (const chunk of chunks) {
    merged.set(chunk, offset);
    offset += chunk.byteLength;
  }
  return merged;
}

/** 读取并解析 JSON 请求体，先看 Content-Length 再按上限流式读取实际字节数。 */
export async function readJsonBody(request: Request, options: ReadBodyOptions): Promise<unknown> {
  const declared = Number(request.headers.get('content-length') ?? 0);
  if (Number.isFinite(declared) && declared > options.maxBytes) throw new HttpError(413, options.tooLarge);

  const bytes = await readBytesCapped(request, options.maxBytes, options.tooLarge);
  if (bytes.length === 0 && options.allowEmpty) return undefined;
  try {
    return JSON.parse(new TextDecoder().decode(bytes));
  } catch {
    throw new HttpError(400, options.invalid);
  }
}
