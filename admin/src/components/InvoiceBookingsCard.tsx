import { useEffect, useState } from 'react';
import * as api from '../api/client';
import type { DayBooking, Invoice, InvoiceBookingChange, InvoiceBookingsOverview } from '../types';

// Invoices > an open invoice: the calendar bookings it bills. An invoice's
// booking lines are worked out from the bookings linked to it (one line per
// product, plus travel), and each line lists the days it covers. This card:
//  - lists those lines and their days, with "Tick bookings" to change which
//    bookings are on the invoice (LinkCalendarItemsModal);
//  - flags a sent invoice whose bookings changed after it went out, with
//    Update & resend / Bill the difference / Dismiss;
//  - flags an older invoice whose lines don't match its bookings, with the
//    likely fix first.

function money(n: number): string {
  return `£${Math.abs(n).toFixed(2)}`;
}
function signedMoney(n: number): string {
  return `${n < 0 ? '−' : '+'}${money(n)}`;
}
function dayLabel(ymd: string): string {
  return new Date(`${ymd}T12:00:00`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}
function bookingDay(b: DayBooking): string {
  return new Date(b.date).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}
function name(ref: { name: string } | string | undefined | null): string {
  return ref && typeof ref !== 'string' ? ref.name : '';
}

const CHANGE_CHIP: Record<InvoiceBookingChange['kind'], { label: string; bg: string; fg: string }> = {
  added: { label: 'Added', bg: '#e3f4ea', fg: '#1d6b3e' },
  removed: { label: 'Removed', bg: 'var(--error-light)', fg: 'var(--error)' },
  changed: { label: 'Changed', bg: 'var(--info-light)', fg: 'var(--info)' },
  moved: { label: 'Moved', bg: 'var(--info-light)', fg: 'var(--info)' },
};

function changeText(c: InvoiceBookingChange): string {
  const who = c.animals ? ` · ${c.animals}` : '';
  if (c.kind === 'moved') return `${c.toProduct ?? c.fromProduct ?? 'Booking'}: ${dayLabel(c.fromDate ?? c.date)} → ${dayLabel(c.date)}${who}`;
  if (c.kind === 'changed') {
    const from = `${c.fromQuantity && c.fromQuantity !== 1 ? `${c.fromQuantity} × ` : ''}${c.fromProduct ?? ''}`;
    const to = `${c.toQuantity && c.toQuantity !== 1 ? `${c.toQuantity} × ` : ''}${c.toProduct ?? ''}`;
    return `${dayLabel(c.date)} · ${from} → ${to}${who}`;
  }
  return `${dayLabel(c.date)} · ${c.kind === 'removed' ? c.fromProduct : c.toProduct}${who}`;
}

const box = (bg: string, border: string, fg: string): React.CSSProperties => ({
  background: bg,
  border: `1px solid ${border}`,
  color: fg,
  borderRadius: 'var(--radius-md)',
  padding: '14px 16px',
  marginBottom: 12,
  fontSize: '0.9rem',
  lineHeight: 1.45,
});
const actionRow: React.CSSProperties = { display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', marginTop: 8 };
const hint: React.CSSProperties = { fontSize: '0.8rem', opacity: 0.85 };
const listRow: React.CSSProperties = {
  display: 'flex',
  gap: 10,
  alignItems: 'center',
  padding: '6px 0',
  borderTop: '1px solid rgba(0,0,0,0.07)',
};

interface Props {
  invoice: Invoice;
  // Bumped by the page after anything that may have changed the invoice.
  refreshToken: number;
  // The invoice (or a new one) changed: reload the list and the preview.
  onChanged: (message?: string) => void;
  // Update & resend: the lines are rebuilt; open the Send dialog for it.
  onResend: (invoice: Invoice) => void;
  // Opens the tick list (LinkCalendarItemsModal).
  onTick: () => void;
  // Bill the difference made a new invoice: open it.
  onOpenInvoice: (invoice: Invoice) => void;
}

export default function InvoiceBookingsCard({ invoice, refreshToken, onChanged, onResend, onTick, onOpenInvoice }: Props) {
  const [data, setData] = useState<InvoiceBookingsOverview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    api
      .getInvoiceBookings(invoice._id)
      .then((d) => {
        if (cancelled) return;
        setData(d);
        setError(null);
      })
      .catch((err) => !cancelled && setError(err instanceof Error ? err.message : 'Failed to load the bookings'));
    return () => {
      cancelled = true;
    };
  }, [invoice._id, refreshToken]);

  async function run(key: string, fn: () => Promise<void>) {
    setBusy(key);
    setError(null);
    try {
      await fn();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Something went wrong');
    } finally {
      setBusy(null);
    }
  }

  if (!data) {
    return error ? <div className="error-banner">{error}</div> : null;
  }

  const { check, changes, preview, suggestions } = data;
  const lines = data.invoice.lineItems;
  const bookingLines = data.lines.filter((l) => l.kind !== 'manual');
  const difference = preview?.difference ?? 0;
  const sentWhen = data.invoice.status === 'paid' ? 'paid' : 'sent';

  return (
    <div>
      {error && <div className="error-banner">{error}</div>}

      {changes.length > 0 && (
        <div style={box('var(--warn-light)', '#e7dc6a', '#4d3e00')}>
          <strong style={{ fontSize: '0.98rem' }}>
            ⚠ {changes.length} booking change{changes.length === 1 ? '' : 's'} since this invoice was {sentWhen}
          </strong>
          <div style={{ marginTop: 2 }}>
            The customer has the version they were sent. Nothing on it has changed: choose what to do with the
            difference.
          </div>
          <div style={{ marginTop: 6 }}>
            {changes.map((c, i) => {
              const chip = CHANGE_CHIP[c.kind];
              return (
                <div key={i} style={listRow}>
                  <span className="badge" style={{ background: chip.bg, color: chip.fg }}>
                    {chip.label}
                  </span>
                  <span style={{ flex: 1, minWidth: 0 }}>{changeText(c)}</span>
                  {c.amount !== 0 && <strong>{signedMoney(c.amount)}</strong>}
                </div>
              );
            })}
            <div style={{ ...listRow, borderTop: '1.5px solid rgba(0,0,0,0.18)' }}>
              <strong style={{ flex: 1 }}>Difference</strong>
              <strong>{difference === 0 ? '£0.00' : signedMoney(difference)}</strong>
            </div>
          </div>
          <div style={actionRow}>
            <button
              className="btn btn-primary btn-sm"
              disabled={!!busy || check.status === 'custom'}
              onClick={() =>
                run('update', async () => {
                  const { invoice: updated } = await api.resolveInvoiceBookingChanges(invoice._id, 'update');
                  onChanged(`${updated.invoiceNumber} updated from its bookings.`);
                  onResend(updated);
                })
              }
            >
              {busy === 'update' ? 'Updating…' : 'Update & resend'}
            </button>
            <span style={hint}>
              {check.status === 'custom'
                ? 'This invoice’s lines were written by hand, so edit it instead.'
                : 'Rebuild the lines from the bookings, then email the corrected invoice.'}
            </span>
          </div>
          {difference > 0 && (
            <div style={actionRow}>
              <button
                className="btn btn-secondary btn-sm"
                disabled={!!busy}
                onClick={() =>
                  run('difference', async () => {
                    const { created } = await api.resolveInvoiceBookingChanges(invoice._id, 'difference');
                    onChanged(
                      created
                        ? `${created.invoiceNumber} created as a draft for ${money(created.total)}. ${invoice.invoiceNumber} stays as sent.`
                        : undefined,
                    );
                    if (created) onOpenInvoice(created);
                  })
                }
              >
                {busy === 'difference' ? 'Creating…' : 'Bill the difference'}
              </button>
              <span style={hint}>
                Leave {invoice.invoiceNumber} as sent and put the extra {money(difference)} on a new draft invoice.
              </span>
            </div>
          )}
          <div style={actionRow}>
            <button
              className="btn btn-secondary btn-sm"
              disabled={!!busy}
              onClick={() =>
                run('dismiss', async () => {
                  await api.resolveInvoiceBookingChanges(invoice._id, 'dismiss');
                  onChanged();
                })
              }
            >
              Dismiss
            </button>
            <span style={hint}>
              Keep it as it is{difference < 0 ? ' (for a refund, update it or record a credit note)' : ''}, for example
              if you’re not charging for the change.
            </span>
          </div>
        </div>
      )}

      {check.show && (
        <div style={box('var(--error-light)', '#f0b9c6', '#6d1730')}>
          <strong style={{ fontSize: '0.98rem' }}>The lines and the linked bookings don’t match</strong>
          <div style={{ marginTop: 6 }}>
            {check.problems.map((p) => (
              <div key={p.description} style={{ ...listRow, display: 'block' }}>
                <div>
                  <strong>{p.description}</strong>:{' '}
                  {p.summary ?? `${p.onLines} on the invoice, ${p.booked} from the linked bookings`}
                </div>
                {p.linked && <div style={{ fontSize: '0.85rem', marginTop: 2 }}>{p.linked}</div>}
                {(p.notes ?? []).map((n) => (
                  <div key={n} style={{ fontSize: '0.85rem', marginTop: 2 }}>
                    {n}
                  </div>
                ))}
              </div>
            ))}
            {(check.hints ?? []).map((h) => (
              <div key={h} style={{ ...listRow, display: 'block', fontStyle: 'italic' }}>
                {h}
              </div>
            ))}
            {suggestions.length > 0 && (
              <div style={listRow}>
                <span>
                  {suggestions.length} booking{suggestions.length === 1 ? ' isn’t' : 's aren’t'} linked to any invoice
                  yet: {suggestions.map((b) => `${bookingDay(b)} ${name(b.product as { name: string })}`).join(', ')}.
                </span>
              </div>
            )}
          </div>
          {suggestions.length > 0 && (
            <div style={actionRow}>
              <button
                className="btn btn-primary btn-sm"
                disabled={!!busy}
                onClick={() =>
                  run('link', async () => {
                    await api.setInvoiceBookings(invoice._id, { link: suggestions.map((b) => b._id), lines: 'keep' });
                    onChanged(`Linked ${suggestions.length} booking${suggestions.length === 1 ? '' : 's'} to ${invoice.invoiceNumber}.`);
                  })
                }
              >
                {busy === 'link' ? 'Linking…' : `Link the ${suggestions.length} booking${suggestions.length === 1 ? '' : 's'}`}
              </button>
              <span style={hint}>Most likely: the invoice already charges for them.</span>
            </div>
          )}
          {check.canRebuild && (
            <div style={actionRow}>
              <button
                className={`btn btn-sm ${suggestions.length > 0 ? 'btn-secondary' : 'btn-primary'}`}
                disabled={!!busy}
                onClick={() =>
                  run('rebuild', async () => {
                    await api.rebuildInvoiceLines(invoice._id);
                    onChanged(`${invoice.invoiceNumber}’s lines now match its bookings.`);
                  })
                }
              >
                {busy === 'rebuild' ? 'Rebuilding…' : 'Rebuild lines from bookings'}
              </button>
              <span style={hint}>Set each line to what’s booked. Your own lines (extras, discounts) stay.</span>
            </div>
          )}
          <div style={actionRow}>
            <button
              className="btn btn-secondary btn-sm"
              disabled={!!busy}
              onClick={() =>
                run('leave', async () => {
                  await api.dismissInvoiceLineCheck(invoice._id);
                  onChanged();
                })
              }
            >
              Leave as it is
            </button>
            <span style={hint}>Hide this warning for this invoice.</span>
          </div>
        </div>
      )}

      <div
        style={{
          border: '1px solid var(--border)',
          borderRadius: 'var(--radius-md)',
          background: '#fff',
          padding: '12px 16px',
          marginBottom: 12,
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <strong>Bookings on this invoice</strong>
          <span className="badge badge-confirmed">{data.bookings.length} linked</span>
          <span style={{ flex: 1 }} />
          {data.invoice.status !== 'cancelled' && (
            <button className="btn btn-secondary btn-sm" onClick={onTick}>
              Tick bookings…
            </button>
          )}
        </div>
        {data.bookings.length === 0 ? (
          <div style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: 8 }}>
            No calendar bookings are linked. Use Tick bookings to add the walks, visits or stays this invoice is for.
          </div>
        ) : check.status === 'custom' ? (
          <div style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: 8 }}>
            {data.bookings.length} booking{data.bookings.length === 1 ? '' : 's'} linked (
            {data.bookings.map(bookingDay).join(', ')}). This invoice’s lines were written by hand, for example from a
            quote, so they don’t follow the bookings.
          </div>
        ) : (
          <div style={{ marginTop: 6, fontSize: '0.88rem' }}>
            {bookingLines.map((l) => {
              const line = lines[l.index];
              return (
                <div key={l.index} style={listRow}>
                  <span style={{ minWidth: 0 }}>
                    <strong>{line.description}</strong>
                    {line.details && <span style={{ color: 'var(--muted)' }}> · {line.details}</span>}
                  </span>
                </div>
              );
            })}
            <div style={{ color: 'var(--muted)', fontSize: '0.8rem', marginTop: 6 }}>
              {['draft', 'scheduled'].includes(data.invoice.status)
                ? 'Lines follow the ticked bookings: tick or untick one and its line updates. Lines you add yourself are never changed.'
                : 'This invoice has gone to the customer, so it stays as sent. Booking changes are listed above for you to deal with.'}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
