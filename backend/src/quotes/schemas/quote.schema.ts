import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema, Types } from 'mongoose';
import { Booking } from '../../bookings/schemas/booking.schema';
import { Customer } from '../../customers/schemas/customer.schema';
import { Invoice } from '../../invoices/schemas/invoice.schema';

export enum QuoteStatus {
  DRAFT = 'draft',
  SENT = 'sent',
  ACCEPTED = 'accepted',
  DECLINED = 'declined',
  EXPIRED = 'expired',
}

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
}
const LineItemSchema = SchemaFactory.createForClass(LineItem);

// One day picked on the admin calendar for a Visits plan: its own visit
// count, length and (single visit only) AM/PM -- unset = any time.
@Schema({ _id: false })
export class QuoteVisitDay {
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
const QuoteVisitDaySchema = SchemaFactory.createForClass(QuoteVisitDay);

// One day picked on the admin calendar for a Day Care plan. The clock times
// stay on the plan (shared by every day); the periods pick Full or Half Day.
@Schema({ _id: false })
export class QuoteDayCareDay {
  @Prop({ required: true })
  date: string;

  @Prop({ required: true, enum: ['AM', 'PM'] })
  dropOffPeriod: string;

  @Prop({ required: true, enum: ['AM', 'PM'] })
  collectionPeriod: string;
}
const QuoteDayCareDaySchema = SchemaFactory.createForClass(QuoteDayCareDay);

// The exact inputs of the quote form's Visits section, mirroring what the
// admin's New Booking modal collects for a Visits booking -- enough to replay
// buildVisitPlan() server-side when the quote is accepted. Dates are plain
// 'YYYY-MM-DD' strings (not Dates) so no timezone can shift the calendar day.
@Schema({ _id: false })
export class QuoteVisitPlan {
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
  @Prop({ type: [QuoteVisitDaySchema], default: undefined })
  days?: QuoteVisitDay[];
}
const QuoteVisitPlanSchema = SchemaFactory.createForClass(QuoteVisitPlan);

// Mirrors the admin's New Booking modal's Day Care fields (a single day,
// same-day drop-off/collection) -- enough to replay dayCareProductFor()
// (admin/src/utils/visitMapping.ts) server-side on acceptance.
@Schema({ _id: false })
export class QuoteDayCarePlan {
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
  @Prop({ type: [QuoteDayCareDaySchema], default: undefined })
  days?: QuoteDayCareDay[];
}
const QuoteDayCarePlanSchema = SchemaFactory.createForClass(QuoteDayCarePlan);

// Mirrors the admin's New Booking modal's Boarding fields (a date range,
// drop-off time on the first day / pick-up time on the last) -- enough to
// replay DayBookingsService.computeBoardingPlan()'s day/product math
// server-side on acceptance (see QuotesService.createBookingsFromBoardingPlan,
// which must be kept in sync with it by hand -- QuotesModule deliberately
// doesn't import DayBookingsModule, same reasoning as visitPlan below).
@Schema({ _id: false })
export class QuoteBoardingPlan {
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
const QuoteBoardingPlanSchema = SchemaFactory.createForClass(QuoteBoardingPlan);

// Mirrors Invoice (../../invoices/schemas/invoice.schema.ts) field-for-field
// except dueDate -> validUntil -- a quote hasn't been billed yet, so "due" has
// no meaning; "valid until" does.
@Schema({ timestamps: true })
export class Quote extends Document {
  // Optional -- absent for a quote raised against a "Manual Customer"
  // (manualCustomerName/manualCustomerEmail below) that isn't a real Customer
  // record yet. QuotesService.update() resolves or creates a real Customer
  // and fills this in the moment the quote is marked accepted.
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: Customer.name, index: true })
  customer?: Types.ObjectId;

  // Set instead of `customer` for a manual/placeholder customer -- kept
  // afterward even once `customer` is filled in on acceptance, as a record
  // of what staff originally typed in.
  @Prop()
  manualCustomerName?: string;

  @Prop()
  manualCustomerEmail?: string;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: Booking.name })
  booking?: Types.ObjectId;

  @Prop({ required: true, unique: true })
  quoteNumber: string;

  @Prop({ type: [LineItemSchema], required: true })
  lineItems: LineItem[];

  @Prop({ required: true, min: 0, default: 0 })
  subtotal: number;

  @Prop({ required: true, min: 0, default: 0 })
  total: number;

  @Prop({ type: String, enum: QuoteStatus, default: QuoteStatus.DRAFT })
  status: QuoteStatus;

  @Prop({ required: true })
  issueDate: Date;

  @Prop({ required: true })
  validUntil: Date;

  // Copied in from an InvoiceTerm at creation time, same as Invoice.paymentTerms.
  @Prop()
  paymentTerms?: string;

  @Prop()
  subject?: string;

  // See Invoice.openedAt (../../invoices/schemas/invoice.schema.ts) -- same
  // tracking-pixel mechanism, GET /quotes/:id/pixel.gif.
  @Prop()
  openedAt?: Date;

  // Set once this quote is accepted (via the public quote page) and
  // converted into a real Invoice -- QuotesService.acceptAndConvert() checks
  // this first so re-accepting an already-accepted quote (e.g. a page
  // refresh, or two tabs) reuses the existing invoice instead of creating a
  // duplicate.
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: Invoice.name })
  invoice?: Types.ObjectId;

  // The Visits section of the admin quote form (animals + date range + visit
  // counts). The form only ever used it to derive line items; it's persisted
  // here too so acceptAndConvert() can create the matching DayBookings on the
  // calendar the moment the quote is accepted.
  @Prop({ type: QuoteVisitPlanSchema })
  visitPlan?: QuoteVisitPlan;

  // Same idea as visitPlan, for the quote form's Day Care / Boarding toggles.
  // A quote carries at most one of visitPlan/dayCarePlan/boardingPlan at a
  // time (the form's three toggles are mutually exclusive).
  @Prop({ type: QuoteDayCarePlanSchema })
  dayCarePlan?: QuoteDayCarePlan;

  @Prop({ type: QuoteBoardingPlanSchema })
  boardingPlan?: QuoteBoardingPlan;
}

export const QuoteSchema = SchemaFactory.createForClass(Quote);
