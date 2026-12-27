import { AVAILABILITY_LABELS, dayTypeFor } from './productAvailability';
import { addDays, dateKey, parseYmd, visitMappingKey } from './visitPlan';
import type { VisitCount, VisitDuration, VisitTime } from './visitPlan';
import { dayCareProductFor } from './visitMapping';
import type { BankHoliday, Product, QuoteDayCareDay, QuoteDayCarePlan, QuoteVisitDay, QuoteVisitPlan, VisitMapping } from '../types';

// One day picked on the calendar for a Visits booking or quote (its own visit
// count, length and AM/PM), and one Day Care day. The product isn't stored:
// it's resolved from Settings > Bookings for the day's rate, the same way a
// date range resolves it. See QuoteVisitDay / QuoteDayCareDay in types.ts.
export type VisitDayPick = QuoteVisitDay;
export type DayCareDayPick = QuoteDayCareDay;

/** The Visits product for one picked day, or null when Settings > Bookings > Visits has none for it. */
export function visitProductForPick(mapping: VisitMapping, bankHolidays: BankHoliday[], pick: VisitDayPick): string | null {
  const dayType = dayTypeFor(parseYmd(pick.date), bankHolidays);
  return mapping[visitMappingKey(pick.visits, pick.duration, dayType)] ?? null;
}

/** True when a 2-visit day's AM and PM visits are different lengths. */
export function isSplitVisitDay(pick: VisitDayPick): boolean {
  return pick.visits === '2' && !!pick.pmDuration && pick.pmDuration !== pick.duration;
}

/** What one picked day books: its product (null = none set up), AM/PM and the label naming it if missing. */
export interface PickBooking {
  productId: string | null;
  visitTime?: VisitTime;
  visits: VisitCount;
  missing: string;
}

/**
 * The bookings one picked day makes. Usually one row; a 2-visit day whose AM
 * and PM visits differ in length becomes two single visits (AM, then PM),
 * each with the 1-visit product for its own length.
 */
export function visitBookingsForPick(mapping: VisitMapping, bankHolidays: BankHoliday[], pick: VisitDayPick): PickBooking[] {
  const one = (p: VisitDayPick, visitTime?: VisitTime): PickBooking => ({
    productId: visitProductForPick(mapping, bankHolidays, p),
    visitTime,
    visits: p.visits,
    missing: visitPickMissingLabel(bankHolidays, p),
  });
  if (isSplitVisitDay(pick)) {
    return [
      one({ date: pick.date, visits: '1', duration: pick.duration }, 'AM'),
      one({ date: pick.date, visits: '1', duration: pick.pmDuration! }, 'PM'),
    ];
  }
  return [one(pick, pick.visits === '1' ? pick.visitTime : undefined)];
}

/** "1 Visit, 30 mins (Weekend)" -- names a combination that has no product. */
export function visitPickMissingLabel(bankHolidays: BankHoliday[], pick: VisitDayPick): string {
  const dayType = dayTypeFor(parseYmd(pick.date), bankHolidays);
  return `${pick.visits} Visit, ${pick.duration} mins (${AVAILABILITY_LABELS[dayType]})`;
}

export function dayCareProductForPick(mapping: VisitMapping, pick: DayCareDayPick): string | null {
  return dayCareProductFor(mapping, pick.dropOffPeriod, pick.collectionPeriod);
}

/** "Mon 5 Jan" */
export function niceDate(key: string): string {
  return parseYmd(key).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });
}

export function diffDays(a: string, b: string): number {
  return Math.round((parseYmd(b).getTime() - parseYmd(a).getTime()) / 86400000);
}

export function isFullDayCare(pick: Pick<DayCareDayPick, 'dropOffPeriod' | 'collectionPeriod'>): boolean {
  return pick.dropOffPeriod === 'AM' && pick.collectionPeriod === 'PM';
}

/**
 * The days a date range books, as picks -- what "Show calendar" starts from
 * when the range fields are already filled in. Mirrors buildVisitPlan: the
 * first/last day use their own counts and AM/PM, the days between use the
 * per-day count with no set time.
 */
export function visitPicksFromRange(
  startDate: string,
  endDate: string,
  visitsPerDay: VisitCount,
  visitsFirstDay: VisitCount,
  visitsLastDay: VisitCount,
  duration: VisitDuration,
  amPmFirstDay: VisitTime = 'PM',
  amPmLastDay: VisitTime = 'AM',
): VisitDayPick[] {
  if (!startDate || !endDate || endDate < startDate) return [];
  const picks: VisitDayPick[] = [];
  const end = parseYmd(endDate);
  for (let d = parseYmd(startDate); d <= end; d = addDays(d, 1)) picks.push({ date: dateKey(d), visits: visitsPerDay, duration });
  const first = picks[0];
  const last = picks[picks.length - 1];
  first.visits = visitsFirstDay;
  if (first.visits === '1') first.visitTime = amPmFirstDay;
  if (last !== first) {
    last.visits = visitsLastDay;
    if (last.visits === '1') last.visitTime = amPmLastDay;
  }
  return picks;
}

/** The schedule rows of a Visits plan: its picked days, or every day of its range. */
export function visitPlanDays(plan: QuoteVisitPlan): VisitDayPick[] {
  if (plan.days && plan.days.length > 0) return [...plan.days].sort((a, b) => a.date.localeCompare(b.date));
  return visitPicksFromRange(
    plan.startDate.slice(0, 10),
    plan.endDate.slice(0, 10),
    plan.visitsPerDay,
    plan.visitsFirstDay,
    plan.visitsLastDay,
    plan.visitDuration ?? '20',
  );
}

export function dayCarePlanDays(plan: QuoteDayCarePlan): DayCareDayPick[] {
  if (plan.days && plan.days.length > 0) return [...plan.days].sort((a, b) => a.date.localeCompare(b.date));
  return [{ date: plan.date.slice(0, 10), dropOffPeriod: plan.dropOffPeriod, collectionPeriod: plan.collectionPeriod }];
}

/**
 * Sums picked days into line items by product (quantity = days x pets), for
 * the quote form's Save. `missing` names any day with no product set up.
 */
export function lineItemsFromProducts(
  productIds: (string | null)[],
  products: Product[],
  petCount: number,
): Map<string, { name: string; price: number; quantity: number }> {
  const byProduct = new Map<string, { name: string; price: number; quantity: number }>();
  for (const id of productIds) {
    if (!id) continue;
    const product = products.find((p) => p._id === id);
    if (!product) continue;
    const existing = byProduct.get(id);
    if (existing) existing.quantity += petCount;
    else byProduct.set(id, { name: product.name, price: product.price, quantity: petCount });
  }
  return byProduct;
}
