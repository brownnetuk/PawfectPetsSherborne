// Help guide: getting started, customers and pets.
import { Arrow, Figure, Label, Node, Stages } from './diagrams';
import { Callout, Card, Section, Table } from './parts';

export function Overview() {
  return (
    <Section
      eyebrow="Getting started"
      title="How it all fits together"
      lede="Pawfect Pets is one server with one database, and five apps that read and write it. Anything you change in one place shows up everywhere else straight away."
    >
      <Figure
        viewBox="0 0 960 370"
        label="The admin dashboard and staff app are used by staff; the customer app, customer portal and intake links are used by customers. All of them talk to one server, which sends email through Microsoft 365 and push notifications through Apple."
        caption="Staff work in the admin dashboard and the staff app. Customers only ever see the customer app, the portal, and the links they're emailed."
      >
        <Label x={20} y={24}>STAFF</Label>
        <Label x={480} y={24} anchor="middle">THE SERVER</Label>
        <Label x={710} y={24}>CUSTOMERS</Label>

        <Node x={20} y={50} w={230} h={74} title="Admin dashboard" lines={['This website, at a desk.', 'Everything can be done here.']} />
        <Node x={20} y={150} w={230} h={64} title="Staff app" lines={['iPhone, out on walks and visits']} />
        <Node x={20} y={244} w={230} h={44} tone="ghost" title="SumUp card reader" titleClass="d-t" />

        <Node
          x={360}
          y={50}
          w={240}
          h={210}
          tone="brand"
          title="Pawfect Pets server"
          lines={['One database of customers,', 'pets, bookings, invoices,', 'payments, forms and staff.', '', 'Runs scheduled jobs: sends,', 'reminders, overdue checks.']}
        />

        <Node x={710} y={40} w={230} h={58} title="Customer app" lines={['iPhone: details, invoices, quotes']} />
        <Node x={710} y={112} w={230} h={58} title="Customer portal" lines={['Same thing in a web browser']} />
        <Node x={710} y={184} w={230} h={76} title="Emailed links" lines={['Registration, forms, pre-boarding,', 'invoice and quote pages', '(no sign-in needed)']} />

        <Node x={300} y={300} w={170} h={50} tone="hub" title="Email" lines={['Microsoft 365 mailbox']} />
        <Node x={490} y={300} w={170} h={50} tone="hub" title="Push notifications" lines={['Apple, to both apps']} />

        <Arrow x1={252} y1={90} x2={356} y2={110} both />
        <Arrow x1={252} y1={182} x2={356} y2={200} both />
        <Arrow x1={135} y1={216} x2={135} y2={240} />
        <Arrow x1={604} y1={90} x2={706} y2={69} both />
        <Arrow x1={604} y1={150} x2={706} y2={141} both />
        <Arrow x1={604} y1={220} x2={706} y2={222} both />
        <Arrow x1={420} y1={262} x2={395} y2={296} tone="acc" />
        <Arrow x1={540} y1={262} x2={565} y2={296} tone="acc" />
      </Figure>

      <h3>Finding your way around the dashboard</h3>
      <Table
        head={['Sidebar', 'What it is for']}
        rows={[
          ['Boarding & DayCare', 'Overnight stays and day care: dashboard, pre-boarding, bookings, occupancy, check in / out, incidents, risk assessments, policies, checklists.'],
          ['Enquiries', 'New enquiries. Make a quote straight away, or convert the enquiry into a customer.'],
          ['Communications', 'Chat with customers, push messages, bulk email.'],
          ['Customers', 'Every customer, their pets, bookings, invoices, notes, forms and history.'],
          ['Calendar', 'Walks, visits, day care, boarding and appointments. Generate the month\'s invoices.'],
          ['Invoices & Quotes', 'Create, send, schedule, record payments, request deposits.'],
          ['Financial', 'Snapshot, payments, expenses, credit notes, transfers, bank accounts, receipt uploads.'],
          ['Reports', 'Profit and loss, expenses by category, income by customer, income due.'],
          ['Staff Training', 'Build training modules, assign them and see who has passed.'],
          ['Settings', 'Everything you can configure.'],
          ['Help', 'This guide.'],
        ]}
      />
      <Callout title="Permissions, not hidden pages.">
        Every signed-in staff member can open every page. If your role doesn't allow something (deleting an invoice, say), the button still shows but you get an error message when you press it.
      </Callout>
    </Section>
  );
}

