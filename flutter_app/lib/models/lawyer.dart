class Lawyer {
  final String id;
  final String fullName;
  final String? email;
  final String? phone;
  final String? avatarUrl;
  final String professionalTitle;
  final String? primarySpecialization;
  final String? bio;
  final String? city;
  final String? area;
  final String? officeAddress;
  final String? barCouncilName;
  final String? barLicenseNumber;
  final int yearsOfExperience;
  final double consultationFee;
  final int consultationDuration;
  final bool offersVideo;
  final bool offersInPerson;
  final bool offersPhone;
  final List<String> specializations;
  final String verificationStatus;
  final double averageRating;
  final int totalReviews;

  Lawyer({
    required this.id,
    required this.fullName,
    this.email,
    this.phone,
    this.avatarUrl,
    required this.professionalTitle,
    this.primarySpecialization,
    this.bio,
    this.city,
    this.area,
    this.officeAddress,
    this.barCouncilName,
    this.barLicenseNumber,
    required this.yearsOfExperience,
    required this.consultationFee,
    this.consultationDuration = 60,
    this.offersVideo = true,
    this.offersInPerson = true,
    this.offersPhone = false,
    this.specializations = const [],
    this.verificationStatus = 'verified',
    this.averageRating = 4.9,
    this.totalReviews = 0,
  });

  factory Lawyer.fromJson(Map<String, dynamic> json) {
    final profile = json['profiles'] as Map<String, dynamic>? ?? {};

    List<String> specs = [];
    if (json['specializations'] is List) {
      specs = (json['specializations'] as List)
          .map((e) => e.toString())
          .where((s) => s.trim().isNotEmpty)
          .toList();
    }
    final primarySpec = json['primary_specialization']?.toString();
    if (specs.isEmpty && primarySpec != null && primarySpec.isNotEmpty) {
      specs = [primarySpec];
    }

    double parseDouble(dynamic v, double fallback) {
      if (v is num) return v.toDouble();
      if (v is String) return double.tryParse(v) ?? fallback;
      return fallback;
    }

    int parseInt(dynamic v, int fallback) {
      if (v is num) return v.toInt();
      if (v is String) return int.tryParse(v) ?? fallback;
      return fallback;
    }

    return Lawyer(
      id: (json['id'] ?? '').toString(),
      fullName: (json['full_name'] ?? profile['full_name'] ?? 'Advocate').toString(),
      email: (json['email'] ?? profile['email'])?.toString(),
      phone: (json['phone'] ?? profile['phone'])?.toString(),
      avatarUrl: (json['avatar_url'] ?? profile['avatar_url'])?.toString(),
      professionalTitle:
          (json['professional_title'] ?? 'Advocate High Court').toString(),
      primarySpecialization: primarySpec,
      bio: json['bio']?.toString(),
      city: (json['city'] ?? profile['city'] ?? 'Pakistan').toString(),
      area: json['area']?.toString(),
      officeAddress: json['office_address']?.toString(),
      barCouncilName:
          (json['bar_council'] ?? json['bar_council_name'])?.toString(),
      barLicenseNumber:
          (json['bar_license_number'] ?? json['license_number'])?.toString(),
      yearsOfExperience: parseInt(json['years_of_experience'], 0),
      consultationFee: parseDouble(json['consultation_fee'], 3000.0),
      consultationDuration: parseInt(json['consultation_duration'], 60),
      offersVideo: json['offers_video'] != false,
      offersInPerson: json['offers_in_person'] != false,
      offersPhone: json['offers_phone'] == true,
      specializations: specs,
      verificationStatus:
          (json['verification_status'] ?? 'verified').toString(),
      averageRating:
          parseDouble(json['rating'] ?? json['average_rating'], 4.8),
      totalReviews:
          parseInt(json['review_count'] ?? json['total_reviews'], 0),
    );
  }
}
