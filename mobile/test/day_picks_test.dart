import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:pawfectpets_staff/models/bank_holiday.dart';
import 'package:pawfectpets_staff/models/product.dart';
import 'package:pawfectpets_staff/models/visit_mapping.dart';
import 'package:pawfectpets_staff/utils/day_picks.dart';
import 'package:pawfectpets_staff/widgets/day_picker_calendar.dart';
import 'package:pawfectpets_staff/widgets/day_picks_table.dart';

/// "Show calendar" on New booking and Create Quote: separate days, each with
/// its own visits/length/AM-PM, products picked per day's rate.
void main() {
  final mapping = VisitMapping(visitSlots: {
    VisitMapping.visitSlotKey(1, '20', 'weekday'): 'p1wd',
    VisitMapping.visitSlotKey(1, '20', 'weekend'): 'p1we',
    VisitMapping.visitSlotKey(2, '20', 'weekday'): 'p2wd',
    VisitMapping.visitSlotKey(1, '20', 'bank_holiday'): 'p1bh',
  });
  final holidays = [BankHoliday(id: 'h', name: "New Year's Day", date: DateTime(2027, 1, 1))];
  final products = [
    Product(id: 'p1wd', productCode: '', name: '1 Visit Weekday', price: 15),
    Product(id: 'p1we', productCode: '', name: '1 Visit Weekend', price: 17),
    Product(id: 'p2wd', productCode: '', name: '2 Visits Weekday', price: 28),
  ];

  test('gapped days each get the product for their own rate and time', () {
    final picks = [
      VisitDayPick(date: DateTime(2027, 1, 9), visits: 1, duration: '20', visitTime: 'AM'), // Saturday
      VisitDayPick(date: DateTime(2027, 1, 5), visits: 2, duration: '20', visitTime: 'PM'), // Tuesday
      VisitDayPick(date: DateTime(2027, 1, 1), visits: 1, duration: '20'), // bank holiday
    ];
    final result = buildVisitPlanFromPicks(picks, mapping, holidays);
    expect(result.missing, isEmpty);
    expect(result.plan.map((d) => ymd(d.date)), ['2027-01-01', '2027-01-05', '2027-01-09']);
    expect(result.plan.map((d) => d.productId), ['p1bh', 'p2wd', 'p1we']);
    // A 2-visit day covers AM and PM, so no time is kept for it.
    expect(result.plan.map((d) => d.visitTime), [null, null, 'AM']);
    expect(picks[1].toJson(), {'date': '2027-01-05', 'visits': '2', 'duration': '20'});
  });

  test('a 2-visit day with different AM and PM lengths books two single visits', () {
    final m = VisitMapping(visitSlots: {
      VisitMapping.visitSlotKey(1, '30', 'weekday'): 'p1wd30',
      VisitMapping.visitSlotKey(1, '20', 'weekday'): 'p1wd',
      VisitMapping.visitSlotKey(2, '20', 'weekday'): 'p2wd',
    });
    final split = VisitDayPick(date: DateTime(2027, 1, 5), visits: 2, duration: '30', pmDuration: '20');
    final same = VisitDayPick(date: DateTime(2027, 1, 6), visits: 2, duration: '20', pmDuration: '20');
    final result = buildVisitPlanFromPicks([split, same], m, holidays);
    expect(result.plan.map((d) => d.productId), ['p1wd30', 'p1wd', 'p2wd']);
    expect(result.plan.map((d) => d.visitTime), ['AM', 'PM', null]);
    expect(split.toJson()['pmDuration'], '20');
    expect(same.toJson().containsKey('pmDuration'), isFalse);
  });

  test('a day with no product set up is reported, not booked', () {
    final result = buildVisitPlanFromPicks(
        [VisitDayPick(date: DateTime(2027, 1, 5), visits: 1, duration: '40')], mapping, holidays);
    expect(result.plan, isEmpty);
    expect(result.missing, ['1 Visit, 40 mins (Weekday)']);
  });

  test('opening the calendar on a filled-in range starts from those days', () {
    final picks = visitPicksFromRange(
      start: DateTime(2027, 1, 4),
      end: DateTime(2027, 1, 6),
      visitsPerDay: 2,
      visitsFirstDay: 1,
      visitsLastDay: 1,
      duration: '30',
    );
    expect(picks.map((p) => p.key), ['2027-01-04', '2027-01-05', '2027-01-06']);
    expect(picks.map((p) => p.visits), [1, 2, 1]);
    expect(picks.map((p) => p.visitTime), ['PM', null, 'AM']);
  });

  testWidgets('tapping days adds rows with gaps and picked products', (tester) async {
    final picks = <VisitDayPick>[];
    await tester.pumpWidget(MaterialApp(
      home: Scaffold(
        body: StatefulBuilder(
          builder: (context, setState) => ListView(
            children: [
              DayPickerCalendar(
                selected: picks.map((p) => p.key).toSet(),
                bankHolidays: holidays,
                onChanged: (keys) => setState(() {
                  picks.removeWhere((p) => !keys.contains(p.key));
                  for (final k in keys) {
                    if (!picks.any((p) => p.key == k)) {
                      picks.add(VisitDayPick(date: DateTime.parse(k), visits: 1, duration: '20'));
                    }
                  }
                }),
              ),
              VisitPicksTable(
                picks: picks,
                onChanged: () => setState(() {}),
                onRemove: (p) => setState(() => picks.remove(p)),
                onClear: () => setState(picks.clear),
                mapping: mapping,
                bankHolidays: holidays,
                products: products,
              ),
            ],
          ),
        ),
      ),
    ));
    // Move the calendar to January 2027 from whatever month today is.
    final now = DateTime.now();
    final months = (2027 - now.year) * 12 + (1 - now.month);
    for (var i = 0; i < months.abs(); i++) {
      await tester.tap(find.byTooltip(months > 0 ? 'Next month' : 'Previous month'));
      await tester.pump();
    }
    expect(find.text('January 2027'), findsOneWidget);

    await tester.tap(find.text('5'));
    await tester.pump();
    await tester.tap(find.text('6'));
    await tester.pump();
    await tester.tap(find.text('10')); // Sunday
    await tester.pump();

    expect(find.text('Tue 5 Jan'), findsOneWidget);
    expect(find.text('Wed 6 Jan'), findsOneWidget);
    expect(find.text('Sun 10 Jan'), findsOneWidget);
    expect(find.text('3 days not booked'), findsOneWidget);
    expect(find.text('1 Visit Weekday'), findsNWidgets(2));
    expect(find.text('1 Visit Weekend'), findsOneWidget);
    expect(find.text('3 days picked'), findsOneWidget);

    // Tapping a picked day again removes it.
    await tester.tap(find.text('6').first);
    await tester.pump();
    expect(find.text('Wed 6 Jan'), findsNothing);
    expect(find.text('4 days not booked'), findsOneWidget);
  });
}
