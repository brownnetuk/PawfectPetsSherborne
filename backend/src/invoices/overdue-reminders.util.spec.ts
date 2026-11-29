import { dueReminderDay, inReminderHours, ukHour } from './overdue-reminders.util';

describe('dueReminderDay', () => {
  it('sends nothing on the first overdue day', () => {
    expect(dueReminderDay(0)).toBeNull();
    expect(dueReminderDay(1)).toBeNull();
  });

  it('sends each reminder on its day', () => {
    expect(dueReminderDay(2)).toBe(2);
    expect(dueReminderDay(4, [2])).toBe(4);
    expect(dueReminderDay(7, [2, 4])).toBe(7);
    expect(dueReminderDay(10, [2, 4, 7])).toBe(10);
  });

  it('never sends the same reminder twice', () => {
    expect(dueReminderDay(2, [2])).toBeNull();
    expect(dueReminderDay(3, [2])).toBeNull();
    expect(dueReminderDay(10, [2, 4, 7, 10])).toBeNull();
  });

  it('catches up with only the latest reminder after a gap', () => {
    // e.g. the server was down on day 4, or the invoice was already 8 days
    // overdue when automatic reminders were switched on.
    expect(dueReminderDay(5, [2])).toBe(4);
    expect(dueReminderDay(8, [])).toBe(7);
  });

  it('sends no email once past the 10-day reminder', () => {
    expect(dueReminderDay(11)).toBeNull();
    expect(dueReminderDay(40, [2])).toBeNull();
  });
});

describe('ukHour / inReminderHours', () => {
  it('uses UK time, including summer time', () => {
    // 08:30 UTC in July is 09:30 BST.
    expect(ukHour(new Date('2026-07-01T08:30:00Z'))).toBe(9);
    expect(ukHour(new Date('2026-12-01T08:30:00Z'))).toBe(8);
  });

  it('only sends between 9am and 6pm', () => {
    expect(inReminderHours(new Date('2026-12-01T08:59:00Z'))).toBe(false);
    expect(inReminderHours(new Date('2026-12-01T09:00:00Z'))).toBe(true);
    expect(inReminderHours(new Date('2026-12-01T17:59:00Z'))).toBe(true);
    expect(inReminderHours(new Date('2026-12-01T18:00:00Z'))).toBe(false);
  });
});
