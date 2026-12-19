import { Fragment } from 'react';
import type { ExpenseCategoryTotal } from '../types';

interface Props {
  data: ExpenseCategoryTotal[];
  // Bar colour; expenses are red by default, income passes the accent.
  color?: string;
}

// Room kept to the right of the longest bar for its amount label.
const AMOUNT_ROOM = '90px';

// Horizontal bar per category. Laid out with HTML rather than a fixed-size SVG
// so long names wrap instead of being cut off, and the amount beside the
// longest bar always has room.
export default function ExpensesByCategoryChart({ data, color = 'var(--error)' }: Props) {
  const maxValue = Math.max(...data.map((d) => d.total), 0);

  return (
    <div
      style={{
        display: 'grid',
        gridTemplateColumns: 'fit-content(45%) minmax(0, 1fr)',
        columnGap: 10,
        rowGap: 8,
        alignItems: 'center',
        fontSize: '0.8rem',
        marginTop: 12,
      }}
    >
      {data.map((d) => {
        const share = maxValue > 0 ? Math.max(d.total, 0) / maxValue : 0;
        return (
          <Fragment key={d.category}>
            <div style={{ textAlign: 'right', color: 'var(--ink)', overflowWrap: 'anywhere', lineHeight: 1.25 }}>
              {d.category}
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
              <div
                title={`${d.category} — £${d.total.toFixed(2)}`}
                style={{
                  flex: 'none',
                  width: `calc((100% - ${AMOUNT_ROOM}) * ${share})`,
                  minWidth: 2,
                  height: 18,
                  borderRadius: 3,
                  background: color,
                }}
              />
              <span style={{ color: 'var(--muted)', whiteSpace: 'nowrap' }}>£{d.total.toFixed(2)}</span>
            </div>
          </Fragment>
        );
      })}
    </div>
  );
}
