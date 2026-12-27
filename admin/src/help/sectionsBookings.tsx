// Help guide: the calendar, how bookings reach invoices, Generate Invoices,
// boarding and day care, pre-boarding and the forms around a stay.
import { Arrow, Figure, Label, Node, Num, Stages } from './diagrams';
import { Callout, Card, Section, Table, Tag } from './parts';

export function Calendar() {
  return (
    <Section
      eyebrow="Bookings"
      title="The calendar"
      where={['Calendar', 'Staff app › Bookings']}
      lede="Walks, visits, day care, boarding and staff appointments all live on one calendar. Each entry is one day, one dog (or one group of pets for a visit), one product and a quantity."
    >
      <div className="help-cards">
        <Card title="Walks" tone="walk">
          <p>Added from the day panel (<strong>Add Dog</strong> or <strong>Recommended</strong>). You pick the walk product and quantity.</p>
        </Card>
        <Card title="Visits" tone="visit">
          <p>Added with <strong>New Booking</strong> over a date range: 1 or 2 visits a day, 20, 30 or 40 minutes. The product is picked from Settings › Bookings.</p>
          <p><strong>Show calendar</strong> lets you click separate days instead (Shift+click adds every day in between). Each day gets its own visits, length and AM/PM in the Dates and products table, and its product is picked for you. A 2-visit day has a length for the AM visit and one for the PM visit: if they differ, it books as two single visits (one AM, one PM) with the 1-visit product for each length.</p>
        </Card>
        <Card title="Day Care" tone="daycare">
          <p>AM drop-off and PM collection is a Full Day; anything else is a Half Day. A second dog uses the 2nd-dog rate. <strong>Show calendar</strong> books several days at once, each Full or Half Day.</p>
        </Card>
        <Card title="Boarding" tone="boarding">
          <p>A stay is split into one booking per billable day, plus a pick-up marker. See Boarding &amp; Day Care below.</p>
        </Card>
        <Card title="Appointments" tone="appt">
          <p>Staff appointments with a reminder push beforehand. Never billed.</p>
        </Card>
      </div>

      <h3>Reading the calendar</h3>
      <ul>
        <li>Switch between <strong>This Week</strong> and <strong>This Month</strong>, and move with ← Today →. The coloured pills filter each kind on and off.</li>
        <li>A <strong>✓</strong> on an entry means it is tagged to an invoice. No tick means it hasn't been billed yet.</li>
        <li>Annual leave days are crossed out. Bank holidays and leave are set in Settings › Invoice/Quotes.</li>
        <li>Click a day to open the <strong>day panel</strong>: that day's revenue, every entry (editable), <strong>Recommended</strong> dogs whose regular days include this weekday, and <strong>Add Dog</strong>.</li>
        <li>If a product isn't available on that kind of day (weekday, weekend or bank holiday) you are warned before it is booked.</li>
      </ul>
      <Callout kind="tip" title="Day revenue.">
        The figure under the date is everything booked that day at its price (with pricing overrides) plus travel, counted the same way Generate Invoices would. It ignores the filter pills.
      </Callout>
    </Section>
  );
}

