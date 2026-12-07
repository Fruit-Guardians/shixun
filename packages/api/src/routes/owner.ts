import type { SyncState } from '#shared';
import { isOwner, isSameOrigin, loginHint, usesAccess } from '../auth.ts';
import type { PlatformUser } from '../auth.ts';
import { HttpError } from '../http.ts';
import type { RequestContext } from '../router.ts';

/** 当前调用方是否所有者（不抛错、不检查来源），用于决定返回内容的详略。 */
export async function isCallerOwner({ env, caller }: RequestContext): Promise<boolean> {
  const { user, access } = await caller();
  return user !== null && isOwner(user, env.OWNER_EMAILS, access);
}

/** Cloudflare Access 部署下站点公开：同步失败明细（Drive 文件 ID、文件名、原因）只返回给所有者，访客只看到计数。 */
export async function redactSyncForCaller(context: RequestContext, sync: SyncState): Promise<SyncState> {
  if (usesAccess(context.env) && sync.failures.length > 0 && !(await isCallerOwner(context))) {
    return { ...sync, failures: [] };
  }
  return sync;
}

/**
 * 只允许站点所有者在本站页面里发起的操作：必须同源（防 CSRF）、已登录，
 * 配置了 OWNER_EMAILS 时还要在名单内（Access 模式下必须配置）。`denied` 是不在名单内时的提示。
 */
export async function requireOwner({ request, env, caller }: RequestContext, denied: string): Promise<PlatformUser> {
  if (!isSameOrigin(request, { allowMissing: false })) throw new HttpError(403, '请求来源不匹配。');
  const { user, access } = await caller();
  if (!user) throw new HttpError(401, access ? loginHint(true, '操作') : '请先登录站点。');
  if (!isOwner(user, env.OWNER_EMAILS, access)) throw new HttpError(403, denied, { code: 'not_owner' });
  return user;
}
