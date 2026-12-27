// Help guide: forms and compliance, then invoices, payments, expenses,
// income, bank accounts and reports.
import { Arrow, Figure, Label, Node, Stages } from './diagrams';
import { Callout, Card, Section, Table } from './parts';

export function Forms() {
  return (
    <Section
      eyebrow="Compliance"
      title="Forms"
      where={['Settings › Forms', 'Customer › Forms']}
      lede="One drag-and-drop form builder makes every form in the system: pre-check-in, check-in, check-out, incident reports, the dog intake risk assessment, consent forms and anything else you need."
    >
      <Figure
        viewBox="0 0 940 160"
        minWidth={720}
        label="Build a form in Settings, send it to a customer as a link, the customer fills it in, and the answers are saved on their Forms tab with a PDF."
      >
        <Node x={10} y={40} w={190} h={70} title="Build" lines={['Settings › Forms,', 'pages and fields']} />
        <Arrow x1={202} y1={75} x2={236} y2={75} />
        <Node x={240} y={40} w={200} h={70} title="Send or fill in" lines={['emailed link, or filled', 'in by staff on the spot']} />
        <Arrow x1={442} y1={75} x2={476} y2={75} />
        <Node x={480} y={40} w={200} h={70} tone="hub" title="Answers saved" lines={['on the customer\'s', 'Forms tab']} />
        <Arrow x1={682} y1={75} x2={716} y2={75} tone="acc" />
        <Node x={720} y={40} w={200} h={70} tone="strong" title="PDF" lines={['branded, with the terms', 'as a numbered list']} />
      </Figure>
      <div className="help-cards">
        <Card title="Field types">
          <p>Display text (or the live terms / declaration), today's date, date and time, text, long text, number, toggle, single and multiple choice, photo upload, medication list, signature, and repeating groups.</p>
        </Card>
        <Card title="Placeholders">
          <p>Use <code>{'{{customerName}}'}</code> or <code>{'{{firstName}}'}</code> in a form, and they are filled in once it is sent to a known customer.</p>
        </Card>
        <Card title="Where forms are used">
          <p>Settings › Boarding picks the forms used for pre-check-in, check-in, check-out and incident reports. Any other form can be sent from a customer's Forms tab.</p>
        </Card>
      </div>
    </Section>
  );
}

export function RiskAssessments() {
  return (
    <Section
      eyebrow="Compliance"
      title="Risk assessments, policies and checklists"
      where={['Boarding & DayCare › Risk Assessments', 'Policies', 'Checklists']}
      lede="The compliance paperwork lives alongside the bookings, and reminds you when anything is due for review."
    >
      <h3>Risk assessments</h3>
      <Figure
        viewBox="0 0 940 210"
        minWidth={720}
        label="A risk assessment moves from draft to review to live. Live assessments get a next review date and staff are notified when it is due. Each risk is scored likelihood times severity: up to 6 is low, up to 14 medium, 15 and above high."
      >
        <Node x={10} y={30} w={140} h={50} rx={25} title="Draft" />
        <Arrow x1={152} y1={55} x2={196} y2={55} />
        <Node x={200} y={30} w={140} h={50} rx={25} tone="hub" title="Review" />
        <Arrow x1={342} y1={55} x2={386} y2={55} tone="acc" />
        <Node x={390} y={30} w={140} h={50} rx={25} tone="goodbox" title="Live" />
        <Arrow d="M430,82 C425,135 495,135 490,84" />
        <Label x={460} y={150} anchor="middle">review due: staff are notified;</Label>
        <Label x={460} y={166} anchor="middle">press Review to move the date on</Label>

        <Label x={600} y={26} cls="d-h">Scoring each risk</Label>
        <Label x={600} y={46}>Likelihood (1–5) × Severity (1–5)</Label>
        <Node x={600} y={60} w={100} h={44} rx={8} tone="low" title="1–6" lines={['Low']} titleClass="d-t" />
        <Node x={710} y={60} w={100} h={44} rx={8} tone="med" title="7–14" lines={['Medium']} titleClass="d-t" />
        <Node x={820} y={60} w={100} h={44} rx={8} tone="high" title="15–25" lines={['High']} titleClass="d-t" />
        <Label x={10} y={190}>Every change is kept in the assessment's audit trail. Import a Word document (Import from Word), export to PDF, or attach an assessment to a customer.</Label>
      </Figure>
      <div className="help-cards">
        <Card title="Policies">
          <p>Versioned documents. Publishing a version asks the chosen staff (or all) to read and sign it; <strong>Remind</strong> nudges anyone who hasn't. Only the latest version can be signed. When the review date comes round, everyone is asked to review it again; once they all have, the next review date moves on. <strong>Start Review</strong> (Actions) begins that review early.</p>
        </Card>
        <Card title="Checklists">
          <p>Templates in Settings › Boarding, for boarding or day care, with a complete-by time. <strong>Auto assign</strong> adds them to every day with a matching booking. Staff tick items, add notes and sign off. A reminder goes an hour before the deadline.</p>
        </Card>
        <Card title="Dog intake risk assessment">
          <p>A form on the customer's Forms tab, built from the paper RA6 form. Its scores use the same Low / Medium / High bands.</p>
        </Card>
      </div>
    </Section>
  );
}

