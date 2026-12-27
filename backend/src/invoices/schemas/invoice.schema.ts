import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema, Types } from 'mongoose';
import { Booking } from '../../bookings/schemas/booking.schema';
import { Customer } from '../../customers/schemas/customer.schema';

export enum InvoiceStatus {
  DRAFT = 'draft',
  // Queued to be emailed at scheduledSendAt -- see
  // InvoicesService.sendScheduled(). Becomes SENT once the email goes.
  SCHEDULED = 'scheduled',
  SENT = 'sent',
  PAID = 'paid',
  OVERDUE = 'overdue',
  CANCELLED = 'cancelled',
}

// One day picked on the admin calendar for a Visits plan: its own visit
// count, length and (single visit only) AM/PM -- unset = any time.
@Schema({ _id: false })
export class InvoiceVisitDay {
  @Prop({ required: true })
  date: string;

  @Prop({ required: true, enum: ['1', '2'] })
  visits: string;

  @Prop({ required: true, enum: ['20', '30', '40'] })
  duration: string;

  // A 2-visit day can have a different PM visit length: `duration` is then
  // the AM visit, and the day books as two single visits (AM + PM) instead
  // of one 2-visit product. Unset = both visits are `duration` long.
  @Prop({ enum: ['20', '30', '40'] })
  pmDuration?: string;

  @Prop({ enum: ['AM', 'PM'] })
  visitTime?: string;
}
const InvoiceVisitDaySchema = SchemaFactory.createForClass(InvoiceVisitDay);

// One day picked on the admin calendar for a Day Care plan. The clock times
// stay on the plan (shared by every day); the periods pick Full or Half Day.
@Schema({ _id: false })
export class InvoiceDayCareDay {
  @Prop({ required: true })
  date: string;

  @Prop({ required: true, enum: ['AM', 'PM'] })
  dropOffPeriod: string;

  @Prop({ required: true, enum: ['AM', 'PM'] })
  collectionPeriod: string;
}
const InvoiceDayCareDaySchema = SchemaFactory.createForClass(InvoiceDayCareDay);

// Mirror of the quote's QuoteVisitPlan (quotes/schemas/quote.schema.ts) --
// copied onto the invoice when an accepted quote converts, so the rendered
// invoice can show the visit schedule. Defined here rather than imported to
// avoid a circular schema import (quote.schema already imports Invoice).
@Schema({ _id: false })
export class InvoiceVisitPlan {
  @Prop({ type: [MongooseSchema.Types.ObjectId], ref: 'Animal', required: true })
  animals: Types.ObjectId[];

  @Prop({ required: true })
  startDate: string;

  @Prop({ required: true })
  endDate: string;

  @Prop({ required: true, enum: ['1', '2'] })
  visitsPerDay: string;

  @Prop({ required: true, enum: ['1', '2'] })
  visitsFirstDay: string;

  @Prop({ required: true, enum: ['1', '2'] })
  visitsLastDay: string;

  // Minutes per visit -- picks the 20/30/40 minute product set in Settings >
  // Bookings > Visits. Unset on quotes made before durations existed, which
  // were all 20 minute visits.
  @Prop({ enum: ['20', '30', '40'], default: '20' })
  visitDuration?: string;

  // Set when the days were picked one by one on the calendar (gaps allowed):
  // these are then exactly the booked days, and startDate/endDate are the
  // first and last of them. Unset = every day of the range.
  @Prop({ type: [InvoiceVisitDaySchema], default: undefined })
  days?: InvoiceVisitDay[];
}
const InvoiceVisitPlanSchema = SchemaFactory.createForClass(InvoiceVisitPlan);

// Mirrors QuoteDayCarePlan/QuoteBoardingPlan (quotes/schemas/quote.schema.ts)
// for the same reason as InvoiceVisitPlan above.
@Schema({ _id: false })
export class InvoiceDayCarePlan {
  @Prop({ type: [MongooseSchema.Types.ObjectId], ref: 'Animal', required: true })
  animals: Types.ObjectId[];

  @Prop({ required: true })
  date: string;

  @Prop({ required: true, enum: ['AM', 'PM'] })
  dropOffPeriod: string;

  @Prop({ required: true })
  dropOffTime: string;

  @Prop({ required: true, enum: ['AM', 'PM'] })
  collectionPeriod: string;

  @Prop({ required: true })
  collectionTime: string;

  // Several days picked on the calendar; `date` and the periods above are
  // then the first day's. Unset = just `date`.
  @Prop({ type: [InvoiceDayCareDaySchema], default: undefined })
  days?: InvoiceDayCareDay[];
}
const InvoiceDayCarePlanSchema = SchemaFactory.createForClass(InvoiceDayCarePlan);

@Schema({ _id: false })
export class InvoiceBoardingPlan {
  @Prop({ type: [MongooseSchema.Types.ObjectId], ref: 'Animal', required: true })
  animals: Types.ObjectId[];

  @Prop({ required: true })
  startDate: string;

  @Prop({ required: true })
  dropOffTime: string;

  @Prop({ required: true })
  endDate: string;

  @Prop({ required: true })
  pickUpTime: string;
}
const InvoiceBoardingPlanSchema = SchemaFactory.createForClass(InvoiceBoardingPlan);

@Schema({ _id: false })
class LineItem {
  @Prop({ required: true })
  description: string;

  @Prop({ required: true, min: 0 })
  quantity: number;

  @Prop({ required: true, min: 0 })
  unitPrice: number;

  @Prop({ min: 0, max: 100, default: 0 })
  discountPercent?: number;