export function Journey() {
  return (
    <Section
      eyebrow="Getting started"
      title="A customer, from enquiry to paid invoice"
      lede="This is the whole path a new customer takes. Each step is explained in its own section further down."
    >
      <Figure
        viewBox="0 0 940 170"
        minWidth={760}
        label="Ten stages: enquiry, lead customer, registration, active, pre-boarding, quote, booking, the stay, invoice, payment."
        caption="Pre-boarding is only for boarding and day care. Walk and visit customers go straight from active to a quote or a booking."
      >
        <Stages
          x={10}
          y={14}
          w={164}
          gap={24}
          stages={[
            { title: 'Enquiry', sub: 'Enquiries page' },
            { title: 'Lead customer', sub: 'status: pending' },
            { title: 'Registration', sub: 'intake link + signature' },
            { title: 'Active customer', sub: 'staff approve', tone: 'hub' },
            { title: 'Pre-boarding', sub: 'Suitable / Not suitable' },
            { title: 'Quote', sub: 'emailed, accepted' },
            { title: 'Bookings', sub: 'on the calendar', tone: 'hub' },
            { title: 'The stay', sub: 'check in, observe, out' },
            { title: 'Invoice', sub: 'sent with a link' },
            { title: 'Paid', sub: 'thank-you email', tone: 'goodbox' },
          ]}
        />
      </Figure>
      <ol>
        <li><strong>Enquiry.</strong> Log it on the Enquiries page. From there you can create a quote at once or press <strong>Convert to Customer</strong>.</li>
        <li><strong>Lead.</strong> A new customer starts as <em>pending</em> and is emailed a registration link.</li>
        <li><strong>Registration.</strong> The customer fills in the intake wizard: their details, emergency contact, vet, pets, security and the signed agreement. A PDF of it is saved to their record and a copy is emailed to them.</li>
        <li><strong>Active.</strong> You check the record and set it to <em>active</em>. You can turn on app access now too.</li>
        <li><strong>Pre-boarding</strong> (boarding only). A questionnaire scores each dog as Suitable or Not suitable.</li>
        <li><strong>Quote and booking.</strong> Send a quote; when it is accepted the bookings appear on the calendar and its invoice is created. Or book directly from the calendar.</li>
        <li><strong>The stay.</strong> Pre-check-in form goes out automatically, then check-in, observations, any incident reports, and check-out.</li>
        <li><strong>Invoice and payment.</strong> The invoice is emailed with a link. Record the payment and send the thank-you email.</li>
      </ol>
    </Section>
  );
}

