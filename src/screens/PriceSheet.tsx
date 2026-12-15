import { useEffect, useRef, useState } from 'react';
import { db, type Item, type Person, type Trip } from '../db';
import { currencyOf, fmt, parseAmount } from '../utils';
import { Sheet, useToast } from '../components/ui';

/** 按下「買到了」後跳出的價格視窗；已買的項目可以改價或改回未買 */
export function PriceSheet({ item, trip, person, onClose }: { item: Item | null; trip: Trip; person?: Person; onClose: () => void }) {
  const toast = useToast();
  const local = currencyOf(trip.currency);
  const [cur, setCur] = useState<'LOCAL' | 'TWD'>('LOCAL');
  const [value, setValue] = useState('');
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!item) return;
    setCur(trip.currency === 'TWD' ? 'TWD' : item.done ? item.priceCurrency : 'LOCAL');
    setValue(item.done && item.unitPrice != null ? String(Number(item.unitPrice.toFixed(4))) : '');
    const t = window.setTimeout(() => inputRef.current?.focus(), 80);
    return () => window.clearTimeout(t);
  }, [item, trip.currency]);

  if (!item) return null;
  const v = parseAmount(value);
  const symbol = cur === 'TWD' ? 'NT$' : local.symbol;
  const total = v > 0 ? v * item.qty : 0;
  let hint = '直接以台幣記錄';
  if (cur === 'LOCAL' && trip.currency !== 'TWD') {
    hint = v > 0 ? `≈ NT$ ${fmt(total * trip.rate)}（匯率 1 ${trip.currency} = ${trip.rate} TWD）` : `匯率 1 ${trip.currency} = ${trip.rate} TWD，可在結算頁調整`;
  }
  const overBudget = cur === 'LOCAL' && item.budget != null && total > item.budget;

  const confirm = async () => {
    if (!(v > 0)) {
      toast('請輸入單價');
      inputRef.current?.focus();
      return;
    }
    await db.items.update(item.id, { done: true, unitPrice: v, priceCurrency: cur, boughtAt: item.boughtAt ?? Date.now() });
    toast(`已記錄：${item.name}`);
    onClose();
  };

  const unmark = async () => {
    await db.items.update(item.id, { done: false, unitPrice: null, boughtAt: null });
    toast('已改回未買');
    onClose();
  };

  return (
    <Sheet open onClose={onClose} label="填入購買價格">
      <div>
        <h2 className="sheet-title">{item.done ? '修改購買價格' : '填入購買價格'}</h2>
        <p className="t14 muted ellipsis">
          {item.name} · {person?.name ?? ''} ×{item.qty}
        </p>
      </div>
      {trip.currency !== 'TWD' ? (
        <div className="row gap8" role="group" aria-label="幣別">
          <button className={'chip' + (cur === 'LOCAL' ? ' on' : '')} aria-pressed={cur === 'LOCAL'} onClick={() => setCur('LOCAL')}>
            {local.label} {local.symbol}
          </button>
          <button className={'chip' + (cur === 'TWD' ? ' on' : '')} aria-pressed={cur === 'TWD'} onClick={() => setCur('TWD')}>
            台幣 NT$
          </button>
        </div>
      ) : null}
      <div className="field">
        <label htmlFor="paid-price">單價（一件的實付金額）</label>
        <div className="money-input">
          <span>{symbol}</span>
          <input
            id="paid-price"
            ref={inputRef}
            inputMode="decimal"
            placeholder="0"
            value={value}
            onChange={(e) => setValue(e.target.value.replace(/[^0-9.,]/g, ''))}
            onKeyDown={(e) => {
              if (e.key === 'Enter') confirm();
            }}
          />
        </div>
        <div className="row between baseline">
          <span className="t14 muted">總價（單價 × {item.qty}）</span>
          <span className="t16 w700">
            {symbol} {fmt(total, cur === 'TWD' ? 0 : 2)}
          </span>
        </div>
        <p className={'hint' + (overBudget ? ' danger' : '')}>
          {overBudget ? `總價超過預算上限 ${local.symbol}${fmt(item.budget ?? 0)}，記得先問一下對方 · ` : ''}
          {hint}
        </p>
      </div>
      <div className="btn-row">
        {item.done ? (
          <button className="btn btn-ghost" onClick={unmark}>
            改回未買
          </button>
        ) : (
          <button className="btn btn-ghost" onClick={onClose}>
            取消
          </button>
        )}
        <button className="btn btn-primary grow2" onClick={confirm}>
          {item.done ? '儲存價格' : '確認已買'}
        </button>
      </div>
    </Sheet>
  );
}
