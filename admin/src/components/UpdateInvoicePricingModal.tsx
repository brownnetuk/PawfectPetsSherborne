import { useEffect, useState } from 'react';
import * as api from '../api/client';
import type { InvoicePricingPreview } from '../api/client';
import Modal from './Modal';
import type { Invoice } from '../types';

interface Props {
  invoice: Invoice;
  onClose: () => void;
  onUpdated: (message: string) => void;
}

const money = (n: number) => `£${n.toFixed(2)}`;

// Actions › Update Invoice: reprices the invoice's lines with the customer's
// pricing overrides (Customer Defaults › Pricing Override). Shows exactly
// which lines change first; a sent invoice gets a warning, since the customer
// already has the old figures.
export default function UpdateInvoicePricingModal({ invoice, onClose, onUpdated }: Props) {
  const [preview, setPreview] = useState<InvoicePricingPreview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    api
      .getInvoicePricingPreview(invoice._id)
      .then(setPreview)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to check the pricing overrides'));
  }, [invoice._id]);

  async function handleUpdate() {
    setSaving(true);
    setError(null);
    try {
      const { changes } = await api.applyInvoicePricingOverrides(invoice._id);
      const lines = `${changes.length} line${changes.length === 1 ? '' : 's'}`;
      onUpdated(
        preview?.sent
          ? `${invoice.invoiceNumber} updated (${lines} repriced). Send it again so the customer has the new copy.`
          : `${invoice.invoiceNumber} updated: ${lines} repriced with the customer's pricing overrides.`,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update the invoice');
      setSaving(false);
    }
  }

  const cancelled = invoice.status === 'cancelled';
  const changes = preview?.changes ?? [];
  const canUpdate = !!preview && changes.length > 0 && !cancelled;
  const difference = preview ? preview.newTotal - preview.currentTotal : 0;

  return (
    <Modal title={`Update ${invoice.invoiceNumber}`} onClose={onClose}>
      {error && <div className="error-banner">{error}</div>}
      {!preview && !error && <div className="empty-state">Checking the customer's pricing overrides…</div>}

      {preview && !preview.hasOverrides && (
        <p>
          This customer has no pricing overrides, so there's nothing to update. Add them on the customer's{' '}
          <strong>Customer Defaults › Pricing Override</strong>.
        </p>
      )}

      {preview && preview.hasOverrides && changes.length === 0 && (
        <p>This invoice already uses the customer's pricing overrides. Nothing to update.</p>
      )}

      {preview && changes.length > 0 && (
        <>
          {cancelled ? (
            <div className="error-banner">This invoice is cancelled, so it can't be updated.</div>
          ) : (
            preview.sent && (
              <div className="warning-banner">
                This invoice has already been sent to the customer. Updating it changes the total they owe, so
                send it again afterwards so they have the new copy.
                {preview.status === 'paid' && difference > 0 && ' It will go back to Sent with the extra to pay.'}
              </div>
            )
          )}
          <p>These lines will use the customer's pricing overrides:</p>
          <table className="table-compact" style={{ width: '100%', marginBottom: 12 }}>
            <thead>
              <tr>
                <th>Line</th>
                <th style={{ textAlign: 'right' }}>Qty</th>
                <th style={{ textAlign: 'right' }}>Unit price</th>
              </tr>
            </thead>
            <tbody>
              {changes.map((c) => (
                <tr key={c.index}>
                  <td>
                    {c.description}
                    {c.discountPercent > 0 && <span className="hint"> ({c.discountPercent}% discount kept)</span>}
                  </td>
                  <td style={{ textAlign: 'right' }}>{c.quantity}</td>
                  <td style={{ textAlign: 'right', whiteSpace: 'nowrap' }}>
                    <s>{money(c.from)}</s> → <strong>{money(c.to)}</strong>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p>
            Total: <s>{money(preview.currentTotal)}</s> → <strong>{money(preview.newTotal)}</strong> (
            {difference >= 0 ? '+' : '−'}
            {money(Math.abs(difference))})
          </p>
          <p className="hint">Other lines, quantities and discounts stay as they are.</p>
        </>
      )}

      <div className="modal-actions">
        <button type="button" className="btn btn-secondary" onClick={onClose} disabled={saving}>
          {canUpdate ? 'Cancel' : 'Close'}
        </button>
        {canUpdate && (
          <button type="button" className="btn btn-primary" onClick={handleUpdate} disabled={saving}>
            {saving ? 'Updating…' : 'Update Invoice'}
          </button>
        )}
      </div>
    </Modal>
  );
}
