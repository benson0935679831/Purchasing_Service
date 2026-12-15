import Dexie, { type EntityTable } from 'dexie';
import { db, toUnitPriceItem, type Item, type Person, type StoredImage, type Trip } from './db';
import { getPref, setPref } from './prefs';
import { todayStr } from './utils';

interface AppData {
  trips: Trip[];
  people: Person[];
  items: Item[];
  images: StoredImage[];
}

/** 在同一個交易裡讀出目前所有資料 */
function readAll(): Promise<AppData> {
  return db.transaction('r', [db.trips, db.people, db.items, db.images], async () => ({
    trips: await db.trips.toArray(),
    people: await db.people.toArray(),
    items: await db.items.toArray(),
    images: await db.images.toArray()
  }));
}

/** 用 data 取代目前所有資料；舊版資料（實付總金額）會轉成單價 */
async function replaceAll(data: AppData) {
  const items = data.items.map((i) => toUnitPriceItem({ ...i }));
  await db.transaction('rw', [db.trips, db.people, db.items, db.images], async () => {
    await Promise.all([db.trips.clear(), db.people.clear(), db.items.clear(), db.images.clear()]);
    await db.trips.bulkPut(data.trips);
    await db.people.bulkPut(data.people);
    await db.items.bulkPut(items);
    await db.images.bulkPut(data.images);
  });
}

// ---------- 手動備份檔 ----------

interface BackupFile {
  app: 'daigou-helper';
  version: 1 | 2; // 1：items.price 為實付總金額；2：items.unitPrice 為單價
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
  const startedAt = Date.now();
  const { images, ...rest } = await readAll();
  const data: BackupFile = {
    app: 'daigou-helper',
    version: 2,
    exportedAt: new Date(startedAt).toISOString(),
    ...rest,
    images: await Promise.all(images.map(async (im) => ({ id: im.id, data: await blobToDataUrl(im.blob) })))
  };
  const name = `代購小幫手備份-${todayStr()}.json`;
  const file = new File([JSON.stringify(data)], name, { type: 'application/json' });
  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: name });
      setPref('lastExport', String(startedAt));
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
  setPref('lastExport', String(startedAt));
  return 'downloaded';
}

export interface RestoreResult {
  trips: number;
  items: number;
  keptCurrent: boolean; // 還原前的資料是否有另存一份
}

export async function importBackup(file: File): Promise<RestoreResult> {
  const text = await file.text();
  let data: BackupFile;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('這不是有效的備份檔');
  }
  if (data?.app !== 'daigou-helper' || !Array.isArray(data.trips)) throw new Error('這不是代購小幫手的備份檔');
  const images = await Promise.all((data.images ?? []).map(async (im) => ({ id: im.id, blob: await dataUrlToBlob(im.data) })));
  return restore({ trips: data.trips, people: data.people ?? [], items: data.items ?? [], images });
}

async function restore(data: AppData): Promise<RestoreResult> {
  const keptCurrent = await keepBeforeRestore();
  await replaceAll(data);
  return { trips: data.trips.length, items: data.items.length, keptCurrent };
}

// ---------- 自動備份（存在手機本機的另一個資料庫） ----------

export interface Snapshot extends AppData {
  key: string; // auto-YYYY-MM-DD（同一天只留最新一份）或 before-restore
  kind: 'auto' | 'before-restore';
  createdAt: number;
}

const KEEP_DAYS = 5;
const DELAY_MS = 3000;

const backupDb = new Dexie('daigou-helper-backup') as Dexie & { snapshots: EntityTable<Snapshot, 'key'> };
backupDb.version(1).stores({ snapshots: 'key, createdAt' });

/** 內容特徵，用來判斷資料和備份是否相同。圖片存入後不會被修改，比對編號和大小即可 */
function signature(d: AppData): string {
  return JSON.stringify([d.trips, d.people, d.items, d.images.map((im) => [im.id, im.blob.size])]);
}

const isEmpty = (d: AppData) => d.trips.length + d.people.length + d.items.length === 0;

