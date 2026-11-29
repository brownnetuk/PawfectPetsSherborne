import { InvoiceBookingsService } from './invoice-bookings.service';
import { InvoiceStatus } from './schemas/invoice.schema';

// A walk on an invoice changes from 30 to 60 minutes: a Draft invoice's lines
// follow it; a sent one is left as sent and the change is recorded.
describe('InvoiceBookingsService.bookingsChanged', () => {
  const q = <T>(value: T) => {
    const query = {
      populate: () => query,
      select: () => query,
      sort: () => query,
      exec: () => Promise.resolve(value),
    };
    return query;
  };

  function setup(
    status: InvoiceStatus,
    lineItems: { description: string; quantity: number; unitPrice: number }[],
  ) {
    const day = (d: number) => new Date(2026, 10, d);
    const linked = [
      {
        _id: 'w1',
        product: 'walk30',
        quantity: 1,
        date: day(3),
        animal: 'a1',
        invoice: 'inv1',
      },
      {
        _id: 'w2',
        product: 'walk60',
        quantity: 1,
        date: day(5),
        animal: 'a1',
        invoice: 'inv1',
      },
    ];
    const before = { ...linked[1], product: 'walk30' };
    const invoice = {
      _id: 'inv1',
      customer: 'c1',
      status,
      total: 0,
      lineItems,
      bookingChanges: [],
    };
    const invoiceModel = {
      findById: jest.fn(() => q(invoice)),
      updateOne: jest.fn(() => q({})),
    };
    const dayBookingModel = { find: jest.fn(() => q(linked)) };
    const customerModel = {
      findById: jest.fn(() => q({ travelChargeable: false })),
    };
    const productModel = {
      find: jest.fn(() =>
        q([
          { _id: 'walk30', name: '30 min Walk', price: 15 },
          { _id: 'walk60', name: '60 min Walk', price: 25 },
        ]),
      ),
    };
    const visitMappingModel = { findOne: jest.fn(() => q({})) };
    const animalModel = {
      find: jest.fn(() => q([{ _id: 'a1', name: 'Biscuit' }])),
    };
    const invoices = { update: jest.fn(() => Promise.resolve({})) };
    const service = new InvoiceBookingsService(
      invoiceModel as never,
      dayBookingModel as never,
      customerModel as never,
      productModel as never,
      visitMappingModel as never,
      animalModel as never,
      invoices as never,
    );
    return {
      service,
      invoices,
      invoiceModel,
      change: { from: before, to: linked[1] } as never,
    };
  }

  it('rebuilds a draft invoice’s lines from its bookings', async () => {
    const { service, invoices, change } = setup(InvoiceStatus.DRAFT, [
      { description: '30 min Walk', quantity: 2, unitPrice: 15 },
      { description: 'Bath', quantity: 1, unitPrice: 5 },
    ]);
    await service.bookingsChanged('inv1', [change]);
    expect(invoices.update).toHaveBeenCalledWith(
      'inv1',
      {
        lineItems: [
          {
            description: '30 min Walk',
            quantity: 1,
            unitPrice: 15,
            discountPercent: 0,
          },
          {
            description: '60 min Walk',
            quantity: 1,
            unitPrice: 25,
            discountPercent: 0,
          },
          {
            description: 'Bath',
            quantity: 1,
            unitPrice: 5,
            discountPercent: 0,
          },
        ],
      },
      'System',
    );
  });

  it('only nudges an older draft whose lines already disagreed', async () => {
    const { service, invoices, change } = setup(InvoiceStatus.DRAFT, [
      { description: '30 min Walk', quantity: 5, unitPrice: 15 },
    ]);
    await service.bookingsChanged('inv1', [change]);
    expect(invoices.update).toHaveBeenCalledWith(
      'inv1',
      {
        lineItems: [
          {
            description: '30 min Walk',
            quantity: 4,
            unitPrice: 15,
            discountPercent: 0,
          },
          {
            description: '60 min Walk',
            quantity: 1,
            unitPrice: 25,
            discountPercent: 0,
          },
        ],
      },
      'System',
    );
  });

  it.each([InvoiceStatus.SENT, InvoiceStatus.OVERDUE, InvoiceStatus.PAID])(
    'records the change on a %s invoice and leaves its lines',
    async (status) => {
      const { service, invoices, invoiceModel, change } = setup(status, [
        { description: '30 min Walk', quantity: 2, unitPrice: 15 },
      ]);
      await service.bookingsChanged('inv1', [change]);
      expect(invoices.update).not.toHaveBeenCalled();
      expect(invoiceModel.updateOne).toHaveBeenCalledWith(
        { _id: 'inv1' },
        {
          $push: {
            bookingChanges: {
              $each: [
                expect.objectContaining({
                  kind: 'changed',
                  date: '2026-11-05',
                  animals: 'Biscuit',
                  fromProduct: '30 min Walk',
                  toProduct: '60 min Walk',
                  amount: 10,
                }),
              ],
            },
          },
        },
      );
    },
  );

  it('leaves a cancelled invoice alone', async () => {
    const { service, invoices, invoiceModel, change } = setup(
      InvoiceStatus.CANCELLED,
      [],
    );
    await service.bookingsChanged('inv1', [change]);
    expect(invoices.update).not.toHaveBeenCalled();
    expect(invoiceModel.updateOne).not.toHaveBeenCalled();
  });
});
