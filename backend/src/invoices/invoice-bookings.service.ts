import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Animal } from '../animals/schemas/animal.schema';
import { Customer } from '../customers/schemas/customer.schema';
import { overridePrice } from '../customers/pricing-override.util';
import { DayBooking } from '../day-bookings/schemas/day-booking.schema';
import {
  BookedSide,
  syncBookedLines,
  TravelContext,
} from '../day-bookings/invoice-line-sync.util';
import { Product } from '../products/schemas/product.schema';
import { VisitMapping } from '../settings/schemas/visit-mapping.schema';
import {
  BookedRow,
  bookingDates,
  checkLines,
  differenceLines,
  explainProblems,
  LineCheck,
  NearbyRow,
  lineKind,
  linesTotal,
  PlanLine,
  rebuildLines,
  TravelPlan,
  withDetails,
} from './invoice-bookings.util';
import { InvoicesService } from './invoices.service';
import {
  Invoice,
  InvoiceBookingChange,
  InvoiceStatus,
} from './schemas/invoice.schema';

// A booking row as it was before a change and as it is after: `from` null
// means it's being added to the invoice, `to` null that it's come off.
type RowLike = Pick<
  DayBooking,
  | 'product'
  | 'quantity'
  | 'placeholder'
  | 'boardingStay'
  | 'date'
  | 'animal'
  | 'additionalAnimals'
> & { _id: unknown };
export interface BookingChange {
  from: RowLike | null;
  to: RowLike | null;
}

const UNSENT = [InvoiceStatus.DRAFT, InvoiceStatus.SCHEDULED];
const SENT = [InvoiceStatus.SENT, InvoiceStatus.OVERDUE, InvoiceStatus.PAID];

const idOf = (v: unknown): string => String((v as { _id?: unknown })?._id ?? v);

