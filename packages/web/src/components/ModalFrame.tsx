import type { ReactNode } from 'react';
import { Dialog, DialogContent } from '@/components/ui/dialog';

interface ModalFrameProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  children: ReactNode;
}

/** 对话框共用外壳（shadcn Dialog）：焦点管理、Esc 关闭与关闭按钮由 DialogContent 提供。 */
export default function ModalFrame({ open, onOpenChange, children }: ModalFrameProps) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto sm:max-w-xl" aria-describedby={undefined}>
        {children}
      </DialogContent>
    </Dialog>
  );
}
