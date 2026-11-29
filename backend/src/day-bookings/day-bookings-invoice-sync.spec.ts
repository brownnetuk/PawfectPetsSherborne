import { DayBookingsService } from './day-bookings.service';

// Booking changes are handed to InvoiceBookingsService (which keeps the
// invoice's lines in step, or records the change on a sent invoice -- see
// invoices/invoice-bookings.service.spec.ts). Here: which changes go there.
describe('DayBookingsService invoice hand-off', () => {
  const exec = <T>(value: T) => ({ exec: () => Promise.resolve(value) });
  const chain = <T>(value: T) => {
    const q = {
      populate: () => q,
      select: () => q,
      exec: () => Promise.resolve(value),
    };
    return q;
  };

  function setup(bookingInvoice: string | null = 'inv1') {
    const before = {
      _id: 'b1',
      product: 'walk30',
      quantity: 1,
      customer: 'c1',
      invoice: bookingInvoice ?? undefined,
      date: new Date(2026, 9, 29),
    };
    const after = {
      ...before,
      product: { _id: 'walk60', name: '60 Minute Walk', price: 20 },
    };
    const stayRows = [
      {
        _id: 's1',
        product: 'board',
        quantity: 1,
        customer: 'c1',
        invoice: 'inv1',
        boardingStay: true,
      },
      {
        _id: 's2',
        product: 'board',
        quantity: 1,
        customer: 'c1',
        invoice: 'inv1',
        boardingStay: true,
      },
      {
        _id: 's3',
        product: 'board',
        quantity: 1,
        customer: 'c1',
        boardingStay: true,
        placeholder: true,
      },
    ];
    const dayBookingModel = {
      findById: jest.fn(() => exec(before)),
      findByIdAndUpdate: jest.fn(() => chain(after)),
      findByIdAndDelete: jest.fn(() => exec(before)),
      find: jest.fn(() => exec(stayRows)),
      deleteMany: jest.fn(() => exec({ deletedCount: stayRows.length })),
      updateMany: jest.fn(() => exec({})),
    };
    const invoiceModel = {
      findById: jest.fn(() => chain({ _id: 'inv1', customer: 'c1' })),
    };
    const invoiceBookings = {
      bookingsChanged: jest.fn(() => Promise.resolve()),
      refreshDetails: jest.fn(() => Promise.resolve()),
    };
    const service = new DayBookingsService(
      dayBookingModel as never,
      null as never,
      { findOne: jest.fn(() => exec({})) } as never,
      { autoAssignForDate: jest.fn() } as never,
      null as never,
      null as never,
      invoiceModel as never,
      invoiceBookings as never,
    );
    return {
      service,
      invoiceBookings,
      dayBookingModel,
      before,
      after,
      stayRows,
    };
  }

  it('hands a product change on an invoiced booking over', async () => {
    const { service, invoiceBookings, before, after } = setup();
    await service.update('b1', { product: 'walk60' });
    expect(invoiceBookings.bookingsChanged).toHaveBeenCalledWith('inv1', [
      { from: before, to: after },
    ]);
  });

  it('hands a move to another day over too', async () => {
    const { service, invoiceBookings } = setup();
    await service.update('b1', { date: '2026-10-30' });
    expect(invoiceBookings.bookingsChanged).toHaveBeenCalledTimes(1);
  });

  it('does nothing for a booking that is not invoiced', async () => {
    const { service, invoiceBookings } = setup(null);
    await service.update('b1', { product: 'walk60' });
    expect(invoiceBookings.bookingsChanged).not.toHaveBeenCalled();
  });

  it('only refreshes the small print when the patch links the booking', async () => {
    const { service, invoiceBookings } = setup(null);
    await service.update('b1', { invoice: 'inv2' });
    expect(invoiceBookings.bookingsChanged).not.toHaveBeenCalled();
    expect(invoiceBookings.refreshDetails).toHaveBeenCalledWith('inv2');
  });

  it('hands a deleted booking over', async () => {
    const { service, invoiceBookings, before } = setup();
    await service.remove('b1');
    expect(invoiceBookings.bookingsChanged).toHaveBeenCalledWith('inv1', [
      { from: before, to: null },
    ]);
  });

  it('hands a deleted stay over in one go, and leaves it alone for BoardingBookingsService', async () => {
    const { service, invoiceBookings, stayRows } = setup();
    await service.removeStay('stay1');
    expect(invoiceBookings.bookingsChanged).not.toHaveBeenCalled();
    await service.removeStay('stay1', { syncInvoice: true });
    expect(invoiceBookings.bookingsChanged).toHaveBeenCalledWith('inv1', [
      { from: stayRows[0], to: null },
      { from: stayRows[1], to: null },
    ]);
  });

  it('links rebooked rows (never the placeholder) and hands them over', async () => {
    const { service, invoiceBookings, dayBookingModel, stayRows } = setup();
    await service.attachToInvoice(['s1', 's2', 's3'], 'inv1');
    expect(dayBookingModel.updateMany).toHaveBeenCalledWith(
      { _id: { $in: ['s1', 's2'] } },
      { invoice: 'inv1' },
    );
    expect(invoiceBookings.bookingsChanged).toHaveBeenCalledWith('inv1', [
      { from: null, to: stayRows[0] },
      { from: null, to: stayRows[1] },
    ]);
  });
});
