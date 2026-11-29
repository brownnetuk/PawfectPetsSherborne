import 'dart:typed_data';
import '../models/animal.dart';
import '../models/annual_leave.dart';
import '../models/appointment.dart';
import '../models/audit_log_entry.dart';
import '../models/bank_account.dart';
import '../models/bank_holiday.dart';
import '../models/bank_transfer.dart';
import '../models/boarding_booking.dart';
import '../models/booking.dart';
import '../models/booking_observation.dart';
import '../models/checklist.dart';
import '../models/day_booking.dart';
import '../models/finance_report.dart';
import '../models/payment.dart' as models;
import '../models/crm_activity.dart';
import '../models/customer.dart';
import '../models/expense.dart';
import '../models/form_submission.dart';
import '../models/form_summary.dart';
import '../models/invoice.dart';
import '../models/message.dart';
import '../models/product.dart';
import '../models/notification_item.dart';
import '../models/notification_settings.dart';
import '../models/quote.dart';
import '../models/staff.dart';
import '../models/visit_mapping.dart';
import 'api_client.dart';

class Repository {
  final ApiClient _client;
  Repository(this._client);

  // Session cache for slowly-changing, read-only reference data (managed in the
  // admin, never mutated here). Fetched once, then reused across screens so
  // re-entering the bookings/invoice/quote screens doesn't refetch them every
  // time. Pull-to-refresh calls refreshReferenceData() to force a reload.
  List<Product>? _productsCache;
  List<BankHoliday>? _bankHolidaysCache;
  List<AnnualLeave>? _annualLeaveCache;
  VisitMapping? _visitMappingCache;

  /// Clears the reference-data cache so the next read refetches from the server.
  void refreshReferenceData() {
    _productsCache = null;
    _bankHolidaysCache = null;
    _annualLeaveCache = null;
    _visitMappingCache = null;
  }

  // --- auth ---
  Future<({String token, Staff staff})> login(String username, String password) async {
    final json = await _client.post('/auth/login', {'username': username, 'password': password});
    return (
      token: json['accessToken'] as String,
      staff: Staff.fromJson(json['staff'] as Map<String, dynamic>),
    );
  }

  Future<Staff> me() async => Staff.fromJson(await _client.get('/auth/me'));

  // --- customers ---
  Future<List<Customer>> listCustomers() async =>
      (await _client.getList('/customers')).map((e) => Customer.fromJson(e)).toList();

  // --- messages ---
  Future<List<Conversation>> listConversations() async =>
      (await _client.getList('/messages/conversations')).map((e) => Conversation.fromJson(e)).toList();

  Future<List<Message>> messageThread(String customerId) async =>
      (await _client.getList('/messages/$customerId')).map((e) => Message.fromJson(e)).toList();

  Future<void> sendMessage(String customerId, String body) =>
      _client.post('/messages/$customerId', {'body': body});

  Future<void> deleteMessage(String customerId, String messageId) =>
      _client.delete('/messages/$customerId/$messageId');

  Future<int> messagesUnreadCount() async {
    final json = await _client.get('/messages/unread-count');
    return (json['count'] as num?)?.toInt() ?? 0;
  }

  Future<Customer> getCustomer(String id) async =>
      Customer.fromJson(await _client.get('/customers/$id'));

  /// Creates a minimal "lead" customer (first/last name + email, status
  /// pending) — the same quick-add the admin app uses; full details come
  /// later via the intake form.
  Future<Customer> createLead({required String firstName, String? surname, required String email}) async =>
      Customer.fromJson(await _client.post('/customers/leads', {
        'firstName': firstName,
        if (surname != null && surname.isNotEmpty) 'surname': surname,
        'email': email,
      }));

  /// Permanently deletes a customer. The server rejects this (409) if they
  /// still have pets/bookings/invoices/quotes/activity on file.
  Future<void> deleteCustomer(String id) => _client.delete('/customers/$id');

  /// Emails the customer the 'add_pet' triggered email carrying a link to the
  /// public /intake/:customerId/add-pet flow -- mirrors the admin's
  /// Customer > Pets > New pet > "Send a link to the customer".
  Future<void> sendAddPetEmail({
    required String to,
    required String name,
    required String link,
    required String customerId,
  }) =>
      _client.post('/settings/email/send', {
        'trigger': 'add_pet',
        'to': to,
        'name': name,
        'link': link,
        'customerId': customerId,
      });

  // --- forms (send a customer a fill-in link) ---
  Future<List<FormSummary>> listForms() async =>
      (await _client.getList('/forms')).map((e) => FormSummary.fromJson(e)).toList();

  /// Every form ever sent to a customer -- pending links awaiting a reply and
  /// completed submissions with their answers.
  Future<List<FormSubmission>> listFormSubmissions(String customerId) async =>
      (await _client.getList('/form-submissions', query: {'customer': customerId}))
          .map((e) => FormSubmission.fromJson(e as Map<String, dynamic>))
          .toList();

  /// One form submission by id -- used to open a boarding booking's
  /// pre-check-in/check-in/check-out form from the submission id the booking
  /// carries.
  Future<FormSubmission> getFormSubmission(String id) async =>
      FormSubmission.fromJson(await _client.get('/form-submissions/$id'));