  // The small print under a line on the invoice: which bookings it covers,
  // e.g. "Biscuit · 8 walks: Mon 3, Wed 5 … Nov". Worked out from the
  // bookings linked to the invoice (InvoiceBookingsService.refreshDetails)
  // while it's Draft or Scheduled, then left as sent.
  @Prop()
  details?: string;
}
const LineItemSchema = SchemaFactory.createForClass(LineItem);

// A change to a booking on an invoice that has already gone to the customer
// (sent, overdue or paid). The invoice itself is left as sent; staff choose
// what to do with these from the invoice (Update & resend, Bill the
// difference, or Dismiss), which clears them.
@Schema({ _id: false })
export class InvoiceBookingChange {
  // added: linked after sending; removed: deleted or unlinked; changed: a
  // different product or quantity; moved: the same booking on another day.
  @Prop({ required: true, enum: ['added', 'removed', 'changed', 'moved'] })
  kind: 'added' | 'removed' | 'changed' | 'moved';

  @Prop({ type: MongooseSchema.Types.ObjectId })
  booking?: Types.ObjectId;

  // YYYY-MM-DD: the booking's day now (or, when removed, the day it was).
  @Prop({ required: true })
  date: string;

  // For a move: the day it was on before.
  @Prop()
  fromDate?: string;

  @Prop()
  animals?: string;

  @Prop()
  fromProduct?: string;

  @Prop()
  toProduct?: string;

  @Prop()
  fromQuantity?: number;

  @Prop()
  toQuantity?: number;

  // Rough money effect at the invoice's prices, travel included.
  @Prop({ default: 0 })
  amount: number;

  @Prop({ default: () => new Date() })
  at: Date;
}
const InvoiceBookingChangeSchema = SchemaFactory.createForClass(InvoiceBookingChange);

@Schema({ timestamps: true })
export class Invoice extends Document {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: Customer.name, required: true, index: true })
  customer: Types.ObjectId;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: Booking.name })
  booking?: Types.ObjectId;

  @Prop({ required: true, unique: true })
  invoiceNumber: string;

  @Prop({ type: [LineItemSchema], required: true })
  lineItems: LineItem[];

  @Prop({ required: true, min: 0, default: 0 })
  subtotal: number;

  @Prop({ required: true, min: 0, default: 0 })
  total: number;

  @Prop({ type: String, enum: InvoiceStatus, default: InvoiceStatus.DRAFT })
  status: InvoiceStatus;

  // Copied in from an InvoiceTerm at creation time, not a reference to one --
  // an issued invoice shouldn't retroactively change if the term library
  // entry it was picked from is later edited.
  @Prop()
  paymentTerms?: string;

  @Prop()
  subject?: string;

  @Prop({ required: true })
  issueDate: Date;

  @Prop({ required: true })
  dueDate: Date;

  @Prop()
  paidAt?: Date;

  // Running total of Payment records applied against this invoice -- see
  // InvoicesService.applyPayment()/reversePayment(), called by PaymentsService.
  @Prop({ default: 0 })
  amountPaid?: number;

  // Stamped by GET /invoices/:id/pixel.gif (a 1x1 tracking pixel appended to
  // the sent email body) the first time the customer's mail client loads it --
  // an "opened" signal shown as a separate badge alongside status, not a
  // status value itself, since being opened has no bearing on where an
  // invoice actually sits in its draft/sent/paid/overdue/cancelled lifecycle.
  @Prop()
  openedAt?: Date;

  // When a SCHEDULED invoice is due to be emailed (Schedule Send in the admin
  // app). Cleared once it's sent or the schedule is cancelled.
  @Prop({ index: true })
  scheduledSendAt?: Date;

  @Prop({ type: InvoiceVisitPlanSchema })
  visitPlan?: InvoiceVisitPlan;

  @Prop({ type: InvoiceDayCarePlanSchema })
  dayCarePlan?: InvoiceDayCarePlan;

  @Prop({ type: InvoiceBoardingPlanSchema })
  boardingPlan?: InvoiceBoardingPlan;

  // Every day (YYYY-MM-DD) with a booking on this invoice, for the month
  // schedule printed on the PDF. Kept with the lines' details (see
  // LineItem.details).
  @Prop({ type: [String], default: undefined })
  bookingDates?: string[];

  // Booking changes since the invoice went to the customer -- see
  // InvoiceBookingChange.
  @Prop({ type: [InvoiceBookingChangeSchema], default: [] })
  bookingChanges: InvoiceBookingChange[];

  // Money from booking changes that staff dealt with outside this invoice
  // (billed on a new invoice, or dismissed), so the next change isn't
  // counted twice when comparing the lines with the bookings.
  @Prop({ default: 0 })
  bookingAdjustments?: number;

  // Staff chose "Leave as it is" on the lines-don't-match-the-bookings
  // warning, or settled a sent invoice's changes another way.
  @Prop({ default: false })
  lineCheckDismissed?: boolean;

  // Automatic overdue reminders already emailed, by their day number (2, 4,
  // 7, 10 -- see overdue-reminders.util.ts), so none is ever sent twice.
  // Reminders sent by hand (Overdue Payment) aren't counted here.
  @Prop({ type: [Number], default: [] })
  overdueRemindersSent: number[];

  // Set once the invoice is still unpaid past the last automatic reminder:
  // shown as a "Very Overdue" badge alongside its Overdue status, with no
  // email. Cleared if it stops being overdue (paid, cancelled, due date moved).
  @Prop()
  veryOverdueAt?: Date;
}

export const InvoiceSchema = SchemaFactory.createForClass(Invoice);
