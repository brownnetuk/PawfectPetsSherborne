import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import * as apiClient from '../api/client';
import BookingInvoicePrompt from './BookingInvoicePrompt';
import CustomerPicker from './CustomerPicker';
import DateInput from './DateInput';
import { TimeReadout } from './DateTimeReadout';
import Modal from './Modal';
import DatePickerCalendar from './DatePickerCalendar';
import DayPicksTable from './DayPicksTable';
import type { RowProduct } from './DayPicksTable';
import { addDays, buildVisitPlan, dateKey, parseYmd } from '../utils/visitPlan';
import type { VisitCount, VisitDuration, VisitTime } from '../utils/visitPlan';
import { annualLeaveOn, rangeOverlapsAnnualLeave } from '../utils/annualLeave';
import { isVisitProduct, visitCountForProduct } from '../utils/visitMapping';
import { chargesVisitTravel } from '../utils/travelLines';
import {
  dayCareProductForPick,
  isFullDayCare,
  visitPicksFromRange,
  visitBookingsForPick,
} from '../utils/dayPicks';
import type { DayCareDayPick, VisitDayPick } from '../utils/dayPicks';
import type { Animal, AnnualLeave, BankHoliday, Customer, DayBooking, Product, VisitMapping } from '../types';

type Service = 'visits' | 'daycare' | 'boarding';

type SubmitResult = { created: number; updated: number; deleted: number; skipped: number };

// Reserves enough vertical space for a two-line label so a longer label in
// one column of a field-row (e.g. "Visits on First Date") doesn't push its
// input down relative to the shorter labels beside it ("Start Date", "AM/PM").
const ROW_LABEL_STYLE: React.CSSProperties = { minHeight: 34 };

function animalId(animal: DayBooking['animal']): string {
  return typeof animal === 'string' ? animal : animal._id;
}
function productIdOf(product: DayBooking['product']): string {
  return typeof product === 'string' ? product : product._id;
}
// Every pet a row covers -- its main `animal` plus any `additionalAnimals`
// (a multi-pet Visits booking is a single row per day).
function bookingAnimalIds(b: DayBooking): string[] {
  return [animalId(b.animal), ...(b.additionalAnimals ?? []).map(animalId)];
}
function invoiceIdOf(invoice: DayBooking['invoice']): string | null {
  return !invoice ? null : typeof invoice === 'string' ? invoice : invoice._id;
}

// Passed when reopening this modal from an animal already booked in the
// Visits section (Bookings page) -- pre-fills the form with that animal's
// detected date range, and switches Create into an Update that diffs
// against its existing day-by-day entries instead of just skipping them.
export interface NewBookingInitial {
  customerId: string;
  animalIds: string[];
  startDate: string;
  endDate: string;
  visitsPerDay: VisitCount;
  visitsFirstDay: VisitCount;
  visitsLastDay: VisitCount;
  visitDuration: VisitDuration;
  amPmFirstDay: VisitTime;
  amPmLastDay: VisitTime;
  editAnimalId: string;
  editEntries: { date: string; bookingId: string }[];
}

// Reopens this modal to edit an existing boarding stay (see the calendar's
// boarding card). Save deletes the stay (by stayId) and recreates it from the
// edited dates/times/dogs.
export interface BoardingEditInitial {
  stayId: string;
  customerId: string;
  animalIds: string[];
  startDate: string; // yyyy-MM-dd
  dropOffTime: string; // HH:mm
  endDate: string; // yyyy-MM-dd
  pickUpTime: string; // HH:mm
}

// Reopens this modal to edit an existing day-care booking (its dog-name link).
// Save deletes the booking (by stayId, incl. any travel row) and recreates it.
export interface DayCareEditInitial {
  stayId: string;
  customerId: string;
  animalId: string;
  date: string; // yyyy-MM-dd
  dropOffPeriod: VisitTime;
  dropOffTime: string; // HH:mm
  collectionPeriod: VisitTime;
  collectionTime: string; // HH:mm
}

