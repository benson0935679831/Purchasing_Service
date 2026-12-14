import { db, type Item, type Person, type Trip } from './db';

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

export function itemTwd(item: Item, trip: Trip): number {
  if (!item.done || item.price == null) return 0;
  return item.priceCurrency === 'TWD' ? item.price : item.price * trip.rate;
}

export function priceLabel(item: Item, trip: Trip): string {
  if (item.price == null) return '';
  if (item.priceCurrency === 'TWD') return 'NT$ ' + fmt(item.price);
  const c = currencyOf(trip.currency);
  return c.symbol + fmt(item.price, 2);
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
      if (!it.done || it.price == null) continue;
      boughtCount++;
      if (it.priceCurrency === 'TWD') twdDirect += it.price;
      else localTotal += it.price;
    }
    result.push({
      person,
      items: list,
      boughtCount,
      localTotal,
      twdDirect,
      twdTotal: Math.round(localTotal * trip.rate + twdDirect)
    });
  }
  result.sort((a, b) => b.twdTotal - a.twdTotal || a.person.name.localeCompare(b.person.name));
  return result;
}

export function personText(trip: Trip, s: PersonSummary): string {
  const c = currencyOf(trip.currency);
  const lines = [`【${trip.name}代購 ${shortDate(trip.startDate)}–${shortDate(trip.endDate)}】${s.person.name}`];
  for (const it of s.items) {
    if (it.done && it.price != null) lines.push(`✓ ${it.name} ×${it.qty}　${priceLabel(it, trip)}`);
    else lines.push(`✗ ${it.name} ×${it.qty}（沒買到）`);
  }
  const parts: string[] = [];
  if (s.localTotal > 0 && trip.currency !== 'TWD') parts.push(`${c.symbol}${fmt(s.localTotal, 2)} × 匯率 ${trip.rate}`);
  if (s.twdDirect > 0) parts.push(`台幣計價 NT$ ${fmt(s.twdDirect)}`);
  lines.push(`小計：NT$ ${fmt(s.twdTotal)}${parts.length ? '（' + parts.join(' ＋ ') + '）' : ''}`);
  return lines.join('\n');
}

// ---------- 備份 ----------

interface BackupFile {
  app: 'daigou-helper';
  version: 1;
  exportedAt: string;
  trips: Trip[];
  people: Person[];
  items: Item[];
  images: { id: number; data: string }[];
}

function blobToDataUrl(b: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result));
    r.onerror = () => reject(r.error);
    r.readAsDataURL(b);
  });
}

async function dataUrlToBlob(d: string): Promise<Blob> {
  const res = await fetch(d);
  return await res.blob();
}

export async function exportBackup(): Promise<'shared' | 'downloaded' | 'cancelled'> {
  const [trips, people, items, images] = await Promise.all([
    db.trips.toArray(),
    db.people.toArray(),
    db.items.toArray(),
    db.images.toArray()
  ]);
  const data: BackupFile = {
    app: 'daigou-helper',
    version: 1,
    exportedAt: new Date().toISOString(),
    trips,
    people,
    items,
    images: await Promise.all(images.map(async (im) => ({ id: im.id, data: await blobToDataUrl(im.blob) })))
  };
  const name = `代購小幫手備份-${todayStr()}.json`;
  const file = new File([JSON.stringify(data)], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      return 'shared';
    } catch (e) {
      if ((e as DOMException)?.name === 'AbortError') return 'cancelled';
    }
  }
  const url = URL.createObjectURL(file);
  const a = document.createElement('a');
  a.href = url;
  a.download = name;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
  return 'downloaded';
}

export async function importBackup(file: File): Promise<{ trips: number; items: number }> {
  const text = await file.text();
  let data: BackupFile;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('這不是有效的備份檔');
  }
  if (data?.app !== 'daigou-helper' || !Array.isArray(data.trips)) throw new Error('這不是代購小幫手的備份檔');
  const images = await Promise.all((data.images ?? []).map(async (im) => ({ id: im.id, blob: await dataUrlToBlob(im.data) })));
  await db.transaction('rw', [db.trips, db.people, db.items, db.images], async () => {
    await Promise.all([db.trips.clear(), db.people.clear(), db.items.clear(), db.images.clear()]);
    await db.trips.bulkPut(data.trips);
    await db.people.bulkPut(data.people ?? []);
    await db.items.bulkPut(data.items ?? []);
    await db.images.bulkPut(images);
  });
  return { trips: data.trips.length, items: (data.items ?? []).length };
}
