import { useRef, useState, type PointerEvent, type ReactNode } from 'react';
import { Icon } from './ui';

const ACTION_WIDTH = 80;
const START_DISTANCE = 8; // 移動超過這個距離才判斷方向，避免一般點擊被當成滑動

/** 左滑露出刪除按鈕的清單列；同時只展開一列，由外層控制 open */
export function SwipeRow({
  open,
  onOpenChange,
  onDelete,
  deleteLabel,
  className,
  children
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onDelete: () => void;
  deleteLabel: string;
  className: string;
  children: ReactNode;
}) {
  const start = useRef<{ x: number; y: number } | null>(null);
  const swiped = useRef(false);
  const [drag, setDrag] = useState<number | null>(null);
  const base = open ? -ACTION_WIDTH : 0;
  const offset = drag ?? base;

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if (!e.isPrimary || e.button !== 0) return;
    start.current = { x: e.clientX, y: e.clientY };
    swiped.current = false;
  };

  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!start.current || !e.isPrimary) return;
    const dx = e.clientX - start.current.x;
    const dy = e.clientY - start.current.y;
    if (!swiped.current) {
      if (Math.max(Math.abs(dx), Math.abs(dy)) < START_DISTANCE) return;
      if (Math.abs(dy) >= Math.abs(dx)) {
        start.current = null; // 上下捲動，不處理
        return;
      }
      swiped.current = true;
      e.currentTarget.setPointerCapture(e.pointerId);
    }
    setDrag(Math.min(0, Math.max(-ACTION_WIDTH, base + dx)));
  };

  const finish = (commit: boolean) => {
    start.current = null;
    if (drag == null) return;
    if (commit) onOpenChange(drag < -ACTION_WIDTH / 2);
    setDrag(null);
  };

  return (
    <div className="swipe">
      <button className="swipe-delete" style={{ visibility: offset < 0 ? 'visible' : 'hidden' }} onClick={onDelete} aria-label={deleteLabel}>
        <Icon name="trash" size={20} stroke={2} />
        刪除
      </button>
      <div
        className={`swipe-content ${className}${drag != null ? ' dragging' : ''}`}
        style={{ transform: offset ? `translateX(${offset}px)` : undefined }}
        onPointerDown={onPointerDown}
        onPointerMove={onPointerMove}
        onPointerUp={() => finish(true)}
        onPointerCancel={() => finish(false)}
        onDragStart={(e) => e.preventDefault()}
        onClickCapture={(e) => {
          // 滑動結束、或已展開時的點擊不觸發內容；已展開時點內容等於收合
          if (!swiped.current && !open) return;
          e.preventDefault();
          e.stopPropagation();
          if (!swiped.current) onOpenChange(false);
          swiped.current = false;
        }}
      >
        {children}
      </div>
    </div>
  );
}
