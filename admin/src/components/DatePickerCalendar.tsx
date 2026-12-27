import { useState } from 'react';
import { addDays, dateKey, parseYmd } from '../utils/visitPlan';
import { dayTypeFor } from '../utils/productAvailability';
import { niceDate } from '../utils/dayPicks';
import type { BankHoliday } from '../types';

const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];
const WEEKDAYS = ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'];

type Props = {
  bankHolidays?: BankHoliday[];
  // Days that can't be booked (e.g. Annual Leave), with the reason shown on hover.
  blockedReason?: (key: string) => string | undefined;
  // Small text under a chosen day's number (AM/PM, Full/Half, a time).
  subLabel?: (key: string) => string | undefined;
} & (
  | {
      // Pick separate days: a click adds or removes one day, Shift+click adds
      // every day from the last one clicked.
      mode: 'multi';
      selected: string[];
      onChange: (next: string[]) => void;
      hint?: string;
    }
  | {
      // Pick a start and end day (Boarding).
      mode: 'range';
      start: string;
      end: string;
      onChange: (start: string, end: string) => void;
      startWord?: string;
      endWord?: string;
    }
);

// The month calendar behind New Booking's and the quote form's "Show
// calendar". Dates in and out are 'YYYY-MM-DD'.
export default function DatePickerCalendar(props: Props) {
  const today = dateKey(new Date());
  const first = props.mode === 'multi' ? [...props.selected].sort()[0] : props.start;
  const [view, setView] = useState(() => {
    const d = first ? parseYmd(first) : new Date();
    return { y: d.getFullYear(), m: d.getMonth() };
  });
  const [anchor, setAnchor] = useState('');
  const [pickingEnd, setPickingEnd] = useState(false);
  const [hover, setHover] = useState('');

  const selectedSet = props.mode === 'multi' ? new Set(props.selected) : new Set<string>();

  function click(key: string, shift: boolean) {
    if (props.mode === 'multi') {
      const next = new Set(props.selected);
      if (shift && anchor && anchor !== key) {
        const [a, b] = anchor < key ? [anchor, key] : [key, anchor];
        for (let d = parseYmd(a); dateKey(d) <= b; d = addDays(d, 1)) {
          const k = dateKey(d);
          if (!props.blockedReason?.(k)) next.add(k);
        }
      } else if (next.has(key)) {
        next.delete(key);
      } else {
        next.add(key);
      }
      setAnchor(key);
      props.onChange([...next].sort());
      return;
    }
    const { start } = props;
    if (!pickingEnd || !start) {
      props.onChange(key, props.end && props.end >= key ? props.end : '');
      setPickingEnd(true);
    } else if (key < start) {
      props.onChange(key, props.end);
    } else {
      props.onChange(start, key);
      setPickingEnd(false);
    }
    setHover('');
  }

  const lead = (new Date(view.y, view.m, 1).getDay() + 6) % 7;
  const count = new Date(view.y, view.m + 1, 0).getDate();
  const cells: (string | null)[] = [...Array(lead).fill(null)];
  for (let d = 1; d <= count; d++) cells.push(dateKey(new Date(view.y, view.m, d)));

  const range = props.mode === 'range' ? props : null;
  const previewEnd = range && pickingEnd && range.start && !range.end && hover > range.start ? hover : '';

  let hint: string;
  if (props.mode === 'multi') {
    hint = props.hint ?? 'Click days to add or remove them. Hold Shift and click to add every day in between.';
  } else if (pickingEnd && props.start) {
    hint = `Now click the ${props.endWord ?? 'last day'}`;
  } else if (props.start && props.end) {
    hint = 'Click a day to start again';
  } else {
    hint = `Click the ${props.startWord ?? 'first day'}`;
  }

  function move(delta: number) {
    setView((v) => {
      const d = new Date(v.y, v.m + delta, 1);
      return { y: d.getFullYear(), m: d.getMonth() };
    });
  }

  return (
    <div className="dp-card">
      <div className="dp-head">
        <button type="button" className="dp-nav" aria-label="Previous month" onClick={() => move(-1)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="M15 6l-6 6 6 6" />
          </svg>
        </button>
        <div className="dp-title">
          {MONTHS[view.m]} {view.y}
        </div>
        <button type="button" className="dp-nav" aria-label="Next month" onClick={() => move(1)}>
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" aria-hidden="true">
            <path d="M9 6l6 6-6 6" />
          </svg>
        </button>
      </div>
      <div className="dp-hint">{hint}</div>
      <div className="dp-grid dp-weekdays">
        {WEEKDAYS.map((w) => (
          <div key={w}>{w}</div>
        ))}
      </div>
      <div className={`dp-grid${props.mode === 'multi' ? ' dp-gap' : ''}`} onMouseLeave={() => setHover('')}>
        {cells.map((key, i) => {
          if (!key) return <div key={`b${i}`} />;
          const bankHoliday = !!props.bankHolidays && dayTypeFor(parseYmd(key), props.bankHolidays) === 'bank_holiday';
          const blockedReason = props.blockedReason?.(key);
          let on = false;
          let cls = 'dp-day';
          if (props.mode === 'multi') {
            on = selectedSet.has(key);
          } else {
            const isStart = key === props.start;
            const isEnd = !!props.end && key === props.end;
            on = isStart || isEnd;
            if (on && props.start && props.end && props.start !== props.end) cls += isStart ? ' dp-start' : ' dp-end';
            else if (props.start && props.end && key > props.start && key < props.end) cls += ' dp-between';
            else if (previewEnd && key > props.start && key <= previewEnd) cls += key === previewEnd ? ' dp-preview dp-end' : ' dp-preview';
          }
          if (on) cls += ' dp-on';
          else if (bankHoliday) cls += ' dp-holiday';
          if (key === today && !on) cls += ' dp-today';
          if (key < today && !on) cls += ' dp-past';
          if (blockedReason) cls += ' dp-blocked';
          const sub = on ? props.subLabel?.(key) : undefined;
          const label = `${niceDate(key)}${bankHoliday ? ', bank holiday' : ''}${blockedReason ? `, ${blockedReason}` : ''}`;
          return (
            <button
              key={key}
              type="button"
              className={cls}
              aria-label={label}
              aria-pressed={props.mode === 'multi' ? on : undefined}
              title={blockedReason ?? (bankHoliday ? 'Bank holiday' : undefined)}
              disabled={!!blockedReason}
              onClick={(e) => click(key, e.shiftKey)}
              onMouseEnter={() => {
                if (range && pickingEnd && range.start && !range.end) setHover(key);
              }}
            >
              <span>{Number(key.slice(8))}</span>
              <span className="dp-sub">{sub ?? ''}</span>
            </button>
          );
        })}
      </div>
      <div className="dp-legend">
        <span>
          <span className="dp-key dp-key-today" />
          Today
        </span>
        <span>
          <span className="dp-key dp-key-holiday" />
          Bank holiday
        </span>
      </div>
    </div>
  );
}
