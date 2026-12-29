import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import 'package:shared_preferences/shared_preferences.dart';
import '../config/env.dart';
import '../models/user_profile.dart';
import '../models/lawyer.dart';
import '../models/appointment.dart';
import '../models/notification_item.dart';
import '../models/legal_document.dart';
import '../models/chat_message.dart';
import '../models/lawyer_availability.dart';

class AuthResult {
  final bool ok;
  final UserProfile? profile;
  final String? error;

  AuthResult({required this.ok, this.profile, this.error});
}

class ActionResult {
  final bool ok;
  final String? message;
  final String? error;
  final Map<String, dynamic>? data;

  ActionResult({required this.ok, this.message, this.error, this.data});
}

class SupportTicketItem {
  final String id;
  final String category;
  final String subject;
  final String description;
  final String status;
  final String? adminResponse;
  final DateTime createdAt;

  SupportTicketItem({
    required this.id,
    required this.category,
    required this.subject,
    required this.description,
    required this.status,
    this.adminResponse,
    required this.createdAt,
  });

  factory SupportTicketItem.fromJson(Map<String, dynamic> json) {
    return SupportTicketItem(
      id: (json['id'] ?? '').toString(),
      category: (json['category'] ?? 'technical').toString(),
      subject: (json['subject'] ?? 'Support Request').toString(),
      description: (json['description'] ?? '').toString(),
      status: (json['status'] ?? 'open').toString(),
      adminResponse: json['admin_response']?.toString(),
      createdAt:
          DateTime.tryParse((json['created_at'] ?? '').toString()) ?? DateTime.now(),
    );
  }
}

class AppointmentMessageItem {
  final String id;
  final String senderId;
  final String senderRole;
  final String senderName;
  final String message;
  final DateTime createdAt;

  AppointmentMessageItem({
    required this.id,
    required this.senderId,
    required this.senderRole,
    required this.senderName,
    required this.message,
    required this.createdAt,
  });

  factory AppointmentMessageItem.fromJson(Map<String, dynamic> json) {
    final senderObj = json['sender'] as Map<String, dynamic>?;
    return AppointmentMessageItem(
      id: (json['id'] ?? '').toString(),
      senderId: (json['sender_id'] ?? '').toString(),
      senderRole: (json['sender_role'] ?? 'citizen').toString(),
      senderName: (senderObj?['full_name'] ?? 'Participant').toString(),
      message: (json['message'] ?? '').toString(),
      createdAt:
          DateTime.tryParse((json['created_at'] ?? '').toString()) ?? DateTime.now(),
    );
  }
}

/// Complete REST + JWT Bearer API client talking to the LegalEase Next.js + PostgreSQL backend.
class ApiService {
  static final ApiService _instance = ApiService._internal();
  factory ApiService() => _instance;
  ApiService._internal();

  static const String _tokenPrefKey = 'legalease_jwt_token';
  static const String _profilePrefKey = 'legalease_user_profile';

  String? _accessToken;
  UserProfile? _cachedProfile;

  bool get isAuthenticated => _accessToken != null && _accessToken!.isNotEmpty;
  String? get accessToken => _accessToken;
  UserProfile? get currentProfile => _cachedProfile;

  static Future<void> initialize() async {
    final prefs = await SharedPreferences.getInstance();
    _instance._accessToken = prefs.getString(_tokenPrefKey);
    final rawProfile = prefs.getString(_profilePrefKey);
    if (rawProfile != null) {
      try {
        _instance._cachedProfile = UserProfile.fromJson(jsonDecode(rawProfile));
      } catch (_) {}
    }
  }

  Map<String, String> _headers({bool auth = true, bool jsonBody = false}) {
    final headers = <String, String>{
      'Accept': 'application/json',
    };
    if (jsonBody) {
      headers['Content-Type'] = 'application/json';
    }
    if (auth && _accessToken != null && _accessToken!.isNotEmpty) {
      headers['Authorization'] = 'Bearer $_accessToken';
    }
    return headers;
  }

