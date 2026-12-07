import type { ReactNode } from 'react';
import { Dialog, DialogContent } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

interface ModalFrameProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  className?: string;
  children: ReactNode;
}

/** 对话框共用外壳（shadcn Dialog）：焦点管理、Esc 关闭与关闭按钮由 DialogContent 提供。 */
export default function ModalFrame({ open, onOpenChange, className, children }: ModalFrameProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className={cn('max-h-[90dvh] overflow-y-auto sm:max-w-xl', className)} aria-describedby={undefined}>
        {children}
      </DialogContent>
    </Dialog>
  );
}
