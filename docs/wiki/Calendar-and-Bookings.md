# Calendar and bookings

The **Calendar** (admin `/bookings`, staff app **Bookings** tab) shows walks, visits, day care, boarding and appointments together.

## Using the calendar

- Switch between **This Week** and **This Month**; move with ← **Today** →.
- Filter with the pills: Walks, Visits, Day Care, Boarding, Appointments.
- Each day shows up to 3 entries and "+N more". A ✓ means it's been invoiced. Annual leave days are crossed out.
- Click a day to open the day panel:
  - **Revenue** under the date: the value of everything booked that day (walks, visits, day care, boarding), each at its product price × quantity, plus travel worked out from each customer's Travel settings for Visits and Walks, the same way Generate Invoice counts it. Boarding pick-up-day markers aren't counted, and the figure covers the whole day whichever filter pills are on.
  - Walks, Visits, Day Care, Boarding and Appointments for that day, editable inline.
  - **Recommended**: customers whose regular days include this weekday, with a quick-add button.
  - **Add Dog**: pick a dog, a product and a quantity.

## Adding bookings

| Button | What it creates |
| --- | --- |
| New Booking | Visits over a date range (1 or 2 visits a day, with visit length; separate first-day and end-day counts, or just visits per day when the start and end date are the same), day care or boarding. **Show calendar** picks the days on a month calendar instead (see below) |
| Add Appointment | A staff appointment with a reminder push before it |
| Generate Invoice | One invoice per customer for the month's uninvoiced bookings (see below) |

### Picking days on the calendar

**Show calendar** in New Booking (and in a quote's Visits and Day Care sections) opens a month calendar beside the form:

- **Visits and Day Care:** click days to add or remove them, gaps allowed; Shift+click adds every day since the last one clicked. Each picked day appears in the **Dates and products** table with its own settings (Visits: number of visits, duration, AM/PM or any time; Day Care: drop-off and collection AM/PM). The product is picked for you from Settings > Bookings for that day's rate (weekday, weekend or bank holiday), and a day with no product set up shows in red. "Set every day to" changes them all at once. New days start from the form's How Many Visits per Day / Visit Length (or Drop Off / Collection). A 2-visit day shows an AM and a PM row, each with its own length; when the lengths differ the day books as two single visits (AM and PM) with the 1-visit product for each length, saved on a quote as `pmDuration`, and the quote schedule reads "2 visits (AM 30 mins, PM 20 mins)".
- **Boarding:** click the drop-off day, then the pick-up day, to fill in the start and end dates.
- Annual Leave days are crossed out and can't be picked. Opening the calendar starts from any dates already typed in.

On a quote the picked days are saved with its plan (`visitPlan.days` / `dayCarePlan.days`), booked exactly as picked when the customer accepts, and listed day by day (Date / Time / Visits, or Date / Drop off / Collection) on the quote, its PDF and the invoice it becomes. A date-range Visits quote is listed the same way.

**Staff app:** New booking (Visits) and Create Quote (Visits and Day Care) have the same **Show calendar** button. Tap days to add or remove them; press and hold a day to add every day since the last one tapped. Each picked day gets a row with its visits, duration and AM/PM (or Drop off / Collection for Day Care) and the product picked for it. The staff app's Boarding & Day Care "New booking" screen still books one day or one stay at a time.

If a product isn't available on that kind of day (weekday, weekend or bank holiday), you get a warning first. Bank holidays and annual leave are set in Settings > Invoice/Quotes.

Visit prices come from **Settings > Bookings > Visits**, which maps 1 or 2 visits on a weekday, weekend or bank holiday to a product.

## Monthly invoicing

**Generate Invoice** gathers every uninvoiced booking in the month, groups it per customer into line items, and shows a running total of what's selected. It offers to add new bookings to a customer's existing open invoice instead of creating another one: their lines (and any travel) are added to that invoice's Item Table, a line for the same item at the same price just gaining quantity, and its due date moves later if the bookings run past it. Travel is charged per visit and per walk, following the customer's **Travel Chargeable for Visits** and **Travel Chargeable for Walks** settings (see [Customers and pets](Customers-and-Pets#travel)).

Each customer card shows the customer's dog names under their name. The calendar button beside the total opens a month calendar of just that customer's bookings, coloured like the Bookings calendar, with already-invoiced days ticked.

The create button next to it invoices just that customer, whether or not they're ticked. For a new invoice it asks whether to **Save as Draft**, **Create & Send** (email it now), **Schedule Send** (opens the usual Schedule Send dialog; cancelling that leaves a draft) or **Mark as Sent** (no email). If an existing invoice is picked in their dropdown, it asks the same about that invoice once the bookings are added: **Just Add**, **Add & Send**, and, while the invoice is still a draft or scheduled, **Add & Schedule Send** or **Add & Mark as Sent**. The customer then drops off the list so **Confirm & Create** doesn't invoice them twice.

Invoice due dates never come before the payment terms allow. See [Invoicing and finance](Invoicing-and-Finance).
