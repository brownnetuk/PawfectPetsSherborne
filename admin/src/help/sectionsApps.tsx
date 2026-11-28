// Help guide: communications, the two phone apps and the portal, settings,
// staff permissions, the recycle bin and everyday routines.
import { Arrow, Figure, Label, Node } from './diagrams';
import { Callout, Card, Section, Table } from './parts';

export function Communications() {
  return (
    <Section
      eyebrow="Apps and messages"
      title="Communications"
      where={['Communications', 'Settings › Email', 'Settings › Email Templates', 'Settings › Notifications']}
      lede="Email goes out from your Microsoft 365 mailbox, and push notifications go to the staff and customer iPhone apps."
    >
      <Table
        head={['Tab', 'What it does']}
        rows={[
          ['Conversations', 'Two-way chat with customers who use the customer app. Unread messages show a badge in the sidebar.'],
          ['Push Messages', 'Send a push to chosen customers, optionally asking them to Acknowledge it, and see who has.'],
          ['Email', 'A bulk email to chosen customers or an Email Group, and who has read it.'],
        ]}
      />
      <div className="help-cards">
        <Card title="Email templates">
          <p>One template per kind of email (invoice, quote, thank you, deposit, overdue, forms, booking confirmation and more), each with variables like <code>{'{{name}}'}</code> and a Preview. If a template is missing, that email fails with a message saying so.</p>
        </Card>
        <Card title="Read receipts">
          <p>Emails carry a tracking pixel, so an invoice's Activity and a bulk email show when they were opened.</p>
        </Card>
        <Card title="Staff notifications">
          <p>The bell, in both the dashboard and staff app: customer activated, appointment reminders, a daily digest, invoice overdue, invoice read, checklist reminders, and review dates. Turn each on or off in Settings › Notifications.</p>
        </Card>
        <Card title="Customer notifications">
          <p>Messages from staff, push messages, new and updated invoices, and invoices becoming overdue.</p>
        </Card>
      </div>
    </Section>
  );
}

export function StaffApp() {
  return (
    <Section
      eyebrow="Apps and messages"
      title="The staff app"
      where={['iPhone app for staff']}
      lede="Most of the dashboard, in your pocket, for walks, visits and the kennels."
    >
      <Figure
        viewBox="0 0 900 140"
        minWidth={680}
        label="To connect the staff app: click your initials in the dashboard to show a QR code, scan it in the app, then sign in with your staff username and password."
      >
        <Node x={10} y={30} w={250} h={70} title="1. Click your initials" lines={['top right of the dashboard:', 'shows the server QR code']} />
        <Arrow x1={262} y1={65} x2={316} y2={65} />
        <Node x={320} y={30} w={250} h={70} title="2. Login with QR code" lines={['in the app, scan it', '(or type the address)']} />
        <Arrow x1={572} y1={65} x2={626} y2={65} tone="acc" />
        <Node x={630} y={30} w={260} h={70} tone="strong" title="3. Sign in" lines={['staff username and password;', 'Remember me for Face ID']} />
      </Figure>
      <Table
        head={['Tab', 'What you can do']}
        rows={[
          ['Customers', 'Search, add, view and edit customers and pets, notes, activity, forms, customer defaults.'],
          ['Business', 'Invoicing (create, send, schedule, payments, reminders), Financial (snapshot, payments, expenses with receipt scanning, transfers, statements), Price List.'],
          ['Bookings', 'Day or week calendar, schedule walks, visits and appointments, generate the month\'s invoices.'],
          ['Boarding', 'Bookings, arriving and departing today, in progress, completed, checklists; arrive / depart forms and observations.'],
          ['Messages', 'Conversations with customers.'],
        ]}
      />
      <Callout kind="tip" title="Card payments.">
        On Record Payment, choose card to take it with the SumUp reader.
      </Callout>
    </Section>
  );
}

