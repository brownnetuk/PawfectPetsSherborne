import { useEffect, useMemo, useRef, useState } from 'react';
import * as api from '../api/client';
import DateInput from './DateInput';
import { TimeReadout } from './DateTimeReadout';
import CustomerPicker from './CustomerPicker';
import ManualCustomerModal from './ManualCustomerModal';
import type { ManualCustomer } from './ManualCustomerModal';
import Modal from './Modal';
import DatePickerCalendar from './DatePickerCalendar';
import DayPicksTable from './DayPicksTable';
import type { RowProduct } from './DayPicksTable';
import SendPreviewModal from './SendPreviewModal';
import { ChevronDownIcon } from './icons';
import { buildVisitPlan, parseYmd as parseVisitYmd } from '../utils/visitPlan';
import type { VisitCount, VisitDuration } from '../utils/visitPlan';
import { dayCareProductFor } from '../utils/visitMapping';
import {
  dayCareProductForPick,
  isFullDayCare,
  lineItemsFromProducts,
  visitPicksFromRange,
  visitBookingsForPick,
} from '../utils/dayPicks';
import type { DayCareDayPick, VisitDayPick } from '../utils/dayPicks';
import {
  travelProductForCustomer,
  travelQuantityForCustomer,
  travelQuantityIn,
  travelUnitsForLineItems,
  withTravelQuantity,
} from '../utils/travelLines';
import { customerPrice } from '../utils/customerPricing';
import type { Animal, BankHoliday, Customer, Invoice, InvoiceTerm, LineItem, Product, Quote, VisitMapping } from '../types';

function customerId(customer: Invoice['customer'] | Quote['customer']): string {
  if (!customer) return '';
  return typeof customer === 'string' ? customer : customer._id;
}

