import {
  BadRequestException,
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { Animal } from '../animals/schemas/animal.schema';
import { AuditLogService } from '../audit-log/audit-log.service';
import { AuditEventType } from '../audit-log/schemas/audit-log-entry.schema';
import { BankHoliday } from '../bank-holidays/schemas/bank-holiday.schema';
import { BoardingBookingsService } from '../boarding-bookings/boarding-bookings.service';
import { DayBooking } from '../day-bookings/schemas/day-booking.schema';
import { VisitMapping } from '../settings/schemas/visit-mapping.schema';
import {
  buildItemsTableHtml,
  formatUkDate,
} from '../common/invoice-email.util';
import {
  formatDocumentNumber,
  nextSequenceNumber,
} from '../common/document-number.util';
import {
  publicApiUrl,
  publicFrontendUrl,
  trackingPixelHtml,
} from '../common/tracking-pixel.util';
import { Customer, CustomerStatus } from '../customers/schemas/customer.schema';
import { InvoiceTerm } from '../invoice-terms/schemas/invoice-term.schema';
import { bookingDueDate } from '../invoice-terms/term-due-date';
import { Invoice } from '../invoices/schemas/invoice.schema';
import { InvoiceBookingsService } from '../invoices/invoice-bookings.service';
import { InvoicesService } from '../invoices/invoices.service';
import { NotificationService } from '../notifications/notification.service';
import { BusinessInfo } from '../settings/schemas/business-info.schema';
import { EmailTrigger } from '../settings/schemas/email-template.schema';
import { SettingsService } from '../settings/settings.service';
import {
  buildInvoicePdfBuffer,
  PdfBusinessInfo,
  PdfInvoice,
} from '../invoices/pdf/invoice-pdf.util';
import { CreateQuoteDto } from './dto/create-quote.dto';
import { UpdateQuoteDto } from './dto/update-quote.dto';
import { Quote, QuoteStatus } from './schemas/quote.schema';

@Injectable()
export class QuotesService {
  constructor(
    @InjectModel(Quote.name) private readonly quoteModel: Model<Quote>,
    @InjectModel(BusinessInfo.name)
    private readonly businessInfoModel: Model<BusinessInfo>,
    @InjectModel(Customer.name) private readonly customerModel: Model<Customer>,
    @InjectModel(InvoiceTerm.name) private readonly invoiceTermModel: Model<InvoiceTerm>,
    @InjectModel(DayBooking.name) private readonly dayBookingModel: Model<DayBooking>,
    @InjectModel(Animal.name) private readonly animalModel: Model<Animal>,
    @InjectModel(VisitMapping.name) private readonly visitMappingModel: Model<VisitMapping>,
    @InjectModel(BankHoliday.name) private readonly bankHolidayModel: Model<BankHoliday>,
    private readonly settingsService: SettingsService,
    private readonly auditLogService: AuditLogService,
    private readonly invoicesService: InvoicesService,
    private readonly notificationService: NotificationService,
    private readonly boardingBookingsService: BoardingBookingsService,
    // The new bookings' dates under the invoice's lines.
    private readonly invoiceBookings?: InvoiceBookingsService,
  ) {}

  private calculateTotals(
    lineItems: {
      quantity: number;
      unitPrice: number;
      discountPercent?: number;
    }[],
  ) {
    const subtotal = lineItems.reduce(
      (sum, item) =>
        sum +
        item.quantity *
          item.unitPrice *
          (1 - (item.discountPercent ?? 0) / 100),
      0,
    );
    return { subtotal, total: subtotal };
  }

  // Same atomic get-and-increment approach as InvoicesService.nextInvoiceNumber --
  // see nextSequenceNumber() for the full rationale.
  private async nextQuoteNumber(): Promise<string> {
    const seq = await nextSequenceNumber(
      this.businessInfoModel,
      'quoteNextNumber',
    );
    const info = await this.businessInfoModel.findOne().exec();
    const template = info?.quoteNumberTemplate || 'QUO-{year}-{seq}';
    return formatDocumentNumber(template, seq);
  }

  async create(dto: CreateQuoteDto, actor = 'Staff'): Promise<Quote> {
    if (!dto.customer && !(dto.manualCustomerName && dto.manualCustomerEmail)) {
      throw new BadRequestException(
        'A quote needs either a customer or a manual customer name and email.',
      );
    }
    const totals = this.calculateTotals(dto.lineItems);
    const quoteNumber = await this.nextQuoteNumber();
    // Quotes are always valid for 7 days from the issue date.
    const validUntil = new Date(dto.issueDate);
    validUntil.setDate(validUntil.getDate() + 7);
    const created = await new this.quoteModel({
      ...dto,
      validUntil,
      quoteNumber,
      ...totals,
      status: QuoteStatus.DRAFT,
    }).save();
    // No customer to attach this to yet for a manual-customer quote -- see
    // resolveOrCreateCustomer(), called from update() once one's accepted.
    if (created.customer) {
      await this.auditLogService.record(
        created.customer,
        AuditEventType.QUOTE_CREATED,
        'Quote created',
        `${quoteNumber} created`,
        undefined,
        actor,
      );
      // Push the owning customer's portal app about the new quote (no-op unless
      // they have the app and the customer APNs topic is configured).
      await this.notificationService.notifyCustomerDocument(
        String(created.customer),
        'quote',
        created.quoteNumber,
        'new',
      );
    }
    return created;
  }

  // Called only when a manual-customer quote (customer absent,
  // manualCustomerName/Email set) is being marked accepted -- a real Customer
  // record shouldn't exist before then. Reuses an existing customer if the
  // manual email happens to already match one (case-insensitively, same
  // check as CustomersService.assertEmailNotTaken) rather than creating a
  // duplicate; otherwise creates a minimal "pending" record, the same shape
  // CustomersService.createLead() produces for a staff-sent registration
  // link.
  private async resolveOrCreateCustomer(quote: Quote): Promise<Types.ObjectId | undefined> {
    if (quote.customer) return quote.customer;
    if (!quote.manualCustomerName || !quote.manualCustomerEmail) return undefined;
    const existing = await this.customerModel
      .findOne({
        $expr: { $eq: [{ $toLower: '$email' }, quote.manualCustomerEmail.toLowerCase()] },
      })
      .exec();
    if (existing) return existing._id as Types.ObjectId;
    const created = await new this.customerModel({
      name: quote.manualCustomerName,
      email: quote.manualCustomerEmail,
      status: CustomerStatus.PENDING,
    }).save();
    return created._id as Types.ObjectId;
  }

  findAll(customerId?: string): Promise<Quote[]> {
    const filter = customerId ? { customer: customerId } : {};
    return this.quoteModel
      .find(filter)
      .sort({ createdAt: -1 })
      .populate('customer', 'name email address phoneNumber')
      .populate('visitPlan.animals', 'name')
      .exec();
  }

  async findOne(id: string): Promise<Quote> {
    const quote = await this.quoteModel
      .findById(id)
      .populate('customer', 'name email address phoneNumber')
      .populate('visitPlan.animals', 'name')
      .exec();
    if (!quote) {
      throw new NotFoundException(`Quote ${id} not found`);
    }
    return quote;
  }

  // Renders the quote as a PDF using the same template renderer as invoices
  // (kind 'quote'), so the mobile app can download an identical document.
  async renderPdf(id: string): Promise<Buffer> {
    const quote = await this.findOne(id);
    const business = await this.settingsService.getBusinessInfo();
    const record = JSON.parse(JSON.stringify(quote)) as PdfInvoice;
    const businessInfo = JSON.parse(JSON.stringify(business)) as PdfBusinessInfo;
    return buildInvoicePdfBuffer(record, businessInfo, 'quote');
  }

  async update(
    id: string,
    dto: UpdateQuoteDto,
    actor = 'System',
  ): Promise<Quote> {
    const update: Record<string, unknown> = { ...dto };
    if (dto.lineItems) {
      update.lineItems = dto.lineItems;
      Object.assign(update, this.calculateTotals(dto.lineItems));
    }
    // A manual-customer quote gets a real Customer record the moment it's
    // accepted -- never before (see resolveOrCreateCustomer() above).
    if (dto.status === QuoteStatus.ACCEPTED) {
      const current = await this.quoteModel.findById(id).exec();
      if (current && !current.customer) {
        const customerId = await this.resolveOrCreateCustomer(current);
        if (customerId) update.customer = customerId;
      }
    }
    const quote = await this.quoteModel
      .findByIdAndUpdate(id, update, { new: true })
      .populate('customer', 'name email address phoneNumber')
      .exec();
    if (!quote) {
      throw new NotFoundException(`Quote ${id} not found`);
    }
    const customerId =
      (quote.customer as unknown as { _id?: unknown })?._id ?? quote.customer;
    if (customerId) {
      if (dto.status !== undefined) {
        await this.auditLogService.record(
          customerId as string,
          AuditEventType.QUOTE_UPDATED,
          'Status changed',
          `${quote.quoteNumber} status changed to ${dto.status}`,
          undefined,
          actor,
        );
      } else {
        await this.auditLogService.record(
          customerId as string,
          AuditEventType.QUOTE_UPDATED,
          'Quote updated',
          `${quote.quoteNumber} updated`,
          undefined,
          actor,
        );
      }
    }
    return quote;
  }

  async remove(id: string, actor = 'Staff'): Promise<void> {
    const result = await this.quoteModel.findByIdAndDelete(id).exec();
    if (!result) {
      throw new NotFoundException(`Quote ${id} not found`);
    }
    if (result.customer) {
      await this.auditLogService.record(
        result.customer,
        AuditEventType.QUOTE_REMOVED,
        'Quote removed',
        `${result.quoteNumber} removed`,
        undefined,
        actor,
      );
    }
  }

  /** Emails the quote to its customer (or manual-customer address) using the "Quote Template", then marks it sent if it was still a draft. */
  async sendEmail(id: string, actor = 'Staff'): Promise<Quote> {
    const quote = await this.findOne(id);
    const customer = quote.customer as unknown as
      | { _id?: unknown; name?: string; email?: string; address?: string; phoneNumber?: string }
      | undefined;
    const recipientEmail = customer?.email ?? quote.manualCustomerEmail;
    const recipientName = customer?.name ?? quote.manualCustomerName;
    if (!recipientEmail) {
      throw new BadRequestException(
        'This customer has no email address on file.',
      );
    }
    const business = await this.businessInfoModel.findOne().exec();
    const pixelUrl = `${publicApiUrl()}/quotes/${id}/pixel.gif`;
    await this.settingsService.sendTemplatedEmail(
      EmailTrigger.QUOTE,
      recipientEmail,
      {
        customer_name: recipientName,
        customer_address: customer?.address,
        customer_phone: customer?.phoneNumber,
        subject: quote.subject,
        quote_number: quote.quoteNumber,
        quote_date: formatUkDate(quote.issueDate),
        valid_until: formatUkDate(quote.validUntil),
        payment_terms: quote.paymentTerms,
        subtotal: quote.subtotal.toFixed(2),
        total: quote.total.toFixed(2),
        quote_link: `${publicFrontendUrl()}/quotes/${id}`,
        bank_name: business?.bankName,
        sort_code: business?.sortCode,
        account_number: business?.accountNumber,
      },
      { items_table: buildItemsTableHtml(quote.lineItems) },
      trackingPixelHtml(pixelUrl),
    );
    if (customer?._id) {
      await this.auditLogService.record(
        customer._id as string,
        AuditEventType.QUOTE_EMAILED,
        'Quote emailed',
        `${quote.quoteNumber} emailed to ${recipientEmail}`,
        undefined,
        actor,
      );
    }
    // The customer's portal push fires on create/edit (see QuotesController),
    // so emailing doesn't push again here.
    if (quote.status === QuoteStatus.DRAFT) {
      return this.update(id, { status: QuoteStatus.SENT }, actor);
    }
    return quote;
  }

  /** First-open only -- called by the public GET /quotes/:id/pixel.gif when the sent email's tracking pixel loads. */
  async markOpened(id: string): Promise<void> {
    const quote = await this.quoteModel
      .findOneAndUpdate(
        { _id: id, openedAt: { $exists: false } },
        { openedAt: new Date() },
      )
      .exec();
    if (!quote || !quote.customer) return;
    await this.auditLogService.record(
      quote.customer,
      AuditEventType.QUOTE_READ,
      'Quote read',
      `${quote.quoteNumber} opened`,
      undefined,
      'Customer',
    );
  }

  // Mirrors DocumentFormModal.tsx's calculateDueDate() (admin frontend) --
  // there's no term picker on the public quote page, so this uses whichever
  // term staff have marked as default the same way the "New Invoice" form
  // pre-selects it, falling back to a plain 14 days if none is set. Given a
  // booking's last day, the invoice falls due on that instead when it's later.
  private async computeDefaultDueDate(issueDate: Date, lastBookedDate?: string): Promise<string> {
    const defaultTerm = await this.invoiceTermModel.findOne({ isDefault: true }).exec();
    return bookingDueDate(issueDate, defaultTerm, lastBookedDate);
  }


  /**
   * Turns an accepted quote's persisted Visits section into real DayBookings
   * on the calendar -- a server-side port of the admin's buildVisitPlan()
   * (admin/src/utils/visitPlan.ts): first/last day use their own visit
   * counts, days between use visitsPerDay, and each (count, day type)
   * combination resolves to the product configured in Settings > Bookings >
   * Visits. Single-visit boundary days default to PM arrival / AM departure,
   * the same defaults buildVisitPlan uses when staff give no override (the
   * quote form collects none). Every booking is linked to the invoice the
   * acceptance created, so these visits are already covered billing-wise and
   * Generate Invoices skips them.
   */
  private async createBookingsFromVisitPlan(quote: Quote, invoiceId: string): Promise<void> {
    const plan = quote.visitPlan;
    if (!plan) return;
    const mapping = await this.visitMappingModel.findOne().exec();
    if (!mapping) {
      console.error(`Quote ${quote.quoteNumber}: no Visits product mapping configured; skipping booking creation.`);
      return;
    }
    const localKey = (d: Date) =>
      `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
    const holidays = await this.bankHolidayModel.find().exec();
    const holidayKeys = new Set(holidays.map((h) => localKey(new Date(h.date))));

    const animals = await this.animalModel.find({ _id: { $in: plan.animals } }).exec();

    const parseYmd = (s: string) => {
      const [y, m, d] = s.slice(0, 10).split('-').map(Number);
      return new Date(y, m - 1, d);
    };
    // The days to book, each with its visit count, length and time: the days
    // picked one by one on the admin calendar, or every day of the range. A
    // 2-visit day whose AM and PM visits differ in length books as two single
    // visits (AM, then PM) rather than one 2-visit product.
    type PlanDay = { date: Date; visits: string; duration: string; visitTime?: 'AM' | 'PM' };
    let planDays: PlanDay[];
    if (plan.days && plan.days.length > 0) {
      planDays = [...plan.days]
        .sort((a, b) => a.date.localeCompare(b.date))
        .flatMap((d): PlanDay[] => {
          const date = parseYmd(d.date);
          if (d.visits === '2' && d.pmDuration && d.pmDuration !== d.duration) {
            return [
              { date, visits: '1', duration: d.duration, visitTime: 'AM' },
              { date: parseYmd(d.date), visits: '1', duration: d.pmDuration, visitTime: 'PM' },
            ];
          }
          return [
            {
              date,
              visits: d.visits,
              duration: d.duration,
              visitTime: d.visits === '1' ? (d.visitTime as 'AM' | 'PM' | undefined) : undefined,
            },
          ];
        });
    } else {
      const start = parseYmd(plan.startDate);
      const end = parseYmd(plan.endDate);
      const days: Date[] = [];
      for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) days.push(new Date(d));
      planDays = days.map((date, i) => {
        const isFirst = i === 0;
        const isLast = i === days.length - 1;
        const visits =
          days.length === 1 ? plan.visitsFirstDay : isFirst ? plan.visitsFirstDay : isLast ? plan.visitsLastDay : plan.visitsPerDay;
        let visitTime: 'AM' | 'PM' | undefined;
        if (visits === '1') {
          if (days.length === 1 || isFirst) visitTime = 'PM';
          else if (isLast) visitTime = 'AM';
        }
        return { date, visits, duration: plan.visitDuration ?? '20', visitTime };
      });
    }

    let created = 0;
    const dayTypeSuffix: Record<string, string> = {
      weekday: 'Weekday',
      weekend: 'Weekend',
      bank_holiday: 'BankHoliday',
    };
    // 20 minute visits use the original un-suffixed slots; 30/40 have a
    // "30Min"/"40Min" infix, e.g. oneVisit30MinWeekdayProduct.
    const mappingKeyFor = (visits: string, duration: string, dayType: string) =>
      `${visits === '2' ? 'two' : 'one'}Visit${duration === '20' ? '' : `${duration}Min`}${dayTypeSuffix[dayType]}Product` as keyof VisitMapping;

    for (const { date, visits, duration, visitTime } of planDays) {
      const dayType = holidayKeys.has(localKey(date))
        ? 'bank_holiday'
        : date.getDay() === 0 || date.getDay() === 6
          ? 'weekend'
          : 'weekday';
      const productId = mapping[mappingKeyFor(visits, duration, dayType)] as Types.ObjectId | undefined;
      if (!productId) {
        console.error(
          `Quote ${quote.quoteNumber}: no product configured for ${visits} ${duration} minute visit(s) on a ${dayType}; skipping ${localKey(date)}.`,
        );
        continue;
      }
      // One booking per day covering every pet (one product, billed once) --
      // not a row per pet.
      if (animals.length > 0) {
        const [primary, ...others] = animals;
        await new this.dayBookingModel({
          animal: primary._id,
          additionalAnimals: others.map((a) => a._id),
          customer: primary.customer,
          date,
          product: productId,
          quantity: 1,
          visitTime,
          invoice: invoiceId,
        }).save();
        created++;
      }
    }
    // Visible confirmation in the customer's Activity feed that acceptance
    // actually booked the visits (and how many).
    if (created > 0 && animals.length > 0) {
      await this.auditLogService.record(
        animals[0].customer as unknown as string,
        AuditEventType.BOOKING_CREATED,
        'Bookings created',
        `${created} visit booking${created === 1 ? '' : 's'} created from accepted quote ${quote.quoteNumber}`,
        undefined,
        'Customer',
      );
    }
  }

  /**
   * Called from the public quote page's "Accept" button. Marks the quote
   * accepted (resolving/creating a real Customer first if it was still a
   * manual-customer quote -- see resolveOrCreateCustomer(), reused via
   * update()), converts it into a real Invoice with the same line items,
   * creates the calendar bookings for a quote carrying a Visits plan (see
   * createBookingsFromVisitPlan() above) or a linked BoardingBooking for one
   * carrying a Day Care/Boarding plan (BoardingBookingsService.createFromQuote()),
   * and -- for a plain/Visits quote only -- immediately requests a deposit on
   * that new invoice using Settings > Deposit's configured percentage. A Day
   * Care/Boarding quote does NOT auto-request a deposit: staff choose
   * "Request deposit"/"Request full payment" themselves from the booking's
   * detail page once it exists. Idempotent: re-accepting an already-converted
   * quote (e.g. a page refresh) returns the existing invoice instead of
   * creating a second one, and doesn't re-send the deposit request or
   * re-create bookings.
   */
  async acceptAndConvert(
    id: string,
  ): Promise<{ invoice: Invoice; depositAmount?: number; depositPercentage?: number }> {
    const quote = await this.findOne(id);
    if (quote.status === QuoteStatus.DECLINED) {
      throw new ConflictException('This quote has already been declined.');
    }
    if (quote.status === QuoteStatus.EXPIRED) {
      throw new ConflictException('This quote has expired.');
    }
    if (quote.status === QuoteStatus.ACCEPTED && quote.invoice) {
      const existingInvoice = await this.invoicesService.findOne(quote.invoice.toString());
      return { invoice: existingInvoice };
    }
    const updated = await this.update(id, { status: QuoteStatus.ACCEPTED }, 'Customer');
    const customer = updated.customer as unknown as { _id?: unknown } | undefined;
    if (!customer?._id) {
      throw new BadRequestException('Could not resolve a customer for this quote.');
    }
    const issueDate = new Date();
    // A quote carrying a visit/day-care/boarding plan is billed for the stay
    // itself, so the invoice falls due on the booking's last day (unless the
    // default payment term gives a later date); anything else just uses the
    // default payment term.
    const dueDate = await this.computeDefaultDueDate(
      issueDate,
      updated.visitPlan?.endDate ??
        (updated.dayCarePlan?.days?.length
          ? [...updated.dayCarePlan.days].map((d) => d.date).sort().pop()
          : updated.dayCarePlan?.date) ??
        updated.boardingPlan?.endDate,
    );
    const invoice = await this.invoicesService.create(
      {
        customer: (customer._id as { toString(): string }).toString(),
        booking: updated.booking ? (updated.booking as unknown as { toString(): string }).toString() : undefined,
        lineItems: updated.lineItems.map((li) => ({
          description: li.description,
          quantity: li.quantity,
          unitPrice: li.unitPrice,
          discountPercent: li.discountPercent,
        })),
        issueDate: issueDate.toISOString().slice(0, 10),
        dueDate,
        paymentTerms: updated.paymentTerms,
        subject: updated.subject,
        // Carried over so the rendered invoice shows the same schedule too.
        // A quote only ever carries one of the three.
        visitPlan: updated.visitPlan
          ? {
              animals: updated.visitPlan.animals.map((a) => String((a as { _id?: unknown })._id ?? a)),
              startDate: updated.visitPlan.startDate,
              endDate: updated.visitPlan.endDate,
              visitsPerDay: updated.visitPlan.visitsPerDay,
              visitsFirstDay: updated.visitPlan.visitsFirstDay,
              visitsLastDay: updated.visitPlan.visitsLastDay,
              visitDuration: updated.visitPlan.visitDuration ?? '20',
              days: updated.visitPlan.days?.length
                ? updated.visitPlan.days.map((d) => ({
                    date: d.date,
                    visits: d.visits,
                    duration: d.duration,
                    pmDuration: d.pmDuration,
                    visitTime: d.visitTime,
                  }))
                : undefined,
            }
          : undefined,
        dayCarePlan: updated.dayCarePlan
          ? {
              animals: updated.dayCarePlan.animals.map((a) => String((a as { _id?: unknown })._id ?? a)),
              date: updated.dayCarePlan.date,
              dropOffPeriod: updated.dayCarePlan.dropOffPeriod,
              dropOffTime: updated.dayCarePlan.dropOffTime,
              collectionPeriod: updated.dayCarePlan.collectionPeriod,
              collectionTime: updated.dayCarePlan.collectionTime,
              days: updated.dayCarePlan.days?.length
                ? updated.dayCarePlan.days.map((d) => ({
                    date: d.date,
                    dropOffPeriod: d.dropOffPeriod,
                    collectionPeriod: d.collectionPeriod,
                  }))
                : undefined,
            }
          : undefined,
        boardingPlan: updated.boardingPlan
          ? {
              animals: updated.boardingPlan.animals.map((a) => String((a as { _id?: unknown })._id ?? a)),
              startDate: updated.boardingPlan.startDate,
              dropOffTime: updated.boardingPlan.dropOffTime,
              endDate: updated.boardingPlan.endDate,
              pickUpTime: updated.boardingPlan.pickUpTime,
            }
          : undefined,
      },
      'Customer',
    );
    await this.quoteModel.updateOne({ _id: id }, { invoice: invoice._id }).exec();
    // Bookings are best-effort for the same reason as the deposit email
    // below: the invoice already exists, so a booking-creation failure (e.g.
    // an animal deleted since the quote was written) shouldn't make the
    // customer's Accept click appear to fail.
    try {
      const invoiceId = (invoice._id as { toString(): string }).toString();
      await this.createBookingsFromVisitPlan(updated, invoiceId);
      await this.boardingBookingsService.createFromQuote(updated, invoiceId);
      await this.invoiceBookings?.refreshDetails(invoiceId);
    } catch (err) {
      console.error(`Failed to create bookings from quote ${id}'s plan:`, err);
    }
    // A Day Care/Boarding quote's booking already exists at this point (see
    // above) -- staff choose whether to request a deposit or the full
    // balance from its detail page, so nothing is auto-requested here.
    if (updated.dayCarePlan || updated.boardingPlan) {
      return { invoice };
    }
    // The quote-to-invoice conversion above is what actually matters to the
    // customer clicking "Accept" -- if the deposit-request email fails to
    // send (e.g. a misconfigured mail provider), that shouldn't make the
    // public accept action itself appear to fail, since the invoice was
    // already created successfully.
    try {
      const { depositAmount, depositPercentage } = await this.invoicesService.requestDeposit(
        (invoice._id as { toString(): string }).toString(),
        'Customer',
      );
      return { invoice, depositAmount, depositPercentage };
    } catch (err) {
      console.error(`Failed to send deposit request email after accepting quote ${id}:`, err);
      return { invoice };
    }
  }

  /** Called from the public quote page's "Reject" button. */
  async reject(id: string): Promise<Quote> {
    const quote = await this.findOne(id);
    if (quote.status === QuoteStatus.ACCEPTED) {
      throw new ConflictException('This quote has already been accepted.');
    }
    if (quote.status === QuoteStatus.DECLINED) {
      return quote;
    }
    return this.update(id, { status: QuoteStatus.DECLINED }, 'Customer');
  }
}