export function CustomerApps() {
  return (
    <Section
      eyebrow="Apps and messages"
      title="Customer app and portal"
      where={['Customer › Customer Defaults › Mobile App Access']}
      lede="Customers can see their invoices, quotes and bookings, keep their details and pets up to date, and message you. One switch controls both the iPhone app and the web portal."
    >
      <Figure
        viewBox="0 0 940 230"
        minWidth={720}
        label="Turning on Mobile App Access emails the customer. They sign in to the customer app with an emailed code and a password, or to the portal with an emailed code and the last three digits of their mobile. Additional people can have their own sign-in."
      >
        <Node x={10} y={70} w={210} h={80} tone="brand" title="Mobile App Access" lines={['on the customer record', '(+ additional people)']} />
        <Arrow x1={222} y1={95} x2={316} y2={50} tone="acc" />
        <Arrow x1={222} y1={125} x2={316} y2={170} tone="acc" />
        <Node x={320} y={14} w={280} h={74} title="Customer app (iPhone)" lines={['first time: emailed 6-digit code,', 'then choose a password; Face ID']} />
        <Node x={320} y={134} w={280} h={74} title="Customer portal (browser)" lines={['emailed 6-digit code, then the', 'last 3 digits of their mobile']} />
        <Arrow x1={602} y1={51} x2={676} y2={90} />
        <Arrow x1={602} y1={171} x2={676} y2={130} />
        <Node
          x={680}
          y={40}
          w={250}
          h={140}
          tone="hub"
          title="What they can do"
          lines={['Edit details, vet, security', 'Add and edit pets, consent', 'View invoices and quotes', 'Accept / decline quotes (app)', 'See bookings, message you']}
        />
        <Label x={10} y={222}>Switching access off signs them out of both on their next request.</Label>
      </Figure>
      <ul>
        <li><strong>Additional access</strong> lets a partner or family member sign in for the same customer with their own email.</li>
        <li>The portal is read-only for documents: quotes are accepted in the app or from the emailed link.</li>
        <li>A customer with no mobile number on file can't finish signing in to the portal.</li>
        <li><strong>Delete Account</strong> in the app removes their sign-in, and can ask you to erase their personal data.</li>
        <li>Customers can't make bookings themselves. They book by accepting a quote.</li>
      </ul>
    </Section>
  );
}

export function SettingsGuide() {
  return (
    <Section
      eyebrow="Admin"
      title="Settings"
      where={['Settings']}
      lede="Everything you can configure. Changing settings needs the settings.manage permission; staff and roles need staff.manage."
    >
      <Table
        head={['Tab', 'What is in it']}
        rows={[
          ['Business Info', 'Name, address, logo, Trusted IPs, Terms and Conditions, vet authorisation, off-lead consent and declaration wording, Vet Practices, deposit percentage, QR code URL, document numbering.'],
          ['Staff', 'Staff accounts and Access Permissions (roles).'],
          ['Email', 'The Microsoft 365 connection, a test email, Email Groups.'],
          ['Email Templates', 'One template per kind of email, with variables and preview.'],
          ['Invoice/Quotes', 'Products and their availability, bank holidays, annual leave, the PDF designer, payment terms, bank details, default messages.'],
          ['Bookings', 'Which products price visits, day care and boarding.'],
          ['Boarding', 'Booking reference format, confirmation information and terms, pre-check-in timing, check-in / out and incident forms, checklist templates.'],
          ['Pre-Boarding', 'The questionnaire\'s sections, questions, scores and auto-fail answers.'],
          ['Forms', 'The form builder.'],
          ['Finance', 'Bank accounts, payment methods, expense categories and vendors.'],
          ['Notifications', 'Which staff notifications are sent, and when.'],
          ['Recycle Bin', 'Everything deleted, ready to restore.'],
          ['Help', 'This guide.'],
        ]}
      />
    </Section>
  );
}

