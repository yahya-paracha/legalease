import '../models/appointment.dart';
import '../services/api_service.dart';

/// MVC Controller for consultation appointments, payments, and LiveKit video rooms.
class AppointmentController {
  final ApiService _api;
  AppointmentController({ApiService? api}) : _api = api ?? ApiService();

  Future<List<Appointment>> loadAppointments() => _api.fetchAppointments();

  Future<ActionResult> updateStatus(String appointmentId, String status, {String? notes}) =>
      _api.updateAppointmentStatus(appointmentId: appointmentId, status: status, notes: notes);

  Future<ActionResult> payEscrow(String appointmentId) =>
      _api.initiatePayment(appointmentId);

  Future<ActionResult> fetchVideoRoom(String appointmentId) =>
      _api.fetchVideoSession(appointmentId);
}
