# Invoicing and finance

## Invoices and quotes

Admin dashboard: **Invoices & Quotes**. Staff app: **Business > Invoicing**.

- Numbers follow the templates in Settings > Business Info > Document Numbering, for example `INV-{year}-{seq}`, `QUO-{year}-{seq}`, `PAY-…`, `CN-…`.
- Line items come from **Products** (Settings > Invoice/Quotes), with quantity, unit price and discount.
- Payment terms (Settings > Invoice/Quotes > Invoice Terms) set the due date: a number of days, optionally to the end of the month.
- The invoice layout is designed in the PDF template designer (Settings > Invoice/Quotes); bank details and a payment QR code are printed on it.

| Invoice status | Meaning |
| --- | --- |
| draft | Not sent to the customer yet |
| scheduled | Set to send at a later time (**Schedule Send**) |
| sent | Emailed; the customer has a link |
| overdue | Still unpaid a full day after the due date (set hourly) |
| paid | Fully paid; the public page shows a PAID ribbon |
| cancelled | Cancelled |

"Partially paid" and "Outstanding" are filters worked out from the payments.

### Automatic overdue reminders

Once an invoice is overdue and still has money owing, the **Payment Overdue** email (Settings > Email Templates) goes out on its own at **2, 4, 7 and 10 days overdue** (day 1 is the day after the due date). Reminders are checked every hour and only sent between 9am and 6pm UK time.

- Each reminder is sent once (`Invoice.overdueRemindersSent`). If one is missed, say the server was down, only the latest one due is sent, never a burst of older ones. An invoice that was already 8 days overdue when this started gets the 7-day reminder and then the 10-day one.
- From **11 days overdue** the invoice is flagged **Very Overdue** (`Invoice.veryOverdueAt`): a dark red badge next to its Overdue status, a **Very Overdue** quick filter, and one staff bell notification (under the "Invoice overdue" toggle). No email is sent for this step. The flag clears when the invoice is paid or cancelled.
- Reminders stop as soon as the invoice is paid or cancelled, or has nothing left to pay.
- **Per customer:** untick **Send automatic overdue reminders** on Customer Defaults to stop them for that customer (`Customer.overdueRemindersOff`). Their invoices are still flagged Very Overdue, and **Overdue Payment** still sends one by hand.
- Each automatic reminder shows in the customer's Activity as "Overdue payment reminder sent" by "Automatic reminder (N days)". One that can't be sent (no email address, say) is recorded as "Overdue reminder not sent" and isn't retried.

The rules live in `backend/src/invoices/overdue-reminders.util.ts` and `InvoicesService.runOverdueReminders()`.

Actions on an invoice: View, Edit, Send (with a preview of the email), **Update Invoice**, Payments, Request Deposit, **Tick Bookings**, **Overdue Payment** reminder, Delete.

### Update Invoice (pricing overrides)

**Actions › Update Invoice** reprices an invoice with the customer's **Pricing Override** prices (Customer Defaults), for an invoice raised before an override was added or changed. It first lists each line that would change (old and new unit price) and the old and new total, and only changes anything when you press **Update Invoice**.

- A line is matched to a product by its description (the product name), as booking lines are. Only lines for a product the customer has an override for are touched. Hand-written lines, quantities, discounts and the small print stay as they are.
- On an invoice already with the customer (Sent, Overdue or Paid) a warning says so. The customer app gets an "Invoice updated" notice as for any edit; send the invoice again so they have the new copy. A Paid invoice that now costs more goes back to Sent; a Sent or Overdue one whose payments now cover the total becomes Paid.
- Nothing to update (no overrides, or the prices already match) just says so. Cancelled invoices can't be updated.
- API: `GET /invoices/:id/pricing-overrides` (preview) and `POST /invoices/:id/pricing-overrides` (apply), in `backend/src/invoices/invoice-pricing.service.ts` / `.util.ts`.

### Invoices and their bookings

An invoice's booking lines come from the calendar bookings tagged to it (`DayBooking.invoice`): one line per product with the booked quantity, plus one travel line counted from the visits and walks (per the customer's travel settings). Lines that aren't a booked product (a bath, a discount, a quote's hand-written lines) are the business's own and never changed. A line is matched to its bookings by product name, so older invoices work the same way.