  /// Creates a pending form submission and returns its id -- the public
  /// /forms/:id link the customer fills in points at this.
  Future<String> createFormSubmission({
    required String formId,
    required String customerId,
    required String recipientEmail,
    String? recipientName,
    // Which of the customer's pets the form is for (shapes a per-pet group).
    List<String>? animalIds,
    // Opening a booking's check-in/check-out ('checkIn'/'checkOut') to fill
    // in: the backend hands back that booking's still-pending one for this
    // stage if there is one, instead of creating another.
    String? forBookingId,
    String? bookingStage,
  }) async {
    final json = await _client.post('/form-submissions', {
      'form': formId,
      'customer': customerId,
      'recipientEmail': recipientEmail,
      if (recipientName != null && recipientName.isNotEmpty) 'recipientName': recipientName,
      if (animalIds != null && animalIds.isNotEmpty) 'animals': animalIds,
      if (forBookingId != null && bookingStage != null) ...{
        'forBooking': forBookingId,
        'bookingStage': bookingStage,
      },
    });
    return json['_id'] as String;
  }

  /// The fill-page view of a submission: fields resolved for the recipient
  /// (placeholders substituted, customerPets options resolved) -- the same
  /// GET /form-submissions/:id/public the intake app and the admin's
  /// check-in/check-out fill modal use.
  Future<Map<String, dynamic>> getFormSubmissionPublic(String id) =>
      _client.get('/form-submissions/$id/public');

  /// Submits a filled-in form (answers keyed by field id) -- the same
  /// endpoint the customer's fill page posts to.
  Future<void> submitFormSubmission(String id, Map<String, dynamic> answers) =>
      _client.post('/form-submissions/$id/submit', {'answers': answers});

  /// Emails the customer the 'form' triggered email with the fill-in link. The
  /// backend rebuilds the link host from PUBLIC_INTAKE_URL, so the exact base
  /// URL passed here doesn't matter (only its /forms/:id path).
  Future<void> sendFormEmail({
    required String to,
    required String name,
    required String link,
    required String customerId,
    required String formName,
  }) =>
      _client.post('/settings/email/send', {
        'trigger': 'form',
        'to': to,
        'name': name,
        'link': link,
        'customerId': customerId,
        'formName': formName,
      });

  /// Staff edit of the customer record (client details, emergency contact,
  /// vet, security) -- same PATCH the admin's Edit Customer modal sends. The
  /// backend merges `security` field-by-field (a blank alarmInstructions left
  /// out of the payload keeps the stored encrypted value) and carries the vet
  /// authorisation forward.
  Future<Customer> updateCustomer(String id, Map<String, dynamic> patch) async =>
      Customer.fromJson(await _client.patch('/customers/$id', patch));

  Future<Customer> updateCustomerStatus(String id, String status) async =>
      Customer.fromJson(await _client.patch('/customers/$id/status', {'status': status}));

  /// Saves the Customer Defaults (default product, travel, regular days) --
  /// same PATCH the admin's Customer Defaults tab uses. Nulls clear a product.
  Future<Customer> updateCustomerDefaults(
    String id, {
    required String? defaultProduct,
    required bool travelChargeable,
    required bool travelChargeableWalks,
    required String? travelProduct,
    required List<String> regularDays,
  }) async =>
      Customer.fromJson(await _client.patch('/customers/$id', {
        'defaultProduct': defaultProduct,
        'travelChargeable': travelChargeable,
        'travelChargeableWalks': travelChargeableWalks,
        'travelProduct': travelProduct,
        'regularDays': regularDays,
      }));

  /// Enables/disables the customer's portal app login. Enabling emails them a
  /// welcome/set-password link, so callers confirm first.
  Future<void> setCustomerPortalActive(String id, bool active) =>
      _client.patch('/customers/$id/portal', {'active': active});

  Future<void> sendCustomerPortalReset(String id) => _client.post('/customers/$id/portal/reset', {});

  /// System activity trail for a customer (invoices, quotes, payments, emails
  /// sent/read, deposits, etc.), newest first from the backend.
  Future<List<AuditLogEntry>> listCustomerActivity(String customerId) async =>
      (await _client.getList('/audit-log', query: {'customer': customerId}))
          .map((e) => AuditLogEntry.fromJson(e))
          .toList();

  /// Everything recorded against one invoice (created, sent, read, deposit
  /// requested, payments, reminders, schedule changes), newest first -- the
  /// same query the admin's InvoiceActivityPanel uses.
  Future<List<AuditLogEntry>> listInvoiceActivity(String invoiceId) async =>
      (await _client.getList('/audit-log', query: {'invoice': invoiceId}))
          .map((e) => AuditLogEntry.fromJson(e))
          .toList();

  Future<String?> getAlarmInstructions(String id) async {
    final json = await _client.get('/customers/$id/alarm-instructions');
    return json['instructions'] as String?;
  }

  // --- animals ---
  Future<List<Animal>> listAnimals(String customerId) async =>
      (await _client.getList('/animals', query: {'customer': customerId}))
          .map((e) => Animal.fromJson(e))
          .toList();

  /// Map of customer id -> their pets' names, for searching customers by pet.
  Future<Map<String, List<String>>> petNamesByCustomer() async {
    final list = await _client.getList('/animals');
    final map = <String, List<String>>{};
    for (final e in list) {
      final m = e as Map<String, dynamic>;
      final customer = m['customer'];
      final customerId = customer is String
          ? customer
          : (customer is Map<String, dynamic> ? customer['_id'] as String? : null);
      final name = m['name'] as String?;
      if (customerId != null && name != null && name.isNotEmpty) {
        (map[customerId] ??= []).add(name);
      }
    }
    return map;
  }

  /// Partial update of a pet (only the given fields are changed).
  Future<Animal> updateAnimal(String id, Map<String, dynamic> patch) async =>
      Animal.fromJson(await _client.patch('/animals/$id', patch));

