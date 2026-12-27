export type Species = 'dog' | 'cat' | 'other';
export type Sex = 'male' | 'female';
export type TriState = 'yes' | 'no' | 'unsure';
export type LeadMode = 'on_lead' | 'off_lead';
export type NeuteredStatus = 'neutered' | 'spayed' | 'no';

export interface CustomerRecord {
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
  status: 'pending' | 'active' | 'inactive' | 'update_info';
  emergencyContact?: EmergencyContactData;
  emergencyVet?: EmergencyVetData;
  security?: SecurityData;
}

export interface AnimalRecord {
  _id: string;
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
  allergies: AllergyInfo;
  medication: MedicationInfo;
  offLeadConsent?: OffLeadConsentData;
}

export interface EmergencyContactData {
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
}

export interface EmergencyVetAuthorisationData {
  signedName: string;
  signatureImage?: string;
}

export interface EmergencyVetData {
  practiceName: string;
  address1: string;
  address2?: string;
  town: string;
  county?: string;
  postcode: string;
  address?: string;
  telephone: string;
  email?: string;
  authorisation?: EmergencyVetAuthorisationData;
}

// A staff-managed library entry (Settings > Business Info > Vet Practices),
// listed on the Emergency Vet step so a customer can pick their practice
// instead of typing it in -- selecting one just copies these fields into
// EmergencyVetData, it isn't kept as a live reference.
export interface VetPracticeRecord {
  _id: string;
  practiceName: string;
  address1: string;
  address2?: string;
  town: string;
  county?: string;
  postcode: string;
  telephone: string;
  email?: string;
}

export interface SecurityData {
  keysProvided: boolean;
  alarmInstructions?: string;
  furtherInformation?: string;
}

export interface AgreementData {
  signedName: string;
  signatureImage?: string;
  termsAccepted?: boolean;
}

export interface ClientDetails {
  firstName: string;
  surname?: string;
  address1: string;
  address2?: string;
  town: string;
  county?: string;
  postcode: string;
  phoneNumber: string;
  email: string;
}

export interface AllergyInfo {
  status: TriState;
  details?: string;
}

export interface MedicationEntry {
  name: string;
  illnessTreating?: string;
  dosage?: string;
  frequency?: string;
  vetPrescribed: boolean;
  administeredByPawfectPets: boolean;
  additionalInfo?: string;
}

export interface MedicationInfo {
  onMedication: boolean;
  medications?: MedicationEntry[];
  // Legacy, read-only -- superseded by `medications` above, kept only so a
  // pet recorded before this change still shows what was typed.
  details?: string;
}

export interface OffLeadConsentData {
  mode: LeadMode;
  signature?: string;
}

export interface PetDetails {
  key: string; // client-side only, for React list keys
  _id?: string; // set when this is an existing animal being reviewed/edited, not a new one
  species: Species;
  breed: string;
  name: string;
  sex: Sex | '';
  age: string;
  dateOfBirth?: string;
  // A plain boolean, not tri-state like the aggression fields below -- it's
  // shown as a toggle switch, which always renders definitively on or off,
  // so there's no meaningful "unanswered" state to represent or validate.
  vaccinated: boolean;
  vaccineExpiryDate?: string;
  vaccineRecordPhoto?: string;
  photos?: string[];
  colourMarkings?: string;
  microchipNumber?: string;
  insured: boolean | null;
  insurer?: string;
  neuteredStatus?: NeuteredStatus | '';
  lastSeasonEndDate?: string;
  temperamentNotes?: string;
  aggressionToPeople: boolean | null;
  aggressionToPeopleDetails?: string;
  aggressionToOtherAnimals: boolean | null;
  aggressionToOtherAnimalsDetails?: string;
  travelsWellInCar: TriState | '';
  travelsWellInCarDetails?: string;
  chasesLivestock: TriState | '';
  chasesLivestockDetails?: string;
  allergies: AllergyInfo;
  medication: MedicationInfo;
  offLeadConsent?: OffLeadConsentData;
}

// --- Forms (public form-fill page, src/forms/) ---

export interface FieldMapping {
  target: 'customer' | 'animal';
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
  // Already resolved server-side (form-placeholders.util.ts) by the time it
  // reaches this app -- pre-fills the initial answer for text/textarea/
  // number/date, still freely editable by the customer.
  defaultValue?: string;
};

// Read-only, non-interactive block of staff-authored text -- `label` holds
// the displayed text itself.
export type DisplayFormField = FormFieldBase & {
  type: 'display';
  // Set by the admin's "+ New page" button -- a stronger section-divider
  // style here on the live fill form (no real pagination of its own).
  startsNewPage?: boolean;
  // Set by the admin's "+ New section" button -- same divider style as
  // startsNewPage here, but never a page break of its own.
  startsSection?: boolean;
  // Shows the current terms/declaration from Settings > Business Info (the
  // same copy the intake wizard's AgreementStep shows) in place of `label`,
  // which stays as the fallback.
  content?: 'terms' | 'declaration';
};

// A list of medications, rendered with the intake wizard's own
// MedicationEntriesField -- the answer is a MedicationEntry[].
export type MedicationsFormField = FormFieldBase & {
  type: 'medications';
};

// Auto-filled, non-editable -- the answer is the date (or date+time) at the
// moment the customer opens the form.
export type AutoDateFormField = FormFieldBase & {
  type: 'today' | 'datetime';
};

export type FileFormField = FormFieldBase & {
  type: 'file';
  maxFiles?: number;
};

export type ChoiceFormField = FormFieldBase & {
  type: 'choice' | 'multichoice';
  options: string[];
  // Friendlier text to show for a stored option value, e.g. on_lead ->
  // "On Lead". The answer (and any visibleWhen/mapping) still uses the value.
  optionLabels?: Record<string, string>;
};

