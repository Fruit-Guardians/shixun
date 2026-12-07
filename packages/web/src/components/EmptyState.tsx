import { Inbox } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card } from '@/components/ui/card';
import { Skeleton } from '@/components/ui/skeleton';

export function EmptyResults({ saved, emptySaved = false, onReset }: { saved: boolean; emptySaved?: boolean; onReset: () => void }) {
  return (
    <div className="layer-well mt-4 flex flex-col items-center gap-3 rounded-[20px] px-6 py-14 text-center">
      <div className="surface surface-outline flex size-10 items-center justify-center rounded-full text-muted-foreground">
        <Inbox className="size-4.5" />
      </div>
      <div className="space-y-1">
        <h2 className="text-base font-semibold text-foreground">{saved ? '还没有保存的内容' : '没有找到匹配的内容'}</h2>
        <p className="mx-auto max-w-md text-xs leading-relaxed text-muted-foreground">
          {saved ? '点击条目的收藏按钮，留到稍后再读。' : '试试其他关键词、领域或日报；空缺不会用生成内容补齐。'}
        </p>
      </div>
      <Button variant="outline" size="sm" onClick={onReset}>
        {emptySaved ? '去发现信号看看' : '查看全部'}
      </Button>
    </div>
  );
}

export function FeedSkeleton() {
  return (
    <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-3" role="status" aria-label="正在读取信源…">
      {Array.from({ length: 6 }, (_, i) => (
        <Card className="gap-3 p-4" key={i}>
          <div className="flex items-center justify-between gap-2">
            <Skeleton className="h-3.5 w-24 rounded-full" />
            <Skeleton className="h-3 w-12 rounded-full" />
          </div>
          <Skeleton className="h-4 w-11/12" />
          <Skeleton className="h-4 w-3/4" />
          <Skeleton className="h-3.5 w-full" />
          <div className="flex items-center gap-2 pt-1">
            <Skeleton className="h-4 w-14 rounded-md" />
            <Skeleton className="h-4 w-16 rounded-md" />
            <Skeleton className="ml-auto h-3.5 w-12" />
          </div>
        </Card>
      ))}
    </div>
  );
}

export function ArchiveSkeleton() {
  return (
    <div className="mt-4 space-y-3" role="status" aria-label="正在载入归档…">
      {Array.from({ length: 4 }, (_, i) => (
        <Card className="p-5" key={i}>
          <div className="space-y-2.5">
            <Skeleton className="h-3.5 w-32" />
            <Skeleton className="h-5 w-2/3" />
            <Skeleton className="h-3.5 w-5/6" />
          </div>
        </Card>
      ))}
    </div>
  );
}

export function ReaderSkeleton() {
  return (
    <div className="space-y-3 py-2" role="status" aria-label="正在载入原文…">
      <Skeleton className="h-7 w-3/4" />
      <Skeleton className="h-4 w-full" />
      <Skeleton className="h-4 w-11/12" />
      <Skeleton className="h-4 w-4/5" />
      <Skeleton className="mt-4 h-4 w-10/12" />
      <Skeleton className="h-4 w-3/4" />
    </div>
  );
}

export function LoadingState() {
  return <ArchiveSkeleton />;
}
