import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { AuditLogModule } from '../audit-log/audit-log.module';
import {
  CreditNote,
  CreditNoteSchema,
} from '../credit-notes/schemas/credit-note.schema';
import { Payment, PaymentSchema } from '../payments/schemas/payment.schema';
import {
  BusinessInfo,
  BusinessInfoSchema,
} from '../settings/schemas/business-info.schema';
import {
  EmailTemplate,
  EmailTemplateSchema,
} from '../settings/schemas/email-template.schema';
import { NotificationsModule } from '../notifications/notifications.module';
import { SettingsModule } from '../settings/settings.module';
import { Animal, AnimalSchema } from '../animals/schemas/animal.schema';
import { Customer, CustomerSchema } from '../customers/schemas/customer.schema';
import { DayBooking, DayBookingSchema } from '../day-bookings/schemas/day-booking.schema';
import { Product, ProductSchema } from '../products/schemas/product.schema';
import { VisitMapping, VisitMappingSchema } from '../settings/schemas/visit-mapping.schema';
import { InvoiceBookingsService } from './invoice-bookings.service';
import { InvoicePricingService } from './invoice-pricing.service';
import { InvoicesController } from './invoices.controller';
import { InvoicesService } from './invoices.service';
import { Invoice, InvoiceSchema } from './schemas/invoice.schema';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Invoice.name, schema: InvoiceSchema },
      { name: BusinessInfo.name, schema: BusinessInfoSchema },
      // Read-only, for InvoicesService.remove()'s delete guard -- registered
      // directly (not by importing PaymentsModule/CreditNotesModule) since
      // both of those already import InvoicesModule the other way round.
      { name: Payment.name, schema: PaymentSchema },
      { name: CreditNote.name, schema: CreditNoteSchema },
      // For seeding the payment_overdue template in onModuleInit().
      { name: EmailTemplate.name, schema: EmailTemplateSchema },
      // Read-only (bar DayBooking.invoice), for InvoiceBookingsService: the
      // bookings linked to an invoice and what their lines should be.
      { name: DayBooking.name, schema: DayBookingSchema },
      { name: Customer.name, schema: CustomerSchema },
      { name: Product.name, schema: ProductSchema },
      { name: VisitMapping.name, schema: VisitMappingSchema },
      { name: Animal.name, schema: AnimalSchema },
    ]),
    SettingsModule,
    AuditLogModule,
    NotificationsModule,
  ],
  controllers: [InvoicesController],
  providers: [InvoicesService, InvoiceBookingsService, InvoicePricingService],
  exports: [InvoicesService, InvoiceBookingsService, MongooseModule],
})
export class InvoicesModule {}