// Date helpers work in local calendar-date components throughout (never
// Date-to-ISOString) so a plain "YYYY-MM-DD" round-trips without drifting a
// day from timezone conversion.
function parseYmd(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
function formatYmd(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}
// "Working day" only accounts for weekends, not bank holidays.
function lastWorkingDayOfMonth(date: Date): Date {
  const lastDay = new Date(date.getFullYear(), date.getMonth() + 1, 0);
  const dow = lastDay.getDay(); // 0 = Sunday, 6 = Saturday
  if (dow === 0) lastDay.setDate(lastDay.getDate() - 2);
  else if (dow === 6) lastDay.setDate(lastDay.getDate() - 1);
  return lastDay;
}
function addDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

/** Quotes are always valid for 7 days from their issue date (enforced server-side). */
function quoteValidUntil(issueDateStr: string): string {
  return issueDateStr ? formatYmd(addDays(parseYmd(issueDateStr), 7)) : '';
}

/** Due date/valid-until date implied by a payment term, or null if the term doesn't set one. */
function calculateDueDate(issueDateStr: string, term: InvoiceTerm | undefined): string | null {
  if (!issueDateStr || !term) return null;
  const issue = parseYmd(issueDateStr);
  if (term.endOfMonth) return formatYmd(lastWorkingDayOfMonth(issue));
  if (typeof term.plusDays === 'number') return formatYmd(addDays(issue, term.plusDays));
  return null;
}

function lineItemAmount(item: LineItem): number {
  return item.quantity * item.unitPrice * (1 - (item.discountPercent ?? 0) / 100);
}

// Shared by the Visits/Day Care/Boarding "Save" buttons: merges a
// by-product quantity map into whatever's already in the Item Table rather
// than replacing it outright, so filled-in rows survive while a still-blank
// starter row gets replaced.
function mergeLineItemsByProduct(
  prev: LineItem[],
  additions: Map<string, { name: string; price: number; quantity: number }>,
): LineItem[] {
  const kept = prev.filter((item) => item.description.trim() !== '');
  const merged = [...kept];
  for (const p of additions.values()) {
    const idx = merged.findIndex((m) => m.description === p.name);
    if (idx >= 0) merged[idx] = { ...merged[idx], quantity: merged[idx].quantity + p.quantity };
    else merged.push({ description: p.name, quantity: p.quantity, unitPrice: p.price, discountPercent: 0 });
  }
  return merged;
}

// A real (visually-hidden) checkbox under a custom sliding track/thumb, so
// it stays keyboard/screen-reader accessible while looking like an iOS-style
// toggle -- there's no shared toggle-switch component elsewhere yet.
function ToggleSwitch({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label: string }) {
  return (
    <label style={{ display: 'inline-flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
      <span style={{ position: 'relative', width: 36, height: 20, flexShrink: 0 }}>
        <input
          type="checkbox"
          checked={checked}
          onChange={(e) => onChange(e.target.checked)}
          style={{ position: 'absolute', inset: 0, opacity: 0, margin: 0, cursor: 'pointer' }}
        />
        <span
          style={{
            position: 'absolute',
            inset: 0,
            borderRadius: 999,
            background: checked ? 'var(--brand-green)' : 'var(--border)',
            transition: 'background 0.15s ease',
            pointerEvents: 'none',
          }}
        />
        <span
          style={{
            position: 'absolute',
            top: 2,
            left: checked ? 18 : 2,
            width: 16,
            height: 16,
            borderRadius: '50%',
            background: 'white',
            transition: 'left 0.15s ease',
            boxShadow: '0 1px 2px rgba(0,0,0,0.25)',
            pointerEvents: 'none',
          }}
        />
      </span>
      <span style={{ fontWeight: 600, fontSize: '0.85rem' }}>{label}</span>
    </label>
  );
}

function ItemDescriptionInput({
  value,
  products,
  onChange,
  onSelectProduct,
  onOpenPicker,
}: {
  value: string;
  products: Product[];
  onChange: (value: string) => void;
  onSelectProduct: (product: Product) => void;
  onOpenPicker: () => void;
}) {
  const [open, setOpen] = useState(false);

  const q = value.trim().toLowerCase();
  const suggestions = q ? products.filter((p) => p.name.toLowerCase().includes(q)).slice(0, 8) : [];

  function selectSuggestion(product: Product) {
    onSelectProduct(product);
    setOpen(false);
  }

  return (
    <div className="item-picker">
      <input
        type="text"
        placeholder="Type or click to select an item"
        value={value}
        onChange={(e) => {
          onChange(e.target.value);
          setOpen(true);
        }}
        onFocus={() => {
          if (q) setOpen(true);
        }}
        onBlur={() => setTimeout(() => setOpen(false), 120)}
        required
      />
      <button type="button" className="item-picker-btn" onClick={onOpenPicker} aria-label="Choose from products">
        <ChevronDownIcon />
      </button>
      {open && suggestions.length > 0 && (
        <div className="item-suggestions">
          {suggestions.map((p) => (
            <div
              key={p._id}
              className="item-suggestion-row"
              onMouseDown={(e) => e.preventDefault()}
              onClick={() => selectSuggestion(p)}
            >
              <span className="item-suggestion-name">{p.name}</span>
              <span className="item-suggestion-price">£{p.price.toFixed(2)}</span>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function ItemTable({
  lineItems,
  products,
  onChange,
}: {
  lineItems: LineItem[];
  products: Product[];
  onChange: (items: LineItem[]) => void;
}) {
  const [pickerIndex, setPickerIndex] = useState<number | null>(null);

  function updateItem(i: number, patch: Partial<LineItem>) {
    onChange(lineItems.map((item, idx) => (idx === i ? { ...item, ...patch } : item)));
  }
  function applyProduct(i: number, product: Product) {
    updateItem(i, { description: product.name, unitPrice: product.price });
  }
  // Day-type availability restrictions only apply to bookings, not invoices or
  // quotes, so the product is applied with no availability warning here.
  function selectProduct(i: number, product: Product) {
    applyProduct(i, product);
  }
  function handleDescriptionChange(i: number, value: string) {
    const product = products.find((p) => p.name === value);
    updateItem(i, product ? { description: value, unitPrice: product.price } : { description: value });
  }
  function addItem() {
    onChange([...lineItems, { description: '', quantity: 1, unitPrice: 0, discountPercent: 0 }]);
  }
  function removeItem(i: number) {
    onChange(lineItems.filter((_, idx) => idx !== i));
  }

  return (
    <div>
      <table className="item-table">
        <thead>
          <tr>
            <th>Item Details</th>
            <th style={{ width: 80 }}>Quantity</th>
            <th style={{ width: 110 }}>Rate (£)</th>
            <th style={{ width: 100 }}>Discount %</th>
            <th style={{ width: 100 }}>Amount</th>
            <th style={{ width: 40 }}></th>
          </tr>
        </thead>
        <tbody>
          {lineItems.map((item, i) => (
            <tr key={i}>
              <td>
                <ItemDescriptionInput
                  value={item.description}
                  products={products}
                  onChange={(value) => handleDescriptionChange(i, value)}
                  onSelectProduct={(product) => selectProduct(i, product)}
                  onOpenPicker={() => setPickerIndex(i)}
                />
              </td>
              <td>
                <input
                  type="number"
                  min="0"
                  step="1"
                  value={item.quantity}
                  onChange={(e) => updateItem(i, { quantity: Number(e.target.value) })}
                  style={{ width: '100%' }}
                  required
                />
              </td>
              <td>
                <input
                  type="number"
                  min="0"
                  step="0.01"
                  value={item.unitPrice}
                  onChange={(e) => updateItem(i, { unitPrice: Number(e.target.value) })}
                  style={{ width: '100%' }}
                  required
                />
              </td>
              <td>
                <input
                  type="number"
                  min="0"
                  max="100"
                  step="1"
                  value={item.discountPercent ?? 0}
                  onChange={(e) => updateItem(i, { discountPercent: Number(e.target.value) })}
                  style={{ width: '100%' }}
                />
              </td>
              <td>£{lineItemAmount(item).toFixed(2)}</td>
              <td>
                <button
                  type="button"
                  className="remove-btn"
                  onClick={() => removeItem(i)}
                  disabled={lineItems.length === 1}
                >
                  ×
                </button>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <button type="button" className="btn-link" onClick={addItem} style={{ marginTop: 8 }}>
        + Add New Row
      </button>
      {pickerIndex !== null && (
        <ProductPickerModal
          products={products}
          onClose={() => setPickerIndex(null)}
          onSelect={(product) => selectProduct(pickerIndex, product)}
        />
      )}
    </div>
  );
}

function ProductPickerModal({
  products,
  onClose,
  onSelect,
}: {
  products: Product[];
  onClose: () => void;
  onSelect: (product: Product) => void;
}) {
  const [search, setSearch] = useState('');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('asc');
  const q = search.toLowerCase();
  const filtered = products
    .filter((p) => p.name.toLowerCase().includes(q) || (p.description ?? '').toLowerCase().includes(q))
    .sort((a, b) => (sortDir === 'asc' ? a.name.localeCompare(b.name) : b.name.localeCompare(a.name)));

  function handleSelect(product: Product) {
    onSelect(product);
    onClose();
  }

  return (
    <Modal
      title="Select an Item"
      onClose={onClose}
      wide
      headerActions={
        <button
          type="button"
          className="sort-toggle-btn"
          onClick={() => setSortDir((d) => (d === 'asc' ? 'desc' : 'asc'))}
        >
          {sortDir === 'asc' ? 'A → Z' : 'Z → A'}
        </button>
      }
    >
      <div className="field">
        <input
          type="text"
          placeholder="Search products…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          autoFocus
        />
      </div>
      <div className="card" style={{ padding: 0, maxHeight: 360, overflowY: 'auto' }}>
        {filtered.length === 0 ? (
          <div className="empty-state">{products.length === 0 ? 'No products yet.' : 'No products found.'}</div>
        ) : (
          filtered.map((p) => (
            <div key={p._id} className="product-picker-row" onClick={() => handleSelect(p)}>
              <div className="product-picker-info">
                <div className="product-picker-name">{p.name}</div>
                {p.description && <div className="product-picker-desc">{p.description}</div>}
              </div>
              <div className="product-picker-price">£{p.price.toFixed(2)}</div>
            </div>
          ))
        )}
      </div>
    </Modal>
  );
}

interface Props {
  kind: 'invoice' | 'quote';
  existing: Invoice | Quote | null;
  /** Pre-selects a customer (e.g. opened from that customer's own detail page) -- still editable. */
  presetCustomerId?: string;
  /** Quote-only: pre-fills the manual-customer name/email (e.g. opened from an enquiry) -- still editable. */
  presetManualCustomer?: ManualCustomer;
  onClose: () => void;
  onSaved: () => void;
}

export default function DocumentFormModal({ kind, existing, presetCustomerId, presetManualCustomer, onClose, onSaved }: Props) {
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [standardProducts, setProducts] = useState<Product[]>([]);
  const [terms, setTerms] = useState<InvoiceTerm[]>([]);
  const [bankHolidays, setBankHolidays] = useState<BankHoliday[]>([]);
  const [visitMapping, setVisitMapping] = useState<VisitMapping | null>(null);
  // Purely a visual double-check that the right customer is selected -- these
  // pets are never sent on the invoice/quote itself (except as the Animals
  // checkboxes for the Visits section below, which only ever contributes
  // aggregated product/quantity line items, never the animals themselves).
  const [customerPets, setCustomerPets] = useState<Animal[]>([]);

  // Quote-only: lets staff populate the line items from a date range of
  // visits (same Settings > Bookings > Visits mapping the Bookings page's
  // New Booking modal uses) instead of typing them by hand.
  const existingVisitPlan = kind === 'quote' && existing ? (existing as Quote).visitPlan : undefined;
  const [showVisits, setShowVisits] = useState(!!existingVisitPlan);
  const [visitAnimalIds, setVisitAnimalIds] = useState<string[]>(
    // Reads back populated {_id, name} refs; the form (and the save payload)
    // works in bare ids.
    (existingVisitPlan?.animals ?? []).map((a) => (typeof a === 'string' ? a : a._id)),
  );
  const [visitsPerDay, setVisitsPerDay] = useState<VisitCount>(existingVisitPlan?.visitsPerDay ?? '1');
  const [visitDuration, setVisitDuration] = useState<VisitDuration>(existingVisitPlan?.visitDuration ?? '20');
  const [visitStartDate, setVisitStartDate] = useState(existingVisitPlan?.startDate ?? '');
  const [visitsFirstDay, setVisitsFirstDay] = useState<VisitCount>(existingVisitPlan?.visitsFirstDay ?? '1');
  const [visitEndDate, setVisitEndDate] = useState(existingVisitPlan?.endDate ?? '');
  const [visitsLastDay, setVisitsLastDay] = useState<VisitCount>(existingVisitPlan?.visitsLastDay ?? '1');
  const [visitError, setVisitError] = useState<string | null>(null);
  const [visitSaved, setVisitSaved] = useState(false);
  // "Show calendar": pick the quoted days one by one (gaps allowed), each with
  // its own visit count, length and AM/PM -- saved on the plan as `days`.
  const [visitCalendarOpen, setVisitCalendarOpen] = useState(!!existingVisitPlan?.days?.length);
  const [visitPicks, setVisitPicks] = useState<VisitDayPick[]>(existingVisitPlan?.days ?? []);

  // Quote-only: same idea as Visits above, for a single Day Care day --
  // mirrors the New Booking modal's Day Care fields.
  const existingDayCarePlan = kind === 'quote' && existing ? (existing as Quote).dayCarePlan : undefined;
  const [showDayCare, setShowDayCare] = useState(!!existingDayCarePlan);
  const [dayCareAnimalIds, setDayCareAnimalIds] = useState<string[]>(
    (existingDayCarePlan?.animals ?? []).map((a) => (typeof a === 'string' ? a : a._id)),
  );
  const [dayCareDate, setDayCareDate] = useState(existingDayCarePlan?.date ?? '');
  const [dropOffPeriod, setDropOffPeriod] = useState<'AM' | 'PM'>(existingDayCarePlan?.dropOffPeriod ?? 'AM');
  const [dropOffTime, setDropOffTime] = useState(existingDayCarePlan?.dropOffTime ?? '');
  const [collectionPeriod, setCollectionPeriod] = useState<'AM' | 'PM'>(existingDayCarePlan?.collectionPeriod ?? 'PM');
  const [collectionTime, setCollectionTime] = useState(existingDayCarePlan?.collectionTime ?? '');
  const [dayCareError, setDayCareError] = useState<string | null>(null);
  const [dayCareSaved, setDayCareSaved] = useState(false);
  // Same "Show calendar" for Day Care: several days, each Full or Half Day by
  // its own drop-off/collection periods; the clock times are shared.
  const [dayCareCalendarOpen, setDayCareCalendarOpen] = useState(!!existingDayCarePlan?.days?.length);
  const [dayCarePicks, setDayCarePicks] = useState<DayCareDayPick[]>(existingDayCarePlan?.days ?? []);

  // Quote-only: same idea again, for a Boarding stay -- mirrors the New
  // Booking modal's Boarding fields, including the backend boarding-plan
  // endpoint for the day/product breakdown.
  const existingBoardingPlan = kind === 'quote' && existing ? (existing as Quote).boardingPlan : undefined;
  const [showBoarding, setShowBoarding] = useState(!!existingBoardingPlan);
  const [boardingAnimalIds, setBoardingAnimalIds] = useState<string[]>(
    (existingBoardingPlan?.animals ?? []).map((a) => (typeof a === 'string' ? a : a._id)),
  );
  const [boardingStartDate, setBoardingStartDate] = useState(existingBoardingPlan?.startDate ?? '');
  const [boardingDropOffTime, setBoardingDropOffTime] = useState(existingBoardingPlan?.dropOffTime ?? '');
  const [boardingEndDate, setBoardingEndDate] = useState(existingBoardingPlan?.endDate ?? '');
  const [boardingPickUpTime, setBoardingPickUpTime] = useState(existingBoardingPlan?.pickUpTime ?? '');
  const [boardingError, setBoardingError] = useState<string | null>(null);
  const [boardingSaved, setBoardingSaved] = useState(false);
  const [boardingSaving, setBoardingSaving] = useState(false);

  const [custId, setCustId] = useState(existing ? customerId(existing.customer) : presetCustomerId ?? '');
  // Products as this customer pays for them: any Customer Defaults > Pricing
  // Override replaces the standard price, so every line added below (the
  // Item Table, Visits/Day Care/Boarding and travel) and the picker use it.
  const pricingCustomer = customers.find((c) => c._id === custId);
  const products = useMemo(
    () => standardProducts.map((p) => ({ ...p, price: customerPrice(pricingCustomer, p) })),
    [standardProducts, pricingCustomer],
  );
  const [lineItems, setLineItems] = useState<LineItem[]>(
    existing ? existing.lineItems.map((li) => ({ ...li })) : [{ description: '', quantity: 1, unitPrice: 0, discountPercent: 0 }],
  );
  const [issueDate, setIssueDate] = useState(
    existing ? existing.issueDate.slice(0, 10) : new Date().toISOString().slice(0, 10),
  );
  const [dateValue, setDateValue] = useState(
    existing
      ? ('dueDate' in existing ? existing.dueDate : existing.validUntil).slice(0, 10)
      : kind === 'quote'
        ? quoteValidUntil(new Date().toISOString().slice(0, 10))
        : '',
  );
  const [subject, setSubject] = useState(existing?.subject ?? '');
  const [termId, setTermId] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  // Set once "Create and Send"/"Save and Send" has successfully saved the
  // document -- swaps this form out for the send-preview step rather than
  // closing outright, same review-before-send flow the standalone Send
  // action already uses.
  const [pendingSend, setPendingSend] = useState<Invoice | Quote | null>(null);
  const [showManualCustomer, setShowManualCustomer] = useState(false);
  // Quote-only: a placeholder name/email stored directly on the quote
  // instead of a real customer -- see ManualCustomerModal. Restored here when
  // editing a quote that hasn't been accepted yet (still has no real
  // customer, so customerId(existing.customer) is empty).
  const [manualCustomer, setManualCustomer] = useState<ManualCustomer | null>(() => {
    if (kind !== 'quote') return null;
    if (!existing) return presetManualCustomer ?? null;
    const q = existing as Quote;
    if (!customerId(existing.customer) && q.manualCustomerName && q.manualCustomerEmail) {
      return { name: q.manualCustomerName, email: q.manualCustomerEmail };
    }
    return null;
  });

  useEffect(() => {
    api.listCustomers().then(setCustomers).catch(() => {});
    api.listProducts().then(setProducts).catch(() => {});
    api.listBankHolidays().then(setBankHolidays).catch(() => {});
    api.getVisitMapping().then(setVisitMapping).catch(() => {});
    api.listInvoiceTerms().then((loaded) => {
      setTerms(loaded);
      if (existing?.paymentTerms) {
        const match = loaded.find((t) => t.text === existing.paymentTerms);
        if (match) setTermId(match._id);
      } else if (!existing) {
        const defaultTerm = loaded.find((t) => t.isDefault);
        if (defaultTerm) {
          setTermId(defaultTerm._id);
          // Quotes ignore payment terms for their date -- always +7 days.
          if (kind === 'invoice') {
            const computed = calculateDueDate(issueDate, defaultTerm);
            if (computed) setDateValue(computed);
          }
        }
      }
    }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (!custId) {
      setCustomerPets([]);
      return;
    }
    api.listAnimals(custId).then(setCustomerPets).catch(() => setCustomerPets([]));
  }, [custId]);

  // Invoices only -- Customer Defaults > Travel. The travel line follows the
  // Visits (1 x Visit -> 1 x Travel, 2 x Visit -> 2 x Travel) and/or Walks
  // (one each) in the Item Table, whichever the customer is chargeable for:
  // when that count changes, travel moves by the same amount, so travel
  // edited by hand is kept. Opening an existing invoice leaves it as saved.
  const travelCustomer = customers.find((c) => c._id === custId);
  const travelProduct = kind === 'invoice' ? travelProductForCustomer(travelCustomer, products) : null;
  const travelTarget =
    travelProduct && visitMapping
      ? travelQuantityForCustomer(travelCustomer, travelUnitsForLineItems(lineItems, visitMapping, products, travelProduct))
      : null;
  const lastTravelTarget = useRef<number | null | undefined>(undefined);
  useEffect(() => {
    if (!travelProduct || travelTarget === null) {
      lastTravelTarget.current = undefined;
      return;
    }
    const previous = lastTravelTarget.current;
    lastTravelTarget.current = travelTarget;
    // First sync for this customer on an existing invoice: take it as saved.
    if (previous === undefined && existing && custId === customerId(existing.customer)) return;
    if (previous === travelTarget) return;
    setLineItems((prev) =>
      withTravelQuantity(
        prev,
        travelProduct,
        previous == null ? travelTarget : travelQuantityIn(prev, travelProduct) + travelTarget - previous,
      ),
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [travelProduct?._id, travelTarget]);

  // Re-suggests the due date/valid-until date when staff explicitly change the
  // term or issue date -- wired to these onChange handlers (not a reactive
  // effect) so that loading an existing document's term/date on mount never
  // silently overwrites its already-saved date.
  function handleTermChange(id: string) {
    setTermId(id);
    const computed = calculateDueDate(issueDate, terms.find((t) => t._id === id));
    if (computed) setDateValue(computed);
  }
  function handleIssueDateChange(value: string) {
    setIssueDate(value);
    if (kind === 'quote') {
      // Quotes are always valid for 7 days from the issue date.
      setDateValue(quoteValidUntil(value));
      return;
    }
    const computed = calculateDueDate(value, terms.find((t) => t._id === termId));
    if (computed) setDateValue(computed);
  }

  function handleManualCustomerSet(customer: ManualCustomer) {
    setManualCustomer(customer);
    setCustId('');
    setShowManualCustomer(false);
  }

  function toggleVisitAnimal(id: string) {
    setVisitAnimalIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }
  function toggleDayCareAnimal(id: string) {
    setDayCareAnimalIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }
  function toggleBoardingAnimal(id: string) {
    setBoardingAnimalIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  // A quote only ever carries one of Visits/Day Care/Boarding (the schema
  // stores at most one plan) -- these keep the three toggles mutually
  // exclusive instead of just letting the last-saved one silently win.
  function enableVisits(v: boolean) {
    setShowVisits(v);
    if (v) {
      setShowDayCare(false);
      setShowBoarding(false);
    }
  }
  function enableDayCare(v: boolean) {
    setShowDayCare(v);
    if (v) {
      setShowVisits(false);
      setShowBoarding(false);
    }
  }
  function enableBoarding(v: boolean) {
    setShowBoarding(v);
    if (v) {
      setShowVisits(false);
      setShowDayCare(false);
    }
  }

  function toggleVisitCalendar() {
    if (!visitCalendarOpen && visitPicks.length === 0 && visitStartDate && visitEndDate) {
      setVisitPicks(
        visitPicksFromRange(visitStartDate, visitEndDate, visitsPerDay, visitsFirstDay, visitsLastDay, visitDuration),
      );
    }
    setVisitCalendarOpen((v) => !v);
  }
  function toggleDayCareCalendar() {
    if (!dayCareCalendarOpen && dayCarePicks.length === 0 && dayCareDate) {
      setDayCarePicks([{ date: dayCareDate, dropOffPeriod, collectionPeriod }]);
    }
    setDayCareCalendarOpen((v) => !v);
  }
  function changeVisitDays(keys: string[]) {
    const byDate = new Map(visitPicks.map((p) => [p.date, p]));
    setVisitPicks(keys.map((date) => byDate.get(date) ?? { date, visits: visitsPerDay, duration: visitDuration }));
  }
  function changeDayCareDays(keys: string[]) {
    const byDate = new Map(dayCarePicks.map((p) => [p.date, p]));
    setDayCarePicks(keys.map((date) => byDate.get(date) ?? { date, dropOffPeriod, collectionPeriod }));
  }
  function rowProduct(id: string | null, missing: string): RowProduct {
    if (!visitMapping) return { name: 'Loading…' };
    if (!id) return { name: null, missing };
    return { name: products.find((p) => p._id === id)?.name ?? 'Unknown product' };
  }
  function visitRowProduct(pick: VisitDayPick): RowProduct[] {
    if (!visitMapping) return [{ name: 'Loading…' }];
    const rows = visitBookingsForPick(visitMapping, bankHolidays, pick);
    return rows.map((r) => ({
      ...rowProduct(r.productId, `Nothing set in Settings > Bookings > Visits for ${r.missing}`),
      label: rows.length > 1 ? r.visitTime : undefined,
    }));
  }
  function dayCareRowProduct(pick: DayCareDayPick): RowProduct {
    if (!visitMapping) return { name: 'Loading…' };
    return rowProduct(
      dayCareProductForPick(visitMapping, pick),
      `Nothing set in Settings > Bookings > Day Care for ${isFullDayCare(pick) ? 'Full Day' : 'Half Day'}`,
    );
  }

  // Calendar-picked visit days -> line items (days x pets, by product).
  function saveVisitPicks() {
    if (visitPicks.length === 0) {
      setVisitError('Pick at least one day on the calendar.');
      return;
    }
    if (!visitMapping) {
      setVisitError('Still loading the Visits configuration -- try again in a moment.');
      return;
    }
    const missing = new Set<string>();
    // A 2-visit day with different AM/PM lengths is two single visits.
    const ids = visitPicks.flatMap((p) =>
      visitBookingsForPick(visitMapping, bankHolidays, p).map((b) => {
        if (!b.productId) missing.add(b.missing);
        return b.productId;
      }),
    );
    if (missing.size > 0) {
      setVisitError(`No product is configured in Settings > Bookings > Visits for: ${[...missing].join(', ')}.`);
      return;
    }
    setLineItems((prev) => mergeLineItemsByProduct(prev, lineItemsFromProducts(ids, products, visitAnimalIds.length)));
    setVisitSaved(true);
  }

  // Computes the same day-by-day product plan New Booking uses, then
  // aggregates it (summed across every selected animal and day, by product)
  // into line items -- merged into whatever's already in the Item Table
  // rather than replacing it outright, so filled-in rows survive while a
  // still-blank starter row gets replaced.
  function handleSaveVisits() {
    setVisitError(null);
    setVisitSaved(false);
    if (visitAnimalIds.length === 0) {
      setVisitError('Choose at least one animal.');
      return;
    }
    if (visitCalendarOpen) {
      saveVisitPicks();
      return;
    }
    if (!visitStartDate || !visitEndDate) {
      setVisitError('Choose a start and end date.');
      return;
    }
    const start = parseVisitYmd(visitStartDate);
    const end = parseVisitYmd(visitEndDate);
    if (end < start) {
      setVisitError('End date must be on or after the start date.');
      return;
    }
    if (!visitMapping) {
      setVisitError('Still loading the Visits configuration -- try again in a moment.');
      return;
    }

    const { plan, missing } = buildVisitPlan(
      start,
      end,
      visitsPerDay,
      visitsFirstDay,
      visitsLastDay,
      visitDuration,
      visitMapping,
      bankHolidays,
    );
    if (missing.length > 0) {
      setVisitError(`No product is configured in Settings > Bookings > Visits for: ${missing.join(', ')}.`);
      return;
    }

    const byProduct = new Map<string, { name: string; price: number; quantity: number }>();
    for (const { productId } of plan) {
      const product = products.find((p) => p._id === productId);
      if (!product) continue;
      const existing = byProduct.get(productId);
      if (existing) existing.quantity += visitAnimalIds.length;
      else byProduct.set(productId, { name: product.name, price: product.price, quantity: visitAnimalIds.length });
    }

    setLineItems((prev) => mergeLineItemsByProduct(prev, byProduct));
    setVisitSaved(true);
  }

  // Resolves the single Day Care product (Settings > Bookings > Day Care,
  // Half/Full Day depending on the AM/PM combo) and adds one line item
  // quantity-per-animal, same product-resolution rule the New Booking
  // modal's Day Care submit uses.
  function handleSaveDayCare() {
    setDayCareError(null);
    setDayCareSaved(false);
    if (dayCareAnimalIds.length === 0) {
      setDayCareError('Choose at least one animal.');
      return;
    }
    if (dayCareCalendarOpen) {
      if (dayCarePicks.length === 0 || !dropOffTime || !collectionTime) {
        setDayCareError('Pick at least one day on the calendar, and choose both a drop off and collection time.');
        return;
      }
      if (!visitMapping) {
        setDayCareError('Still loading the Day Care configuration -- try again in a moment.');
        return;
      }
      const ids = dayCarePicks.map((p) => dayCareProductForPick(visitMapping, p));
      const missingPick = dayCarePicks.find((_, i) => !ids[i]);
      if (missingPick) {
        setDayCareError(
          `No product is configured in Settings > Bookings > Day Care for: ${isFullDayCare(missingPick) ? 'Full Day' : 'Half Day'}.`,
        );
        return;
      }
      setLineItems((prev) => mergeLineItemsByProduct(prev, lineItemsFromProducts(ids, products, dayCareAnimalIds.length)));
      setDayCareSaved(true);
      return;
    }
    if (!dayCareDate || !dropOffTime || !collectionTime) {
      setDayCareError('Choose a date, and both a drop off and collection time.');
      return;
    }
    if (!visitMapping) {
      setDayCareError('Still loading the Day Care configuration -- try again in a moment.');
      return;
    }
    const productId = dayCareProductFor(visitMapping, dropOffPeriod, collectionPeriod);
    const product = productId ? products.find((p) => p._id === productId) : undefined;
    if (!product) {
      const isFullDay = dropOffPeriod === 'AM' && collectionPeriod === 'PM';
      setDayCareError(`No product is configured in Settings > Bookings > Day Care for: ${isFullDay ? 'Full Day' : 'Half Day'}.`);
      return;
    }
    setLineItems((prev) =>
      mergeLineItemsByProduct(
        prev,
        new Map([[product._id, { name: product.name, price: product.price, quantity: dayCareAnimalIds.length }]]),
      ),
    );
    setDayCareSaved(true);
  }

  // Calls the same backend boarding-plan endpoint (DayBookingsService.
  // computeBoardingPlan) the New Booking modal's Boarding submit uses, then
  // aggregates its day-by-day lines into line items by product.
  async function handleSaveBoarding() {
    setBoardingError(null);
    setBoardingSaved(false);
    if (boardingAnimalIds.length === 0) {
      setBoardingError('Choose at least one animal.');
      return;
    }
    if (!boardingStartDate || !boardingEndDate) {
      setBoardingError('Choose a start and end date.');
      return;
    }
    if (!boardingDropOffTime || !boardingPickUpTime) {
      setBoardingError('Choose a drop off and pick up time.');
      return;
    }
    const startIso = `${boardingStartDate}T${boardingDropOffTime}:00`;
    const endIso = `${boardingEndDate}T${boardingPickUpTime}:00`;
    if (new Date(endIso) <= new Date(startIso)) {
      setBoardingError('Pick up must be after drop off.');
      return;
    }
    setBoardingSaving(true);
    try {
      const plan = await api.getBoardingPlan(startIso, endIso, boardingAnimalIds.length);
      if (plan.missing.length > 0) {
        setBoardingError(`No product is configured in Settings > Bookings for: ${plan.missing.join(', ')}.`);
        return;
      }
      if (plan.lines.length === 0) {
        setBoardingError('This stay is too short to book anything. Check the dates and times.');
        return;
      }
      const byProduct = new Map<string, { name: string; price: number; quantity: number }>();
      for (const line of plan.lines) {
        if (!line.productId || line.placeholder) continue;
        const product = products.find((p) => p._id === line.productId);
        if (!product) continue;
        const existing = byProduct.get(line.productId);
        if (existing) existing.quantity += 1;
        else byProduct.set(line.productId, { name: product.name, price: product.price, quantity: 1 });
      }
      setLineItems((prev) => mergeLineItemsByProduct(prev, byProduct));
      setBoardingSaved(true);
    } catch (err) {
      setBoardingError(err instanceof Error ? err.message : 'Failed to work out the boarding plan');
    } finally {
      setBoardingSaving(false);
    }
  }

  const selectedCustomer = customers.find((c) => c._id === custId);
  const subtotal = lineItems.reduce((sum, item) => sum + lineItemAmount(item), 0);

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!custId && !manualCustomer) {
      setError(kind === 'quote' ? 'Choose a customer or add a manual customer.' : 'Choose a customer.');
      return;
    }
    // Both footer buttons are real type="submit" buttons (so the browser's
    // native required-field validation still runs for either) distinguished
    // by which one triggered this submit -- e.nativeEvent.submitter is the
    // standard way to tell them apart.
    const submitter = (e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement | null;
    const alsoSend = submitter?.value === 'send';
    setSubmitting(true);
    setError(null);
    try {
      const paymentTerms = terms.find((t) => t._id === termId)?.text;
      let saved: Invoice | Quote;
      if (kind === 'invoice') {
        const payload = {
          customer: custId,
          lineItems,
          issueDate,
          dueDate: dateValue,
          paymentTerms,
          subject: subject || undefined,
        };
        saved = existing ? await api.updateInvoice(existing._id, payload) : await api.createInvoice(payload);
      } else {
        // Persisted so accepting the quote can create these as real bookings
        // on the calendar; null clears a plan staff have emptied out. A quote
        // only ever carries one of the three (the toggles are mutually
        // exclusive), so whichever section isn't showing sends null.
        const sortedVisitPicks = [...visitPicks].sort((a, b) => a.date.localeCompare(b.date));
        const sortedDayCarePicks = [...dayCarePicks].sort((a, b) => a.date.localeCompare(b.date));
        const visitPlan =
          showVisits && visitAnimalIds.length > 0 && visitCalendarOpen && sortedVisitPicks.length > 0
            ? {
                animals: visitAnimalIds,
                startDate: sortedVisitPicks[0].date,
                endDate: sortedVisitPicks[sortedVisitPicks.length - 1].date,
                visitsPerDay,
                visitsFirstDay: sortedVisitPicks[0].visits,
                visitsLastDay: sortedVisitPicks[sortedVisitPicks.length - 1].visits,
                visitDuration,
                days: sortedVisitPicks,
              }
            : showVisits && !visitCalendarOpen && visitAnimalIds.length > 0 && visitStartDate && visitEndDate
            ? {
                animals: visitAnimalIds,
                startDate: visitStartDate,
                endDate: visitEndDate,
                visitsPerDay,
                visitsFirstDay,
                visitsLastDay,
                visitDuration,
              }
            : null;
        const dayCarePlan =
          showDayCare && dayCareCalendarOpen && dayCareAnimalIds.length > 0 && sortedDayCarePicks.length > 0 && dropOffTime && collectionTime
            ? {
                animals: dayCareAnimalIds,
                date: sortedDayCarePicks[0].date,
                dropOffPeriod: sortedDayCarePicks[0].dropOffPeriod,
                dropOffTime,
                collectionPeriod: sortedDayCarePicks[0].collectionPeriod,
                collectionTime,
                days: sortedDayCarePicks,
              }
            : showDayCare && !dayCareCalendarOpen && dayCareAnimalIds.length > 0 && dayCareDate && dropOffTime && collectionTime
              ? { animals: dayCareAnimalIds, date: dayCareDate, dropOffPeriod, dropOffTime, collectionPeriod, collectionTime }
              : null;
        const boardingPlan =
          showBoarding && boardingAnimalIds.length > 0 && boardingStartDate && boardingEndDate && boardingDropOffTime && boardingPickUpTime
            ? {
                animals: boardingAnimalIds,
                startDate: boardingStartDate,
                dropOffTime: boardingDropOffTime,
                endDate: boardingEndDate,
                pickUpTime: boardingPickUpTime,
              }
            : null;
        const payload = {
          ...(manualCustomer
            ? { manualCustomerName: manualCustomer.name, manualCustomerEmail: manualCustomer.email }
            : { customer: custId }),
          lineItems,
          issueDate,
          validUntil: dateValue,
          paymentTerms,
          subject: subject || undefined,
          visitPlan,
          dayCarePlan,
          boardingPlan,
        };
        saved = existing ? await api.updateQuote(existing._id, payload) : await api.createQuote(payload);
      }
      if (alsoSend) {
        // A freshly-created document comes back with `customer` as a bare
        // id, not populated (unlike update/list/findOne) -- substitute the
        // full customer we already have in hand so the send preview shows
        // their name instead of a raw id.
        setPendingSend(selectedCustomer ? { ...saved, customer: selectedCustomer } : saved);
      } else {
        onSaved();
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : `Failed to save ${kind}`);
    } finally {
      setSubmitting(false);
    }
  }

  // The document is already saved by the time this renders (handleSubmit's
  // "send" path only sets pendingSend after a successful save) -- so Cancel
  // here just skips the preview, it never discards anything. A failed send
  // (network blip etc.) leaves the document saved as a draft, resendable
  // later from the normal Send action; matches how that action already
  // behaves elsewhere (SendPreviewModal always closes after Send regardless
  // of outcome, with no dedicated failure state of its own).
  if (pendingSend) {
    return (
      <SendPreviewModal
        kind={kind}
        doc={pendingSend}
        onClose={onSaved}
        onConfirm={async () => {
          try {
            if (kind === 'invoice') await api.sendInvoiceEmail(pendingSend._id);
            else await api.sendQuoteEmail(pendingSend._id);
          } catch {
            // Swallowed deliberately -- see comment above.
          }
        }}
      />
    );
  }

  const isInvoice = kind === 'invoice';
  const number = existing ? (isInvoice ? (existing as Invoice).invoiceNumber : (existing as Quote).quoteNumber) : null;
  const title = `${existing ? 'Edit' : 'New'} ${isInvoice ? 'Invoice' : 'Quote'}`;
  const dateLabel = isInvoice ? 'Due date' : 'Valid until';

  return (
    <Modal title={title} onClose={onClose} xl>
      {error && <div className="error-banner">{error}</div>}
      {showManualCustomer && (
        <ManualCustomerModal onClose={() => setShowManualCustomer(false)} onSet={handleManualCustomerSet} />
      )}
      <form onSubmit={handleSubmit}>
        <div className="card">
          <div className="section-title">Customer</div>
          <div className="field">
            <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginBottom: 6, flexWrap: 'wrap' }}>
              <label style={{ margin: 0 }}>Customer</label>
              {kind === 'quote' && !manualCustomer && (
                <button
                  type="button"
                  className="btn btn-success btn-sm"
                  onClick={() => setShowManualCustomer(true)}
                >
                  Manual Customer
                </button>
              )}
              {kind === 'quote' && <ToggleSwitch checked={showVisits} onChange={enableVisits} label="Visits" />}
              {kind === 'quote' && <ToggleSwitch checked={showDayCare} onChange={enableDayCare} label="Day Care" />}
              {kind === 'quote' && <ToggleSwitch checked={showBoarding} onChange={enableBoarding} label="Boarding" />}
            </div>
            {manualCustomer ? (
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  border: '1px solid var(--border)',
                  borderRadius: 8,
                  padding: '10px 12px',
                }}
              >
                <div>
                  <div style={{ fontWeight: 600 }}>{manualCustomer.name}</div>
                  <div style={{ fontSize: '0.82rem', color: 'var(--muted)' }}>{manualCustomer.email}</div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--muted)', marginTop: 2 }}>
                    Manual customer -- a real record is created once this quote is accepted.
                  </div>
                </div>
                <button type="button" className="btn-link" onClick={() => setManualCustomer(null)}>
                  Remove
                </button>
              </div>
            ) : (
              <CustomerPicker customers={customers} value={custId} onChange={setCustId} />
            )}
          </div>
          {selectedCustomer && !manualCustomer && (
            <dl className="kv-grid">
              <dt>Address</dt>
              <dd>{selectedCustomer.address || '—'}</dd>
              <dt>Phone</dt>
              <dd>{selectedCustomer.phoneNumber || '—'}</dd>
              <dt>Email</dt>
              <dd>{selectedCustomer.email || '—'}</dd>
              {customerPets.length > 0 && (
                <>
                  <dt>Pets</dt>
                  <dd>
                    {customerPets.map((pet) => (
                      <div key={pet._id}>{pet.name}</div>
                    ))}
                  </dd>
                </>
              )}
            </dl>
          )}
        </div>

        <div className="card">
          <div className="section-title">{isInvoice ? 'Invoice Details' : 'Quote Details'}</div>
          {number && (
            <div className="field">
              <label>{isInvoice ? 'Invoice #' : 'Quote #'}</label>
              <input type="text" value={number} disabled />
            </div>
          )}
          <div className="field-row">
            <div className="field">
              <label>Issue date</label>
              <DateInput value={issueDate} onChange={handleIssueDateChange} required />
            </div>
            <div className="field">
              <label>Terms</label>
              <select value={termId} onChange={(e) => handleTermChange(e.target.value)}>
                <option value="">None</option>
                {terms.map((t) => (
                  <option key={t._id} value={t._id}>
                    {t.text}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>{isInvoice ? dateLabel : `${dateLabel} (7 days)`}</label>
              <DateInput value={dateValue} onChange={setDateValue} readOnly={!isInvoice} disabled={!isInvoice} required />
            </div>
          </div>
          <div className="field">
            <label>Subject</label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={`Let your customer know what this ${kind} is for`}
            />
          </div>
        </div>

        {kind === 'quote' && showVisits && (
          <div className="card">
            <div className="section-title">Visits</div>
            <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
              Populates the line items below from a date range, or from days picked on the calendar, using Settings
              &gt; Bookings &gt; Visits. When the customer accepts the quote, these visits are booked on the calendar
              automatically.
            </p>
            {visitError && <div className="error-banner">{visitError}</div>}
            <div className="field">
              <label>Animals</label>
              {!custId ? (
                <div className="field-hint" style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
                  Select a customer first.
                </div>
              ) : customerPets.length === 0 ? (
                <div className="field-hint" style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
                  This customer has no animals on file.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {customerPets.map((a) => (
                    <label key={a._id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 400 }}>
                      <input
                        type="checkbox"
                        checked={visitAnimalIds.includes(a._id)}
                        onChange={() => toggleVisitAnimal(a._id)}
                      />
                      {a.name} ({a.species})
                    </label>
                  ))}
                </div>
              )}
            </div>
            <div className="field-row">
              <div className="field">
                <label>How Many Visits per Day</label>
                <select value={visitsPerDay} onChange={(e) => setVisitsPerDay(e.target.value as VisitCount)}>
                  <option value="1">1</option>
                  <option value="2">2</option>
                </select>
              </div>
              <div className="field">
                <label>Visit Length</label>
                <select value={visitDuration} onChange={(e) => setVisitDuration(e.target.value as VisitDuration)}>
                  <option value="20">20 minutes</option>
                  <option value="30">30 minutes</option>
                  <option value="40">40 minutes</option>
                </select>
              </div>
            </div>
            <div className="dp-toggle-row">
              <button
                type="button"
                className={`btn btn-sm btn-secondary dp-toggle${visitCalendarOpen ? ' btn-on' : ''}`}
                onClick={toggleVisitCalendar}
                aria-expanded={visitCalendarOpen}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="4.5" width="18" height="16.5" rx="2.5" />
                  <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
                </svg>
                {visitCalendarOpen ? 'Hide calendar' : 'Show calendar'}
              </button>
            </div>
            {visitCalendarOpen ? (
              <>
                <div style={{ maxWidth: 480 }}>
                  <DatePickerCalendar
                    mode="multi"
                    selected={visitPicks.map((p) => p.date)}
                    onChange={changeVisitDays}
                    bankHolidays={bankHolidays}
                    subLabel={(key) => {
                      const pick = visitPicks.find((p) => p.date === key);
                      return pick ? (pick.visits === '2' ? 'AM+PM' : pick.visitTime) : undefined;
                    }}
                  />
                </div>
                <DayPicksTable kind="visits" picks={visitPicks} onChange={setVisitPicks} productFor={visitRowProduct} />
              </>
            ) : (
            <>
            <div className="field-row">
              <div className="field">
                <label>Start Date</label>
                <DateInput value={visitStartDate} onChange={setVisitStartDate} />
              </div>
              <div className="field">
                <label>Visits on First Date</label>
                <select value={visitsFirstDay} onChange={(e) => setVisitsFirstDay(e.target.value as VisitCount)}>
                  <option value="1">1</option>
                  <option value="2">2</option>
                </select>
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label>End Date</label>
                <DateInput value={visitEndDate} onChange={setVisitEndDate} />
              </div>
              <div className="field">
                <label>Visits on End Date</label>
                <select value={visitsLastDay} onChange={(e) => setVisitsLastDay(e.target.value as VisitCount)}>
                  <option value="1">1</option>
                  <option value="2">2</option>
                </select>
              </div>
            </div>
            </>
            )}
            <div className="modal-actions" style={{ justifyContent: 'flex-start', alignItems: 'center' }}>
              <button type="button" className="btn btn-primary" onClick={handleSaveVisits}>
                Save
              </button>
              {visitSaved && (
                <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>
                  Added to the line items below.
                </span>
              )}
            </div>
          </div>
        )}

        {kind === 'quote' && showDayCare && (
          <div className="card">
            <div className="section-title">Day Care</div>
            <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
              Populates the line items below from one day, or several days picked on the calendar, using Settings
              &gt; Bookings &gt; Day Care. When the customer accepts the quote, this is booked on the calendar
              automatically.
            </p>
            {dayCareError && <div className="error-banner">{dayCareError}</div>}
            <div className="field">
              <label>Animals</label>
              {!custId ? (
                <div className="field-hint" style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
                  Select a customer first.
                </div>
              ) : customerPets.length === 0 ? (
                <div className="field-hint" style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
                  This customer has no animals on file.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {customerPets.map((a) => (
                    <label key={a._id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 400 }}>
                      <input
                        type="checkbox"
                        checked={dayCareAnimalIds.includes(a._id)}
                        onChange={() => toggleDayCareAnimal(a._id)}
                      />
                      {a.name} ({a.species})
                    </label>
                  ))}
                </div>
              )}
            </div>
            <div className="dp-toggle-row">
              <button
                type="button"
                className={`btn btn-sm btn-secondary dp-toggle${dayCareCalendarOpen ? ' btn-on' : ''}`}
                onClick={toggleDayCareCalendar}
                aria-expanded={dayCareCalendarOpen}
              >
                <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                  <rect x="3" y="4.5" width="18" height="16.5" rx="2.5" />
                  <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
                </svg>
                {dayCareCalendarOpen ? 'Hide calendar' : 'Show calendar'}
              </button>
            </div>
            {!dayCareCalendarOpen && (
              <div className="field">
                <label>Date</label>
                <DateInput value={dayCareDate} onChange={setDayCareDate} />
              </div>
            )}
            <div className="field-row">
              <div className="field">
                <label>Drop Off</label>
                <select value={dropOffPeriod} onChange={(e) => setDropOffPeriod(e.target.value as 'AM' | 'PM')}>
                  <option value="AM">AM</option>
                  <option value="PM">PM</option>
                </select>
              </div>
              <div className="field">
                <label>Drop Off Time</label>
                <input type="time" lang="en-GB" value={dropOffTime} onChange={(e) => setDropOffTime(e.target.value)} />
                <TimeReadout value={dropOffTime} />
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label>Collection</label>
                <select value={collectionPeriod} onChange={(e) => setCollectionPeriod(e.target.value as 'AM' | 'PM')}>
                  <option value="AM">AM</option>
                  <option value="PM">PM</option>
                </select>
              </div>
              <div className="field">
                <label>Collection Time</label>
                <input
                  type="time"
                  lang="en-GB"
                  value={collectionTime}
                  onChange={(e) => setCollectionTime(e.target.value)}
                />
                <TimeReadout value={collectionTime} />
              </div>
            </div>
            {dayCareCalendarOpen && (
              <>
                <div style={{ maxWidth: 480 }}>
                  <DatePickerCalendar
                    mode="multi"
                    selected={dayCarePicks.map((p) => p.date)}
                    onChange={changeDayCareDays}
                    bankHolidays={bankHolidays}
                    subLabel={(key) => {
                      const pick = dayCarePicks.find((p) => p.date === key);
                      return pick ? (isFullDayCare(pick) ? 'Full' : 'Half') : undefined;
                    }}
                  />
                </div>
                <DayPicksTable kind="dayCare" picks={dayCarePicks} onChange={setDayCarePicks} productFor={dayCareRowProduct} />
              </>
            )}
            <div className="modal-actions" style={{ justifyContent: 'flex-start', alignItems: 'center' }}>
              <button type="button" className="btn btn-primary" onClick={handleSaveDayCare}>
                Save
              </button>
              {dayCareSaved && (
                <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>
                  Added to the line items below.
                </span>
              )}
            </div>
          </div>
        )}

        {kind === 'quote' && showBoarding && (
          <div className="card">
            <div className="section-title">Boarding</div>
            <p style={{ color: 'var(--muted)', fontSize: '0.88rem', marginTop: -6 }}>
              Populates the line items below from a date range, using Settings &gt; Bookings &gt; Boarding. When the
              customer accepts the quote, the stay is booked on the calendar automatically.
            </p>
            {boardingError && <div className="error-banner">{boardingError}</div>}
            <div className="field">
              <label>Animals</label>
              {!custId ? (
                <div className="field-hint" style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
                  Select a customer first.
                </div>
              ) : customerPets.length === 0 ? (
                <div className="field-hint" style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
                  This customer has no animals on file.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                  {customerPets.map((a) => (
                    <label key={a._id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 400 }}>
                      <input
                        type="checkbox"
                        checked={boardingAnimalIds.includes(a._id)}
                        onChange={() => toggleBoardingAnimal(a._id)}
                      />
                      {a.name} ({a.species})
                    </label>
                  ))}
                </div>
              )}
            </div>
            <div className="field-row">
              <div className="field">
                <label>Start Date</label>
                <DateInput value={boardingStartDate} onChange={setBoardingStartDate} />
              </div>
              <div className="field">
                <label>Drop Off Time</label>
                <input
                  type="time"
                  lang="en-GB"
                  value={boardingDropOffTime}
                  onChange={(e) => setBoardingDropOffTime(e.target.value)}
                />
                <TimeReadout value={boardingDropOffTime} />
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label>End Date</label>
                <DateInput value={boardingEndDate} onChange={setBoardingEndDate} />
              </div>
              <div className="field">
                <label>Pick Up Time</label>
                <input
                  type="time"
                  lang="en-GB"
                  value={boardingPickUpTime}
                  onChange={(e) => setBoardingPickUpTime(e.target.value)}
                />
                <TimeReadout value={boardingPickUpTime} />
              </div>
            </div>
            <div className="modal-actions" style={{ justifyContent: 'flex-start', alignItems: 'center' }}>
              <button type="button" className="btn btn-primary" onClick={handleSaveBoarding} disabled={boardingSaving}>
                {boardingSaving ? 'Computing…' : 'Save'}
              </button>
              {boardingSaved && (
                <span style={{ color: 'var(--brand-green)', fontSize: '0.85rem', fontWeight: 600 }}>
                  Added to the line items below.
                </span>
              )}
            </div>
          </div>
        )}

        <div className="card">
          <div className="section-title">Item Table</div>
          <ItemTable
            lineItems={lineItems}
            products={products}
            onChange={setLineItems}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', marginTop: 16 }}>
            <div style={{ width: 260 }}>
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  padding: '10px 0',
                  fontWeight: 700,
                  fontSize: '1.05rem',
                }}
              >
                <span>Total (£)</span>
                <span>£{subtotal.toFixed(2)}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="modal-actions">
          <button type="button" className="btn btn-secondary" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" name="action" value="draft" className="btn btn-secondary" disabled={submitting}>
            {submitting ? 'Saving…' : existing ? 'Save changes' : 'Save as Draft'}
          </button>
          <button type="submit" name="action" value="send" className="btn btn-primary" disabled={submitting}>
            {submitting ? 'Saving…' : existing ? 'Save and Send' : 'Create and Send'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
