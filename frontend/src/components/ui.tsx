import type { ButtonHTMLAttributes, InputHTMLAttributes, ReactNode, SelectHTMLAttributes, TextareaHTMLAttributes } from 'react';
import { Search } from 'lucide-react';
import { CL_STATUS, GENDER, PAV } from '@/mocks/seed';
import { cn, fmtShort } from '@/lib/utils';
import type { ClientStatus } from '@/types/domain';

export type Tone = 'ok' | 'warn' | 'bad' | 'info' | 'gray' | 'accent';

const TONE_CLASSES: Record<Tone, string> = {
  ok: 'bg-ok-soft text-ok',
  warn: 'bg-warn-soft text-warn',
  bad: 'bg-bad-soft text-bad',
  info: 'bg-info-soft text-info',
  gray: 'bg-canvas text-ink-2',
  accent: 'bg-accent-soft text-accent-ink',
};

export function Button({
  variant,
  className,
  type = 'button',
  ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'dark' | 'ghost' | 'icon' | 'icon-ghost' }) {
  return (
    <button
      type={type}
      className={cn(
        'btn',
        variant === 'dark' && 'btn-dark',
        variant === 'ghost' && 'btn-ghost',
        variant === 'icon' && 'btn-icon',
        variant === 'icon-ghost' && 'btn-icon btn-ghost',
        className,
      )}
      {...props}
    />
  );
}

export function Input({ className, ...props }: InputHTMLAttributes<HTMLInputElement>) {
  return <input className={cn('inp', className)} {...props} />;
}

export function Textarea({ className, ...props }: TextareaHTMLAttributes<HTMLTextAreaElement>) {
  return <textarea className={cn('inp', className)} {...props} />;
}

export function Select({ className, children, ...props }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <div className={cn('select', className)}>
      <select className="inp" {...props}>
        {children}
      </select>
    </div>
  );
}

export function Field({
  id,
  label,
  optional,
  help,
  error,
  children,
  className,
}: {
  id: string;
  label: ReactNode;
  optional?: boolean;
  help?: string;
  error?: string;
  children: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('fld', error && 'is-invalid', className)} data-f={id} data-error={error || undefined}>
      <label htmlFor={id} className="lbl">
        {label}
        {optional && <span className="opt">необязательно</span>}
      </label>
      {children}
      {help && <p className="mt-1.5 text-[0.75rem] text-ink-3">{help}</p>}
      {error && (
        <span className="sr-only" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}

export function Section({
  title,
  right,
  children,
  className,
}: {
  title: ReactNode;
  right?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('section', className)}>
      <header className="section-head">
        <h2 className="font-semibold">{title}</h2>
        {right}
      </header>
      {children}
    </section>
  );
}

export function Pill({ label, tone = 'gray', dot = true, className }: { label: ReactNode; tone?: Tone; dot?: boolean; className?: string }) {
  return (
    <span className={cn('pill', TONE_CLASSES[tone], className)}>
      {dot && <i className="dot" />}
      {label}
    </span>
  );
}

export function StatusPill({ status }: { status: ClientStatus }) {
  const [label, tone] = CL_STATUS[status] ?? CL_STATUS.active!;
  return <Pill label={label} tone={tone as Tone} />;
}

export function ProjectChip({ code, name, color }: { code: string; name: string; color: string }) {
  return (
    <span data-project={code} className="inline-flex items-center gap-1.5 h-[1.375rem] px-2 rounded-md border border-line bg-surface text-[0.75rem] text-ink-2 whitespace-nowrap">
      <i className="w-1.5 h-1.5 rounded-full" style={{ background: color }} />
      {name}
    </span>
  );
}

export function EmptyState({ title, text, cta }: { title: string; text: string; cta?: ReactNode }) {
  return (
    <div className="flex flex-col items-center text-center gap-1.5 py-12 px-6">
      <div className="grid place-items-center w-10 h-10 rounded-full bg-canvas text-ink-3 mb-1">
        <Search className="w-4 h-4" />
      </div>
      <b className="text-[0.875rem] font-semibold">{title}</b>
      <p className="text-ink-3 max-w-[44ch]">{text}</p>
      {cta && <div className="mt-3 flex gap-2 justify-center">{cta}</div>}
    </div>
  );
}

export function PageHead({ title, count, actions }: { title: ReactNode; count?: number; actions?: ReactNode }) {
  return (
    <div className="flex items-center gap-3 min-h-16 px-6 max-sm:px-4 py-3 border-b border-line">
      <h1 className="text-[1.375rem] font-semibold tracking-[-0.02em] leading-none min-w-0 truncate">
        {title}
        {count != null && <span className="text-ink-3/60 tabular-nums"> {count}</span>}
      </h1>
      {actions && <div className="ml-auto flex flex-wrap items-center justify-end gap-2">{actions}</div>}
    </div>
  );
}

export function Timeline({ from, to, today }: { from: string; to: string; today: string }) {
  const start = new Date(from).getTime();
  const end = new Date(to).getTime();
  const now = new Date(today).getTime();
  const span = Math.max(86400000, end - start);
  const p = Math.max(0.02, Math.min(1, (now - start) / span));
  const over = now > end;
  return (
    <div>
      <div className="flex justify-between text-[0.75rem] text-ink-3 tabular-nums">
        <span>{fmtShort(from)}</span>
        <span className={over ? 'text-bad font-medium' : ''}>
          {over ? 'План ' : ''}
          {fmtShort(to)}
        </span>
      </div>
      <div className="relative mt-2 h-3">
        <div className="absolute inset-x-1.5 top-1/2 h-px bg-line-strong" />
        <div
          className={cn('absolute left-1.5 right-1.5 top-[0.3125rem] h-[0.125rem] origin-left rounded-full animate-grow', over ? 'bg-bad' : 'bg-ink')}
          style={{ transform: `scaleX(${p})` }}
        />
        <i className="absolute left-0 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 border-ink bg-surface" />
        <i className={cn('absolute right-0 top-1/2 -translate-y-1/2 w-3 h-3 rounded-full border-2 bg-surface', over ? 'border-bad' : 'border-line-strong')} />
      </div>
    </div>
  );
}

export function Segmented<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
  ariaLabel: string;
}) {
  return (
    <div className="seg" role="group" aria-label={ariaLabel}>
      {options.map((opt) => (
        <button key={opt.value} type="button" aria-pressed={value === opt.value} onClick={() => onChange(opt.value)}>
          {opt.label}
        </button>
      ))}
    </div>
  );
}

export function GridMetrics({ items }: { items: [string, ReactNode][] }) {
  return (
    <div className="grid grid-cols-2 lg:grid-cols-4 gap-px border border-line rounded-xl overflow-hidden bg-line mb-5">
      {items.map(([label, value]) => (
        <div key={label} className="bg-surface p-4">
          <div className="text-ink-3 text-[0.75rem]">{label}</div>
          <div className="text-[1.375rem] font-semibold mt-2 tabular-nums">{value}</div>
        </div>
      ))}
    </div>
  );
}

export function WrapTable({ children }: { children: ReactNode }) {
  return (
    <div className="rounded-xl border border-line overflow-hidden">
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">{children}</table>
      </div>
    </div>
  );
}

export function demographics(c: { gender?: string | null; age?: number | null }) {
  return [c.gender ? GENDER[c.gender] : '', c.age != null ? c.age : ''].filter((v) => v !== '').join(', ');
}

export function pavLabel(value?: string) {
  return value ? (PAV[value] ?? value) : '';
}
