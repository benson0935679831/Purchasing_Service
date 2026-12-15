import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, type Item, type Trip } from '../db';
import { setAutoBackup } from '../backup';
import { getPref } from '../prefs';
import { dateRange, daysUntil, fmt, itemTwd, todayStr } from '../utils';
import { Icon, go, tintFor, useToast } from '../components/ui';
import { GuideSheet } from './GuideSheet';
import { TripFormSheet } from './TripForm';

interface TripStat {
  total: number;
  done: number;
  people: number;
  twd: number;
}

function stats(trip: Trip, items: Item[]): TripStat {
  const mine = items.filter((i) => i.tripId === trip.id);
  return {
    total: mine.length,
    done: mine.filter((i) => i.done).length,
    people: new Set(mine.map((i) => i.personId)).size,
    twd: Math.round(mine.reduce((a, i) => a + itemTwd(i, trip), 0))
  };
}

function statusOf(trip: Trip): { label: string; tone: 'go' | 'now' | 'past' | 'settled' } {
  if (trip.settled) return { label: '已結算', tone: 'settled' };
  const today = todayStr();
  if (trip.startDate > today) {
    const d = daysUntil(trip.startDate);
    return { label: d === 1 ? '明天出發' : `還有 ${d} 天`, tone: 'go' };
  }
  if (trip.endDate >= today) return { label: '旅途中', tone: 'now' };
  return { label: '待結算', tone: 'past' };
}

// 每次開啟 App 只自動跳出一次，從其他頁回到首頁時不重複打擾
let guideShown = false;

export function TripsScreen() {
  const toast = useToast();
  const trips = useLiveQuery(() => db.trips.orderBy('startDate').toArray(), []);
  const items = useLiveQuery(() => db.items.toArray(), []);
  const [formOpen, setFormOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(() => !guideShown && getPref('guideHidden') !== '1');
  const [askBackup, setAskBackup] = useState(() => getPref('autoBackup') == null);

  useEffect(() => {
    guideShown = true;
  }, []);

  const chooseBackup = (on: boolean) => {
    void setAutoBackup(on);
    setAskBackup(false);
    toast(on ? '已啟用自動備份' : '未啟用，之後可在「設定與備份」開啟');
  };

  if (!trips || !items) return <div className="screen" />;

  const today = todayStr();
  const active = trips.filter((t) => !t.settled && t.endDate >= today);
  const featured = active[0] ?? trips.filter((t) => !t.settled).slice(-1)[0] ?? null;
  const others = trips.filter((t) => t !== featured).sort((a, b) => b.startDate.localeCompare(a.startDate));

  return (
    <div className="screen pad">
      <div className="home-head">
        <div>
          <p className="eyebrow">代購小幫手</p>
          <h1 className="home-title">我的行程</h1>
        </div>
        <div className="row gap8">
          <button className="icon-btn" aria-label="使用說明" onClick={() => setGuideOpen(true)}>
            <Icon name="help" />
          </button>
          <button className="icon-btn" aria-label="設定與備份" onClick={() => go('settings')}>
            <Icon name="gear" />
          </button>
          <button className="icon-btn dark" aria-label="新增行程" onClick={() => setFormOpen(true)}>
            <Icon name="plus" />
          </button>
        </div>
      </div>

      {askBackup ? (
        <div className="card stack10" role="group" aria-label="是否啟用自動備份">
          <p className="t15 w500">要啟用自動備份嗎？</p>
          <p className="t13 muted">資料有改動時，自動在這支手機上另存一份，最多保留 5 天份，誤刪時可以還原。</p>
          <div className="btn-row">
            <button className="btn btn-ghost" onClick={() => chooseBackup(false)}>
              暫時不要
            </button>
            <button className="btn btn-primary grow2" onClick={() => chooseBackup(true)}>
              啟用
            </button>
          </div>
        </div>
      ) : null}

      {featured ? (
        <FeaturedTrip trip={featured} s={stats(featured, items)} />
      ) : (
        <div className="empty-card">
          <h2>還沒有行程</h2>
          <p>先建立一趟旅行，再把親友交代的代購項目一一加進去。</p>
          <button className="btn btn-primary" onClick={() => setFormOpen(true)}>
            建立第一趟行程
          </button>
        </div>
      )}

      {others.length > 0 ? (
        <section className="stack12">
          <h3 className="section-label">其他行程</h3>
          {others.map((t) => {
            const s = stats(t, items);
            const st = statusOf(t);
            const [bg, ink] = tintFor(t.id);
            return (
              <a key={t.id} className="card trip-row" href={`#/trip/${t.id}`}>
                <div className="trip-badge" style={{ background: bg, color: ink }}>
                  {t.name.slice(0, 1)}
                </div>
                <div className="grow minw0">
                  <p className="t16 w500 ellipsis">{t.name}</p>
                  <p className="t13 muted">
                    {dateRange(t)} · {s.total} 項代購{s.twd > 0 ? ` · NT$ ${fmt(s.twd)}` : ''}
                  </p>
                </div>
                <span className={'pill ' + st.tone}>{st.label}</span>
              </a>
            );
          })}
        </section>
      ) : null}

      <div className="tip">
        <span className="accent">
          <Icon name="clipboard" size={22} stroke={2} />
        </span>
        <p>在聊天室長按朋友傳的商品圖片、複製，回到這裡新增代購時按「貼上剪貼簿」就能放進來。</p>
      </div>

      {guideOpen ? <GuideSheet onClose={() => setGuideOpen(false)} /> : null}
      <TripFormSheet open={formOpen} onClose={() => setFormOpen(false)} />
    </div>
  );
}

function FeaturedTrip({ trip, s }: { trip: Trip; s: TripStat }) {
  const st = statusOf(trip);
  const pct = s.total ? Math.round((s.done / s.total) * 100) : 0;
  return (
    <div className="hero">
      <div className="row between">
        <span className="pill hero-pill">{st.tone === 'now' ? '旅途中' : st.tone === 'go' ? '即將出發' : '待結算'}</span>
        <span className="t13 hero-muted">{st.label}</span>
      </div>
      <div>
        <h2 className="hero-title">{trip.name}</h2>
        <p className="t14 hero-muted">{dateRange(trip)}</p>
      </div>
      <div className="grid3">
        <div>
          <p className="hero-num">{s.total}</p>
          <p className="t12 hero-muted">代購項目</p>
        </div>
        <div>
          <p className="hero-num">{s.done}</p>
          <p className="t12 hero-muted">已買到</p>
        </div>
        <div>
          <p className="hero-num">{s.people}</p>
          <p className="t12 hero-muted">需求人</p>
        </div>
      </div>
      <div className="bar dark">
        <div style={{ width: pct + '%' }} />
      </div>
      <a className="btn btn-light" href={`#/trip/${trip.id}`}>
        打開代購清單 <Icon name="arrow" size={16} />
      </a>
    </div>
  );
}
