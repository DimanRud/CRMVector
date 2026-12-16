import { clsx, type ClassValue } from 'clsx';
import { format, parseISO } from 'date-fns';
import { ru } from 'date-fns/locale';
import { twMerge } from 'tailwind-merge';

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs));
}

export const DEMO_TODAY = '2026-10-13';

export function currentDateIso(): string {
  return format(new Date(), 'yyyy-MM-dd');
}

export function pad(n: number) {
  return String(n).padStart(2, '0');
}

export function fmt(value?: string | Date | null): string {
  if (!value) return '';
  const d = typeof value === 'string' ? parseISO(value.slice(0, 10)) : value;
  if (Number.isNaN(d.getTime())) return '';
  return `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`;
}

export function fmtShort(value?: string | Date | null): string {
  if (!value) return '';
  const d = typeof value === 'string' ? parseISO(value.slice(0, 10)) : value;
  return format(d, 'd MMM', { locale: ru });
}

export function fmtDateTime(value?: string | Date | null): string {
  if (!value) return '';
  const d = typeof value === 'string' ? new Date(value) : value;
  return `${fmt(d)}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function todayDate(): Date {
  return parseISO(DEMO_TODAY);
}

export function addDaysIso(isoDate: string, days: number): string {
  const d = parseISO(isoDate);
  d.setDate(d.getDate() + days);
  return format(d, 'yyyy-MM-dd');
}

export function plural(n: number, forms: [string, string, string]): string {
  const a = n % 10;
  const b = n % 100;
  return forms[a === 1 && b !== 11 ? 0 : a >= 2 && a <= 4 && (b < 12 || b > 14) ? 1 : 2];
}

export function initials(name: string): string {
  return name
    .split(' ')
    .map((x) => x[0] ?? '')
    .join('')
    .replace('.', '')
    .slice(0, 2)
    .toUpperCase();
}

export function money(n?: number | null): string {
  return `${Number(n ?? 0).toLocaleString('ru-RU')} ₽`;
}

export function escapeCsvCell(value: unknown): string {
  const raw = typeof value === 'object' && value !== null ? JSON.stringify(value) : String(value ?? '');
  return `"${raw.replace(/^[=+\-@]/, "'$&").replace(/"/g, '""')}"`;
}

export function serializeReport(data: unknown, formatType: 'json' | 'csv' | 'xml'): { content: string; mime: string } {
  if (formatType === 'json') {
    return { content: JSON.stringify(data, null, 2), mime: 'application/json' };
  }
  if (formatType === 'xml') {
    const escape = (s: unknown) =>
      String(s ?? '').replace(/[<>&"']/g, (c) => ({ '<': '&lt;', '>': '&gt;', '&': '&amp;', '"': '&quot;', "'": '&apos;' })[c]!);
    const encode = (key: string, value: unknown): string =>
      `<${key}>${
        Array.isArray(value)
          ? value.map((v) => encode('item', v)).join('')
          : value && typeof value === 'object'
            ? Object.entries(value)
                .map(([k, v]) => encode(k.replace(/[^a-zA-Z0-9_-]/g, '_'), v))
                .join('')
            : escape(value)
      }</${key}>`;
    return {
      content: `<?xml version="1.0" encoding="UTF-8"?>${encode('report', JSON.parse(JSON.stringify(data)))}`,
      mime: 'application/xml',
    };
  }
  const obj = data as Record<string, unknown>;
  const rows = Array.isArray(data)
    ? data
    : ((obj.projects as Record<string, unknown>[]) || (obj.kits as Record<string, unknown>[]) ||
      Object.entries(obj).map(([key, value]) => ({ key, value: JSON.stringify(value) })));
  const keys = [...new Set(rows.flatMap((r) => Object.keys(r as object)))];
  const content = `\ufeff${[keys.map(escapeCsvCell).join(';'), ...rows.map((r) => keys.map((k) => escapeCsvCell((r as Record<string, unknown>)[k])).join(';'))].join('\r\n')}`;
  return { content, mime: 'text/csv;charset=utf-8' };
}
