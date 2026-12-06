const pad = (n) => String(n).padStart(2, '0');
export const toDateString = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = () => toDateString(new Date());

export function daysAgo(days) {
  const d = new Date();
  d.setDate(d.getDate() - days);
  return toDateString(d);
}

export const formatDate = (value, options = { day: '2-digit', month: 'short', year: 'numeric' }) =>
  value ? new Date(`${value}T00:00:00`).toLocaleDateString('en-IN', options) : '—';

export const formatTime = (value) => (value ? value.slice(0, 5) : '—');

export const STATUS_LABELS = { present: 'Present', absent: 'Absent', half_day: 'Half Day', leave: 'Leave' };

export function downloadCsv(filename, headers, rows) {
  const escape = (value) => {
    let text = String(value ?? '');
    if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`; // stop spreadsheet formula injection
    return `"${text.replace(/"/g, '""')}"`;
  };
  const csv = [headers, ...rows].map((row) => row.map(escape).join(',')).join('\r\n');
  const url = URL.createObjectURL(new Blob(['﻿', csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