export function Permissions() {
  return (
    <Section
      eyebrow="Admin"
      title="Staff accounts and permissions"
      where={['Settings › Staff']}
      lede="Every staff member has their own login. A role decides which of the protected actions they can do; everything else is open to everyone."
    >
      <Table
        head={['Permission', 'Allows']}
        rows={[
          ['customers.manage', 'Deleting customers, their pets or notes.'],
          ['customers.viewSecurity', 'Revealing alarm and key-safe codes.'],
          ['bookings.manage', 'Deleting bookings.'],
          ['invoicing.manage', 'Deleting invoices and quotes.'],
          ['financial.manage', 'Deleting payments, expenses, bank accounts and credit notes.'],
          ['settings.manage', 'Changing Settings.'],
          ['staff.manage', 'Creating and editing staff accounts and roles.'],
          ['training.manage', 'Managing training modules and the compliance audit.'],
          ['recycleBin.purge', 'Permanently deleting from the Recycle Bin.'],
        ]}
      />
      <div className="help-cards">
        <Card title="Break-glass">
          <p>Full access, and exempt from the Trusted IPs list. Keep one so you can always get back in.</p>
        </Card>
        <Card title="Locked">
          <p>Can't sign in at all. Another staff member has to unlock the account.</p>
        </Card>
        <Card title="No role">
          <p>Full access. Give staff a role to limit what they can delete or change.</p>
        </Card>
        <Card title="Sessions">
          <p>12 hours, or 30 days with "Keep me signed in" on the dashboard.</p>
        </Card>
      </div>
    </Section>
  );
}

export function RecycleBin() {
  return (
    <Section
      eyebrow="Admin"
      title="Recycle bin"
      where={['Settings › Recycle Bin']}
      lede="Nothing deleted is lost straight away, whether it was deleted in the dashboard, the staff app or the customer app."
    >
      <Figure
        viewBox="0 0 900 190"
        minWidth={680}
        label="Deleting anything sends it to the Recycle Bin with whatever was deleted along with it. Anyone can restore it, which puts everything back and redoes balances. Permanent deletion needs the recycleBin.purge permission."
      >
        <Node x={10} y={60} w={200} h={64} title="Delete" lines={['a customer, invoice,', 'payment, booking…']} />
        <Arrow x1={212} y1={92} x2={296} y2={92} />
        <Node x={300} y={44} w={260} h={96} tone="hub" title="Recycle Bin" lines={['what was deleted, by whom,', 'and everything deleted with it', '(a customer\'s pets, a booking\'s', 'invoice…)']} />
        <Arrow x1={562} y1={72} x2={646} y2={40} tone="acc" />
        <Arrow x1={562} y1={112} x2={646} y2={144} tone="warn" />
        <Node x={650} y={8} w={240} h={70} tone="goodbox" title="Restore (anyone)" lines={['puts it all back, and redoes', 'paid amounts and balances']} />
        <Node x={650} y={112} w={240} h={70} tone="warnbox" title="Delete permanently" lines={['or Empty bin;', 'needs recycleBin.purge']} />
      </Figure>
      <p>Restore is all-or-nothing. It refuses if the record already exists again, or if the customer or invoice it belongs to is still in the bin (restore that first). Search the bin by name, type, customer or who deleted it.</p>
    </Section>
  );
}

export function Routines() {
  return (
    <Section eyebrow="In short" title="Safe everyday routines" lede="A short checklist that keeps the bookings, invoices and accounts in step.">
      <div className="help-cards">
        <Card title="Every day">
          <ul>
            <li>Check the Boarding &amp; DayCare dashboard for arrivals and departures.</li>
            <li>Fill in check-in and check-out forms as dogs come and go.</li>
            <li>Tick off the day's checklists.</li>
            <li>Answer messages in Communications.</li>
          </ul>
        </Card>
        <Card title="When booking">
          <ul>
            <li>Use New Booking or Boarding &amp; DayCare for visits, day care and stays.</li>
            <li>Read which invoice is ticked on the prompt before pressing Add.</li>
            <li>Add walks from the day panel.</li>
          </ul>
        </Card>
        <Card title="At month end">
          <ul>
            <li>Run Generate Invoices for the month.</li>
            <li>Leave the dropdown on New invoice unless you mean otherwise.</li>
            <li>Check each customer's calendar button, then send.</li>
          </ul>
        </Card>
        <Card title="Money">
          <ul>
            <li>Refresh an invoice before recording a payment.</li>
            <li>Update and resend a sent invoice when its bookings change.</li>
            <li>Add expenses with their receipts as you go.</li>
            <li>Compare the bank statement in Financial with your bank's.</li>
          </ul>
        </Card>
      </div>
    </Section>
  );
}
