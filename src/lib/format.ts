export function formatCop(value: number): string {
  return `$${Math.round(value).toLocaleString('es-CO')}`;
}

/** CSV separated by semicolons with a UTF-8 BOM so Excel (es-CO) opens columns correctly. */
export function downloadCsv(filename: string, rows: (string | number)[][]): void {
  const escape = (v: string | number) => {
    const s = String(v ?? '');
    return /[";\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const body = rows.map(r => r.map(escape).join(';')).join('\r\n');
  const blob = new Blob(['\uFEFF' + body], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/** Today's date in Colombia (America/Bogota) as YYYY-MM-DD. */
export function todayIso(): string {
  return bogotaDateKey();
}

/** Current date in Colombia (America/Bogota) as YYYY-MM-DD. */
export function bogotaDateKey(d: Date = new Date()): string {
  return d.toLocaleDateString('en-CA', { timeZone: 'America/Bogota', year: 'numeric', month: '2-digit', day: '2-digit' });
}
