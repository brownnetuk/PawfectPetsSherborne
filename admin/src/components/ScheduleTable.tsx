import { scheduleFor } from '../pdf/invoicePdf';
import type { QuoteBoardingPlan, QuoteDayCarePlan, QuoteVisitPlan } from '../types';

interface Props {
  visitPlan?: QuoteVisitPlan | null;
  dayCarePlan?: QuoteDayCarePlan | null;
  boardingPlan?: QuoteBoardingPlan | null;
}

// The schedule table shown inside a document's Notes section for a quote
// carrying a Visits/Day Care/Boarding plan (and the invoices converted from
// them) -- a record only ever has one of the three. Visits and Day Care list
// every booked day (Date / Time / Visits); Boarding is label/value rows. The
// rows come from the PDF builder's scheduleFor, so screen and PDF match.
export default function ScheduleTable({ visitPlan, dayCarePlan, boardingPlan }: Props) {
  const schedule = scheduleFor({ visitPlan, dayCarePlan, boardingPlan });
  if (!schedule) return null;

  return (
    <div style={{ marginTop: 10 }}>
      <div style={{ fontWeight: 700, fontSize: '0.82rem', marginBottom: 4 }}>{schedule.title}</div>
      <table style={{ borderCollapse: 'collapse', fontSize: '0.82rem' }}>
        {schedule.columns && (
          <thead>
            <tr>
              {schedule.columns.map((c) => (
                <th key={c} style={{ border: '1px solid var(--border, #e3e8de)', padding: '4px 10px', textAlign: 'left', color: 'var(--muted)' }}>
                  {c}
                </th>
              ))}
            </tr>
          </thead>
        )}
        <tbody>
          {schedule.rows.map((cells, r) => (
            <tr key={r}>
              {cells.map((cell, i) => (
                <td
                  key={i}
                  style={{
                    border: '1px solid var(--border, #e3e8de)',
                    padding: '4px 10px',
                    fontWeight: i === 0 ? 600 : undefined,
                    color: i === 0 ? undefined : 'var(--muted)',
                  }}
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
