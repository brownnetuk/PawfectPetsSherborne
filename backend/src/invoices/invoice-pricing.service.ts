import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import { Customer } from '../customers/schemas/customer.schema';
import { Product } from '../products/schemas/product.schema';
import {
  applyPricingOverrides,
  linesTotal,
  PricedLine,
  PriceChange,
} from './invoice-pricing.util';
import { InvoicesService } from './invoices.service';
import { Invoice, InvoiceStatus } from './schemas/invoice.schema';

const UNSENT = [InvoiceStatus.DRAFT, InvoiceStatus.SCHEDULED];

export interface PricingPreview {
  invoiceNumber: string;
  status: InvoiceStatus;
  // Already with the customer (sent, overdue or paid): the admin asks before
  // changing it and suggests sending it again.
  sent: boolean;
  hasOverrides: boolean;
  changes: PriceChange[];
  currentTotal: number;
  newTotal: number;
  amountPaid: number;
}

// Actions › Update Invoice: reprices an invoice's lines with its customer's
// pricing overrides (see invoice-pricing.util.ts).
@Injectable()
export class InvoicePricingService {
  constructor(
    @InjectModel(Invoice.name) private readonly invoiceModel: Model<Invoice>,
    @InjectModel(Customer.name) private readonly customerModel: Model<Customer>,
    @InjectModel(Product.name) private readonly productModel: Model<Product>,
    private readonly invoices: InvoicesService,
  ) {}

  private async work(id: string) {
    const invoice = await this.invoiceModel.findById(id).exec();
    if (!invoice) throw new NotFoundException(`Invoice ${id} not found`);
    const customer = await this.customerModel
      .findById(invoice.customer)
      .select('pricingOverrides')
      .exec();
    const overrides = customer?.pricingOverrides ?? [];
    const products = overrides.length
      ? await this.productModel
          .find({ _id: { $in: overrides.map((o) => o.product) } })
          .select('name')
          .exec()
      : [];
    const lines: PricedLine[] = (invoice.lineItems ?? []).map((l) => ({
      description: l.description,
      quantity: l.quantity,
      unitPrice: l.unitPrice,
      discountPercent: l.discountPercent ?? 0,
      ...(l.details ? { details: l.details } : {}),
    }));
    const result = applyPricingOverrides(lines, products, overrides);
    return { invoice, overrides, ...result };
  }

  async preview(id: string): Promise<PricingPreview> {
    const { invoice, overrides, changes, lines: repriced } = await this.work(id);
    return {
      invoiceNumber: invoice.invoiceNumber,
      status: invoice.status,
      sent: !UNSENT.includes(invoice.status),
      hasOverrides: overrides.length > 0,
      changes,
      currentTotal: invoice.total,
      newTotal: linesTotal(repriced),
      amountPaid: invoice.amountPaid ?? 0,
    };
  }

  async apply(id: string, actor = 'Staff') {
    const { invoice, changes, lines } = await this.work(id);
    if (invoice.status === InvoiceStatus.CANCELLED) {
      throw new BadRequestException('A cancelled invoice can’t be updated.');
    }
    if (changes.length === 0) {
      throw new BadRequestException(
        'This invoice already uses the customer’s pricing overrides.',
      );
    }
    await this.invoices.update(
      id,
      {
        lineItems: lines.map((l) => ({
          description: l.description,
          quantity: l.quantity,
          unitPrice: l.unitPrice,
          discountPercent: l.discountPercent ?? 0,
          ...(l.details ? { details: l.details } : {}),
        })),
      },
      actor,
    );

    // A paid invoice that now costs more is owed again; one with enough paid
    // against a lower total is now paid (as Update & resend does).
    const updated = await this.invoiceModel.findById(id).exec();
    if (updated) {
      const paid = updated.amountPaid ?? 0;
      if (updated.status === InvoiceStatus.PAID && paid < updated.total) {
        await this.invoiceModel
          .updateOne(
            { _id: id },
            { $set: { status: InvoiceStatus.SENT }, $unset: { paidAt: '' } },
          )
          .exec();
      } else if (
        updated.status !== InvoiceStatus.PAID &&
        !UNSENT.includes(updated.status) &&
        paid > 0 &&
        paid >= updated.total
      ) {
        await this.invoiceModel
          .updateOne(
            { _id: id },
            { $set: { status: InvoiceStatus.PAID, paidAt: new Date() } },
          )
          .exec();
      }
    }
    return { invoice: await this.invoices.findOne(id), changes };
  }
}