export function Training() {
  return (
    <Section
      eyebrow="Compliance"
      title="Staff training"
      where={['Staff Training › Training Admin', 'My Training']}
      lede="Build training modules, assign them, and see at a glance who is up to date."
    >
      <Figure viewBox="0 0 940 130" minWidth={720} label="Build a module, assign it to staff with a deadline, staff work through the content and take a quiz, and the Audit and Compliance view shows everyone's status.">
        <Stages
          x={10}
          y={30}
          w={208}
          gap={28}
          perRow={4}
          stages={[
            { title: 'Build the module', sub: 'video, reading, PDF, questions' },
            { title: 'Assign', sub: 'who, deadline, review' },
            { title: 'Staff complete it', sub: 'random quiz, pass mark', tone: 'hub' },
            { title: 'Audit & Compliance', sub: 'everyone\'s status', tone: 'goodbox' },
          ]}
        />
      </Figure>
      <p>Training Admin needs the <code>training.manage</code> permission. Overdue training and review dates notify staff.</p>
    </Section>
  );
}

export function Invoices() {
  return (
    <Section
      eyebrow="Money"
      title="Invoices and quotes"
      where={['Invoices & Quotes', 'Staff app › Business › Invoicing']}
      lede="Invoices and quotes are built from products, numbered automatically, and sent as an email with a link the customer can open without signing in."
    >
      <Figure
        viewBox="0 0 980 300"
        minWidth={760}
        label="Invoice statuses: Draft can be sent, scheduled or marked as sent. Scheduled sends at the chosen time. Sent becomes Overdue a day after the due date, and Paid once payments reach the total."
        caption="Scheduled sends are checked every minute and overdue every hour. Cancelled can be set from any status. Deleting a payment moves a Paid invoice back to Sent."
      >
        <rect x={10} y={10} width={420} height={34} rx={8} className="d-hub" />
        <Label x={220} y={32} cls="d-a" anchor="middle">Lines follow booking changes automatically</Label>
        <rect x={450} y={10} width={520} height={34} rx={8} className="d-box" />
        <Label x={710} y={32} anchor="middle">Lines frozen. Edit by hand; the customer app shows "Invoice updated"</Label>

        <Node x={20} y={130} w={130} h={50} rx={25} title="Draft" />
        <Node x={270} y={70} w={140} h={50} rx={25} title="Scheduled" />
        <Node x={520} y={130} w={120} h={50} rx={25} tone="strong" title="Sent" />
        <Node x={790} y={70} w={140} h={50} rx={25} tone="warnbox" title="Overdue" />
        <Node x={790} y={200} w={140} h={50} rx={25} tone="goodbox" title="Paid" />

        <Arrow d="M150,145 Q200,105 266,98" />
        <Label x={160} y={104}>Schedule Send</Label>
        <Arrow d="M410,98 Q470,110 520,145" />
        <Label x={448} y={98}>at the chosen time</Label>
        <Arrow d="M290,122 Q220,160 154,162" />
        <Label x={196} y={184}>cancel schedule</Label>
        <Arrow x1={150} y1={168} x2={516} y2={168} tone="acc" />
        <Label x={250} y={212} cls="d-t">Send (emails it)</Label>
        <Label x={250} y={230} cls="d-t">Mark as Sent (no email)</Label>
        <Arrow d="M640,145 Q720,105 786,98" />
        <Label x={660} y={104}>a day past due</Label>
        <Arrow d="M640,168 Q720,210 786,222" tone="acc" />
        <Label x={640} y={232}>payments reach total</Label>
        <Arrow x1={860} y1={122} x2={860} y2={196} />
        <Label x={868} y={164}>paid late</Label>
      </Figure>

      <Table
        head={['Action', 'What it does']}
        rows={[
          ['Send', 'Shows a preview, then emails the customer a link. The customer app gets a "New invoice" notice. The Activity trail records when it is opened.'],
          ['Schedule Send', 'Pick a date and time. Cancelling puts it back to Draft.'],
          ['Mark as Sent', 'For an invoice given another way. Nothing is emailed.'],
          ['Request Deposit', 'Emails a deposit request for the percentage in Settings › Business Info.'],
          ['Update Invoice', 'Reprices the lines with the customer\'s Pricing Override (Customer Defaults). It lists each line that would change, old and new price, and the new total, before you confirm. Other lines, quantities and discounts are left alone. On an invoice already sent it warns first; send it again afterwards. A paid invoice that now costs more goes back to Sent.'],
          ['Payments', 'Record money against it (next section).'],
          ['Tick Bookings', 'Tag calendar bookings to this invoice. A Draft or Scheduled invoice\'s lines follow; a sent one is flagged with the change.'],
          ['Overdue Payment', 'Sends a reminder for an unpaid invoice past its due date. Reminders also go out automatically at 2, 4, 7 and 10 days overdue (9am to 6pm), then the invoice is flagged Very Overdue with no more emails. Turn them off for one customer on Customer Defaults.'],
          ['Activity', 'Created, sent, read, payments, reminders and schedule changes.'],
        ]}
      />
      <div className="help-cards">
        <Card title="Numbers and terms">
          <p>Numbers follow Settings › Business Info › Document Numbering. Payment terms in Settings › Invoice/Quotes set the due date, never earlier than the terms allow.</p>
        </Card>
        <Card title="The PDF">
          <p>Designed in the PDF template designer (Settings › Invoice/Quotes), with your bank details and a payment QR code.</p>
        </Card>
        <Card title="Quotes">
          <p>The customer accepts or declines from the emailed link or the customer app. Accepting turns it into an invoice and puts its bookings on the calendar.</p>
          <p>The Visits and Day Care sections have the same <strong>Show calendar</strong> as New Booking for picking separate days. The quote and its PDF list every day with its time and visits.</p>
        </Card>
        <Card title="Filters">
          <p>"Partly paid" and "Outstanding" aren't statuses; they are worked out from the payments. Quick filters and a date filter narrow the list.</p>
        </Card>
      </div>
    </Section>
  );
}

