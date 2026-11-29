import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { Document, Schema as MongooseSchema, Types } from 'mongoose';
import { Product } from '../../products/schemas/product.schema';

export enum CustomerStatus {
  PENDING = 'pending',
  ACTIVE = 'active',
  INACTIVE = 'inactive',
  // Set by staff on an already-registered customer to prompt them to review and
  // refresh their details via the same public registration link. Distinct from
  // PENDING (a brand-new lead that's never completed registration).
  UPDATE_INFO = 'update_info',
}

@Schema({ _id: false })
class EmergencyContact {
  @Prop({ default: false })
  sameAsClient: boolean;

  // firstName/surname are the source of truth; `name` is computed from them
  // by CustomersService on every create/update (see customer-format.util.ts).
  @Prop()
  firstName?: string;

  @Prop()
  surname?: string;

  @Prop()
  name?: string;

  // address1/town/postcode etc. are the source of truth; `address` is computed
  // from them by CustomersService on every create/update.
  @Prop()
  address1?: string;

  @Prop()
  address2?: string;

  @Prop()
  town?: string;

  @Prop()
  county?: string;

  @Prop()
  postcode?: string;

  @Prop()
  address?: string;

  @Prop()
  phoneNumber?: string;

  @Prop()
  email?: string;
}
const EmergencyContactSchema = SchemaFactory.createForClass(EmergencyContact);

@Schema({ _id: false })
class EmergencyVetAuthorisation {
  @Prop()
  signedName?: string;

  @Prop()
  signatureImage?: string;

  @Prop()
  signedAt?: Date;
}
const EmergencyVetAuthorisationSchema = SchemaFactory.createForClass(EmergencyVetAuthorisation);

@Schema({ _id: false })
class EmergencyVet {
  @Prop({ required: true })
  practiceName: string;

  // address1/town/postcode etc. are the source of truth; `address` is computed
  // from them by CustomersService on every create/update.
  @Prop()
  address1?: string;

  @Prop()
  address2?: string;

  @Prop()
  town?: string;

  @Prop()
  county?: string;

  @Prop()
  postcode?: string;

  @Prop()
  address?: string;

  @Prop({ required: true })
  telephone: string;

  @Prop()
  email?: string;

  @Prop({ type: EmergencyVetAuthorisationSchema })
  authorisation?: EmergencyVetAuthorisation;

  // Computed from `!!authorisation?.signedName` by CustomersService, kept for
  // existing boolean consumers (e.g. the mobile app doesn't read this at all,
  // but other backend/admin code may).
  @Prop()
  alternativeVetAuthorised?: boolean;
}
const EmergencyVetSchema = SchemaFactory.createForClass(EmergencyVet);

@Schema({ _id: false })
class SecurityArrangements {
  @Prop({ default: false })
  keysProvided: boolean;

  // Stored as ciphertext (iv:authTag:data) via EncryptionService — never plain text at rest.
  @Prop()
  alarmInstructionsEncrypted?: string;

  @Prop()
  furtherInformation?: string;
}
const SecurityArrangementsSchema = SchemaFactory.createForClass(SecurityArrangements);

@Schema({ _id: false })
class Agreement {
  @Prop()
  signedName?: string;

  @Prop()
  signatureImage?: string;

  @Prop()
  signedAt?: Date;

  @Prop()
  date?: Date;

  // Snapshotted from BusinessInfo.termsVersion/termsDocumentDate at the moment
  // of signing (server-side, not client-supplied) so the record always shows
  // which terms revision this customer actually agreed to, even if the
  // business's terms are updated later.
  @Prop()
  termsVersion?: string;

  @Prop()
  termsDocumentDate?: string;
}
const AgreementSchema = SchemaFactory.createForClass(Agreement);

// Customer-portal credentials — hashed, never plain text, and never returned
// by ordinary queries (the whole sub-doc is `select: false`, so staff/customer
// endpoints that read a Customer don't leak it; PortalAuthService explicitly
// selects it with `.select('+portalCredentials')`).
@Schema({ _id: false })
export class PortalCredentials {
  // bcrypt hash of the customer's chosen password.
  @Prop()
  passwordHash?: string;

  // First-time-login 6-digit code (hashed) + its expiry.
  @Prop()
  loginCodeHash?: string;

  @Prop()
  loginCodeExpiresAt?: Date;

  // Password-reset 6-digit code (hashed) + its expiry.
  @Prop()
  resetCodeHash?: string;

  @Prop()
  resetCodeExpiresAt?: Date;

  // Web portal sign-in (PortalWebLoginService), step 1: the emailed 6-digit
  // code (hashed), its short expiry, and how many wrong guesses it has had.
  @Prop()
  webCodeHash?: string;

  @Prop()
  webCodeExpiresAt?: Date;

  @Prop()
  webCodeAttempts?: number;

  // Step 2: the one-time step token handed out once the code checks out
  // (sha256, not bcrypt -- it's 32 random bytes, not guessable), its expiry,
  // and wrong phone-digit guesses against it.
  @Prop()
  webStepHash?: string;

  @Prop()
  webStepExpiresAt?: Date;

  @Prop()
  webStepAttempts?: number;

