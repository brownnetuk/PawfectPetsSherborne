import { jsPDF } from 'jspdf';
import QRCode from 'qrcode';
import {
  ARCHIVO_BLACK_TTF,
  DM_SANS_BOLD_TTF,
  DM_SANS_ITALIC_TTF,
  DM_SANS_REGULAR_TTF,
} from './fonts';
import { INVOICE_LOGO_DATA_URL } from './logo';

// Server-side port of admin/src/pdf/invoicePdf.ts (renders both invoices and
// quotes). Kept deliberately close to that file -- and to frontend/src/pdf/
// invoicePdf.ts, all three in sync by hand -- so the PDF the mobile app
// downloads is the same document the web apps produce from the staff-designed
// template (BusinessInfo.invoicePdfTemplate) or the shared default layout
// below. The only intentional difference is logo loading: instead of
// fetching a bundled browser asset, the same logo.png is embedded as a
// base64 data URL.

export const PAGE_WIDTH = 595.28; // A4, points
export const PAGE_HEIGHT = 841.89;
const TOP_MARGIN = 40;
const BOTTOM_MARGIN = 40;

// Brand palette and type from the booking confirmation PDF (the Pawfect Pets
// social posts): a bold blue ground, yellow highlights, a pink call-out band
// and cream cards, with Archivo Black display headings over DM Sans body
// text. Kept in sync by hand with admin/src/pdf/brandPdf.ts.
const BLUE = '#0072b5';
const YELLOW = '#fdf101';
const PINK = '#d7385e';
const CREAM = '#fbf7ee';
const INK = '#1d2a33';
const MUTED = '#5f6f7a';
const BORDER = '#d9e6ef';
const DISPLAY = 'ArchivoBlack';
const BODY = 'DMSans';

// Templates saved before the restyle carry the old green/orange palette;
// map those colours onto their brand equivalents so a customised layout
// still comes out in the booking confirmation's look.
const LEGACY_COLOURS: Record<string, string> = {
  '#1f3b2c': BLUE,
  '#232c26': INK,
  '#6f7d72': MUTED,
  '#e3e8de': BORDER,
  '#f3f6ee': CREAM,
  '#c85a4a': PINK,
  '#e8963c': PINK,
};

function registerBrandFonts(doc: jsPDF) {
  const files: [string, string, string, string][] = [
    ['ArchivoBlack-Regular.ttf', DISPLAY, 'normal', ARCHIVO_BLACK_TTF],
    ['DMSans-Regular.ttf', BODY, 'normal', DM_SANS_REGULAR_TTF],
    ['DMSans-Bold.ttf', BODY, 'bold', DM_SANS_BOLD_TTF],
    ['DMSans-Italic.ttf', BODY, 'italic', DM_SANS_ITALIC_TTF],
  ];
  for (const [file, family, style, data] of files) {
    doc.addFileToVFS(file, data);
    doc.addFont(file, family, style);
  }
}

/** Sets a brand font, falling back to Helvetica if the brand fonts weren't embedded. */
function setPdfFont(
  doc: jsPDF,
  family: 'display' | 'body',
  style: 'normal' | 'bold' | 'italic' = 'normal',
) {
  if (BODY in doc.getFontList()) {
    doc.setFont(
      family === 'display' ? DISPLAY : BODY,
      family === 'display' ? 'normal' : style,
    );
  } else {
    doc.setFont('helvetica', family === 'display' ? 'bold' : style);
  }
}

// --- template element shapes (mirror admin/src/types.ts) ---
type PdfVisibility =
  'always' | 'paid' | 'unpaid' | 'invoice-only' | 'quote-only';