- **Each booking line lists its days**, e.g. "Biscuit · 8 walks: Tue 3, Thu 5 … Nov" (`LineItem.details`), on screen, in the email's item table, on every PDF (admin, public link, staff app) and in the customer app. When all the bookings are in one month the PDF adds a calendar of the booked days in its own shaded card under the Summary (`Invoice.bookingDates`; on a custom template without a Summary card it goes under the notes).
- **Bookings on this invoice** (the open invoice in Invoices) lists the lines with their days. **Tick bookings** (also Actions › Tick Bookings) lists the customer's calendar bookings, newest first with a month filter, boarding stays as one item. Ticking tags a booking, unticking untags it; bookings on another invoice are greyed out.
- **Draft or Scheduled:** the lines follow. Ticking, unticking, changing a booking's product or quantity, moving it to another day or deleting it rebuilds the booking lines and travel and refreshes the days, keeping each line's price and discount. Generate Invoices and the "Add to an invoice?" prompt do the same when they add bookings to an existing draft, so nothing is added twice.
- **Sent, overdue or paid:** the invoice stays as sent. Each booking change is recorded (`Invoice.bookingChanges`), the list shows **Bookings changed**, and the open invoice shows what changed with its money effect and three choices: **Update & resend** (rebuild the lines from the bookings, then the Send dialog opens), **Bill the difference** (leave it as sent and put the extra on a new draft invoice, only when the customer owes more) or **Dismiss** (keep it as it is). The staff app's invoice screen shows the same banner.
- **Lines that don't match the bookings** (mostly invoices from before this worked, such as a Generate Invoices run that stopped part-way) show a red warning on the open invoice. For each product it says how many the invoice charges for against how many are tagged, lists the tagged bookings (dogs and dates), and names the customer's bookings for that product in the same month that are on no invoice or on another invoice. When one product is short by as many as another is over, it says a booking was probably changed after invoicing. The likely fix comes first: **Link the N bookings** (untagged bookings that would explain it), **Rebuild lines from bookings** (Draft or Scheduled only), or **Leave as it is**. A mismatched older draft isn't rebuilt behind your back: booking changes only nudge its lines, as before.

API: `GET /invoices/:id/bookings`, `POST /invoices/:id/bookings` (`link`, `unlink`, `lines: follow | keep`), `POST /invoices/:id/rebuild-lines`, `POST /invoices/:id/line-check/dismiss`, `POST /invoices/:id/booking-changes` (`action: update | difference | dismiss`). The rules live in `backend/src/invoices/invoice-bookings.util.ts` and `invoice-bookings.service.ts`.

Every invoice has an **Activity** trail: created, sent, read (from a tracking pixel), payments, reminders, schedule changes.

Quotes can be **accepted** or **declined** by the customer from the emailed link or the customer app, and can be converted to an invoice.

## Payments

- Recorded against an invoice with date, amount, charges (for example card fees), payment method and the bank account it went into.
- The staff app can take a card payment with a SumUp reader.
- If the invoice is already paid, you're asked before recording another payment.
- After a payment you're offered the **Thank You for Payment** email; you can also email a PDF receipt.
- **Other Income** records money that isn't against an invoice.

## Financial page

| Tab | Contents |
| --- | --- |
| Snapshot | Drag-to-reorder cards: receivables, cash flow, projected flow, income vs expenses, top expenses, bank accounts, expected revenue |
| Payments | Payments and other income, newest first |
| Expenses | Date, payee, category, account, description, amount and receipt. Refunded expenses are watermarked and marked `[R]` |
| Credit Notes | Credit against an invoice, with a reason |
| Bank Transfers | Moves between your own accounts. Edit (pencil) or delete a transfer and both account balances are corrected |
| Bank Accounts | Balances and a monthly statement per account, exportable |
| Uploads | Expense receipts: view and email them |

Expense categories, vendors, payment methods and bank accounts are set up in **Settings > Finance**.

## Reports

| Report | Shows |
| --- | --- |
| P/L | Income (payments net of charges, minus credit notes) against expenses, per month |
| Expense Summary by Category | Totals per category, with drill-down |
| Income by Category | Income per product (payments split across the paid invoice's lines, minus credit notes, plus other income), with drill-down |
| Income Summary by Customer | Income per customer, with drill-down |
| Income | Invoices due in a Date From / Date To range, with a drafts toggle |
