import { diffDays, isFullDayCare, niceDate } from '../utils/dayPicks';
import type { DayCareDayPick, VisitDayPick } from '../utils/dayPicks';
import type { VisitCount, VisitDuration, VisitTime } from '../utils/visitPlan';

// What the parent resolved for one row: the product's name, or (no product
// set up for that mix) the reason shown in red instead.
export interface RowProduct {
  name: string | null;
  missing?: string;
  // Set on the two halves of a 2-visit day whose AM and PM lengths differ.
  label?: 'AM' | 'PM';
}

type Props =
  | {
      kind: 'visits';
      picks: VisitDayPick[];
      onChange: (next: VisitDayPick[]) => void;
      // One product, or two (AM and PM) for a day split by visit length.
      productFor: (pick: VisitDayPick) => RowProduct[];
    }
  | {
      kind: 'dayCare';
      picks: DayCareDayPick[];
      onChange: (next: DayCareDayPick[]) => void;
      productFor: (pick: DayCareDayPick) => RowProduct;
    };

const VISIT_COLS = 'minmax(96px, 1.1fr) 72px 120px 104px minmax(140px, 2fr) 34px';
const DAY_CARE_COLS = 'minmax(110px, 1.1fr) 90px 100px minmax(140px, 2fr) 34px';

function sortByDate<T extends { date: string }>(picks: T[]): T[] {
  return [...picks].sort((a, b) => a.date.localeCompare(b.date));
}

function Check({ ok }: { ok: boolean }) {
  return (
    <span className="dp-check" aria-hidden="true">
      {ok ? (
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round">
          <path d="M5 12.5l4.5 4.5L19 7.5" />
        </svg>
      ) : (
        <svg width="11" height="11" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3.2" strokeLinecap="round">
          <path d="M12 6v8M12 18h.01" />
        </svg>
      )}
    </span>
  );
}

function RemoveButton({ label, onClick }: { label: string; onClick: () => void }) {
  return (
    <button type="button" className="dp-remove" aria-label={label} onClick={onClick}>
      <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
        <path d="M6 6l12 12M18 6L6 18" />
      </svg>
    </button>
  );
}

