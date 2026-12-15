// 裝置上的簡單設定值（localStorage）；無法使用時當作沒有設定

const PREFIX = 'daigou-helper:';

type PrefKey =
  | 'guideHidden' // '1' = 開啟 App 時不再顯示使用說明
  | 'autoBackup' // 'on' / 'off'，沒有值 = 還沒詢問過使用者
  | 'lastModified' // 資料最後修改時間（毫秒）
  | 'lastExport' // 最後一次匯出備份檔的時間（毫秒）
  | 'backupError'; // 最近一次自動備份失敗的原因

export function getPref(key: PrefKey): string | null {
  try {
    return localStorage.getItem(PREFIX + key);
  } catch {
    return null;
  }
}

export function setPref(key: PrefKey, value: string | null) {
  try {
    if (value == null) localStorage.removeItem(PREFIX + key);
    else localStorage.setItem(PREFIX + key, value);
  } catch {
    /* 無法寫入就略過 */
  }
}
