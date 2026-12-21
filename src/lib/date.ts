export const iso = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const today = () => iso(new Date());
export const addDays = (date: string, n: number) => { const d = new Date(`${date}T12:00:00`); d.setDate(d.getDate() + n); return iso(d); };
export const diffDays = (a: string, b: string) => Math.round((new Date(`${a}T12:00:00`).getTime() - new Date(`${b}T12:00:00`).getTime()) / 86400000);
export const fmtDate = (date: string, opts: Intl.DateTimeFormatOptions = { day: '2-digit', month: 'short' }) => new Intl.DateTimeFormat('fr-FR', opts).format(new Date(`${date}T12:00:00`));
export const nowTime = () => new Date().toTimeString().slice(0, 5);
export const money = (n: number) => `${n < 0 ? '−' : ''}${Math.abs(Math.round(n)).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} F`;
export const num = (n: number, digits = 0) => n.toLocaleString('fr-FR', { maximumFractionDigits: digits });
export const uid = (prefix: string) => `${prefix}-${Math.random().toString(36).slice(2, 9)}`;
