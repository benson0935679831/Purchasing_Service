import { type Item, type Payment, type Person, type Trip } from './db';

export interface CurrencyDef {
  code: string;
  label: string;
  symbol: string;
  defaultRate: number; // 僅供預填，使用者可修改
}

export const CURRENCIES: CurrencyDef[] = [
  { code: 'JPY', label: '日圓', symbol: '¥', defaultRate: 0.21 },
  { code: 'KRW', label: '韓元', symbol: '₩', defaultRate: 0.023 },
  { code: 'USD', label: '美元', symbol: 'US$', defaultRate: 32 },
  { code: 'EUR', label: '歐元', symbol: '€', defaultRate: 35 },
  { code: 'GBP', label: '英鎊', symbol: '£', defaultRate: 41 },
  { code: 'THB', label: '泰銖', symbol: '฿', defaultRate: 0.95 },
  { code: 'HKD', label: '港幣', symbol: 'HK$', defaultRate: 4.1 },
  { code: 'CNY', label: '人民幣', symbol: 'CN¥', defaultRate: 4.5 },
  { code: 'SGD', label: '新加坡幣', symbol: 'S$', defaultRate: 24 },
  { code: 'MYR', label: '馬幣', symbol: 'RM', defaultRate: 7 },
  { code: 'VND', label: '越南盾', symbol: '₫', defaultRate: 0.0013 },
  { code: 'AUD', label: '澳幣', symbol: 'A$', defaultRate: 21 },
  { code: 'TWD', label: '台幣', symbol: 'NT$', defaultRate: 1 }
];

export function currencyOf(code: string): CurrencyDef {
  return CURRENCIES.find((c) => c.code === code) ?? { code, label: code, symbol: code + ' ', defaultRate: 1 };
}

export function fmt(n: number, digits = 0): string {
  return n.toLocaleString('en-US', { maximumFractionDigits: digits, minimumFractionDigits: 0 });
}

/** 把價格字串轉數字，允許逗號 */
export function parseAmount(s: string): number {
  const v = parseFloat(String(s).replace(/,/g, ''));
  return Number.isFinite(v) ? v : NaN;
}

/** 總價（單價 × 數量），以記錄時的幣別計 */
export function itemTotal(item: Item): number {
  return (item.unitPrice ?? 0) * item.qty;
}

export function itemTwd(item: Item, trip: Trip): number {
  if (!item.done) return 0;
  return item.priceCurrency === 'TWD' ? itemTotal(item) : itemTotal(item) * trip.rate;
}

export function totalLabel(item: Item, trip: Trip): string {
  if (item.unitPrice == null) return '';
  if (item.priceCurrency === 'TWD') return 'NT$ ' + fmt(itemTotal(item));
  return currencyOf(trip.currency).symbol + fmt(itemTotal(item), 2);
}

/** 例如「單價 ¥500 ×2」 */
export function unitLabel(item: Item, trip: Trip): string {
  if (item.unitPrice == null) return '';
  const symbol = item.priceCurrency === 'TWD' ? 'NT$ ' : currencyOf(trip.currency).symbol;
  return `單價 ${symbol}${fmt(item.unitPrice, 2)} ×${item.qty}`;
}

export function shortDate(d: string): string {
  if (!d) return '';
  const [, m, day] = d.split('-');
  return `${Number(m)}/${Number(day)}`;
}

export function dateRange(trip: Trip): string {
  if (!trip.startDate) return '';
  const y = trip.startDate.slice(0, 4);
  const endShort = trip.endDate ? shortDate(trip.endDate) : '';
  return `${y}/${shortDate(trip.startDate)}${endShort ? ' – ' + endShort : ''}`;
}

