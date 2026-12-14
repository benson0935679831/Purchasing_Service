import Dexie, { type EntityTable } from 'dexie';

export interface Trip {
  id: number;
  name: string;
  startDate: string; // YYYY-MM-DD
  endDate: string;
  currency: string; // 當地幣別代碼，例如 JPY
  rate: number; // 1 單位當地幣 = 多少 TWD
  settled: boolean;
  createdAt: number;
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
  price: number | null; // 實付總金額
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
