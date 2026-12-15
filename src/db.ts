import Dexie, { type EntityTable } from 'dexie';

export interface Trip {
  id: number;
  name: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;
  currency: string; // 當地幣別代碼，例如 JPY
  rate: number; // 1 單位當地幣 = 多少 TWD
  settled: boolean;
  payments?: Record<number, Payment>; // 以需求人 id 為鍵；沒有紀錄 = 未付款
  createdAt: number;
}

export interface Payment {
  amount: number; // 付款當下的應收台幣，之後金額有變動時用來算差額
  paidAt: number;
}

export interface Person {
  id: number;
  name: string;
  createdAt: number;
}

export interface Item {
  id: number;
  tripId: number;
  personId: number;
  name: string;
  qty: number;
  note: string;
  budget: number | null; // 預算上限（當地幣）
  imageId: number | null;
  done: boolean;
  unitPrice: number | null; // 實付單價；總價 = 單價 × 數量
  priceCurrency: 'LOCAL' | 'TWD';
  boughtAt: number | null;
  createdAt: number;
}

export interface StoredImage {
  id: number;
  blob: Blob;
}

export const db = new Dexie('daigou-helper') as Dexie & {
  trips: EntityTable<Trip, 'id'>;
  people: EntityTable<Person, 'id'>;
  items: EntityTable<Item, 'id'>;
  images: EntityTable<StoredImage, 'id'>;
};

db.version(1).stores({
  trips: '++id, startDate, createdAt',
  people: '++id, name',
  items: '++id, tripId, personId, [tripId+personId], createdAt',
  images: '++id'
});

// 第 2 版：price（實付總金額）改為 unitPrice（單價）
db.version(2)
  .stores({})
  .upgrade((tx) =>
    tx
      .table('items')
      .toCollection()
      .modify((item) => {
        toUnitPriceItem(item);
      })
  );

/** 把舊版「實付總金額」的項目就地轉成單價；新版項目不受影響 */
export function toUnitPriceItem(item: Item & { price?: number | null }): Item {
  if (item.unitPrice === undefined) item.unitPrice = item.price == null ? null : item.price / (item.qty || 1);
  delete item.price;
  return item;
}

/** 請瀏覽器把資料標記為「持久保存」，降低被系統清除的機會 */
export async function requestPersistence() {
  try {
    if (navigator.storage && navigator.storage.persist) {
      const already = await navigator.storage.persisted();
      if (!already) await navigator.storage.persist();
    }
  } catch {
    /* 不支援就略過 */
  }
}

/** 記錄需求人已付款；payment 為 null 時改回未付款。settled 有給值時一併更新行程的結算狀態 */
export async function setPayment(tripId: number, personId: number, payment: Payment | null, settled?: boolean) {
  await db.trips
    .where('id')
    .equals(tripId)
    .modify((trip) => {
      const payments = { ...trip.payments };
      if (payment) payments[personId] = payment;
      else delete payments[personId];
      trip.payments = payments;
      if (settled !== undefined) trip.settled = settled;
    });
}

export async function deleteItem(item: Item) {
  await db.transaction('rw', db.items, db.images, async () => {
    if (item.imageId != null) await db.images.delete(item.imageId);
    await db.items.delete(item.id);
  });
}

export async function deleteTrip(tripId: number) {
  await db.transaction('rw', db.trips, db.items, db.images, async () => {
    const items = await db.items.where('tripId').equals(tripId).toArray();
    const imageIds = items.map((i) => i.imageId).filter((x): x is number => x != null);
    await db.images.bulkDelete(imageIds);
    await db.items.where('tripId').equals(tripId).delete();
    await db.trips.delete(tripId);
  });
}