export function Customers() {
  return (
    <Section
      eyebrow="People"
      title="Enquiries and customers"
      where={['Enquiries', 'Customers', 'Staff app › Customers']}
      lede="A customer record holds everything about one household: contact details, vet, security, the signed agreement, their pets, and their own prices and travel settings."
    >
      <h3>Ways a customer is created</h3>
      <ul>
        <li><strong>Customers › New customer</strong>: name and email, and whether to email the registration link now.</li>
        <li><strong>Enquiries › Convert to Customer</strong>: copies the enquiry across and removes the enquiry.</li>
        <li>The customer registers themselves from the intake site's home page.</li>
        <li>The <strong>+</strong> button on the staff app's Customers tab.</li>
      </ul>

      <Figure
        viewBox="0 0 880 180"
        minWidth={640}
        label="Customer statuses: pending becomes active once registered and approved. Active can be sent a Request Update, which sets update info until they resubmit. Active customers can be set inactive."
        caption="Click the status badge at the top of a customer's record to change it by hand."
      >
        <Node x={20} y={62} w={180} h={58} title="Pending" lines={['A lead, not registered yet']} />
        <Node x={330} y={62} w={180} h={58} tone="hub" title="Active" lines={['A current customer']} />
        <Node x={650} y={10} w={210} h={58} title="Update info" lines={['Asked to re-check details']} />
        <Node x={650} y={112} w={210} h={58} tone="ghost" title="Inactive" lines={['On the Inactive tab']} />
        <Arrow x1={202} y1={91} x2={326} y2={91} tone="acc" />
        <Label x={264} y={82} anchor="middle">registers, you approve</Label>
        <Arrow d="M512,78 Q580,30 646,36" />
        <Label x={560} y={36} anchor="middle">Request Update</Label>
        <Arrow d="M646,52 Q590,80 514,92" />
        <Label x={598} y={92} anchor="middle">resubmits</Label>
        <Arrow d="M512,108 Q580,140 646,140" />
        <Label x={566} y={150} anchor="middle">no longer a customer</Label>
      </Figure>

      <h3>The customer record</h3>
      <Table
        head={['Tab', 'What is in it']}
        rows={[
          ['Customer Defaults', 'Mobile app access (and additional people), default product, Travel, Pricing Override, regular days.'],
          ['Overview', 'Client details, emergency contact, emergency vet, security codes (behind Reveal), the signed agreement.'],
          ['Pets', 'Each pet: view, edit, copy or move to another customer, delete.'],
          ['Bookings', 'This customer\'s bookings, grouped by stay.'],
          ['Invoices', 'This customer\'s invoices, and New invoice.'],
          ['Notes', 'Your team\'s CRM notes, calls, emails and tasks, with pictures.'],
          ['Activity', 'The automatic history of every change, and an income chart.'],
          ['Forms', 'Forms sent to the customer and their answers, including the dog intake risk assessment.'],
        ]}
      />

      <div className="help-cards">
        <Card title="Travel">
          <p><strong>Travel Chargeable for Visits</strong> adds one travel line per visit. <strong>Travel Chargeable for Walks</strong> adds one per walk. Both use the same travel product. Day care and boarding never carry travel.</p>
        </Card>
        <Card title="Pricing Override">
          <p>Give this customer their own price for a product. It is used everywhere a line is added for them: the item table, booking prompts, Generate Invoices, the staff app and revenue figures. Existing invoices are not repriced on their own: use <strong>Actions › Update Invoice</strong> on an invoice to bring it in line.</p>
        </Card>
        <Card title="Regular days">
          <p>The weekdays a dog normally comes. They drive the <strong>Recommended</strong> list on the calendar's day panel and the income projections.</p>
        </Card>
        <Card title="Security codes">
          <p>Alarm and key-safe codes are stored encrypted. Only staff with the <code>customers.viewSecurity</code> permission can press <strong>Reveal</strong>.</p>
        </Card>
      </div>

      <Callout kind="warn" title="Deleting a customer.">
        It is blocked while they still have pets, bookings, invoices, quotes or notes. <strong>Force delete</strong> removes all of it (needs <code>customers.manage</code>). Everything goes to the Recycle Bin first, so it can be restored.
      </Callout>
    </Section>
  );
}

export function Pets() {
  return (
    <Section
      eyebrow="People"
      title="Pets"
      where={['Customer › Pets', 'Customer app › Details']}
      lede="Every pet belongs to one customer. Customers can add and update their own pets from the app, the portal or an Add a pet link."
    >
      <div className="help-cards">
        <Card title="Health">
          <ul>
            <li>Vaccination status and expiry, with a photo of the card</li>
            <li>Neutered, microchip, insurance</li>
            <li>Allergies and medication (dose, frequency, who gives it)</li>
          </ul>
        </Card>
        <Card title="Behaviour">
          <ul>
            <li>Temperament and any aggression</li>
            <li>Travel and livestock behaviour</li>
            <li>Walking on or off lead</li>
          </ul>
        </Card>
        <Card title="Off-lead consent">
          <p>Dogs walked off lead need a signed consent. The wording comes from Settings › Business Info, with the dog's name filled in.</p>
        </Card>
        <Card title="Copy or move">
          <p>A dog shared by two households can be <strong>copied</strong> to another customer, and stays linked until you choose <strong>Unlink from copy</strong>. <strong>Move</strong> hands it over completely.</p>
        </Card>
      </div>
    </Section>
  );
}