  /// Deletes a pet. The server rejects this (409) if it's on any booking.
  Future<void> deleteAnimal(String id) => _client.delete('/animals/$id');

  // --- bookings ---
  Future<List<Booking>> listBookings({String? customerId}) async => (await _client.getList(
        '/bookings',
        query: customerId != null ? {'customer': customerId} : null,
      ))
          .map((e) => Booking.fromJson(e))
          .toList();

  Future<Booking> updateBookingStatus(String id, String status) async =>
      Booking.fromJson(await _client.patch('/bookings/$id', {'status': status}));

  // --- checklists (Boarding > Checklists; templates live in admin Settings) ---

  /// Every reusable checklist template, as the admin's Settings > Boarding >
  /// Checklists lists them. Not gated: any staff member can assign one.
  Future<List<ChecklistTemplate>> listChecklistTemplates() async =>
      (await _client.getList('/checklist-templates')).map((e) => ChecklistTemplate.fromJson(e)).toList();

  /// Creates a template. The server requires the `settings.manage`
  /// permission, so a plain staff login gets a 403 the caller should show.
  Future<ChecklistTemplate> createChecklistTemplate({
    required String category, // 'boarding' | 'dayCare'
    required String name,
    String? completeByTime,
    required List<String> items,
    bool autoAssign = false,
  }) async =>
      ChecklistTemplate.fromJson(await _client.post('/checklist-templates', {
        'category': category,
        'name': name,
        if (completeByTime != null && completeByTime.isNotEmpty) 'completeByTime': completeByTime,
        'items': items,
        'autoAssign': autoAssign,
      }));

  /// The checklists assigned to days from [from] (inclusive) to [to]
  /// (exclusive), same $gte/$lt range as day bookings.
  Future<List<ChecklistAssignment>> listChecklistAssignments({required DateTime from, required DateTime to}) async =>
      (await _client.getList('/checklist-assignments', query: {'from': _ymd(from), 'to': _ymd(to)}))
          .map((e) => ChecklistAssignment.fromJson(e))
          .toList();

  /// Assigns a copy of [templateId] to [date]. The server snapshots the
  /// template's name, items, category and complete-by time.
  Future<ChecklistAssignment> assignChecklist({required String templateId, required DateTime date}) async =>
      ChecklistAssignment.fromJson(
          await _client.post('/checklist-assignments', {'template': templateId, 'date': _ymd(date)}));

  /// Ticks or unticks item [index]; the server records who did it from the
  /// logged-in staff member.
  Future<ChecklistAssignment> toggleChecklistItem(String id, int index) async =>
      ChecklistAssignment.fromJson(await _client.patch('/checklist-assignments/$id/items/$index', {}));

  /// Saves the day's notes and/or sign-off signature (a base64 PNG data URI;
  /// an empty string clears the sign-off). Only the keys given are sent.
  Future<ChecklistAssignment> updateChecklistAssignment(String id, {String? notes, String? signatureImage}) async =>
      ChecklistAssignment.fromJson(await _client.patch('/checklist-assignments/$id', {
        if (notes != null) 'notes': notes,
        if (signatureImage != null) 'signatureImage': signatureImage,
      }));

  Future<void> deleteChecklistAssignment(String id) => _client.delete('/checklist-assignments/$id');

  // --- day bookings (the calendar: one dog + one day + one product) ---
  static String _ymd(DateTime d) =>
      '${d.year.toString().padLeft(4, '0')}-${d.month.toString().padLeft(2, '0')}-${d.day.toString().padLeft(2, '0')}';

  /// Day bookings from [from] (inclusive) to [to] (exclusive) — pass the day
  /// after the last visible day as [to], matching the backend's $gte/$lt range.
  Future<List<DayBooking>> listDayBookings({required DateTime from, required DateTime to}) async =>
      (await _client.getList('/day-bookings', query: {'from': _ymd(from), 'to': _ymd(to)}))
          .map((e) => DayBooking.fromJson(e))
          .toList();

  Future<DayBooking> createDayBooking({
    required String animalId,
    List<String> additionalAnimalIds = const [],
    required DateTime date,
    required String productId,
    int quantity = 1,
    String? visitTime,
  }) async =>
      DayBooking.fromJson(await _client.post('/day-bookings', {
        'animal': animalId,
        if (additionalAnimalIds.isNotEmpty) 'additionalAnimals': additionalAnimalIds,
        'date': _ymd(date),
        'product': productId,
        'quantity': quantity,
        if (visitTime != null) 'visitTime': visitTime,
      }));

  Future<DayBooking> updateDayBooking(
    String id, {
    DateTime? date,
    String? productId,
    int? quantity,
    String? invoiceId,
  }) async =>
      DayBooking.fromJson(await _client.patch('/day-bookings/$id', {
        if (date != null) 'date': _ymd(date),
        if (productId != null) 'product': productId,
        if (quantity != null) 'quantity': quantity,
        if (invoiceId != null) 'invoice': invoiceId,
      }));

  Future<void> deleteDayBooking(String id) => _client.delete('/day-bookings/$id');

  /// Deletes a whole boarding stay (every row sharing this stayId). Used when
  /// removing any day of a boarding booking -- the stay goes as a unit.
  Future<void> deleteStay(String stayId) => _client.delete('/day-bookings/stay/$stayId');

  /// Every row of one boarding stay (boarding days, attached day care and the
  /// pick-up placeholder), oldest first -- the calendar's Booking summary.
  Future<List<DayBooking>> listStay(String stayId) async =>
      (await _client.getList('/day-bookings/stay/$stayId')).map((e) => DayBooking.fromJson(e)).toList();

