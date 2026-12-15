import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, setPayment } from '../db';
import { currencyOf, dateRange, dateTime, dueLabel, fmt, parseAmount, personText, shareText, summarize, todayStr, totalLabel, unitLabel } from '../utils';
import { Icon, Sheet, TopBar, tintFor, useToast } from '../components/ui';

export function SummaryScreen({ tripId }: { tripId: number }) {
  const toast = useToast();
  const trip = useLiveQuery(() => db.trips.get(tripId), [tripId]);
  const items = useLiveQuery(() => db.items.where('tripId').equals(tripId).sortBy('createdAt'), [tripId]);
  const people = useLiveQuery(() => db.people.toArray(), []);
  const [rateOpen, setRateOpen] = useState(false);
  const [rateInput, setRateInput] = useState('');

  if (!trip || !items || !people) return <div className="screen" />;

  const local = currencyOf(trip.currency);
  const sums = summarize(trip, items, people);
  const grandTwd = sums.reduce((a, s) => a + s.twdTotal, 0);
  const grandLocal = sums.reduce((a, s) => a + s.localTotal, 0);

  const received = sums.reduce((a, s) => a + (s.payment?.amount ?? 0), 0);
  const outstanding = sums.reduce((a, s) => a + Math.max(0, s.due), 0);

  const markPaid = async (personId: number, amount: number) => {
    // 旅程還沒結束又有未買的項目時，之後可能還要收錢，先不自動結算
    const mayBuyMore = trip.endDate >= todayStr() && items.some((i) => !i.done);
    const allPaid = !mayBuyMore && sums.every((s) => s.person.id === personId || s.due <= 0);
    await setPayment(trip.id, personId, { amount, paidAt: Date.now() }, allPaid || undefined);
    if (allPaid && !trip.settled) toast('大家都付清了，已標記為「已結算」');
  };

  const sharePerson = async (idx: number) => {
    const r = await shareText(personText(trip, sums[idx]), `${sums[idx].person.name}的代購清單`);
    if (r === 'copied') toast('已複製，貼到聊天室就好');
  };

  const shareAll = async () => {
    const text = sums.map((s) => personText(trip, s)).join('\n\n') + `\n\n總計：NT$ ${fmt(grandTwd)}`;
    const r = await shareText(text, `${trip.name}代購結算`);
    if (r === 'copied') toast('已複製全部清單');
  };

  const saveRate = async () => {
    const r = parseAmount(rateInput);
    if (!(r > 0)) return toast('請輸入正確的匯率');
    await db.trips.update(trip.id, { rate: r });
    setRateOpen(false);
    toast('已更新匯率，金額已重新計算');
  };

  return (
    <div className="screen">
      <TopBar
        title="依需求人結算"
        sub={`${trip.name} ${dateRange(trip)}`}
        left={
          <a className="icon-btn plain" href={`#/trip/${trip.id}`} aria-label="返回代購清單">
            <Icon name="back" size={22} />
          </a>
        }
      />
      <div className="summary">
        <div className="hero tight">
          <p className="t13 hero-muted">已代墊總額</p>
          <div className="row baseline gap10 wrap">
            <span className="hero-total">NT$ {fmt(grandTwd)}</span>
            {grandLocal > 0 && trip.currency !== 'TWD' ? (
              <span className="t14 hero-muted">
                {local.symbol}
                {fmt(grandLocal, 2)}
              </span>
            ) : null}
          </div>
          {grandTwd > 0 || received > 0 ? (
            <div className="row between t14">
              <span>已收 NT$ {fmt(received)}</span>
              <span>未收 NT$ {fmt(outstanding)}</span>
            </div>
          ) : null}
          {trip.currency !== 'TWD' ? (
            <div className="row between hero-foot">
              <span className="t13 hero-muted">
                匯率 1 {trip.currency} = {trip.rate} TWD
              </span>
              <button
                className="hero-btn"
                onClick={() => {
                  setRateInput(String(trip.rate));
                  setRateOpen(true);
                }}
              >
                修改匯率
              </button>
            </div>
          ) : null}
        </div>

        {sums.length === 0 ? (
          <div className="empty-inline">
            <p className="t15 w500">還沒有代購項目</p>
            <p className="t13 muted">先回清單新增項目，買到後填入價格，這裡就會自動算好每個人要付多少。</p>
          </div>
        ) : (
          <h2 className="section-label">{sums.length} 位需求人</h2>
        )}

        {sums.map((s, idx) => {
          const [bg, ink] = tintFor(s.person.id);
          return (
            <div key={s.person.id} className="card person-card">
              <div className="row gap12 center">
                <div className="avatar" style={{ background: bg, color: ink }}>
                  {s.person.name.slice(0, 1)}
                </div>
                <div className="grow minw0">
                  <p className="t16 w500 ellipsis">{s.person.name}</p>
                  <p className="t12 muted">
                    {s.items.length} 項 · 已買 {s.boughtCount}
                  </p>
                </div>
                <button className="icon-btn outline" aria-label={`分享${s.person.name}的清單`} onClick={() => sharePerson(idx)}>
                  <Icon name="share" size={18} stroke={2} />
                </button>
              </div>
              <div className="stack6">
                {s.items.map((it) =>
                  it.done && it.unitPrice != null ? (
                    <div key={it.id} className="line">
                      <span className="accent">
                        <Icon name="check" size={14} stroke={2.6} />
                      </span>
                      <span className="grow minw0">
                        {it.name}
                        <span className="t12 muted block">{unitLabel(it, trip)}</span>
                      </span>
                      <span className="w500">{totalLabel(it, trip)}</span>
                    </div>
                  ) : (
                    <div key={it.id} className="line muted">
                      <span className="faint">
                        <Icon name="circle" size={14} stroke={2} />
                      </span>
                      <span className="grow minw0">
                        {it.name} ×{it.qty}
                      </span>
                      <span>未買到</span>
                    </div>
                  )
                )}
              </div>
              <div className="subtotal">
                <span className="t13 muted">小計</span>
                {s.boughtCount > 0 ? (
                  <span className="t16 w700">
                    NT$ {fmt(s.twdTotal)}
                    {s.localTotal > 0 && trip.currency !== 'TWD' ? (
                      <span className="t13 w400 muted">
                        {' '}
                        （{local.symbol}
                        {fmt(s.localTotal, 2)}）
                      </span>
                    ) : null}
                  </span>
                ) : (
                  <span className="t14 muted">尚無金額</span>
                )}
              </div>
              {s.twdTotal > 0 || s.payment ? (
                <label className="switch-row">
                  <input
                    type="checkbox"
                    checked={s.payment != null}
                    aria-label={`${s.person.name}已付款`}
                    onChange={(e) => (e.target.checked ? markPaid(s.person.id, s.twdTotal) : setPayment(trip.id, s.person.id, null, false))}
                  />
                  <span className={'grow' + (s.payment ? ' w500' : '')}>已付款</span>
                  {s.payment ? <span className="t12 muted">{dateTime(s.payment.paidAt)}</span> : null}
                </label>
              ) : null}
              {s.payment && s.due !== 0 ? (
                <div className="confirm-box">
                  <p className="t13">
                    已付 NT$ {fmt(s.payment.amount)}，之後金額有變動，{dueLabel(s.due)}
                  </p>
                  <button className="btn btn-ghost" onClick={() => markPaid(s.person.id, s.twdTotal)}>
                    差額已結清
                  </button>
                </div>
              ) : null}
            </div>
          );
        })}

        {sums.length > 0 ? (
          <>
            <button className="btn btn-primary" onClick={shareAll}>
              <Icon name="clipboard" size={18} stroke={2} /> 分享全部清單到聊天室
            </button>
            <label className="switch-row">
              <input type="checkbox" checked={trip.settled} onChange={(e) => db.trips.update(trip.id, { settled: e.target.checked })} />
              <span>大家都付清了，標記這趟為「已結算」</span>
            </label>
          </>
        ) : null}
      </div>

      <Sheet open={rateOpen} onClose={() => setRateOpen(false)} label="修改匯率">
        <h2 className="sheet-title">修改匯率</h2>
        <div className="field">
          <label htmlFor="rate">1 {trip.currency} = ? TWD</label>
          <input id="rate" className="input" inputMode="decimal" autoFocus value={rateInput} onChange={(e) => setRateInput(e.target.value)} />
        </div>
        <p className="hint">以當地幣記錄的項目會用新匯率重新換算；以台幣記錄的不受影響。</p>
        <div className="btn-row">
          <button className="btn btn-ghost" onClick={() => setRateOpen(false)}>
            取消
          </button>
          <button className="btn btn-primary grow2" onClick={saveRate}>
            儲存
          </button>
        </div>
      </Sheet>
    </div>
  );
}
