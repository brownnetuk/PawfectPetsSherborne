import { useEffect, useState } from 'react';
import * as api from '../api/client';
import AddPaymentModal from '../components/AddPaymentModal';
import BankTransferModal from '../components/BankTransferModal';
import CreditNoteModal from '../components/CreditNoteModal';
import DateRangeFilterBar, { currentMonthFilters, inDateRange, matchesSearch } from '../components/DateRangeFilterBar';
import ExpenseModal from '../components/ExpenseModal';
import Modal from '../components/Modal';
import OtherIncomeModal, { type OtherIncomeDraft } from '../components/OtherIncomeModal';
import SortableTh from '../components/SortableTh';
import ViewExpenseModal from '../components/ViewExpenseModal';
import { ViewOtherIncomeModal, ViewPaymentModal } from '../components/ViewPaymentModal';
import { CopyIcon, ExportIcon, InvoicesIcon, MailIcon, PencilIcon, TrashIcon } from '../components/icons';
import { downloadExpensePdf } from '../pdf/expensePdf';
import { buildReceiptPdf } from '../pdf/receiptPdf';
import type { BankTransfer, CreditNote, Expense, OtherIncome, Payment } from '../types';
import BankAccountsTab from './BankAccountsTab';
import ExpenseUploadsTab from './ExpenseUploadsTab';
import FinancialSnapshotTab from './FinancialSnapshotTab';

type Tab = 'snapshot' | 'payments' | 'expenses' | 'creditNotes' | 'bankTransfers' | 'bankAccounts' | 'uploads';

const TAB_LABELS: Record<Tab, string> = {
  snapshot: 'Snapshot',
  payments: 'Payments',
  expenses: 'Expenses',
  creditNotes: 'Credit Notes',
  bankTransfers: 'Bank Transfers',
  bankAccounts: 'Bank Accounts',
  uploads: 'Uploads',
};

export default function FinancialPage() {
  const [tab, setTab] = useState<Tab>('snapshot');

  return (
    <div>
      <div className="page-header">
        <h1>Financial</h1>
      </div>

      <div className="tabs">
        {(['snapshot', 'bankAccounts', 'payments', 'expenses', 'creditNotes', 'bankTransfers', 'uploads'] as Tab[]).map((t) => (
          <button key={t} className={tab === t ? 'active' : ''} onClick={() => setTab(t)}>
            {TAB_LABELS[t]}
          </button>
        ))}
      </div>

      {tab === 'snapshot' && <FinancialSnapshotTab />}
      {tab === 'payments' && <PaymentsCard />}
      {tab === 'expenses' && <ExpensesCard />}
      {tab === 'creditNotes' && <CreditNotesCard />}
      {tab === 'bankTransfers' && <BankTransfersCard />}
      {tab === 'bankAccounts' && <BankAccountsTab />}
      {tab === 'uploads' && <ExpenseUploadsTab />}
    </div>
  );
}

function invoiceLabel(invoice: Payment['invoice']): string {
  if (!invoice) return '(deleted invoice)';
  return typeof invoice === 'string' ? invoice : invoice.invoiceNumber;
}

function accountLabel(account: Payment['account']): string {
  if (!account) return '(deleted account)';
  return typeof account === 'string' ? account : account.name;
}

// One row of the Payments table: either an invoice payment or an Other Income
// entry (refund, interest...), merged and sorted newest first.
type PaymentRow =
  | { kind: 'payment'; date: string; createdAt: string; payment: Payment }
  | { kind: 'otherIncome'; date: string; createdAt: string; income: OtherIncome };

type PaymentSortKey = 'date' | 'invoice' | 'paymentId' | 'amount' | 'charges' | 'paymentMethod' | 'account';