  /// Every day booking for one customer, oldest first. Used to find the run
  /// of days a walk/visit entry belongs to (those rows carry no stayId).
  Future<List<DayBooking>> listCustomerDayBookings(String customerId) async =>
      (await _client.getList('/day-bookings/by-customer/$customerId'))
          .map((e) => DayBooking.fromJson(e))
          .toList();

  /// The Settings > Bookings > Visits product mapping (visit count × day-type).
  Future<VisitMapping> getVisitMapping() async =>
      _visitMappingCache ??= VisitMapping.fromJson(await _client.get('/settings/visits'));

  // --- appointments (standalone calendar entries, shown blue) ---
  Future<List<Appointment>> listAppointments({required DateTime from, required DateTime to}) async =>
      (await _client.getList('/appointments', query: {'from': _ymd(from), 'to': _ymd(to)}))
          .map((e) => Appointment.fromJson(e))
          .toList();

  Future<Appointment> createAppointment({
    required String customerId,
    required String reason,
    required DateTime date,
    required String time,
  }) async =>
      Appointment.fromJson(await _client.post('/appointments', {
        'customer': customerId,
        'reason': reason,
        'date': _ymd(date),
        'time': time,
      }));

  Future<void> deleteAppointment(String id) => _client.delete('/appointments/$id');

  /// Registers this device's APNs token so the backend can send appointment
  /// reminders to it.
  Future<void> registerPushToken(String token) =>
      _client.post('/push/register', {'token': token, 'platform': 'ios'});

  // --- notification feed (shared with the admin bell) ---
  Future<List<NotificationItem>> getNotifications() async =>
      (await _client.getList('/notifications'))
          .map((j) => NotificationItem.fromJson(j as Map<String, dynamic>))
          .toList();

  Future<int> getUnreadNotificationCount() async =>
      ((await _client.get('/notifications/unread-count'))['count'] as num?)?.toInt() ?? 0;

  Future<void> markNotificationRead(String id) => _client.post('/notifications/$id/read', {});

  Future<void> markAllNotificationsRead() => _client.post('/notifications/mark-read', {});

  /// The deposit percentage configured in the admin's Settings > Deposit
  /// (from GET /settings/business) -- the same figure the backend's "Request
  /// Deposit" flow applies to an invoice total. Null if the server response
  /// carries none.
  Future<double?> getDepositPercentage() async {
    final json = await _client.get('/settings/business');
    return (json['depositPercentage'] as num?)?.toDouble();
  }

  /// Business name + contact line for the price-list PDF's header/sign-off.
  Future<({String name, String contactLine, String priceListInformation})>
      getBusinessContact() async {
    final json = await _client.get('/settings/business');
    final contact = [json['telephone'], json['email']]
        .whereType<String>()
        .where((v) => v.trim().isNotEmpty)
        .join('  ·  ');
    return (
      name: json['name'] as String? ?? 'PawfectPets Sherborne',
      contactLine: contact,
      // Settings > Invoice/Quotes > Price list Information.
      priceListInformation: json['priceListInformation'] as String? ?? '',
    );
  }

  /// The business logo bytes (Settings > Business Info), or null if none.
  Future<Uint8List?> getBusinessLogo() async {
    try {
      return await _client.getBytes('/settings/business/logo');
    } catch (_) {
      return null;
    }
  }

  /// Emails the price-list PDF (built client-side) to an ad-hoc recipient.
  Future<void> sendPriceListEmail({
    required String recipientName,
    required String recipientEmail,
    required String attachmentData,
    required String attachmentName,
  }) =>
      _client.postVoid('/products/price-list/email', {
        'recipientName': recipientName,
        'recipientEmail': recipientEmail,
        'attachmentData': attachmentData,
        'attachmentName': attachmentName,
      });

  // --- notification settings (global push preferences) ---
  Future<NotificationSettings> getNotificationSettings() async =>
      NotificationSettings.fromJson(await _client.get('/settings/notifications'));

  Future<NotificationSettings> updateNotificationSettings(Map<String, dynamic> patch) async =>
      NotificationSettings.fromJson(await _client.patch('/settings/notifications', patch));

  /// All animals as lightweight refs (id, name, species, owner id), for the
  /// bookings calendar's "Add dog" / "Recommended" lists.
  Future<List<AnimalRef>> listAllAnimals() async =>
      (await _client.getList('/animals')).map((e) => AnimalRef.fromJson(e)).toList();

  // --- CRM activity ---
  Future<List<CrmActivity>> listActivities({String? customerId}) async => (await _client.getList(
        '/crm/activities',
        query: customerId != null ? {'customer': customerId} : null,
      ))
          .map((e) => CrmActivity.fromJson(e))
          .toList();

  // --- products (invoice line-item catalogue) ---
  Future<List<Product>> listProducts() async =>
      _productsCache ??= (await _client.getList('/products')).map((e) => Product.fromJson(e)).toList();

  /// Named bank-holiday dates, used to work out a date's day-type for product
  /// availability restrictions (Bookings + invoice/quote line items).
  Future<List<BankHoliday>> listBankHolidays() async =>
      _bankHolidaysCache ??= (await _client.getList('/bank-holidays')).map((e) => BankHoliday.fromJson(e)).toList();

  Future<List<AnnualLeave>> listAnnualLeave() async =>
      _annualLeaveCache ??= (await _client.getList('/annual-leave')).map((e) => AnnualLeave.fromJson(e)).toList();

  // --- invoices ---
  Future<List<Invoice>> listInvoices({String? customerId}) async => (await _client.getList(
        '/invoices',
        query: customerId != null ? {'customer': customerId} : null,
      ))
          .map((e) => Invoice.fromJson(e))
          .toList();

