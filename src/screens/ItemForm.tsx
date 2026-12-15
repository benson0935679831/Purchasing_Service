import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db, deleteItem, type Item } from '../db';
import { compressImage, currencyOf, parseAmount, readClipboardImage } from '../utils';
import { Icon, TopBar, go, useImageUrl, useToast } from '../components/ui';

export function ItemFormScreen({ tripId, itemId }: { tripId: number; itemId: number | null }) {
  const toast = useToast();
  const trip = useLiveQuery(() => db.trips.get(tripId), [tripId]);
  const people = useLiveQuery(() => db.people.toArray(), []);
  const allItems = useLiveQuery(() => db.items.toArray(), []);
  const existing = useLiveQuery<Item | null | undefined>(async () => (itemId != null ? ((await db.items.get(itemId)) ?? null) : null), [itemId]);

  const [loaded, setLoaded] = useState(false);
  const [name, setName] = useState('');
  const [personId, setPersonId] = useState<number | null>(null);
  const [qty, setQty] = useState(1);
  const [budget, setBudget] = useState('');
  const [note, setNote] = useState('');
  const [newBlob, setNewBlob] = useState<Blob | null>(null);
  const [removeImage, setRemoveImage] = useState(false);
  const [addingPerson, setAddingPerson] = useState(false);
  const [newPerson, setNewPerson] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [busy, setBusy] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const oldUrl = useImageUrl(!removeImage && !newBlob ? existing?.imageId : null);
  const [newUrl, setNewUrl] = useState<string | null>(null);
  useEffect(() => {
    if (!newBlob) {
      setNewUrl(null);
      return;
    }
    const u = URL.createObjectURL(newBlob);
    setNewUrl(u);
    return () => URL.revokeObjectURL(u);
  }, [newBlob]);
  const previewUrl = newUrl ?? oldUrl;

  // 帶入既有資料
  useEffect(() => {
    if (loaded || existing === undefined) return;
    if (existing) {
      setName(existing.name);
      setPersonId(existing.personId);
      setQty(existing.qty);
      setBudget(existing.budget != null ? String(existing.budget) : '');
      setNote(existing.note);
    }
    setLoaded(true);
  }, [existing, loaded]);

  // 支援直接貼上（Android 長按輸入框貼上、電腦 Ctrl+V）
  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      const file = Array.from(e.clipboardData?.files ?? []).find((f) => f.type.startsWith('image/'));
      if (file) {
        e.preventDefault();
        handleBlob(file);
      }
    };
    document.addEventListener('paste', onPaste);
    return () => document.removeEventListener('paste', onPaste);
  });

  if (!trip || !people || !allItems || existing === undefined) return <div className="screen" />;

  const local = currencyOf(trip.currency);

  // 常用的需求人排前面
  const usage = new Map<number, number>();
  for (const it of allItems) usage.set(it.personId, (usage.get(it.personId) ?? 0) + (it.tripId === tripId ? 100 : 1));
  const sortedPeople = [...people].sort((a, b) => (usage.get(b.id) ?? 0) - (usage.get(a.id) ?? 0) || a.createdAt - b.createdAt);

  async function handleBlob(b: Blob) {
    try {
      setBusy(true);
      const c = await compressImage(b);
      setNewBlob(c);
      setRemoveImage(false);
    } catch (err) {
      toast((err as Error).message || '無法讀取圖片');
    } finally {
      setBusy(false);
    }
  }

  const pasteFromClipboard = async () => {
    try {
      const b = await readClipboardImage();
      if (b) await handleBlob(b);
      else toast('剪貼簿裡沒有圖片，先在聊天室長按圖片選「複製」');
    } catch {
      toast('無法讀取剪貼簿，請改用「選擇圖片」');
    }
  };

  const addPerson = async () => {
    const n = newPerson.trim();
    if (!n) {
      setAddingPerson(false);
      return;
    }
    const dup = people.find((p) => p.name === n);
    const id = dup ? dup.id : await db.people.add({ name: n, createdAt: Date.now() } as never);
    setPersonId(id as number);
    setNewPerson('');
    setAddingPerson(false);
  };

  const save = async (next: boolean) => {
    if (!name.trim()) return toast('請輸入商品名稱');
    if (personId == null) return toast('請選擇需求人');
    const b = budget.trim() ? parseAmount(budget) : null;
    if (b != null && !(b >= 0)) return toast('預算格式不正確');
    setBusy(true);
    try {
      await db.transaction('rw', db.items, db.images, async () => {
        let imageId = existing?.imageId ?? null;
        if ((newBlob || removeImage) && imageId != null) {
          await db.images.delete(imageId);
          imageId = null;
        }
        if (newBlob) imageId = (await db.images.add({ blob: newBlob } as never)) as number;
        const data = { name: name.trim(), personId, qty, note: note.trim(), budget: b, imageId };
        if (existing) await db.items.update(existing.id, data);
        else
          await db.items.add({
            ...data,
            tripId,
            done: false,
            unitPrice: null,
            priceCurrency: 'LOCAL',
            boughtAt: null,
            createdAt: Date.now()
          } as Item);
      });
      if (next) {
        toast('已加入，繼續新增下一筆');
        setName('');
        setQty(1);
        setBudget('');
        setNote('');
        setNewBlob(null);
        window.scrollTo(0, 0);
      } else {
        toast(existing ? '已儲存' : '已加入清單');
        go(`trip/${tripId}`, true);
      }
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!existing) return;
    if (!confirmDelete) return setConfirmDelete(true);
    await deleteItem(existing);
    toast('已刪除');
    go(`trip/${tripId}`, true);
  };

  return (
    <div className="screen">
      <TopBar
        title={existing ? '編輯代購' : '新增代購'}
        left={
          <a className="text-btn muted-btn" href={`#/trip/${tripId}`}>
            取消
          </a>
        }
        right={
          <button className="text-btn" onClick={() => save(false)} disabled={busy}>
            儲存
          </button>
        }
      />
      <div className="form">
        <div className="stack10">
          {previewUrl ? (
            <div className="photo">
              <img src={previewUrl} alt="商品圖片" />
              <button
                className="photo-remove"
                aria-label="移除圖片"
                onClick={() => {
                  setNewBlob(null);
                  setRemoveImage(true);
                }}
              >
                <Icon name="close" size={18} />
              </button>
            </div>
          ) : (
            <button className="photo-empty" onClick={() => fileRef.current?.click()}>
              <Icon name="image" size={28} stroke={1.8} />
              <span>{busy ? '處理中…' : '朋友傳的商品圖片'}</span>
              <span className="t12 muted">點這裡選圖，或用下方按鈕貼上</span>
            </button>
          )}
          <div className="row gap10">
            <button className="btn btn-ghost grow" onClick={pasteFromClipboard}>
              <Icon name="clipboard" size={16} stroke={2} /> 貼上剪貼簿
            </button>
            <button className="btn btn-ghost grow" onClick={() => fileRef.current?.click()}>
              <Icon name="image" size={16} stroke={2} /> 選擇圖片
            </button>
          </div>
          <input
            ref={fileRef}
            type="file"
            accept="image/*"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) handleBlob(f);
              e.target.value = '';
            }}
          />
        </div>

        <div className="field">
          <label htmlFor="item-name">商品名稱</label>
          <input id="item-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="例如：東京香蕉 8入" autoComplete="off" />
        </div>

        <div className="field">
          <span className="label">需求人</span>
          <div className="wrap gap8">
            {sortedPeople.map((p) => (
              <button key={p.id} className={'chip' + (personId === p.id ? ' on' : '')} aria-pressed={personId === p.id} onClick={() => setPersonId(p.id)}>
                {p.name}
              </button>
            ))}
            {addingPerson ? (
              <div className="row gap8">
                <input
                  className="input chip-input"
                  autoFocus
                  value={newPerson}
                  placeholder="名字"
                  aria-label="新需求人名字"
                  onChange={(e) => setNewPerson(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') addPerson();
                  }}
                />
                <button className="chip on" onClick={addPerson}>
                  加入
                </button>
              </div>
            ) : (
              <button className="chip dashed" onClick={() => setAddingPerson(true)}>
                ＋ 新增
              </button>
            )}
          </div>
        </div>

        <div className="grid2">
          <div className="field">
            <span className="label">數量</span>
            <div className="stepper">
              <button aria-label="減少數量" onClick={() => setQty(Math.max(1, qty - 1))}>
                −
              </button>
              <span className="t16 w700">{qty}</span>
              <button aria-label="增加數量" onClick={() => setQty(qty + 1)}>
                ＋
              </button>
            </div>
          </div>
          <div className="field">
            <label htmlFor="budget">預算上限（選填）</label>
            <input id="budget" className="input" inputMode="decimal" value={budget} onChange={(e) => setBudget(e.target.value)} placeholder={local.symbol} />
          </div>
        </div>

        <div className="field">
          <label htmlFor="note">備註</label>
          <input id="note" className="input" value={note} onChange={(e) => setNote(e.target.value)} placeholder="顏色、尺寸、口味…" autoComplete="off" />
        </div>

        {existing ? (
          <div className="btn-row">
            <button className={'btn ' + (confirmDelete ? 'btn-danger' : 'btn-ghost')} onClick={remove}>
              <Icon name="trash" size={16} stroke={2} /> {confirmDelete ? '確定刪除？' : '刪除'}
            </button>
            <button className="btn btn-primary grow2" onClick={() => save(false)} disabled={busy}>
              儲存
            </button>
          </div>
        ) : (
          <div className="stack10">
            <button className="btn btn-primary" onClick={() => save(false)} disabled={busy}>
              加入{trip.name}代購清單
            </button>
            <button className="btn btn-ghost" onClick={() => save(true)} disabled={busy}>
              加入並繼續新增下一筆
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
