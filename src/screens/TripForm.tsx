import { useEffect, useState } from 'react';
import { db, deleteTrip, type Trip } from '../db';
import { CURRENCIES, currencyOf, parseAmount, todayStr } from '../utils';
import { Sheet, go, useToast } from '../components/ui';

/** 新增或編輯行程 */
export function TripFormSheet({ open, trip, onClose }: { open: boolean; trip?: Trip | null; onClose: () => void }) {
  const toast = useToast();
  const [name, setName] = useState('');
  const [start, setStart] = useState(todayStr(7));
  const [end, setEnd] = useState(todayStr(12));
  const [currency, setCurrency] = useState('JPY');
  const [rate, setRate] = useState('0.21');
  const [settled, setSettled] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    if (!open) return;
    setConfirmDelete(false);
    if (trip) {
      setName(trip.name);
      setStart(trip.startDate);
      setEnd(trip.endDate);
      setCurrency(trip.currency);
      setRate(String(trip.rate));
      setSettled(trip.settled);
    } else {
      setName('');
      setStart(todayStr(7));
      setEnd(todayStr(12));
      setCurrency('JPY');
      setRate('0.21');
      setSettled(false);
    }
  }, [open, trip]);

  const changeCurrency = (code: string) => {
    setCurrency(code);
    setRate(String(currencyOf(code).defaultRate));
  };

  const save = async () => {
    const r = parseAmount(rate);
    if (!name.trim()) return toast('請輸入行程名稱');
    if (!(r > 0)) return toast('請輸入正確的匯率');
    const data = {
      name: name.trim(),
      startDate: start,
      endDate: end < start ? start : end,
      currency,
      rate: r,
      settled
    };
    if (trip) {
      await db.trips.update(trip.id, data);
      toast('已更新行程');
      onClose();
    } else {
      const id = await db.trips.add({ ...data, createdAt: Date.now() } as Trip);
      onClose();
      go(`trip/${id}`);
    }
  };

  const remove = async () => {
    if (!trip) return;
    if (!confirmDelete) {
      setConfirmDelete(true);
      return;
    }
    await deleteTrip(trip.id);
    onClose();
    toast('已刪除行程');
    go('', true);
  };

  return (
    <Sheet open={open} onClose={onClose} label={trip ? '編輯行程' : '新增行程'}>
      <h2 className="sheet-title">{trip ? '編輯行程' : '新增行程'}</h2>
      <div className="field">
        <label htmlFor="trip-name">行程名稱</label>
        <input id="trip-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：東京" autoComplete="off" />
      </div>
      <div className="grid2">
        <div className="field">
          <label htmlFor="trip-start">出發</label>
          <input id="trip-start" className="input" type="date" value={start} onChange={(e) => setStart(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="trip-end">回國</label>
          <input id="trip-end" className="input" type="date" value={end} onChange={(e) => setEnd(e.target.value)} />
        </div>
      </div>
      <div className="grid2">
        <div className="field">
          <label htmlFor="trip-cur">當地幣別</label>
          <select id="trip-cur" className="input" value={currency} onChange={(e) => changeCurrency(e.target.value)}>
            {CURRENCIES.map((c) => (
              <option key={c.code} value={c.code}>
                {c.label} {c.code}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="trip-rate">匯率（1 {currency} = ? TWD）</label>
          <input id="trip-rate" className="input" inputMode="decimal" value={rate} onChange={(e) => setRate(e.target.value)} />
        </div>
      </div>
      <p className="hint">預填匯率只是參考值，請改成你實際換匯的匯率。之後也能在結算頁修改。</p>
      {trip ? (
        <label className="switch-row">
          <input type="checkbox" checked={settled} onChange={(e) => setSettled(e.target.checked)} />
          <span>這趟已經結算完畢</span>
        </label>
      ) : null}
      <div className="btn-row">
        {trip ? (
          <button className={'btn ' + (confirmDelete ? 'btn-danger' : 'btn-ghost')} onClick={remove}>
            {confirmDelete ? '確定刪除？' : '刪除行程'}
          </button>
        ) : (
          <button className="btn btn-ghost" onClick={onClose}>
            取消
          </button>
        )}
        <button className="btn btn-primary grow2" onClick={save}>
          {trip ? '儲存' : '建立行程'}
        </button>
      </div>
      {confirmDelete ? <p className="hint danger">會一併刪除這趟所有代購項目與圖片，無法復原。</p> : null}
    </Sheet>
  );
}