  Future<Invoice> getInvoice(String id) async =>
      Invoice.fromJson(await _client.get('/invoices/$id'));

  // --- quotes ---
  Future<List<Quote>> listQuotes({String? customerId}) async => (await _client.getList(
        '/quotes',
        query: customerId != null ? {'customer': customerId} : null,
      ))
          .map((e) => Quote.fromJson(e))
          .toList();

  Future<Quote> getQuote(String id) async => Quote.fromJson(await _client.get('/quotes/$id'));

  Future<Uint8List> getQuotePdf(String id) async => _client.getBytes('/quotes/$id/pdf');

  /// Creates a quote against either an existing customer ([customerId]) or a
  /// manual/placeholder customer ([manualCustomerName] + [manualCustomerEmail]).
  Future<Quote> createQuote({
    String? customerId,
    String? manualCustomerName,
    String? manualCustomerEmail,
    required List<InvoiceLineItem> lineItems,
    required DateTime issueDate,
    required DateTime validUntil,
    String? subject,
    String? paymentTerms,
    // The Visits/Day Care/Boarding section's inputs (a quote carries at most
    // one), persisted on the quote so accepting it creates the matching
    // calendar bookings server-side.
    Map<String, dynamic>? visitPlan,
    Map<String, dynamic>? dayCarePlan,
    Map<String, dynamic>? boardingPlan,
  }) async =>
      Quote.fromJson(await _client.post('/quotes', {
        if (customerId != null && customerId.isNotEmpty) 'customer': customerId,
        if (manualCustomerName != null && manualCustomerName.isNotEmpty)
          'manualCustomerName': manualCustomerName,
        if (manualCustomerEmail != null && manualCustomerEmail.isNotEmpty)
          'manualCustomerEmail': manualCustomerEmail,
        'lineItems': lineItems.map((e) => e.toJson()).toList(),
        'issueDate': issueDate.toIso8601String(),
        'validUntil': validUntil.toIso8601String(),
        if (subject != null && subject.isNotEmpty) 'subject': subject,
        if (paymentTerms != null && paymentTerms.isNotEmpty) 'paymentTerms': paymentTerms,
        if (visitPlan != null) 'visitPlan': visitPlan,
        if (dayCarePlan != null) 'dayCarePlan': dayCarePlan,
        if (boardingPlan != null) 'boardingPlan': boardingPlan,
      }));

  /// The reference-numbered Boarding & Day Care bookings with their derived
  /// workflow status -- same list the admin's Boarding & Day Care > Bookings
  /// tab shows.
  Future<List<BoardingBookingWithStatus>> listBoardingBookings() async =>
      (await _client.getList('/boarding-bookings'))
          .map((e) => BoardingBookingWithStatus.fromJson(e as Map<String, dynamic>))
          .toList();

  /// Creates a reference-numbered Boarding & Day Care booking directly (no
  /// quote) -- the same "+ New booking" as the admin's Bookings tab. The
  /// server books the stay on the calendar and raises its invoice
  /// immediately. Dates are 'YYYY-MM-DD'; endDate applies to boarding only,
  /// dropOffPeriod/collectionPeriod to day care only.
  Future<void> createBoardingBooking({
    required String customerId,
    required List<String> animalIds,
    required String type, // 'boarding' | 'dayCare'
    required String startDate,
    required String dropOffTime,
    String? endDate,
    required String pickUpTime,
    String? dropOffPeriod,
    String? collectionPeriod,
    String? notes,
  }) =>
      _client.post('/boarding-bookings', {
        'customer': customerId,
        'animals': animalIds,
        'type': type,
        'startDate': startDate,
        'dropOffTime': dropOffTime,
        if (endDate != null) 'endDate': endDate,
        'pickUpTime': pickUpTime,
        if (dropOffPeriod != null) 'dropOffPeriod': dropOffPeriod,
        if (collectionPeriod != null) 'collectionPeriod': collectionPeriod,
        if (notes != null && notes.isNotEmpty) 'notes': notes,
      });

  /// The Settings > Boarding workflow configuration (which forms to use for
  /// pre-check-in/check-in/check-out, per booking type).
  Future<Map<String, dynamic>> getBoardingWorkflowSettings() => _client.get('/settings/boarding');

  /// Emails the customer a payment request for the booking's invoice -- a
  /// deposit (the configured percentage) or the full amount -- and records
  /// which was sent on the booking. Same action as the admin's Request
  /// deposit / Request full payment buttons.
  Future<void> requestBoardingPayment(String id, String type) =>
      _client.post('/boarding-bookings/$id/request-payment', {'type': type});

  /// Links a completed check-in form onto the booking and marks it checked in.
  Future<void> recordBoardingCheckIn(String id, String submissionId) =>
      _client.post('/boarding-bookings/$id/check-in', {'submission': submissionId});

  /// Links a completed check-out form onto the booking and marks it checked out.
  Future<void> recordBoardingCheckOut(String id, String submissionId) =>
      _client.post('/boarding-bookings/$id/check-out', {'submission': submissionId});

  /// Emails the customer a pre-check-in fill-in link for a boarding booking --
  /// the same "Send now" action as the admin. The server picks the configured
  /// pre-check-in form for the booking's type and pre-fills it from the
  /// customer/pet records.
  Future<void> sendBoardingPreCheckIn(String id) => _client.post('/boarding-bookings/$id/send-pre-check-in', {});

