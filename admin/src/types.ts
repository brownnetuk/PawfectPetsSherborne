export type CustomerStatus = 'pending' | 'active' | 'inactive' | 'update_info';
export type Species = 'dog' | 'cat' | 'other';
export type Sex = 'male' | 'female';
export type TriState = 'yes' | 'no' | 'unsure';
export type LeadMode = 'on_lead' | 'off_lead';
export type NeuteredStatus = 'neutered' | 'spayed' | 'no';
export type ServiceType = 'boarding' | 'daycare' | 'grooming' | 'walking';
export type BookingStatus = 'requested' | 'confirmed' | 'in_progress' | 'completed' | 'cancelled';
export type InvoiceStatus = 'draft' | 'scheduled' | 'sent' | 'paid' | 'overdue' | 'cancelled';
export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'declined' | 'expired';
export type ActivityType = 'note' | 'call' | 'email' | 'task' | 'status_change';

export interface Role {
  id: string;
  name: string;
  permissions: string[];
}

export interface Staff {
  id: string;
  name: string;
  username: string;
  email: string;
  isBreakGlass: boolean;
  locked: boolean;
  role: Role | null;
}

export interface Customer {
  _id: string;
  name: string;
  email: string;
  firstName?: string;
  surname?: string;
  address?: string;
  address1?: string;
  address2?: string;
  town?: string;
  county?: string;
  postcode?: string;
  phoneNumber?: string;
  status: CustomerStatus;
  createdAt: string;
  emergencyContact?: {
    sameAsClient: boolean;
    firstName?: string;
    surname?: string;
    name?: string;
    address1?: string;
    address2?: string;
    town?: string;
    county?: string;
    postcode?: string;
    address?: string;
    phoneNumber?: string;
    email?: string;
  };
  emergencyVet?: {
    practiceName: string;
    address1?: string;
    address2?: string;
    town?: string;
    county?: string;
    postcode?: string;
    address?: string;
    telephone: string;
    email?: string;
    authorisation?: {
      signedName?: string;
      signatureImage?: string;
      signedAt?: string;
    };
    alternativeVetAuthorised?: boolean;
  };
  security?: {
    keysProvided: boolean;
    furtherInformation?: string;
  };
  agreement?: {
    signedName?: string;
    signatureImage?: string;
    signedAt?: string;
    termsVersion?: string;
    termsDocumentDate?: string;
  };
  defaultProduct?: string | null;
  // Travel Chargeable for Visits.
  travelChargeable?: boolean;
  // Travel Chargeable for Walks.
  travelChargeableWalks?: boolean;
  travelProduct?: string | null;
  regularDays?: string[];
  // Customer Defaults > Pricing Override (see utils/customerPricing.ts).
  pricingOverrides?: PricingOverride[];
  // Customer Defaults > Overdue Reminders: true stops the automatic emails.
  overdueRemindersOff?: boolean;
  portalActive?: boolean;
}

export interface PricingOverride {
  product: string;
  price: number;
}

export const WEEKDAYS = [
  'monday',
  'tuesday',
  'wednesday',
  'thursday',
  'friday',
  'saturday',
  'sunday',
] as const;

export interface MedicationEntry {
  name: string;
  illnessTreating?: string;
  dosage?: string;
  frequency?: string;
  vetPrescribed: boolean;
  administeredByPawfectPets: boolean;
  additionalInfo?: string;
}

export interface Animal {
  _id: string;
  customer: string;
  // Set when this pet is "copied" to/from another customer and kept in sync
  // with edits on either side -- populated with just enough to show "Linked
  // to <customer name>" (backend/src/animals/animals.service.ts's
  // LINKED_ANIMAL_POPULATE). Absent entirely for a plain, unlinked pet.
  linkedAnimal?: { _id: string; name: string; customer: { _id: string; name: string } };
  species: Species;
  breed: string;
  name: string;
  sex: Sex;
  age: number;
  dateOfBirth?: string;
  vaccinated: boolean;
  vaccineExpiryDate?: string;
  vaccineRecordPhoto?: string;
  photos?: string[];
  colourMarkings?: string;
  microchipNumber?: string;
  insured?: boolean;
  insurer?: string;
  neuteredStatus?: NeuteredStatus;
  lastSeasonEndDate?: string;
  temperamentNotes?: string;
  aggressionToPeople: boolean;
  aggressionToPeopleDetails?: string;
  aggressionToOtherAnimals?: boolean;
  aggressionToOtherAnimalsDetails?: string;
  travelsWellInCar?: TriState;
  travelsWellInCarDetails?: string;
  chasesLivestock?: TriState;
  chasesLivestockDetails?: string;
  allergies: { status: TriState; details?: string };
  // `details` is legacy (a single free-text field, superseded by `medications`)
  // -- read-only, kept only so an animal recorded before this change still
  // shows what was typed instead of going blank; never written by current code.
  medication: { onMedication: boolean; medications?: MedicationEntry[]; details?: string };
  offLeadConsent?: { mode: LeadMode; signature?: string };
}

export interface CustomerRef {
  _id: string;
  name: string;
  email: string;
  address?: string;
  phoneNumber?: string;
}

export interface Booking {
  _id: string;
  customer: CustomerRef | string;
  animals: Animal[] | string[];
  serviceType: ServiceType;
  startDate: string;
  endDate: string;
  status: BookingStatus;
  notes?: string;
  price?: number;
  createdAt: string;
}

