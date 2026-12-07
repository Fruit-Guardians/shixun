import { ChevronUp } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';

export function BackToTop({ show }: { show: boolean }) {
  return (
    <Button
      variant="outline"
      size="icon"
      className={cn(
        'fixed right-5 bottom-5 z-40 rounded-full shadow-md transition-all',
        show ? 'translate-y-0 opacity-100' : 'pointer-events-none translate-y-2 opacity-0',
      )}
      aria-label="回到顶部"
      aria-hidden={!show}
      tabIndex={show ? 0 : -1}
      onClick={() => scrollTo({ top: 0, behavior: 'smooth' })}
    >
      <ChevronUp className="size-4" />
    </Button>
  );
}