// The "Dates and products" table under the calendar: one row per picked day,
// with what can vary day to day and the product that follows from it.
export default function DayPicksTable(props: Props) {
  const dates = props.picks.map((p) => p.date).sort();
  const count = dates.length;

  function gapBefore(i: number) {
    if (i === 0) return null;
    const gap = diffDays(dates[i - 1], dates[i]) - 1;
    if (gap <= 0) return null;
    return <div className="dp-gap-line">{gap === 1 ? '1 day not booked' : `${gap} days not booked`}</div>;
  }

  function product(p: RowProduct) {
    const text = p.name ?? 'No product set up for this';
    return (
      <div className={`dp-product${p.name ? '' : ' dp-missing'}`}>
        <Check ok={!!p.name} />
        <span title={p.name ?? p.missing}>{p.label ? `${p.label}: ${text}` : text}</span>
      </div>
    );
  }

  const durationOptions = (
    <>
      <option value="20">20 minutes</option>
      <option value="30">30 minutes</option>
      <option value="40">40 minutes</option>
    </>
  );

  let body: React.ReactNode;
  let bulk: React.ReactNode;
  let total: string;
  const breakdown = new Map<string, number>();
  let missingCount = 0;

  if (props.kind === 'visits') {
    const { onChange, productFor } = props;
    const sorted = sortByDate(props.picks);
    const update = (date: string, patch: Partial<VisitDayPick>) =>
      onChange(
        sorted.map((p) => {
          if (p.date !== date) return p;
          const next = { ...p, ...patch };
          if (next.visits === '2') delete next.visitTime;
          if (next.visits === '1' || next.pmDuration === next.duration) delete next.pmDuration;
          return next;
        }),
      );
    // "Set every day to" a duration sets both visits of a 2-visit day.
    const setAll = (patch: Partial<VisitDayPick>) =>
      onChange(
        sorted.map((p) => {
          const next = { ...p, ...patch };
          if (next.visits === '2') delete next.visitTime;
          if (next.visits === '1' || patch.duration) delete next.pmDuration;
          return next;
        }),
      );
    let visits = 0;
    body = sorted.map((pick, i) => {
      const rows = productFor(pick);
      for (const p of rows) {
        if (p.name) {
          breakdown.set(p.name, (breakdown.get(p.name) ?? 0) + 1);
          visits += rows.length > 1 ? 1 : Number(pick.visits);
        } else missingCount++;
      }
      const two = pick.visits === '2';
      const nice = niceDate(pick.date);
      return (
        <div key={pick.date}>
          {gapBefore(i)}
          <div className={`dp-row${i % 2 ? '' : ' dp-row-alt'}`} style={{ gridTemplateColumns: VISIT_COLS }}>
            <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{nice}</div>
            <select
              aria-label={`Number of visits on ${nice}`}
              value={pick.visits}
              onChange={(e) => update(pick.date, { visits: e.target.value as VisitCount })}
            >
              <option value="1">1</option>
              <option value="2">2</option>
            </select>
            {two ? (
              // A 2-visit day: one length for the AM visit, one for the PM.
              <div className="dp-stack">
                <select
                  aria-label={`AM visit duration on ${nice}`}
                  value={pick.duration}
                  onChange={(e) =>
                    update(pick.date, {
                      duration: e.target.value as VisitDuration,
                      pmDuration: pick.pmDuration ?? pick.duration,
                    })
                  }
                >
                  {durationOptions}
                </select>
                <select
                  aria-label={`PM visit duration on ${nice}`}
                  value={pick.pmDuration ?? pick.duration}
                  onChange={(e) => update(pick.date, { pmDuration: e.target.value as VisitDuration })}
                >
                  {durationOptions}
                </select>
              </div>
            ) : (
              <select
                aria-label={`Visit duration on ${nice}`}
                value={pick.duration}
                onChange={(e) => update(pick.date, { duration: e.target.value as VisitDuration })}
              >
                {durationOptions}
              </select>
            )}
            {two ? (
              <div className="dp-stack">
                <div className="dp-ampm-tag">AM</div>
                <div className="dp-ampm-tag">PM</div>
              </div>
            ) : (
              <select
                aria-label={`AM or PM on ${nice}`}
                value={pick.visitTime ?? ''}
                onChange={(e) => update(pick.date, { visitTime: (e.target.value || undefined) as VisitTime | undefined })}
              >
                <option value="">Any time</option>
                <option value="AM">AM</option>
                <option value="PM">PM</option>
              </select>
            )}
            <div className="dp-stack">
              {rows.map((p) => (
                <div key={p.label ?? 'day'}>{product(p)}</div>
              ))}
            </div>
            <RemoveButton label={`Remove ${nice}`} onClick={() => onChange(sorted.filter((x) => x.date !== pick.date))} />
          </div>
        </div>
      );
    });
    bulk = (
      <>
        <select aria-label="Visits for every day" value="" onChange={(e) => e.target.value && setAll({ visits: e.target.value as VisitCount })}>
          <option value="">Visits…</option>
          <option value="1">1 visit</option>
          <option value="2">2 visits</option>
        </select>
        <select
          aria-label="Duration for every day"
          value=""
          onChange={(e) => e.target.value && setAll({ duration: e.target.value as VisitDuration })}
        >
          <option value="">Duration…</option>
          {durationOptions}
        </select>
      </>
    );
    total = `${count} ${count === 1 ? 'day' : 'days'} · ${visits} ${visits === 1 ? 'visit' : 'visits'}`;
  } else {
    const { onChange, productFor } = props;
    const sorted = sortByDate(props.picks);
    const update = (date: string, patch: Partial<DayCareDayPick>) =>
      onChange(sorted.map((p) => (p.date === date ? { ...p, ...patch } : p)));
    body = sorted.map((pick, i) => {
      const p = productFor(pick);
      if (p.name) breakdown.set(p.name, (breakdown.get(p.name) ?? 0) + 1);
      else missingCount++;
      const nice = niceDate(pick.date);
      return (
        <div key={pick.date}>
          {gapBefore(i)}
          <div className={`dp-row${i % 2 ? '' : ' dp-row-alt'}`} style={{ gridTemplateColumns: DAY_CARE_COLS }}>
            <div style={{ fontWeight: 600, fontSize: '0.9rem' }}>{nice}</div>
            <select
              aria-label={`Drop off on ${nice}`}
              value={pick.dropOffPeriod}
              onChange={(e) => update(pick.date, { dropOffPeriod: e.target.value as VisitTime })}
            >
              <option value="AM">AM</option>
              <option value="PM">PM</option>
            </select>
            <select
              aria-label={`Collection on ${nice}`}
              value={pick.collectionPeriod}
              onChange={(e) => update(pick.date, { collectionPeriod: e.target.value as VisitTime })}
            >
              <option value="AM">AM</option>
              <option value="PM">PM</option>
            </select>
            {product(p)}
            <RemoveButton label={`Remove ${nice}`} onClick={() => onChange(sorted.filter((x) => x.date !== pick.date))} />
          </div>
        </div>
      );
    });
    bulk = (
      <select
        aria-label="Full or half day for every day"
        value=""
        onChange={(e) => {
          const v = e.target.value;
          if (!v) return;
          onChange(
            sortByDate(props.picks).map((p): DayCareDayPick =>
              v === 'full'
                ? { ...p, dropOffPeriod: 'AM', collectionPeriod: 'PM' }
                : isFullDayCare(p)
                  ? { ...p, collectionPeriod: 'AM' }
                  : p,
            ),
          );
        }}
      >
        <option value="">Length…</option>
        <option value="full">Full Day</option>
        <option value="half">Half Day</option>
      </select>
    );
    total = `${count} ${count === 1 ? 'day' : 'days'}`;
  }

  const breakdownText = [
    ...[...breakdown].map(([name, n]) => `${n} × ${name}`),
    ...(missingCount ? [`${missingCount} without a product`] : []),
  ].join(', ');

  return (
    <div style={{ borderTop: '1px solid var(--border)', marginTop: 18, paddingTop: 16 }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, flexWrap: 'wrap', marginBottom: 10 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <h3 style={{ margin: 0, fontSize: '1rem' }}>Dates and products</h3>
          <span className="dp-count">
            {count === 1 ? '1 day' : `${count} days`}
          </span>
        </div>
        {count > 0 && (
          <div className="dp-bulk">
            <span style={{ fontSize: '0.82rem', fontWeight: 600, whiteSpace: 'nowrap' }}>Set every day to</span>
            {bulk}
            <button type="button" className="btn-link" onClick={() => props.onChange([])} style={{ whiteSpace: 'nowrap' }}>
              Clear all
            </button>
          </div>
        )}
      </div>
      {count === 0 ? (
        <div className="dp-empty">No days picked yet. Click days on the calendar and each one appears here with its product.</div>
      ) : (
        <>
          <div className="dp-table-head" style={{ gridTemplateColumns: props.kind === 'visits' ? VISIT_COLS : DAY_CARE_COLS }}>
            <div>Date</div>
            {props.kind === 'visits' ? (
              <>
                <div>Visits</div>
                <div>Duration</div>
                <div>AM/PM</div>
              </>
            ) : (
              <>
                <div>Drop off</div>
                <div>Collection</div>
              </>
            )}
            <div>Product (picked for you)</div>
            <div />
          </div>
          {body}
          <div className="dp-total">
            <div style={{ fontWeight: 700 }}>{total}</div>
            <div style={{ color: 'var(--muted)' }}>{breakdownText}</div>
          </div>
        </>
      )}
    </div>
  );
}