// One dog, one day, one product -- the Bookings calendar's own entity,
// distinct from Booking (a date-range/multi-pet boarding-style stay).
export interface DayBooking {
  _id: string;
  animal: { _id: string; name: string; species: Species } | string;
  // Other pets on the same booking (a multi-pet Visits booking is one row per
  // day, the first pet in `animal`).
  additionalAnimals?: ({ _id: string; name: string; species: Species } | string)[];
  customer: { _id: string; name: string } | string;
  date: string;
  product: { _id: string; name: string; price: number } | string;
  quantity: number;
  invoice?: { _id: string; invoiceNumber: string } | string | null;
  visitTime?: 'AM' | 'PM' | null;
  // Day Care (single-day) and Boarding (first/last day) fields.
  dropOffPeriod?: 'AM' | 'PM' | null;
  dropOffTime?: string | null;
  collectionPeriod?: 'AM' | 'PM' | null;
  collectionTime?: string | null;
  pickUpTime?: string | null;
  // Presence-only boarding pick-up-day row -- shown on the calendar, never billed.
  placeholder?: boolean;
  // Part of a boarding stay (boarding day / attached day care / placeholder) --
  // the calendar colours the whole stay as boarding.
  boardingStay?: boolean;
  // Shared id across every row of one boarding stay (edit/delete as a unit).
  stayId?: string;
  createdAt: string;
}

export interface Appointment {
  _id: string;
  customer: { _id: string; name: string } | string;
  reason: string;
  date: string;
  time: string;
  createdAt: string;
}

export interface LineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  discountPercent?: number;
  // The small print under the line: which bookings it covers. Set by the
  // server from the bookings linked to the invoice.
  details?: string;
}

export interface Invoice {
  _id: string;
  customer: CustomerRef | string;
  booking?: string;
  invoiceNumber: string;
  lineItems: LineItem[];
  subtotal: number;
  total: number;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  paymentTerms?: string;
  subject?: string;
  paidAt?: string;
  openedAt?: string;
  // Set while status is 'scheduled': when Schedule Send will email it.
  scheduledSendAt?: string;
  amountPaid?: number;
  createdAt: string;
  // Copied from the source quote when an accepted quote converts. An
  // invoice carries at most one of the three.
  visitPlan?: QuoteVisitPlan | null;
  dayCarePlan?: QuoteDayCarePlan | null;
  boardingPlan?: QuoteBoardingPlan | null;
  // Every day with a booking on the invoice (YYYY-MM-DD), for the PDF's month
  // schedule.
  bookingDates?: string[];
  // Booking changes since the invoice went to the customer.
  bookingChanges?: InvoiceBookingChange[];
  bookingAdjustments?: number;
  lineCheckDismissed?: boolean;
  // Automatic overdue reminders already sent (2, 4, 7, 10 days overdue).
  overdueRemindersSent?: number[];
  // Still unpaid past the 10-day reminder: shown as a "Very Overdue" badge.
  veryOverdueAt?: string;
}

export interface InvoiceBookingChange {
  kind: 'added' | 'removed' | 'changed' | 'moved';
  booking?: string;
  date: string;
  fromDate?: string;
  animals?: string;
  fromProduct?: string;
  toProduct?: string;
  fromQuantity?: number;
  toQuantity?: number;
  amount: number;
  at: string;
}

// GET /invoices/:id/bookings.
export interface InvoiceBookingsOverview {
  invoice: Invoice;
  bookings: DayBooking[];
  lines: { index: number; kind: 'booking' | 'travel' | 'manual'; bookings: string[] }[];
  check: {
    status: 'ok' | 'mismatch' | 'custom' | 'none';
    problems: {
      description: string;
      onLines: number;
      booked: number;
      // What's charged against what's linked, in a sentence.
      summary?: string;
      // The linked bookings behind the count.
      linked?: string | null;
      // Same-product bookings nearby that aren't linked here.
      notes?: string[];
    }[];
    // Patterns across lines, e.g. a booking changed after invoicing.
    hints?: string[];
    show: boolean;
    canRebuild: boolean;
  };
  suggestions: DayBooking[];
  changes: InvoiceBookingChange[];
  preview: { lineItems: LineItem[]; total: number; difference: number } | null;
}

export interface InvoiceTerm {
  _id: string;
  text: string;
  plusDays?: number | null;
  endOfMonth?: boolean;
  isDefault?: boolean;
  createdAt: string;
}

export interface PaymentMethod {
  _id: string;
  name: string;
  isDefault?: boolean;
  createdAt: string;
}

export type BankAccountType = 'bank' | 'savings' | 'pot';

export interface BankAccount {
  _id: string;
  type: BankAccountType;
  name: string;
  sortCode: string;
  accountNumber: string;
  currentBalance?: number;
  openingBalanceDate?: string;
  openingBalance?: number;
  isDefault?: boolean;
  createdAt: string;
}

export interface BankTransaction {
  date: string;
  description: string;
  amount: number;
  balance: number;
  type: 'payment' | 'other_income' | 'expense' | 'credit_note' | 'bank_transfer';
  /** Statement headline, e.g. "Customer Payment" or an expense's category. */
  label: string;
  /** Subline such as "Customer: Chris West" or "Payee: Morrisons". */
  party?: string;
  reference?: string;
}

export interface BankAccountStatement {
  openingBalance: number;
  closingBalance: number;
  transactions: BankTransaction[];
}

export interface Payment {
  _id: string;
  paymentId: string;
  // null is a defensive case, not an expected one: the backend now blocks
  // deleting an invoice/account that still has payments against it, but
  // older data (or a future gap in that guard) could still leave a populated
  // ref dangling, so this stays nullable rather than assuming it never is.
  invoice: { _id: string; invoiceNumber: string } | string | null;
  date: string;
  amount: number;
  charges?: number;
  paymentMethod?: string;
  account: { _id: string; name: string; type: BankAccountType } | string | null;
  createdAt: string;
}

