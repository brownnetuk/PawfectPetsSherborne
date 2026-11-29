// How an invoice's lines relate to the calendar bookings linked to it
// (DayBooking.invoice). The bookings are the record of what was done; the
// lines that bill them are worked out from them, one line per product, the
// same way Generate Invoices builds them, plus one travel line counted from
// the Visits and Walks (see admin utils/travelLines.ts). A line is matched to
// its bookings by product name, so invoices made before this worked the same
// way. Lines that aren't a linked booking's product (a bath, a discount, a
// quote's hand-written lines) are the business's own and never touched.
//
// Pure functions only -- InvoiceBookingsService loads the data and saves.

export interface PlanLine {
  description: string;
  quantity: number;
  unitPrice: number;
  discountPercent?: number;
  details?: string;
}

// One linked (or about to be linked) booking, flattened for the maths.
export interface BookedRow {
  id: string;
  // YYYY-MM-DD.
  date: string;
  productName: string;
  // The product's price for this customer (Pricing Overrides applied); used
  // only for a line that isn't on the invoice yet.
  price: number;
  quantity: number;
  // 1 or 2 for a Visits product, null for a Walk, 0 for anything that never
  // carries travel (Day Care, Boarding).
  visitCount: number | null;
  // How to count it under the line: 'visit', 'day' or 'walk'/'booking'.
  noun: 'visit' | 'day' | 'walk' | 'booking';
  animals: string[];
}

export interface TravelPlan {
  name: string;
  price: number;
  // The customer's two Travel settings (Customer Defaults > Travel).
  visits: boolean;
  walks: boolean;
}

export type LineKind = 'booking' | 'travel' | 'manual';

export function lineAmount(
  line: Pick<PlanLine, 'quantity' | 'unitPrice' | 'discountPercent'>,
): number {
  return (
    line.quantity * line.unitPrice * (1 - (line.discountPercent ?? 0) / 100)
  );
}

export function linesTotal(lines: PlanLine[]): number {
  return (
    Math.round(lines.reduce((sum, l) => sum + lineAmount(l), 0) * 100) / 100
  );
}

// Booked quantity per product name, in date order of first booking.
export function bookedByProduct(rows: BookedRow[]): Map<string, number> {
  const out = new Map<string, number>();
  for (const r of [...rows].sort((a, b) => a.date.localeCompare(b.date))) {
    out.set(r.productName, (out.get(r.productName) ?? 0) + r.quantity);
  }
  return out;
}

export function travelUnits(rows: BookedRow[]): {
  visits: number;
  walks: number;
} {
  const units = { visits: 0, walks: 0 };
  for (const r of rows) {
    if (r.visitCount === 0) continue;
    if (r.visitCount) units.visits += r.quantity * r.visitCount;
    else units.walks += r.quantity;
  }
  return units;
}

export function travelQuantity(
  rows: BookedRow[],
  travel: TravelPlan | null,
): number {
  if (!travel) return 0;
  const units = travelUnits(rows);
  return (travel.visits ? units.visits : 0) + (travel.walks ? units.walks : 0);
}

export function lineKind(
  line: PlanLine,
  bookedNames: Set<string>,
  travel: TravelPlan | null,
): LineKind {
  if (travel && line.description === travel.name) return 'travel';
  if (bookedNames.has(line.description)) return 'booking';
  return 'manual';
}