  /// Emails the customer the Booking Confirmation PDF (built on the device,
  /// see utils/booking_confirmation_pdf.dart) with the "Booking Confirmation"
  /// email template, and stamps `confirmationSentAt` -- the admin's
  /// BookingConfirmationModal "Send by Email".
  Future<void> sendBoardingConfirmation(String id, {required String dataUri, required String fileName}) =>
      _client.post('/boarding-bookings/$id/send-confirmation', {
        'attachmentData': dataUri,
        'attachmentName': fileName,
      });

  /// Business Info fields the Booking Confirmation PDF needs (contact line,
  /// address, and the Settings > Boarding information/terms rich text).
  Future<
      ({
        String name,
        String telephone,
        String email,
        String address,
        String website,
        String bookingInformation,
        String bookingTerms,
      })> getBusinessForConfirmation() async {
    final json = await _client.get('/settings/business');
    String s(String key) => (json[key] as String? ?? '').trim();
    final town = [s('town'), s('postcode')].where((v) => v.isNotEmpty).join(' ');
    return (
      name: json['name'] as String? ?? 'PawfectPets Sherborne',
      telephone: s('telephone'),
      email: s('email'),
      address: [s('address'), town].where((v) => v.isNotEmpty).join(', '),
      website: s('website'),
      bookingInformation: s('bookingInformation'),
      bookingTerms: s('bookingTerms'),
    );
  }

  /// The product breakdown for a boarding stay (whole 24h boarding days plus a
  /// leftover half day), resolved to the products configured in Settings >
  /// Bookings > Boarding -- the same endpoint the admin's New Booking modal
  /// and quote form call. [startIso]/[endIso] are ISO datetimes. Returns
  /// {boardingDays, partial, lines: [{productId, placeholder, ...}], missing}.
  Future<Map<String, dynamic>> getBoardingPlan(String startIso, String endIso, int dogCount) =>
      _client.get('/day-bookings/boarding-plan', query: {
        'start': startIso,
        'end': endIso,
        'dogCount': '$dogCount',
      });

  /// Accepts a quote and converts it into an invoice (server also emails a
  /// deposit request). Returns the new invoice number, if available.
  Future<String?> acceptQuote(String id) async {
    final json = await _client.post('/quotes/$id/accept', {});
    final invoice = json['invoice'];
    return invoice is Map<String, dynamic> ? invoice['invoiceNumber'] as String? : null;
  }

  Future<Quote> updateQuote(String id, Map<String, dynamic> patch) async =>
      Quote.fromJson(await _client.patch('/quotes/$id', patch));

  Future<void> deleteQuote(String id) => _client.delete('/quotes/$id');

  Future<Quote> sendQuoteEmail(String id) async =>
      Quote.fromJson(await _client.post('/quotes/$id/send', {}));

  /// The admin app's reusable payment-terms library.
  Future<List<InvoiceTerm>> listInvoiceTerms() async =>
      (await _client.getList('/invoice-terms')).map((e) => InvoiceTerm.fromJson(e)).toList();

  /// Partial update of an invoice (subject, terms, dates, status, ...).
  Future<Invoice> updateInvoice(String id, Map<String, dynamic> patch) async =>
      Invoice.fromJson(await _client.patch('/invoices/$id', patch));

  /// Deletes an invoice. The server rejects this (409) if it has payments or
  /// credit notes recorded against it.
  Future<void> deleteInvoice(String id) => _client.delete('/invoices/$id');

  /// The rendered invoice PDF bytes, produced server-side from the same
  /// template the web apps use.
  Future<Uint8List> getInvoicePdf(String id) async => _client.getBytes('/invoices/$id/pdf');

  /// Emails the invoice to the customer. Moves a draft to "sent".
  Future<Invoice> sendInvoiceEmail(String id) async =>
      Invoice.fromJson(await _client.post('/invoices/$id/send', {}));

  /// Deals with a sent invoice's booking changes: 'update' rebuilds its lines
  /// from the bookings (then send it again), 'difference' leaves it as sent
  /// and puts the extra on a new draft invoice (returned), 'dismiss' keeps
  /// it as it is.
  Future<({Invoice invoice, Invoice? created})> resolveInvoiceBookingChanges(String id, String action) async {
    final json = await _client.post('/invoices/$id/booking-changes', {'action': action});
    final created = json['created'];
    return (
      invoice: Invoice.fromJson(json['invoice'] as Map<String, dynamic>),
      created: created is Map<String, dynamic> ? Invoice.fromJson(created) : null,
    );
  }

  /// Schedule Send: queues a draft (or moves an already scheduled) invoice to
  /// be emailed at [sendAt]; the invoice shows as 'scheduled' until then.
  Future<Invoice> scheduleInvoiceSend(String id, DateTime sendAt) async => Invoice.fromJson(
      await _client.post('/invoices/$id/schedule-send', {'sendAt': sendAt.toUtc().toIso8601String()}));

  /// Cancels a scheduled send, putting the invoice back to draft.
  Future<void> cancelScheduledInvoiceSend(String id) => _client.delete('/invoices/$id/schedule-send');

  /// Emails a deposit request to the customer; returns the calculated deposit.
  Future<({double depositAmount, double depositPercentage})> requestDeposit(String id) async {
    final json = await _client.post('/invoices/$id/request-deposit', {});
    return (
      depositAmount: (json['depositAmount'] as num?)?.toDouble() ?? 0,
      depositPercentage: (json['depositPercentage'] as num?)?.toDouble() ?? 0,
    );
  }