// The value each column sorts on. Other Income rows sort by what they show in
// that column (received-from under Invoice, "Other income" under Payment ID).
function paymentSortValue(row: PaymentRow, key: PaymentSortKey): string | number {
  if (row.kind === 'otherIncome') {
    const o = row.income;
    switch (key) {
      case 'date': return new Date(o.date).getTime();
      case 'invoice': return o.receivedFrom;
      case 'paymentId': return 'Other income';
      case 'amount': return o.amount;
      case 'charges': return 0;
      case 'paymentMethod': return '';
      case 'account': return accountLabel(o.account);
    }
  }
  const p = row.payment;
  switch (key) {
    case 'date': return new Date(p.date).getTime();
    case 'invoice': return invoiceLabel(p.invoice);
    case 'paymentId': return p.paymentId;
    case 'amount': return p.amount;
    case 'charges': return p.charges ?? 0;
    case 'paymentMethod': return p.paymentMethod ?? '';
    case 'account': return accountLabel(p.account);
  }
}

// Strings compare naturally (so PAY-10 sorts after PAY-9), numbers numerically.
function comparePaymentValues(a: string | number, b: string | number): number {
  if (typeof a === 'number' && typeof b === 'number') return a - b;
  return String(a).localeCompare(String(b), 'en-GB', { numeric: true, sensitivity: 'base' });
}