// Money received that isn't against an invoice (refunds, interest...). Shown
// alongside Payments and credits its account's balance like one.
export interface OtherIncome {
  _id: string;
  date: string;
  receivedFrom: string;
  description?: string;
  amount: number;
  account: { _id: string; name: string; type: BankAccountType } | string | null;
  // The expense this refunds, if recorded from its Refund button.
  expense?: string;
  createdAt: string;
}

export type ProductAvailability = 'weekday' | 'weekend' | 'bank_holiday';

export interface Product {
  _id: string;
  productCode: string;
  name: string;
  description?: string;
  price: number;
  availability?: ProductAvailability | null;
  // Shows on the staff app's Business > Price List (opt-in per product).
  displayInPriceList?: boolean;
  createdAt: string;
}

export interface BankHoliday {
  _id: string;
  name: string;
  date: string;
  createdAt: string;
}

export interface AnnualLeave {
  _id: string;
  name: string;
  startDate: string;
  endDate: string;
  createdAt: string;
}

export interface ExpenseCategoryOption {
  _id: string;
  name: string;
  createdAt: string;
}

export interface VendorOption {
  _id: string;
  name: string;
  createdAt: string;
}

export interface VetPractice {
  _id: string;
  practiceName: string;
  address1: string;
  address2?: string;
  town: string;
  county?: string;
  postcode: string;
  telephone: string;
  email?: string;
  createdAt: string;
}

export interface Expense {
  _id: string;
  // e.g. EXP00001 -- assigned by the backend on creation.
  expenseId?: string;
  date: string;
  category: string;
  payee?: string;
  paymentMethod?: string;
  reference?: string;
  description?: string;
  amount: number;
  account?: { _id: string; name: string; type: BankAccountType } | string;
  receipt?: string;
  // Date-Payee-Amount.ext, e.g. 08-10-2026-Amazon-9.99.pdf. Missing on
  // receipts attached before renaming existed, or from the mobile app.
  receiptName?: string;
  // True once a refund (Other Income linked to this expense) is recorded.
  refunded?: boolean;
  createdAt: string;
}

export interface BankTransfer {
  _id: string;
  date: string;
  reference?: string;
  fromAccount: { _id: string; name: string; type: BankAccountType } | string;
  toAccount: { _id: string; name: string; type: BankAccountType } | string;
  amount: number;
  createdAt: string;
}

export interface CreditNote {
  _id: string;
  creditNoteNumber: string;
  customer: { _id: string; name: string; email: string } | string;
  invoice?: { _id: string; invoiceNumber: string } | string;
  date: string;
  amount: number;
  reason: string;
  account?: { _id: string; name: string; type: BankAccountType } | string;
  createdAt: string;
}

export interface IncomeExpenseMonth {
  month: string; // 'YYYY-MM'
  income: number;
  expenses: number;
  net: number;
}

export interface ExpenseCategoryTotal {
  category: string;
  total: number;
}

// The quote form's Visits section, persisted on the quote so accepting it
// creates the matching bookings server-side (see backend QuoteVisitPlan).
export interface QuoteVisitPlan {
  // Bare ids when saving; populated {_id, name} refs when read back.
  animals: (string | { _id: string; name: string })[];
  startDate: string;
  endDate: string;
  visitsPerDay: '1' | '2';
  visitsFirstDay: '1' | '2';
  visitsLastDay: '1' | '2';
  // Unset on quotes made before visit lengths existed (all 20 minutes).
  visitDuration?: '20' | '30' | '40';
  // Set when the days were picked one by one on the calendar (gaps allowed):
  // these are then the booked days, and startDate/endDate are just the first
  // and last of them. Unset for a plain date range.
  days?: QuoteVisitDay[];
}

// One calendar-picked Visits day. visitTime unset = any time; a 2-visit day
// covers both AM and PM.
export interface QuoteVisitDay {
  date: string; // YYYY-MM-DD
  visits: '1' | '2';
  duration: '20' | '30' | '40';
  // A 2-visit day's PM visit length, when it differs from `duration` (which
  // is then the AM visit). The day then books as two single visits.
  pmDuration?: '20' | '30' | '40';
  visitTime?: 'AM' | 'PM';
}

// One calendar-picked Day Care day. The drop-off/collection clock times are
// shared by every day (on the plan); the AM/PM periods pick Full or Half Day.
export interface QuoteDayCareDay {
  date: string; // YYYY-MM-DD
  dropOffPeriod: 'AM' | 'PM';
  collectionPeriod: 'AM' | 'PM';
}

export interface QuoteDayCarePlan {
  animals: (string | { _id: string; name: string })[];
  date: string;
  dropOffPeriod: 'AM' | 'PM';
  dropOffTime: string;
  collectionPeriod: 'AM' | 'PM';
  collectionTime: string;
  // Set when several days were picked on the calendar; `date` and the
  // periods above are then the first day's.
  days?: QuoteDayCareDay[];
}

export interface QuoteBoardingPlan {
  animals: (string | { _id: string; name: string })[];
  startDate: string;
  dropOffTime: string;
  endDate: string;
  pickUpTime: string;
}

export interface Quote {
  _id: string;
  // Absent for a quote raised against a "Manual Customer" placeholder that
  // isn't a real Customer record yet (see manualCustomerName/Email below) --
  // filled in automatically once the quote is marked accepted.
  customer?: CustomerRef | string;
  manualCustomerName?: string;
  manualCustomerEmail?: string;
  booking?: string;
  quoteNumber: string;
  lineItems: LineItem[];
  subtotal: number;
  total: number;
  status: QuoteStatus;
  issueDate: string;
  validUntil: string;
  paymentTerms?: string;
  subject?: string;
  openedAt?: string;
  createdAt: string;
  visitPlan?: QuoteVisitPlan | null;
  dayCarePlan?: QuoteDayCarePlan | null;
  boardingPlan?: QuoteBoardingPlan | null;
}