export type GroupFormField = FormFieldBase & {
  type: 'group';
  repeatable: true;
  minRepeats: number;
  maxRepeats?: number;
  fields: FormField[];
  // Set server-side for a synthesized multi-pet "per pet" group (a form
  // sent for several of a customer's pets at once, merged into one link) --
  // one real pet name per repetition, in order, overriding the default
  // "<label> <N>" heading. Absent for every ordinary group.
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

export interface FormSubmissionPublic {
  _id: string;
  formName: string;
  formDescription?: string;
  fields: FormField[];
  status: 'pending' | 'completed';
  recipientName?: string;
  answers?: Record<string, unknown>;
}

export interface IntakeState {
  customerId: string | null;
  client: ClientDetails;
  emergencyContact: EmergencyContactData;
  emergencyVet: EmergencyVetData;
  petCount: number;
  pets: PetDetails[];
  security: SecurityData;
  agreement: AgreementData;
}

// --- Public invoice/quote view (`/invoices/:id`, `/quotes/:id`) --
// mirrors the equivalent types in admin/src/types.ts, kept in sync by hand
// since these two frontends don't share a package.

export type InvoiceStatus = 'draft' | 'sent' | 'paid' | 'overdue' | 'cancelled';
export type QuoteStatus = 'draft' | 'sent' | 'accepted' | 'declined' | 'expired';

export interface DocCustomerRef {
  _id: string;
  name: string;
  email: string;
  address?: string;
  phoneNumber?: string;
}

export interface DocLineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  discountPercent?: number;
  // The small print under the line: which bookings it covers.
  details?: string;
}

export interface InvoiceRecord {
  _id: string;
  // Every day with a booking on the invoice (YYYY-MM-DD), for the PDF's month
  // schedule.
  bookingDates?: string[];
  customer: DocCustomerRef | string;
  invoiceNumber: string;
  lineItems: DocLineItem[];
  subtotal: number;
  total: number;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  paymentTerms?: string;
  subject?: string;
  paidAt?: string;
  amountPaid?: number;
  // A record carries at most one of the three.
  visitPlan?: DocVisitPlan | null;
  dayCarePlan?: DocDayCarePlan | null;
  boardingPlan?: DocBoardingPlan | null;
}

// The Visits/Day Care/Boarding section saved on a quote (and copied to the
// invoice it converts into) -- rendered as a small schedule table in the
// document's Notes.
export interface DocVisitPlan {
  animals: (string | { _id: string; name: string })[];
  startDate: string;
  endDate: string;
  visitsPerDay: string;
  visitsFirstDay: string;
  visitsLastDay: string;
  visitDuration?: string;
  // Days picked one by one on the calendar (gaps allowed); unset = every day
  // from startDate to endDate.
  days?: { date: string; visits: string; duration: string; pmDuration?: string; visitTime?: string }[];
}

export interface DocDayCarePlan {
  animals: (string | { _id: string; name: string })[];
  date: string;
  dropOffPeriod: string;
  dropOffTime: string;
  collectionPeriod: string;
  collectionTime: string;
  // Several days picked on the calendar; unset = just `date`.
  days?: { date: string; dropOffPeriod: string; collectionPeriod: string }[];
}

export interface DocBoardingPlan {
  animals: (string | { _id: string; name: string })[];
  startDate: string;
  dropOffTime: string;
  endDate: string;
  pickUpTime: string;
}

export interface QuoteRecord {
  _id: string;
  customer?: DocCustomerRef | string;
  manualCustomerName?: string;
  manualCustomerEmail?: string;
  quoteNumber: string;
  lineItems: DocLineItem[];
  subtotal: number;
  total: number;
  status: QuoteStatus;
  issueDate: string;
  validUntil: string;
  paymentTerms?: string;
  subject?: string;
  visitPlan?: DocVisitPlan | null;
  dayCarePlan?: DocDayCarePlan | null;
  boardingPlan?: DocBoardingPlan | null;
}

export interface PublicBusinessInfo {
  name: string;
  address: string;
  town: string;
  postcode: string;
  telephone: string;
  email: string;
  website: string;
  logoImage: string;
  bankName: string;
  sortCode: string;
  accountNumber: string;
  invoiceNotesMessage: string;
  quoteNotesMessage: string;
  invoicePdfTemplate: PdfTemplateElement[];
}

// --- Invoice/Quote PDF template (staff-designed in Settings > Invoices >
// PDF Template) -- same shape as admin/src/types.ts, needed here purely to
// render the same layout when a customer downloads their invoice/quote PDF
// from the public page.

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

// Render-time only, like visitTable: the month of an invoice's bookings.
export interface PdfBookingCalendarElement extends PdfElementBase {
  type: 'bookingCalendar';
  title: string;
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

// --- Public pre-boarding questionnaire (`/pre-boarding/:id`) -- scores and
// auto-fail flags are never sent to the browser.
export interface PreBoardingPublicQuestion {
  id: string;
  section: string;
  text: string;
  type: 'yesno' | 'choice' | 'text';
  required: boolean;
  detailsPrompt?: string;
  showWhen?: { questionId: string; value: string }[];
  options: { value: string; label: string; askDetails: boolean }[];
}

export interface PreBoardingPublic {
  _id: string;
  firstName: string;
  dogCount: number;
  // Only set on older forms where staff entered the names.
  dogNames: string[];
  status: 'pending' | 'completed';
  questions: PreBoardingPublicQuestion[];
}

export interface PreBoardingAnswer {
  value: string;
  details?: string;
}
