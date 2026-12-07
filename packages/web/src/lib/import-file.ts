import { DEFAULT_TOPIC, MAX_REPORT_BYTES } from '#shared';
import type { ImportRequest, ReportTopic } from '#shared';

const ACCEPTED_NAME = /\.(md|markdown|txt)$/i;
const DATE_PATTERN = /20\d{2}-\d{2}-\d{2}/;

export interface QueuedImportDraft extends ImportRequest {
  fileName: string;
  problem: string | null;
}

/** 选择文件时的即时检查；通过则返回 null。 */
export function fileProblem(file: { name: string; size: number }): string | null {
  if (file.size > MAX_REPORT_BYTES) return `文件超过 ${MAX_REPORT_BYTES / 1000} KB。`;
  if (!ACCEPTED_NAME.test(file.name)) return '请选择 .md、.markdown 或 .txt 文件。';
  return null;
}

/** 从文件名与开头 400 字符里猜出日期和主题，仅作为表单预填，提交前用户可修改。 */
export function guessMetadata(name: string, text: string): { date: string; topic: ReportTopic } {
  const head = `${name} ${text.slice(0, 400)}`;
  const date = head.match(DATE_PATTERN)?.[0] ?? '';
  const topic: ReportTopic = /安全专题/.test(`${name} ${text.slice(0, 160)}`) ? '安全专题' : DEFAULT_TOPIC;
  return { date, topic };
}

/** 构造批量导入队列项，保留文件名与即时校验结果（正文少于 100 字或缺少日期均标出提示）。 */
export function buildQueuedImportDraft(file: { name: string; size: number }, text: string): QueuedImportDraft {
  const baseProblem = fileProblem(file);
  const { date, topic } = guessMetadata(file.name, text);
  const problem =
    baseProblem ??
    (!date ? '未能识别日期（YYYY-MM-DD），请点击该项补充日期。' : text.trim().length < 100 ? '正文不足 100 字符。' : null);
  return {
    fileName: file.name,
    date,
    topic,
    raw: text,
    problem,
  };
}
