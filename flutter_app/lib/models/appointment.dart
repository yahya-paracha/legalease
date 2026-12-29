class Appointment {
  final String id;
  final String citizenId;
  final String lawyerId;
  final String? lawyerName;
  final String? lawyerEmail;
  final String? citizenName;
  final String? citizenEmail;
  final String consultationType; // 'video' | 'in_person' | 'phone'
  final String appointmentDate; // YYYY-MM-DD
  final String startTime; // HH:MM:SS
  final String endTime; // HH:MM:SS
  final DateTime scheduledAt;
  final int durationMinutes;
  final double fee;
  final double totalAmount;
  final String subject;
  final String? legalCategory;
  final String status; // 'pending' | 'confirmed' | 'completed' | 'cancelled' | 'rejected'
  final String paymentStatus; // 'unpaid' | 'pending' | 'paid' | 'refunded' | 'waived'
  final String? notes;
  final String? stripeCheckoutUrl;

  Appointment({
    required this.id,
    required this.citizenId,
    required this.lawyerId,
    this.lawyerName,
    this.lawyerEmail,
    this.citizenName,
    this.citizenEmail,
    required this.consultationType,
    required this.appointmentDate,
    required this.startTime,
    required this.endTime,
    required this.scheduledAt,
    required this.durationMinutes,
    required this.fee,
    required this.totalAmount,
    required this.subject,
    this.legalCategory,
    required this.status,
    required this.paymentStatus,
    this.notes,
    this.stripeCheckoutUrl,
  });

  factory Appointment.fromJson(Map<String, dynamic> json) {
    final lawyerObj = json['lawyer'] as Map<String, dynamic>?;
    final lawyerNested = lawyerObj?['profiles'] as Map<String, dynamic>?;
    final citizenObj = json['citizen'] as Map<String, dynamic>?;

    double parseNum(dynamic v, double fallback) {
      if (v is num) return v.toDouble();
      if (v is String) return double.tryParse(v) ?? fallback;
      return fallback;
    }

    final rawDate = (json['appointment_date'] ?? '').toString();
    final rawStart = (json['start_time'] ?? '10:00:00').toString();
    final rawEnd = (json['end_time'] ?? '11:00:00').toString();

    DateTime parsedDateTime;
    if (rawDate.isNotEmpty) {
      final dateOnly = rawDate.split('T').first;
      parsedDateTime =
          DateTime.tryParse('${dateOnly}T$rawStart') ??
          DateTime.tryParse(rawDate) ??
          DateTime.now();
    } else {
      parsedDateTime =
          DateTime.tryParse((json['scheduled_at'] ?? json['created_at'] ?? '').toString()) ??
          DateTime.now();
    }

    final baseFee = parseNum(json['consultation_fee'] ?? json['fee'], 3000.0);
    final total = parseNum(json['total_amount'], baseFee);

    return Appointment(
      id: (json['id'] ?? '').toString(),
      citizenId: (json['citizen_id'] ?? '').toString(),
      lawyerId: (json['lawyer_id'] ?? '').toString(),
      lawyerName: (lawyerObj?['full_name'] ??
              lawyerNested?['full_name'] ??
              json['lawyer_name'] ??
              'Assigned Advocate')
          .toString(),
      lawyerEmail: (lawyerObj?['email'] ?? lawyerNested?['email'])?.toString(),
      citizenName:
          (citizenObj?['full_name'] ?? json['citizen_name'] ?? 'Citizen').toString(),
      citizenEmail: citizenObj?['email']?.toString(),
      consultationType: (json['consultation_type'] ?? 'video').toString(),
      appointmentDate: rawDate.split('T').first,
      startTime: rawStart,
      endTime: rawEnd,
      scheduledAt: parsedDateTime,
      durationMinutes: (json['duration_minutes'] as num?)?.toInt() ?? 60,
      fee: baseFee,
      totalAmount: total > 0 ? total : baseFee,
      subject: (json['subject'] ?? 'Legal Consultation').toString(),
      legalCategory: json['legal_category']?.toString(),
      status: (json['status'] ?? 'pending').toString(),
      paymentStatus: (json['payment_status'] ?? 'unpaid').toString(),
      notes: (json['citizen_notes'] ?? json['description'] ?? json['notes'])?.toString(),
      stripeCheckoutUrl: json['stripe_checkout_url']?.toString(),
    );
  }
}