export function Payments() {
  return (
    <Section
      eyebrow="Money"
      title="Payments, credit notes and where money goes"
      where={['Invoice › Payments', 'Financial › Payments', 'Financial › Credit Notes']}
      lede="Every pound in or out is recorded against a bank account, so the balances and statements always add up."
    >
      <Figure
        viewBox="0 0 980 300"
        minWidth={780}
        label="A payment raises the invoice's paid amount and the bank balance. A credit note lowers both. Other income raises the bank balance with no invoice. An expense lowers it. A transfer moves money between your own accounts."
        caption="The arrows show what each kind of record changes. Deleting any of them reverses exactly what it did."
      >
        <Label x={20} y={24}>INVOICES</Label>
        <Label x={400} y={24}>WHAT YOU RECORD</Label>
        <Label x={790} y={24}>BANK ACCOUNTS</Label>

        <Node x={20} y={90} w={190} h={110} tone="strong" title="Invoice" lines={['total', 'paid so far', 'balance due']} />

        <Node x={360} y={40} w={240} h={44} tone="goodbox" title="Payment" titleClass="d-t" />
        <Node x={360} y={98} w={240} h={44} tone="warnbox" title="Credit note (a refund)" titleClass="d-t" />
        <Node x={360} y={156} w={240} h={44} tone="goodbox" title="Other income (no invoice)" titleClass="d-t" />
        <Node x={360} y={214} w={240} h={44} tone="warnbox" title="Expense" titleClass="d-t" />

        <Node x={760} y={60} w={200} h={80} tone="hub" title="Current account" lines={['running balance']} />
        <Node x={760} y={180} w={200} h={70} tone="hub" title="Savings / pot" lines={['running balance']} />

        <Arrow x1={358} y1={62} x2={214} y2={120} tone="acc" />
        <Label x={250} y={80} cls="d-g">+ paid</Label>
        <Arrow x1={358} y1={120} x2={214} y2={160} tone="warn" />
        <Label x={250} y={160} cls="d-w">− paid</Label>

        <Arrow x1={602} y1={62} x2={756} y2={84} tone="acc" />
        <Label x={680} y={64} cls="d-g">+</Label>
        <Arrow x1={602} y1={120} x2={756} y2={102} tone="warn" />
        <Label x={680} y={124} cls="d-w">−</Label>
        <Arrow x1={602} y1={178} x2={756} y2={116} tone="acc" />
        <Label x={680} y={160} cls="d-g">+</Label>
        <Arrow x1={602} y1={236} x2={756} y2={128} tone="warn" />
        <Label x={672} y={210} cls="d-w">−</Label>
        <Arrow x1={860} y1={142} x2={860} y2={176} both />
        <Label x={870} y={164}>Bank Transfer</Label>
        <Label x={20} y={288}>When payments reach the total the invoice turns Paid and the customer is told. A credit note can move it back to Sent.</Label>
      </Figure>
      <ul>
        <li><strong>Recording a payment</strong>: date, amount, charges (card fees), method and the bank account it went into. The staff app can take a card payment with the SumUp reader.</li>
        <li><strong>Already paid?</strong> If the invoice is already paid you are asked before another payment is recorded, and the server refuses a second one without that confirmation.</li>
        <li><strong>After a payment</strong> you're offered the Thank You for Payment email, and can email a PDF receipt.</li>
        <li><strong>Deposits</strong>: Request Deposit on an invoice, or Request deposit / Request full payment / Deposit not required on a boarding booking. Accepted Visits quotes request theirs automatically.</li>
        <li><strong>Credit notes</strong> are refunds: they lower what has been paid on the invoice and take the money out of the chosen account.</li>
      </ul>
      <Callout kind="tip" title="Before recording a payment,">
        refresh the invoice and check its Payments, especially if someone else might be recording the same bank transfer in the staff app.
      </Callout>
    </Section>
  );
}

