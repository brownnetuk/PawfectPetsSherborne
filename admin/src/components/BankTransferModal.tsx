import { useEffect, useState } from 'react';
import * as api from '../api/client';
import DateInput from './DateInput';
import Modal from './Modal';
import type { BankAccount, BankTransfer } from '../types';
import { bankAccountTypeLabel } from '../utils/bankAccountType';

interface Props {
  // When given, the form edits this transfer instead of recording a new one.
  transfer?: BankTransfer;
  onClose: () => void;
  onSaved: () => void;
}

function accountId(account: BankTransfer['fromAccount'] | undefined): string {
  if (!account) return '';
  return typeof account === 'string' ? account : account._id;
}

export default function BankTransferModal({ transfer, onClose, onSaved }: Props) {
  const isEdit = !!transfer;
  const [accounts, setAccounts] = useState<BankAccount[] | null>(null);
  const [date, setDate] = useState(
    transfer ? transfer.date.slice(0, 10) : new Date().toISOString().slice(0, 10),
  );
  const [reference, setReference] = useState(transfer?.reference ?? '');
  const [fromAccount, setFromAccount] = useState(accountId(transfer?.fromAccount));
  const [toAccount, setToAccount] = useState(accountId(transfer?.toAccount));
  const [amount, setAmount] = useState(transfer ? String(transfer.amount) : '');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    api.listBankAccounts().then((list) => {
      setAccounts(list);
      if (list.length > 0) setFromAccount((cur) => cur || list[0]._id);
      if (list.length > 1) setToAccount((cur) => cur || list[1]._id);
    });
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (fromAccount === toAccount) {
      setError('Source and destination accounts must be different.');
      return;
    }
    setSubmitting(true);
    setError(null);
    try {
      const input = {
        date,
        reference: reference || undefined,
        fromAccount,
        toAccount,
        amount: Number(amount),
      };
      if (transfer) {
        // Send an empty string to clear a reference that was removed.
        await api.updateBankTransfer(transfer._id, { ...input, reference });
      } else {
        await api.createBankTransfer(input);
      }
      onSaved();
    } catch (err) {
      setError(err instanceof Error ? err.message : isEdit ? 'Failed to save this transfer' : 'Failed to record this transfer');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <Modal title={isEdit ? 'Edit Transfer' : 'New Transfer'} onClose={onClose}>
      {error && <div className="error-banner">{error}</div>}
      <form onSubmit={handleSubmit}>
        <div className="field-row">
          <div className="field">
            <label>Date *</label>
            <DateInput value={date} onChange={setDate} required autoFocus />
          </div>
          <div className="field">
            <label>Reference</label>
            <input
              type="text"
              value={reference}
              onChange={(e) => setReference(e.target.value)}
              placeholder="e.g. Move to savings"
            />
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label>Source Account *</label>
            <select value={fromAccount} onChange={(e) => setFromAccount(e.target.value)} required>
              {!accounts || accounts.length === 0 ? (
                <option value="">No bank accounts set up</option>
              ) : (
                accounts.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.name} ({bankAccountTypeLabel(a.type)})
                  </option>
                ))
              )}
            </select>
          </div>
          <div className="field">
            <label>Destination Account *</label>
            <select value={toAccount} onChange={(e) => setToAccount(e.target.value)} required>
              {!accounts || accounts.length === 0 ? (
                <option value="">No bank accounts set up</option>
              ) : (
                accounts.map((a) => (
                  <option key={a._id} value={a._id}>
                    {a.name} ({bankAccountTypeLabel(a.type)})
                  </option>
                ))
              )}
            </select>
          </div>
        </div>
        <div className="field">
          <label>Amount (£) *</label>
          <input
            type="number"
            step="0.01"
            min="0"
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="0.00"
            required
          />
        </div>
        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn-primary" disabled={submitting || !fromAccount || !toAccount}>
            {submitting ? (isEdit ? 'Saving…' : 'Recording…') : isEdit ? 'Save Changes' : 'Record Transfer'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
