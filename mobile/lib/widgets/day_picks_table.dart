import 'package:flutter/material.dart';

import '../models/bank_holiday.dart';
import '../models/product.dart';
import '../models/visit_mapping.dart';
import '../theme.dart';
import '../utils/day_picks.dart';

/// The picked days under the calendar, one card row per day: Visits, Duration
/// and AM/PM for a Visits booking (or Drop off / Collection for Day Care),
/// with the product picked for that day's rate shown underneath -- a green
/// tick, or "No product set up for this" in red. "N days not booked" lines
/// mark the gaps, "Set every day to" changes every row at once. The
/// staff-app port of the admin's DayPicksTable. The rows are edited in
/// place; [onChanged] is called after every edit.
class VisitPicksTable extends StatelessWidget {
  final List<VisitDayPick> picks;
  final VoidCallback onChanged;
  final ValueChanged<VisitDayPick> onRemove;
  final VoidCallback onClear;
  final VisitMapping mapping;
  final List<BankHoliday> bankHolidays;
  final List<Product> products;

  const VisitPicksTable({
    super.key,
    required this.picks,
    required this.onChanged,
    required this.onRemove,
    required this.onClear,
    required this.mapping,
    required this.bankHolidays,
    required this.products,
  });

  String? _productName(String id) {
    for (final p in products) {
      if (p.id == id) return p.name;
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final sorted = [...picks]..sort((a, b) => a.date.compareTo(b.date));
    if (sorted.isEmpty) return const _EmptyPicks();
    final totals = <String, int>{};
    var visitCount = 0;
    var missing = 0;
    for (final p in sorted) {
      visitCount += p.visits;
      var dayMissing = false;
      for (final b in visitBookingsForPick(mapping, bankHolidays, p)) {
        if (b.productId == null) {
          dayMissing = true;
        } else {
          final name = _productName(b.productId!) ?? 'Product';
          totals[name] = (totals[name] ?? 0) + 1;
        }
      }
      if (dayMissing) missing++;
    }
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _BulkBar(
          onClear: onClear,
          children: [
            _miniSelect<int>(
              hint: 'Visits',
              items: const {1: '1 visit', 2: '2 visits'},
              onChanged: (v) {
                for (final p in picks) {
                  p.visits = v;
                  if (v == 2) p.visitTime = null;
                }
                onChanged();
              },
            ),
            _miniSelect<String>(
              hint: 'Duration',
              items: {for (final d in VisitMapping.visitDurations) d: '$d mins'},
              onChanged: (v) {
                for (final p in picks) {
                  p.duration = v;
                  p.pmDuration = null;
                }
                onChanged();
              },
            ),
          ],
        ),
        for (var i = 0; i < sorted.length; i++) ...[
          if (i > 0) _GapLine(from: sorted[i - 1].date, to: sorted[i].date),
          _visitRow(sorted[i], i.isOdd),
        ],
        _TotalLine(
          text:
              '${sorted.length} day${sorted.length == 1 ? '' : 's'} · $visitCount visit${visitCount == 1 ? '' : 's'}'
              '${totals.isEmpty ? '' : ' · ${totals.entries.map((e) => '${e.value} × ${e.key}').join(', ')}'}',
          warning: missing > 0 ? '$missing day${missing == 1 ? ' has' : 's have'} no product set up' : null,
        ),
      ],
    );
  }

  Widget _visitRow(VisitDayPick p, bool alt) {
    final bookings = visitBookingsForPick(mapping, bankHolidays, p);
    final durations = {for (final d in VisitMapping.visitDurations) d: '$d mins'};
    return _RowCard(
      alt: alt,
      date: p.date,
      onRemove: () => onRemove(p),
      fields: [
        _field<int>(
          label: 'Visits',
          value: p.visits,
          items: const {1: '1', 2: '2'},
          onChanged: (v) {
            p.visits = v;
            if (v == 2) p.visitTime = null;
            if (v == 1) p.pmDuration = null;
            onChanged();
          },
        ),
        // A 2-visit day: its own length for the AM visit and the PM visit.
        if (p.visits == 2) ...[
          _field<String>(
            label: 'AM visit',
            value: p.duration,
            items: durations,
            onChanged: (v) {
              p.pmDuration ??= p.duration;
              p.duration = v;
              if (p.pmDuration == v) p.pmDuration = null;
              onChanged();
            },
          ),
          _field<String>(
            label: 'PM visit',
            value: p.pmDuration ?? p.duration,
            items: durations,
            onChanged: (v) {
              p.pmDuration = v == p.duration ? null : v;
              onChanged();
            },
          ),
        ] else ...[
          _field<String>(
            label: 'Duration',
            value: p.duration,
            items: {for (final d in VisitMapping.visitDurations) d: '$d mins'},
            onChanged: (v) {
              p.duration = v;
              onChanged();
            },
          ),
          _field<String>(
            label: 'AM/PM',
            value: p.visits == 2 ? 'both' : (p.visitTime ?? 'any'),
            items: p.visits == 2 ? const {'both': 'AM + PM'} : const {'any': 'Any time', 'AM': 'AM', 'PM': 'PM'},
            onChanged: p.visits == 2
                ? null
                : (v) {
                    p.visitTime = v == 'any' ? null : v;
                    onChanged();
                  },
          ),
        ],
      ],
      products: [
        for (final b in bookings)
          (
            label: bookings.length > 1 ? b.visitTime : null,
            name: b.productId == null ? null : (_productName(b.productId!) ?? 'Product'),
          ),
      ],
    );
  }
}