interface PdfElementBase {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  visibleWhen?: PdfVisibility;
}
interface PdfTextElement extends PdfElementBase {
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
interface PdfImageElement extends PdfElementBase {
  type: 'image';
  src: 'logo';
}
interface PdfLineElement extends PdfElementBase {
  type: 'line';
  strokeColor: string;
  lineWidth: number;
}
interface PdfRectElement extends PdfElementBase {
  type: 'rect';
  fillColor?: string;
  strokeColor?: string;
  /** Corner radius in points; half the height makes a pill, half the width of a square a circle. */
  radius?: number;
}
interface PdfQrElement extends PdfElementBase {
  type: 'qrcode';
  content: string;
}
interface PdfItemTableElement extends PdfElementBase {
  type: 'itemTable';
}
interface PdfVisitTableElement extends PdfElementBase {
  type: 'visitTable';
  title: string;
  // Set for a day-by-day table (header row); unset = label/value rows.
  columns?: string[];
  rows: string[][];
}
interface PdfBookingCalendarElement extends PdfElementBase {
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

// --- data shapes the renderer reads (JSON-serialized invoice + business) ---
export interface PdfLineItem {
  description: string;
  quantity: number;
  unitPrice: number;
  discountPercent?: number;
  details?: string;
}
export type PdfKind = 'invoice' | 'quote';
export interface PdfInvoice {
  invoiceNumber?: string;
  quoteNumber?: string;
  issueDate: string;
  dueDate?: string;
  validUntil?: string;
  paymentTerms?: string;
  subject?: string;
  status: string;
  subtotal: number;
  total: number;
  amountPaid?: number;
  customer:
    | string
    | { name?: string; address?: string; email?: string; phoneNumber?: string }
    | null;
  manualCustomerName?: string;
  manualCustomerEmail?: string;
  lineItems: PdfLineItem[];
  // Every day with a booking on the invoice (YYYY-MM-DD).
  bookingDates?: string[];
  // A quote/invoice carries at most one of these three -- present on quotes
  // with a Visits/Day Care/Boarding section and on invoices converted from
  // them -- rendered as a small schedule table inside the {{notes}} block.
  visitPlan?: {
    animals?: (string | { name?: string })[];
    startDate: string;
    endDate: string;
    visitsPerDay: string;
    visitsFirstDay: string;
    visitsLastDay: string;
    visitDuration?: string;
    days?: {
      date: string;
      visits: string;
      duration: string;
      pmDuration?: string;
      visitTime?: string;
    }[];
  };
  dayCarePlan?: {
    animals?: (string | { name?: string })[];
    date: string;
    dropOffPeriod: string;
    dropOffTime: string;
    collectionPeriod: string;
    collectionTime: string;
    days?: { date: string; dropOffPeriod: string; collectionPeriod: string }[];
  };
  boardingPlan?: {
    animals?: (string | { name?: string })[];
    startDate: string;
    dropOffTime: string;
    endDate: string;
    pickUpTime: string;
  };
}

function scheduleAnimalNames(animals?: (string | { name?: string })[]): string {
  return (animals ?? [])
    .map((a) => (typeof a === 'string' ? null : a?.name))
    .filter((n): n is string => !!n)
    .join(', ');
}
function ukDate(s: string): string {
  return s.slice(0, 10).split('-').reverse().join('/');
}

const SCHEDULE_WEEKDAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
function scheduleDate(ymd: string): string {
  const [y, m, d] = ymd.slice(0, 10).split('-').map(Number);
  return `${SCHEDULE_WEEKDAYS[new Date(y, m - 1, d).getDay()]} ${ukDate(ymd)}`;
}
function scheduleKey(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

type ScheduleVisitDay = {
  date: string;
  visits: string;
  duration: string;
  pmDuration?: string;
  visitTime?: string;
};

// The days a Visits plan books: its calendar-picked days, or every day of its
// date range -- the first/last day with their own visit count and PM arrival /
// AM departure, the same defaults accepting the quote books.
function scheduleVisitDays(plan: {
  startDate: string;
  endDate: string;
  visitsPerDay: string;
  visitsFirstDay: string;
  visitsLastDay: string;
  visitDuration?: string;
  days?: ScheduleVisitDay[];
}): ScheduleVisitDay[] {
  if (plan.days && plan.days.length > 0)
    return [...plan.days].sort((a, b) => a.date.localeCompare(b.date));
  const [sy, sm, sd] = plan.startDate.slice(0, 10).split('-').map(Number);
  const [ey, em, ed] = plan.endDate.slice(0, 10).split('-').map(Number);
  const end = new Date(ey, em - 1, ed);
  const days: ScheduleVisitDay[] = [];
  for (
    let d = new Date(sy, sm - 1, sd);
    d <= end && days.length < 366;
    d.setDate(d.getDate() + 1)
  ) {
    days.push({
      date: scheduleKey(d),
      visits: plan.visitsPerDay,
      duration: plan.visitDuration ?? '20',
    });
  }
  if (days.length === 0) return days;
  const first = days[0];
  const last = days[days.length - 1];
  first.visits = plan.visitsFirstDay;
  if (first.visits === '1') first.visitTime = 'PM';
  if (last !== first) {
    last.visits = plan.visitsLastDay;
    if (last.visits === '1') last.visitTime = 'AM';
  }
  return days;
}

// The Visits/Day Care/Boarding schedule for a quote (and the invoices
// converted from them). Visits and Day Care are a day-by-day table (Date /
// Time / Visits, or Date / Drop off / Collection) drawn under the notes;
// Boarding stays a compact label/value block. A record carries at most one of
// the three. The HTML views render the same rows (ScheduleTable /
// DocumentView).
function scheduleFor(
  record: PdfInvoice,
): { title: string; columns?: string[]; rows: string[][] } | null {
  if (record.visitPlan) {
    const plan = record.visitPlan;
    const names = scheduleAnimalNames(plan.animals);
    const rows = scheduleVisitDays(plan).map((day) => [
      scheduleDate(day.date),
      day.visits === '2' ? 'AM & PM' : day.visitTime || 'Any time',
      day.visits === '2' && day.pmDuration && day.pmDuration !== day.duration
        ? `2 visits (AM ${day.duration} mins, PM ${day.pmDuration} mins)`
        : `${day.visits} ${day.visits === '1' ? 'visit' : 'visits'} (${day.duration} mins)`,
    ]);
    return {
      title: names ? `Visit Schedule (${names})` : 'Visit Schedule',
      columns: ['Date', 'Time', 'Visits'],
      rows,
    };
  }
  if (record.dayCarePlan) {
    const plan = record.dayCarePlan;
    const names = scheduleAnimalNames(plan.animals);
    const days =
      plan.days && plan.days.length > 0
        ? [...plan.days].sort((a, b) => a.date.localeCompare(b.date))
        : [
            {
              date: plan.date,
              dropOffPeriod: plan.dropOffPeriod,
              collectionPeriod: plan.collectionPeriod,
            },
          ];
    const rows = days.map((day) => [
      scheduleDate(day.date),
      `${day.dropOffPeriod} (${plan.dropOffTime})`,
      `${day.collectionPeriod} (${plan.collectionTime})`,
    ]);
    return {
      title: names ? `Day Care Schedule (${names})` : 'Day Care Schedule',
      columns: ['Date', 'Drop off', 'Collection'],
      rows,
    };
  }
  if (record.boardingPlan) {
    const plan = record.boardingPlan;
    const rows: string[][] = [
      ['Dates', `${ukDate(plan.startDate)} - ${ukDate(plan.endDate)}`],
      ['Drop off', plan.dropOffTime],
      ['Pick up', plan.pickUpTime],
    ];
    const names = scheduleAnimalNames(plan.animals);
    if (names) rows.push(['Pets', names]);
    return { title: 'Boarding Schedule', rows };
  }
  return null;
}

export function scheduleText(record: PdfInvoice): string {
  const schedule = scheduleFor(record);
  // Day-by-day tables are drawn as their own element instead (see
  // injectVisitSchedule), never squeezed into the notes text.
  if (!schedule || schedule.columns) return '';
  return [
    schedule.title,
    ...schedule.rows.map(([label, value]) => `${label} :   ${value}`),
  ].join('\n');
}
export interface PdfBusinessInfo {
  name?: string;
  address?: string;
  town?: string;
  postcode?: string;
  telephone?: string;
  email?: string;
  website?: string;
  bankName?: string;
  sortCode?: string;
  accountNumber?: string;
  invoiceNotesMessage?: string;
  quoteNotesMessage?: string;
  invoicePdfTemplate?: unknown[];
}

function hexToRgb(hex: string): [number, number, number] {
  const mapped = LEGACY_COLOURS[hex.toLowerCase()] ?? hex;
  const clean = mapped.replace('#', '');
  const n = parseInt(
    clean.length === 3 ? clean.replace(/(.)/g, '$1$1') : clean,
    16,
  );
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}

function formatUkDateFromIso(iso: string | undefined): string {
  if (!iso) return '';
  const [y, m, d] = iso.slice(0, 10).split('-');
  return `${d}/${m}/${y}`;
}

function money(n: number): string {
  return n.toFixed(2);
}

function buildPdfVars(
  record: PdfInvoice,
  businessInfo: PdfBusinessInfo,
  kind: PdfKind,
): Record<string, string> {
  const amountPaid = record.amountPaid ?? 0;
  const balanceDue = record.total - amountPaid;
  const customer =
    record.customer && typeof record.customer !== 'string'
      ? record.customer
      : null;
  return {
    invoiceNumber:
      (kind === 'invoice' ? record.invoiceNumber : record.quoteNumber) ?? '',
    invoiceDate: formatUkDateFromIso(record.issueDate),
    dueDate: formatUkDateFromIso(
      kind === 'invoice' ? record.dueDate : record.validUntil,
    ),
    terms: record.paymentTerms ?? '',
    // Kind-aware labels -- mirrors admin/frontend's invoicePdf.ts (kept in
    // sync by hand across all three) so the same template's static text
    // reads correctly for both invoices and quotes instead of hardcoding
    // "Invoice" wording.
    docTypeLabel: kind === 'invoice' ? 'Invoice' : 'Quote',
    docNumberLabel: kind === 'invoice' ? 'Invoice#' : 'Quote#',
    docToLabel: kind === 'invoice' ? 'Invoice To:' : 'Quote To:',
    docDateLabel: kind === 'invoice' ? 'Invoice Date :' : 'Quote Date :',
    dueDateLabel: kind === 'invoice' ? 'Due Date :' : 'Valid Until :',
    customerName:
      customer?.name ??
      record.manualCustomerName ??
      (typeof record.customer === 'string'
        ? record.customer
        : '(deleted customer)'),
    customerAddress: customer?.address ?? '',
    customerEmail: customer?.email ?? record.manualCustomerEmail ?? '',
    customerPhone: customer?.phoneNumber ?? '',
    subtotal: money(record.subtotal),
    total: money(record.total),
    amountPaid: money(amountPaid),
    balanceDue: money(balanceDue),
    subject: record.subject ?? '',
    notes: [
      (kind === 'invoice'
        ? businessInfo.invoiceNotesMessage
        : businessInfo.quoteNotesMessage) || 'Thanks for your business.',
      scheduleText(record),
    ]
      .filter(Boolean)
      .join('\n\n'),
    businessName: businessInfo.name ?? '',
    businessAddress: businessInfo.address ?? '',
    businessTown: businessInfo.town ?? '',
    businessPostcode: businessInfo.postcode ?? '',
    businessTelephone: businessInfo.telephone ?? '',
    businessEmail: businessInfo.email ?? '',
    businessWebsite: businessInfo.website ?? '',
    bankName: businessInfo.bankName ?? '',
    sortCode: businessInfo.sortCode ?? '',
    accountNumber: businessInfo.accountNumber ?? '',
    status: record.status,
  };
}

function substitute(content: string, vars: Record<string, string>): string {
  return content.replace(/\{\{(\w+)\}\}/g, (m, key: string) => vars[key] ?? m);
}

// Belt-and-braces for quote exports: even if the saved template predates quote
// support (literal "Invoice" wording, un-flagged Balance Due / Payment Made
// rows), a quote should never show invoice-only money or invoice wording.
function isInvoiceOnlyMoneyEl(el: PdfTemplateElement): boolean {
  if (el.type !== 'text' && el.type !== 'qrcode') return false;
  return /\{\{\s*(balanceDue|amountPaid)\s*\}\}/.test(el.content);
}
function quotifyWording(s: string): string {
  return s
    .replace(/Invoice date/g, 'Quote date')
    .replace(/Due date/g, 'Valid until')
    .replace(/Invoice Date/gi, 'Quote Date')
    .replace(/Due Date/gi, 'Valid Until')
    .replace(/Invoice#/gi, 'Quote#')
    .replace(/\bInvoices\b/g, 'Quotes')
    .replace(/\bInvoice\b/g, 'Quote');
}
function prepareForKind(
  template: PdfTemplateElement[],
  kind: PdfKind,
): PdfTemplateElement[] {
  if (kind !== 'quote') return template;
  return template
    .filter((el) => !isInvoiceOnlyMoneyEl(el))
    .map((el) =>
      el.type === 'text' ? { ...el, content: quotifyWording(el.content) } : el,
    );
}

function isVisible(
  el: PdfTemplateElement,
  isPaid: boolean,
  kind: PdfKind,
): boolean {
  if (!el.visibleWhen || el.visibleWhen === 'always') return true;
  if (el.visibleWhen === 'invoice-only') return kind === 'invoice';
  if (el.visibleWhen === 'quote-only') return kind === 'quote';
  return el.visibleWhen === 'paid' ? isPaid : !isPaid;
}

const TABLE_COLUMNS = [
  { key: 'no', label: '#', ratio: 0.06, align: 'left' as const },
  {
    key: 'desc',
    label: 'Item & Description',
    ratio: 0.46,
    align: 'left' as const,
  },
  { key: 'qty', label: 'Qty', ratio: 0.12, align: 'right' as const },
  { key: 'price', label: 'Unit Price', ratio: 0.16, align: 'right' as const },
  { key: 'total', label: 'Line Total', ratio: 0.2, align: 'right' as const },
];
const TABLE_HEADER_HEIGHT = 24;
const TABLE_ROW_PADDING = 10;

interface MeasuredRow {
  lines: string[];
  // The line's small print (which bookings it covers), wrapped.
  details: string[];
  height: number;
  item: PdfLineItem;
  index: number;
}

function measureTableRows(
  doc: jsPDF,
  lineItems: PdfLineItem[],
  width: number,
): MeasuredRow[] {
  const descWidth = width * TABLE_COLUMNS[1].ratio - 10;
  setPdfFont(doc, 'body', 'bold');
  doc.setFontSize(9.5);
  return lineItems.map((item, index) => {
    const lines = doc.splitTextToSize(item.description, descWidth) as string[];
    const details = measureDetails(doc, item.details, descWidth);
    return {
      lines,
      details,
      height:
        Math.max(lines.length * 12, 12) +
        details.length * DETAILS_LINE_H +
        TABLE_ROW_PADDING,
      item,
      index,
    };
  });
}

// A rounded blue header bar with small cream capitals, like the booking
// confirmation's header band.
function drawTableHeader(doc: jsPDF, x: number, y: number, width: number) {
  doc.setFillColor(...hexToRgb(BLUE));
  doc.roundedRect(x, y, width, TABLE_HEADER_HEIGHT, 7, 7, 'F');
  setPdfFont(doc, 'body', 'bold');
  doc.setFontSize(7.5);
  doc.setTextColor(...hexToRgb(CREAM));
  let cx = x;
  for (const col of TABLE_COLUMNS) {
    const colWidth = width * col.ratio;
    const tx = col.align === 'right' ? cx + colWidth - 8 : cx + 8;
    doc.text(col.label.toUpperCase(), tx, y + TABLE_HEADER_HEIGHT / 2 + 2.5, {
      align: col.align,
      charSpace: 0.6,
    });
    cx += colWidth;
  }
  doc.setTextColor(...hexToRgb(INK));
}

function drawTableRow(
  doc: jsPDF,
  x: number,
  y: number,
  width: number,
  row: MeasuredRow,
) {
  let cx = x;
  const rowMid = y + row.height / 2;
  for (const col of TABLE_COLUMNS) {
    const colWidth = width * col.ratio;
    const tx = col.align === 'right' ? cx + colWidth - 8 : cx + 8;
    setPdfFont(
      doc,
      'body',
      col.key === 'desc' || col.key === 'total' ? 'bold' : 'normal',
    );
    doc.setFontSize(9.5);
    doc.setTextColor(...hexToRgb(col.key === 'no' ? MUTED : INK));
    if (col.key === 'no') {
      doc.text(String(row.index + 1), tx, rowMid + 3, { align: col.align });
    } else if (col.key === 'desc') {
      row.lines.forEach((line, i) =>
        doc.text(line, tx, y + TABLE_ROW_PADDING / 2 + 10 + i * 12, {
          align: col.align,
        }),
      );
      drawDetails(
        doc,
        row.details,
        tx,
        y + TABLE_ROW_PADDING / 2 + 10 + row.lines.length * 12,
      );
    } else if (col.key === 'qty') {
      doc.text(row.item.quantity.toFixed(2), tx, rowMid + 3, {
        align: col.align,
      });
    } else if (col.key === 'price') {
      doc.text(`£${money(row.item.unitPrice)}`, tx, rowMid + 3, {
        align: col.align,
      });
    } else {
      const lineTotal =
        row.item.quantity *
        row.item.unitPrice *
        (1 - (row.item.discountPercent ?? 0) / 100);
      doc.text(`£${money(lineTotal)}`, tx, rowMid + 3, { align: col.align });
    }
    cx += colWidth;
  }
  doc.setDrawColor(...hexToRgb(BORDER));
  doc.setLineWidth(0.75);
  doc.line(x + 4, y + row.height, x + width - 4, y + row.height);
}

function drawItemTable(
  doc: jsPDF,
  el: PdfItemTableElement,
  lineItems: PdfLineItem[],
): { endY: number; endPage: number } {
  const rows = measureTableRows(doc, lineItems, el.width);
  let y = el.y;
  let page = doc.getCurrentPageInfo().pageNumber;
  drawTableHeader(doc, el.x, y, el.width);
  y += TABLE_HEADER_HEIGHT;
  for (const row of rows) {
    if (y + row.height > PAGE_HEIGHT - BOTTOM_MARGIN) {
      doc.addPage();
      page += 1;
      y = TOP_MARGIN;
      drawTableHeader(doc, el.x, y, el.width);
      y += TABLE_HEADER_HEIGHT;
    }
    drawTableRow(doc, el.x, y, el.width, row);
    y += row.height;
  }
  return { endY: y, endPage: page };
}

function drawText(
  doc: jsPDF,
  el: Extract<PdfTemplateElement, { type: 'text' }>,
  vars: Record<string, string>,
) {
  const text = substitute(el.content, vars);
  setPdfFont(doc, el.font === 'display' ? 'display' : 'body', el.fontWeight);
  doc.setFontSize(el.fontSize);
  doc.setTextColor(...hexToRgb(el.color));
  const lineHeight = el.fontSize * 1.25;
  const rawLines = text.split('\n');
  const wrapped = rawLines.flatMap(
    (line) => doc.splitTextToSize(line, el.width) as string[],
  );
  const tx =
    el.align === 'center'
      ? el.x + el.width / 2
      : el.align === 'right'
        ? el.x + el.width
        : el.x;
  wrapped.forEach((line, i) => {
    const opts: { align: 'left' | 'center' | 'right'; angle?: number } = {
      align: el.align,
    };
    if (el.rotation) opts.angle = el.rotation;
    doc.text(line, tx, el.y + el.fontSize + i * lineHeight, opts);
  });
  doc.setTextColor(...hexToRgb(INK));
}

function drawLine(
  doc: jsPDF,
  el: Extract<PdfTemplateElement, { type: 'line' }>,
) {
  doc.setDrawColor(...hexToRgb(el.strokeColor));
  doc.setLineWidth(el.lineWidth);
  doc.line(el.x, el.y, el.x + el.width, el.y + el.height);
  doc.setLineWidth(1);
}

function drawRect(
  doc: jsPDF,
  el: Extract<PdfTemplateElement, { type: 'rect' }>,
) {
  const hasFill = !!el.fillColor;
  const hasStroke = !!el.strokeColor;
  if (hasFill) doc.setFillColor(...hexToRgb(el.fillColor!));
  if (hasStroke) doc.setDrawColor(...hexToRgb(el.strokeColor!));
  const style = hasFill && hasStroke ? 'FD' : hasFill ? 'F' : 'S';
  const r = Math.min(el.radius ?? 0, el.width / 2, el.height / 2);
  if (r > 0) doc.roundedRect(el.x, el.y, el.width, el.height, r, r, style);
  else doc.rect(el.x, el.y, el.width, el.height, style);
}

function drawImage(
  doc: jsPDF,
  el: Extract<PdfTemplateElement, { type: 'image' }>,
  logo: string | null,
) {
  if (!logo) return;
  try {
    doc.addImage(logo, 'PNG', el.x, el.y, el.width, el.height);
  } catch {
    // malformed/missing logo data -- skip rather than fail the whole PDF
  }
}

async function qrDataUrl(text: string): Promise<string | null> {
  try {
    return await QRCode.toDataURL(text || ' ', { margin: 0 });
  } catch {
    return null;
  }
}

function drawQr(
  doc: jsPDF,
  el: Extract<PdfTemplateElement, { type: 'qrcode' }>,
  dataUrl: string | null,
) {
  if (!dataUrl) return;
  try {
    doc.addImage(dataUrl, 'PNG', el.x, el.y, el.width, el.height);
  } catch {
    // ignore
  }
}

/**
 * True for a template saved before the restyle: it has none of the new
 * layout's header band and still uses the old green palette. Those are
 * superseded by the branded default below, so every invoice and quote comes
 * out in the restyled look.
 */
export function isPreRestyleTemplate(template: PdfTemplateElement[]): boolean {
  if (template.some((el) => el.id === 'header-band')) return false;
  return template.some((el) => {
    const colours = [
      el.type === 'text' ? el.color : undefined,
      el.type === 'line' ? el.strokeColor : undefined,
      el.type === 'rect' ? el.fillColor : undefined,
      el.type === 'rect' ? el.strokeColor : undefined,
    ];
    return colours.some((c) => !!c && c.toLowerCase() in LEGACY_COLOURS);
  });
}

export const DEFAULT_INVOICE_TEMPLATE: PdfTemplateElement[] = [
  // Header band: logo in a white circle, title in cream, number in a yellow pill.
  {
    id: 'header-band',
    type: 'rect',
    x: 40,
    y: 40,
    width: 515,
    height: 80,
    fillColor: BLUE,
    radius: 10,
  },
  {
    id: 'logo-badge',
    type: 'rect',
    x: 56,
    y: 53,
    width: 54,
    height: 54,
    fillColor: '#ffffff',
    radius: 27,
  },
  {
    id: 'logo',
    type: 'image',
    x: 61,
    y: 58,
    width: 44,
    height: 44,
    src: 'logo',
  },
  {
    id: 'header-eyebrow',
    type: 'text',
    x: 124,
    y: 55,
    width: 220,
    height: 10,
    content: 'PAWFECT PETS  ·  SHERBORNE',
    fontSize: 7.5,
    fontWeight: 'bold',
    color: CREAM,
    align: 'left',
  },
  {
    id: 'doc-title',
    type: 'text',
    x: 124,
    y: 64,
    width: 220,
    height: 28,
    content: '{{docTypeLabel}}',
    fontSize: 24,
    fontWeight: 'normal',
    color: CREAM,
    align: 'left',
    font: 'display',
  },
  {
    id: 'header-customer',
    type: 'text',
    x: 124,
    y: 94,
    width: 220,
    height: 14,
    content: 'for {{customerName}}',
    fontSize: 9,
    fontWeight: 'italic',
    color: CREAM,
    align: 'left',
  },
  {
    id: 'doc-number-label',
    type: 'text',
    x: 415,
    y: 62,
    width: 124,
    height: 10,
    content: 'NUMBER',
    fontSize: 6.5,
    fontWeight: 'bold',
    color: CREAM,
    align: 'right',
  },
  {
    id: 'doc-number-pill',
    type: 'rect',
    x: 429,
    y: 74,
    width: 110,
    height: 20,
    fillColor: YELLOW,
    radius: 10,
  },
  {
    id: 'doc-number',
    type: 'text',
    x: 429,
    y: 77,
    width: 110,
    height: 14,
    content: '{{invoiceNumber}}',
    fontSize: 11,
    fontWeight: 'normal',
    color: BLUE,
    align: 'center',
    font: 'display',
  },
  {
    id: 'paid-pill',
    type: 'rect',
    x: 479,
    y: 99,
    width: 60,
    height: 14,
    fillColor: PINK,
    radius: 7,
    visibleWhen: 'paid',
  },
  {
    id: 'paid-stamp',
    type: 'text',
    x: 479,
    y: 101,
    width: 60,
    height: 10,
    content: 'PAID',
    fontSize: 8,
    fontWeight: 'bold',
    color: '#ffffff',
    align: 'center',
    visibleWhen: 'paid',
  },
  // Customer and document details, side by side in cream cards.
  {
    id: 'invoice-to-card',
    type: 'rect',
    x: 40,
    y: 136,
    width: 250,
    height: 100,
    fillColor: CREAM,
    radius: 9,
  },
  {
    id: 'invoice-to-label',
    type: 'text',
    x: 54,
    y: 148,
    width: 222,
    height: 16,
    content: 'Invoice to',
    fontSize: 12,
    fontWeight: 'normal',
    color: BLUE,
    align: 'left',
    font: 'display',
  },
  {
    id: 'invoice-to-bar',
    type: 'rect',
    x: 54,
    y: 166,
    width: 24,
    height: 3,
    fillColor: YELLOW,
    radius: 1.5,
  },
  {
    id: 'invoice-to-body',
    type: 'text',
    x: 54,
    y: 174,
    width: 222,
    height: 54,
    content: '{{customerName}}\n{{customerAddress}}\n{{customerEmail}}',
    fontSize: 9.5,
    fontWeight: 'normal',
    color: INK,
    align: 'left',
  },
  {
    id: 'details-card',
    type: 'rect',
    x: 305,
    y: 136,
    width: 250,
    height: 100,
    fillColor: CREAM,
    radius: 9,
  },
  {
    id: 'details-label',
    type: 'text',
    x: 319,
    y: 148,
    width: 222,
    height: 16,
    content: 'Invoice details',
    fontSize: 12,
    fontWeight: 'normal',
    color: BLUE,
    align: 'left',
    font: 'display',
  },
  {
    id: 'details-bar',
    type: 'rect',
    x: 319,
    y: 166,
    width: 24,
    height: 3,
    fillColor: YELLOW,
    radius: 1.5,
  },
  {
    id: 'invoice-date-label',
    type: 'text',
    x: 319,
    y: 176,
    width: 90,
    height: 12,
    content: 'Invoice date',
    fontSize: 9,
    fontWeight: 'normal',
    color: MUTED,
    align: 'left',
  },
  {
    id: 'invoice-date-row',
    type: 'text',
    x: 409,
    y: 175.5,
    width: 132,
    height: 12,
    content: '{{invoiceDate}}',
    fontSize: 9.5,
    fontWeight: 'bold',
    color: INK,
    align: 'right',
  },
  {
    id: 'invoice-date-rule',
    type: 'line',
    x: 319,
    y: 191,
    width: 222,
    height: 0,
    strokeColor: BORDER,
    lineWidth: 0.75,
  },
  {
    id: 'terms-label',
    type: 'text',
    x: 319,
    y: 193,
    width: 90,
    height: 12,
    content: 'Terms',
    fontSize: 9,
    fontWeight: 'normal',
    color: MUTED,
    align: 'left',
  },
  {
    id: 'terms-row',
    type: 'text',
    x: 409,
    y: 192.5,
    width: 132,
    height: 12,
    content: '{{terms}}',
    fontSize: 9.5,
    fontWeight: 'bold',
    color: INK,
    align: 'right',
  },
  {
    id: 'terms-rule',
    type: 'line',
    x: 319,
    y: 208,
    width: 222,
    height: 0,
    strokeColor: BORDER,
    lineWidth: 0.75,
  },
  {
    id: 'due-date-label',
    type: 'text',
    x: 319,
    y: 210,
    width: 90,
    height: 12,
    content: 'Due date',
    fontSize: 9,
    fontWeight: 'normal',
    color: MUTED,
    align: 'left',
  },
  {
    id: 'due-date-row',
    type: 'text',
    x: 409,
    y: 209.5,
    width: 132,
    height: 12,
    content: '{{dueDate}}',
    fontSize: 9.5,
    fontWeight: 'bold',
    color: INK,
    align: 'right',
  },
  {
    id: 'due-date-rule',
    type: 'line',
    x: 319,
    y: 225,
    width: 222,
    height: 0,
    strokeColor: BORDER,
    lineWidth: 0.75,
  },
  {
    id: 'item-table',
    type: 'itemTable',
    x: 40,
    y: 256,
    width: 515,
    height: 120,
  },
  // Notes and bank details down the left; the money summary card on the right.
  {
    id: 'notes-label',
    type: 'text',
    x: 42,
    y: 396,
    width: 246,
    height: 16,
    content: 'Notes',
    fontSize: 12,
    fontWeight: 'normal',
    color: BLUE,
    align: 'left',
    font: 'display',
  },
  {
    id: 'notes-bar',
    type: 'rect',
    x: 42,
    y: 414,
    width: 24,
    height: 3,
    fillColor: YELLOW,
    radius: 1.5,
  },
  {
    id: 'notes-body',
    type: 'text',
    x: 42,
    y: 422,
    width: 246,
    height: 28,
    content: '{{notes}}',
    fontSize: 9,
    fontWeight: 'normal',
    color: INK,
    align: 'left',
  },
  {
    id: 'bank-card',
    type: 'rect',
    x: 40,
    y: 466,
    width: 250,
    height: 104,
    fillColor: CREAM,
    radius: 9,
  },
  {
    id: 'bank-label',
    type: 'text',
    x: 54,
    y: 478,
    width: 222,
    height: 16,
    content: 'Pay by bank transfer',
    fontSize: 12,
    fontWeight: 'normal',
    color: BLUE,
    align: 'left',
    font: 'display',
  },
  {
    id: 'bank-bar',
    type: 'rect',
    x: 54,
    y: 496,
    width: 24,
    height: 3,
    fillColor: YELLOW,
    radius: 1.5,
  },
  {
    id: 'bank-body',
    type: 'text',
    x: 54,
    y: 506,
    width: 150,
    height: 40,
    content:
      'Account name: {{businessName}}\nSort code: {{sortCode}}\nAccount no: {{accountNumber}}',
    fontSize: 9,
    fontWeight: 'normal',
    color: INK,
    align: 'left',
  },
  {
    id: 'qr-caption',
    type: 'text',
    x: 54,
    y: 548,
    width: 150,
    height: 12,
    content: 'Or scan the QR code for our details.',
    fontSize: 7.5,
    fontWeight: 'normal',
    color: MUTED,
    align: 'left',
  },
  {
    id: 'qr-code',
    type: 'qrcode',
    x: 212,
    y: 494,
    width: 64,
    height: 64,
    content: '{{bankName}} {{sortCode}} {{accountNumber}}',
  },
  {
    id: 'summary-card',
    type: 'rect',
    x: 305,
    y: 396,
    width: 250,
    height: 112,
    fillColor: CREAM,
    radius: 9,
    visibleWhen: 'invoice-only',
  },
  {
    id: 'summary-card-quote',
    type: 'rect',
    x: 305,
    y: 396,
    width: 250,
    height: 80,
    fillColor: CREAM,
    radius: 9,
    visibleWhen: 'quote-only',
  },
  {
    id: 'summary-label',
    type: 'text',
    x: 319,
    y: 408,
    width: 222,
    height: 16,
    content: 'Summary',
    fontSize: 12,
    fontWeight: 'normal',
    color: BLUE,
    align: 'left',
    font: 'display',
  },
  {
    id: 'summary-bar',
    type: 'rect',
    x: 319,
    y: 426,
    width: 24,
    height: 3,
    fillColor: YELLOW,
    radius: 1.5,
  },
  {
    id: 'summary-subtotal-label',
    type: 'text',
    x: 319,
    y: 436,
    width: 110,
    height: 12,
    content: 'Sub total',
    fontSize: 9,
    fontWeight: 'normal',
    color: MUTED,
    align: 'left',
  },
  {
    id: 'summary-subtotal',
    type: 'text',
    x: 429,
    y: 435.5,
    width: 112,
    height: 12,
    content: '£{{subtotal}}',
    fontSize: 9.5,
    fontWeight: 'bold',
    color: INK,
    align: 'right',
  },
  {
    id: 'summary-subtotal-rule',
    type: 'line',
    x: 319,
    y: 451,
    width: 222,
    height: 0,
    strokeColor: BORDER,
    lineWidth: 0.75,
  },
  {
    id: 'summary-total-label',
    type: 'text',
    x: 319,
    y: 453,
    width: 110,
    height: 12,
    content: 'Total',
    fontSize: 9,
    fontWeight: 'normal',
    color: MUTED,
    align: 'left',
  },
  {
    id: 'summary-total',
    type: 'text',
    x: 429,
    y: 452.5,
    width: 112,
    height: 12,
    content: '£{{total}}',
    fontSize: 9.5,
    fontWeight: 'bold',
    color: INK,
    align: 'right',
  },
  {
    id: 'summary-total-rule',
    type: 'line',
    x: 319,
    y: 468,
    width: 222,
    height: 0,
    strokeColor: BORDER,
    lineWidth: 0.75,
  },
  {
    id: 'summary-paid-label',
    type: 'text',
    x: 319,
    y: 470,
    width: 110,
    height: 12,
    content: 'Payments received',
    fontSize: 9,
    fontWeight: 'normal',
    color: MUTED,
    align: 'left',
    visibleWhen: 'invoice-only',
  },
  {
    id: 'summary-paid',
    type: 'text',
    x: 429,
    y: 469.5,
    width: 112,
    height: 12,
    content: '£{{amountPaid}}',
    fontSize: 9.5,
    fontWeight: 'bold',
    color: INK,
    align: 'right',
    visibleWhen: 'invoice-only',
  },
  {
    id: 'summary-paid-rule',
    type: 'line',
    x: 319,
    y: 485,
    width: 222,
    height: 0,
    strokeColor: BORDER,
    lineWidth: 0.75,
    visibleWhen: 'invoice-only',
  },
  {
    id: 'summary-balance-label',
    type: 'text',
    x: 319,
    y: 488,
    width: 110,
    height: 12,
    content: 'Balance due',
    fontSize: 9,
    fontWeight: 'normal',
    color: MUTED,
    align: 'left',
    visibleWhen: 'invoice-only',
  },
  {
    id: 'summary-box',
    type: 'rect',
    x: 471,
    y: 485,
    width: 70,
    height: 16,
    fillColor: PINK,
    radius: 8,
    visibleWhen: 'invoice-only',
  },
  {
    id: 'summary-balance',
    type: 'text',
    x: 471,
    y: 487.5,
    width: 70,
    height: 12,
    content: '£{{balanceDue}}',
    fontSize: 9.5,
    fontWeight: 'bold',
    color: '#ffffff',
    align: 'center',
    visibleWhen: 'invoice-only',
  },
  // Sign-off band, as on the booking confirmation.
  {
    id: 'contact-band',
    type: 'rect',
    x: 40,
    y: 590,
    width: 515,
    height: 30,
    fillColor: PINK,
    radius: 9,
  },
  {
    id: 'contact-heading',
    type: 'text',
    x: 56,
    y: 596,
    width: 483,
    height: 14,
    content: 'Questions? Just get in touch',
    fontSize: 10,
    fontWeight: 'bold',
    color: '#ffffff',
    align: 'left',
  },
  {
    id: 'contact-details',
    type: 'text',
    x: 56,
    y: 597.5,
    width: 483,
    height: 12,
    content: '{{businessTelephone}}  ·  {{businessEmail}}',
    fontSize: 8.5,
    fontWeight: 'normal',
    color: '#ffffff',
    align: 'right',
  },
];

function rangesOverlap(
  a1: number,
  a2: number,
  b1: number,
  b2: number,
): boolean {
  return a1 < b2 && b1 < a2;
}

function measureTextNaturalHeight(
  doc: jsPDF,
  el: Extract<PdfTemplateElement, { type: 'text' }>,
  vars: Record<string, string>,
): number {
  const text = substitute(el.content, vars);
  setPdfFont(doc, el.font === 'display' ? 'display' : 'body', el.fontWeight);
  doc.setFontSize(el.fontSize);
  const lineHeight = el.fontSize * 1.25;
  const wrapped = text
    .split('\n')
    .flatMap((line) => doc.splitTextToSize(line, el.width) as string[]);
  return wrapped.length * lineHeight;
}

interface LayoutResolution {
  y: Map<string, number>;
  naturalHeight: Map<string, number>;
}

function resolveLayout(
  doc: jsPDF,
  elements: PdfTemplateElement[],
  lineItems: PdfLineItem[],
  vars: Record<string, string>,
): LayoutResolution {
  const sorted = [...elements].sort((a, b) => a.y - b.y);
  const y = new Map<string, number>();
  const naturalHeight = new Map<string, number>();
  const zones: { x1: number; x2: number; shift: number }[] = [];

  for (const el of sorted) {
    let shift = 0;
    for (const zone of zones) {
      if (rangesOverlap(el.x, el.x + el.width, zone.x1, zone.x2))
        shift = Math.max(shift, zone.shift);
    }
    const effectiveY = el.y + shift;
    y.set(el.id, effectiveY);

    let natural = el.height;
    if (el.type === 'text') {
      natural = Math.max(el.height, measureTextNaturalHeight(doc, el, vars));
    } else if (el.type === 'itemTable') {
      const rows = measureTableRows(doc, lineItems, el.width);
      natural = Math.max(
        el.height,
        TABLE_HEADER_HEIGHT + rows.reduce((sum, r) => sum + r.height, 0),
      );
    } else if (el.type === 'visitTable') {
      natural = Math.max(el.height, visitTableHeight(doc, el));
    } else if (el.type === 'bookingCalendar') {
      natural = Math.max(el.height, bookingCalendarHeight(el));
    }
    naturalHeight.set(el.id, natural);

    // Anything pushed down pushes down what sits below it across its whole
    // width too. That way a full-width element (the item table) moved by a
    // long customer address carries the push over to the right-hand column,
    // so Notes and the Summary card stay level.
    if (natural > el.height || shift > 0) {
      zones.push({
        x1: el.x,
        x2: el.x + el.width,
        shift: shift + Math.max(0, natural - el.height),
      });
    }
  }
  // A card (rect) behind text that grew -- e.g. the "Quote to" card around a
  // long address plus email -- grows with it, as do the other cards in its
  // row (same top and height) so the pair stays level.
  const growth = new Map<string, number>();
  for (const rect of elements) {
    if (rect.type !== 'rect') continue;
    let grownBy = 0;
    for (const el of elements) {
      if (el.type !== 'text') continue;
      const inside =
        el.x >= rect.x &&
        el.x + el.width <= rect.x + rect.width &&
        el.y >= rect.y &&
        el.y + el.height <= rect.y + rect.height;
      if (inside)
        grownBy = Math.max(grownBy, naturalHeight.get(el.id)! - el.height);
    }
    if (grownBy > 0) growth.set(rect.id, grownBy);
  }
  for (const [id, grownBy] of [...growth]) {
    const card = elements.find((el) => el.id === id)!;
    for (const el of elements) {
      if (el.type === 'rect' && el.y === card.y && el.height === card.height) {
        growth.set(el.id, Math.max(growth.get(el.id) ?? 0, grownBy));
      }
    }
  }
  for (const [id, grownBy] of growth) {
    const card = elements.find((el) => el.id === id)!;
    naturalHeight.set(id, card.height + grownBy);
  }
  return { y, naturalHeight };
}

/**
 * Renders an invoice or quote to a PDF Buffer, using the staff-designed
 * template (BusinessInfo.invoicePdfTemplate) if saved, else
 * DEFAULT_INVOICE_TEMPLATE. Quotes reuse the same template as the web app
 * does (buildInvoicePdf(quote, 'quote', info)), with quote-appropriate vars,
 * label wording (buildPdfVars' docTypeLabel/docNumberLabel/etc.), and
 * elements marked visibleWhen: 'invoice-only' (Payment Made, Balance Due)
 * hidden.
 */

// Draws the injected schedule table (see injectVisitSchedule): a bold title,
// then either a header row and one row per day (Visits / Day Care) or
// bordered label/value rows (Boarding), mirroring the on-screen
// ScheduleTable component.
const VISIT_TITLE_H = 14;
const VISIT_ROW_H = 18;
const VISIT_GRID_ROW_H = 15;
const VISIT_LINE_H = 10;
const VISIT_LABEL_W = 70;
function visitGridLayout(
  doc: jsPDF,
  el: PdfVisitTableElement,
): {
  colX: number[];
  colW: number[];
  rows: { lines: string[][]; height: number }[];
} {
  const cols = el.columns ?? [];
  // The date gets the widest share; the last column (the visits, or the
  // collection) takes what's left and wraps onto a second line if needed.
  const shares =
    cols.length === 3
      ? [0.36, 0.24, 0.4]
      : cols.map(() => 1 / Math.max(1, cols.length));
  const colW = shares.map((s) => el.width * s);
  const colX = colW.map(
    (_, i) => el.x + colW.slice(0, i).reduce((a, b) => a + b, 0),
  );
  doc.setFontSize(8.5);
  const rows = el.rows.map((cells) => {
    const lines = cells.map((cell, i) => {
      setPdfFont(doc, 'body', i === 0 ? 'bold' : 'normal');
      return doc.splitTextToSize(
        cell,
        Math.max(10, (colW[i] ?? el.width) - 6),
      ) as string[];
    });
    const most = Math.max(1, ...lines.map((l) => l.length));
    return { lines, height: VISIT_GRID_ROW_H + (most - 1) * VISIT_LINE_H };
  });
  return { colX, colW, rows };
}
// The day-by-day table keeps a little space under its last row.
function visitTableHeight(doc: jsPDF, el: PdfVisitTableElement): number {
  if (!el.columns?.length) return VISIT_TITLE_H + el.rows.length * VISIT_ROW_H;
  const { rows } = visitGridLayout(doc, el);
  return (
    VISIT_TITLE_H +
    VISIT_GRID_ROW_H +
    rows.reduce((sum, r) => sum + r.height, 0) +
    10
  );
}
function drawVisitTable(doc: jsPDF, el: PdfVisitTableElement): void {
  setPdfFont(doc, 'body', 'bold');
  doc.setFontSize(9);
  doc.setTextColor(...hexToRgb(BLUE));
  doc.text(el.title, el.x, el.y + 9);
  const tableY = el.y + VISIT_TITLE_H;
  doc.setDrawColor(...hexToRgb(BORDER));
  doc.setLineWidth(0.75);
  if (el.columns?.length) {
    const { colX, rows } = visitGridLayout(doc, el);
    setPdfFont(doc, 'body', 'bold');
    doc.setFontSize(8);
    doc.setTextColor(...hexToRgb(MUTED));
    el.columns.forEach((c, i) => doc.text(c, colX[i], tableY + 10));
    doc.line(
      el.x,
      tableY + VISIT_GRID_ROW_H,
      el.x + el.width,
      tableY + VISIT_GRID_ROW_H,
    );
    let ry = tableY + VISIT_GRID_ROW_H;
    rows.forEach((row) => {
      doc.setFontSize(8.5);
      row.lines.forEach((lines, i) => {
        setPdfFont(doc, 'body', i === 0 ? 'bold' : 'normal');
        doc.setTextColor(...hexToRgb(INK));
        lines.forEach((line, l) =>
          doc.text(line, colX[i], ry + 10.5 + l * VISIT_LINE_H),
        );
      });
      ry += row.height;
      doc.line(el.x, ry, el.x + el.width, ry);
    });
    return;
  }
  el.rows.forEach(([label, value], i) => {
    const ry = tableY + i * VISIT_ROW_H;
    setPdfFont(doc, 'body', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(...hexToRgb(MUTED));
    doc.text(label, el.x, ry + 12);
    setPdfFont(doc, 'body', 'bold');
    doc.setTextColor(...hexToRgb(INK));
    doc.text(value, el.x + VISIT_LABEL_W, ry + 12);
    doc.line(el.x, ry + VISIT_ROW_H, el.x + el.width, ry + VISIT_ROW_H);
  });
}

// Saved templates can carry a literal notes message instead of the {{notes}}
// token (the token path appends the schedule into the message itself) -- for
// those, inject the schedule as its own text element just below the notes
// body (or the lowest text element), and let the layout resolver reflow
// anything underneath it.
export function injectVisitSchedule(
  template: PdfTemplateElement[],
  record: PdfInvoice,
): PdfTemplateElement[] {
  const schedule = scheduleFor(record);
  if (!schedule) return template;
  if (
    !schedule.columns &&
    template.some(
      (el) => el.type === 'text' && el.content.includes('{{notes}}'),
    )
  )
    return template;
  const texts = template
    .filter(
      (el): el is Extract<PdfTemplateElement, { type: 'text' }> =>
        el.type === 'text',
    )
    .sort((a, b) => a.y - b.y);
  const anchor =
    texts.find((el) => el.id === 'notes-body') ?? texts[texts.length - 1];
  if (!anchor) return template;
  return [
    ...template,
    {
      id: 'visit-schedule',
      type: 'visitTable',
      x: anchor.x,
      y: anchor.y + anchor.height + 8,
      // Inside the notes column, so it never runs under the Summary card.
      width: Math.min(anchor.width, 280),
      // Deliberately smaller than the drawn size -- the layout resolver's
      // natural-height overflow is what pushes everything below down.
      height: 12,
      title: schedule.title,
      columns: schedule.columns,
      rows: schedule.rows,
    },
  ];
}

export async function buildInvoicePdfBuffer(
  record: PdfInvoice,
  businessInfo: PdfBusinessInfo,
  kind: PdfKind = 'invoice',
): Promise<Buffer> {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  registerBrandFonts(doc);
  const saved = (businessInfo.invoicePdfTemplate ??
    []) as unknown as PdfTemplateElement[];
  const rawTemplate =
    saved.length && !isPreRestyleTemplate(saved)
      ? saved
      : DEFAULT_INVOICE_TEMPLATE;
  const template = injectBookingCalendar(
    injectVisitSchedule(prepareForKind(rawTemplate, kind), record),
    record,
    kind,
  );
  const vars = buildPdfVars(record, businessInfo, kind);
  const isPaid = kind === 'invoice' && record.status === 'paid';
  const visibleElements = template.filter((el) => isVisible(el, isPaid, kind));

  const logo = INVOICE_LOGO_DATA_URL;
  const qrElements = visibleElements.filter(
    (el): el is Extract<PdfTemplateElement, { type: 'qrcode' }> =>
      el.type === 'qrcode',
  );
  const qrDataUrls = new Map<string, string | null>(
    await Promise.all(
      qrElements.map(
        async (el) =>
          [el.id, await qrDataUrl(substitute(el.content, vars))] as const,
      ),
    ),
  );

  const draw = (el: PdfTemplateElement) => {
    if (el.type === 'text') drawText(doc, el, vars);
    else if (el.type === 'line') drawLine(doc, el);
    else if (el.type === 'rect') drawRect(doc, el);
    else if (el.type === 'image') drawImage(doc, el, logo);
    else if (el.type === 'qrcode')
      drawQr(doc, el, qrDataUrls.get(el.id) ?? null);
    else if (el.type === 'visitTable') drawVisitTable(doc, el);
    else if (el.type === 'bookingCalendar') drawBookingCalendar(doc, el);
  };

  const bottomLimit = PAGE_HEIGHT - BOTTOM_MARGIN;
  const tableEl = visibleElements.find(
    (el): el is PdfItemTableElement => el.type === 'itemTable',
  );
  const layout = resolveLayout(doc, visibleElements, record.lineItems, vars);
  alignBankCardWithCalendar(layout, visibleElements);
  // Cards are drawn at their resolved height, so one grown to fit its text
  // still encloses it.
  const resolved = visibleElements.map((el) => {
    const naturalHeight = layout.naturalHeight.get(el.id)!;
    return {
      el:
        el.type === 'rect' || el.type === 'bookingCalendar'
          ? { ...el, height: naturalHeight }
          : el,
      y: layout.y.get(el.id)!,
      naturalHeight,
    };
  });
  const fits = (r: (typeof resolved)[number]) =>
    r.y + r.naturalHeight <= bottomLimit;

  for (const r of resolved) {
    if (r.el === tableEl) continue; // drawn separately below -- paginates its own rows
    if (fits(r)) draw({ ...r.el, y: r.y } as PdfTemplateElement);
  }

  if (tableEl) {
    const tableY = layout.y.get(tableEl.id)!;
    if (tableY > bottomLimit) doc.addPage();
    drawItemTable(
      doc,
      { ...tableEl, y: tableY > bottomLimit ? TOP_MARGIN : tableY },
      record.lineItems,
    );
  }

  const overflowing = resolved.filter((r) => r.el !== tableEl && !fits(r));
  if (overflowing.length > 0) {
    doc.addPage();
    const minY = Math.min(...overflowing.map((r) => r.y));
    const pageOffset = TOP_MARGIN - minY;
    for (const r of overflowing)
      draw({ ...r.el, y: r.y + pageOffset } as PdfTemplateElement);
  }

  return Buffer.from(doc.output('arraybuffer'));
}

// --- Booking small print and month schedule ---------------------------------
// A line's `details` (the bookings it covers, e.g. "Biscuit · 8 walks: Mon 3,
// Wed 5 … Nov") prints small and muted under its description. An invoice
// whose bookings all fall in one month also gets a little month calendar
// under the notes with those days filled in. Kept in sync by hand across
// admin/src/pdf/invoicePdf.ts, frontend/src/pdf/invoicePdf.ts and
// backend/src/invoices/pdf/invoice-pdf.util.ts.
const DETAILS_LINE_H = 10;

function measureDetails(
  doc: jsPDF,
  details: string | undefined,
  width: number,
): string[] {
  if (!details) return [];
  setPdfFont(doc, 'body', 'normal');
  doc.setFontSize(7.5);
  const lines = doc.splitTextToSize(details, width) as string[];
  // Back to the description's font for the next row's measurement.
  setPdfFont(doc, 'body', 'bold');
  doc.setFontSize(9.5);
  return lines;
}

function drawDetails(doc: jsPDF, lines: string[], x: number, y: number): void {
  if (lines.length === 0) return;
  setPdfFont(doc, 'body', 'normal');
  doc.setFontSize(7.5);
  doc.setTextColor(...hexToRgb(MUTED));
  lines.forEach((line, i) => doc.text(line, x, y + 1 + i * DETAILS_LINE_H));
  setPdfFont(doc, 'body', 'bold');
  doc.setFontSize(9.5);
  doc.setTextColor(...hexToRgb(INK));
}

const CAL_TITLE_H = 16;
const CAL_HEAD_H = 11;
const CAL_CELL_H = 15;
const CAL_GAP = 2;
const MONTH_NAMES = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

// Monday-first weeks of the month: day numbers, null for padding.
function calendarWeeks(month: string): (number | null)[][] {
  const [y, m] = month.split('-').map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1)).getUTCDay(); // 0 = Sunday
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const cells = new Array<number | null>((first + 6) % 7).fill(null);
  for (let d = 1; d <= days; d++) cells.push(d);
  while (cells.length % 7) cells.push(null);
  const weeks: (number | null)[][] = [];
  for (let i = 0; i < cells.length; i += 7) weeks.push(cells.slice(i, i + 7));
  return weeks;
}

// Inside a card (beside the Summary): the card's padding and a Summary-style
// heading (display font, yellow bar) above the grid.
const CAL_CARD_PAD = 14;
const CAL_CARD_HEAD_H = 40;

function bookingCalendarHeight(el: PdfBookingCalendarElement): number {
  const grid =
    CAL_HEAD_H + calendarWeeks(el.month).length * (CAL_CELL_H + CAL_GAP);
  return el.card
    ? CAL_CARD_HEAD_H + grid + CAL_CARD_PAD - CAL_GAP
    : CAL_TITLE_H + grid + 4;
}

function drawBookingCalendar(doc: jsPDF, el: PdfBookingCalendarElement): void {
  let gx = el.x;
  let gw = el.width;
  let headY = el.y + CAL_TITLE_H;
  if (el.card) {
    doc.setFillColor(...hexToRgb(CREAM));
    doc.roundedRect(
      el.x,
      el.y,
      el.width,
      Math.max(el.height, bookingCalendarHeight(el)),
      9,
      9,
      'F',
    );
    gx = el.x + CAL_CARD_PAD;
    gw = el.width - CAL_CARD_PAD * 2;
    setPdfFont(doc, 'display', 'normal');
    doc.setFontSize(12);
    doc.setTextColor(...hexToRgb(BLUE));
    doc.text(el.title, gx, el.y + 24);
    doc.setFillColor(...hexToRgb(YELLOW));
    doc.roundedRect(gx, el.y + 30, 24, 3, 1.5, 1.5, 'F');
    headY = el.y + CAL_CARD_HEAD_H;
  } else {
    setPdfFont(doc, 'body', 'bold');
    doc.setFontSize(9);
    doc.setTextColor(...hexToRgb(BLUE));
    doc.text(el.title, el.x, el.y + 9);
  }
  const cellW = (gw - CAL_GAP * 6) / 7;
  setPdfFont(doc, 'body', 'bold');
  doc.setFontSize(6.5);
  doc.setTextColor(...hexToRgb(MUTED));
  ['M', 'T', 'W', 'T', 'F', 'S', 'S'].forEach((d, i) =>
    doc.text(d, gx + i * (cellW + CAL_GAP) + cellW / 2, headY + 7, {
      align: 'center',
    }),
  );
  const booked = new Set(el.days);
  calendarWeeks(el.month).forEach((week, w) => {
    const cy = headY + CAL_HEAD_H + w * (CAL_CELL_H + CAL_GAP);
    week.forEach((day, i) => {
      if (day === null) return;
      const cx = gx + i * (cellW + CAL_GAP);
      const on = booked.has(day);
      if (on) {
        doc.setFillColor(...hexToRgb(BLUE));
        doc.roundedRect(cx, cy, cellW, CAL_CELL_H, 3, 3, 'F');
      } else {
        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(...hexToRgb(BORDER));
        doc.setLineWidth(0.6);
        doc.roundedRect(cx, cy, cellW, CAL_CELL_H, 3, 3, el.card ? 'FD' : 'S');
      }
      setPdfFont(doc, 'body', on ? 'bold' : 'normal');
      doc.setFontSize(7.5);
      doc.setTextColor(...hexToRgb(on ? '#ffffff' : MUTED));
      doc.text(String(day), cx + cellW / 2, cy + CAL_CELL_H / 2 + 2.6, {
        align: 'center',
      });
    });
  });
  doc.setTextColor(...hexToRgb(INK));
}

// Adds the month schedule for an invoice whose booking days are all in one
// month: in its own card under the Summary card, or -- on a template without
// one -- under the notes (below the visit schedule, if one was injected).
function injectBookingCalendar(
  template: PdfTemplateElement[],
  record: PdfInvoice,
  kind: PdfKind,
): PdfTemplateElement[] {
  const dates = kind === 'invoice' ? (record.bookingDates ?? []) : [];
  if (dates.length === 0) return template;
  const month = dates[0].slice(0, 7);
  if (!dates.every((d) => d.slice(0, 7) === month)) return template;
  const calendar = {
    id: 'booking-calendar',
    type: 'bookingCalendar' as const,
    // Smaller than drawn, like the visit schedule: the layout resolver's
    // overflow pushes whatever is underneath down.
    height: 12,
    title: `Your ${MONTH_NAMES[Number(month.slice(5, 7)) - 1]} bookings`,
    month,
    days: dates.map((d) => Number(d.slice(8, 10))),
  };
  const summary = template.find(
    (el) => el.id === 'summary-card' && el.type === 'rect',
  );
  if (summary) {
    return [
      ...template,
      {
        ...calendar,
        x: summary.x,
        y: summary.y + summary.height + 10,
        width: summary.width,
        card: true,
      },
    ];
  }
  const texts = template
    .filter(
      (el): el is Extract<PdfTemplateElement, { type: 'text' }> =>
        el.type === 'text',
    )
    .sort((a, b) => a.y - b.y);
  const anchor =
    texts.find((el) => el.id === 'notes-body') ?? texts[texts.length - 1];
  if (!anchor) return template;
  const schedule = template.find((el) => el.type === 'visitTable');
  const top = schedule
    ? schedule.y + schedule.height + 8
    : anchor.y + anchor.height + 8;
  return [
    ...template,
    { ...calendar, x: anchor.x, y: top, width: Math.min(anchor.width, 200) },
  ];
}

// The "Pay by bank transfer" card and the month calendar card beside it end
// level: whichever finishes higher grows down to meet the other.
function alignBankCardWithCalendar(
  layout: LayoutResolution,
  elements: PdfTemplateElement[],
): void {
  const bank = elements.find(
    (el) => el.id === 'bank-card' && el.type === 'rect',
  );
  const calendar = elements.find(
    (el) => el.type === 'bookingCalendar' && el.card,
  );
  if (!bank || !calendar) return;
  const bankTop = layout.y.get(bank.id)!;
  const calTop = layout.y.get(calendar.id)!;
  const bankBottom = bankTop + layout.naturalHeight.get(bank.id)!;
  const calBottom = calTop + layout.naturalHeight.get(calendar.id)!;
  // Only when they sit side by side.
  if (bankTop >= calBottom || calTop >= bankBottom) return;
  if (bankBottom < calBottom)
    layout.naturalHeight.set(bank.id, calBottom - bankTop);
  else layout.naturalHeight.set(calendar.id, bankBottom - calTop);
}
