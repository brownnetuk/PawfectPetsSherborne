// Automatic overdue reminders: the payment_overdue email goes out on its own
// at 2, 4, 7 and 10 days overdue (counted with daysOverdue(), so day 1 is the
// day after the due date). Past the last one the invoice is flagged Very
// Overdue instead, with no email. See InvoicesService.runOverdueReminders().
export const OVERDUE_REMINDER_DAYS = [2, 4, 7, 10] as const;

// Very Overdue from the day after the last reminder.
export const VERY_OVERDUE_AFTER_DAYS =
  OVERDUE_REMINDER_DAYS[OVERDUE_REMINDER_DAYS.length - 1];

// Reminders go out in working hours (UK time) only, so nobody gets one at 3am.
export const REMINDER_SEND_FROM_HOUR = 9;
export const REMINDER_SEND_UNTIL_HOUR = 18;

// The reminder (by its day number) that is due for an invoice `days` overdue
// which has already had `sent`, or null. Each reminder is only due until the
// next one's day, so an invoice that went overdue before this feature existed
// (or a server that was down for a few days) gets the latest reminder once,
// never a burst of the older ones. Exported for its unit test.
export function dueReminderDay(days: number, sent: readonly number[] = []): number | null {
  for (let i = OVERDUE_REMINDER_DAYS.length - 1; i >= 0; i--) {
    const day = OVERDUE_REMINDER_DAYS[i];
    const until = OVERDUE_REMINDER_DAYS[i + 1] ?? VERY_OVERDUE_AFTER_DAYS + 1;
    if (days >= day && days < until) {
      return sent.includes(day) ? null : day;
    }
  }
  return null;
}

// The hour (0-23) in the UK at `now`, whatever the server's own timezone.
export function ukHour(now: Date = new Date()): number {
  return Number(
    new Intl.DateTimeFormat('en-GB', {
      timeZone: 'Europe/London',
      hour: '2-digit',
      hourCycle: 'h23',
    }).format(now),
  );
}

export function inReminderHours(now: Date = new Date()): boolean {
  const h = ukHour(now);
  return h >= REMINDER_SEND_FROM_HOUR && h < REMINDER_SEND_UNTIL_HOUR;
}
