import { Play, Pause, Radio, History } from 'lucide-react';
import { useMarket } from '../store/MarketContext';
import { RANGES } from '../engine/metrics';
import { dayLabel } from '../utils/format';
import { Segmented } from './ui';

export default function TimeSlider() {
  const { range, rangeId, setRange, cursor, setCursor, playing, setPlaying, isLive, N, cursorIdx, windowStart } = useMarket();
  const pos = cursor == null ? range.days - 1 : cursor;
  const label = isLive ? 'Live · today' : dayLabel(cursorIdx, N);

  return (
    <div className="flex flex-col gap-2 border-t border-line/70 px-4 py-3 sm:flex-row sm:items-center sm:gap-4" data-no-export="true">
      <div className="flex items-center gap-2">
        <button
          type="button"
          className="btn h-8 w-8 p-0"
          onClick={() => {
            if (playing) { setPlaying(false); return; }
            if (isLive) setCursor(0);
            setPlaying(true);
          }}
          aria-label={playing ? 'Pause replay' : 'Replay trend history'}
          title={playing ? 'Pause' : `Replay last ${range.label}`}
        >
          {playing ? <Pause size={14} /> : <Play size={14} />}
        </button>
        <Segmented options={RANGES} value={rangeId} onChange={setRange} />
      </div>
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <span className="num hidden w-14 shrink-0 text-[11px] text-faint sm:block">{dayLabel(windowStart, N)}</span>
        <input
          type="range"
          className="slider min-w-0 flex-1"
          min={0}
          max={range.days - 1}
          value={pos}
          onChange={(e) => {
            const v = Number(e.target.value);
            setPlaying(false);
            setCursor(v >= range.days - 1 ? null : v);
          }}
          aria-label="Time position"
        />
        <span className="num hidden w-10 shrink-0 text-right text-[11px] text-faint sm:block">Today</span>
      </div>
      <div className="flex items-center justify-between gap-2 sm:justify-end">
        <span className={`inline-flex min-w-[110px] items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold ${isLive ? 'bg-up/10 text-up' : 'bg-warn/10 text-warn'}`}>
          {isLive ? <Radio size={12} /> : <History size={12} />}
          {label}
        </span>
        {!isLive && (
          <button type="button" className="chip" onClick={() => { setPlaying(false); setCursor(null); }}>Back to live</button>
        )}
      </div>
    </div>
  );
}