  Future<void> _persistSession(String token, UserProfile? profile) async {
    _accessToken = token;
    _cachedProfile = profile;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_tokenPrefKey, token);
    if (profile != null) {
      await prefs.setString(_profilePrefKey, jsonEncode(profile.toJson()));
    }
  }

  Future<void> _persistProfileOnly(UserProfile profile) async {
    _cachedProfile = profile;
    final prefs = await SharedPreferences.getInstance();
    await prefs.setString(_profilePrefKey, jsonEncode(profile.toJson()));
  }

  Future<Map<String, dynamic>?> pollRealtimeState() async {
    if (!isAuthenticated) return null;
    try {
      final res = await http
          .get(
            Uri.parse('${AppEnv.activeServerUrl}/api/realtime/poll'),
            headers: _headers(),
          )
          .timeout(const Duration(seconds: 8));
      if (res.statusCode != 200) return null;
      return _safeJson(res.body);
    } catch (_) {
      return null;
    }
  }

  Map<String, dynamic> _safeJson(String body) {
    try {
      final decoded = jsonDecode(body);
      if (decoded is Map<String, dynamic>) return decoded;
    } catch (_) {}
    return {};
  }

  // ── Auth & Profile ────────────────────────────────────────────────────────

  Future<AuthResult> signIn({
    required String email,
    required String password,
  }) async {
    final uri = Uri.parse('${AppEnv.activeServerUrl}/api/auth/login');
    final res = await http
        .post(
          uri,
          headers: _headers(auth: false, jsonBody: true),
          body: jsonEncode({
            'email': email.trim(),
            'password': password,
          }),
        )
        .timeout(const Duration(seconds: 15));

    final data = _safeJson(res.body);
    if (res.statusCode != 200 || data['access_token'] == null) {
      throw Exception(data['error'] ?? 'Invalid email or password');
    }

    final profile = data['profile'] != null
        ? UserProfile.fromJson(data['profile'] as Map<String, dynamic>)
        : null;
    await _persistSession(data['access_token'] as String, profile);
    return AuthResult(ok: true, profile: profile);
  }

  Future<AuthResult> signUp({
    required String email,
    required String password,
    required String fullName,
    String role = 'citizen',
    String? phone,
    String? city,
  }) async {
    final uri = Uri.parse('${AppEnv.activeServerUrl}/api/auth/signup');
    final res = await http
        .post(
          uri,
          headers: _headers(auth: false, jsonBody: true),
          body: jsonEncode({
            'email': email.trim(),
            'password': password,
            'full_name': fullName.trim(),
            'role': role,
            if (phone != null && phone.trim().isNotEmpty) 'phone': phone.trim(),
            if (city != null && city.trim().isNotEmpty) 'city': city.trim(),
          }),
        )
        .timeout(const Duration(seconds: 15));

    final data = _safeJson(res.body);
    if ((res.statusCode != 200 && res.statusCode != 201) ||
        data['access_token'] == null) {
      throw Exception(data['error'] ?? 'Unable to create account');
    }

    final profile = data['profile'] != null
        ? UserProfile.fromJson(data['profile'] as Map<String, dynamic>)
        : null;
    await _persistSession(data['access_token'] as String, profile);
    return AuthResult(ok: true, profile: profile);
  }

  Future<void> signOut() async {
    try {
      await http
          .post(
            Uri.parse('${AppEnv.activeServerUrl}/api/auth/logout'),
            headers: _headers(),
          )
          .timeout(const Duration(seconds: 5));
    } catch (_) {}
    _accessToken = null;
    _cachedProfile = null;
    final prefs = await SharedPreferences.getInstance();
    await prefs.remove(_tokenPrefKey);
    await prefs.remove(_profilePrefKey);
  }

  Future<UserProfile?> getCurrentUserProfile() async {
    if (!isAuthenticated) return null;
    try {
      final res = await http
          .get(
            Uri.parse('${AppEnv.activeServerUrl}/api/auth/me'),
            headers: _headers(),
          )
          .timeout(const Duration(seconds: 10));
      if (res.statusCode == 200) {
        final data = _safeJson(res.body);
        if (data['profile'] != null) {
          final profile = UserProfile.fromJson(data['profile'] as Map<String, dynamic>);
          await _persistProfileOnly(profile);
          return profile;
        }
      }
    } catch (e) {
      debugPrint('Error fetching user profile: $e');
    }
    return _cachedProfile;
  }

  Future<ActionResult> updateProfile({
    required String fullName,
    String? phone,
    String? city,
    String? area,
    String? preferredLanguage,
    Map<String, bool>? notificationPreferences,
  }) async {
    try {
      final res = await http
          .patch(
            Uri.parse('${AppEnv.activeServerUrl}/api/auth/profile'),
            headers: _headers(jsonBody: true),
            body: jsonEncode({
              'full_name': fullName.trim(),
              if (phone != null) 'phone': phone.trim(),
              if (city != null) 'city': city.trim(),
              if (area != null) 'area': area.trim(),
              if (preferredLanguage != null && preferredLanguage.isNotEmpty)
                'preferred_language': preferredLanguage,
              if (notificationPreferences != null)
                'notification_preferences': notificationPreferences,
            }),
          )
          .timeout(const Duration(seconds: 12));
      final data = _safeJson(res.body);
      if (res.statusCode == 200 && data['profile'] != null) {
        final updated = UserProfile.fromJson(data['profile'] as Map<String, dynamic>);
        await _persistProfileOnly(updated);
        return ActionResult(ok: true, message: 'Profile updated successfully.');
      }
      return ActionResult(
        ok: false,
        error: data['error']?.toString() ?? 'Could not update profile.',
      );
    } catch (e) {
      return ActionResult(ok: false, error: e.toString());
    }
  }

  Future<ActionResult> updatePassword(String newPassword) async {
    try {
      final res = await http
          .post(
            Uri.parse('${AppEnv.activeServerUrl}/api/auth/password'),
            headers: _headers(jsonBody: true),
            body: jsonEncode({'password': newPassword}),
          )
          .timeout(const Duration(seconds: 12));
      final data = _safeJson(res.body);
      if (res.statusCode == 200) {
        return ActionResult(ok: true, message: 'Password updated successfully.');
      }
      return ActionResult(
        ok: false,
        error: data['error']?.toString() ?? 'Could not update password.',
      );
    } catch (e) {
      return ActionResult(ok: false, error: e.toString());
    }
  }

  // ── Lawyer Directory ──────────────────────────────────────────────────────

  Future<List<Lawyer>> fetchLawyers({
    String? city,
    String? specialization,
    String? searchQuery,
    String? sort,
  }) async {
    try {
      final params = <String, String>{};
      if (city != null && city.isNotEmpty && city != 'All Cities') {
        params['city'] = city;
      }
      if (specialization != null &&
          specialization.isNotEmpty &&
          specialization != 'All Specialties') {
        params['specialization'] = specialization;
      }
      if (searchQuery != null && searchQuery.trim().isNotEmpty) {
        params['query'] = searchQuery.trim();
      }
      if (sort != null && sort.isNotEmpty) {
        params['sort'] = sort;
      }

      final uri = Uri.parse('${AppEnv.activeServerUrl}/api/lawyers/search')
          .replace(queryParameters: params.isEmpty ? null : params);
      final res = await http
          .get(uri, headers: _headers())
          .timeout(const Duration(seconds: 12));

      if (res.statusCode == 200) {
        final decoded = jsonDecode(res.body);
        final list = decoded is List
            ? decoded
            : (decoded['lawyers'] as List? ?? []);
        return list
            .map((item) => Lawyer.fromJson(item as Map<String, dynamic>))
            .toList();
      }
    } catch (e) {
      debugPrint('Error fetching lawyers: $e');
    }
    return [];
  }

  // ── Appointments, Escrow Payment, Video, Messages & Reviews ──────────────

  Future<List<Appointment>> fetchAppointments() async {
    if (!isAuthenticated) return [];
    try {
      final res = await http
          .get(
            Uri.parse('${AppEnv.activeServerUrl}/api/appointments'),
            headers: _headers(),
          )
          .timeout(const Duration(seconds: 12));

      if (res.statusCode == 200) {
        final decoded = _safeJson(res.body);
        final list = decoded['appointments'] as List? ?? [];
        return list
            .map((i) => Appointment.fromJson(i as Map<String, dynamic>))
            .toList();
      }
    } catch (e) {
      debugPrint('Error fetching appointments: $e');
    }
    return [];
  }

  Future<ActionResult> bookAppointment({
    required String lawyerId,
    required DateTime scheduledAt,
    required String consultationType,
    required String subject,
    String legalCategory = 'General Consultation',
    int durationMinutes = 60,
    String? notes,
  }) async {
    if (!isAuthenticated) {
      return ActionResult(ok: false, error: 'Please sign in to book a consultation.');
    }
    try {
      final dateStr =
          '${scheduledAt.year.toString().padLeft(4, '0')}-${scheduledAt.month.toString().padLeft(2, '0')}-${scheduledAt.day.toString().padLeft(2, '0')}';
      final startStr =
          '${scheduledAt.hour.toString().padLeft(2, '0')}:${scheduledAt.minute.toString().padLeft(2, '0')}:00';
      final endDt = scheduledAt.add(Duration(minutes: durationMinutes));
      final endStr =
          '${endDt.hour.toString().padLeft(2, '0')}:${endDt.minute.toString().padLeft(2, '0')}:00';

      final res = await http
          .post(
            Uri.parse('${AppEnv.activeServerUrl}/api/appointments/book'),
            headers: _headers(jsonBody: true),
            body: jsonEncode({
              'lawyerId': lawyerId,
              'appointmentDate': dateStr,
              'startTime': startStr,
              'endTime': endStr,
              'consultationType': consultationType,
              'legalCategory': legalCategory,
              'subject': subject.trim().isEmpty
                  ? 'Legal Consultation Request'
                  : subject.trim(),
              'description': notes?.trim().isNotEmpty == true
                  ? notes!.trim()
                  : 'Booked via LegalEase mobile app',
              'citizenNotes': notes?.trim() ?? '',
              'durationMinutes': durationMinutes,
              'agreementAccepted': true,
              'agreementVersion': 'v1.0',
            }),
          )
          .timeout(const Duration(seconds: 15));

      final data = _safeJson(res.body);
      if (res.statusCode >= 200 && res.statusCode < 300) {
        return ActionResult(
          ok: true,
          message: 'Consultation requested successfully!',
          data: data,
        );
      }
      return ActionResult(
        ok: false,
        error: data['error']?.toString() ?? 'Could not schedule appointment.',
      );
    } catch (e) {
      return ActionResult(ok: false, error: e.toString());
    }
  }

  Future<ActionResult> updateAppointmentStatus({
    required String appointmentId,
    required String status,
    String? notes,
  }) async {
    try {
      final res = await http
          .post(
            Uri.parse('${AppEnv.activeServerUrl}/api/appointments/status'),
            headers: _headers(jsonBody: true),
            body: jsonEncode({
              'appointmentId': appointmentId,
              'status': status,
              if (notes != null && notes.isNotEmpty) 'notes': notes,
            }),
          )
          .timeout(const Duration(seconds: 12));
      final data = _safeJson(res.body);
      if (res.statusCode == 200 && data['success'] == true) {
        return ActionResult(ok: true, message: 'Appointment updated to $status.');
      }
      return ActionResult(
        ok: false,
        error: data['error']?.toString() ?? 'Failed to update status.',
      );
    } catch (e) {
      return ActionResult(ok: false, error: e.toString());
    }
  }

  Future<ActionResult> initiatePayment(String appointmentId) async {
    try {
      final res = await http
          .post(
            Uri.parse('${AppEnv.activeServerUrl}/api/payments/pay'),
            headers: _headers(jsonBody: true),
            body: jsonEncode({
              'appointmentId': appointmentId,
              'paymentMethod': 'stripe_card',
            }),
          )
          .timeout(const Duration(seconds: 15));
      final data = _safeJson(res.body);
      if (res.statusCode == 200 && data['success'] == true) {
        return ActionResult(
          ok: true,
          message: data['checkoutUrl'] != null
              ? 'Opening Stripe checkout...'
              : 'Escrow payment confirmed!',
          data: data,
        );
      }
      return ActionResult(
        ok: false,
        error: data['error']?.toString() ?? 'Payment initialization failed.',
      );
    } catch (e) {
      return ActionResult(ok: false, error: e.toString());
    }
  }

  Future<ActionResult> fetchVideoSession(String appointmentId) async {
    try {
      final res = await http
          .post(
            Uri.parse('${AppEnv.activeServerUrl}/api/video/token'),
            headers: _headers(jsonBody: true),
            body: jsonEncode({'appointmentId': appointmentId}),
          )
          .timeout(const Duration(seconds: 12));
      final data = _safeJson(res.body);
      if (res.statusCode == 200 && data['roomName'] != null) {
        final rolePath = data['role'] == 'lawyer' ? 'lawyer' : 'citizen';
        return ActionResult(
          ok: true,
          data: {
            ...data,
            'joinUrl': '${AppEnv.activeServerUrl}/$rolePath/video/$appointmentId',
          },
        );
      }
      return ActionResult(
        ok: false,
        error: data['error']?.toString() ?? 'Could not open video consultation room.',
      );
    } catch (e) {
      return ActionResult(ok: false, error: e.toString());
    }
  }

  Future<List<AppointmentMessageItem>> fetchAppointmentMessages(
    String appointmentId,
  ) async {
    if (!isAuthenticated) return [];
    try {
      final uri = Uri.parse('${AppEnv.activeServerUrl}/api/appointments/messages')
          .replace(queryParameters: {'appointmentId': appointmentId});
      final res = await http
          .get(uri, headers: _headers())
          .timeout(const Duration(seconds: 10));
      if (res.statusCode == 200) {
        final data = _safeJson(res.body);
        final list = data['messages'] as List? ?? [];
        return list
            .whereType<Map<String, dynamic>>()
            .map(AppointmentMessageItem.fromJson)
            .toList();
      }
    } catch (e) {
      debugPrint('Error fetching appointment messages: $e');
    }
    return [];
  }

  Future<ActionResult> sendAppointmentMessage({
    required String appointmentId,
    required String message,
  }) async {
    try {
      final res = await http
          .post(
            Uri.parse('${AppEnv.activeServerUrl}/api/appointments/messages'),
            headers: _headers(jsonBody: true),
            body: jsonEncode({
              'appointmentId': appointmentId,
              'message': message.trim(),
            }),
          )
          .timeout(const Duration(seconds: 12));
      final data = _safeJson(res.body);
      if (res.statusCode == 200 && data['message'] != null) {
        return ActionResult(ok: true, data: data);
      }
      return ActionResult(
        ok: false,
        error: data['error']?.toString() ?? 'Failed to send message.',
      );
    } catch (e) {
      return ActionResult(ok: false, error: e.toString());
    }
  }

  Future<ActionResult> submitReview({
    required String appointmentId,
    required int rating,
    String? comment,
  }) async {
    try {
      final res = await http
          .post(
            Uri.parse('${AppEnv.activeServerUrl}/api/reviews/submit'),
            headers: _headers(jsonBody: true),
            body: jsonEncode({
              'appointmentId': appointmentId,
              'rating': rating,
              if (comment != null && comment.trim().isNotEmpty)
                'comment': comment.trim(),
            }),
          )
          .timeout(const Duration(seconds: 12));
      final data = _safeJson(res.body);
      if (res.statusCode == 200 && data['success'] == true) {
        return ActionResult(ok: true, message: 'Thank you for your review!');
      }
      return ActionResult(
        ok: false,
        error: data['error']?.toString() ?? 'Could not submit review.',
      );
    } catch (e) {
      return ActionResult(ok: false, error: e.toString());
    }
  }

  // ── Notifications ─────────────────────────────────────────────────────────

  Future<List<NotificationItem>> fetchNotifications() async {
    if (!isAuthenticated) return [];
    try {
      final res = await http
          .get(
            Uri.parse('${AppEnv.activeServerUrl}/api/notifications'),
            headers: _headers(),
          )
          .timeout(const Duration(seconds: 10));
      if (res.statusCode == 200) {
        final data = _safeJson(res.body);
        final list = data['notifications'] as List? ?? [];
        return list
            .map((e) => NotificationItem.fromJson(e as Map<String, dynamic>))
            .toList();
      }
    } catch (e) {
      debugPrint('Error fetching notifications: $e');
    }
    return [];
  }

  Future<bool> markNotificationRead({
    String? notificationId,
    bool markAll = false,
  }) async {
    try {
      final res = await http
          .patch(
            Uri.parse('${AppEnv.activeServerUrl}/api/notifications'),
            headers: _headers(jsonBody: true),
            body: jsonEncode(
              markAll ? {'markAll': true} : {'notificationId': notificationId},
            ),
          )
          .timeout(const Duration(seconds: 8));
      return res.statusCode == 200;
    } catch (_) {
      return false;
    }
  }

  // ── Legal Documents & AI Drafter ──────────────────────────────────────────

  Future<List<LegalDocumentItem>> fetchDocuments() async {
    if (!isAuthenticated) return [];
    try {
      final res = await http
          .get(
            Uri.parse('${AppEnv.activeServerUrl}/api/documents'),
            headers: _headers(),
          )
          .timeout(const Duration(seconds: 10));
      if (res.statusCode == 200) {
        final data = _safeJson(res.body);
        final list = data['documents'] as List? ?? [];
        return list
            .map((e) => LegalDocumentItem.fromJson(e as Map<String, dynamic>))
            .toList();
      }
    } catch (e) {
      debugPrint('Error fetching documents: $e');
    }
    return [];
  }

  Future<ActionResult> saveDocument({
    required String templateType,
    required String title,
    required String generatedContent,
    Map<String, dynamic>? formData,
  }) async {
    try {
      final res = await http
          .post(
            Uri.parse('${AppEnv.activeServerUrl}/api/documents'),
            headers: _headers(jsonBody: true),
            body: jsonEncode({
              'templateType': templateType,
              'title': title,
              'generatedContent': generatedContent,
              'formData': formData ?? {},
              'status': 'generated',
            }),
          )
          .timeout(const Duration(seconds: 12));
      final data = _safeJson(res.body);
      if (res.statusCode == 200 && data['success'] == true) {
        return ActionResult(
          ok: true,
          message: 'Document saved to your vault.',
          data: data,
        );
      }
      return ActionResult(
        ok: false,
        error: data['error']?.toString() ?? 'Could not save document.',
      );
    } catch (e) {
      return ActionResult(ok: false, error: e.toString());
    }
  }

  Future<bool> deleteDocument(String documentId) async {
    try {
      final res = await http
          .delete(
            Uri.parse(
              '${AppEnv.activeServerUrl}/api/documents?id=${Uri.encodeQueryComponent(documentId)}',
            ),
            headers: _headers(),
          )
          .timeout(const Duration(seconds: 10));
      return res.statusCode == 200;
    } catch (_) {
      return false;
    }
  }

  // ── Support Desk ──────────────────────────────────────────────────────────

  Future<List<SupportTicketItem>> fetchSupportTickets() async {
    if (!isAuthenticated) return [];
    try {
      final res = await http
          .get(
            Uri.parse('${AppEnv.activeServerUrl}/api/support/tickets'),
            headers: _headers(),
          )
          .timeout(const Duration(seconds: 10));
      if (res.statusCode == 200) {
        final data = _safeJson(res.body);
        final list = data['tickets'] as List? ?? [];
        return list
            .whereType<Map<String, dynamic>>()
            .map(SupportTicketItem.fromJson)
            .toList();
      }
    } catch (e) {
      debugPrint('Error fetching support tickets: $e');
    }
    return [];
  }

  Future<ActionResult> createSupportTicket({
    required String category,
    required String subject,
    required String description,
  }) async {
    try {
      final res = await http
          .post(
            Uri.parse('${AppEnv.activeServerUrl}/api/support/tickets'),
            headers: _headers(jsonBody: true),
            body: jsonEncode({
              'category': category,
              'subject': subject.trim(),
              'description': description.trim(),
            }),
          )
          .timeout(const Duration(seconds: 12));
      final data = _safeJson(res.body);
      if (res.statusCode == 200 && data['success'] == true) {
        return ActionResult(
          ok: true,
          message: 'Support ticket submitted! Our team will respond shortly.',
          data: data,
        );
      }
      return ActionResult(
        ok: false,
        error: data['error']?.toString() ?? 'Could not submit support ticket.',
      );
    } catch (e) {
      return ActionResult(ok: false, error: e.toString());
    }
  }

  // ── AI Legal Assistant (Statutory RAG) ────────────────────────────────────

  Future<List<RagConversation>> fetchRagConversations() async {
    if (!isAuthenticated) return [];
    try {
      final res = await http
          .get(
            Uri.parse('${AppEnv.activeServerUrl}/api/rag/conversations'),
            headers: _headers(),
          )
          .timeout(const Duration(seconds: 10));
      if (res.statusCode == 200) {
        final data = _safeJson(res.body);
        final list = data['conversations'] as List? ?? [];
        return list
            .whereType<Map<String, dynamic>>()
            .map(RagConversation.fromJson)
            .toList();
      }
    } catch (e) {
      debugPrint('Error fetching RAG conversations: $e');
    }
    return [];
  }

  Future<List<RagChatMessage>> fetchRagMessages(String conversationId) async {
    if (!isAuthenticated) return [];
    try {
      final res = await http
          .get(
            Uri.parse(
                '${AppEnv.activeServerUrl}/api/rag/conversations/$conversationId'),
            headers: _headers(),
          )
          .timeout(const Duration(seconds: 10));
      if (res.statusCode == 200) {
        final data = _safeJson(res.body);
        final list = data['messages'] as List? ?? [];
        return list
            .whereType<Map<String, dynamic>>()
            .map(RagChatMessage.fromJson)
            .toList();
      }
    } catch (e) {
      debugPrint('Error fetching RAG messages: $e');
    }
    return [];
  }

  Future<bool> deleteRagConversation(String conversationId) async {
    try {
      final res = await http
          .delete(
            Uri.parse(
                '${AppEnv.activeServerUrl}/api/rag/conversations/$conversationId'),
            headers: _headers(),
          )
          .timeout(const Duration(seconds: 10));
      return res.statusCode == 200;
    } catch (_) {
      return false;
    }
  }

  Future<ActionResult> sendRagMessage({
    required String message,
    String? conversationId,
  }) async {
    if (!isAuthenticated) {
      return ActionResult(
        ok: false,
        error: 'Please sign in to use the AI Legal Assistant.',
      );
    }
    try {
      final res = await http
          .post(
            Uri.parse('${AppEnv.activeServerUrl}/api/rag/chat'),
            headers: _headers(jsonBody: true),
            body: jsonEncode({
              'message': message.trim(),
              if (conversationId != null && conversationId.isNotEmpty)
                'conversationId': conversationId,
            }),
          )
          .timeout(const Duration(seconds: 45));
      final data = _safeJson(res.body);
      if (res.statusCode == 200 && data['message'] != null) {
        return ActionResult(ok: true, data: data);
      }
      return ActionResult(
        ok: false,
        error: data['error']?.toString() ??
            'AI Legal Assistant could not answer right now.',
      );
    } catch (e) {
      return ActionResult(ok: false, error: 'Connection issue: $e');
    }
  }

  // ── Lawyer Slots & Citizen Bookmarks ──────────────────────────────────────

  Future<List<String>> fetchLawyerSlots(
    String lawyerId,
    String dateStr, {
    int durationMinutes = 60,
  }) async {
    try {
      final uri = Uri.parse(
              '${AppEnv.activeServerUrl}/api/lawyers/$lawyerId/slots')
          .replace(queryParameters: {
        'date': dateStr,
        'duration': '$durationMinutes',
      });
      final res = await http
          .get(uri, headers: _headers())
          .timeout(const Duration(seconds: 10));
      if (res.statusCode == 200) {
        final data = _safeJson(res.body);
        final list = data['slots'] as List? ?? [];
        return list.map((s) {
          if (s is Map) {
            return (s['startTime'] ?? s['start_time'] ?? s['time'] ?? '')
                .toString();
          }
          return s.toString();
        }).where((s) => s.isNotEmpty).toList();
      }
    } catch (e) {
      debugPrint('Error fetching lawyer slots: $e');
    }
    return [];
  }

  Future<Set<String>> fetchBookmarks() async {
    if (!isAuthenticated) return {};
    try {
      final res = await http
          .get(
            Uri.parse('${AppEnv.activeServerUrl}/api/citizen/bookmarks'),
            headers: _headers(),
          )
          .timeout(const Duration(seconds: 10));
      if (res.statusCode == 200) {
        final data = _safeJson(res.body);
        final list = data['slugs'] as List? ?? [];
        return list.map((e) => e.toString()).toSet();
      }
    } catch (e) {
      debugPrint('Error fetching bookmarks: $e');
    }
    return {};
  }

  Future<bool?> toggleBookmark(String slug) async {
    if (!isAuthenticated) return null;
    try {
      final res = await http
          .post(
            Uri.parse('${AppEnv.activeServerUrl}/api/citizen/bookmarks'),
            headers: _headers(jsonBody: true),
            body: jsonEncode({'slug': slug}),
          )
          .timeout(const Duration(seconds: 10));
      if (res.statusCode == 200) {
        final data = _safeJson(res.body);
        return data['saved'] == true;
      }
    } catch (e) {
      debugPrint('Error toggling bookmark: $e');
    }
    return null;
  }

  // ── Lawyer Practice Portal (Notes, Chamber Profile, Availability, Verify) ─

  Future<ActionResult> saveAppointmentNotes({
    required String appointmentId,
    required String lawyerNotes,
  }) async {
    try {
      final res = await http
          .post(
            Uri.parse('${AppEnv.activeServerUrl}/api/appointments/notes'),
            headers: _headers(jsonBody: true),
            body: jsonEncode({
              'appointmentId': appointmentId,
              'lawyerNotes': lawyerNotes.trim(),
            }),
          )
          .timeout(const Duration(seconds: 12));
      final data = _safeJson(res.body);
      if (res.statusCode == 200 && data['success'] == true) {
        return ActionResult(ok: true, message: 'Private case notes saved.');
      }
      return ActionResult(
        ok: false,
        error: data['error']?.toString() ?? 'Could not save case notes.',
      );
    } catch (e) {
      return ActionResult(ok: false, error: e.toString());
    }
  }

  Future<ActionResult> updateLawyerChamberProfile(
    Map<String, dynamic> payload,
  ) async {
    try {
      final res = await http
          .post(
            Uri.parse('${AppEnv.activeServerUrl}/api/lawyer/profile'),
            headers: _headers(jsonBody: true),
            body: jsonEncode(payload),
          )
          .timeout(const Duration(seconds: 15));
      final data = _safeJson(res.body);
      if (res.statusCode == 200 && data['success'] == true) {
        return ActionResult(
          ok: true,
          message: 'Chamber profile updated successfully.',
          data: data,
        );
      }
      return ActionResult(
        ok: false,
        error: data['error']?.toString() ?? 'Could not update chamber profile.',
      );
    } catch (e) {
      return ActionResult(ok: false, error: e.toString());
    }
  }

  Future<({List<AvailabilitySlot> slots, List<TimeOffItem> timeOff})>
      fetchLawyerAvailability() async {
    if (!isAuthenticated) {
      return (slots: <AvailabilitySlot>[], timeOff: <TimeOffItem>[]);
    }
    try {
      final res = await http
          .get(
            Uri.parse('${AppEnv.activeServerUrl}/api/lawyer/availability'),
            headers: _headers(),
          )
          .timeout(const Duration(seconds: 12));
      if (res.statusCode == 200) {
        final data = _safeJson(res.body);
        final rawSlots = data['availability'] as List? ?? [];
        final rawOff = data['timeOff'] as List? ?? [];
        return (
          slots: rawSlots
              .whereType<Map<String, dynamic>>()
              .map(AvailabilitySlot.fromJson)
              .toList(),
          timeOff: rawOff
              .whereType<Map<String, dynamic>>()
              .map(TimeOffItem.fromJson)
              .toList(),
        );
      }
    } catch (e) {
      debugPrint('Error fetching lawyer availability: $e');
    }
    return (slots: <AvailabilitySlot>[], timeOff: <TimeOffItem>[]);
  }

  Future<ActionResult> saveLawyerAvailability(
    List<AvailabilitySlot> slots,
  ) async {
    try {
      final res = await http
          .post(
            Uri.parse('${AppEnv.activeServerUrl}/api/lawyer/availability'),
            headers: _headers(jsonBody: true),
            body: jsonEncode({
              'action': 'set_availability',
              'slots': slots.map((s) => s.toJson()).toList(),
            }),
          )
          .timeout(const Duration(seconds: 12));
      final data = _safeJson(res.body);
      if (res.statusCode == 200 && data['success'] == true) {
        return ActionResult(ok: true, message: 'Weekly schedule saved!');
      }
      return ActionResult(
        ok: false,
        error: data['error']?.toString() ?? 'Could not save schedule.',
      );
    } catch (e) {
      return ActionResult(ok: false, error: e.toString());
    }
  }

  Future<ActionResult> addLawyerTimeOff({
    required DateTime startDatetime,
    required DateTime endDatetime,
    required String reason,
  }) async {
    try {
      final res = await http
          .post(
            Uri.parse('${AppEnv.activeServerUrl}/api/lawyer/availability'),
            headers: _headers(jsonBody: true),
            body: jsonEncode({
              'action': 'add_time_off',
              'start_datetime': startDatetime.toIso8601String(),
              'end_datetime': endDatetime.toIso8601String(),
              'reason': reason.trim(),
            }),
          )
          .timeout(const Duration(seconds: 12));
      final data = _safeJson(res.body);
      if (res.statusCode == 200 && data['success'] == true) {
        return ActionResult(ok: true, message: 'Time-off period added.');
      }
      return ActionResult(
        ok: false,
        error: data['error']?.toString() ?? 'Could not add time off.',
      );
    } catch (e) {
      return ActionResult(ok: false, error: e.toString());
    }
  }

  Future<bool> deleteLawyerTimeOff(String id) async {
    try {
      final res = await http
          .post(
            Uri.parse('${AppEnv.activeServerUrl}/api/lawyer/availability'),
            headers: _headers(jsonBody: true),
            body: jsonEncode({'action': 'delete_time_off', 'id': id}),
          )
          .timeout(const Duration(seconds: 10));
      return res.statusCode == 200;
    } catch (_) {
      return false;
    }
  }

  Future<ActionResult> submitLawyerVerification({
    required String barCouncil,
    required String licenseNumber,
  }) async {
    try {
      final res = await http
          .post(
            Uri.parse('${AppEnv.activeServerUrl}/api/lawyer/verification'),
            headers: _headers(jsonBody: true),
            body: jsonEncode({
              'barCouncil': barCouncil.trim(),
              'licenseNumber': licenseNumber.trim(),
            }),
          )
          .timeout(const Duration(seconds: 12));
      final data = _safeJson(res.body);
      if (res.statusCode == 200 && data['success'] == true) {
        return ActionResult(
          ok: true,
          message: 'Bar Council verification submitted for admin audit.',
          data: data,
        );
      }
      return ActionResult(
        ok: false,
        error: data['error']?.toString() ?? 'Could not submit verification.',
      );
    } catch (e) {
      return ActionResult(ok: false, error: e.toString());
    }
  }
}
