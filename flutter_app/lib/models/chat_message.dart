class RagConversation {
  final String id;
  final String title;
  final DateTime createdAt;
  final DateTime updatedAt;

  const RagConversation({
    required this.id,
    required this.title,
    required this.createdAt,
    required this.updatedAt,
  });

  factory RagConversation.fromJson(Map<String, dynamic> json) {
    return RagConversation(
      id: (json['id'] ?? '').toString(),
      title: (json['title'] ?? 'Legal Consultation').toString(),
      createdAt: DateTime.tryParse((json['created_at'] ?? '').toString()) ??
          DateTime.now(),
      updatedAt: DateTime.tryParse((json['updated_at'] ?? '').toString()) ??
          DateTime.now(),
    );
  }
}

class RagSource {
  final String title;
  final String? statute;
  final String? section;
  final String? snippet;
  final double? similarity;

  const RagSource({
    required this.title,
    this.statute,
    this.section,
    this.snippet,
    this.similarity,
  });

  factory RagSource.fromJson(Map<String, dynamic> json) {
    return RagSource(
      title: (json['title'] ??
              json['document_title'] ??
              json['statute'] ??
              'Pakistani Statute')
          .toString(),
      statute: json['statute']?.toString() ?? json['source']?.toString(),
      section: json['section']?.toString() ?? json['citation']?.toString(),
      snippet: json['snippet']?.toString() ?? json['content']?.toString(),
      similarity: (json['similarity'] is num)
          ? (json['similarity'] as num).toDouble()
          : null,
    );
  }
}

class RagLawyerRecommendation {
  final String id;
  final String fullName;
  final String? specialization;
  final String? city;
  final double? consultationFee;
  final double? rating;

  const RagLawyerRecommendation({
    required this.id,
    required this.fullName,
    this.specialization,
    this.city,
    this.consultationFee,
    this.rating,
  });

  factory RagLawyerRecommendation.fromJson(Map<String, dynamic> json) {
    return RagLawyerRecommendation(
      id: (json['id'] ?? '').toString(),
      fullName: (json['full_name'] ?? json['name'] ?? 'Verified Advocate')
          .toString(),
      specialization: json['primary_specialization']?.toString() ??
          json['specialization']?.toString(),
      city: json['city']?.toString(),
      consultationFee: (json['consultation_fee'] is num)
          ? (json['consultation_fee'] as num).toDouble()
          : double.tryParse((json['consultation_fee'] ?? '').toString()),
      rating: (json['average_rating'] is num)
          ? (json['average_rating'] as num).toDouble()
          : double.tryParse((json['average_rating'] ?? '').toString()),
    );
  }
}

class RagChatMessage {
  final String id;
  final String role; // 'user' | 'assistant'
  final String content;
  final List<RagSource> sources;
  final List<RagLawyerRecommendation> recommendations;
  final String? model;
  final DateTime createdAt;

  const RagChatMessage({
    required this.id,
    required this.role,
    required this.content,
    this.sources = const [],
    this.recommendations = const [],
    this.model,
    required this.createdAt,
  });

  factory RagChatMessage.fromJson(Map<String, dynamic> json) {
    final rawSources = json['sources'];
    final parsedSources = <RagSource>[];
    if (rawSources is List) {
      for (final item in rawSources) {
        if (item is Map<String, dynamic>) {
          parsedSources.add(RagSource.fromJson(item));
        }
      }
    }

    final rawRecs = json['recommendations'];
    final parsedRecs = <RagLawyerRecommendation>[];
    if (rawRecs is List) {
      for (final item in rawRecs) {
        if (item is Map<String, dynamic>) {
          parsedRecs.add(RagLawyerRecommendation.fromJson(item));
        }
      }
    }

    return RagChatMessage(
      id: (json['id'] ?? DateTime.now().millisecondsSinceEpoch.toString())
          .toString(),
      role: (json['role'] ?? 'assistant').toString(),
      content: (json['content'] ?? '').toString(),
      sources: parsedSources,
      recommendations: parsedRecs,
      model: json['model']?.toString(),
      createdAt: DateTime.tryParse((json['created_at'] ?? '').toString()) ??
          DateTime.now(),
    );
  }
}
