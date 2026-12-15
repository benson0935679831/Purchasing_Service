import { useState, type ReactNode } from 'react';
import { Sheet } from '../components/ui';
import { getPref, setPref } from '../prefs';

const INK = '#1C1B19';
const MUTED = '#6B6862';
const LINE = '#D9D6CF';
const ACCENT = '#0E7C66';
const DANGER = '#B42318';

function Art({ label, children }: { label: string; children: ReactNode }) {
  return (
    <svg className="guide-art" viewBox="0 0 320 170" role="img" aria-label={label}>
      {children}
    </svg>
  );
}

interface TextProps {
  x: number;
  y: number;
  children: ReactNode;
  size?: number;
  fill?: string;
  bold?: boolean;
  anchor?: 'middle' | 'end';
}

function T({ x, y, children, size = 12, fill = INK, bold, anchor }: TextProps) {
  return (
    <text x={x} y={y} fontSize={size} fill={fill} fontWeight={bold ? 700 : 400} textAnchor={anchor}>
      {children}
    </text>
  );
}

/** 示意用的商品圖 */
function Photo({ x, y, s }: { x: number; y: number; s: number }) {
  return (
    <g transform={`translate(${x} ${y}) scale(${s / 40})`}>
      <rect width="40" height="40" rx="8" fill="#FBF0D9" />
      <path d="M11 16h18l-2 16H13z" fill="#E0A83A" />
      <path d="M15.5 16v-2a4.5 4.5 0 0 1 9 0v2" fill="none" stroke="#8A5A00" strokeWidth="2" />
    </g>
  );
}

/** 示意「點這裡」 */
function Tap({ x, y }: { x: number; y: number }) {
  return (
    <g>
      <circle cx={x} cy={y} r="6" fill={DANGER} fillOpacity="0.85" />
      <circle cx={x} cy={y} r="11" fill="none" stroke={DANGER} strokeWidth="2" strokeOpacity="0.5" />
    </g>
  );
}

