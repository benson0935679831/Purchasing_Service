import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, deleteItem, type Item } from '../db';
import { dateRange, fmt, itemTwd, totalLabel, unitLabel } from '../utils';
import { Icon, ImageViewer, Thumb, TopBar, useToast } from '../components/ui';
import { SwipeRow } from '../components/SwipeRow';
import { PriceSheet } from './PriceSheet';
import { TripFormSheet } from './TripForm';

type Filter = 'all' | 'todo' | 'done';

export function TripScreen({ tripId }: { tripId: number }) {
  const toast = useToast();
  const trip = useLiveQuery(async () => (await db.trips.get(tripId)) ?? null, [tripId]);
  const items = useLiveQuery(() => db.items.where('tripId').equals(tripId).sortBy('createdAt'), [tripId]);
  const people = useLiveQuery(() => db.people.toArray(), []);
  const [filter, setFilter] = useState<Filter>('all');
  const [personFilter, setPersonFilter] = useState<number | null>(null);
  const [priceFor, setPriceFor] = useState<Item | null>(null);
  const [viewImage, setViewImage] = useState<number | null>(null);
  const [swipedId, setSwipedId] = useState<number | null>(null);
  const [editTrip, setEditTrip] = useState(false);

  if (trip === undefined || !items || !people) return <div className="screen" />;
  if (trip === null) {
    return (
      <div className="screen pad">
        <p>找不到這趟行程。</p>
        <a href="#/">回到行程列表</a>
      </div>
    );
  }

  const done = items.filter((i) => i.done);
  const spent = Math.round(items.reduce((a, i) => a + itemTwd(i, trip), 0));
  const pct = items.length ? Math.round((done.length / items.length) * 100) : 0;
  const personIds = Array.from(new Set(items.map((i) => i.personId)));
  const usedPeople = people.filter((p) => personIds.includes(p.id));
  const visible = items.filter(
    (i) => (filter === 'all' || (filter === 'done' ? i.done : !i.done)) && (personFilter == null || i.personId === personFilter)
  );
  const nameOf = (id: number) => people.find((p) => p.id === id)?.name ?? '（未指定）';

  const remove = async (item: Item) => {
    await deleteItem(item);
    setSwipedId(null);
    toast(`已刪除：${item.name}`);
  };

  const tabs: [Filter, string, number][] = [
    ['all', '全部', items.length],
    ['todo', '未買', items.length - done.length],
    ['done', '已買', done.length]
  ];

  return (
    <div className="screen">
      <TopBar
        title={trip.name + '代購清單'}
        sub={dateRange(trip)}
        left={
          <a className="icon-btn plain" href="#/" aria-label="返回行程列表">
            <Icon name="back" size={22} />
          </a>
        }
        right={
          <>
            <button className="icon-btn plain" aria-label="編輯行程" onClick={() => setEditTrip(true)}>
              <Icon name="edit" size={20} />
            </button>
            <a className="text-btn" href={`#/trip/${trip.id}/summary`}>
              結算
            </a>
          </>
        }
      />

      <div className="progress">
        <div className="row between baseline">
          <span className="t14 w500">
            已買 {done.length} / {items.length} 項
          </span>
          <span className="t13 muted">已花 ≈ NT$ {fmt(spent)}</span>
        </div>
        <div className="bar">
          <div style={{ width: pct + '%' }} />
        </div>
      </div>

      <div className="tabs" role="group" aria-label="篩選">
        {tabs.map(([id, label, count]) => (
          <button key={id} className={'chip' + (filter === id ? ' on' : '')} aria-pressed={filter === id} onClick={() => setFilter(id)}>
            {label} {count}
          </button>
        ))}
      </div>
      {usedPeople.length > 1 ? (
        <div className="people-scroll" role="group" aria-label="依需求人篩選">
          <button className={'chip small' + (personFilter == null ? ' on-soft' : '')} aria-pressed={personFilter == null} onClick={() => setPersonFilter(null)}>
            所有人
          </button>
          {usedPeople.map((p) => (
            <button
              key={p.id}
              className={'chip small' + (personFilter === p.id ? ' on-soft' : '')}
              aria-pressed={personFilter === p.id}
              onClick={() => setPersonFilter(personFilter === p.id ? null : p.id)}
            >
              {p.name}
            </button>
          ))}
        </div>
      ) : null}

      <div className="list">
        {visible.map((item) => (
          <SwipeRow
            key={item.id}
            className="card item-card"
            open={swipedId === item.id}
            onOpenChange={(open) => setSwipedId(open ? item.id : null)}
            onDelete={() => remove(item)}
            deleteLabel={`刪除 ${item.name}`}
          >
            <Thumb imageId={item.imageId} name={item.name} seed={item.personId} onClick={() => setViewImage(item.imageId)} />
            <a className="grow minw0 item-main" href={`#/trip/${trip.id}/item/${item.id}`} aria-label={`編輯 ${item.name}`}>
              <p className="t15 w500 ellipsis">{item.name}</p>
              <p className="t13 muted ellipsis">
                ×{item.qty}
                {item.note ? ' · ' + item.note : ''}
              </p>
              <span className="tag">{nameOf(item.personId)}</span>
            </a>
            {item.done ? (
              <button className="done-box" onClick={() => setPriceFor(item)} aria-label={`修改 ${item.name} 的價格`}>
                <span className="done-label">
                  <Icon name="check" size={14} stroke={2.6} /> 已買
                </span>
                <span className="t15 w700">{totalLabel(item, trip)}</span>
                <span className="t12 muted">{unitLabel(item, trip)}</span>
              </button>
            ) : (
              <button className="btn-outline" onClick={() => setPriceFor(item)}>
                買到了
              </button>
            )}
          </SwipeRow>
        ))}
        {items.length === 0 ? (
          <div className="empty-inline">
            <p className="t15 w500">清單還是空的</p>
            <p className="t13 muted">按右下角「新增代購」，把聊天室裡的需求一筆筆放進來。</p>
          </div>
        ) : visible.length === 0 ? (
          <p className="empty-inline t14 muted">這裡沒有項目</p>
        ) : null}
      </div>

      <a className="fab" href={`#/trip/${trip.id}/item/new`}>
        <Icon name="plus" size={18} stroke={2.4} /> 新增代購
      </a>

      <PriceSheet item={priceFor} trip={trip} person={people.find((p) => p.id === priceFor?.personId)} onClose={() => setPriceFor(null)} />
      <ImageViewer imageId={viewImage} onClose={() => setViewImage(null)} />
      <TripFormSheet open={editTrip} trip={trip} onClose={() => setEditTrip(false)} />
    </div>
  );
}