class DayCarePicksTable extends StatelessWidget {
  final List<DayCareDayPick> picks;
  final VoidCallback onChanged;
  final ValueChanged<DayCareDayPick> onRemove;
  final VoidCallback onClear;
  final VisitMapping mapping;
  final List<Product> products;

  const DayCarePicksTable({
    super.key,
    required this.picks,
    required this.onChanged,
    required this.onRemove,
    required this.onClear,
    required this.mapping,
    required this.products,
  });

  String? _productName(String id) {
    for (final p in products) {
      if (p.id == id) return p.name;
    }
    return null;
  }

  @override
  Widget build(BuildContext context) {
    final sorted = [...picks]..sort((a, b) => a.date.compareTo(b.date));
    if (sorted.isEmpty) return const _EmptyPicks();
    final full = sorted.where((p) => p.isFullDay).length;
    final half = sorted.length - full;
    final missing = sorted.where((p) => dayCareProductForPick(mapping, p) == null).length;
    const periods = {'AM': 'AM', 'PM': 'PM'};
    return Column(
      crossAxisAlignment: CrossAxisAlignment.stretch,
      children: [
        _BulkBar(
          onClear: onClear,
          children: [
            _miniSelect<String>(
              hint: 'Drop off',
              items: periods,
              onChanged: (v) {
                for (final p in picks) {
                  p.dropOffPeriod = v;
                }
                onChanged();
              },
            ),
            _miniSelect<String>(
              hint: 'Collection',
              items: periods,
              onChanged: (v) {
                for (final p in picks) {
                  p.collectionPeriod = v;
                }
                onChanged();
              },
            ),
          ],
        ),
        for (var i = 0; i < sorted.length; i++) ...[
          if (i > 0) _GapLine(from: sorted[i - 1].date, to: sorted[i].date),
          _RowCard(
            alt: i.isOdd,
            date: sorted[i].date,
            onRemove: () => onRemove(sorted[i]),
            fields: [
              _field<String>(
                label: 'Drop off',
                value: sorted[i].dropOffPeriod,
                items: periods,
                onChanged: (v) {
                  sorted[i].dropOffPeriod = v;
                  onChanged();
                },
              ),
              _field<String>(
                label: 'Collection',
                value: sorted[i].collectionPeriod,
                items: periods,
                onChanged: (v) {
                  sorted[i].collectionPeriod = v;
                  onChanged();
                },
              ),
            ],
            products: [
              (
                label: null,
                name: () {
                  final id = dayCareProductForPick(mapping, sorted[i]);
                  return id == null ? null : (_productName(id) ?? (sorted[i].isFullDay ? 'Full Day' : 'Half Day'));
                }(),
              ),
            ],
          ),
        ],
        _TotalLine(
          text:
              '${sorted.length} day${sorted.length == 1 ? '' : 's'}'
              '${full > 0 ? ' · $full full day${full == 1 ? '' : 's'}' : ''}'
              '${half > 0 ? ' · $half half day${half == 1 ? '' : 's'}' : ''}',
          warning: missing > 0 ? '$missing day${missing == 1 ? ' has' : 's have'} no product set up' : null,
        ),
      ],
    );
  }
}

// ---- shared pieces ----

Widget _field<T>({
  required String label,
  required T value,
  required Map<T, String> items,
  required ValueChanged<T>? onChanged,
}) {
  return DropdownButtonFormField<T>(
    key: ValueKey('$label-$value-${items.length}'),
    initialValue: value,
    isDense: true,
    isExpanded: true,
    decoration: InputDecoration(
      labelText: label,
      isDense: true,
      contentPadding: const EdgeInsets.symmetric(horizontal: 8, vertical: 8),
    ),
    style: const TextStyle(fontSize: 13, color: brandInk),
    items: [for (final e in items.entries) DropdownMenuItem(value: e.key, child: Text(e.value))],
    onChanged: onChanged == null
        ? null
        : (v) {
            if (v != null) onChanged(v);
          },
  );
}

Widget _miniSelect<T>({required String hint, required Map<T, String> items, required ValueChanged<T> onChanged}) {
  return PopupMenuButton<T>(
    onSelected: onChanged,
    itemBuilder: (_) => [for (final e in items.entries) PopupMenuItem(value: e.key, child: Text(e.value))],
    child: Container(
      padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
      decoration: BoxDecoration(
        border: Border.all(color: brandRule),
        borderRadius: BorderRadius.circular(6),
        color: Colors.white,
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          Text(hint, style: const TextStyle(fontSize: 12, color: brandInk)),
          const Icon(Icons.arrow_drop_down, size: 18, color: brandMuted),
        ],
      ),
    ),
  );
}

