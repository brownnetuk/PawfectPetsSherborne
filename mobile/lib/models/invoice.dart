import 'customer.dart';

const invoiceStatuses = ['draft', 'scheduled', 'sent', 'paid', 'overdue', 'cancelled'];

/// A reusable payment-terms entry from the admin app's library. Picking one
/// sets the invoice's payment terms text and (via plusDays/endOfMonth) its due
/// date.
class InvoiceTerm {
  final String id;
  final String text;
  final int? plusDays;
  final bool endOfMonth;
  final bool isDefault;

  InvoiceTerm({
    required this.id,
    required this.text,
    this.plusDays,
    this.endOfMonth = false,
    this.isDefault = false,
  });

  factory InvoiceTerm.fromJson(Map<String, dynamic> json) => InvoiceTerm(
        id: json['_id'] as String,
        text: json['text'] as String? ?? '',
        plusDays: (json['plusDays'] as num?)?.toInt(),
        endOfMonth: json['endOfMonth'] as bool? ?? false,
        isDefault: json['isDefault'] as bool? ?? false,
      );
}

class InvoiceLineItem {
  final String description;
  final double quantity;
  final double unitPrice;
  final double discountPercent;

  /// The small print under the line: which bookings it covers, e.g.
  /// "Biscuit · 8 walks: Tue 3, Thu 5 … Nov". Set by the server.
  final String? details;

  InvoiceLineItem({
    required this.description,
    required this.quantity,
    required this.unitPrice,
    this.discountPercent = 0,
    this.details,
  });

  /// The line's value after its discount, e.g. 2 × £10 less 10% = £18.
  double get lineTotal => quantity * unitPrice * (1 - discountPercent / 100);

  factory InvoiceLineItem.fromJson(Map<String, dynamic> json) => InvoiceLineItem(
        description: json['description'] as String? ?? '',
        quantity: (json['quantity'] as num?)?.toDouble() ?? 0,
        unitPrice: (json['unitPrice'] as num?)?.toDouble() ?? 0,
        discountPercent: (json['discountPercent'] as num?)?.toDouble() ?? 0,
        details: json['details'] as String?,
      );

  Map<String, dynamic> toJson() => {
        'description': description,
        'quantity': quantity,
        'unitPrice': unitPrice,
        if (discountPercent > 0) 'discountPercent': discountPercent,
        if (details != null && details!.isNotEmpty) 'details': details,
      };
}

/// A change to a booking on an invoice after it went to the customer (the
/// invoice stays as sent until staff deal with it -- Update & resend, Bill
/// the difference or Dismiss).
class InvoiceBookingChange {
  /// added, removed, changed or moved.
  final String kind;

  /// YYYY-MM-DD: the booking's day (before, for one removed).
  final String date;
  final String? fromDate;
  final String? animals;
  final String? fromProduct;
  final String? toProduct;

  /// Rough money effect at the invoice's prices, travel included.
  final double amount;

  InvoiceBookingChange({
    required this.kind,
    required this.date,
    this.fromDate,
    this.animals,
    this.fromProduct,
    this.toProduct,
    this.amount = 0,
  });

  factory InvoiceBookingChange.fromJson(Map<String, dynamic> json) => InvoiceBookingChange(
        kind: json['kind'] as String? ?? 'changed',
        date: json['date'] as String? ?? '',
        fromDate: json['fromDate'] as String?,
        animals: json['animals'] as String?,
        fromProduct: json['fromProduct'] as String?,
        toProduct: json['toProduct'] as String?,
        amount: (json['amount'] as num?)?.toDouble() ?? 0,
      );
}

class Invoice {
  final String id;
  final CustomerRef customer;
  final String invoiceNumber;
  final List<InvoiceLineItem> lineItems;
  final double subtotal;
  final double total;
  final double amountPaid;
  final String status;
  final String? subject;
  final String? paymentTerms;
  final DateTime issueDate;
  final DateTime dueDate;

  /// Set while [status] is 'scheduled': when Schedule Send will email it
  /// (local time). Cleared once sent or the schedule is cancelled.
  final DateTime? scheduledSendAt;

  /// Booking changes since the invoice was sent; empty when there are none.
  final List<InvoiceBookingChange> bookingChanges;

  Invoice({
    required this.id,
    required this.customer,
    required this.invoiceNumber,
    required this.lineItems,
    required this.subtotal,
    required this.total,
    this.amountPaid = 0,
    required this.status,
    this.subject,
    this.paymentTerms,
    required this.issueDate,
    required this.dueDate,
    this.scheduledSendAt,
    this.bookingChanges = const [],
  });

  /// Only drafts can be scheduled, and a scheduled one moved -- the backend's
  /// scheduleSend() rule.
  bool get canScheduleSend => status == 'draft' || status == 'scheduled';

  /// Outstanding balance, never negative.
  double get balanceDue => (total - amountPaid).clamp(0, double.infinity);

  /// Nothing left to pay: marked paid, or payments already cover the total
  /// (the admin's isInvoicePaid). Recording another payment asks first.
  bool get isPaid => status == 'paid' || (total > 0 && amountPaid >= total);

  /// A partial payment doesn't change the stored status (it stays 'sent'
  /// until fully covered -- see the backend's applyPayment()), so "partially
  /// paid" is derived for display, same as the admin's badge.
  bool get isPartiallyPaid => status == 'sent' && amountPaid > 0 && amountPaid < total;

  /// With the customer and still carrying a balance: not a draft, not queued,
  /// not cancelled, and payments don't yet cover the total -- the admin's
  /// "Outstanding (balance due)" filter.
  bool get isOutstanding =>
      status != 'draft' && status != 'scheduled' && status != 'cancelled' && total - amountPaid > 0;

  factory Invoice.fromJson(Map<String, dynamic> json) => Invoice(
        id: json['_id'] as String,
        customer: CustomerRef.fromDynamic(json['customer']),
        invoiceNumber: json['invoiceNumber'] as String? ?? '',
        lineItems: (json['lineItems'] as List<dynamic>? ?? [])
            .map((e) => InvoiceLineItem.fromJson(e as Map<String, dynamic>))
            .toList(),
        subtotal: (json['subtotal'] as num?)?.toDouble() ?? 0,
        total: (json['total'] as num?)?.toDouble() ?? 0,
        amountPaid: (json['amountPaid'] as num?)?.toDouble() ?? 0,
        status: json['status'] as String? ?? 'draft',
        subject: json['subject'] as String?,
        paymentTerms: json['paymentTerms'] as String?,
        issueDate: DateTime.parse(json['issueDate'] as String),
        dueDate: DateTime.parse(json['dueDate'] as String),
        scheduledSendAt: json['scheduledSendAt'] == null
            ? null
            : DateTime.parse(json['scheduledSendAt'] as String).toLocal(),
        bookingChanges: (json['bookingChanges'] as List<dynamic>? ?? [])
            .map((e) => InvoiceBookingChange.fromJson(e as Map<String, dynamic>))
            .toList(),
      );
}
