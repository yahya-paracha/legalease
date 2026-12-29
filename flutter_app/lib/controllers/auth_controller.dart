import '../models/user_profile.dart';
import '../services/api_service.dart';

/// MVC Controller for authentication & session lifecycle.
class AuthController {
  final ApiService _api;
  AuthController({ApiService? api}) : _api = api ?? ApiService();

  bool get isAuthenticated => _api.isAuthenticated;
  UserProfile? get currentProfile => _api.currentProfile;

  Future<AuthResult> login({
    required String email,
    required String password,
  }) {
    return _api.signIn(email: email, password: password);
  }

  Future<AuthResult> register({
    required String email,
    required String password,
    required String fullName,
    String role = 'citizen',
    String? phone,
    String? city,
  }) {
    return _api.signUp(
      email: email,
      password: password,
      fullName: fullName,
      role: role,
      phone: phone,
      city: city,
    );
  }

  Future<void> logout() => _api.signOut();

  Future<UserProfile?> refreshProfile() => _api.getCurrentUserProfile();
}