export function Expenses() {
  return (
    <Section
      eyebrow="Money"
      title="Expenses and receipts"
      where={['Financial › Expenses', 'Financial › Uploads', 'Staff app › Financial']}
      lede="Record what the business spends, with a photo or PDF of the receipt, and find any receipt again later."
    >
      <div className="help-cards">
        <Card title="Expenses tab">
          <p>Date, payee, category, account, description, amount and receipt. Filter the list, and export an expense to PDF. Refunded expenses are watermarked and marked <code>[R]</code>.</p>
        </Card>
        <Card title="Uploads tab">
          <p>Every expense that has a receipt, in one place: view it, or email it (for example to your accountant). Receipts are added and changed on the Expenses tab.</p>
        </Card>
        <Card title="Staff app">
          <p>Add an expense on the go and scan the receipt with the phone's camera.</p>
        </Card>
        <Card title="Set-up">
          <p>Categories, vendors, payment methods and bank accounts are in Settings › Finance, with CSV import and export.</p>
        </Card>
      </div>
    </Section>
  );
}

export function OtherIncome() {
  return (
    <Section
      eyebrow="Money"
      title="Other income"
      where={['Financial › Payments']}
      lede="Money that comes in without an invoice: a refund from a supplier, bank interest, a one-off sale."
    >
      <p>Record who it was from, a description, the amount and the bank account. It adds to that account's balance, appears on its statement, and counts as income in the reports. It is listed with the payments, newest first.</p>
    </Section>
  );
}

