class LegalDocumentItem {
  final String id;
  final String templateType;
  final String title;
  final String generatedContent;
  final String status;
  final DateTime createdAt;
  final DateTime updatedAt;

  LegalDocumentItem({
    required this.id,
    required this.templateType,
    required this.title,
    required this.generatedContent,
    required this.status,
    required this.createdAt,
    required this.updatedAt,
  });

  factory LegalDocumentItem.fromJson(Map<String, dynamic> json) {
    return LegalDocumentItem(
      id: (json['id'] ?? '').toString(),
      templateType: (json['template_type'] ?? 'legal_notice').toString(),
      title: (json['title'] ?? 'Legal Document').toString(),
      generatedContent: (json['generated_content'] ?? '').toString(),
      status: (json['status'] ?? 'draft').toString(),
      createdAt:
          DateTime.tryParse((json['created_at'] ?? '').toString()) ?? DateTime.now(),
      updatedAt:
          DateTime.tryParse((json['updated_at'] ?? json['created_at'] ?? '').toString()) ??
          DateTime.now(),
    );
  }
}
