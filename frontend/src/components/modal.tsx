import type { FormEvent, ReactNode } from 'react';
import { useState } from 'react';
import * as Dialog from '@radix-ui/react-dialog';
import { Loader2, Lock, X } from 'lucide-react';
import { useUi } from '@/stores/ui';
import { Button } from './ui';
import { cn } from '@/lib/utils';

export function Modal({
  title,
  subtitle,
  children,
  onSubmit,
  submitLabel = 'Сохранить',
  note = 'Изменения сохраняются в журнале',
  width = 'sm:max-w-[40rem]',
  hideFooter = false,
}: {
  title: ReactNode;
  subtitle?: ReactNode;
  children: ReactNode;
  onSubmit?: (form: HTMLFormElement) => Promise<void> | void;
  submitLabel?: string;
  note?: string;
  width?: string;
  hideFooter?: boolean;
}) {
  const closeModal = useUi((s) => s.closeModal);
  const toast = useUi((s) => s.toast);
  const [busy, setBusy] = useState(false);

  const handleSubmit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const form = e.currentTarget;
    if (!form.reportValidity() || busy) return;
    if (!onSubmit) {
      closeModal();
      return;
    }
    setBusy(true);
    try {
      await onSubmit(form);
    } catch (err) {
      toast({ title: 'Не удалось сохранить', sub: (err as Error).message, tone: 'bad' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Dialog.Root open onOpenChange={(open) => !open && closeModal()}>
      <Dialog.Portal>
        <Dialog.Overlay className="fixed inset-0 z-50 bg-ink/35 animate-fade-in" />
        <Dialog.Content
          className={cn(
            'fixed z-50 inset-x-0 bottom-0 sm:inset-auto sm:left-1/2 sm:top-1/2 sm:-translate-x-1/2 sm:-translate-y-1/2 w-full max-h-[92dvh] flex flex-col rounded-t-2xl sm:rounded-2xl bg-surface border border-line shadow-pop animate-pop',
            width,
          )}
        >
          <form className="flex flex-col min-h-0 overflow-hidden" onSubmit={handleSubmit}>
            <div className="shrink-0 flex items-start justify-between gap-4 px-6 max-sm:px-4 pt-5 pb-4 border-b border-line">
              <div>
                <Dialog.Title className="text-[1.0625rem] leading-6 font-semibold tracking-[-0.01em]">{title}</Dialog.Title>
                {subtitle && <Dialog.Description className="mt-0.5 text-ink-3">{subtitle}</Dialog.Description>}
              </div>
              <Dialog.Close asChild>
                <Button variant="icon-ghost" className="-mr-2 -mt-1" aria-label="Закрыть">
                  <X className="w-4 h-4" />
                </Button>
              </Dialog.Close>
            </div>
            <div className="px-6 max-sm:px-4 py-5 overflow-y-auto min-h-0 flex flex-col gap-4">{children}</div>
            {!hideFooter && (
              <div className="shrink-0 flex flex-wrap items-center gap-2 px-6 max-sm:px-4 py-3.5 border-t border-line bg-sunken sm:rounded-b-2xl">
                <span className="mr-auto flex items-center gap-1.5 text-[0.75rem] text-ink-3">
                  <Lock className="w-3.5 h-3.5" />
                  {note}
                </span>
                <Dialog.Close asChild>
                  <Button>Отмена</Button>
                </Dialog.Close>
                <Button type="submit" variant="dark" className="min-w-[8.75rem]" disabled={busy}>
                  {busy && <Loader2 className="w-4 h-4 animate-spin" />}
                  {busy ? 'Сохраняем…' : submitLabel}
                </Button>
              </div>
            )}
          </form>
        </Dialog.Content>
      </Dialog.Portal>
    </Dialog.Root>
  );
}
