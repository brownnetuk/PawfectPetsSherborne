import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  Res,
  StreamableFile,
} from '@nestjs/common';
import type { Response } from 'express';
import { CurrentUser } from '../auth/current-user.decorator';
import type { CurrentUserShape } from '../auth/current-user.decorator';
import { Public } from '../auth/public.decorator';
import { RequirePermission } from '../auth/require-permission.decorator';
import { transparentGifBuffer } from '../common/tracking-pixel.util';
import { InvoicesService } from './invoices.service';
import { CreateInvoiceDto } from './dto/create-invoice.dto';
import { UpdateInvoiceDto } from './dto/update-invoice.dto';
import { ScheduleSendDto } from './dto/schedule-send.dto';
import { ResolveBookingChangesDto, SetInvoiceBookingsDto } from './dto/invoice-bookings.dto';
import { InvoiceBookingsService } from './invoice-bookings.service';
import { InvoicePricingService } from './invoice-pricing.service';

@Controller('invoices')
export class InvoicesController {
  constructor(
    private readonly invoicesService: InvoicesService,
    private readonly invoiceBookings: InvoiceBookingsService,
    private readonly invoicePricing: InvoicePricingService,
  ) {}

  @Post()
  create(@Body() dto: CreateInvoiceDto, @CurrentUser() user: CurrentUserShape) {
    // The "new invoice" customer push fires in InvoicesService.create() so it
    // covers every creation path (Generate Invoices, quote acceptance, etc.).
    return this.invoicesService.create(dto, user.name);
  }

  @Get()
  findAll(@Query('customer') customer?: string) {
    return this.invoicesService.findAll(customer);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.invoicesService.findOne(id);
  }

  // The rendered invoice PDF (same template as the web apps), downloaded by
  // the mobile app to display/print/share. Staff-authed like findOne above.
  @Get(':id/pdf')
  async pdf(
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    const buffer = await this.invoicesService.renderPdf(id);
    res.set({
      'Content-Type': 'application/pdf',
      'Content-Disposition': `inline; filename="invoice-${id}.pdf"`,
    });
    return new StreamableFile(buffer);
  }

  @Patch(':id')
  async update(
    @Param('id') id: string,
    @Body() dto: UpdateInvoiceDto,
    @CurrentUser() user: CurrentUserShape,
  ) {
    // The customer push (only for SENT invoices) is decided in the service by
    // status transition — see InvoicesService.update().
    const updated = await this.invoicesService.update(id, dto, user.name);
    // Edited lines get their bookings' small print back (Draft/Scheduled).
    if (dto.lineItems) {
      await this.invoiceBookings.refreshDetails(id);
      return this.invoicesService.findOne(id);
    }
    return updated;
  }

  // The bookings linked to the invoice, how its lines match them, and any
  // changes since it was sent -- the admin's "Bookings on this invoice".
  @Get(':id/bookings')
  bookings(@Param('id') id: string) {
    return this.invoiceBookings.overview(id);
  }

  @Post(':id/bookings')
  setBookings(
    @Param('id') id: string,
    @Body() dto: SetInvoiceBookingsDto,
    @CurrentUser() user: CurrentUserShape,
  ) {
    return this.invoiceBookings.setBookings(id, dto, user.name);
  }

  @Post(':id/rebuild-lines')
  rebuildLines(@Param('id') id: string, @CurrentUser() user: CurrentUserShape) {
    return this.invoiceBookings.rebuild(id, user.name);
  }

  // Actions › Update Invoice: what the customer's pricing overrides would
  // change on this invoice, then applying them.
  @Get(':id/pricing-overrides')
  pricingPreview(@Param('id') id: string) {
    return this.invoicePricing.preview(id);
  }

  @Post(':id/pricing-overrides')
  applyPricing(@Param('id') id: string, @CurrentUser() user: CurrentUserShape) {
    return this.invoicePricing.apply(id, user.name);
  }

  @Post(':id/line-check/dismiss')
  dismissLineCheck(@Param('id') id: string) {
    return this.invoiceBookings.dismissCheck(id);
  }

  @Post(':id/booking-changes')
  resolveBookingChanges(
    @Param('id') id: string,
    @Body() dto: ResolveBookingChangesDto,
    @CurrentUser() user: CurrentUserShape,
  ) {
    return this.invoiceBookings.resolveChanges(id, dto.action, user.name);
  }

  @RequirePermission('invoicing.manage')
  @Delete(':id')
  remove(@Param('id') id: string, @CurrentUser() user: CurrentUserShape) {
    return this.invoicesService.remove(id, user.name);
  }

  @Post(':id/send')
  async sendEmail(@Param('id') id: string, @CurrentUser() user: CurrentUserShape) {
    await this.invoiceBookings.refreshDetails(id);
    return this.invoicesService.sendEmail(id, user.name);
  }

  // Schedule Send: queue the invoice to be emailed at a set time (or move an
  // already scheduled one). DELETE cancels it back to draft.
  @Post(':id/schedule-send')
  async scheduleSend(
    @Param('id') id: string,
    @Body() dto: ScheduleSendDto,
    @CurrentUser() user: CurrentUserShape,
  ) {
    await this.invoiceBookings.refreshDetails(id);
    return this.invoicesService.scheduleSend(id, dto, user.name);
  }

  @Delete(':id/schedule-send')
  cancelScheduledSend(
    @Param('id') id: string,
    @CurrentUser() user: CurrentUserShape,
  ) {
    return this.invoicesService.cancelScheduledSend(id, user.name);
  }

  @Post(':id/request-deposit')
  requestDeposit(@Param('id') id: string, @CurrentUser() user: CurrentUserShape) {
    return this.invoicesService.requestDeposit(id, user.name);
  }

  @Post(':id/overdue-reminder')
  sendOverdueReminder(@Param('id') id: string, @CurrentUser() user: CurrentUserShape) {
    return this.invoicesService.sendOverdueReminder(id, user.name);
  }

  // Public: the customer's own invoice page (see {{invoice_link}}) -- same
  // shape as the staff findOne() above, just reachable with no JWT. The
  // invoice's own id is effectively its access token here, same as the
  // public form-submission/intake routes elsewhere in this app.
  @Public()
  @Get(':id/public')
  findOnePublic(@Param('id') id: string) {
    return this.invoicesService.findOne(id);
  }

  // Public: this is fetched by the recipient's mail client, not the admin app --
  // it never carries a staff JWT. Ignores an invalid/already-deleted id rather
  // than erroring, since a 404 image just renders as broken in the email either
  // way and there's nothing useful to report back to a mail client.
  @Public()
  @Get(':id/pixel.gif')
  async pixel(
    @Param('id') id: string,
    @Res({ passthrough: true }) res: Response,
  ) {
    await this.invoicesService.markOpened(id).catch(() => {});
    res.set({
      'Content-Type': 'image/gif',
      'Cache-Control': 'no-store, no-cache, must-revalidate',
    });
    return new StreamableFile(transparentGifBuffer());
  }
}