const STEPS: { title: string; text: string; art: ReactNode }[] = [
  {
    title: '1. 建立行程',
    text: '在首頁按右上角「＋」，填入行程名稱、日期、當地幣別和匯率。',
    art: (
      <Art label="在首頁按右上角的加號建立行程">
        <T x={40} y={42} size={18} bold>
          我的行程
        </T>
        <circle cx="260" cy="34" r="17" fill={INK} />
        <path d="M260 27v14M253 34h14" stroke="#FFF" strokeWidth="2.4" strokeLinecap="round" />
        <Tap x={274} y={48} />
        <rect x="40" y="68" width="240" height="80" rx="14" fill={INK} />
        <T x={56} y={96} size={17} fill="#FFF" bold>
          東京
        </T>
        <T x={56} y={114} fill="#C9C6BE">
          3/10 – 3/15 · 日圓
        </T>
        <rect x="56" y="128" width="208" height="6" rx="3" fill="#4A4843" />
        <rect x="56" y="128" width="90" height="6" rx="3" fill="#5FD3B8" />
      </Art>
    )
  },
  {
    title: '2. 加入代購項目',
    text: '在聊天室複製朋友傳的商品圖，到「新增代購」按「貼上剪貼簿」，再選需求人和數量。',
    art: (
      <Art label="把聊天室的商品圖片貼到新增代購">
        <rect x="24" y="24" width="112" height="122" rx="14" fill="#FFF" stroke={LINE} />
        <T x={38} y={46} fill={MUTED}>
          聊天室
        </T>
        <Photo x={38} y={56} s={52} />
        <rect x="38" y="116" width="84" height="20" rx="10" fill="#E6F2EF" />
        <T x={80} y={130} size={11} anchor="middle">
          幫我買這個！
        </T>
        <path d="M145 85h25M162 77l8 8-8 8" fill="none" stroke={ACCENT} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <rect x="180" y="24" width="116" height="122" rx="14" fill="#FFF" stroke={LINE} />
        <T x={194} y={46} fill={MUTED}>
          新增代購
        </T>
        <Photo x={194} y={56} s={40} />
        <T x={242} y={72} bold>
          小美
        </T>
        <T x={242} y={90} fill={MUTED}>
          數量 2
        </T>
        <rect x="194" y="110" width="88" height="26" rx="8" fill={ACCENT} />
        <T x={238} y={127} fill="#FFF" anchor="middle">
          貼上剪貼簿
        </T>
      </Art>
    )
  },
  {
    title: '3. 買到了，填入單價',
    text: '按「買到了」輸入一件的價格，會自動乘上數量算出總價，並換算成台幣。',
    art: (
      <Art label="輸入單價 500，數量 2，總價 1000">
        <rect x="24" y="16" width="272" height="54" rx="14" fill="#FFF" stroke={LINE} />
        <Photo x={34} y={25} s={36} />
        <T x={82} y={41} size={13} bold>
          東京香蕉
        </T>
        <T x={82} y={58} fill={MUTED}>
          ×2 · 小美
        </T>
        <rect x="218" y="29" width="62" height="28" rx="8" fill="#FFF" stroke={ACCENT} strokeWidth="1.5" />
        <T x={249} y={47} fill={ACCENT} anchor="middle">
          買到了
        </T>
        <Tap x={276} y={58} />
        <rect x="24" y="84" width="272" height="70" rx="14" fill="#FFF" stroke={ACCENT} strokeWidth="1.5" />
        <T x={64} y={106} fill={MUTED} anchor="middle">
          單價
        </T>
        <T x={64} y={134} size={20} bold anchor="middle">
          ¥500
        </T>
        <T x={112} y={133} size={16} fill={MUTED} anchor="middle">
          ×
        </T>
        <T x={148} y={106} fill={MUTED} anchor="middle">
          數量
        </T>
        <T x={148} y={134} size={20} bold anchor="middle">
          2
        </T>
        <T x={184} y={133} size={16} fill={MUTED} anchor="middle">
          ＝
        </T>
        <T x={240} y={106} fill={MUTED} anchor="middle">
          總價
        </T>
        <T x={240} y={134} size={20} bold fill={ACCENT} anchor="middle">
          ¥1,000
        </T>
      </Art>
    )
  },
  {
    title: '4. 左滑刪除',
    text: '不用買了？在清單上把項目往左滑，再按「刪除」。點項目本身則可以編輯內容。',
    art: (
      <Art label="把清單項目往左滑，露出刪除按鈕">
        <rect x="24" y="36" width="272" height="64" rx="14" fill={DANGER} />
        <T x={264} y={73} size={14} fill="#FFF" bold anchor="middle">
          刪除
        </T>
        <path d="M232 36H38a14 14 0 0 0-14 14v36a14 14 0 0 0 14 14h194z" fill="#FFF" stroke={LINE} />
        <Photo x={36} y={48} s={40} />
        <T x={88} y={65} size={13} bold>
          東京香蕉
        </T>
        <T x={88} y={83} fill={MUTED}>
          ×2 · 小美
        </T>
        <path d="M212 128h-84M140 118l-12 10 12 10" fill="none" stroke={ACCENT} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
        <circle cx="218" cy="128" r="7" fill={ACCENT} />
      </Art>
    )
  },
  {
    title: '5. 結算並分享',
    text: '在清單右上角按「結算」，自動算好每個人要付多少，一鍵分享到聊天室。',
    art: (
      <Art label="依需求人結算金額並分享">
        {[
          { y: 20, name: '小美', count: '2 項', twd: 'NT$ 420', bg: '#F7E6EC', ink: '#9A2F57' },
          { y: 72, name: '阿明', count: '1 項', twd: 'NT$ 630', bg: '#E4EEF9', ink: '#1F4E8C' }
        ].map((p) => (
          <g key={p.name}>
            <rect x="24" y={p.y} width="272" height="44" rx="12" fill="#FFF" stroke={LINE} />
            <circle cx="48" cy={p.y + 22} r="13" fill={p.bg} />
            <T x={48} y={p.y + 26} fill={p.ink} bold anchor="middle">
              {p.name.slice(0, 1)}
            </T>
            <T x={70} y={p.y + 27} size={13} bold>
              {p.name}
            </T>
            <T x={104} y={p.y + 27} fill={MUTED}>
              {p.count}
            </T>
            <T x={282} y={p.y + 27} size={14} bold anchor="end">
              {p.twd}
            </T>
          </g>
        ))}
        <rect x="64" y="126" width="192" height="32" rx="10" fill={ACCENT} />
        <T x={160} y={147} size={13} fill="#FFF" bold anchor="middle">
          分享到聊天室
        </T>
      </Art>
    )
  }
];

/** 使用流程說明；關閉時記住下次開啟 App 是否還要顯示 */
export function GuideSheet({ onClose }: { onClose: () => void }) {
  const [step, setStep] = useState(0);
  const [hide, setHide] = useState(() => getPref('guideHidden') === '1');
  const s = STEPS[step];
  const last = step === STEPS.length - 1;

  const close = () => {
    setPref('guideHidden', hide ? '1' : null);
    onClose();
  };

  return (
    <Sheet open onClose={close} label="使用說明">
      <div className="row between">
        <h2 className="sheet-title">使用說明</h2>
        <button className="text-btn muted-btn" onClick={close}>
          關閉
        </button>
      </div>
      {s.art}
      <div className="guide-text" aria-live="polite">
        <p className="t16 w700">{s.title}</p>
        <p className="t14 muted">{s.text}</p>
      </div>
      <div className="guide-dots" role="img" aria-label={`第 ${step + 1} 步，共 ${STEPS.length} 步`}>
        {STEPS.map((x, i) => (
          <span key={x.title} className={i === step ? 'on' : ''} />
        ))}
      </div>
      <label className="switch-row">
        <input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} />
        <span>下次開啟時不再顯示（可從首頁「？」重看）</span>
      </label>
      <div className="btn-row">
        <button className="btn btn-ghost" disabled={step === 0} onClick={() => setStep(step - 1)}>
          上一步
        </button>
        <button className="btn btn-primary grow2" onClick={() => (last ? close() : setStep(step + 1))}>
          {last ? '開始使用' : '下一步'}
        </button>
      </div>
    </Sheet>
  );
}