  /// Adds auto-assign checklists to days already booked from [from] onwards
  /// (the admin calls this after saving an auto-assign checklist, so dogs
  /// booked before it was created still get it). Returns how many bookings
  /// were checked.
  Future<int> syncChecklists(DateTime from) async {
    final day = '${from.year.toString().padLeft(4, '0')}-'
        '${from.month.toString().padLeft(2, '0')}-'
        '${from.day.toString().padLeft(2, '0')}';
    final json = await _client.post('/day-bookings/sync-checklists?from=$day', {});
    return (json['bookings'] as num?)?.toInt() ?? 0;
  }

  /// Emails an overdue-payment reminder (the "Payment Overdue" template) for
  /// the balance still owing; the server rejects paid/cancelled invoices and
  /// ones with nothing outstanding. Returns what it chased.
  Future<({double balanceDue, int daysOverdue})> sendOverdueReminder(String id) async {
    final json = await _client.post('/invoices/$id/overdue-reminder', {});
    return (
      balanceDue: (json['balanceDue'] as num?)?.toDouble() ?? 0,
      daysOverdue: (json['daysOverdue'] as num?)?.toInt() ?? 0,
    );
  }

  // --- booking observations (care notes on a boarding/day care booking) ---
  Future<List<BookingObservation>> listBookingObservations(String bookingId) async =>
      (await _client.getList('/boarding-bookings/$bookingId/observations'))
          .map((e) => BookingObservation.fromJson(e))
          .toList();

  Future<void> createBookingObservation(
    String bookingId, {
    required DateTime observedAt,
    required String category,
    String? description,
    List<String> photos = const [],
  }) =>
      _client.post('/boarding-bookings/$bookingId/observations', {
        'observedAt': observedAt.toUtc().toIso8601String(),
        'category': category,
        if (description != null && description.isNotEmpty) 'description': description,
        if (photos.isNotEmpty) 'photos': photos,
      });

  Future<void> updateBookingObservation(
    String bookingId,
    String id, {
    required DateTime observedAt,
    required String category,
    String? description,
    List<String> photos = const [],
  }) =>
      // Unlike create, always sends description/photos so clearing them on an
      // edit actually clears them (the admin form does the same).
      _client.patch('/boarding-bookings/$bookingId/observations/$id', {
        'observedAt': observedAt.toUtc().toIso8601String(),
        'category': category,
        'description': description ?? '',
        'photos': photos,
      });

  Future<void> deleteBookingObservation(String bookingId, String id) =>
      _client.delete('/boarding-bookings/$bookingId/observations/$id');

  // --- payments ---
  Future<List<PaymentMethod>> listPaymentMethods() async =>
      (await _client.getList('/payment-methods')).map((e) => PaymentMethod.fromJson(e)).toList();

  /// Records a payment and returns its id. The server's automatic "Thank You"
  /// email is suppressed -- the payment sheet asks first and sends it via
  /// [sendPaymentThankYou] only on a yes.
  Future<String> recordPayment({
    required String invoiceId,
    required DateTime date,
    required double amount,
    required String accountId,
    String? paymentMethod,
    double? charges,
  }) async {
    final created = await _client.post('/payments', {
      'invoice': invoiceId,
      'date': date.toIso8601String(),
      'amount': amount,
      'account': accountId,
      if (paymentMethod != null && paymentMethod.isNotEmpty) 'paymentMethod': paymentMethod,
      if (charges != null && charges > 0) 'charges': charges,
      'skipThankYouEmail': true,
    });
    return created['_id'] as String? ?? '';
  }

  /// Emails the customer the "Thank You" for a recorded payment. The server
  /// responds with no body, hence postVoid.
  Future<void> sendPaymentThankYou(String paymentId) =>
      _client.postVoid('/payments/$paymentId/send-email', {});

  /// Edits an existing payment. The server reverses the old invoice/account
  /// effects and re-applies them with these values.
  Future<void> updatePayment(
    String id, {
    required String invoiceId,
    required DateTime date,
    required double amount,
    required String accountId,
    String? paymentMethod,
    double? charges,
  }) async =>
      _client.patch('/payments/$id', {
        'invoice': invoiceId,
        'date': date.toIso8601String(),
        'amount': amount,
        'account': accountId,
        'paymentMethod': paymentMethod ?? '',
        'charges': charges ?? 0,
      });

  /// Deletes a payment; the server restores the invoice balance and reverses
  /// the account adjustment (and any linked charges expense).
  Future<void> deletePayment(String id) => _client.delete('/payments/$id');


  /// Creates a draft invoice. The server assigns the invoice number and
  /// computes subtotal/total from the line items, so we only send inputs.
  Future<Invoice> createInvoice({
    required String customerId,
    required List<InvoiceLineItem> lineItems,
    required DateTime issueDate,
    required DateTime dueDate,
    String? subject,
    String? paymentTerms,
    String? bookingId,
  }) async =>
      Invoice.fromJson(await _client.post('/invoices', {
        'customer': customerId,
        'lineItems': lineItems.map((e) => e.toJson()).toList(),
        'issueDate': issueDate.toIso8601String(),
        'dueDate': dueDate.toIso8601String(),
        if (subject != null && subject.isNotEmpty) 'subject': subject,
        if (paymentTerms != null && paymentTerms.isNotEmpty) 'paymentTerms': paymentTerms,
        if (bookingId != null) 'booking': bookingId,
      }));

  // --- expenses ---
  Future<List<Expense>> listExpenses() async =>
      (await _client.getList('/expenses')).map((e) => Expense.fromJson(e)).toList();

  Future<Expense> getExpense(String id) async =>
      Expense.fromJson(await _client.get('/expenses/$id'));

  Future<Expense> updateExpense(String id, Map<String, dynamic> patch) async =>
      Expense.fromJson(await _client.patch('/expenses/$id', patch));