// The full set of status labels a BoardingBooking can show -- mirrors
// backend's BOOKING_STATUS_LABELS (boarding-bookings/schemas/boarding-booking.schema.ts).
// Kept in sync by hand, same convention as other cross-app enums in this file.
export const BOOKING_STATUS_LABELS = [
  'Confirmed',
  'Invoice Raised',
  'Invoice Raised - Draft',
  'Invoice Raised - Sent',
  'Deposit Requested',
  'Deposit Paid',
  'Deposit Not Required',
  'Pre Check In Complete',
  'Check In Complete',
  'In Progress',
  'Check Out Complete',
  'Booking Complete',
] as const;
export type BookingStatusLabel = (typeof BOOKING_STATUS_LABELS)[number];

// The new reference-numbered Boarding & Day Care booking entity -- a
// separate collection from Booking above (which mobile still uses), behind
// the Booking quote -> Confirmed -> Invoice raised -> Payment received ->
// Pre-check-in -> Checked in -> In progress -> Checked out -> Invoice paid
// workflow. See backend's boarding-bookings module.
export interface BoardingBooking {
  _id: string;
  reference: string;
  customer: CustomerRef | string;
  animals: ({ _id: string; name: string; species?: string } | string)[];
  type: 'boarding' | 'dayCare';
  startDate: string;
  dropOffTime: string;
  endDate: string;
  pickUpTime: string;
  notes?: string;
  quote?: { _id: string; quoteNumber: string } | string;
  stayId?: string;
  invoice?: Invoice | string;
  paymentRequestType?: 'deposit' | 'full';
  preCheckInSentAt?: string;
  preCheckInSubmission?: string;
  preCheckInCompletedAt?: string;
  confirmationSentAt?: string;
  checkInSubmission?: string;
  checkInAt?: string;
  checkInBy?: string;
  checkOutSubmission?: string;
  checkOutAt?: string;
  checkOutBy?: string;
  // Incident Report form submissions -- see IncidentReportsCard.
  incidentReports?: string[];
  statusOverride?: BookingStatusLabel;
  archived?: boolean;
  createdAt: string;
}

export interface BoardingBookingStage {
  key:
    | 'quote'
    | 'confirmed'
    | 'invoiceRaised'
    | 'paymentReceived'
    | 'preCheckIn'
    | 'checkedIn'
    | 'inProgress'
    | 'checkedOut'
    | 'invoicePaid';
  label: string;
  done: boolean;
  current: boolean;
  sub?: string;
}

// GET /boarding-bookings (list) and GET /boarding-bookings/:id (detail) both
// wrap the raw record with its derived status -- see backend's
// BoardingBookingsService.withStatus().
export interface BoardingBookingWithStatus {
  booking: BoardingBooking;
  invoice: Invoice | null;
  stages: BoardingBookingStage[];
  status: BookingStatusLabel;
}

// Care notes staff log against a Boarding & Day Care booking -- see
// backend's BookingObservation schema.
export const OBSERVATION_CATEGORIES = ['Toilet', 'Play', 'Medication', 'Feed', 'Groom', 'General'] as const;
export type ObservationCategory = (typeof OBSERVATION_CATEGORIES)[number];
export const MAX_OBSERVATION_PHOTOS = 5;

