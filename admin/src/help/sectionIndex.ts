// The Help guide's sections in reading order: each one's id (used for the
// contents list and #help-<id> anchors), its contents group and title.
import type { HelpSectionDef } from './parts';
import { Overview, Journey, Customers, Pets } from './sectionsStart';
import { Calendar, BookingToInvoice, GenerateInvoices, Boarding, PreBoarding, StayForms } from './sectionsBookings';
import { Forms, RiskAssessments, Training, Invoices, Payments, Expenses, OtherIncome, BankAccounts, Reports } from './sectionsMoney';
import { Communications, StaffApp, CustomerApps, SettingsGuide, Permissions, RecycleBin, Routines } from './sectionsApps';

export const SECTIONS: HelpSectionDef[] = [
  { id: 'overview', group: 'Getting started', title: 'How it all fits together', Component: Overview },
  { id: 'journey', group: 'Getting started', title: 'Enquiry to paid invoice', Component: Journey },
  { id: 'customers', group: 'People', title: 'Enquiries and customers', Component: Customers },
  { id: 'pets', group: 'People', title: 'Pets', Component: Pets },
  { id: 'calendar', group: 'Bookings', title: 'The calendar', Component: Calendar },
  { id: 'booking-to-invoice', group: 'Bookings', title: 'From booking to invoice', Component: BookingToInvoice },
  { id: 'generate-invoices', group: 'Bookings', title: 'Generate Invoices', Component: GenerateInvoices },
  { id: 'boarding', group: 'Boarding & Day Care', title: 'Boarding and day care', Component: Boarding },
  { id: 'pre-boarding', group: 'Boarding & Day Care', title: 'Pre-boarding questionnaire', Component: PreBoarding },
  { id: 'stay-forms', group: 'Boarding & Day Care', title: 'Check-in, check-out and incidents', Component: StayForms },
  { id: 'forms', group: 'Compliance', title: 'Forms', Component: Forms },
  { id: 'risk-assessments', group: 'Compliance', title: 'Risk assessments, policies, checklists', Component: RiskAssessments },
  { id: 'training', group: 'Compliance', title: 'Staff training', Component: Training },
  { id: 'invoices', group: 'Money', title: 'Invoices and quotes', Component: Invoices },
  { id: 'payments', group: 'Money', title: 'Payments and credit notes', Component: Payments },
  { id: 'expenses', group: 'Money', title: 'Expenses and receipts', Component: Expenses },
  { id: 'other-income', group: 'Money', title: 'Other income', Component: OtherIncome },
  { id: 'bank-accounts', group: 'Money', title: 'Bank accounts and transfers', Component: BankAccounts },
  { id: 'reports', group: 'Money', title: 'Reports and snapshot', Component: Reports },
  { id: 'communications', group: 'Apps and messages', title: 'Communications', Component: Communications },
  { id: 'staff-app', group: 'Apps and messages', title: 'The staff app', Component: StaffApp },
  { id: 'customer-apps', group: 'Apps and messages', title: 'Customer app and portal', Component: CustomerApps },
  { id: 'settings', group: 'Admin', title: 'Settings', Component: SettingsGuide },
  { id: 'permissions', group: 'Admin', title: 'Staff and permissions', Component: Permissions },
  { id: 'recycle-bin', group: 'Admin', title: 'Recycle bin', Component: RecycleBin },
  { id: 'routines', group: 'Admin', title: 'Everyday routines', Component: Routines },
];
