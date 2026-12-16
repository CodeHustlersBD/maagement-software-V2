import { Timestamp } from 'firebase/firestore';

export function formatCurrency(amount: number | undefined | null, currency = 'BDT'): string {
  const num = Number(amount || 0);
  if (currency === 'BDT') {
    return `৳${num.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;
  }
  return `${currency} ${num.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
}

export function getTodayInTimezone(timezone = 'Asia/Dhaka'): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-CA', {
      timeZone: timezone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
    });
    return formatter.format(new Date());
  } catch {
    return new Date().toISOString().slice(0, 10);
  }
}

export function getNowTimeInTimezone(timezone = 'Asia/Dhaka'): string {
  try {
    const formatter = new Intl.DateTimeFormat('en-GB', {
      timeZone: timezone,
      hour: '2-digit',
      minute: '2-digit',
      hour12: false,
    });
    return formatter.format(new Date());
  } catch {
    return new Date().toTimeString().slice(0, 5);
  }
}

export function formatTimestamp(value: unknown, timezone = 'Asia/Dhaka'): string {
  if (!value) return '—';
  let date: Date | null = null;
  if (value instanceof Timestamp) {
    date = value.toDate();
  } else if (typeof value === 'object' && value !== null && 'seconds' in value) {
    date = new Date(Number((value as { seconds: number }).seconds) * 1000);
  } else if (typeof value === 'string') {
    date = new Date(value);
  }
  if (!date || Number.isNaN(date.getTime())) return String(value);
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: timezone,
      year: 'numeric',
      month: 'short',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toISOString();
  }
}

export function safeUrl(url: string | undefined): string | null {
  if (!url) return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  const withProto = /^https?:\/\//i.test(trimmed) ? trimmed : `https://${trimmed}`;
  try {
    const parsed = new URL(withProto);
    if (parsed.protocol === 'http:' || parsed.protocol === 'https:') {
      return parsed.toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function exportToCsv(filename: string, headers: string[], rows: (string | number | boolean | undefined | null)[][]) {
  const escape = (cell: string | number | boolean | undefined | null) => {
    const str = cell === null || cell === undefined ? '' : String(cell);
    if (str.includes(',') || str.includes('"') || str.includes('\n')) {
      return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
  };
  const csvContent = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export async function copyText(text: string): Promise<boolean> {
  try {
    await navigator.clipboard.writeText(text);
    return true;
  } catch {
    return false;
  }
}

export function playAlarmChime() {
  try {
    const AudioCtx = window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    if (!AudioCtx) return;
    const ctx = new AudioCtx();
    const notes = [587.33, 783.99, 1046.5];
    notes.forEach((freq, idx) => {
      const osc = ctx.createOscillator();
      const gain = ctx.createGain();
      osc.type = 'sine';
      osc.frequency.value = freq;
      gain.gain.setValueAtTime(0.001, ctx.currentTime + idx * 0.14);
      gain.gain.exponentialRampToValueAtTime(0.18, ctx.currentTime + idx * 0.14 + 0.03);
      gain.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + idx * 0.14 + 0.35);
      osc.connect(gain);
      gain.connect(ctx.destination);
      osc.start(ctx.currentTime + idx * 0.14);
      osc.stop(ctx.currentTime + idx * 0.14 + 0.36);
    });
  } catch {
    // Ignore audio context autoplay restrictions silently
  }
}

export function statusColorClasses(status: string): string {
  const s = status.toLowerCase();
  if (s.includes('completed') || s.includes('delivered') || s.includes('paid') && !s.includes('unpaid') && !s.includes('partially') || s.includes('approved') || s === 'active') {
    return 'text-emerald-700 dark:text-emerald-400';
  }
  if (s.includes('overdue') || s.includes('rejected') || s.includes('cancelled') || s.includes('unpaid') || s === 'urgent' || s === 'high') {
    return 'text-rose-700 dark:text-rose-400';
  }
  if (s.includes('progress') || s.includes('review') || s.includes('partially') || s.includes('sent') || s.includes('snoozed') || s.includes('revision') || s.includes('hold')) {
    return 'text-amber-700 dark:text-amber-400';
  }
  return 'text-slate-600 dark:text-slate-400';
}
