import 'package:intl/intl.dart';

import '../models/annual_leave.dart';
import '../models/bank_holiday.dart';
import '../models/visit_mapping.dart';
import 'product_availability.dart';
import 'visit_plan.dart';

/// One day picked on the calendar for a Visits booking or quote: its own
/// visit count, length and AM/PM. The product isn't stored -- it's resolved
/// from Settings > Bookings > Visits for the day's rate, the same way a date
/// range resolves it. Mirrors the admin's `VisitDayPick` (utils/dayPicks.ts)
/// and is saved on a quote as `visitPlan.days`.
class VisitDayPick {
  final DateTime date;
  int visits; // 1 | 2
  String duration; // '20' | '30' | '40'
  String? visitTime; // 'AM' | 'PM' | null (any time); only for 1-visit days

  VisitDayPick({required this.date, required this.visits, required this.duration, this.visitTime});

  String get key => ymd(date);

  Map<String, dynamic> toJson() => {
    'date': key,
    'visits': '$visits',
    'duration': duration,
    if (visits == 1 && visitTime != null) 'visitTime': visitTime,
  };
}

/// One picked Day Care day: drop off and collection AM/PM (AM + PM = Full Day,
/// anything else = Half Day). Saved on a quote as `dayCarePlan.days`.
class DayCareDayPick {
  final DateTime date;
  String dropOffPeriod; // 'AM' | 'PM'
  String collectionPeriod; // 'AM' | 'PM'

  DayCareDayPick({required this.date, required this.dropOffPeriod, required this.collectionPeriod});

  String get key => ymd(date);

  bool get isFullDay => dropOffPeriod == 'AM' && collectionPeriod == 'PM';

  Map<String, dynamic> toJson() => {'date': key, 'dropOffPeriod': dropOffPeriod, 'collectionPeriod': collectionPeriod};
}

String ymd(DateTime d) =>
    '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

DateTime dateOnly(DateTime d) => DateTime(d.year, d.month, d.day);

/// "Mon 5 Jan"
String niceDate(DateTime d) => DateFormat('EEE d MMM').format(d);

/// Whole days from [a] to [b] (calendar days, safe across clock changes).
int diffDays(DateTime a, DateTime b) =>
    DateTime.utc(b.year, b.month, b.day).difference(DateTime.utc(a.year, a.month, a.day)).inDays;

/// The Visits product for one picked day, or null when none is set up.
String? visitProductForPick(VisitMapping mapping, List<BankHoliday> bankHolidays, VisitDayPick pick) {
  final id = mapping.productFor(pick.visits, dayTypeFor(pick.date, bankHolidays), duration: pick.duration);
  return id == null || id.isEmpty ? null : id;
}

/// "1 Visit, 30 mins (Weekend)" -- names a combination that has no product.
String visitPickMissingLabel(List<BankHoliday> bankHolidays, VisitDayPick pick) {
  final dayType = dayTypeFor(pick.date, bankHolidays);
  return '${pick.visits} Visit, ${pick.duration} mins (${availabilityLabels[dayType] ?? dayType})';
}

String? dayCareProductForPick(VisitMapping mapping, DayCareDayPick pick) {
  final id = pick.isFullDay ? mapping.dayCareFullDay : mapping.dayCareHalfDay;
  return id == null || id.isEmpty ? null : id;
}

/// The day-by-day plan for calendar-picked days: each day's own product and,
/// for a single-visit day, its AM/PM.
VisitPlanResult buildVisitPlanFromPicks(
  List<VisitDayPick> picks,
  VisitMapping mapping,
  List<BankHoliday> bankHolidays,
) {
  final sorted = [...picks]..sort((a, b) => a.date.compareTo(b.date));
  final plan = <VisitPlanDay>[];
  final missing = <String>{};
  for (final p in sorted) {
    final productId = visitProductForPick(mapping, bankHolidays, p);
    if (productId == null) {
      missing.add(visitPickMissingLabel(bankHolidays, p));
      continue;
    }
    plan.add(VisitPlanDay(p.date, productId, p.visits == 1 ? p.visitTime : null));
  }
  return VisitPlanResult(plan, missing.toList());
}

/// The days a filled-in date range books, as picks -- what "Show calendar"
/// starts from. First/last day use their own count and AM/PM; the days
/// between use the per-day count with no set time (as buildVisitPlan does).
List<VisitDayPick> visitPicksFromRange({
  required DateTime? start,
  required DateTime? end,
  required int visitsPerDay,
  required int visitsFirstDay,
  required int visitsLastDay,
  required String duration,
  String amPmFirstDay = 'PM',
  String amPmLastDay = 'AM',
}) {
  if (start == null || end == null || end.isBefore(start)) return [];
  final picks = <VisitDayPick>[];
  for (var d = dateOnly(start); !d.isAfter(end); d = DateTime(d.year, d.month, d.day + 1)) {
    picks.add(VisitDayPick(date: d, visits: visitsPerDay, duration: duration));
  }
  final first = picks.first;
  final last = picks.last;
  first.visits = visitsFirstDay;
  if (first.visits == 1) first.visitTime = amPmFirstDay;
  if (!identical(first, last)) {
    last.visits = visitsLastDay;
    if (last.visits == 1) last.visitTime = amPmLastDay;
  }
  return picks;
}

/// The annual-leave range covering [date], if any.
AnnualLeave? annualLeaveOn(DateTime date, List<AnnualLeave> leave) {
  final d = dateOnly(date);
  for (final l in leave) {
    if (!d.isBefore(dateOnly(l.startDate)) && !d.isAfter(dateOnly(l.endDate))) return l;
  }
  return null;
}
