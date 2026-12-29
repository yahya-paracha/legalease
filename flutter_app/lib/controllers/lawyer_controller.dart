import '../models/lawyer.dart';
import '../services/api_service.dart';

/// MVC Controller for advocate discovery and consultation booking.
class LawyerController {
  final ApiService _api;
  LawyerController({ApiService? api}) : _api = api ?? ApiService();

  Future<List<Lawyer>> searchLawyers({
    String? city,
    String? specialization,
    String? searchQuery,
    String? sort,
  }) {
    return _api.fetchLawyers(
      city: city,
      specialization: specialization,
      searchQuery: searchQuery,
      sort: sort,
    );
  }

  Future<ActionResult> bookConsultation({
    required String lawyerId,
    required DateTime scheduledAt,
    required String consultationType,
    required String subject,
    String legalCategory = 'General Consultation',
    int durationMinutes = 60,
    String? notes,
  }) {
    return _api.bookAppointment(
      lawyerId: lawyerId,
      scheduledAt: scheduledAt,
      consultationType: consultationType,
      subject: subject,
      legalCategory: legalCategory,
      durationMinutes: durationMinutes,
      notes: notes,
    );
  }
}
