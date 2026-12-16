import { Check, Info, Lock, X } from 'lucide-react';
import { useUi } from '@/stores/ui';
import { cn } from '@/lib/utils';

export function Toasts() {
  const { toasts, dismissToast } = useUi();
  return (
    <div className="fixed top-4 right-4 z-[70] flex flex-col gap-2 pointer-events-none max-sm:left-4" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="pointer-events-auto w-[21.25rem] max-sm:w-full rounded-xl border border-line bg-surface shadow-pop p-3 flex items-start gap-3 animate-toast">
          <span className={cn('grid place-items-center w-8 h-8 rounded-full shrink-0 text-surface', t.tone === 'ok' || !t.tone ? 'bg-ok' : 'bg-ink')}>
            {t.tone === 'bad' ? <Lock className="w-4 h-4" /> : t.tone === 'info' ? <Info className="w-4 h-4" /> : <Check className="w-4 h-4" />}
          </span>
          <div className="min-w-0 flex-1 pt-0.5">
            <div className={cn('font-semibold', (!t.tone || t.tone === 'ok') && 'text-ok')}>{t.title}</div>
            {t.sub && <div className="mt-0.5 text-ink-3 truncate">{t.sub}</div>}
            {t.action && (
              <a href={t.action.href} onClick={() => dismissToast(t.id)} className="mt-1.5 inline-flex items-center gap-1 font-medium hover:text-accent-ink">
                {t.action.label} →
              </a>
            )}
          </div>
          <button className="btn btn-icon btn-ghost w-7 h-7 -mr-1 -mt-1" onClick={() => dismissToast(t.id)} aria-label="Закрыть уведомление">
            <X className="w-4 h-4" />
          </button>
        </div>
      ))}
    </div>
  );
}
