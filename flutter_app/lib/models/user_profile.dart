class UserProfile {
  final String id;
  final String email;
  final String fullName;
  final String role; // 'citizen' | 'lawyer' | 'admin'
  final String? phone;
  final String? city;
  final String? area;
  final String preferredLanguage;
  final String? avatarUrl;
  final Map<String, bool> notificationPreferences;

  UserProfile({
    required this.id,
    required this.email,
    required this.fullName,
    required this.role,
    this.phone,
    this.city,
    this.area,
    this.preferredLanguage = 'English',
    this.avatarUrl,
    this.notificationPreferences = const {
      'email': true,
      'appointments': true,
      'messages': true,
    },
  });

  factory UserProfile.fromJson(Map<String, dynamic> json) {
    final rawPrefs = json['notification_preferences'];
    final prefs = <String, bool>{
      'email': true,
      'appointments': true,
      'messages': true,
    };
    if (rawPrefs is Map) {
      rawPrefs.forEach((key, value) {
        prefs[key.toString()] = value == true;
      });
    }

    return UserProfile(
      id: (json['id'] ?? '').toString(),
      email: (json['email'] ?? '').toString(),
      fullName: (json['full_name'] ?? 'User').toString(),
      role: (json['role'] ?? 'citizen').toString(),
      phone: json['phone']?.toString(),
      city: json['city']?.toString(),
      area: json['area']?.toString(),
      preferredLanguage: (json['preferred_language'] ?? 'English').toString(),
      avatarUrl: json['avatar_url']?.toString(),
      notificationPreferences: prefs,
    );
  }

  Map<String, dynamic> toJson() => {
        'id': id,
        'email': email,
        'full_name': fullName,
        'role': role,
        'phone': phone,
        'city': city,
        'area': area,
        'preferred_language': preferredLanguage,
        'avatar_url': avatarUrl,
        'notification_preferences': notificationPreferences,
      };
}