/** 時間戳記轉成 2026/1/5 09:30 */
export function dateTime(ms: number): string {
  const d = new Date(ms);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}/${d.getMonth() + 1}/${d.getDate()} ${p(d.getHours())}:${p(d.getMinutes())}`;
}

export function daysUntil(d: string): number {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const t = new Date(d + 'T00:00:00');
  return Math.round((t.getTime() - today.getTime()) / 86400000);
}

export function todayStr(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const p = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// ---------- 圖片 ----------

/** 縮小並轉成 JPEG，避免把手機原圖（好幾 MB）整張存下來 */
export async function compressImage(file: Blob, maxSide = 1280, quality = 0.82): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('無法讀取這張圖片'));
      el.src = url;
    });
    const scale = Math.min(1, maxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const w = Math.max(1, Math.round(img.naturalWidth * scale));
    const h = Math.max(1, Math.round(img.naturalHeight * scale));
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, w, h);
    ctx.drawImage(img, 0, 0, w, h);
    const out = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, 'image/jpeg', quality));
    return out ?? file;
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 從剪貼簿讀圖片（iOS 會跳出「貼上」確認） */
export async function readClipboardImage(): Promise<Blob | null> {
  if (!navigator.clipboard || !('read' in navigator.clipboard)) return null;
  const items = await navigator.clipboard.read();
  for (const it of items) {
    const type = it.types.find((t) => t.startsWith('image/'));
    if (type) return await it.getType(type);
  }
  return null;
}

// ---------- 分享 ----------

export async function shareText(text: string, title?: string): Promise<'shared' | 'copied' | 'cancelled'> {
  if (navigator.share) {
    try {
      await navigator.share({ text, title });
      return 'shared';
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancelled';
    }
  }
  await copyText(text);
  return 'copied';
}

export async function copyText(text: string): Promise<void> {
  try {
    await navigator.clipboard.writeText(text);
  } catch {
    const ta = document.createElement('textarea');
    ta.value = text;
    ta.style.position = 'fixed';
    ta.style.opacity = '0';
    document.body.appendChild(ta);
    ta.select();
    document.execCommand('copy');
    ta.remove();
  }
}

// ---------- 結算 ----------

export interface PersonSummary {
  person: Person;
  items: Item[];
  boughtCount: number;
  localTotal: number; // 以當地幣計價的已買合計
  twdDirect: number; // 直接以台幣計價的已買合計
  twdTotal: number; // 換算後應收台幣
  payment: Payment | null;
  due: number; // 還差多少台幣；負數 = 多付
}

export function summarize(trip: Trip, items: Item[], people: Person[]): PersonSummary[] {
  const byPerson = new Map<number, Item[]>();
  for (const it of items) {
    const arr = byPerson.get(it.personId) ?? [];
    arr.push(it);
    byPerson.set(it.personId, arr);
  }
  const result: PersonSummary[] = [];
  for (const [pid, list] of byPerson) {
    const person = people.find((p) => p.id === pid) ?? { id: pid, name: '（已刪除）', createdAt: 0 };
    let localTotal = 0;
    let twdDirect = 0;
    let boughtCount = 0;
    for (const it of list) {
      if (!it.done || it.unitPrice == null) continue;
      boughtCount++;
      if (it.priceCurrency === 'TWD') twdDirect += itemTotal(it);
      else localTotal += itemTotal(it);
    }
    const twdTotal = Math.round(localTotal * trip.rate + twdDirect);
    const payment = trip.payments?.[pid] ?? null;
    result.push({
      person,
      items: list,
      boughtCount,
      localTotal,
      twdDirect,
      twdTotal,
      payment,
      due: twdTotal - (payment?.amount ?? 0)
    });
  }
  result.sort((a, b) => b.twdTotal - a.twdTotal || a.person.name.localeCompare(b.person.name));
  return result;
}

export function dueLabel(due: number): string {
  return due > 0 ? `還差 NT$ ${fmt(due)}` : `多付 NT$ ${fmt(-due)}`;
}

export function personText(trip: Trip, s: PersonSummary): string {
  const c = currencyOf(trip.currency);
  const lines = [`【${trip.name}代購 ${shortDate(trip.startDate)}–${shortDate(trip.endDate)}】${s.person.name}`];
  for (const it of s.items) {
    if (it.done && it.unitPrice != null) lines.push(`✓ ${it.name}　${unitLabel(it, trip)} ＝ ${totalLabel(it, trip)}`);
    else lines.push(`✗ ${it.name} ×${it.qty}（沒買到）`);
  }
  const parts: string[] = [];
  if (s.localTotal > 0 && trip.currency !== 'TWD') parts.push(`${c.symbol}${fmt(s.localTotal, 2)} × 匯率 ${trip.rate}`);
  if (s.twdDirect > 0) parts.push(`台幣計價 NT$ ${fmt(s.twdDirect)}`);
  lines.push(`小計：NT$ ${fmt(s.twdTotal)}${parts.length ? '（' + parts.join(' ＋ ') + '）' : ''}`);
  if (s.payment) lines.push(s.due === 0 ? '已付清' : `已付 NT$ ${fmt(s.payment.amount)}，${dueLabel(s.due)}`);
  return lines.join('\n');
}