  // App set-up/reset for an additional user (see PortalUser): wrong guesses at
  // the last 3 digits of their mobile against the current code.
  @Prop()
  phoneAttempts?: number;
}
const PortalCredentialsSchema = SchemaFactory.createForClass(PortalCredentials);

// Customer Defaults > Pricing Override: a per-customer unit price for one
// product, used in place of the product's standard price whenever that
// product goes onto this customer's invoices or quotes.
@Schema({ _id: false })
export class PricingOverride {
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: Product.name, required: true })
  product: Types.ObjectId;

  @Prop({ required: true, min: 0 })
  price: number;
}
const PricingOverrideSchema = SchemaFactory.createForClass(PricingOverride);

// An additional person staff have given access to this customer's account in
// the app/web portal (Customer Defaults > Mobile App Access > "Add additional
// access"). They see exactly what the customer sees, but sign in with their own
// email and are checked against their own mobile number (last 3 digits) when
// they set up/reset their password in the app and on every web sign-in.
@Schema({ timestamps: true })
export class PortalUser {
  _id?: Types.ObjectId;

  @Prop({ required: true })
  name: string;

  @Prop({ required: true })
  email: string;

  @Prop({ required: true })
  phoneNumber: string;

  @Prop()
  lastLoginAt?: Date;

  @Prop({ type: PortalCredentialsSchema, default: {} })
  credentials?: PortalCredentials;

  createdAt?: Date;
}
const PortalUserSchema = SchemaFactory.createForClass(PortalUser);

@Schema({ timestamps: true })
export class Customer extends Document {
  // firstName/surname are the source of truth; `name` is computed from them
  // by CustomersService on every create/update. Both stay optional at the
  // schema level so staff can pre-create a minimal lead (name + email only);
  // the public intake form fills in the rest and CustomersService enforces
  // completeness before flipping status to active.
  @Prop()
  firstName?: string;

  @Prop()
  surname?: string;

  @Prop({ required: true })
  name: string;

  // address1/town/postcode etc. are the source of truth; `address` is computed
  // from them by CustomersService on every create/update.
  @Prop()
  address1?: string;

  @Prop()
  address2?: string;

  @Prop()
  town?: string;

  @Prop()
  county?: string;

  @Prop()
  postcode?: string;

  @Prop()
  address?: string;

  @Prop()
  phoneNumber?: string;

  @Prop({ required: true })
  email: string;

  @Prop({ type: EmergencyContactSchema })
  emergencyContact?: EmergencyContact;

  @Prop({ type: EmergencyVetSchema })
  emergencyVet?: EmergencyVet;

  @Prop({ type: SecurityArrangementsSchema, default: {} })
  security: SecurityArrangements;

  @Prop({ type: AgreementSchema, default: {} })
  agreement: Agreement;

  @Prop({ type: String, enum: CustomerStatus, default: CustomerStatus.PENDING })
  status: CustomerStatus;

  // Settings > Customer Defaults (Customer Detail > "Customer Defaults" tab).
  // Not referenced by anything yet beyond being staff-editable preferences --
  // Default Product has no wired behaviour so far; the travel pair drives
  // DocumentFormModal auto-adding one line item on a new invoice (admin-side
  // only, not enforced here); regularDays is stored for a future feature.
  @Prop({ type: MongooseSchema.Types.ObjectId, ref: Product.name })
  defaultProduct?: Types.ObjectId;

  // Travel Chargeable for Visits (the original flag, so existing customers
  // keep it): one travel line per Visit.
  @Prop({ default: false })
  travelChargeable?: boolean;

  // Travel Chargeable for Walks: one travel line per dog walk. Shares
  // travelProduct with Visits.
  @Prop({ default: false })
  travelChargeableWalks?: boolean;

  @Prop({ type: MongooseSchema.Types.ObjectId, ref: Product.name })
  travelProduct?: Types.ObjectId;

  @Prop({ type: [String], default: [] })
  regularDays?: string[];

  @Prop({ type: [PricingOverrideSchema], default: [] })
  pricingOverrides?: PricingOverride[];

  // Customer Defaults > Overdue Reminders: off stops the automatic overdue
  // reminder emails for this customer (Overdue Payment by hand still works,
  // and their invoices are still flagged Very Overdue).
  @Prop({ default: false })
  overdueRemindersOff?: boolean;

  // Customer app (portal) access. `portalActive` is toggled by staff (Customer
  // Defaults > Customer Portal) and is safe to expose; credentials live in the
  // hidden sub-doc below.
  @Prop({ default: false })
  portalActive?: boolean;

  // Last time the customer signed in to the app (set on login/set-password) --
  // surfaced on the admin's Mobile App Access card. Stateless JWT means there's
  // no live "session"; this is the honest signal of when they last logged in.
  @Prop()
  portalLastLoginAt?: Date;

  @Prop({ type: PortalCredentialsSchema, select: false })
  portalCredentials?: PortalCredentials;

  // Additional people with the same app access (see PortalUser). Hidden like
  // portalCredentials, since each entry carries its own credentials; the
  // admin's Mobile App Access card reads them via the portal status endpoint.
  @Prop({ type: [PortalUserSchema], select: false })
  portalUsers?: PortalUser[];
}

export const CustomerSchema = SchemaFactory.createForClass(Customer);