/** 新到舊 */
const listSnapshots = () => backupDb.snapshots.orderBy('createdAt').reverse().toArray();

export const isAutoBackupOn = () => getPref('autoBackup') === 'on';

export async function setAutoBackup(on: boolean) {
  setPref('autoBackup', on ? 'on' : 'off');
  if (on) await runAutoBackup();
}

async function backupIfChanged() {
  if (!isAutoBackupOn()) return;
  const now = Date.now();
  const data = await readAll();
  // 資料全空時不備份，避免蓋掉還有用的舊備份
  if (isEmpty(data)) return;
  const latest = (await listSnapshots()).find((s) => s.kind === 'auto');
  if (latest && signature(latest) === signature(data)) return;
  await backupDb.transaction('rw', backupDb.snapshots, async () => {
    await backupDb.snapshots.put({ ...data, key: `auto-${todayStr()}`, kind: 'auto', createdAt: now });
    const autos = (await listSnapshots()).filter((s) => s.kind === 'auto');
    await backupDb.snapshots.bulkDelete(autos.slice(KEEP_DAYS).map((s) => s.key));
  });
}

let queue: Promise<void> = Promise.resolve();

/** 檢查並備份；依序執行，失敗時把原因留給設定頁顯示 */
function runAutoBackup(): Promise<void> {
  queue = queue.then(async () => {
    try {
      await backupIfChanged();
      setPref('backupError', null);
    } catch (e) {
      const name = (e as Error)?.name;
      setPref('backupError', name === 'QuotaExceededError' ? '手機儲存空間不足' : (e as Error)?.message || '未知的錯誤');
    }
  });
  return queue;
}

/** 開啟 App 時檢查一次，之後資料有修改就在停手幾秒後備份；切到背景時立刻備份 */
export function startAutoBackup(): () => void {
  let timer: number | undefined;
  const flush = () => {
    window.clearTimeout(timer);
    timer = undefined;
    void runAutoBackup();
  };
  const onMutated = (parts: object) => {
    if (!Object.keys(parts).some((k) => k.startsWith(`idb://${db.name}/`))) return;
    setPref('lastModified', String(Date.now()));
    window.clearTimeout(timer);
    timer = window.setTimeout(flush, DELAY_MS);
  };
  const onVisibility = () => {
    if (document.visibilityState === 'hidden' && timer !== undefined) flush();
  };
  Dexie.on('storagemutated', onMutated);
  document.addEventListener('visibilitychange', onVisibility);
  flush();
  return () => {
    window.clearTimeout(timer);
    Dexie.on.storagemutated.unsubscribe(onMutated);
    document.removeEventListener('visibilitychange', onVisibility);
  };
}

async function keepBeforeRestore(): Promise<boolean> {
  if (!isAutoBackupOn()) return false;
  try {
    const data = await readAll();
    if (isEmpty(data)) return false;
    await backupDb.snapshots.put({ ...data, key: 'before-restore', kind: 'before-restore', createdAt: Date.now() });
    return true;
  } catch {
    return false; // 空間不足等狀況不阻擋還原，由呼叫端告知使用者
  }
}

export async function restoreSnapshot(key: string): Promise<RestoreResult> {
  const snap = await backupDb.snapshots.get(key);
  if (!snap) throw new Error('找不到這份備份');
  return restore(snap);
}

export interface BackupStatus {
  snapshots: { key: string; kind: Snapshot['kind']; createdAt: number; trips: number; items: number }[];
  lastBackup: number | null;
  changed: boolean; // 目前資料和最近一次自動備份是否不同
  empty: boolean;
}

export async function getBackupStatus(): Promise<BackupStatus> {
  const data = await readAll();
  const list = await listSnapshots();
  const latest = list.find((s) => s.kind === 'auto');
  return {
    snapshots: list.map((s) => ({ key: s.key, kind: s.kind, createdAt: s.createdAt, trips: s.trips.length, items: s.items.length })),
    lastBackup: latest?.createdAt ?? null,
    changed: !latest || signature(latest) !== signature(data),
    empty: isEmpty(data)
  };
}