  Future<void> deleteExpense(String id) => _client.delete('/expenses/$id');

  // --- financial: payments, bank accounts, reports ---
  Future<List<models.Payment>> listPayments() async =>
      (await _client.getList('/payments')).map((e) => models.Payment.fromJson(e)).toList();

  Future<List<BankAccount>> listBankAccountsDetailed() async =>
      (await _client.getList('/bank-accounts')).map((e) => BankAccount.fromJson(e)).toList();

  Future<({double openingBalance, List<BankTransaction> transactions})> getBankTransactions(
    String accountId,
    int month,
    int year,
  ) async {
    final json = await _client.get(
      '/bank-accounts/$accountId/transactions',
      query: {'month': '$month', 'year': '$year'},
    );
    return (
      openingBalance: (json['openingBalance'] as num?)?.toDouble() ?? 0,
      transactions: (json['transactions'] as List<dynamic>? ?? [])
          .map((e) => BankTransaction.fromJson(e as Map<String, dynamic>))
          .toList(),
    );
  }

  // --- bank transfers (money moved between own accounts) ---
  Future<List<BankTransfer>> listBankTransfers() async =>
      (await _client.getList('/bank-transfers')).map((e) => BankTransfer.fromJson(e)).toList();

  Future<BankTransfer> createBankTransfer({
    required DateTime date,
    String? reference,
    required String fromAccountId,
    required String toAccountId,
    required double amount,
  }) async =>
      BankTransfer.fromJson(await _client.post('/bank-transfers', {
        'date': date.toIso8601String(),
        if (reference != null && reference.isNotEmpty) 'reference': reference,
        'fromAccount': fromAccountId,
        'toAccount': toAccountId,
        'amount': amount,
      }));

  Future<BankTransfer> updateBankTransfer(
    String id, {
    required DateTime date,
    String? reference,
    required String fromAccountId,
    required String toAccountId,
    required double amount,
  }) async =>
      BankTransfer.fromJson(await _client.patch('/bank-transfers/$id', {
        'date': date.toIso8601String(),
        'reference': reference ?? '',
        'fromAccount': fromAccountId,
        'toAccount': toAccountId,
        'amount': amount,
      }));

  Future<void> deleteBankTransfer(String id) => _client.delete('/bank-transfers/$id');

  Future<List<IncomeExpenseMonth>> incomeVsExpenses({int months = 6}) async =>
      (await _client.getList('/reports/income-vs-expenses', query: {'months': '$months'}))
          .map((e) => IncomeExpenseMonth.fromJson(e))
          .toList();

  Future<List<ExpenseCategoryTotal>> expensesByCategory({int months = 6}) async =>
      (await _client.getList('/reports/expenses-by-category', query: {'months': '$months'}))
          .map((e) => ExpenseCategoryTotal.fromJson(e))
          .toList();

  Future<List<ExpenseCategory>> listExpenseCategories() async =>
      (await _client.getList('/expense-categories')).map((e) => ExpenseCategory.fromJson(e)).toList();

  Future<ExpenseCategory> createExpenseCategory(String name) async =>
      ExpenseCategory.fromJson(await _client.post('/expense-categories', {'name': name}));

  Future<Vendor> createVendor(String name) async =>
      Vendor.fromJson(await _client.post('/vendors', {'name': name}));

  Future<List<BankAccountRef>> listBankAccounts() async =>
      (await _client.getList('/bank-accounts')).map((e) => BankAccountRef.fromJson(e)).toList();

  Future<List<Vendor>> listVendors() async =>
      (await _client.getList('/vendors')).map((e) => Vendor.fromJson(e)).toList();

  Future<Expense> createExpense({
    required DateTime date,
    required String category,
    required String description,
    required double amount,
    String? payee,
    String? accountId,
    String? receipt,
    String? receiptName,
    String? reference,
  }) async =>
      Expense.fromJson(await _client.post('/expenses', {
        'date': date.toIso8601String(),
        'category': category,
        'description': description,
        'amount': amount,
        if (payee != null && payee.isNotEmpty) 'payee': payee,
        if (accountId != null) 'account': accountId,
        if (receipt != null && receipt.isNotEmpty) 'receipt': receipt,
        if (receiptName != null && receiptName.isNotEmpty) 'receiptName': receiptName,
        if (reference != null && reference.isNotEmpty) 'reference': reference,
      }));

  /// The list endpoint strips attachment images -- this returns them in full.
  Future<CrmActivity> getActivity(String id) async =>
      CrmActivity.fromJson(await _client.get('/crm/activities/$id'));

  Future<CrmActivity> createActivity({
    required String customerId,
    required String type,
    required String subject,
    String? description,
    required String createdBy,
    List<String>? attachments,
  }) async =>
      CrmActivity.fromJson(await _client.post('/crm/activities', {
        'customer': customerId,
        'type': type,
        'subject': subject,
        if (description != null && description.isNotEmpty) 'description': description,
        'createdBy': createdBy,
        if (attachments != null && attachments.isNotEmpty) 'attachments': attachments,
      }));

  Future<CrmActivity> updateActivity({
    required String id,
    required String type,
    required String subject,
    String? description,
    List<String>? attachments,
  }) async =>
      CrmActivity.fromJson(await _client.patch('/crm/activities/$id', {
        'type': type,
        'subject': subject,
        'description': (description == null || description.isEmpty) ? null : description,
        // Always sent (even empty) so removing every attachment persists.
        if (attachments != null) 'attachments': attachments,
      }));

  Future<void> deleteActivity(String id) => _client.delete('/crm/activities/$id');
}