class _BulkBar extends StatelessWidget {
  final List<Widget> children;
  final VoidCallback onClear;
  const _BulkBar({required this.onClear, required this.children});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 10, bottom: 6),
      child: Wrap(
        spacing: 8,
        runSpacing: 6,
        crossAxisAlignment: WrapCrossAlignment.center,
        children: [
          const Text('Set every day to', style: TextStyle(fontSize: 12, color: brandMuted)),
          ...children,
          TextButton(
            onPressed: onClear,
            style: TextButton.styleFrom(visualDensity: VisualDensity.compact),
            child: const Text('Clear all'),
          ),
        ],
      ),
    );
  }
}

class _RowCard extends StatelessWidget {
  final bool alt;
  final DateTime date;
  final VoidCallback onRemove;
  final List<Widget> fields;
  // One line per booking the day makes (two for a 2-visit day with
  // different AM/PM lengths); a null name = no product set up.
  final List<({String? label, String? name})> products;

  const _RowCard({
    required this.alt,
    required this.date,
    required this.onRemove,
    required this.fields,
    required this.products,
  });

  @override
  Widget build(BuildContext context) {
    return Container(
      margin: const EdgeInsets.only(bottom: 4),
      padding: const EdgeInsets.fromLTRB(10, 4, 4, 8),
      decoration: BoxDecoration(
        color: alt ? brandBlueTint.withValues(alpha: 0.5) : Colors.white,
        border: Border.all(color: brandRule),
        borderRadius: BorderRadius.circular(8),
      ),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Row(
            children: [
              Expanded(
                child: Text(
                  niceDate(date),
                  style: const TextStyle(fontWeight: FontWeight.w700, color: brandBlue),
                ),
              ),
              IconButton(
                tooltip: 'Remove this day',
                visualDensity: VisualDensity.compact,
                icon: const Icon(Icons.close, size: 18, color: brandMuted),
                onPressed: onRemove,
              ),
            ],
          ),
          Row(
            children: [
              for (var i = 0; i < fields.length; i++) ...[
                if (i > 0) const SizedBox(width: 8),
                Expanded(child: fields[i]),
              ],
            ],
          ),
          const SizedBox(height: 6),
          for (final product in products)
            if (product.name != null)
              Row(
                children: [
                  Icon(Icons.check_circle, size: 16, color: Colors.green.shade600),
                  const SizedBox(width: 4),
                  Expanded(
                    child: Text(
                      product.label == null ? product.name! : '${product.label}: ${product.name}',
                      style: const TextStyle(fontSize: 12, color: brandInk),
                      overflow: TextOverflow.ellipsis,
                    ),
                  ),
                ],
              )
            else
              Row(
                children: [
                  Icon(Icons.error_outline, size: 16, color: Colors.red.shade600),
                  const SizedBox(width: 4),
                  Text(
                    product.label == null
                        ? 'No product set up for this'
                        : '${product.label}: no product set up for this',
                    style: TextStyle(fontSize: 12, color: Colors.red.shade700),
                  ),
                ],
              ),
        ],
      ),
    );
  }
}

class _GapLine extends StatelessWidget {
  final DateTime from;
  final DateTime to;
  const _GapLine({required this.from, required this.to});

  @override
  Widget build(BuildContext context) {
    final gap = diffDays(from, to) - 1;
    if (gap <= 0) return const SizedBox.shrink();
    return Padding(
      padding: const EdgeInsets.symmetric(vertical: 2, horizontal: 10),
      child: Text(
        '$gap day${gap == 1 ? '' : 's'} not booked',
        style: const TextStyle(fontSize: 11, fontStyle: FontStyle.italic, color: brandMuted),
      ),
    );
  }
}

class _TotalLine extends StatelessWidget {
  final String text;
  final String? warning;
  const _TotalLine({required this.text, this.warning});

  @override
  Widget build(BuildContext context) {
    return Padding(
      padding: const EdgeInsets.only(top: 6),
      child: Column(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          Text(
            text,
            style: const TextStyle(fontSize: 13, fontWeight: FontWeight.w600, color: brandInk),
          ),
          if (warning != null) Text(warning!, style: TextStyle(fontSize: 12, color: Colors.red.shade700)),
        ],
      ),
    );
  }
}

class _EmptyPicks extends StatelessWidget {
  const _EmptyPicks();

  @override
  Widget build(BuildContext context) {
    return const Padding(
      padding: EdgeInsets.symmetric(vertical: 10),
      child: Text('No days picked yet. Tap days on the calendar to add them.', style: TextStyle(color: brandMuted)),
    );
  }
}

/// The "Show calendar" / "Hide calendar" switch above the date fields.
class CalendarToggleButton extends StatelessWidget {
  final bool open;
  final VoidCallback onPressed;
  const CalendarToggleButton({super.key, required this.open, required this.onPressed});

  @override
  Widget build(BuildContext context) {
    return Align(
      alignment: Alignment.centerLeft,
      child: OutlinedButton.icon(
        onPressed: onPressed,
        icon: Icon(open ? Icons.event_busy : Icons.calendar_month, size: 18),
        label: Text(open ? 'Hide calendar' : 'Show calendar'),
      ),
    );
  }
}