export function BankAccounts() {
  return (
    <Section
      eyebrow="Money"
      title="Bank accounts and transfers"
      where={['Financial › Bank Accounts', 'Financial › Bank Transfers', 'Settings › Finance']}
      lede="Each account has a running balance and a monthly statement that looks like your bank's own."
    >
      <Figure
        viewBox="0 0 900 220"
        minWidth={680}
        label="A statement starts with the opening balance for the month, lists each payment, other income, expense, credit note and transfer in date order with a running balance, and ends with the closing balance."
      >
        <rect x={10} y={10} width={880} height={200} rx={12} className="d-box" />
        <Label x={30} y={40} cls="d-h">Current account · November</Label>
        <Label x={860} y={40} cls="d-a" anchor="end">Opening £2,140.00</Label>
        <line x1={30} y1={54} x2={870} y2={54} className="d-axis" />
        {[
          ['3 Nov', 'Payment PAY00041 · INV00031', '+ £94.50', '£2,234.50', 'd-g'],
          ['7 Nov', 'Expense · Dog food', '− £62.10', '£2,172.40', 'd-w'],
          ['12 Nov', 'Other income · Bank interest', '+ £3.20', '£2,175.60', 'd-g'],
          ['18 Nov', 'Transfer to Savings', '− £500.00', '£1,675.60', 'd-w'],
          ['21 Nov', 'Credit note CN00004 · refund', '− £20.00', '£1,655.60', 'd-w'],
        ].map(([d, t, a, b, c], i) => (
          <g key={d}>
            <Label x={30} y={78 + i * 24}>{d}</Label>
            <Label x={110} y={78 + i * 24} cls="d-t">{t}</Label>
            <Label x={700} y={78 + i * 24} cls={c} anchor="end">{a}</Label>
            <Label x={860} y={78 + i * 24} cls="d-t" anchor="end">{b}</Label>
          </g>
        ))}
        <line x1={30} y1={196} x2={870} y2={196} className="d-axis" />
      </Figure>
      <ul>
        <li>The Bank Accounts tab shows a tile per account. Click one for its statement, pick the month, and export it.</li>
        <li>An account has a type (bank, savings or pot), sort code and account number, and a one-off <strong>opening balance and date</strong>. Setting a new opening balance re-works the balance from that date.</li>
        <li><strong>Bank Transfers</strong> move money between your own accounts. They are not income or expenses. Use the pencil on a transfer to change its date, reference, accounts or amount; both balances are corrected for you.</li>
        <li>Mark one account as the default in Settings › Finance; it is picked for you when adding expenses and other income.</li>
      </ul>
    </Section>
  );
}

export function Reports() {
  return (
    <Section
      eyebrow="Money"
      title="Reports and the financial snapshot"
      where={['Reports', 'Financial › Snapshot']}
      lede="See how the business is doing, and drill into any figure to see what makes it up."
    >
      <Table
        head={['Report', 'What it shows']}
        rows={[
          ['P/L', 'Income (payments net of charges, plus other income, minus credit notes) against expenses, per month.'],
          ['Expense Summary by Category', 'Totals per category for a date range. Click a category for its expenses.'],
          ['Income by Category', 'Income per product for a date range. Each payment is split across the products on the invoice it paid, credit notes are taken off the same way, and other income has its own line. Click an amount to see what makes it up.'],
          ['Income Summary by Customer', 'Income per customer for a date range. Click a customer to see what makes it up.'],
          ['Income', 'Invoices due between Date From and Date To, with a toggle to include drafts.'],
        ]}
      />
      <p>The <strong>Snapshot</strong> on the Financial page is a set of cards you can drag into any order: receivables, cash flow, projected flow, income against expenses, top expenses, bank accounts and expected revenue. Expected revenue and the projection use customers' regular days and pricing overrides.</p>
    </Section>
  );
}