// Local calendar day, the same way DayBookingsService stores it (midnight).
function ymd(date: Date | string): string {
  const d = new Date(date);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function plainLines(invoice: Invoice): PlanLine[] {
  return (invoice.lineItems ?? []).map((l) => ({
    description: l.description,
    quantity: l.quantity,
    unitPrice: l.unitPrice,
    discountPercent: l.discountPercent ?? 0,
    ...(l.details ? { details: l.details } : {}),
  }));
}

function sameLines(a: PlanLine[], b: PlanLine[]): boolean {
  const norm = (lines: PlanLine[]) =>
    JSON.stringify(
      lines.map((l) => [
        l.description,
        l.quantity,
        l.unitPrice,
        l.discountPercent ?? 0,
        l.details ?? '',
      ]),
    );
  return norm(a) === norm(b);
}

interface Context {
  invoice: Invoice;
  rows: BookedRow[];
  travel: TravelPlan | null;
  // Builds a BookedRow for any booking-like row (to replay a change).
  toRow: (row: RowLike) => BookedRow | null;
  travelProductId: string | null;
}

// Keeps an invoice's lines in step with the calendar bookings linked to it
// (see invoice-bookings.util.ts for the rules). While the invoice is Draft or
// Scheduled its lines follow the bookings; once it's gone to the customer the
// lines stay as sent and each booking change is recorded on the invoice
// (bookingChanges) for staff to deal with.
@Injectable()
export class InvoiceBookingsService {
  constructor(
    @InjectModel(Invoice.name) private readonly invoiceModel: Model<Invoice>,
    @InjectModel(DayBooking.name)
    private readonly dayBookingModel: Model<DayBooking>,
    @InjectModel(Customer.name) private readonly customerModel: Model<Customer>,
    @InjectModel(Product.name) private readonly productModel: Model<Product>,
    @InjectModel(VisitMapping.name)
    private readonly visitMappingModel: Model<VisitMapping>,
    @InjectModel(Animal.name) private readonly animalModel: Model<Animal>,
    private readonly invoices: InvoicesService,
  ) {}

  private async loadInvoice(id: unknown): Promise<Invoice> {
    const invoice = await this.invoiceModel.findById(id).exec();
    if (!invoice)
      throw new NotFoundException(`Invoice ${String(id)} not found`);
    return invoice;
  }

  // Everything needed to turn bookings into lines for one invoice: its
  // customer's travel settings and prices, the product classifications, and
  // the bookings linked to it now.
  private async context(
    invoice: Invoice,
    extraRows: RowLike[] = [],
  ): Promise<Context> {
    const customer = await this.customerModel
      .findById(invoice.customer)
      .select(
        'travelChargeable travelChargeableWalks travelProduct pricingOverrides',
      )
      .exec();
    const visitTravel = !!customer?.travelChargeable;
    const walkTravel = !!customer?.travelChargeableWalks;
    const travelProductId =
      (visitTravel || walkTravel) && customer?.travelProduct
        ? String(customer.travelProduct)
        : null;

    const mapping = await this.visitMappingModel.findOne().exec();
    const ids = (keys: string[]) =>
      new Set(
        keys
          .map((k) => (mapping as unknown as Record<string, unknown>)?.[k])
          .filter(Boolean)
          .map(String),
      );
    const slots = (visits: 'one' | 'two') =>
      ['', '30Min', '40Min'].flatMap((d) =>
        ['Weekday', 'Weekend', 'BankHoliday'].map(
          (t) => `${visits}Visit${d}${t}Product`,
        ),
      );
    const oneVisit = ids(slots('one'));
    const twoVisit = ids(slots('two'));
    const days = ids([
      'dayCareHalfDayProduct',
      'dayCareFullDayProduct',
      'dayCareSecondDogHalfDayProduct',
      'dayCareSecondDogFullDayProduct',
      'boardingPerDayProduct',
      'boardingSecondDogPerDayProduct',
      'boardingHalfDayProduct',
      'boardingSecondDogHalfDayProduct',
    ]);

    const linked = await this.dayBookingModel
      .find({ invoice: invoice._id, placeholder: { $ne: true } })
      .sort({ date: 1 })
      .exec();
    const all = [...linked, ...extraRows];
    const productIds = [
      ...new Set(
        [...all.map((r) => idOf(r.product)), travelProductId].filter(
          (x): x is string => !!x,
        ),
      ),
    ];
    const products = await this.productModel
      .find({ _id: { $in: productIds } })
      .select('name price')
      .exec();
    const productById = new Map(
      products.map((p) => [
        String(p._id),
        {
          name: p.name,
          price: overridePrice(customer?.pricingOverrides, p._id, p.price),
        },
      ]),
    );
    const animalIds = [
      ...new Set(
        all
          .flatMap((r) => [r.animal, ...(r.additionalAnimals ?? [])])
          .filter(Boolean)
          .map(idOf),
      ),
    ];
    const animals = await this.animalModel
      .find({ _id: { $in: animalIds } })
      .select('name')
      .exec();
    const animalName = new Map(animals.map((a) => [String(a._id), a.name]));

    const travelProduct = travelProductId
      ? productById.get(travelProductId)
      : undefined;
    const travel: TravelPlan | null = travelProduct
      ? {
          name: travelProduct.name,
          price: travelProduct.price,
          visits: visitTravel,
          walks: walkTravel,
        }
      : null;

    const toRow = (row: RowLike): BookedRow | null => {
      if (row.placeholder) return null;
      const pid = idOf(row.product);
      // A travel row booked on the calendar is counted through the travel
      // line instead, like Generate Invoices does.
      if (travel && pid === travelProductId) return null;
      const product = productById.get(pid);
      if (!product) return null;
      const visitCount = oneVisit.has(pid)
        ? 1
        : twoVisit.has(pid)
          ? 2
          : days.has(pid) || row.boardingStay
            ? 0
            : null;
      const noun =
        visitCount === 1
          ? 'visit'
          : visitCount === 2 || visitCount === 0
            ? 'day'
            : /walk/i.test(product.name)
              ? 'walk'
              : 'booking';
      return {
        id: idOf(row._id),
        date: ymd(row.date),
        productName: product.name,
        price: product.price,
        quantity: Number(row.quantity) || 1,
        visitCount,
        noun,
        animals: [row.animal, ...(row.additionalAnimals ?? [])]
          .filter(Boolean)
          .map((a) => animalName.get(idOf(a)) ?? '')
          .filter(Boolean),
      };
    };
    const rows = linked.map(toRow).filter((r): r is BookedRow => !!r);
    return { invoice, rows, travel, toRow, travelProductId };
  }

  // Writes the lines' small print and the booking days, without touching
  // amounts. Only while the invoice is unsent (a sent one stays as sent)
  // unless `force` (Update & resend).
  async refreshDetails(
    invoiceId: unknown,
    { force = false } = {},
  ): Promise<void> {
    try {
      const invoice = await this.invoiceModel.findById(invoiceId).exec();
      if (!invoice) return;
      if (!force && !UNSENT.includes(invoice.status)) return;
      const ctx = await this.context(invoice);
      const lines = withDetails(plainLines(invoice), ctx.rows, ctx.travel);
      const dates = bookingDates(ctx.rows);
      const changed =
        !sameLines(lines, plainLines(invoice)) ||
        JSON.stringify(dates) !== JSON.stringify(invoice.bookingDates ?? []);
      if (!changed) return;
      // Straight to the document: only the small print changes, so no totals,
      // audit entry or customer push.
      await this.invoiceModel
        .updateOne(
          { _id: invoice._id },
          {
            $set: {
              ...Object.fromEntries(
                lines.map((l, i) => [
                  `lineItems.${i}.details`,
                  l.details ?? null,
                ]),
              ),
              bookingDates: dates,
            },
          },
        )
        .exec();
    } catch (err) {
      console.error(
        'Refreshing invoice booking details failed (left as it was):',
        err,
      );
    }
  }

  private async saveLines(
    invoice: Invoice,
    lines: PlanLine[],
    actor: string,
  ): Promise<void> {
    if (sameLines(lines, plainLines(invoice))) return;
    await this.invoices.update(
      String(invoice._id),
      {
        lineItems: lines.map((l) => ({
          description: l.description,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          discountPercent: l.discountPercent ?? 0,
          ...(l.details ? { details: l.details } : {}),
        })),
      },
      actor,
    );
  }

  // The rough money effect of one change at the invoice's own prices.
  private changeAmount(
    ctx: Context,
    lines: PlanLine[],
    from: BookedRow | null,
    to: BookedRow | null,
  ): number {
    const price = (row: BookedRow) =>
      lines.find((l) => l.description === row.productName)?.unitPrice ??
      row.price;
    const travelPrice = ctx.travel
      ? (lines.find((l) => l.description === ctx.travel!.name)?.unitPrice ??
        ctx.travel.price)
      : 0;
    const travelQty = (row: BookedRow | null) =>
      row
        ? ctx.travel
          ? row.visitCount === 0
            ? 0
            : row.visitCount
              ? ctx.travel.visits
                ? row.quantity * row.visitCount
                : 0
              : ctx.travel.walks
                ? row.quantity
                : 0
          : 0
        : 0;
    const value = (row: BookedRow | null) =>
      row ? price(row) * row.quantity + travelQty(row) * travelPrice : 0;
    return Math.round((value(to) - value(from)) * 100) / 100;
  }

  // Called whenever bookings on an invoice change: an edited, moved or
  // deleted booking, or bookings linked or unlinked. Draft and Scheduled
  // invoices' lines follow; a sent one records the changes instead.
  // `linesFollow: false` only refreshes the small print (Generate Invoices
  // builds its own lines, then links the bookings). Best-effort when
  // `quiet` -- the booking change itself has already saved.
  async bookingsChanged(
    invoiceId: unknown,
    changes: BookingChange[],
    { linesFollow = true, record = true, quiet = true, actor = 'System' } = {},
  ): Promise<void> {
    try {
      if (!invoiceId) return;
      const invoice = await this.invoiceModel.findById(invoiceId).exec();
      if (!invoice || invoice.status === InvoiceStatus.CANCELLED) return;
      const extra = changes
        .flatMap((c) => [c.from, c.to])
        .filter((r): r is RowLike => !!r);
      const ctx = await this.context(invoice, extra);

      if (UNSENT.includes(invoice.status)) {
        if (linesFollow) await this.followBookings(ctx, changes, actor);
        await this.refreshDetails(invoice._id);
        return;
      }
      if (!record || !SENT.includes(invoice.status)) return;
      const lines = plainLines(invoice);
      const entries: InvoiceBookingChange[] = [];
      for (const change of changes) {
        const from = change.from ? ctx.toRow(change.from) : null;
        const to = change.to ? ctx.toRow(change.to) : null;
        if (!from && !to) continue;
        const kind = !from
          ? 'added'
          : !to
            ? 'removed'
            : from.productName !== to.productName ||
                from.quantity !== to.quantity
              ? 'changed'
              : from.date !== to.date
                ? 'moved'
                : null;
        if (!kind) continue;
        const row = (to ?? from)!;
        entries.push({
          kind,
          ...(Types.ObjectId.isValid(row.id)
            ? { booking: new Types.ObjectId(row.id) }
            : {}),
          date: row.date,
          ...(kind === 'moved' ? { fromDate: from!.date } : {}),
          animals: row.animals.join(', '),
          ...(from
            ? { fromProduct: from.productName, fromQuantity: from.quantity }
            : {}),
          ...(to ? { toProduct: to.productName, toQuantity: to.quantity } : {}),
          amount: this.changeAmount(ctx, lines, from, to),
          at: new Date(),
        });
      }
      if (entries.length > 0) {
        await this.invoiceModel
          .updateOne(
            { _id: invoice._id },
            { $push: { bookingChanges: { $each: entries } } },
          )
          .exec();
      }
    } catch (err) {
      if (!quiet) throw err;
      console.error(
        'Keeping an invoice in step with its bookings failed (invoice left as it was):',
        err,
      );
    }
  }

  // Unsent invoice: rebuild the lines from the bookings when they matched
  // before this change (always true for invoices made since lines followed
  // the bookings). An older invoice whose lines already disagreed is only
  // nudged by the change itself -- the old behaviour -- and the mismatch
  // warning lets staff sort it out. So is a hand-written (quote) invoice.
  private async followBookings(
    ctx: Context,
    changes: BookingChange[],
    actor: string,
  ): Promise<void> {
    const lines = plainLines(ctx.invoice);
    const afterIds = new Set(ctx.rows.map((r) => r.id));
    const toIds = new Set(
      changes.map((c) => c.to && idOf(c.to._id)).filter(Boolean),
    );
    // The bookings as they were before this change.
    const before = [
      ...ctx.rows.filter((r) => !toIds.has(r.id)),
      ...changes
        .map((c) => (c.from ? ctx.toRow(c.from) : null))
        .filter((r): r is BookedRow => !!r),
    ];
    const check = checkLines(lines, before, ctx.travel);
    // 'none': nothing was linked before, so the bookings are being tied to
    // this invoice now -- their lines go on (or, if the invoice already
    // charges for them by name, are set to the booked quantity).
    if (check.status === 'ok' || check.status === 'none') {
      const gone = changes
        .map((c) => (c.from ? ctx.toRow(c.from) : null))
        .filter((r): r is BookedRow => !!r && !afterIds.has(r.id))
        .map((r) => r.productName);
      const changedFrom = changes
        .filter((c) => c.from && c.to)
        .map((c) => ctx.toRow(c.from!))
        .filter((r): r is BookedRow => !!r)
        .map((r) => r.productName);
      await this.saveLines(
        ctx.invoice,
        rebuildLines(lines, ctx.rows, ctx.travel, [...gone, ...changedFrom]),
        actor,
      );
      return;
    }
    // The old step-by-step sync: each change nudges its product's line (a
    // removal only if that line is there to come off). Covers a hand-written
    // invoice (a quote's lines) having bookings added to it, too.
    const side = (row: RowLike | null): BookedSide | null | undefined => {
      if (!row) return null;
      const r = ctx.toRow(row);
      if (!r) return undefined;
      return {
        product: { name: r.productName, price: r.price },
        quantity: r.quantity,
        visitCount: r.visitCount,
      };
    };
    const travel: TravelContext | null = ctx.travel
      ? {
          product: { name: ctx.travel.name, price: ctx.travel.price },
          visits: ctx.travel.visits,
          walks: ctx.travel.walks,
        }
      : null;
    let next = lines;
    for (const change of changes) {
      const from = side(change.from);
      const to = side(change.to);
      if (from === undefined || to === undefined || (!from && !to)) continue;
      next = syncBookedLines(next, from, to, travel) ?? next;
    }
    await this.saveLines(ctx.invoice, next, actor);
  }

  // --- The admin's "Bookings on this invoice" card ---------------------------

  async overview(id: string) {
    const invoice = await this.loadInvoice(id);
    if (UNSENT.includes(invoice.status)) await this.refreshDetails(id);
    const fresh = await this.loadInvoice(id);
    const lines = plainLines(fresh);
    // The customer's other bookings in the same month(s) as this invoice's,
    // to point at the ones a mismatched line may be charging for.
    const linkedDates = (
      await this.dayBookingModel
        .find({ invoice: fresh._id, placeholder: { $ne: true } })
        .select('date')
        .exec()
    )
      .map((b) => ymd(b.date))
      .sort();
    const firstDay = linkedDates[0] ?? ymd(fresh.issueDate);
    const lastDay = linkedDates[linkedDates.length - 1] ?? firstDay;
    const [fy, fm] = firstDay.split('-').map(Number);
    const [ly, lm] = lastDay.split('-').map(Number);
    const others = await this.dayBookingModel
      .find({
        customer: fresh.customer,
        invoice: { $ne: fresh._id },
        placeholder: { $ne: true },
        date: { $gte: new Date(fy, fm - 1, 1), $lt: new Date(ly, lm, 1) },
      })
      .sort({ date: 1 })
      .exec();
    const ctx = await this.context(fresh, others);
    const check: LineCheck = checkLines(lines, ctx.rows, ctx.travel);
    const bookedNames = new Set(ctx.rows.map((r) => r.productName));
    const changes = fresh.bookingChanges ?? [];

    // What the lines would be if rebuilt from the bookings now, for a sent
    // invoice with changes (and to show the difference).
    let preview: {
      lineItems: PlanLine[];
      total: number;
      difference: number;
    } | null = null;
    if (
      check.status !== 'custom' &&
      check.status !== 'none' &&
      (changes.length > 0 || check.status === 'mismatch')
    ) {
      const rebuilt = withDetails(
        rebuildLines(
          lines,
          ctx.rows,
          ctx.travel,
          changes.map((c) => c.fromProduct ?? '').filter(Boolean),
        ),
        ctx.rows,
        ctx.travel,
      );
      const total = linesTotal(rebuilt);
      preview = {
        lineItems: rebuilt,
        total,
        difference:
          Math.round(
            (total - (fresh.total ?? 0) - (fresh.bookingAdjustments ?? 0)) *
              100,
          ) / 100,
      };
    } else if (changes.length > 0) {
      preview = {
        lineItems: lines,
        total: fresh.total,
        difference:
          Math.round(changes.reduce((s, c) => s + (c.amount ?? 0), 0) * 100) /
          100,
      };
    }

    // Unlinked bookings that would explain a line charging for more than is
    // linked -- most often a run of Generate Invoices that stopped part-way.
    const suggestions: string[] = [];
    const shortBy = new Map(
      check.problems
        .filter(
          (p) => p.onLines > p.booked && p.description !== ctx.travel?.name,
        )
        .map((p) => [p.description, p.onLines - p.booked]),
    );
    if (shortBy.size > 0) {
      const dates = ctx.rows.map((r) => r.date).sort();
      const anchor = dates[0] ?? ymd(fresh.issueDate);
      const [y, m] = anchor.split('-').map(Number);
      const from = new Date(y, m - 2, 1); // the month before the bookings, to the month after
      const lastDate = dates[dates.length - 1] ?? anchor;
      const [ly, lm] = lastDate.split('-').map(Number);
      const to = new Date(ly, lm + 1, 1);
      const candidates = await this.dayBookingModel
        .find({
          customer: fresh.customer,
          invoice: null,
          placeholder: { $ne: true },
          date: { $gte: from, $lt: to },
        })
        .sort({ date: 1 })
        .exec();
      for (const c of candidates) {
        const row = ctx.toRow(c);
        const need = row ? (shortBy.get(row.productName) ?? 0) : 0;
        if (!row || need < row.quantity) continue;
        suggestions.push(row.id);
        shortBy.set(row.productName, need - row.quantity);
      }
    }

    const populated = await this.dayBookingModel
      .find({ invoice: fresh._id, placeholder: { $ne: true } })
      .populate('animal', 'name species')
      .populate('additionalAnimals', 'name species')
      .populate('product', 'name price')
      .sort({ date: 1 })
      .exec();
    const suggested = suggestions.length
      ? await this.dayBookingModel
          .find({ _id: { $in: suggestions } })
          .populate('animal', 'name species')
          .populate('additionalAnimals', 'name species')
          .populate('product', 'name price')
          .sort({ date: 1 })
          .exec()
      : [];

    return {
      invoice: fresh,
      bookings: populated,
      lines: lines.map((line, index) => {
        const kind = lineKind(line, bookedNames, ctx.travel);
        return {
          index,
          kind,
          bookings:
            kind === 'booking'
              ? ctx.rows
                  .filter((r) => r.productName === line.description)
                  .map((r) => r.id)
              : [],
        };
      }),
      check: {
        ...check,
        ...(await this.explain(check, ctx, others)),
        // Hidden once dismissed, or once a sent invoice's changes were dealt
        // with another way (its lines then knowingly differ).
        show:
          check.status === 'mismatch' &&
          !fresh.lineCheckDismissed &&
          changes.length === 0,
        canRebuild: UNSENT.includes(fresh.status),
      },
      suggestions: suggested,
      changes,
      preview,
    };
  }

  private async explain(check: LineCheck, ctx: Context, others: DayBooking[]) {
    if (check.status !== 'mismatch') return { hints: [] as string[] };
    const otherInvoiceIds = [
      ...new Set(
        others
          .map((b) => b.invoice)
          .filter(Boolean)
          .map(String),
      ),
    ];
    const numbers = new Map(
      (
        await this.invoiceModel
          .find({
            _id: { $in: otherInvoiceIds },
            status: { $ne: InvoiceStatus.CANCELLED },
          })
          .select('invoiceNumber')
          .exec()
      ).map((i) => [String(i._id), i.invoiceNumber]),
    );
    const nearby: NearbyRow[] = [];
    for (const b of others) {
      const row = ctx.toRow(b);
      if (!row) continue;
      if (!b.invoice) nearby.push(row);
      else if (numbers.has(String(b.invoice)))
        nearby.push({ ...row, invoiceNumber: numbers.get(String(b.invoice)) });
      // On a cancelled invoice: treated as not on one.
      else nearby.push(row);
    }
    return explainProblems(check.problems, ctx.rows, nearby, ctx.travel);
  }

  // Ticks and unticks on the invoice's bookings. Draft/Scheduled: the lines
  // follow (unless `lines: 'keep'`). Sent: the bookings are linked or
  // unlinked and the change is recorded for staff to deal with.
  async setBookings(
    id: string,
    {
      link = [],
      unlink = [],
      lines = 'follow',
    }: { link?: string[]; unlink?: string[]; lines?: 'follow' | 'keep' },
    actor = 'Staff',
  ) {
    const invoice = await this.loadInvoice(id);
    if (invoice.status === InvoiceStatus.CANCELLED) {
      throw new BadRequestException('This invoice is cancelled.');
    }
    const toLink = link.length
      ? await this.dayBookingModel
          .find({
            _id: { $in: link },
            customer: invoice.customer,
            placeholder: { $ne: true },
            $or: [{ invoice: null }, { invoice: { $exists: false } }],
          })
          .exec()
      : [];
    const toUnlink = unlink.length
      ? await this.dayBookingModel
          .find({ _id: { $in: unlink }, invoice: invoice._id })
          .exec()
      : [];
    if (toLink.length > 0) {
      await this.dayBookingModel
        .updateMany(
          { _id: { $in: toLink.map((r) => r._id) } },
          { invoice: invoice._id },
        )
        .exec();
    }
    if (toUnlink.length > 0) {
      await this.dayBookingModel
        .updateMany(
          { _id: { $in: toUnlink.map((r) => r._id) } },
          { $unset: { invoice: 1 } },
        )
        .exec();
    }
    const changes: BookingChange[] = [
      ...toLink.map((r) => ({ from: null, to: r })),
      ...toUnlink.map((r) => ({ from: r, to: null })),
    ];
    if (changes.length > 0) {
      await this.bookingsChanged(invoice._id, changes, {
        linesFollow: lines === 'follow',
        record: lines === 'follow',
        quiet: false,
        actor,
      });
    }
    return {
      linked: toLink.length,
      unlinked: toUnlink.length,
      invoice: await this.invoices.findOne(id),
    };
  }

  // The mismatch warning's "Rebuild lines from bookings" (unsent only).
  async rebuild(id: string, actor = 'Staff') {
    const invoice = await this.loadInvoice(id);
    if (!UNSENT.includes(invoice.status)) {
      throw new BadRequestException(
        'Only a Draft or Scheduled invoice can be rebuilt. Use Update & resend for a sent one.',
      );
    }
    const ctx = await this.context(invoice);
    if (ctx.rows.length === 0)
      throw new BadRequestException('No bookings are linked to this invoice.');
    await this.saveLines(
      invoice,
      rebuildLines(plainLines(invoice), ctx.rows, ctx.travel),
      actor,
    );
    await this.invoiceModel
      .updateOne(
        { _id: invoice._id },
        { $set: { lineCheckDismissed: false, bookingAdjustments: 0 } },
      )
      .exec();
    await this.refreshDetails(id);
    return this.invoices.findOne(id);
  }

  // The mismatch warning's "Leave as it is".
  async dismissCheck(id: string) {
    await this.loadInvoice(id);
    await this.invoiceModel
      .updateOne({ _id: id }, { $set: { lineCheckDismissed: true } })
      .exec();
    return this.invoices.findOne(id);
  }

  // A sent invoice's changes: 'update' rebuilds its lines from the bookings
  // (the admin then sends it again), 'difference' leaves it as sent and puts
  // what's been added on a new draft invoice, 'dismiss' keeps it as it is.
  async resolveChanges(
    id: string,
    action: 'update' | 'difference' | 'dismiss',
    actor = 'Staff',
  ) {
    const overview = await this.overview(id);
    const invoice = overview.invoice;
    const preview = overview.preview;
    const difference = preview?.difference ?? 0;

    if (action === 'update') {
      if (!preview || overview.check.status === 'custom') {
        throw new BadRequestException(
          'This invoice’s lines were written by hand, so edit it instead.',
        );
      }
      await this.saveLines(invoice, preview.lineItems, actor);
      const updated = await this.loadInvoice(id);
      const paid = updated.amountPaid ?? 0;
      const status =
        updated.status === InvoiceStatus.PAID && paid < updated.total
          ? InvoiceStatus.SENT
          : updated.status !== InvoiceStatus.PAID &&
              paid > 0 &&
              paid >= updated.total
            ? InvoiceStatus.PAID
            : updated.status;
      await this.invoiceModel
        .updateOne(
          { _id: id },
          {
            $set: {
              bookingChanges: [],
              bookingAdjustments: 0,
              lineCheckDismissed: false,
              status,
            },
            ...(status === InvoiceStatus.SENT &&
            updated.status === InvoiceStatus.PAID
              ? { $unset: { paidAt: '' } }
              : {}),
          },
        )
        .exec();
      await this.refreshDetails(id, { force: true });
      return { invoice: await this.invoices.findOne(id) };
    }

    if (action === 'difference') {
      if (difference <= 0) {
        throw new BadRequestException(
          'Nothing extra to bill: use Update & resend, or Dismiss.',
        );
      }
      const extra = (preview &&
        overview.check.status !== 'custom' &&
        !(invoice.bookingAdjustments ?? 0) &&
        differenceLines(plainLines(invoice), preview.lineItems)) || [
        {
          description: `Booking changes since ${invoice.invoiceNumber} was sent`,
          quantity: 1,
          unitPrice: difference,
          discountPercent: 0,
        },
      ];
      const terms =
        new Date(invoice.dueDate).getTime() -
        new Date(invoice.issueDate).getTime();
      const today = new Date();
      const created = await this.invoices.create(
        {
          customer: String(invoice.customer),
          lineItems: extra.map((l) => ({
            description: l.description,
            quantity: l.quantity,
            unitPrice: l.unitPrice,
            discountPercent: l.discountPercent ?? 0,
          })),
          issueDate: today.toISOString(),
          dueDate: new Date(today.getTime() + Math.max(0, terms)).toISOString(),
          paymentTerms: invoice.paymentTerms,
          subject: `Changes to ${invoice.invoiceNumber}`,
        },
        actor,
      );
      await this.invoiceModel
        .updateOne(
          { _id: id },
          {
            $set: { bookingChanges: [], lineCheckDismissed: true },
            $inc: { bookingAdjustments: difference },
          },
        )
        .exec();
      return { invoice: await this.invoices.findOne(id), created };
    }

    await this.invoiceModel
      .updateOne(
        { _id: id },
        {
          $set: { bookingChanges: [], lineCheckDismissed: true },
          $inc: { bookingAdjustments: difference },
        },
      )
      .exec();
    return { invoice: await this.invoices.findOne(id) };
  }
}