// The invoice's lines rebuilt from its bookings. Each booked product gets one
// line with the booked quantity, keeping the price and discount already on
// the invoice (staff may have changed them) and its place in the list; new
// products go after the last booking line, and the travel line follows the
// bookings. `goneNames` are products whose bookings have just come off the
// invoice, so a line for one of them is dropped rather than kept as the
// business's own. Lines for anything else are left exactly as they are.
export function rebuildLines(
  lines: PlanLine[],
  rows: BookedRow[],
  travel: TravelPlan | null,
  goneNames: string[] = [],
): PlanLine[] {
  const booked = bookedByProduct(rows);
  const priceOf = new Map(rows.map((r) => [r.productName, r.price]));
  const bookingNames = new Set([...booked.keys(), ...goneNames]);
  const travelQty = travelQuantity(rows, travel);

  const out: PlanLine[] = [];
  const done = new Set<string>();
  let lastBookingAt = -1;
  let travelDone = false;
  for (const line of lines) {
    if (travel && line.description === travel.name) {
      if (travelDone) continue;
      travelDone = true;
      if (travelQty > 0) out.push({ ...line, quantity: travelQty });
      continue;
    }
    if (bookingNames.has(line.description)) {
      if (done.has(line.description)) continue; // a second line for the same product merges into the first
      done.add(line.description);
      const qty = booked.get(line.description) ?? 0;
      if (qty > 0) {
        out.push({ ...line, quantity: qty });
        lastBookingAt = out.length - 1;
      }
      continue;
    }
    out.push(line);
  }

  // Products booked but with no line yet.
  const added: PlanLine[] = [];
  for (const [name, qty] of booked) {
    if (done.has(name) || (travel && name === travel.name)) continue;
    added.push({
      description: name,
      quantity: qty,
      unitPrice: priceOf.get(name) ?? 0,
      discountPercent: 0,
    });
  }
  if (added.length > 0) {
    // After the last booking line; with none, before any travel line, else first.
    let at = lastBookingAt + 1;
    if (lastBookingAt < 0) {
      const travelAt = travel
        ? out.findIndex((l) => l.description === travel.name)
        : -1;
      at = travelAt >= 0 ? travelAt : 0;
    }
    out.splice(at, 0, ...added);
    lastBookingAt = at + added.length - 1;
  }

  if (travel && !travelDone && travelQty > 0) {
    out.splice(lastBookingAt + 1, 0, {
      description: travel.name,
      quantity: travelQty,
      unitPrice: travel.price,
      discountPercent: 0,
    });
  }
  return out;
}

export interface LineProblem {
  description: string;
  onLines: number;
  booked: number;
}

export interface LineCheck {
  // ok: the lines match the bookings. mismatch: they don't (see problems).
  // custom: none of the lines is a booked product -- written by hand, e.g.
  // copied from a quote -- so there's nothing to compare. none: no bookings.
  status: 'ok' | 'mismatch' | 'custom' | 'none';
  problems: LineProblem[];
}

function quantityOn(lines: PlanLine[], name: string): number {
  return lines
    .filter((l) => l.description === name)
    .reduce((sum, l) => sum + (Number(l.quantity) || 0), 0);
}

export function checkLines(
  lines: PlanLine[],
  rows: BookedRow[],
  travel: TravelPlan | null,
): LineCheck {
  if (rows.length === 0) return { status: 'none', problems: [] };
  const booked = bookedByProduct(rows);
  if (!lines.some((l) => booked.has(l.description)))
    return { status: 'custom', problems: [] };
  const problems: LineProblem[] = [];
  for (const [name, qty] of booked) {
    const onLines = quantityOn(lines, name);
    if (Math.abs(onLines - qty) > 1e-9)
      problems.push({ description: name, onLines, booked: qty });
  }
  if (travel) {
    const expected = travelQuantity(rows, travel);
    const onLines = quantityOn(lines, travel.name);
    // Only once travel is on the invoice, or it should be: a customer whose
    // travel setting was turned on later isn't flagged on old invoices.
    if (onLines > 0 && Math.abs(onLines - expected) > 1e-9) {
      problems.push({ description: travel.name, onLines, booked: expected });
    }
  }
  return { status: problems.length > 0 ? 'mismatch' : 'ok', problems };
}

const WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
];

function parseYmd(ymd: string): Date {
  const [y, m, d] = ymd.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}

function dayLabel(ymd: string): string {
  const d = parseYmd(ymd);
  return `${WEEKDAYS[d.getUTCDay()]} ${d.getUTCDate()}`;
}

function nextDay(ymd: string): string {
  const d = parseYmd(ymd);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
}