export function BookingToInvoice() {
  return (
    <Section
      eyebrow="Bookings and money"
      title="From booking to invoice"
      lede="There are five places a booking can be created and six routes that put it onto an invoice. Understanding the invoice tag explains almost everything."
    >
      <Callout title="The one idea that explains everything.">
        Every calendar booking has an <strong>invoice tag</strong>: empty, or an invoice number. An invoice doesn't point back at the bookings; it keeps its own <strong>copied lines</strong> (item, quantity, price). So billing a booking properly needs both: the booking is tagged <em>and</em> a line goes on the invoice.
      </Callout>

      <Figure
        viewBox="0 0 1040 390"
        minWidth={820}
        label="Five places create calendar bookings. Six routes move them onto an invoice, which keeps its own copied lines."
        caption="Numbers 1 to 5 are where bookings come from. Letters A to F are the routes onto an invoice. Both are explained in the tables below."
      >
        <Label x={10} y={22}>WHERE BOOKINGS START</Label>
        <Label x={330} y={22}>THE CALENDAR</Label>
        <Label x={590} y={22}>ROUTES ONTO AN INVOICE</Label>
        <Label x={880} y={22}>THE INVOICE</Label>

        {[
          ['New Booking dialog', 'Calendar or a customer\'s Bookings tab'],
          ['Day panel: Add Dog, Recommended', 'Walks and one-off items, plus travel'],
          ['Staff app', 'Bookings tab, Visits sheet, Boarding'],
          ['Boarding & DayCare: + New booking', 'Gets a BK reference and its own invoice'],
          ['Customer accepts a quote', 'Email link or customer app'],
        ].map(([t, s], i) => {
          const y = 38 + i * 62;
          return (
            <g key={t}>
              <Node x={10} y={y} w={256} h={50} align="start" title={t} lines={[s]} titleClass="d-t" />
              <Num cx={266} cy={y + 25} n={i + 1} r={10} />
              <Arrow x1={278} y1={y + 25} x2={326} y2={y + 25} />
            </g>
          );
        })}

        <rect x={330} y={38} width={200} height={298} rx={12} className="d-hub" />
        <Label x={430} y={64} cls="d-h" anchor="middle">Calendar bookings</Label>
        <Node x={350} y={80} w={160} h={34} rx={6} tone="walk" title="Walk · Rosie · Tue" titleClass="d-t" />
        <Node x={350} y={122} w={160} h={34} rx={6} tone="visit" title="Visit · Bramble · Wed" titleClass="d-t" />
        <Node x={350} y={164} w={160} h={34} rx={6} tone="daycare" title="Day Care · Milo · Thu" titleClass="d-t" />
        <Node x={350} y={206} w={160} h={34} rx={6} tone="boarding" title="Boarding · Luna · Fri" titleClass="d-t" />
        <Label x={430} y={266} anchor="middle">one day · one product · quantity</Label>
        <Label x={430} y={286} cls="d-a" anchor="middle">invoice tag: empty or INV…</Label>
        <Label x={430} y={308} anchor="middle">✓ on the calendar = tagged</Label>

        {[
          ['A', '"Add to an invoice?" prompt'],
          ['B', 'Generate Invoices (monthly)'],
          ['C', 'Built straight away (4 and 5)'],
          ['D', 'Tick bookings on an invoice'],
          ['E', 'Editing an invoiced booking'],
          ['F', 'Automatic line updates'],
        ].map(([l, t], i) => {
          const y = 38 + i * 50;
          return (
            <g key={l}>
              <Arrow x1={532} y1={y + 20} x2={586} y2={y + 20} />
              <rect x={590} y={y} width={240} height={40} rx={8} className="d-box" />
              <Num cx={610} cy={y + 20} n={l} r={10} />
              <Label x={630} y={y + 25} cls="d-t">{t}</Label>
              <Arrow x1={832} y1={y + 20} x2={876} y2={100 + i * 34} tone="acc" />
            </g>
          );
        })}

        <rect x={880} y={80} width={150} height={220} rx={12} className="d-strong" />
        <Label x={955} y={106} cls="d-h" anchor="middle">INV00031</Label>
        <line x1={896} y1={118} x2={1014} y2={118} className="d-axis" />
        <Label x={896} y={140}>30 Min Walk × 8</Label>
        <Label x={896} y={160}>1 Visit Weekday × 4</Label>
        <Label x={896} y={180}>Travel × 12</Label>
        <line x1={896} y1={194} x2={1014} y2={194} className="d-axis" />
        <Label x={896} y={214} cls="d-t">Status: Draft</Label>
        <Label x={896} y={236}>→ Sent → Paid</Label>
        <Label x={896} y={264}>lines follow its</Label>
        <Label x={896} y={280}>ticked bookings</Label>

        <Label x={10} y={372}>Customers can't book directly in the portal or customer app. Their only way in is accepting a quote (5).</Label>
      </Figure>

      <h3>Where bookings are created</h3>
      <Table
        head={['Where', 'What you can book', 'What happens about the invoice']}
        rows={[
          [<><Tag>1</Tag>New Booking</>, 'Visits over a date range, Day Care, or a Boarding stay.', <>Straight after saving it asks <strong>"Add to an invoice?"</strong> (route A). "Not now" leaves them untagged for Generate Invoices.</>],
          [<><Tag>2</Tag>Day panel</>, 'Add Dog and Recommended. Mostly walks.', <>No invoice question. Travel is added if the customer is travel-chargeable. They wait, untagged, for <strong>Generate Invoices</strong> (route B).</>],
          [<><Tag>3</Tag>Staff app</>, 'Bookings quick-add, the Visits sheet, New Boarding Booking.', 'The Visits sheet asks the same invoice question. A booking\'s summary has Create invoice. The staff app\'s Generate Invoices always makes new invoices.'],
          [<><Tag>4</Tag>Boarding &amp; DayCare</>, 'A Day Care day or Boarding stay with a BK reference.', <>Its invoice is created at once as a Draft with every day tagged (route C).</>],
          [<><Tag>5</Tag>Quote accepted</>, 'Whatever the quote planned.', <>The quote becomes an invoice and the bookings arrive already tagged (route C). A Visits quote sends its deposit request automatically.</>],
        ]}
      />

      <h3>The six routes onto an invoice</h3>
      <Table
        head={['Route', 'How it works', 'Tags', 'Adds lines']}
        rows={[
          [<><Tag>A</Tag>Invoice prompt</>, <>After New Booking. Lists the customer's open invoices; <strong>this month's latest open invoice is ticked for you</strong>. Or "Create a new draft". Matching lines go up in quantity and the due date moves later if needed.</>, <span key="k1" className="help-yes">Yes</span>, <span key="k2" className="help-yes">Yes</span>],
          [<><Tag>B</Tag>Generate Invoices</>, 'One month at a time. Picks up every untagged booking, groups per customer, one line per product plus travel. See the next section.', <span key="k3" className="help-yes">Yes</span>, <span key="k4" className="help-yes">Yes</span>],
          [<><Tag>C</Tag>Built straight away</>, 'Boarding & DayCare bookings and accepted quotes create the invoice and bookings together. Amending a stay\'s dates rebuilds its lines, but refuses if the new total would drop below what\'s been paid.', <span key="k5" className="help-yes">Yes</span>, <span key="k6" className="help-yes">Yes</span>],
          [<><Tag>D</Tag>Tick bookings</>, <>Open the invoice, <strong>Bookings on this invoice › Tick bookings</strong> (or Actions › Tick Bookings). Tick to tag, untick to untag. A Draft or Scheduled invoice's lines follow straight away; a sent one is flagged instead.</>, <span key="k7" className="help-yes">Yes</span>, 'Draft / Scheduled'],
          [<><Tag>E</Tag>Editing a booking</>, 'Reopen and save. The days go back on the same invoice. Lines follow while Draft or Scheduled; once sent, the invoice is flagged with what changed.', <span key="k9" className="help-yes">Yes</span>, 'Draft / Scheduled'],
          [<><Tag>F</Tag>Automatic updates</>, 'Change a tagged booking\'s product, quantity or day, or delete it, and a Draft or Scheduled invoice\'s lines and dates change to match. See the flow below.', 'n/a', 'Draft / Scheduled'],
        ]}
      />

      <Figure
        viewBox="0 0 980 200"
        minWidth={760}
        label="When a booking changes: no tag, nothing happens. Tagged to a sent, overdue or paid invoice: the invoice is flagged with the change. Tagged to a draft or scheduled invoice: the lines are rebuilt from its bookings and travel recounted."
        caption="Route F. Moving a booking to another day only changes the dates printed under its line."
      >
        <Node x={10} y={60} w={180} h={56} title="Booking changed" lines={['product, quantity, day or deleted']} titleClass="d-t" />
        <Arrow x1={192} y1={88} x2={236} y2={88} />
        <Node x={240} y={60} w={160} h={56} tone="hub" title="Has an invoice tag?" titleClass="d-t" />
        <Arrow x1={320} y1={118} x2={320} y2={150} />
        <Label x={328} y={140}>no</Label>
        <Label x={320} y={170} anchor="middle">Nothing to update. Generate</Label>
        <Label x={320} y={186} anchor="middle">Invoices bills it as it is now.</Label>
        <Arrow x1={402} y1={88} x2={456} y2={88} />
        <Label x={418} y={80}>yes</Label>
        <Node x={460} y={60} w={190} h={56} tone="hub" title="Invoice Draft or" lines={['Scheduled?']} titleClass="d-t" />
        <Arrow x1={555} y1={118} x2={555} y2={150} />
        <Label x={564} y={140}>no (sent, overdue, paid)</Label>
        <Label x={555} y={170} cls="d-w" anchor="middle">Left as sent, flagged "Bookings changed".</Label>
        <Label x={555} y={186} cls="d-w" anchor="middle">Update &amp; resend, bill the difference, or dismiss.</Label>
        <Arrow x1={652} y1={88} x2={706} y2={88} tone="acc" />
        <Label x={668} y={80} cls="d-a">yes</Label>
        <Node x={710} y={52} w={260} h={72} tone="strong" title="Lines rebuilt from the bookings:" lines={['one per product, travel recounted.', 'Your own lines are never touched.']} titleClass="d-t" />
      </Figure>

      <Figure
        viewBox="0 0 980 240"
        minWidth={760}
        label="Billed correctly only when tagged and on the invoice. A tag without a line is never billed. A line without a tag is billed twice."
        caption="Invoices from before lines followed bookings can still look like the middle or right case: opening one shows a red 'lines don't match' warning with the fix."
      >
        {[
          { x: 10, head: 'Right', tag: 'tag INV00026', tagCls: 'd-a', inv: 'strong', line: 'Walk × 1', lineCls: 'd-a', arrow: 'acc', out: ['Billed once.', 'Calendar shows ✓.'], outCls: 'd-g' },
          { x: 340, head: 'Tag, no line', tag: 'tag INV00026', tagCls: 'd-a', inv: 'warnbox', line: 'no walk line', lineCls: 'd-w', arrow: 'warn', out: ['Never billed.', 'Shows ✓, so Generate Invoices skips it.'], outCls: 'd-w' },
          { x: 670, head: 'Line, no tag', tag: 'tag empty', tagCls: 'd-w', inv: 'warnbox', line: 'Walk × 1', lineCls: 'd-a', arrow: 'none', out: ['Billed twice.', 'Typed by hand, so Generate bills it again.', 'Fix: the warning offers to link them.'], outCls: 'd-w' },
        ].map((p) => (
          <g key={p.head}>
            <Label x={p.x} y={22} cls="d-h">{p.head}</Label>
            <rect x={p.x} y={40} width={130} height={50} rx={6} className="d-walk" />
            <Label x={p.x + 65} y={62} cls="d-t" anchor="middle">Walk · 3 Nov</Label>
            <Label x={p.x + 65} y={80} cls={p.tagCls} anchor="middle">{p.tag}</Label>
            {p.arrow !== 'none' && <Arrow x1={p.x + 132} y1={65} x2={p.x + 172} y2={65} tone={p.arrow as 'acc' | 'warn'} />}
            <rect x={p.x + 176} y={34} width={120} height={96} rx={8} className={`d-${p.inv}`} />
            <Label x={p.x + 236} y={56} cls="d-t" anchor="middle">INV00026</Label>
            <Label x={p.x + 188} y={80}>Boarding × 2</Label>
            <Label x={p.x + 188} y={98} cls={p.lineCls}>{p.line}</Label>
            {p.out.map((o, i) => (
              <Label key={o} x={p.x} y={160 + i * 18} cls={i === 0 ? p.outCls : 'd-s'}>{o}</Label>
            ))}
          </g>
        ))}
      </Figure>

      <h3>Watch for</h3>
      <ul>
        <li><strong>Sent invoices stay as sent.</strong> A booking change after sending flags the invoice ("Bookings changed" in the list) with three choices: <strong>Update &amp; resend</strong> rebuilds the lines and emails it again, <strong>Bill the difference</strong> puts the extra on a new draft invoice, <strong>Dismiss</strong> keeps it as it is.</li>
        <li><strong>Day panel walks wait for Generate Invoices.</strong> If it isn't run for that month, they are never billed. A missing ✓ is the sign.</li>
        <li><strong>Each booking line lists its days.</strong> "Biscuit · 8 walks: Tue 3, Thu 5 … Nov" prints under the line on screen, in the email and on the PDF, with a month calendar of the booked days. Customers can check exactly what they're paying for.</li>
        <li><strong>Older invoices may not match.</strong> If a line charges for more or fewer than are tagged, the open invoice says so and offers the likely fix: link the missing bookings, rebuild the lines, or leave it as it is.</li>
        <li><strong>Prices are copied when the line is made.</strong> Changing a product price or an override only affects new lines.</li>
        <li><strong>Check which invoice is picked.</strong> Both the prompt and Generate Invoices can add to any open invoice, including one about something else.</li>
      </ul>
    </Section>
  );
}

export function GenerateInvoices() {
  return (
    <Section
      eyebrow="Bookings and money"
      title="Generate Invoices"
      where={['Calendar › Generate Invoice', 'Staff app › Bookings']}
      lede="The month-end job. It gathers every untagged booking in a month and turns it into invoice lines, one customer at a time."
    >
      <Figure
        viewBox="0 0 960 200"
        minWidth={760}
        label="Pick a month; untagged bookings are grouped per customer; choose new invoice or add to an existing one; then create all ticked customers or one at a time with send options."
      >
        <Node x={10} y={30} w={170} h={70} title="1. Pick a month" lines={['Only untagged bookings', 'in that month appear']} />
        <Arrow x1={182} y1={65} x2={216} y2={65} />
        <Node x={220} y={30} w={200} h={70} tone="hub" title="2. Grouped per customer" lines={['one line per product,', 'plus travel, override prices']} />
        <Arrow x1={422} y1={65} x2={456} y2={65} />
        <Node x={460} y={30} w={210} h={70} title="3. Choose per customer" lines={['New invoice, or', 'Add to INV… (any open one)']} />
        <Arrow x1={672} y1={50} x2={716} y2={36} tone="acc" />
        <Arrow x1={672} y1={82} x2={716} y2={118} tone="acc" />
        <Node x={720} y={8} w={230} h={56} tone="strong" title="Confirm & Create" lines={['every ticked customer at once']} />
        <Node x={720} y={92} w={230} h={74} tone="strong" title="Card's create button" lines={['just this customer, then: Draft,', 'Send, Schedule Send or Mark as Sent']} />
        <Label x={10} y={140}>Customers with a fully paid invoice for the month start unticked.</Label>
        <Label x={10} y={158}>The calendar button on each card shows that customer's month, with invoiced days ticked.</Label>
        <Label x={10} y={186} cls="d-a">Due date: the customer's last booked day, or later if their payment terms say so.</Label>
      </Figure>
      <Callout kind="warn" title="Leave the dropdown on New invoice">
        unless you really mean to add to an existing one. The dropdown offers every open invoice the customer has, from any month, so it is easy to add walks to a boarding invoice by mistake. Check the subject and date shown in the dropdown first. If you do pick a Draft or Scheduled one, its lines are worked out again from everything tagged to it, so nothing is added twice; untick a booking on the invoice to take it back off.
      </Callout>
      <Callout kind="tip" title="Forgot a month?">
        Generate Invoices works one month at a time. Pick the earlier month and run it again; anything already tagged is skipped, so nothing is billed twice.
      </Callout>
    </Section>
  );
}

export function Boarding() {
  return (
    <Section
      eyebrow="Boarding & Day Care"
      title="Boarding and day care bookings"
      where={['Boarding & DayCare', 'Staff app › Boarding']}
      lede="Overnight stays and day care have their own page with a booking reference (like BK00015), an invoice of their own, and forms for every stage of the stay."
    >
      <Table
        head={['Tab', 'What it is for']}
        rows={[
          ['Dashboard', 'Today\'s AM, PM and overnight numbers against capacity, projected income, arriving, departing, day care today, upcoming.'],
          ['Pre-Boarding', 'Eligibility questionnaires sent to new owners, with scores.'],
          ['Bookings', 'Current, Complete and Archive. Open one for its detail page.'],
          ['Occupancy', 'A week or month grid of who is in each section, with a 24-hour timeline per day.'],
          ['Check In / Check Out', 'Scheduled and actual drop-off and pick-up for every booking, who did it, and the form. Export to PDF or email it.'],
          ['Incident Reports', 'Every incident report across all bookings.'],
          ['Risk Assessments, Policies, Checklists', 'See the Compliance sections.'],
        ]}
      />

      <h3>The nine stages of a booking</h3>
      <Figure
        viewBox="0 0 940 180"
        minWidth={760}
        label="Quote, Confirmed, Invoice raised, Payment received, Pre-check-in, Checked in, In progress, Checked out, Invoice paid."
        caption="The stage is worked out automatically from what has happened. You can override it from the booking page. Once checked out and paid, the booking is read-only."
      >
        <Stages
          x={10}
          y={14}
          w={164}
          gap={24}
          stages={[
            { title: 'Quote' },
            { title: 'Confirmed' },
            { title: 'Invoice raised' },
            { title: 'Payment received' },
            { title: 'Pre-check-in', tone: 'hub' },
            { title: 'Checked in', tone: 'boarding' },
            { title: 'In progress', tone: 'boarding' },
            { title: 'Checked out', tone: 'boarding' },
            { title: 'Invoice paid', tone: 'goodbox' },
          ]}
        />
      </Figure>

      <h3>How a stay is billed</h3>
      <div className="help-cards">
        <Card title="Boarding" tone="boarding">
          <ul>
            <li>Every full 24 hours from drop-off is one boarding day.</li>
            <li>Up to 12 hours left over is a Half Day; more than 12 is another full day.</li>
            <li>Only the 2nd dog gets the 2nd-dog rate.</li>
          </ul>
        </Card>
        <Card title="Day Care" tone="daycare">
          <ul>
            <li>AM drop-off + PM collection = Full Day.</li>
            <li>Anything else = Half Day.</li>
            <li>Never charged travel.</li>
          </ul>
        </Card>
      </div>
      <Figure
        viewBox="0 0 960 220"
        minWidth={760}
        label="A stay from Friday 10:00 to Monday 16:00 bills three boarding days and a half day. A stay ending Monday 10:00 bills three boarding days and a pick-up marker."
        caption="Each block is one calendar booking. The marker on the pick-up day only shows the dog on the calendar; it is never billed."
      >
        {['Fri', 'Sat', 'Sun', 'Mon', 'Tue'].map((d, i) => (
          <g key={d}>
            <Label x={140 + i * 180} y={22} cls="d-t" anchor="middle">{d}</Label>
            <line x1={50 + i * 180} y1={32} x2={50 + i * 180} y2={196} className="d-axis" />
          </g>
        ))}
        <line x1={950} y1={32} x2={950} y2={196} className="d-axis" />
        {[0, 1].map((row) => {
          const y = 62 + row * 80;
          return (
            <g key={row}>
              <Label x={50} y={y - 10}>{row === 0 ? 'Drop off Fri 10:00, pick up Mon 16:00 (78 hours)' : 'Drop off Fri 10:00, pick up Mon 10:00 (exactly 72 hours)'}</Label>
              {[0, 1, 2].map((d) => (
                <Node key={d} x={125 + d * 180} y={y} w={178} h={34} rx={6} tone="boarding" title={`Boarding day ${d + 1}`} titleClass="d-t" />
              ))}
              {row === 0 ? (
                <>
                  <rect x={665} y={y} width={45} height={34} rx={6} className="d-daycare" />
                  <Label x={720} y={y + 22} cls="d-t">6h left = Half Day</Label>
                </>
              ) : (
                <>
                  <rect x={665} y={y} width={80} height={34} rx={6} className="d-ghost" />
                  <Label x={755} y={y + 22} cls="d-t">pick-up marker</Label>
                </>
              )}
            </g>
          );
        })}
      </Figure>

      <h3>The booking page</h3>
      <ul>
        <li><strong>Booking Confirmation</strong>: a branded PDF with the booking information and terms from Settings › Boarding. Email it to the customer.</li>
        <li><strong>Amend dates</strong> once invoiced. An unsent invoice is updated to match.</li>
        <li><strong>Invoice card</strong>: totals, paid so far, balance, Add payment, Request deposit, Request full payment, or Deposit not required.</li>
        <li><strong>Forms, observations and incident reports</strong> for the stay (next sections).</li>
      </ul>
      <Callout kind="tip" title="Prices">
        come from the products mapped in Settings › Bookings: half day, full day, per day and the 2nd-dog rates.
      </Callout>
    </Section>
  );
}

export function PreBoarding() {
  return (
    <Section
      eyebrow="Boarding & Day Care"
      title="Pre-boarding questionnaire"
      where={['Boarding & DayCare › Pre-Boarding', 'Settings › Pre-Boarding']}
      lede="Before a dog's first stay, the owner answers an eligibility questionnaire. It is scored automatically."
    >
      <Figure
        viewBox="0 0 940 170"
        minWidth={720}
        label="Staff create the form with the owner's name, email and number of dogs. The owner answers one page per dog. Answers are scored; the result is Suitable or Not suitable, and some answers fail a dog outright."
      >
        <Node x={10} y={40} w={190} h={70} title="New Form" lines={['owner name, email,', 'number of dogs']} />
        <Arrow x1={202} y1={75} x2={236} y2={75} />
        <Node x={240} y={40} w={200} h={70} title="Owner answers" lines={['one page per dog,', 'on an emailed link']} />
        <Arrow x1={442} y1={75} x2={476} y2={75} />
        <Node x={480} y={40} w={170} h={70} tone="hub" title="Scored" lines={['each answer has points,', 'some auto-fail']} />
        <Arrow x1={652} y1={60} x2={716} y2={36} tone="acc" />
        <Arrow x1={652} y1={92} x2={716} y2={118} tone="warn" />
        <Node x={720} y={10} w={200} h={52} tone="goodbox" title="Suitable" />
        <Node x={720} y={92} w={200} h={52} tone="warnbox" title="Not suitable" />
      </Figure>
      <p>The sections, questions, follow-up questions, scores and auto-fail answers are all edited in <strong>Settings › Pre-Boarding</strong>.</p>
    </Section>
  );
}

export function StayForms() {
  return (
    <Section
      eyebrow="Boarding & Day Care"
      title="Check-in, check-out, observations and incidents"
      where={['Booking page', 'Staff app › Boarding']}
      lede="Every stay has a record of what happened, from the pre-check-in form to the signature at pick-up."
    >
      <Figure
        viewBox="0 0 960 200"
        minWidth={760}
        label="Before the stay the pre-check-in form is sent. At drop-off staff fill in check-in. During the stay they add observations, checklists and any incident reports. At pick-up they fill in check-out."
      >
        <line x1={20} y1={60} x2={940} y2={60} className="d-axis" />
        {[
          { x: 20, t: 'Days before', h: 'Pre-check-in', l: ['sent automatically,', 'or Send now'], tone: 'hub' as const },
          { x: 250, t: 'Drop-off', h: 'Check-in form', l: ['by staff; can need a', 'photo and signature'], tone: 'boarding' as const },
          { x: 480, t: 'During the stay', h: 'Observations', l: ['notes by category,', 'up to 5 photos each'], tone: 'box' as const },
          { x: 710, t: 'Pick-up', h: 'Check-out form', l: ['check-in answers shown;', 'can need a signature'], tone: 'boarding' as const },
        ].map((s) => (
          <g key={s.h}>
            <circle cx={s.x + 10} cy={60} r={6} className="d-brand" />
            <Label x={s.x} y={40} cls="d-a">{s.t}</Label>
            <Node x={s.x} y={80} w={220} h={64} tone={s.tone} title={s.h} lines={s.l} />
          </g>
        ))}
        <Node x={480} y={152} w={220} h={36} tone="warnbox" title="Incident report, if needed" titleClass="d-t" />
      </Figure>
      <div className="help-cards">
        <Card title="Which forms">
          <p>Settings › Boarding chooses the pre-check-in, check-in, check-out and incident report forms, how many days before the stay pre-check-in goes, and whether a photo or signature is required.</p>
        </Card>
        <Card title="Incident reports">
          <p>Add one from the booking page. View it as a branded PDF, edit it, and email it to the customer. Reports stay editable after the stay and are kept on the customer's forms even if the booking is deleted.</p>
        </Card>
        <Card title="Check In / Check Out tab">
          <p>Every booking's scheduled and recorded times, who did it and the form, in one list. Export a date range to PDF or email it.</p>
        </Card>
      </div>
    </Section>
  );
}
