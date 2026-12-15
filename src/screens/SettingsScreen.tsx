import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../db';
import { exportBackup, getBackupStatus, importBackup, isAutoBackupOn, restoreSnapshot, setAutoBackup, type RestoreResult } from '../backup';
import { getPref } from '../prefs';
import { dateTime } from '../utils';
import { Icon, TopBar, useToast } from '../components/ui';

function isStandalone() {
  return window.matchMedia('(display-mode: standalone)').matches || (navigator as unknown as { standalone?: boolean }).standalone === true;
}

export function SettingsScreen() {
  const toast = useToast();
  const counts = useLiveQuery(async () => ({ trips: await db.trips.count(), items: await db.items.count(), people: await db.people.count() }), []);
  const people = useLiveQuery(() => db.people.orderBy('name').toArray(), []);
  const [usage, setUsage] = useState<string>('');
  const [persisted, setPersisted] = useState<boolean | null>(null);
  const backup = useLiveQuery(getBackupStatus, []);
  const [autoOn, setAutoOn] = useState(isAutoBackupOn);
  const [pendingSnap, setPendingSnap] = useState<string | null>(null);
  const [lastExport, setLastExport] = useState(() => Number(getPref('lastExport')));
  const [pendingFile, setPendingFile] = useState<File | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const isIOS = /iphone|ipad|ipod/i.test(navigator.userAgent);

  useEffect(() => {
    (async () => {
      try {
        const est = await navigator.storage?.estimate?.();
        if (est?.usage != null) setUsage((est.usage / 1024 / 1024).toFixed(1) + ' MB');
        setPersisted((await navigator.storage?.persisted?.()) ?? null);
      } catch {
        /* ignore */
      }
    })();
  }, [counts]);

  const doExport = async () => {
    const r = await exportBackup();
    if (r === 'downloaded') toast('備份檔已下載');
    if (r === 'shared') toast('備份檔已分享');
    setLastExport(Number(getPref('lastExport')));
  };

  const restoredMsg = (r: RestoreResult) =>
    `已還原 ${r.trips} 趟行程、${r.items} 個項目${r.keptCurrent ? '，還原前的資料也另存了一份' : ''}`;

  const toggleAuto = (on: boolean) => {
    setAutoOn(on);
    void setAutoBackup(on);
    toast(on ? '已啟用自動備份' : '已停用自動備份');
  };

  const doRestoreSnap = async (key: string) => {
    try {
      toast(restoredMsg(await restoreSnapshot(key)));
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setPendingSnap(null);
    }
  };

  const doImport = async () => {
    if (!pendingFile) return;
    try {
      toast(restoredMsg(await importBackup(pendingFile)));
    } catch (e) {
      toast((e as Error).message);
    } finally {
      setPendingFile(null);
    }
  };

  const renamePerson = async (id: number, oldName: string) => {
    const n = window.prompt('修改名字', oldName);
    if (n && n.trim() && n.trim() !== oldName) await db.people.update(id, { name: n.trim() });
  };

  const removePerson = async (id: number, name: string) => {
    const used = await db.items.where('personId').equals(id).count();
    if (used > 0) return toast(`${name}還有 ${used} 個代購項目，無法刪除`);
    await db.people.delete(id);
    toast(`已刪除 ${name}`);
  };

  const lastModified = Number(getPref('lastModified'));
  const backupError = getPref('backupError');
  const changedSinceExport = lastModified > lastExport;
  let backupState = '';
  if (backup) {
    if (backup.empty) backupState = '目前沒有資料需要備份';
    else if (!backup.changed) backupState = '備份和目前資料相同，已是最新';
    else if (autoOn) backupState = '資料有改動，稍後會自動備份';
    else backupState = backup.lastBackup ? '備份後資料有改動，尚未備份' : '尚未備份';
  }

  return (
    <div className="screen">
      <TopBar
        title="設定與備份"
        left={
          <a className="icon-btn plain" href="#/" aria-label="返回行程列表">
            <Icon name="back" size={22} />
          </a>
        }
      />
      <div className="summary">
        {!isStandalone() ? (
          <div className="card notice">
            <p className="t15 w500">先把它加到主畫面</p>
            {isIOS ? (
              <p className="t13 muted">用 Safari 開啟，按下方「分享」按鈕 → 「加入主畫面」。之後請從主畫面圖示開啟，資料才會穩定保存，也能離線使用。</p>
            ) : (
              <p className="t13 muted">在 Chrome 右上角選單選「安裝應用程式」或「加到主畫面」。之後從主畫面圖示開啟即可離線使用。</p>
            )}
          </div>
        ) : null}

        <div className="card stack10">
          <label className="switch-row between">
            <span className="t15 w500">自動備份{autoOn ? '（已啟用）' : '（未啟用）'}</span>
            <input type="checkbox" checked={autoOn} onChange={(e) => toggleAuto(e.target.checked)} />
          </label>
          <p className="t13 muted">
            資料有改動時自動在這支手機上另存一份，每天留最新的一份，最多 5 天。誤刪資料時可以還原；但刪掉 App 或換手機時會一起消失，仍需另外匯出備份檔。
          </p>
          <div className="t13">
            <p>最後修改：{lastModified ? dateTime(lastModified) : '尚無紀錄'}</p>
            <p>最後自動備份：{backup?.lastBackup ? dateTime(backup.lastBackup) : '尚無備份'}</p>
            <p className={backup && !backup.empty && backup.changed ? 'hint danger' : 'hint'}>{backupState}</p>
            {autoOn && backupError ? <p className="hint danger">上次自動備份失敗：{backupError}</p> : null}
          </div>
          {backup?.snapshots.map((s) => (
            <div key={s.key} className="stack10">
              <div className="row gap8">
                <div className="grow minw0">
                  <p className="t14">
                    {dateTime(s.createdAt)}
                    {s.kind === 'before-restore' ? '（還原前的資料）' : ''}
                  </p>
                  <p className="t12 muted">
                    {s.trips} 趟行程 · {s.items} 個項目
                  </p>
                </div>
                <button className="text-btn" onClick={() => setPendingSnap(s.key)} aria-label={`還原 ${dateTime(s.createdAt)} 的備份`}>
                  還原
                </button>
              </div>
              {pendingSnap === s.key ? (
                <div className="confirm-box">
                  <p className="t13">還原會用這份備份取代目前所有資料，確定嗎？</p>
                  <div className="btn-row">
                    <button className="btn btn-ghost" onClick={() => setPendingSnap(null)}>
                      取消
                    </button>
                    <button className="btn btn-danger grow2" onClick={() => doRestoreSnap(s.key)}>
                      確定還原
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          ))}
        </div>

        <div className="card stack10">
          <p className="t15 w500">備份檔</p>
          <p className="t13 muted">
            所有資料只存在這支手機上。換手機、或不小心刪掉主畫面圖示時，資料會一起消失，出國前後建議各備份一次，存到雲端硬碟或傳給自己。
          </p>
          <p className="t13 muted">
            目前：{counts?.trips ?? 0} 趟行程 · {counts?.items ?? 0} 個項目 · {counts?.people ?? 0} 位需求人{usage ? ` · 約 ${usage}` : ''}
            {persisted === true ? ' · 已設為持久保存' : ''}
          </p>
          <p className={'hint' + (lastExport && changedSinceExport ? ' danger' : '')}>
            上次匯出：{lastExport ? dateTime(lastExport) + (changedSinceExport ? '，之後資料有改動' : '，之後沒有改動') : '尚未匯出過'}
          </p>
          <button className="btn btn-primary" onClick={doExport}>
            匯出備份檔
          </button>
          <button className="btn btn-ghost" onClick={() => fileRef.current?.click()}>
            從備份檔還原
          </button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json,.json"
            hidden
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) setPendingFile(f);
              e.target.value = '';
            }}
          />
          {pendingFile ? (
            <div className="confirm-box">
              <p className="t13">還原會用「{pendingFile.name}」取代這支手機上目前所有資料，確定嗎？</p>
              <div className="btn-row">
                <button className="btn btn-ghost" onClick={() => setPendingFile(null)}>
                  取消
                </button>
                <button className="btn btn-danger grow2" onClick={doImport}>
                  確定還原
                </button>
              </div>
            </div>
          ) : null}
        </div>

        <div className="card stack10">
          <p className="t15 w500">需求人</p>
          {people && people.length > 0 ? (
            people.map((p) => (
              <div key={p.id} className="row center gap8">
                <span className="grow t15">{p.name}</span>
                <button className="icon-btn plain" aria-label={`修改 ${p.name}`} onClick={() => renamePerson(p.id, p.name)}>
                  <Icon name="edit" size={18} stroke={2} />
                </button>
                <button className="icon-btn plain" aria-label={`刪除 ${p.name}`} onClick={() => removePerson(p.id, p.name)}>
                  <Icon name="trash" size={18} stroke={2} />
                </button>
              </div>
            ))
          ) : (
            <p className="t13 muted">新增代購時就能順手建立需求人。</p>
          )}
        </div>

        <p className="t12 muted center-text">代購小幫手 · 純離線版 · 資料不會上傳</p>
      </div>
    </div>
  );
}