// "Mon 3, Wed 5, Fri 7 Nov", with three or more days in a row as a range
// ("Mon 3 – Fri 7 Nov") and the month after each month's days
// ("Fri 30 Oct, Mon 2 Nov").
export function formatDates(dates: string[]): string {
  const days = [...new Set(dates)].sort();
  const byMonth: string[][] = [];
  for (const day of days) {
    const last = byMonth[byMonth.length - 1];
    if (last && last[0].slice(0, 7) === day.slice(0, 7)) last.push(day);
    else byMonth.push([day]);
  }
  return byMonth
    .map((monthDays) => {
      const parts: string[] = [];
      let i = 0;
      while (i < monthDays.length) {
        let j = i;
        while (
          j + 1 < monthDays.length &&
          monthDays[j + 1] === nextDay(monthDays[j])
        )
          j++;
        if (j - i >= 2)
          parts.push(`${dayLabel(monthDays[i])} – ${dayLabel(monthDays[j])}`);
        else for (let k = i; k <= j; k++) parts.push(dayLabel(monthDays[k]));
        i = j + 1;
      }
      return `${parts.join(', ')} ${MONTHS[parseYmd(monthDays[0]).getUTCMonth()]}`;
    })
    .join(', ');
}

function plural(n: number, noun: string): string {
  return `${n} ${noun}${n === 1 ? '' : 's'}`;
}

function countLabel(rows: BookedRow[]): string {
  const qty = rows.reduce((sum, r) => sum + r.quantity, 0);
  const nouns = new Set(rows.map((r) => r.noun));
  return plural(qty, nouns.size === 1 ? [...nouns][0] : 'booking');
}

// The small print under each line: which dogs, how many and which days, for
// a booking line; what it was counted from, for the travel line. Lines that
// aren't the bookings' get none.
export function withDetails(
  lines: PlanLine[],
  rows: BookedRow[],
  travel: TravelPlan | null,
): PlanLine[] {
  const byName = new Map<string, BookedRow[]>();
  for (const r of rows)
    byName.set(r.productName, [...(byName.get(r.productName) ?? []), r]);
  const kind = (n: number, noun: string) => (n > 0 ? plural(n, noun) : null);
  return lines.map((line) => {
    const { details: _old, ...rest } = line;
    void _old;
    if (
      travel &&
      line.description === travel.name &&
      !byName.has(line.description)
    ) {
      const units = travelUnits(rows);
      const parts = [
        travel.visits && kind(units.visits, 'visit'),
        travel.walks && kind(units.walks, 'walk'),
      ].filter((p): p is string => !!p);
      return parts.length > 0
        ? { ...rest, details: `For the ${parts.join(' and ')} above` }
        : rest;
    }
    const covered = byName.get(line.description);
    if (!covered || covered.length === 0) return rest;
    const animals = [...new Set(covered.flatMap((r) => r.animals))].filter(
      Boolean,
    );
    const lead = [animals.join(', '), countLabel(covered)]
      .filter(Boolean)
      .join(' · ');
    return {
      ...rest,
      details: `${lead}: ${formatDates(covered.map((r) => r.date))}`,
    };
  });
}

export function bookingDates(rows: BookedRow[]): string[] {
  return [...new Set(rows.map((r) => r.date))].sort();
}

// Lines for what's been added since an invoice was sent, to bill on a new
// invoice: each line's increase, at the sent invoice's price. Null when
// something also went down (the new invoice then carries one summary line).
export function differenceLines(
  sent: PlanLine[],
  rebuilt: PlanLine[],
): PlanLine[] | null {
  const names = [...new Set([...sent, ...rebuilt].map((l) => l.description))];
  const out: PlanLine[] = [];
  for (const name of names) {
    const before = quantityOn(sent, name);
    const after = quantityOn(rebuilt, name);
    if (after < before) return null;
    if (after > before) {
      const line = rebuilt.find((l) => l.description === name)!;
      out.push({
        description: name,
        quantity: after - before,
        unitPrice: line.unitPrice,
        discountPercent: line.discountPercent ?? 0,
      });
    }
  }
  return out;
}
