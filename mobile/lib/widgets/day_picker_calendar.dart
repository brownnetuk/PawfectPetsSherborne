import 'package:flutter/material.dart';
import 'package:intl/intl.dart';

import '../models/bank_holiday.dart';
import '../theme.dart';
import '../utils/day_picks.dart';

/// A month calendar for picking separate days (gaps allowed): tap a day to
/// add it, tap again to remove it, press and hold to add every day from the
/// last one tapped. The staff-app port of the admin's DatePickerCalendar.
/// [selected] holds `yyyy-MM-dd` keys; [blockedReason] greys out days that
/// can't be booked (annual leave) and says why when tapped.
class DayPickerCalendar extends StatefulWidget {
  final Set<String> selected;
  final ValueChanged<Set<String>> onChanged;
  final List<BankHoliday> bankHolidays;
  final String? Function(DateTime day)? blockedReason;

  const DayPickerCalendar({
    super.key,
    required this.selected,
    required this.onChanged,
    this.bankHolidays = const [],
    this.blockedReason,
  });

  @override
  State<DayPickerCalendar> createState() => _DayPickerCalendarState();
}

class _DayPickerCalendarState extends State<DayPickerCalendar> {
  late DateTime _month;
  DateTime? _anchor;

  @override
  void initState() {
    super.initState();
    final keys = widget.selected.toList()..sort();
    final start = keys.isEmpty ? DateTime.now() : DateTime.parse(keys.first);
    _month = DateTime(start.year, start.month);
  }

  bool _isHoliday(DateTime d) {
    final k = ymd(d);
    return widget.bankHolidays.any((h) => ymd(h.date.toLocal()) == k);
  }

  void _showBlocked(String reason) {
    ScaffoldMessenger.of(context)
      ..hideCurrentSnackBar()
      ..showSnackBar(SnackBar(content: Text(reason)));
  }

  void _tap(DateTime day) {
    final reason = widget.blockedReason?.call(day);
    if (reason != null) return _showBlocked(reason);
    final key = ymd(day);
    final next = {...widget.selected};
    if (!next.remove(key)) next.add(key);
    _anchor = day;
    widget.onChanged(next);
  }

  // Press and hold: every day from the last tapped day to this one.
  void _longPress(DateTime day) {
    final anchor = _anchor;
    if (anchor == null) return _tap(day);
    final from = anchor.isBefore(day) ? anchor : day;
    final to = anchor.isBefore(day) ? day : anchor;
    final next = {...widget.selected};
    for (var d = from; !d.isAfter(to); d = DateTime(d.year, d.month, d.day + 1)) {
      if (widget.blockedReason?.call(d) == null) next.add(ymd(d));
    }
    _anchor = day;
    widget.onChanged(next);
  }

  @override
  Widget build(BuildContext context) {
    final today = dateOnly(DateTime.now());
    final first = DateTime(_month.year, _month.month);
    final daysInMonth = DateTime(_month.year, _month.month + 1, 0).day;
    final lead = first.weekday - 1; // Monday first
    final cells = <DateTime?>[
      for (var i = 0; i < lead; i++) null,
      for (var d = 1; d <= daysInMonth; d++) DateTime(_month.year, _month.month, d),
    ];
    while (cells.length % 7 != 0) {
      cells.add(null);
    }

    return Container(
      padding: const EdgeInsets.fromLTRB(8, 4, 8, 10),
      decoration: BoxDecoration(
        border: Border.all(color: brandRule),
        borderRadius: BorderRadius.circular(10),
        color: Colors.white,
      ),
      child: Column(
        mainAxisSize: MainAxisSize.min,
        children: [
          Row(
            children: [
              IconButton(
                tooltip: 'Previous month',
                icon: const Icon(Icons.chevron_left),
                onPressed: () => setState(() => _month = DateTime(_month.year, _month.month - 1)),
              ),
              Expanded(
                child: Text(
                  DateFormat('MMMM yyyy').format(_month),
                  textAlign: TextAlign.center,
                  style: const TextStyle(fontWeight: FontWeight.w700, color: brandInk),
                ),
              ),
              IconButton(
                tooltip: 'Next month',
                icon: const Icon(Icons.chevron_right),
                onPressed: () => setState(() => _month = DateTime(_month.year, _month.month + 1)),
              ),
            ],
          ),
          Container(
            width: double.infinity,
            margin: const EdgeInsets.only(bottom: 6),
            padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 6),
            decoration: BoxDecoration(color: brandYellowTint, borderRadius: BorderRadius.circular(6)),
            child: const Text(
              'Tap days to add or remove them. Press and hold to add every day since the last one you tapped.',
              style: TextStyle(fontSize: 12, color: brandInk),
            ),
          ),
          Row(
            children: [
              for (final d in const ['Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa', 'Su'])
                Expanded(
                  child: Center(
                    child: Text(
                      d,
                      style: const TextStyle(fontSize: 11, fontWeight: FontWeight.w600, color: brandMuted),
                    ),
                  ),
                ),
            ],
          ),
          const SizedBox(height: 4),
          for (var r = 0; r < cells.length ~/ 7; r++)
            Row(children: [for (var c = 0; c < 7; c++) Expanded(child: _cell(cells[r * 7 + c], today))]),
          const SizedBox(height: 6),
          Row(
            children: [
              _legendDot(Colors.white, border: brandBlue),
              const Text(' Today   ', style: TextStyle(fontSize: 11, color: brandMuted)),
              _legendDot(brandPinkTint),
              const Text(' Bank holiday', style: TextStyle(fontSize: 11, color: brandMuted)),
              const Spacer(),
              if (widget.selected.isNotEmpty)
                Text(
                  '${widget.selected.length} day${widget.selected.length == 1 ? '' : 's'} picked',
                  style: const TextStyle(fontSize: 12, fontWeight: FontWeight.w600, color: brandBlue),
                ),
            ],
          ),
        ],
      ),
    );
  }

  Widget _legendDot(Color fill, {Color? border}) => Container(
    width: 12,
    height: 12,
    decoration: BoxDecoration(
      color: fill,
      borderRadius: BorderRadius.circular(3),
      border: Border.all(color: border ?? brandRule),
    ),
  );

  Widget _cell(DateTime? day, DateTime today) {
    if (day == null) return const SizedBox(height: 42);
    final on = widget.selected.contains(ymd(day));
    final blocked = widget.blockedReason?.call(day) != null;
    final holiday = _isHoliday(day);
    final isToday = day == today;
    final past = day.isBefore(today);
    final Color bg = on ? brandBlue : (holiday ? brandPinkTint : Colors.transparent);
    final Color fg = on
        ? Colors.white
        : blocked
        ? Colors.grey.shade400
        : past
        ? Colors.grey.shade500
        : brandInk;
    return Padding(
      padding: const EdgeInsets.all(2),
      child: Material(
        color: bg,
        borderRadius: BorderRadius.circular(8),
        child: InkWell(
          borderRadius: BorderRadius.circular(8),
          onTap: () => _tap(day),
          onLongPress: () => _longPress(day),
          child: Container(
            height: 38,
            alignment: Alignment.center,
            decoration: isToday && !on
                ? BoxDecoration(
                    border: Border.all(color: brandBlue, width: 1.5),
                    borderRadius: BorderRadius.circular(8),
                  )
                : null,
            child: Text(
              '${day.day}',
              style: TextStyle(
                color: fg,
                fontWeight: on || isToday ? FontWeight.w700 : FontWeight.w500,
                decoration: blocked ? TextDecoration.lineThrough : null,
              ),
            ),
          ),
        ),
      ),
    );
  }
}
