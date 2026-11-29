import {
  BookedRow,
  checkLines,
  differenceLines,
  explainProblems,
  formatDates,
  rebuildLines,
  TravelPlan,
  withDetails,
} from './invoice-bookings.util';

const walk = (
  id: string,
  date: string,
  extra: Partial<BookedRow> = {},
): BookedRow => ({
  id,
  date,
  productName: '30 min Walk',
  price: 15,
  quantity: 1,
  visitCount: null,
  noun: 'walk',
  animals: ['Biscuit'],
  ...extra,
});
const travel: TravelPlan = {
  name: 'Travel',
  price: 2,
  visits: true,
  walks: true,
};
const line = (description: string, quantity: number, unitPrice: number) => ({
  description,
  quantity,
  unitPrice,
  discountPercent: 0,
});

describe('invoice booking lines', () => {
  const walks = ['2026-11-03', '2026-11-05', '2026-11-07'].map((d, i) =>
    walk(`w${i}`, d),
  );

  it('rebuilds booking and travel lines and leaves the business’s own lines alone', () => {
    const lines = [
      line('30 min Walk', 4, 14),
      line('Travel', 4, 2),
      line('Bath', 1, 5),
    ];
    expect(rebuildLines(lines, walks, travel)).toEqual([
      line('30 min Walk', 3, 14), // keeps the invoice's own price
      line('Travel', 3, 2),
      line('Bath', 1, 5),
    ]);
  });

  it('drops a line whose bookings have all gone, and adds a new product after the booking lines', () => {
    const lines = [
      line('30 min Walk', 3, 15),
      line('Travel', 3, 2),
      line('Bath', 1, 5),
    ];
    const sixty = walks.map((w) => ({
      ...w,
      productName: '60 min Walk',
      price: 25,
    }));
    expect(rebuildLines(lines, sixty, travel, ['30 min Walk'])).toEqual([
      line('60 min Walk', 3, 25),
      line('Travel', 3, 2),
      line('Bath', 1, 5),
    ]);
  });

  it('adds travel only per the customer’s settings', () => {
    const visitsOnly = { ...travel, walks: false };
    expect(rebuildLines([], walks, visitsOnly)).toEqual([
      line('30 min Walk', 3, 15),
    ]);
    const visit = walk('v1', '2026-11-04', {
      productName: 'Visit',
      price: 12,
      visitCount: 2,
      noun: 'day',
    });
    expect(rebuildLines([], [visit], visitsOnly)).toEqual([
      line('Visit', 1, 12),
      line('Travel', 2, 2),
    ]);
  });

  it('merges two lines for the same product', () => {
    expect(
      rebuildLines(
        [line('30 min Walk', 1, 15), line('30 min Walk', 2, 15)],
        walks,
        null,
      ),
    ).toEqual([line('30 min Walk', 3, 15)]);
  });

  it('checks the lines against the bookings', () => {
    expect(
      checkLines([line('30 min Walk', 3, 15), line('Bath', 1, 5)], walks, null)
        .status,
    ).toBe('ok');
    expect(checkLines([line('30 min Walk', 5, 15)], walks, null)).toEqual({
      status: 'mismatch',
      problems: [{ description: '30 min Walk', onLines: 5, booked: 3 }],
    });
    expect(
      checkLines(
        [line('Walks in November (from your quote)', 1, 45)],
        walks,
        null,
      ).status,
    ).toBe('custom');
    expect(checkLines([], [], null).status).toBe('none');
    expect(
      checkLines(
        [line('30 min Walk', 3, 15), line('Travel', 2, 2)],
        walks,
        travel,
      ).problems,
    ).toEqual([{ description: 'Travel', onLines: 2, booked: 3 }]);
  });

  it('writes dates compactly', () => {
    expect(formatDates(['2026-11-05', '2026-11-03', '2026-11-07'])).toBe(
      'Tue 3, Thu 5, Sat 7 Nov',
    );
    expect(
      formatDates(['2026-11-02', '2026-11-03', '2026-11-04', '2026-11-06']),
    ).toBe('Mon 2 – Wed 4, Fri 6 Nov');
    expect(formatDates(['2026-10-30', '2026-11-02'])).toBe(
      'Fri 30 Oct, Mon 2 Nov',
    );
  });

  it('adds the small print under booking and travel lines only', () => {
    const lines = withDetails(
      [
        line('30 min Walk', 3, 15),
        line('Travel', 3, 2),
        { ...line('Bath', 1, 5), details: 'stale' },
      ],
      walks,
      travel,
    );
    expect(lines.map((l) => l.details)).toEqual([
      'Biscuit · 3 walks: Tue 3, Thu 5, Sat 7 Nov',
      'For the 3 walks above',
      undefined,
    ]);
  });

  it('works out what to bill on a new invoice', () => {
    const sent = [line('30 min Walk', 3, 15), line('Travel', 3, 2)];
    expect(
      differenceLines(sent, [line('30 min Walk', 4, 15), line('Travel', 4, 2)]),
    ).toEqual([line('30 min Walk', 1, 15), line('Travel', 1, 2)]);
    expect(
      differenceLines(sent, [
        line('30 min Walk', 2, 15),
        line('60 min Walk', 1, 25),
        line('Travel', 3, 2),
      ]),
    ).toBeNull();
  });

  it('spells out what is missing or extra on a mismatched invoice', () => {
    const second = (id: string, date: string) =>
      walk(id, date, { productName: '2nd Dog Walk', animals: ['Max'] });
    const rows = [
      walk('a', '2026-11-02'),
      walk('b', '2026-11-03'),
      walk('c', '2026-11-04'),
      second('d', '2026-11-02'),
    ];
    const lines = [line('30 min Walk', 2, 15), line('2nd Dog Walk', 2, 8)];
    const check = checkLines(lines, rows, null);
    const { problems, hints } = explainProblems(
      check.problems,
      rows,
      [
        { ...second('e', '2026-11-03'), invoiceNumber: 'INV-0042' },
        second('f', '2026-11-20'),
      ],
      null,
    );
    expect(problems[0].summary).toBe(
      'The invoice charges for 2, but 3 are linked, so 1 isn’t being charged for.',
    );
    expect(problems[0].linked).toBe(
      'Linked: Biscuit · 3 walks: Mon 2 – Wed 4 Nov',
    );
    expect(problems[1].notes).toEqual([
      'Not on any invoice: Max · 1 walk: Fri 20 Nov',
      'On INV-0042 instead: Max · 1 walk: Tue 3 Nov',
    ]);
    expect(hints[0]).toContain(
      'probably changed from 2nd Dog Walk to 30 min Walk',
    );
  });
});