export default function NewBookingModal({
  animals,
  customers,
  annualLeave = [],
  initial,
  boardingInitial,
  dayCareInitial,
  initialCustomerId,
  onClose,
  onCreated: onCreatedProp,
}: {
  animals: Animal[];
  customers: Customer[];
  annualLeave?: AnnualLeave[];
  initial?: NewBookingInitial;
  boardingInitial?: BoardingEditInitial;
  dayCareInitial?: DayCareEditInitial;
  // Pre-selects the customer without the full edit machinery `initial`
  // needs -- used by the Customer Detail page's Bookings tab, which already
  // knows the customer and just wants this modal opened ready to go.
  initialCustomerId?: string;
  onClose: () => void;
  onCreated: () => void;
}) {
  const [custId, setCustId] = useState(
    initial?.customerId ?? boardingInitial?.customerId ?? dayCareInitial?.customerId ?? initialCustomerId ?? '',
  );
  // The Service picker only appears for a brand-new booking -- reopening this
  // modal to edit an existing booking (`initial`/`boardingInitial`/`dayCareInitial`)
  // is locked to that service rather than exposing a selector that does nothing.
  const [service, setService] = useState<Service>(
    boardingInitial ? 'boarding' : dayCareInitial ? 'daycare' : 'visits',
  );
  const [animalIds, setAnimalIds] = useState<string[]>(
    initial?.animalIds ?? boardingInitial?.animalIds ?? (dayCareInitial ? [dayCareInitial.animalId] : []),
  );
  const [visitsPerDay, setVisitsPerDay] = useState<VisitCount>(initial?.visitsPerDay ?? '1');
  const [visitDuration, setVisitDuration] = useState<VisitDuration>(initial?.visitDuration ?? '20');
  const [startDate, setStartDate] = useState(initial?.startDate ?? '');
  const [visitsFirstDay, setVisitsFirstDay] = useState<VisitCount>(initial?.visitsFirstDay ?? '1');
  const [amPmFirstDay, setAmPmFirstDay] = useState<VisitTime>(initial?.amPmFirstDay ?? 'PM');
  const [endDate, setEndDate] = useState(initial?.endDate ?? '');
  const [visitsLastDay, setVisitsLastDay] = useState<VisitCount>(initial?.visitsLastDay ?? '1');
  const [amPmLastDay, setAmPmLastDay] = useState<VisitTime>(initial?.amPmLastDay ?? 'AM');
  // A same-day Visits booking has no separate first/end day -- the form
  // hides those counts and books "How Many Visits per Day" on that one day.
  const sameDayVisits = !!startDate && startDate === endDate;
  // Day Care -- single day, same-day drop off/collection.
  const [dayCareDate, setDayCareDate] = useState(dayCareInitial?.date ?? '');
  const [dropOffPeriod, setDropOffPeriod] = useState<VisitTime>(dayCareInitial?.dropOffPeriod ?? 'AM');
  const [dropOffTime, setDropOffTime] = useState(dayCareInitial?.dropOffTime ?? '');
  const [collectionPeriod, setCollectionPeriod] = useState<VisitTime>(dayCareInitial?.collectionPeriod ?? 'PM');
  const [collectionTime, setCollectionTime] = useState(dayCareInitial?.collectionTime ?? '');
  // Boarding -- date range, drop off on the first day and pick up on the last.
  const [boardingStartDate, setBoardingStartDate] = useState(boardingInitial?.startDate ?? '');
  const [boardingDropOffTime, setBoardingDropOffTime] = useState(boardingInitial?.dropOffTime ?? '');
  const [boardingEndDate, setBoardingEndDate] = useState(boardingInitial?.endDate ?? '');
  const [boardingPickUpTime, setBoardingPickUpTime] = useState(boardingInitial?.pickUpTime ?? '');
  // "Show calendar": pick the booked days on a month calendar instead of a
  // date range. Visits and Day Care then book exactly the picked days (gaps
  // allowed), each with its own settings in the Dates and products table;
  // Boarding's calendar just fills in its start and end dates.
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [visitPicks, setVisitPicks] = useState<VisitDayPick[]>([]);
  const [dayCarePicks, setDayCarePicks] = useState<DayCareDayPick[]>([]);
  const [pickData, setPickData] = useState<{ mapping: VisitMapping; bankHolidays: BankHoliday[]; products: Product[] } | null>(
    null,
  );
  const usingVisitPicks = calendarOpen && service === 'visits';
  const usingDayCarePicks = calendarOpen && service === 'daycare';
  // Set when editing an existing stay/booking -- submit deletes it first, then
  // recreates from the edited form.
  const editingStayId = boardingInitial?.stayId;
  const editingDayCareStayId = dayCareInitial?.stayId;
  const isEditing = !!(initial || boardingInitial || dayCareInitial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<SubmitResult | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [deleting, setDeleting] = useState(false);
  // Every row this submit created, so the "Generate an invoice?" prompt that
  // follows a new booking can bill exactly those. Collected by wrapping
  // createDayBooking rather than threading ids through each submit path.
  const createdRows = useRef<DayBooking[]>([]);
  const [invoicePromptRows, setInvoicePromptRows] = useState<DayBooking[] | null>(null);
  const [invoiceNote, setInvoiceNote] = useState<string | null>(null);
  // A new booking holds back the parent's onCreated (which may close this
  // modal) until the invoice prompt is answered; edits pass straight through.
  const saved = useRef(false);
  function onCreated() {
    saved.current = true;
    if (isEditing) onCreatedProp();
  }
  const api = {
    ...apiClient,
    async createDayBooking(input: apiClient.DayBookingInput) {
      const row = await apiClient.createDayBooking(input);
      createdRows.current.push(row);
      return row;
    },
  };

  const customerAnimals = animals
    .filter((a) => a.customer === custId)
    .sort((a, b) => a.name.localeCompare(b.name));

  function handleCustomerChange(id: string) {
    setCustId(id);
    setAnimalIds([]);
  }

  function toggleAnimal(id: string) {
    setAnimalIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  }

  function toggleCalendar() {
    if (calendarOpen) {
      setCalendarOpen(false);
      return;
    }
    // Start from whatever the date fields already say.
    if (visitPicks.length === 0 && startDate && endDate) {
      setVisitPicks(
        visitPicksFromRange(
          startDate,
          endDate,
          visitsPerDay,
          sameDayVisits ? visitsPerDay : visitsFirstDay,
          sameDayVisits ? visitsPerDay : visitsLastDay,
          visitDuration,
          amPmFirstDay,
          amPmLastDay,
        ),
      );
    }
    if (dayCarePicks.length === 0 && dayCareDate) {
      setDayCarePicks([{ date: dayCareDate, dropOffPeriod, collectionPeriod }]);
    }
    setCalendarOpen(true);
    if (!pickData) {
      Promise.all([api.getVisitMapping(), api.listBankHolidays(), api.listProducts()])
        .then(([mapping, bankHolidays, products]) => setPickData({ mapping, bankHolidays, products }))
        .catch(() => {
          // The table shows "Loading" until this works; saving resolves products itself.
        });
    }
  }

  function annualLeaveReason(key: string): string | undefined {
    const leave = annualLeaveOn(parseYmd(key), annualLeave);
    return leave ? `Annual Leave (${leave.name})` : undefined;
  }

  function productName(id: string | null, missing: string): RowProduct {
    if (!pickData) return { name: 'Loading…' };
    if (!id) return { name: null, missing };
    return { name: pickData.products.find((p) => p._id === id)?.name ?? 'Unknown product' };
  }

  function visitRowProduct(pick: VisitDayPick): RowProduct[] {
    if (!pickData) return [{ name: 'Loading…' }];
    const rows = visitBookingsForPick(pickData.mapping, pickData.bankHolidays, pick);
    return rows.map((r) => ({
      ...productName(r.productId, `Nothing set in Settings > Bookings > Visits for ${r.missing}`),
      label: rows.length > 1 ? r.visitTime : undefined,
    }));
  }

  function dayCareRowProduct(pick: DayCareDayPick): RowProduct {
    if (!pickData) return { name: 'Loading…' };
    return productName(
      dayCareProductForPick(pickData.mapping, pick),
      `Nothing set in Settings > Bookings > Day Care for ${isFullDayCare(pick) ? 'Full Day' : 'Half Day'}`,
    );
  }

  // New days take the form's current defaults; days already picked keep theirs.
  function changeVisitDays(keys: string[]) {
    const byDate = new Map(visitPicks.map((p) => [p.date, p]));
    setVisitPicks(keys.map((date) => byDate.get(date) ?? { date, visits: visitsPerDay, duration: visitDuration }));
  }
  function changeDayCareDays(keys: string[]) {
    const byDate = new Map(dayCarePicks.map((p) => [p.date, p]));
    setDayCarePicks(keys.map((date) => byDate.get(date) ?? { date, dropOffPeriod, collectionPeriod }));
  }

  // Deletes every day of the detected range for the animal this modal was
  // opened to edit -- the whole booking, not just what's currently in the
  // form (so shrinking the range first then deleting still removes
  // everything the range originally covered).
  async function handleDelete() {
    if (!initial) return;
    setDeleting(true);
    setError(null);
    try {
      for (const entry of initial.editEntries) {
        await api.deleteDayBooking(entry.bookingId);
      }
      setConfirmDelete(false);
      onCreated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete this booking');
      setDeleting(false);
    }
  }

  // Every saved row of the booking being edited (none for a new booking).
  async function rowsOfEditedBooking(): Promise<DayBooking[]> {
    const stayId = service === 'boarding' ? editingStayId : service === 'daycare' ? editingDayCareStayId : undefined;
    if (stayId) return api.getBoardingStay(stayId);
    if (initial && initial.editEntries.length > 0) {
      const ids = new Set(initial.editEntries.map((e) => e.bookingId));
      const dates = initial.editEntries.map((e) => e.date).sort();
      const rows = await api.listDayBookings(dates[0], dateKey(addDays(parseYmd(dates[dates.length - 1]), 1)));
      return rows.filter((b) => ids.has(b._id));
    }
    return [];
  }

  // The invoice the booking being edited is on, if any.
  async function invoiceOfEditedBooking(): Promise<string | null> {
    const rows = await rowsOfEditedBooking();
    return rows.map((b) => invoiceIdOf(b.invoice)).find((id) => !!id) ?? null;
  }

  // The invoice(s) the booking being edited is already on, shown as links
  // beside "Update booking". Usually one; a booking billed across several
  // invoices lists each.
  const [linkedInvoices, setLinkedInvoices] = useState<{ _id: string; invoiceNumber: string }[]>([]);
  useEffect(() => {
    if (!isEditing) return;
    let cancelled = false;
    rowsOfEditedBooking()
      .then((rows) => {
        if (cancelled) return;
        const seen = new Map<string, string>();
        for (const b of rows) {
          if (b.invoice && typeof b.invoice !== 'string' && !seen.has(b.invoice._id)) {
            seen.set(b.invoice._id, b.invoice.invoiceNumber);
          }
        }
        setLinkedInvoices([...seen].map(([_id, invoiceNumber]) => ({ _id, invoiceNumber })));
      })
      .catch(() => {
        // Only informational -- the form still works without the links.
      });
    return () => {
      cancelled = true;
    };
    // Loads once for the booking this modal was opened on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Finds an owner's travel product when they're Travel Chargeable for
  // Visits, so Visits can auto-add it alongside the main product, same as the
  // day panel's own maybeAddTravel on BookingsPage. Day Care and Boarding
  // never carry travel.
  function travelProductFor(animalIdVal: string): string | null {
    const animal = animals.find((a) => a._id === animalIdVal);
    const owner = animal ? customers.find((c) => c._id === animal.customer) : undefined;
    return chargesVisitTravel(owner) ? (owner!.travelProduct ?? null) : null;
  }

  async function submitVisits() {
    const picks = [...visitPicks].sort((a, b) => a.date.localeCompare(b.date));
    if (usingVisitPicks) {
      if (picks.length === 0) {
        setError('Pick at least one day on the calendar.');
        return;
      }
    } else if (!startDate || !endDate) {
      setError('Choose a start and end date.');
      return;
    }
    const start = parseYmd(usingVisitPicks ? picks[0].date : startDate);
    const end = parseYmd(usingVisitPicks ? picks[picks.length - 1].date : endDate);
    if (end < start) {
      setError('End date must be on or after the start date.');
      return;
    }
    if (
      usingVisitPicks
        ? picks.some((p) => annualLeaveOn(parseYmd(p.date), annualLeave))
        : rangeOverlapsAnnualLeave(start, end, annualLeave)
    ) {
      setError('This booking includes a day marked as Annual Leave in Settings > Invoices. Bookings are blocked on those days.');
      return;
    }

    setBusy(true);
    try {
      const [mapping, bankHolidays] = await Promise.all([api.getVisitMapping(), api.listBankHolidays()]);

      // Shared across every selected animal -- the product for a given day
      // doesn't depend on which animal is being booked. Calendar-picked days
      // carry their own visit count, length and AM/PM.
      const { plan, missing } = usingVisitPicks
        ? (() => {
            const missingSet = new Set<string>();
            // A 2-visit day with different AM/PM lengths books two rows.
            const days = picks.flatMap((p) =>
              visitBookingsForPick(mapping, bankHolidays, p).flatMap((b) => {
                if (!b.productId) {
                  missingSet.add(b.missing);
                  return [];
                }
                return [{ date: parseYmd(p.date), productId: b.productId, visitTime: b.visitTime }];
              }),
            );
            return { plan: days, missing: [...missingSet] };
          })()
        : buildVisitPlan(
            start,
            end,
            visitsPerDay,
            sameDayVisits ? visitsPerDay : visitsFirstDay,
            sameDayVisits ? visitsPerDay : visitsLastDay,
            visitDuration,
            mapping,
            bankHolidays,
            amPmFirstDay,
            amPmLastDay,
          );

      if (missing.length > 0) {
        setError(`No product is configured in Settings > Bookings > Visits for: ${missing.join(', ')}.`);
        setBusy(false);
        return;
      }

      const existing = await api.listDayBookings(dateKey(start), dateKey(addDays(end, 1)));
      // b.date is a UTC ISO string -- parse it back into a Date first so the
      // local getters undo the server's local-midnight-to-UTC offset, same
      // fix as productAvailability's dayTypeFor (a raw slice(0,10) compares
      // the wrong calendar day).
      const existingVisitsByDay = new Map<string, DayBooking[]>();
      for (const b of existing) {
        if (!isVisitProduct(mapping, productIdOf(b.product))) continue;
        const key = dateKey(new Date(b.date));
        existingVisitsByDay.set(key, [...(existingVisitsByDay.get(key) ?? []), b]);
      }

      // One booking per day for all the selected pets -- one product, billed
      // once -- not a row per pet. The pet being edited (if still selected)
      // stays the row's main animal so its existing rows can be updated in
      // place; the others ride along as additionalAnimals.
      const primaryId = initial && animalIds.includes(initial.editAnimalId) ? initial.editAnimalId : animalIds[0];
      const otherIds = animalIds.filter((id) => id !== primaryId);
      const selected = new Set(animalIds);
      const travelProductId = travelProductFor(primaryId);
      // One travel per visit: a 2 x Visit (AM & PM) day carries 2 x Travel.
      const travelQuantityFor = (pid: string) => visitCountForProduct(mapping, pid) ?? 1;
      // The day's own uninvoiced travel row for the booking's pet, if any.
      const travelRowOn = (key: string) =>
        travelProductId
          ? existing.find(
              (t) =>
                !removed.has(t._id) &&
                !t.invoice &&
                animalId(t.animal) === primaryId &&
                dateKey(new Date(t.date)) === key &&
                productIdOf(t.product) === travelProductId,
            )
          : undefined;

      let created = 0;
      let updated = 0;
      let deleted = 0;
      let skipped = 0;
      const removed = new Set<string>();

      async function remove(id: string) {
        await api.deleteDayBooking(id);
        removed.add(id);
        deleted++;
      }
      // A pet's own uninvoiced travel row on a given day -- removed alongside
      // a visit row that's being folded into (or moved off) this booking, so
      // the day doesn't end up charging travel twice.
      async function removeTravelFor(pet: string, key: string) {
        const petTravel = travelProductFor(pet);
        const row = petTravel
          ? existing.find(
              (t) =>
                !removed.has(t._id) &&
                !t.invoice &&
                animalId(t.animal) === pet &&
                dateKey(new Date(t.date)) === key &&
                productIdOf(t.product) === petTravel,
            )
          : undefined;
        if (row) await remove(row._id);
      }

      // Editing an existing range: remove the edited booking's entries for
      // any day that's no longer in the (possibly shortened/moved) new range,
      // or every entry if its pet was unchecked (the booking is recreated
      // below under the first pet still selected).
      const newDateKeys = new Set(plan.map((p) => dateKey(p.date)));
      const editRowIds = new Set<string>();
      if (initial) {
        for (const entry of initial.editEntries) {
          if (primaryId !== initial.editAnimalId || !newDateKeys.has(entry.date)) {
            await remove(entry.bookingId);
            if (primaryId !== initial.editAnimalId) await removeTravelFor(initial.editAnimalId, entry.date);
          } else {
            editRowIds.add(entry.bookingId);
          }
        }
      }

      // A day can book two rows (AM and PM visits of different lengths):
      // travel covers every visit on the day, and each row reuses at most one
      // of the booking's own rows.
      const dayTravelQuantity = new Map<string, number>();
      for (const { date, productId } of plan) {
        const key = dateKey(date);
        dayTravelQuantity.set(key, (dayTravelQuantity.get(key) ?? 0) + travelQuantityFor(productId));
      }
      const usedRows = new Set<string>();
      const travelDone = new Set<string>();

      for (const { date, productId, visitTime } of plan) {
        const key = dateKey(date);
        const dayVisits = (existingVisitsByDay.get(key) ?? []).filter(
          (b) => !removed.has(b._id) && !usedRows.has(b._id) && bookingAnimalIds(b).some((id) => selected.has(id)),
        );
        const editRow = dayVisits.find((b) => editRowIds.has(b._id));
        if (editRow) usedRows.add(editRow._id);
        const clashes = dayVisits.filter((b) => b !== editRow && !editRowIds.has(b._id));

        if (initial) {
          // Updating a booking: fold in any separate, uninvoiced visit rows
          // the other selected pets already have that day (e.g. older
          // one-row-per-pet bookings), plus their own travel rows, so the day
          // ends up as one booking. Invoiced rows, or rows that also cover a
          // pet that isn't selected here, are left alone.
          let blocked = false;
          for (const b of clashes) {
            if (b.invoice || !bookingAnimalIds(b).every((id) => selected.has(id))) {
              blocked = true;
              continue;
            }
            await remove(b._id);
            if (animalId(b.animal) !== primaryId) await removeTravelFor(animalId(b.animal), key);
          }
          if (blocked && !editRow) {
            skipped++;
            continue;
          }
        } else if (clashes.length > 0) {
          skipped++;
          continue;
        }

        if (editRow) {
          const patch: { product?: string; visitTime?: 'AM' | 'PM' | null; additionalAnimals?: string[] } = {};
          if (productIdOf(editRow.product) !== productId) patch.product = productId;
          if ((editRow.visitTime ?? null) !== (visitTime ?? null)) patch.visitTime = visitTime ?? null;
          const currentOthers = (editRow.additionalAnimals ?? []).map(animalId);
          if (currentOthers.join(',') !== otherIds.join(',')) patch.additionalAnimals = otherIds;
          if (Object.keys(patch).length > 0) {
            await api.updateDayBooking(editRow._id, patch);
            updated++;
          }
          // Keep the day's travel in step when 1 x Visit becomes 2 x Visit
          // (or back).
          const travelRow = travelRowOn(key);
          const dayTravel = dayTravelQuantity.get(key) ?? 1;
          if (travelRow && !travelDone.has(key) && travelRow.quantity !== dayTravel) {
            await api.updateDayBooking(travelRow._id, { quantity: dayTravel });
            updated++;
          }
          travelDone.add(key);
          continue;
        }

        await api.createDayBooking({
          animal: primaryId,
          additionalAnimals: otherIds,
          date: key,
          product: productId,
          quantity: 1,
          visitTime,
        });
        created++;
        const hasTravel = existing.some(
          (t) =>
            !removed.has(t._id) &&
            selected.has(animalId(t.animal)) &&
            dateKey(new Date(t.date)) === key &&
            productIdOf(t.product) === travelProductId,
        );
        if (travelProductId && travelProductId !== productId && !travelDone.has(key)) {
          const travelRow = travelRowOn(key);
          const dayTravel = dayTravelQuantity.get(key) ?? 1;
          if (!hasTravel) {
            await api.createDayBooking({
              animal: primaryId,
              date: key,
              product: travelProductId,
              quantity: dayTravel,
            });
            created++;
          } else if (travelRow && travelRow.quantity !== dayTravel && editRowIds.size > 0) {
            // Editing: a day that gained a separate PM row keeps travel in step.
            await api.updateDayBooking(travelRow._id, { quantity: dayTravel });
            updated++;
          }
          travelDone.add(key);
        }
      }

      // Editing: a day that used to be two rows (AM and PM lengths) and is
      // now one keeps only the row it reused.
      for (const id of editRowIds) {
        if (!usedRows.has(id) && !removed.has(id)) await remove(id);
      }

      setResult({ created, updated, deleted, skipped });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save the booking');
    } finally {
      setBusy(false);
    }
  }

  async function submitDayCare() {
    // One day from the Date field, or every day picked on the calendar.
    const days: DayCareDayPick[] = usingDayCarePicks
      ? [...dayCarePicks].sort((a, b) => a.date.localeCompare(b.date))
      : dayCareDate
        ? [{ date: dayCareDate, dropOffPeriod, collectionPeriod }]
        : [];
    if (days.length === 0 || !dropOffTime || !collectionTime) {
      setError(
        usingDayCarePicks
          ? 'Pick at least one day on the calendar, and choose both a drop off and collection time.'
          : 'Choose a date, and both a drop off and collection time.',
      );
      return;
    }
    for (const day of days) {
      const leave = annualLeaveOn(parseYmd(day.date), annualLeave);
      if (leave) {
        setError(`${day.date.split('-').reverse().join('/')} is marked as Annual Leave (${leave.name}) in Settings > Invoices. Bookings are blocked on that day.`);
        return;
      }
    }

    setBusy(true);
    try {
      const mapping = await api.getVisitMapping();
      const products = new Map<string, string>();
      for (const day of days) {
        const productId = dayCareProductForPick(mapping, day);
        if (!productId) {
          setError(`No product is configured in Settings > Bookings > Day Care for: ${isFullDayCare(day) ? 'Full Day' : 'Half Day'}.`);
          setBusy(false);
          return;
        }
        products.set(day.date, productId);
      }

      // Editing a day-care booking = delete it first (incl. any travel row),
      // then recreate. A shared stayId links the day-care row to its travel row.
      if (editingDayCareStayId) await api.deleteStay(editingDayCareStayId);

      const first = parseYmd(days[0].date);
      const last = parseYmd(days[days.length - 1].date);
      const existing = await api.listDayBookings(dateKey(first), dateKey(addDays(last, 1)));
      const existingByKey = new Map(existing.map((b) => [`${animalId(b.animal)}|${dateKey(new Date(b.date))}`, b]));

      let created = 0;
      let skipped = 0;
      for (const day of days) {
        for (const id of animalIds) {
          if (existingByKey.has(`${id}|${day.date}`)) {
            skipped++;
            continue;
          }
          const stayId = crypto.randomUUID();
          await api.createDayBooking({
            animal: id,
            date: day.date,
            product: products.get(day.date)!,
            quantity: 1,
            dropOffPeriod: day.dropOffPeriod,
            dropOffTime,
            collectionPeriod: day.collectionPeriod,
            collectionTime,
            stayId,
          });
          created++;
        }
      }

      setResult({ created, updated: 0, deleted: 0, skipped });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save the booking');
    } finally {
      setBusy(false);
    }
  }

  async function submitBoarding() {
    if (!boardingStartDate || !boardingEndDate) {
      setError('Choose a start and end date.');
      return;
    }
    const start = parseYmd(boardingStartDate);
    const end = parseYmd(boardingEndDate);
    if (end < start) {
      setError('End date must be on or after the start date.');
      return;
    }
    if (!boardingDropOffTime || !boardingPickUpTime) {
      setError('Choose a drop off and pick up time.');
      return;
    }
    // Full drop-off/pick-up datetimes drive the duration calc. Both use the
    // same local, no-timezone format so their difference is offset-agnostic.
    const startIso = `${boardingStartDate}T${boardingDropOffTime}:00`;
    const endIso = `${boardingEndDate}T${boardingPickUpTime}:00`;
    if (new Date(endIso) <= new Date(startIso)) {
      setError('Pick up must be after drop off.');
      return;
    }
    if (rangeOverlapsAnnualLeave(start, end, annualLeave)) {
      setError('This date range overlaps a day marked as Annual Leave in Settings > Invoices. Bookings are blocked on those days.');
      return;
    }

    setBusy(true);
    try {
      // Single source of truth for the product breakdown -- whole 24h boarding
      // days + a leftover Half/Full Day Care day, with 2nd-dog rates for the
      // 2nd dog (see backend DayBookingsService.computeBoardingPlan).
      const plan = await api.getBoardingPlan(startIso, endIso, animalIds.length);
      if (plan.missing.length > 0) {
        setError(`No product is configured in Settings > Bookings for: ${plan.missing.join(', ')}.`);
        setBusy(false);
        return;
      }
      if (plan.lines.length === 0) {
        setError('This stay is too short to book anything. Check the dates and times.');
        setBusy(false);
        return;
      }

      // Editing an existing stay = delete its rows first, then recreate. A
      // shared stayId links every row of this stay for later edit/delete.
      if (editingStayId) await api.deleteStay(editingStayId);
      const stayId = crypto.randomUUID();

      const existing = await api.listDayBookings(dateKey(start), dateKey(addDays(end, 1)));
      const existingByKey = new Map(existing.map((b) => [`${animalId(b.animal)}|${dateKey(new Date(b.date))}`, b]));

      // Drop-off time goes on each dog's earliest row, pick-up on its latest.
      const maxOffset = Math.max(...plan.lines.map((l) => l.dayOffset));

      let created = 0;
      let skipped = 0;
      for (const line of plan.lines) {
        const id = animalIds[line.dogIndex];
        if (!id || !line.productId) continue;
        const date = addDays(start, line.dayOffset);
        if (existingByKey.has(`${id}|${dateKey(date)}`)) {
          skipped++;
          continue;
        }
        await api.createDayBooking({
          animal: id,
          date: dateKey(date),
          product: line.productId,
          quantity: 1,
          dropOffTime: line.dayOffset === 0 ? boardingDropOffTime : undefined,
          pickUpTime: line.dayOffset === maxOffset ? boardingPickUpTime : undefined,
          placeholder: line.placeholder,
          boardingStay: true,
          stayId,
        });
        created++;
      }

      setResult({ created, updated: 0, deleted: 0, skipped });
      onCreated();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save the booking');
    } finally {
      setBusy(false);
    }
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setResult(null);
    setInvoiceNote(null);
    createdRows.current = [];
    saved.current = false;

    if (!custId) {
      setError('Choose a customer.');
      return;
    }
    if (animalIds.length === 0) {
      setError('Choose at least one animal.');
      return;
    }

    // Editing a booking that's already invoiced: the rows this edit books
    // (a deleted-and-rebooked stay, or extra visit days) go back on the same
    // invoice -- read first, since a stay edit deletes the old rows. While
    // that invoice is unsent its lines follow the edit (backend
    // DayBookingsService.attachToInvoice/removeStay); once sent, the rows are
    // just re-linked so they aren't billed a second time.
    let editInvoiceId: string | null = null;
    try {
      editInvoiceId = await invoiceOfEditedBooking();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load this booking');
      return;
    }

    if (service === 'daycare') await submitDayCare();
    else if (service === 'boarding') await submitBoarding();
    else await submitVisits();

    if (isEditing && saved.current && editInvoiceId) {
      const rebooked = createdRows.current.filter((b) => !b.placeholder).map((b) => b._id);
      if (rebooked.length > 0) {
        try {
          await api.attachDayBookingsToInvoice(rebooked, editInvoiceId);
        } catch (err) {
          setError(err instanceof Error ? err.message : 'Saved, but failed to update the invoice');
        }
      }
    }

    if (isEditing || !saved.current) return;
    if (createdRows.current.some((b) => !b.placeholder)) setInvoicePromptRows(createdRows.current);
    else onCreatedProp();
  }

  const calendarToggle = (
    <div className="dp-toggle-row">
      <button
        type="button"
        className={`btn btn-sm btn-secondary dp-toggle${calendarOpen ? ' btn-on' : ''}`}
        onClick={toggleCalendar}
        aria-expanded={calendarOpen}
      >
        <svg width="15" height="15" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <rect x="3" y="4.5" width="18" height="16.5" rx="2.5" />
          <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
        </svg>
        {calendarOpen ? 'Hide calendar' : 'Show calendar'}
      </button>
    </div>
  );

  return (
    <Modal
      title={initial || boardingInitial || dayCareInitial ? 'Update Booking' : 'New Booking'}
      onClose={onClose}
      wide={linkedInvoices.length > 0}
      xl={calendarOpen}
    >
      {error && <div className="error-banner">{error}</div>}
      {result && (
        <div className="error-banner" style={{ background: 'var(--sage-badge, #d9f2e3)', color: 'var(--brand-green)' }}>
          {initial ? (
            <>
              Updated the booking: {result.created} added, {result.updated} changed, {result.deleted} removed
              {result.skipped > 0 ? `, ${result.skipped} left as-is` : ''}.
            </>
          ) : (
            <>
              Created {result.created} booking{result.created === 1 ? '' : 's'}
              {result.skipped > 0 ? `, skipped ${result.skipped} already booked` : ''}.
              {invoiceNote && ` ${invoiceNote}`}
            </>
          )}
        </div>
      )}
      <form onSubmit={handleSubmit}>
        <div className={calendarOpen ? 'dp-layout' : undefined}>
        <div className={calendarOpen ? 'dp-form' : undefined}>
        <div className="field">
          <label>Customer</label>
          <CustomerPicker customers={customers} animals={animals} value={custId} onChange={handleCustomerChange} />
        </div>
        {!initial && !boardingInitial && !dayCareInitial && (
          <div className="field">
            <label>Service</label>
            <select value={service} onChange={(e) => setService(e.target.value as Service)}>
              <option value="visits">Visits</option>
              <option value="daycare">Day Care</option>
              <option value="boarding">Boarding</option>
            </select>
          </div>
        )}
        <div className="field">
          <label>Animals</label>
          {!custId ? (
            <div className="field-hint" style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
              Select a customer first.
            </div>
          ) : customerAnimals.length === 0 ? (
            <div className="field-hint" style={{ fontSize: '0.85rem', color: 'var(--muted)' }}>
              This customer has no animals on file.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              {customerAnimals.map((a) => (
                <label key={a._id} style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 400 }}>
                  <input type="checkbox" checked={animalIds.includes(a._id)} onChange={() => toggleAnimal(a._id)} />
                  {a.name} ({a.species})
                </label>
              ))}
            </div>
          )}
        </div>
        {service === 'visits' && (
          <>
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
            {calendarOpen && (
              <div className="field-hint" style={{ fontSize: '0.8rem', color: 'var(--muted)', margin: '-8px 0 12px' }}>
                Each day you pick starts with these. You can change any day in the table below.
              </div>
            )}
            {calendarToggle}
            {!calendarOpen && (
            <>
            <div className="field-row" style={{ gridTemplateColumns: '1.4fr 1fr 1fr' }}>
              <div className="field">
                <label style={ROW_LABEL_STYLE}>Start Date</label>
                <DateInput value={startDate} onChange={setStartDate} required />
              </div>
              {!sameDayVisits && (
                <div className="field">
                  <label style={ROW_LABEL_STYLE}>Visits on First Date</label>
                  <select value={visitsFirstDay} onChange={(e) => setVisitsFirstDay(e.target.value as VisitCount)}>
                    <option value="1">1</option>
                    <option value="2">2</option>
                  </select>
                </div>
              )}
              <div className="field">
                <label style={ROW_LABEL_STYLE}>AM/PM</label>
                <select
                  value={amPmFirstDay}
                  onChange={(e) => setAmPmFirstDay(e.target.value as VisitTime)}
                  disabled={(sameDayVisits ? visitsPerDay : visitsFirstDay) === '2'}
                  title={(sameDayVisits ? visitsPerDay : visitsFirstDay) === '2' ? 'A 2-visit day always covers both AM and PM' : undefined}
                >
                  <option value="AM">AM</option>
                  <option value="PM">PM</option>
                </select>
              </div>
            </div>
            <div className="field-row" style={{ gridTemplateColumns: '1.4fr 1fr 1fr' }}>
              <div className="field">
                <label style={ROW_LABEL_STYLE}>End Date</label>
                <DateInput value={endDate} onChange={setEndDate} required />
              </div>
              {!sameDayVisits && (
                <>
                  <div className="field">
                    <label style={ROW_LABEL_STYLE}>Visits on End Date</label>
                    <select value={visitsLastDay} onChange={(e) => setVisitsLastDay(e.target.value as VisitCount)}>
                      <option value="1">1</option>
                      <option value="2">2</option>
                    </select>
                  </div>
                  <div className="field">
                    <label style={ROW_LABEL_STYLE}>AM/PM</label>
                    <select
                      value={amPmLastDay}
                      onChange={(e) => setAmPmLastDay(e.target.value as VisitTime)}
                      disabled={visitsLastDay === '2'}
                      title={visitsLastDay === '2' ? 'A 2-visit day always covers both AM and PM' : undefined}
                    >
                      <option value="AM">AM</option>
                      <option value="PM">PM</option>
                    </select>
                  </div>
                </>
              )}
            </div>
            </>
            )}
          </>
        )}
        {service === 'daycare' && (
          <>
            {calendarToggle}
            {!calendarOpen && (
              <div className="field">
                <label>Date</label>
                <DateInput value={dayCareDate} onChange={setDayCareDate} required />
              </div>
            )}
            <div className="field-row">
              <div className="field">
                <label>Drop Off</label>
                <select value={dropOffPeriod} onChange={(e) => setDropOffPeriod(e.target.value as VisitTime)}>
                  <option value="AM">AM</option>
                  <option value="PM">PM</option>
                </select>
              </div>
              <div className="field">
                <label>Drop Off Time</label>
                <input type="time" lang="en-GB" value={dropOffTime} onChange={(e) => setDropOffTime(e.target.value)} required />
                <TimeReadout value={dropOffTime} />
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label>Collection</label>
                <select value={collectionPeriod} onChange={(e) => setCollectionPeriod(e.target.value as VisitTime)}>
                  <option value="AM">AM</option>
                  <option value="PM">PM</option>
                </select>
              </div>
              <div className="field">
                <label>Collection Time</label>
                <input type="time" lang="en-GB" value={collectionTime} onChange={(e) => setCollectionTime(e.target.value)} required />
                <TimeReadout value={collectionTime} />
              </div>
            </div>
          </>
        )}
        {service === 'boarding' && (
          <>
            {calendarToggle}
            <div className="field-row">
              <div className="field">
                <label>Start Date</label>
                <DateInput value={boardingStartDate} onChange={setBoardingStartDate} required />
              </div>
              <div className="field">
                <label>Drop Off Time</label>
                <input
                  type="time"
                  lang="en-GB"
                  value={boardingDropOffTime}
                  onChange={(e) => setBoardingDropOffTime(e.target.value)}
                  required
                />
                <TimeReadout value={boardingDropOffTime} />
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label>End Date</label>
                <DateInput value={boardingEndDate} onChange={setBoardingEndDate} required />
              </div>
              <div className="field">
                <label>Pick Up Time</label>
                <input
                  type="time"
                  lang="en-GB"
                  value={boardingPickUpTime}
                  onChange={(e) => setBoardingPickUpTime(e.target.value)}
                  required
                />
                <TimeReadout value={boardingPickUpTime} />
              </div>
            </div>
          </>
        )}
        </div>
        {calendarOpen && service === 'visits' && (
          <DatePickerCalendar
            mode="multi"
            selected={visitPicks.map((p) => p.date)}
            onChange={changeVisitDays}
            bankHolidays={pickData?.bankHolidays}
            blockedReason={annualLeaveReason}
            subLabel={(key) => {
              const pick = visitPicks.find((p) => p.date === key);
              return pick ? (pick.visits === '2' ? 'AM+PM' : pick.visitTime) : undefined;
            }}
          />
        )}
        {calendarOpen && service === 'daycare' && (
          <DatePickerCalendar
            mode="multi"
            selected={dayCarePicks.map((p) => p.date)}
            onChange={changeDayCareDays}
            bankHolidays={pickData?.bankHolidays}
            blockedReason={annualLeaveReason}
            subLabel={(key) => {
              const pick = dayCarePicks.find((p) => p.date === key);
              return pick ? (isFullDayCare(pick) ? 'Full' : 'Half') : undefined;
            }}
          />
        )}
        {calendarOpen && service === 'boarding' && (
          <DatePickerCalendar
            mode="range"
            start={boardingStartDate}
            end={boardingEndDate}
            onChange={(start, end) => {
              setBoardingStartDate(start);
              setBoardingEndDate(end);
            }}
            startWord="drop-off day"
            endWord="pick-up day"
            bankHolidays={pickData?.bankHolidays}
            blockedReason={annualLeaveReason}
            subLabel={(key) =>
              key === boardingStartDate ? boardingDropOffTime || 'Drop off' : key === boardingEndDate ? boardingPickUpTime || 'Pick up' : undefined
            }
          />
        )}
        </div>
        {usingVisitPicks && <DayPicksTable kind="visits" picks={visitPicks} onChange={setVisitPicks} productFor={visitRowProduct} />}
        {usingDayCarePicks && (
          <DayPicksTable kind="dayCare" picks={dayCarePicks} onChange={setDayCarePicks} productFor={dayCareRowProduct} />
        )}
        <div className="modal-actions" style={{ justifyContent: initial ? 'space-between' : 'flex-end' }}>
          {initial && (
            <button type="button" className="btn btn-danger" onClick={() => setConfirmDelete(true)}>
              Delete booking
            </button>
          )}
          <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
            <button type="button" className="btn btn-secondary" onClick={onClose}>
              {result ? 'Close' : 'Cancel'}
            </button>
            <button type="submit" className="btn btn-primary" disabled={busy}>
              {busy ? (isEditing ? 'Updating…' : 'Creating…') : isEditing ? 'Update booking' : 'Create booking'}
            </button>
            {linkedInvoices.map((inv) => (
              <Link
                key={inv._id}
                to={`/invoices?view=${inv._id}`}
                className="btn-link"
                title={`Open invoice ${inv.invoiceNumber}`}
                style={{ whiteSpace: 'nowrap' }}
              >
                {inv.invoiceNumber}
              </Link>
            ))}
          </div>
        </div>
      </form>

      {invoicePromptRows && (
        <BookingInvoicePrompt
          customerId={custId}
          bookings={invoicePromptRows}
          onClose={() => {
            setInvoicePromptRows(null);
            onCreatedProp();
          }}
          onCreated={(invoice, addedToExisting) => {
            setInvoicePromptRows(null);
            setInvoiceNote(
              addedToExisting
                ? `Added to invoice ${invoice.invoiceNumber}.`
                : `Draft invoice ${invoice.invoiceNumber} created.`
            );
            onCreatedProp();
          }}
        />
      )}

      {confirmDelete && (
        <Modal title="Delete this booking?" onClose={() => setConfirmDelete(false)}>
          <p>
            This removes every day of this booking ({initial?.editEntries.length ?? 0} day
            {initial && initial.editEntries.length === 1 ? '' : 's'}).
          </p>
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={() => setConfirmDelete(false)}>
              Cancel
            </button>
            <button type="button" className="btn btn-danger" onClick={handleDelete} disabled={deleting}>
              {deleting ? 'Deleting…' : 'Delete booking'}
            </button>
          </div>
        </Modal>
      )}
    </Modal>
  );
}