export interface BookingObservation {
  _id: string;
  booking: string;
  observedAt: string;
  category: ObservationCategory;
  description?: string;
  photos: string[];
  observedBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface BoardingWorkflowSettings {
  preCheckInDaysBefore: number;
  preCheckInFormBoarding: string | null;
  preCheckInFormDayCare: string | null;
  checkInFormBoarding: string | null;
  checkInFormDayCare: string | null;
  checkInRequirePhoto: boolean;
  checkInRequireSignature: boolean;
  checkOutFormBoarding: string | null;
  checkOutFormDayCare: string | null;
  checkOutRequireSignature: boolean;
  incidentReportForm: string | null;
  customerRiskAssessmentForm: string | null;
}

export interface CrmActivity {
  _id: string;
  customer: CustomerRef | string;
  type: ActivityType;
  subject: string;
  description?: string;
  dueDate?: string;
  completed: boolean;
  createdBy: string;
  // Base64 data-URL images. Absent in list responses (the backend strips
  // them so lists stay light); fetch the single activity to get them.
  attachments?: string[];
  attachmentCount?: number;
  createdAt: string;
}

// Deliberately separate from CrmActivity above -- that's a manually-authored
// note/call/email/task log (the "Notes" tab); this is an automatic,
// system-generated audit trail (the "Activity" tab) staff never write to.
export type AuditEventType =
  | 'customer_created'
  | 'customer_updated'
  | 'invoice_created'
  | 'invoice_updated'
  | 'invoice_emailed'
  | 'invoice_removed'
  | 'quote_created'
  | 'quote_updated'
  | 'quote_emailed'
  | 'quote_removed'
  | 'payment_received'
  | 'payment_removed'
  | 'animal_created'
  | 'animal_updated'
  | 'animal_removed'
  | 'booking_created'
  | 'booking_updated'
  | 'booking_removed'
  | 'credit_note_issued'
  | 'credit_note_removed'
  | 'form_submitted'
  | 'registration_email_sent'
  | 'email_read'
  | 'invoice_read'
  | 'quote_read'
  | 'deposit_requested'
  | 'overdue_reminder_sent';

export interface AuditLogEntry {
  _id: string;
  customer: string;
  invoice?: string;
  type: AuditEventType;
  title: string;
  description?: string;
  amount?: number;
  actor: string;
  createdAt: string;
  attachmentData?: string;
  attachmentName?: string;
}

export interface IncomeMonth {
  month: string; // 'YYYY-MM'
  total: number;
}

export interface VisitMapping {
  oneVisitWeekdayProduct: string | null;
  oneVisitWeekendProduct: string | null;
  oneVisitBankHolidayProduct: string | null;
  twoVisitWeekdayProduct: string | null;
  twoVisitWeekendProduct: string | null;
  twoVisitBankHolidayProduct: string | null;
  oneVisit30MinWeekdayProduct: string | null;
  oneVisit30MinWeekendProduct: string | null;
  oneVisit30MinBankHolidayProduct: string | null;
  twoVisit30MinWeekdayProduct: string | null;
  twoVisit30MinWeekendProduct: string | null;
  twoVisit30MinBankHolidayProduct: string | null;
  oneVisit40MinWeekdayProduct: string | null;
  oneVisit40MinWeekendProduct: string | null;
  oneVisit40MinBankHolidayProduct: string | null;
  twoVisit40MinWeekdayProduct: string | null;
  twoVisit40MinWeekendProduct: string | null;
  twoVisit40MinBankHolidayProduct: string | null;
  dayCareHalfDayProduct: string | null;
  dayCareFullDayProduct: string | null;
  dayCareSecondDogHalfDayProduct: string | null;
  dayCareSecondDogFullDayProduct: string | null;
  boardingPerDayProduct: string | null;
  boardingSecondDogPerDayProduct: string | null;
  boardingHalfDayProduct: string | null;
  boardingSecondDogHalfDayProduct: string | null;
}

export interface BusinessInfo {
  name: string;
  address: string;
  town: string;
  postcode: string;
  telephone: string;
  email: string;
  website: string;
  logoImage: string;
  termsHtml: string;
  termsFileName: string;
  termsVersion: string;
  termsDocumentDate: string;
  emergencyVetAuthorisationText: string;
  offLeadConsentText: string;
  declarationText: string;
  depositPercentage: number;
  bankName: string;
  sortCode: string;
  accountNumber: string;
  invoiceNotesMessage: string;
  quoteNotesMessage: string;
  priceListInformation: string;
  invoiceNumberTemplate: string;
  invoiceNextNumber: number;
  quoteNumberTemplate: string;
  quoteNextNumber: number;
  paymentNumberTemplate: string;
  paymentNextNumber: number;
  creditNoteNumberTemplate: string;
  creditNoteNextNumber: number;
  bookingRefTemplate: string;
  bookingRefNextNumber: number;
  // Rich HTML (RichTextEditor), shown under "Booking Information" on the
  // Booking Confirmation PDF in place of its default closing message.
  bookingTerms?: string;
  // Rich HTML shown ahead of "Booking details" on the Booking Confirmation PDF.
  bookingInformation?: string;
  invoicePdfTemplate: PdfTemplateElement[];
  trustedIps: string[];
  qrCodeUrl: string;
}

// --- Invoice/Quote PDF template (Settings > Invoices > PDF Template designer) ---

export type PdfVisibility = 'always' | 'paid' | 'unpaid' | 'invoice-only' | 'quote-only';

interface PdfElementBase {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  visibleWhen?: PdfVisibility;
  groupId?: string;
}

export interface PdfTextElement extends PdfElementBase {
  type: 'text';
  content: string;
  fontSize: number;
  fontWeight: 'normal' | 'bold' | 'italic';
  /** 'display' draws in Archivo Black (headings); body text is DM Sans. */
  font?: 'body' | 'display';
  color: string;
  align: 'left' | 'center' | 'right';
  rotation?: number;
}

export interface PdfImageElement extends PdfElementBase {
  type: 'image';
  src: 'logo';
}

export interface PdfLineElement extends PdfElementBase {
  type: 'line';
  strokeColor: string;
  lineWidth: number;
}

export interface PdfRectElement extends PdfElementBase {
  type: 'rect';
  fillColor?: string;
  strokeColor?: string;
  /** Corner radius in points; half the height makes a pill, half the width of a square a circle. */
  radius?: number;
}

export interface PdfQrElement extends PdfElementBase {
  type: 'qrcode';
  content: string;
}

export interface PdfItemTableElement extends PdfElementBase {
  type: 'itemTable';
}

export interface PdfVisitTableElement extends PdfElementBase {
  type: 'visitTable';
  title: string;
  // Set for a day-by-day table (header row); unset = label/value rows.
  columns?: string[];
  rows: string[][];
}

// Render-time only, like visitTable: the month of an invoice's bookings with
// the booked days filled in (see injectBookingCalendar in pdf/invoicePdf.ts).
export interface PdfBookingCalendarElement extends PdfElementBase {
  type: 'bookingCalendar';
  title: string;
  // YYYY-MM.
  month: string;
  days: number[];
  // Drawn in its own shaded card (beside the Summary) with a heading.
  card?: boolean;
}

export type PdfTemplateElement =
  | PdfTextElement
  | PdfImageElement
  | PdfLineElement
  | PdfRectElement
  | PdfQrElement
  | PdfItemTableElement
  | PdfVisitTableElement
  | PdfBookingCalendarElement;

export type PdfElementType = PdfTemplateElement['type'];

export interface EmailSettings {
  tenantId: string;
  clientId: string;
  fromAddress: string;
  fromName: string;
  clientSecretConfigured: boolean;
}

export type EmailTrigger =
  | 'registration'
  | 'update_info'
  | 'add_pet'
  | 'invoice'
  | 'quote'
  | 'payment_received'
  | 'form'
  | 'deposit_request'
  | 'portal_login_code'
  | 'portal_password_reset'
  | 'portal_enabled'
  | 'portal_web_login_code'
  | 'post_registration'
  | 'form_copy'
  | 'booking_confirmation'
  | 'generic'
  | 'pre_boarding'
  | 'payment_overdue';

export interface EmailTemplate {
  trigger: EmailTrigger;
  label?: string;
  name: string;
  subject: string;
  body: string;
}

// --- Messages (staff <-> customer) ---

export interface Message {
  _id: string;
  customer: string;
  sender: 'staff' | 'customer';
  senderName?: string;
  body: string;
  createdAt: string;
}

export interface Conversation {
  customerId: string;
  name: string;
  email: string;
  lastBody: string;
  lastAt: string;
  lastSender: 'staff' | 'customer';
  unread: number;
}

// --- Push Messages (Communications > Push Messages) ---

export interface PushMessageRecipient {
  customer: { _id: string; name: string; email: string } | string;
  status: 'received' | 'not_received';
  reason?: string;
  acknowledgedAt?: string;
}

export interface PushMessage {
  _id: string;
  title: string;
  body: string;
  recipients: PushMessageRecipient[];
  acknowledgementRequired?: boolean;
  sentBy?: { _id: string; name: string } | string;
  createdAt: string;
}

// --- Email Groups (Settings > Email) ---

export interface EmailGroup {
  _id: string;
  name: string;
  customers: { _id: string; name: string; email: string }[];
  createdAt: string;
}

// --- Email Messages (Communications > Email) ---

export interface EmailMessageRecipient {
  customer: { _id: string; name: string; email: string } | string;
  email: string;
  name: string;
  status: 'sent' | 'failed';
  reason?: string;
  openedAt?: string;
}

export interface EmailMessage {
  _id: string;
  subject: string;
  bodyHtml: string;
  recipients: EmailMessageRecipient[];
  sentBy?: { _id: string; name: string } | string;
  createdAt: string;
}

// --- Forms builder (Settings > Forms) ---

export type FieldTarget = 'customer' | 'animal';

export interface FieldMapping {
  target: FieldTarget;
  // Dot-path into the Customer/Animal record -- see admin/src/utils/formFieldCatalog.ts
  // for the catalog of valid paths this can point at.
  path: string;
}

export interface VisibilityCondition {
  fieldId: string;
  equals: string;
}

export interface VisibilityRule {
  mode: 'all' | 'any';
  conditions: VisibilityCondition[];
}

export interface FormFieldBase {
  id: string;
  label: string;
  required: boolean;
  mapping?: FieldMapping;
  visibleWhen?: VisibilityRule;
}

export type SimpleFormField = FormFieldBase & {
  type: 'text' | 'textarea' | 'number' | 'date' | 'time' | 'toggle' | 'signature';
  // {{token}} placeholder support (see FORM_PLACEHOLDERS/formPlaceholders.ts),
  // for text/textarea/number/date only -- pre-fills the customer's initial
  // answer once resolved server-side, still freely editable by them.
  defaultValue?: string;
};

// Read-only, non-interactive block of staff-authored text -- `label` holds
// the displayed text itself. Never mapped, never required.
export type DisplayFormField = FormFieldBase & {
  type: 'display';
  // Set by FormBuilder's "+ New page" button -- forces a literal new PDF
  // page here (formSubmissionPdf.ts) and a stronger section-divider style
  // on the live fill form/preview.
  startsNewPage?: boolean;
  // Opens a new PDF section card here (no page break) and shows the same
  // section-divider style as startsNewPage on the live fill form/preview.
  startsSection?: boolean;
  // The customer's fill form shows the current terms/declaration from
  // Settings > Business Info here instead of `label` (the fallback copy,
  // and what the preview/PDF show).
  content?: 'terms' | 'declaration';
};

// A list of medications (the intake wizard's MedicationEntriesField) --
// the answer is a MedicationEntry[], mapped whole onto medication.medications.
export type MedicationsFormField = FormFieldBase & {
  type: 'medications';
};

// Auto-filled, non-editable -- the answer is the date (or date+time) at the
// moment the customer opens the form. Never required.
export type AutoDateFormField = FormFieldBase & {
  type: 'today' | 'datetime';
};

export type FileFormField = FormFieldBase & {
  type: 'file';
  maxFiles?: number;
};

// `optionsSource` defaults to 'static' (the plain `options` list, editable
// below) when absent. 'customerPets' resolves `options` server-side, at the
// point a specific customer's link is opened, to that customer's own pet
// names -- see backend/src/forms/form-placeholders.util.ts. Only meaningful
// once the submission is tied to a known customer (SendFormModal already
// captures one whenever staff pick an existing customer from the list).
export type ChoiceFormField = FormFieldBase & {
  type: 'choice' | 'multichoice';
  options: string[];
  // Friendlier text to show for a stored option value, e.g. on_lead ->
  // "On Lead". The answer (and any visibleWhen/mapping) still uses the value.
  optionLabels?: Record<string, string>;
  optionsSource?: 'static' | 'customerPets';
};

// Repeatable group -- nested fields map only to target: 'animal'; each
// repetition the customer fills in on the public form creates one Animal.
export type GroupFormField = FormFieldBase & {
  type: 'group';
  repeatable: true;
  minRepeats: number;
  maxRepeats?: number;
  createsAnimal?: boolean;
  fields: FormField[];
  // Set server-side for a synthesized multi-pet "per pet" group (see
  // backend's FormSubmissionsService.create()) -- one real pet name per
  // repetition, in order. Absent for every staff-authored group.
  repetitionLabels?: string[];
};

export type FormField =
  | SimpleFormField
  | FileFormField
  | ChoiceFormField
  | GroupFormField
  | DisplayFormField
  | AutoDateFormField
  | MedicationsFormField;

export interface FormRecord {
  _id: string;
  name: string;
  description?: string;
  customerVisible?: boolean;
  fields: FormField[];
  createdAt: string;
}

export type FormSubmissionStatus = 'pending' | 'completed';

export interface FormSubmissionRecord {
  _id: string;
  form: string;
  formName: string;
  formDescription?: string;
  formFieldsSnapshot: FormField[];
  status: FormSubmissionStatus;
  customer?: CustomerRef | string;
  // Set when this submission was generated for exactly one specific pet.
  animal?: { _id: string; name: string } | string;
  // Set instead of `animal` when this one submission covers several pets at
  // once -- see backend's FormSubmissionsService.create().
  animals?: ({ _id: string; name: string } | string)[];
  recipientEmail: string;
  recipientName?: string;
  answers?: Record<string, unknown>;
  submittedAt?: string;
  createdAt: string;
  // Only on a customer's own list (GET /form-submissions?customer=) -- the
  // boarding booking this is a pre-check-in/check-in/check-out/incident
  // report form for, if any. See backend's FormSubmissionsService.findAll().
  booking?: { _id: string; reference: string };
  // Set on a check-in/check-out staff opened from a booking to fill in --
  // still pending means it was started and not submitted (never emailed).
  bookingStage?: 'checkIn' | 'checkOut';
}

// An Incident Report form submission, with the boarding booking it's linked
// to -- see backend's BookingIncidentReportsService.
export interface IncidentReportBooking {
  _id: string;
  reference: string;
  customerName?: string;
  petNames: string[];
}
export type IncidentReportRecord = FormSubmissionRecord & { booking?: IncidentReportBooking };

// The shape GET /form-submissions/:id/public returns -- {{token}} placeholders
// already resolved, internal mapping/optionsSource stripped. Same as
// frontend/src/types.ts's FormSubmissionPublic, used here by FormFillModal.
export interface FormSubmissionPublic {
  _id: string;
  formName: string;
  formDescription?: string;
  fields: FormField[];
  status: 'pending' | 'completed';
  recipientName?: string;
  answers?: Record<string, unknown>;
}

// --- Checklists (Settings > Boarding, and Boarding & DayCare > Checklists) ---

export type ChecklistCategory = 'boarding' | 'dayCare';

// Which part of the day an auto-assigned checklist covers -- see backend's
// ChecklistTemplate.session.
export type ChecklistSession = 'AM' | 'PM' | 'allDay';

export interface ChecklistTemplate {
  _id: string;
  category: ChecklistCategory;
  name: string;
  completeByTime?: string;
  items: string[];
  autoAssign: boolean;
  session?: ChecklistSession;
  createdAt: string;
}

// name/items/category/completeByTime are a snapshot from the template at the
// moment it was assigned -- see backend's ChecklistAssignment schema comment.
export interface ChecklistAssignment {
  _id: string;
  template: string;
  category: ChecklistCategory;
  name: string;
  completeByTime?: string;
  items: string[];
  date: string;
  completed: boolean[];
  completedBy: (string | null)[];
  notes?: string;
  signatureImage?: string;
  signedBy?: string;
  signedAt?: string;
  createdAt: string;
}

export type EnquiryService = 'dog_walking' | 'pet_visits' | 'boarding' | 'day_care';

export interface Enquiry {
  _id: string;
  name: string;
  email?: string;
  address?: string;
  phone?: string;
  howHeard?: string;
  servicesInterested: EnquiryService[];
  notes?: string;
  createdAt: string;
}

export type ReviewFrequency = 'weekly' | 'monthly' | 'quarterly' | '6-monthly' | 'annually';
export type RiskAssessmentStatus = 'draft' | 'review' | 'live';
export type ResidualRisk = 'low' | 'medium' | 'high';

export interface RiskItem {
  _id: string;
  hazard: string;
  whoAtRisk?: string;
  existingControls: string[];
  furtherActions: string[];
  likelihood: number;
  severity: number;
  residualRisk: ResidualRisk;
  reviewPeriod?: ReviewFrequency;
}

export interface RiskAssessmentAuditEntry {
  action: string;
  changes?: string;
  actor: string;
  at: string;
}

export interface RiskAssessment {
  _id: string;
  raId: string;
  assessmentDate: string;
  name: string;
  regulationReference?: string;
  reviewFrequency?: ReviewFrequency;
  nextReviewDate?: string;
  scope?: string;
  status: RiskAssessmentStatus;
  risks: RiskItem[];
  auditLog: RiskAssessmentAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

// "Import from Word" (Risk Assessments list): what the backend read out of
// an uploaded .docx, shown as an editable preview before it's saved.
// likelihood/severity are null where the document's cell couldn't be read.
export interface ImportedRiskDraft {
  hazard: string;
  whoAtRisk?: string;
  existingControls: string[];
  furtherActions: string[];
  likelihood: number | null;
  severity: number | null;
  residualRisk: ResidualRisk;
  reviewPeriod?: ReviewFrequency;
}

export interface ImportedRiskAssessmentDraft {
  name: string;
  regulationReference?: string;
  reviewFrequency?: ReviewFrequency;
  scope?: string;
  assessmentDate?: string;
  nextReviewDate?: string;
  assessedBy?: string;
  risks: ImportedRiskDraft[];
  warnings: string[];
}

// --- Policies (Boarding & Day Care > Policies) ---

export type PolicyStatus = 'draft' | 'published';

export interface PolicySignOff {
  staff: string;
  staffName: string;
  signedAt?: string;
  signedName?: string;
  reminderSentAt?: string;
}

export interface PolicyVersion {
  _id: string;
  version: number;
  content: string;
  changeSummary?: string;
  publishedAt: string;
  publishedBy: string;
  signOffs: PolicySignOff[];
  // Earlier review rounds of this same version (periodic reviews).
  pastReviews?: { archivedAt: string; signOffs: PolicySignOff[] }[];
}

export interface PolicyAuditEntry {
  action: string;
  changes?: string;
  actor: string;
  at: string;
}

export interface Policy {
  _id: string;
  policyId: string;
  name: string;
  category?: string;
  reference?: string;
  status: PolicyStatus;
  reviewFrequency?: ReviewFrequency;
  nextReviewDate?: string;
  // Set while a periodic review round is open: the review date it covers.
  reviewRoundFor?: string;
  lastReviewedAt?: string;
  versions: PolicyVersion[];
  auditLog: PolicyAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

// --- Staff Training (Staff Training > Training Admin) ---

export type TrainingModuleStatus = 'draft' | 'review' | 'live';
export type ContentBlockType = 'video' | 'reading' | 'pdf';
export type TrainingComplianceStatus = 'compliant' | 'due' | 'overdue' | 'pending';

export interface TrainingContentBlock {
  _id: string;
  order: number;
  type: ContentBlockType;
  title?: string;
  videoUrl?: string;
  readingText?: string;
  pdfFile?: string;
  pdfFileName?: string;
}

export interface TrainingQuestion {
  _id: string;
  text: string;
  options: string[];
  correctIndex: number;
}

export interface TrainingAssignment {
  staff: string;
  staffName: string;
  assignedAt: string;
  dueDate: string;
  lastAttemptAt?: string;
  lastScorePercent?: number;
  lastPassed?: boolean;
  lastCompletedAt?: string;
  nextDueDate?: string;
  reviewDueNotified?: boolean;
}

export interface TrainingAuditEntry {
  action: string;
  changes?: string;
  actor: string;
  at: string;
}

export interface TrainingModule {
  _id: string;
  name: string;
  description?: string;
  status: TrainingModuleStatus;
  contentBlocks: TrainingContentBlock[];
  questionBank: TrainingQuestion[];
  passMarkPercent: number;
  questionsPerAttempt: number;
  reviewFrequency?: ReviewFrequency;
  dueWithinDays: number;
  assignAllStaff: boolean;
  assignments: TrainingAssignment[];
  auditLog: TrainingAuditEntry[];
  createdAt: string;
  updatedAt: string;
}

export interface TrainingComplianceRow {
  moduleId: string;
  moduleName: string;
  staffId: string;
  staffName: string;
  lastScorePercent?: number;
  lastPassed?: boolean;
  lastCompletedAt?: string;
  dueDate: string;
  nextDueDate?: string;
  status: TrainingComplianceStatus;
}

export interface TrainingAttempt {
  _id: string;
  module: string;
  moduleName: string;
  staff: string;
  staffName: string;
  status: 'in-progress' | 'submitted';
  passMarkPercent: number;
  questionsAsked: { questionId: string; text: string; options: string[] }[];
  answers?: number[];
  scorePercent?: number;
  passed?: boolean;
  startedAt: string;
  submittedAt?: string;
}

// My Training (self-service) shapes -- deliberately narrower than
// TrainingModule/TrainingAssignment: never carries questionBank/correctIndex.
export interface MyTrainingModule {
  _id: string;
  name: string;
  description?: string;
  contentBlocks: TrainingContentBlock[];
  passMarkPercent: number;
  questionsPerAttempt: number;
}

export interface MyTrainingListEntry {
  module: MyTrainingModule;
  assignment: TrainingAssignment;
  status: TrainingComplianceStatus;
}

export interface StartAttemptResult {
  attemptId: string;
  passMarkPercent: number;
  questions: { questionId: string; text: string; options: string[] }[];
}

export interface SubmitAttemptResult {
  scorePercent: number;
  passed: boolean;
  passMarkPercent: number;
  review: { text: string; options: string[]; correctIndex: number; selectedIndex: number }[];
}

// --- pre-boarding (mirrors backend/src/pre-boarding/pre-boarding.types.ts) ---
export type PreBoardingQuestionType = 'yesno' | 'choice' | 'text';

export interface PreBoardingOption {
  value: string;
  label: string;
  score: number;
  askDetails: boolean;
  autoFail: boolean;
}

export interface PreBoardingCondition {
  questionId: string;
  value: string;
}

export interface PreBoardingQuestion {
  id: string;
  section: string;
  text: string;
  type: PreBoardingQuestionType;
  options: PreBoardingOption[];
  detailsPrompt?: string;
  required: boolean;
  active: boolean;
  showWhen?: PreBoardingCondition[];
}

export interface PreBoardingSettings {
  maxScore: number;
  questions: PreBoardingQuestion[];
}

export interface PreBoardingAnswer {
  value: string;
  details?: string;
}

export interface PreBoardingDogResult {
  dogName: string;
  score: number;
  autoFailed: boolean;
  flags: { question: string; answer: string; score: number; autoFail: boolean; details?: string }[];
  suitable: boolean;
}

export interface PreBoardingFormRecord {
  _id: string;
  firstName: string;
  surname?: string;
  email: string;
  dogCount?: number;
  // Typed by the owner, so empty until the form comes back.
  dogNames: string[];
  status: 'pending' | 'completed';
  maxScore: number;
  questionsSnapshot?: PreBoardingQuestion[];
  answers?: Record<string, PreBoardingAnswer>[];
  results?: PreBoardingDogResult[];
  suitable?: boolean;
  lastEmailedAt?: string;
  submittedAt?: string;
  createdAt: string;
}