function PaymentsCard() {
  const [payments, setPayments] = useState<Payment[] | null>(null);
  const [otherIncome, setOtherIncome] = useState<OtherIncome[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [showOtherIncome, setShowOtherIncome] = useState(false);
  const [viewing, setViewing] = useState<PaymentRow | null>(null);
  const [deletingIncome, setDeletingIncome] = useState<OtherIncome | null>(null);
  const [deleting, setDeleting] = useState<Payment | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [sendingEmail, setSendingEmail] = useState<Payment | null>(null);
  const [emailBusy, setEmailBusy] = useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);
  const [sendingReceipt, setSendingReceipt] = useState<Payment | null>(null);
  const [receiptBusy, setReceiptBusy] = useState(false);
  const [receiptError, setReceiptError] = useState<string | null>(null);
  const [filters, setFilters] = useState(currentMonthFilters);
  // No column active until a header is clicked, so the list keeps its
  // newest-first order by default.
  const [sortKey, setSortKey] = useState<PaymentSortKey | null>(null);
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');

  function toggleSort(key: PaymentSortKey) {
    if (key === sortKey) {
      setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortKey(key);
      setSortDir('asc');
    }
  }

  function refresh() {
    api
      .listPayments()
      .then(setPayments)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load payments'));
    api
      .listOtherIncome()
      .then(setOtherIncome)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load other income'));
  }
  useEffect(refresh, []);

  const rows: PaymentRow[] | null =
    payments && otherIncome
      ? [
          ...payments.map((p): PaymentRow => ({ kind: 'payment', date: p.date, createdAt: p.createdAt, payment: p })),
          ...otherIncome.map((o): PaymentRow => ({ kind: 'otherIncome', date: o.date, createdAt: o.createdAt, income: o })),
        ].sort((a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt))
      : null;

  const filteredRows = (rows ?? []).filter((row) => {
    if (!inDateRange(row.date, filters.from, filters.to)) return false;
    const date = new Date(row.date).toLocaleDateString('en-GB');
    if (row.kind === 'otherIncome') {
      const o = row.income;
      return matchesSearch(filters.search, ['Other income', date, o.receivedFrom, o.description, o.amount.toFixed(2), accountLabel(o.account)]);
    }
    const p = row.payment;
    return matchesSearch(filters.search, [
      p.paymentId,
      date,
      invoiceLabel(p.invoice),
      p.amount.toFixed(2),
      p.charges?.toFixed(2),
      p.paymentMethod,
      accountLabel(p.account),
    ]);
  });
  const visibleRows = sortKey
    ? [...filteredRows].sort((a, b) => {
        const cmp = comparePaymentValues(paymentSortValue(a, sortKey), paymentSortValue(b, sortKey));
        return sortDir === 'asc' ? cmp : -cmp;
      })
    : filteredRows;
  const sortProps = { activeKey: sortKey, dir: sortDir, onSort: toggleSort };

  async function handleDeleteIncome() {
    if (!deletingIncome) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await api.deleteOtherIncome(deletingIncome._id);
      setDeletingIncome(null);
      refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete this income');
    } finally {
      setDeleteBusy(false);
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await api.deletePayment(deleting._id);
      setDeleting(null);
      refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete this payment');
    } finally {
      setDeleteBusy(false);
    }
  }

  async function handleSendEmail() {
    if (!sendingEmail) return;
    setEmailBusy(true);
    setEmailError(null);
    try {
      await api.sendPaymentReceivedEmail(sendingEmail._id);
      setSendingEmail(null);
    } catch (err) {
      setEmailError(err instanceof Error ? err.message : 'Failed to send this email');
    } finally {
      setEmailBusy(false);
    }
  }

  async function handleSendReceipt() {
    if (!sendingReceipt) return;
    setReceiptBusy(true);
    setReceiptError(null);
    try {
      const invoiceId =
        typeof sendingReceipt.invoice === 'string' ? sendingReceipt.invoice : sendingReceipt.invoice?._id;
      if (!invoiceId) throw new Error('This payment has no invoice to build a receipt from.');
      const invoice = await api.getInvoice(invoiceId);
      const doc = await buildReceiptPdf(sendingReceipt, invoice);
      const attachmentData = doc.output('datauristring');
      await api.sendPaymentReceipt(sendingReceipt._id, attachmentData, `Receipt ${sendingReceipt.paymentId}.pdf`);
      setSendingReceipt(null);
    } catch (err) {
      setReceiptError(err instanceof Error ? err.message : 'Failed to send this receipt');
    } finally {
      setReceiptBusy(false);
    }
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <h2>Payments</h2>
          <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
            Recorded from an invoice's Actions menu, or added directly against any invoice with a balance
            outstanding. Use Other Income for money received without an invoice, such as refunds or interest.
          </p>
        </div>
        <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
          <button className="btn btn-secondary btn-sm" onClick={() => setShowOtherIncome(true)}>
            Other Income
          </button>
          <button className="btn btn-primary btn-sm" onClick={() => setShowNew(true)}>
            Add payment
          </button>
        </div>
      </div>
      {error && <div className="error-banner">{error}</div>}
      {rows && rows.length > 0 && (
        <DateRangeFilterBar
          filters={filters}
          onChange={setFilters}
          searchPlaceholder="Payment ID, invoice, method…"
          dates={rows.map((r) => r.date)}
        />
      )}
      {!rows || rows.length === 0 ? (
        <div className="empty-state">{rows === null ? 'Loading…' : 'No payments recorded yet.'}</div>
      ) : (
        <table>
          <thead>
            <tr>
              <SortableTh label="Date" sortKey="date" {...sortProps} />
              <SortableTh label="Invoice" sortKey="invoice" {...sortProps} />
              <SortableTh label="Payment ID" sortKey="paymentId" {...sortProps} />
              <SortableTh label="Amount" sortKey="amount" {...sortProps} />
              <SortableTh label="Charges" sortKey="charges" {...sortProps} />
              <SortableTh label="Payment Method" sortKey="paymentMethod" {...sortProps} />
              <SortableTh label="Account" sortKey="account" {...sortProps} />
              <th></th>
            </tr>
          </thead>
          <tbody>
            {visibleRows.length === 0 && (
              <tr>
                <td colSpan={8} className="empty-state">
                  No payments match these filters.
                </td>
              </tr>
            )}
            {visibleRows.map((row) => {
              if (row.kind === 'otherIncome') {
                const o = row.income;
                return (
                  <tr key={`oi-${o._id}`} onClick={() => setViewing(row)}>
                    <td>{new Date(o.date).toLocaleDateString('en-GB')}</td>
                    <td>
                      {o.receivedFrom}
                      {o.description && (
                        <div style={{ color: 'var(--muted)', fontSize: '0.85rem' }}>{o.description}</div>
                      )}
                    </td>
                    <td>
                      <span className="badge badge-active">Other income</span>
                    </td>
                    <td>£{o.amount.toFixed(2)}</td>
                    <td>—</td>
                    <td>—</td>
                    <td>{accountLabel(o.account)}</td>
                    <td onClick={(ev) => ev.stopPropagation()}>
                      <div style={{ display: 'flex', gap: 2 }}>
                        <button className="icon-btn icon-btn-danger" title="Delete" onClick={() => setDeletingIncome(o)}>
                          <TrashIcon />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              }
              const p = row.payment;
              return (
                <tr key={p._id} onClick={() => setViewing(row)}>
                  <td>{new Date(p.date).toLocaleDateString('en-GB')}</td>
                  <td>{invoiceLabel(p.invoice)}</td>
                  <td>{p.paymentId}</td>
                  <td>£{p.amount.toFixed(2)}</td>
                  <td>{p.charges ? `£${p.charges.toFixed(2)}` : '—'}</td>
                  <td>{p.paymentMethod || '—'}</td>
                  <td>{accountLabel(p.account)}</td>
                  <td onClick={(ev) => ev.stopPropagation()}>
                    <div style={{ display: 'flex', gap: 2 }}>
                      <button className="icon-btn" title="Send receipt" onClick={() => setSendingReceipt(p)}>
                        <InvoicesIcon />
                      </button>
                      <button className="icon-btn" title="Send payment received email" onClick={() => setSendingEmail(p)}>
                        <MailIcon />
                      </button>
                      <button className="icon-btn icon-btn-danger" title="Delete" onClick={() => setDeleting(p)}>
                        <TrashIcon />
                      </button>
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}

      {viewing?.kind === 'payment' && (
        <ViewPaymentModal
          payment={viewing.payment}
          onClose={() => setViewing(null)}
          onSendReceipt={() => {
            setSendingReceipt(viewing.payment);
            setViewing(null);
          }}
          onSendEmail={() => {
            setSendingEmail(viewing.payment);
            setViewing(null);
          }}
          onDelete={() => {
            setDeleting(viewing.payment);
            setViewing(null);
          }}
        />
      )}

      {viewing?.kind === 'otherIncome' && (
        <ViewOtherIncomeModal
          income={viewing.income}
          onClose={() => setViewing(null)}
          onDelete={() => {
            setDeletingIncome(viewing.income);
            setViewing(null);
          }}
        />
      )}

      {showNew && (
        <AddPaymentModal
          onClose={() => setShowNew(false)}
          onSaved={() => {
            setShowNew(false);
            refresh();
          }}
        />
      )}

      {showOtherIncome && (
        <OtherIncomeModal
          onClose={() => setShowOtherIncome(false)}
          onSaved={() => {
            setShowOtherIncome(false);
            refresh();
          }}
        />
      )}

      {deletingIncome && (
        <Modal title="Delete other income?" onClose={() => setDeletingIncome(null)}>
          {deleteError && <div className="error-banner">{deleteError}</div>}
          <p>
            This removes the £{deletingIncome.amount.toFixed(2)} received from{' '}
            <strong>{deletingIncome.receivedFrom}</strong> and takes it back off {accountLabel(deletingIncome.account)}'s
            balance.
          </p>
          <div className="modal-actions">
            <button className="btn btn-secondary" onClick={() => setDeletingIncome(null)}>
              Cancel
            </button>
            <button className="btn btn-danger" onClick={handleDeleteIncome} disabled={deleteBusy}>
              {deleteBusy ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        </Modal>
      )}

      {deleting && (
        <Modal title="Delete payment?" onClose={() => setDeleting(null)}>
          {deleteError && <div className="error-banner">{deleteError}</div>}
          <p>
            This removes payment <strong>{deleting.paymentId}</strong> and restores its amount to the
            invoice's outstanding balance.
          </p>
          <div className="modal-actions">
            <button className="btn btn-secondary" onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button className="btn btn-danger" onClick={handleDelete} disabled={deleteBusy}>
              {deleteBusy ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        </Modal>
      )}

      {sendingEmail && (
        <Modal title="Send payment received email?" onClose={() => setSendingEmail(null)}>
          {emailError && <div className="error-banner">{emailError}</div>}
          <p>
            Resend the payment confirmation email for <strong>{sendingEmail.paymentId}</strong> to the customer on{' '}
            {invoiceLabel(sendingEmail.invoice)}.
          </p>
          <div className="modal-actions">
            <button className="btn btn-secondary" onClick={() => setSendingEmail(null)}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={handleSendEmail} disabled={emailBusy}>
              {emailBusy ? 'Sending…' : 'Send'}
            </button>
          </div>
        </Modal>
      )}

      {sendingReceipt && (
        <Modal title="Send receipt?" onClose={() => setSendingReceipt(null)}>
          {receiptError && <div className="error-banner">{receiptError}</div>}
          <p>
            Email a PDF receipt for payment <strong>{sendingReceipt.paymentId}</strong> to the customer on{' '}
            {invoiceLabel(sendingReceipt.invoice)}.
          </p>
          <div className="modal-actions">
            <button className="btn btn-secondary" onClick={() => setSendingReceipt(null)}>
              Cancel
            </button>
            <button className="btn btn-primary" onClick={handleSendReceipt} disabled={receiptBusy}>
              {receiptBusy ? 'Sending…' : 'Send'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function expenseAccountLabel(account: Expense['account']): string {
  if (!account) return '—';
  return typeof account === 'string' ? account : account.name;
}

// A refund comes back as Other Income, prefilled from the expense it reverses.
function refundDraft(e: Expense): OtherIncomeDraft {
  const what = e.description || e.category;
  return {
    receivedFrom: e.payee || '',
    description: `Refund: ${what}${e.reference ? ` (${e.reference})` : ''}`,
    amount: e.amount,
    account: typeof e.account === 'string' ? e.account : e.account?._id,
    expense: e._id,
  };
}

function ExpensesCard() {
  const [expenses, setExpenses] = useState<Expense[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [viewing, setViewing] = useState<Expense | null>(null);
  const [editing, setEditing] = useState<Expense | null>(null);
  const [cloning, setCloning] = useState<Expense | null>(null);
  const [refunding, setRefunding] = useState<Expense | null>(null);
  const [deleting, setDeleting] = useState<Expense | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);
  const [exportingId, setExportingId] = useState<string | null>(null);
  const [filters, setFilters] = useState(currentMonthFilters);

  function refresh() {
    api
      .listExpenses()
      .then(setExpenses)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load expenses'));
  }
  useEffect(refresh, []);

  const visibleExpenses = (expenses ?? []).filter(
    (e) =>
      inDateRange(e.date, filters.from, filters.to) &&
      matchesSearch(filters.search, [
        new Date(e.date).toLocaleDateString('en-GB'),
        e.expenseId,
        e.category,
        e.payee,
        expenseAccountLabel(e.account),
        e.description,
        e.amount.toFixed(2),
      ]),
  );

  async function handleExport(expense: Expense) {
    setExportingId(expense._id);
    setError(null);
    try {
      await downloadExpensePdf(expense);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to export this expense');
    } finally {
      setExportingId(null);
    }
  }

  async function handleDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await api.deleteExpense(deleting._id);
      setDeleting(null);
      refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete this expense');
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <h2>Expenses</h2>
          <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
            Money going out — debited from an account's balance if one is chosen.
          </p>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setShowNew(true)}>
          New expense
        </button>
      </div>
      {error && <div className="error-banner">{error}</div>}
      {expenses && expenses.length > 0 && (
        <DateRangeFilterBar
          filters={filters}
          onChange={setFilters}
          searchPlaceholder="Category, payee, description…"
          dates={expenses.map((e) => e.date)}
        />
      )}
      {!expenses || expenses.length === 0 ? (
        <div className="empty-state">{expenses === null ? 'Loading…' : 'No expenses recorded yet.'}</div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Payee</th>
              <th>Category</th>
              <th>Paid From</th>
              <th>Description</th>
              <th>Amount</th>
              <th>Attachment</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {visibleExpenses.length === 0 && (
              <tr>
                <td colSpan={8} className="empty-state">
                  No expenses match these filters.
                </td>
              </tr>
            )}
            {visibleExpenses.map((e) => (
              <tr key={e._id} onClick={() => setViewing(e)}>
                <td>{new Date(e.date).toLocaleDateString('en-GB')}</td>
                <td>{e.payee || '—'}</td>
                <td>{e.category}</td>
                <td>{expenseAccountLabel(e.account)}</td>
                <td>{e.description || '—'}</td>
                <td>
                  £{e.amount.toFixed(2)}
                  {e.refunded && (
                    <strong style={{ marginLeft: 6 }} title="Refunded">
                      [R]
                    </strong>
                  )}
                </td>
                <td>
                  {e.receipt ? (
                    <span style={{ color: 'var(--brand-green)', fontWeight: 700 }} title="Has an attachment">
                      ✓
                    </span>
                  ) : (
                    <span style={{ color: 'var(--muted)' }}>—</span>
                  )}
                </td>
                <td onClick={(ev) => ev.stopPropagation()}>
                  <div style={{ display: 'flex', gap: 2 }}>
                    <button
                      className="icon-btn"
                      title={exportingId === e._id ? 'Exporting…' : 'Export as PDF'}
                      disabled={exportingId === e._id}
                      onClick={() => handleExport(e)}
                    >
                      <ExportIcon />
                    </button>
                    <button className="icon-btn" title="Edit" onClick={() => setEditing(e)}>
                      <PencilIcon />
                    </button>
                    <button className="icon-btn" title="Clone" onClick={() => setCloning(e)}>
                      <CopyIcon />
                    </button>
                    <button className="icon-btn icon-btn-danger" title="Delete" onClick={() => setDeleting(e)}>
                      <TrashIcon />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {viewing && (
        <ViewExpenseModal
          expense={viewing}
          onClose={() => setViewing(null)}
          onEdit={() => {
            setEditing(viewing);
            setViewing(null);
          }}
          onRefund={() => {
            setRefunding(viewing);
            setViewing(null);
          }}
        />
      )}

      {refunding && (
        <OtherIncomeModal
          title="Refund"
          initial={refundDraft(refunding)}
          onClose={() => setRefunding(null)}
          onSaved={() => {
            setRefunding(null);
            refresh();
          }}
        />
      )}

      {(showNew || editing || cloning) && (
        <ExpenseModal
          expense={editing}
          cloneFrom={cloning}
          onClose={() => {
            setShowNew(false);
            setEditing(null);
            setCloning(null);
          }}
          onSaved={() => {
            setShowNew(false);
            setEditing(null);
            setCloning(null);
            refresh();
          }}
        />
      )}

      {deleting && (
        <Modal title="Delete expense?" onClose={() => setDeleting(null)}>
          {deleteError && <div className="error-banner">{deleteError}</div>}
          <p>
            This removes this expense{deleting.account ? ' and restores its amount to the account balance' : ''}.
          </p>
          <div className="modal-actions">
            <button className="btn btn-secondary" onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button className="btn btn-danger" onClick={handleDelete} disabled={deleteBusy}>
              {deleteBusy ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function creditNoteCustomerLabel(customer: CreditNote['customer']): string {
  return typeof customer === 'string' ? customer : customer.name;
}

function creditNoteInvoiceLabel(invoice: CreditNote['invoice']): string {
  if (!invoice) return '—';
  return typeof invoice === 'string' ? invoice : invoice.invoiceNumber;
}

function CreditNotesCard() {
  const [creditNotes, setCreditNotes] = useState<CreditNote[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [deleting, setDeleting] = useState<CreditNote | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  function refresh() {
    api
      .listCreditNotes()
      .then(setCreditNotes)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load credit notes'));
  }
  useEffect(refresh, []);

  async function handleDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await api.deleteCreditNote(deleting._id);
      setDeleting(null);
      refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete this credit note');
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <h2>Credit Notes</h2>
          <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
            A formal record of a refund, with a reason — reduces the linked invoice's paid amount.
          </p>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setShowNew(true)}>
          New credit note
        </button>
      </div>
      {error && <div className="error-banner">{error}</div>}
      {!creditNotes || creditNotes.length === 0 ? (
        <div className="empty-state">{creditNotes === null ? 'Loading…' : 'No credit notes issued yet.'}</div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Number</th>
              <th>Date</th>
              <th>Customer</th>
              <th>Invoice</th>
              <th>Amount</th>
              <th>Reason</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {creditNotes.map((c) => (
              <tr key={c._id}>
                <td>{c.creditNoteNumber}</td>
                <td>{new Date(c.date).toLocaleDateString('en-GB')}</td>
                <td>{creditNoteCustomerLabel(c.customer)}</td>
                <td>{creditNoteInvoiceLabel(c.invoice)}</td>
                <td>£{c.amount.toFixed(2)}</td>
                <td>{c.reason}</td>
                <td>
                  <button className="icon-btn icon-btn-danger" title="Delete" onClick={() => setDeleting(c)}>
                    <TrashIcon />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {showNew && (
        <CreditNoteModal
          onClose={() => setShowNew(false)}
          onSaved={() => {
            setShowNew(false);
            refresh();
          }}
        />
      )}

      {deleting && (
        <Modal title="Delete credit note?" onClose={() => setDeleting(null)}>
          {deleteError && <div className="error-banner">{deleteError}</div>}
          <p>
            This removes credit note <strong>{deleting.creditNoteNumber}</strong> and reverses its
            effect on the linked invoice and account balance, if any.
          </p>
          <div className="modal-actions">
            <button className="btn btn-secondary" onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button className="btn btn-danger" onClick={handleDelete} disabled={deleteBusy}>
              {deleteBusy ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}

function transferAccountLabel(account: BankTransfer['fromAccount']): string {
  if (!account) return '—';
  return typeof account === 'string' ? account : account.name;
}

function BankTransfersCard() {
  const [transfers, setTransfers] = useState<BankTransfer[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [showNew, setShowNew] = useState(false);
  const [editing, setEditing] = useState<BankTransfer | null>(null);
  const [deleting, setDeleting] = useState<BankTransfer | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  function refresh() {
    api
      .listBankTransfers()
      .then(setTransfers)
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load bank transfers'));
  }
  useEffect(refresh, []);

  async function handleDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    setDeleteError(null);
    try {
      await api.deleteBankTransfer(deleting._id);
      setDeleting(null);
      refresh();
    } catch (err) {
      setDeleteError(err instanceof Error ? err.message : 'Failed to delete this transfer');
    } finally {
      setDeleteBusy(false);
    }
  }

  return (
    <div className="card">
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: 12 }}>
        <div>
          <h2>Bank Transfers</h2>
          <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
            Moves money between two of your own accounts -- deducted from the source and added to the
            destination.
          </p>
        </div>
        <button className="btn btn-primary btn-sm" onClick={() => setShowNew(true)}>
          New Transfer
        </button>
      </div>
      {error && <div className="error-banner">{error}</div>}
      {!transfers || transfers.length === 0 ? (
        <div className="empty-state">{transfers === null ? 'Loading…' : 'No bank transfers recorded yet.'}</div>
      ) : (
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Reference</th>
              <th>Source Account</th>
              <th>Destination Account</th>
              <th>Amount</th>
              <th></th>
            </tr>
          </thead>
          <tbody>
            {transfers.map((t) => (
              <tr key={t._id}>
                <td>{new Date(t.date).toLocaleDateString('en-GB')}</td>
                <td>{t.reference || '—'}</td>
                <td>{transferAccountLabel(t.fromAccount)}</td>
                <td>{transferAccountLabel(t.toAccount)}</td>
                <td>£{t.amount.toFixed(2)}</td>
                <td>
                  <div style={{ display: 'flex', gap: 2 }}>
                    <button className="icon-btn" title="Edit" onClick={() => setEditing(t)}>
                      <PencilIcon />
                    </button>
                    <button className="icon-btn icon-btn-danger" title="Delete" onClick={() => setDeleting(t)}>
                      <TrashIcon />
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      )}

      {showNew && (
        <BankTransferModal
          onClose={() => setShowNew(false)}
          onSaved={() => {
            setShowNew(false);
            refresh();
          }}
        />
      )}

      {editing && (
        <BankTransferModal
          transfer={editing}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null);
            refresh();
          }}
        />
      )}

      {deleting && (
        <Modal title="Delete this transfer?" onClose={() => setDeleting(null)}>
          {deleteError && <div className="error-banner">{deleteError}</div>}
          <p>
            This removes this transfer and reverses its effect on both accounts' balances.
          </p>
          <div className="modal-actions">
            <button className="btn btn-secondary" onClick={() => setDeleting(null)}>
              Cancel
            </button>
            <button className="btn btn-danger" onClick={handleDelete} disabled={deleteBusy}>
              {deleteBusy ? 'Deleting…' : 'Delete'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
