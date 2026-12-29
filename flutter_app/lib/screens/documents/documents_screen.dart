import 'package:flutter/material.dart';
import 'package:flutter/services.dart';
import 'package:intl/intl.dart';
import '../../config/theme.dart';
import '../../models/legal_document.dart';
import '../../services/api_service.dart';
import '../../utils/validators.dart';
import '../../widgets/brand_widgets.dart';

class _DocumentTemplateSpec {
  final String id;
  final String title;
  final String subtitle;
  final IconData icon;
  final bool requiresRecipient;
  final bool requiresAmount;

  const _DocumentTemplateSpec({
    required this.id,
    required this.title,
    required this.subtitle,
    required this.icon,
    this.requiresRecipient = true,
    this.requiresAmount = false,
  });
}

class DocumentsScreen extends StatefulWidget {
  const DocumentsScreen({super.key});

  @override
  State<DocumentsScreen> createState() => _DocumentsScreenState();
}

class _DocumentsScreenState extends State<DocumentsScreen>
    with SingleTickerProviderStateMixin {
  final ApiService _api = ApiService();
  late final TabController _tabController;

  // Vault state
  bool _loading = true;
  List<LegalDocumentItem> _docs = [];
  String _searchQuery = '';

  // Generator state
  final _formKey = GlobalKey<FormState>();
  final _titleCtrl = TextEditingController();
  final _senderNameCtrl = TextEditingController();
  final _senderCnicCtrl = TextEditingController();
  final _recipientNameCtrl = TextEditingController();
  final _amountCtrl = TextEditingController();
  final _factsCtrl = TextEditingController();
  String _selectedCity = 'Karachi';
  String _selectedTemplateId = 'recovery_notice';
  String? _generatedPreview;
  bool _savingDraft = false;

  static const List<_DocumentTemplateSpec> _templates = [
    _DocumentTemplateSpec(
      id: 'recovery_notice',
      title: 'Recovery / Cheque Notice',
      subtitle: 'Demand for unpaid dues or § 489-F PPC dishonored cheque',
      icon: Icons.payments_outlined,
      requiresRecipient: true,
      requiresAmount: true,
    ),
    _DocumentTemplateSpec(
      id: 'tenancy_notice',
      title: 'Tenancy & Rent Notice',
      subtitle: 'Eviction, rent arrears, or security deposit refund notice',
      icon: Icons.home_work_outlined,
      requiresRecipient: true,
      requiresAmount: true,
    ),
    _DocumentTemplateSpec(
      id: 'defamation_notice',
      title: 'Defamation Warning',
      subtitle: 'Notice under Defamation Ordinance 2002 (14-day retraction)',
      icon: Icons.gavel_outlined,
      requiresRecipient: true,
      requiresAmount: false,
    ),
    _DocumentTemplateSpec(
      id: 'power_of_attorney',
      title: 'Power of Attorney',
      subtitle: 'Special / General attorney authorization in Pakistan',
      icon: Icons.assignment_ind_outlined,
      requiresRecipient: true,
      requiresAmount: false,
    ),
    _DocumentTemplateSpec(
      id: 'affidavit',
      title: 'Affidavit / Undertaking',
      subtitle: 'Sworn statement of facts for court or official submission',
      icon: Icons.fact_check_outlined,
      requiresRecipient: false,
      requiresAmount: false,
    ),
    _DocumentTemplateSpec(
      id: 'consumer_complaint',
      title: 'Consumer Court Notice',
      subtitle: 'Notice for defective goods or deficient services',
      icon: Icons.shopping_bag_outlined,
      requiresRecipient: true,
      requiresAmount: true,
    ),
  ];

  _DocumentTemplateSpec get _activeTemplate =>
      _templates.firstWhere((t) => t.id == _selectedTemplateId);

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 2, vsync: this);
    final profile = _api.currentProfile;
    if (profile != null) {
      _senderNameCtrl.text = profile.fullName;
      if (profile.city != null &&
          FieldConstraints.pakistanCities.contains(profile.city)) {
        _selectedCity = profile.city!;
      }
    }
    _titleCtrl.text = _activeTemplate.title;
    _loadDocuments();
  }

  @override
  void dispose() {
    _tabController.dispose();
    _titleCtrl.dispose();
    _senderNameCtrl.dispose();
    _senderCnicCtrl.dispose();
    _recipientNameCtrl.dispose();
    _amountCtrl.dispose();
    _factsCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadDocuments() async {
    setState(() => _loading = true);
    final items = await _api.fetchDocuments();
    if (mounted) {
      setState(() {
        _docs = items;
        _loading = false;
      });
    }
  }

  String _composeDraft() {
    final today = DateFormat('MMMM d, yyyy').format(DateTime.now());
    final sender = _senderNameCtrl.text.trim();
    final cnic = _senderCnicCtrl.text.trim();
    final recipient = _recipientNameCtrl.text.trim();
    final amount = _amountCtrl.text.trim();
    final facts = _factsCtrl.text.trim();
    final city = _selectedCity;
    final tpl = _activeTemplate;

    if (tpl.id == 'affidavit') {
      return '''
AFFIDAVIT / SOLEMN UNDERTAKING
City: $city, Pakistan
Date: $today

I, $sender, holder of CNIC No. $cnic, resident of $city, Pakistan, do hereby solemnly affirm and declare on oath as under:

1. That I am a law-abiding citizen of Pakistan and competent to swear this affidavit.
2. Statement of Facts:
$facts
3. That the contents of this affidavit are true and correct to the best of my knowledge and belief and nothing material has been concealed therefrom.

DEPONENT:
Name: $sender
CNIC: $cnic
Date: $today
Verification: Verified at $city on this $today.
'''.trim();
    }

    if (tpl.id == 'power_of_attorney') {
      return '''
SPECIAL POWER OF ATTORNEY
Executed at $city, Pakistan on $today

KNOW ALL MEN BY THESE PRESENTS that I, $sender (CNIC: $cnic), resident of $city, do hereby nominate, constitute, and appoint $recipient as my true and lawful Attorney to act on my behalf in respect of the following matter:

SCOPE & AUTHORIZATION:
$facts

I hereby undertake to ratify and confirm all lawful acts, deeds, and things done by my said Attorney by virtue of these presents.

EXECUTANT: $sender (CNIC: $cnic)
ATTORNEY: $recipient
WITNESS 1: _______________________
WITNESS 2: _______________________
'''.trim();
    }

    final amountLine = amount.isNotEmpty
        ? '\nClaimed Amount / Financial Liability: PKR $amount\n'
        : '';

    return '''
LEGAL NOTICE
[UNDER RELEVANT STATUTES OF PAKISTAN]

Date: $today
Place: $city, Pakistan

FROM:
$sender
CNIC: $cnic
City: $city

TO:
$recipient

SUBJECT: ${_titleCtrl.text.trim()}

Sir/Madam,

Under instructions and on my own behalf, I hereby serve upon you the following formal Legal Notice:

1. Background & Facts:
$facts
$amountLine
2. Legal Demand:
You are hereby called upon to settle the matter / fulfill your legal obligation within FOURTEEN (14) DAYS from the receipt of this notice, failing which appropriate civil and/or criminal proceedings (including recovery suit, complaint, or proceedings under applicable Pakistani law) shall be initiated against you at your sole risk, cost, and consequences.

A copy of this notice is retained for record and future production before the Honorable Court.

Regards,
$sender
CNIC: $cnic
$city, Pakistan

[Disclaimer: Generated via LegalEase Pakistan for drafting convenience. Review with a Bar Council enrolled Advocate before formal dispatch.]
'''.trim();
  }

  void _generatePreview() {
    if (!_formKey.currentState!.validate()) return;
    setState(() {
      _generatedPreview = _composeDraft();
    });
  }

  Future<void> _saveToVault() async {
    if (!_formKey.currentState!.validate()) return;
    final draft = _generatedPreview ?? _composeDraft();
    setState(() {
      _generatedPreview = draft;
      _savingDraft = true;
    });

    final res = await _api.saveDocument(
      templateType: _selectedTemplateId,
      title: _titleCtrl.text.trim(),
      generatedContent: draft,
      formData: {
        'sender_name': _senderNameCtrl.text.trim(),
        'sender_cnic': _senderCnicCtrl.text.trim(),
        'recipient_name': _recipientNameCtrl.text.trim(),
        'city': _selectedCity,
        'amount_pkr': _amountCtrl.text.trim(),
      },
    );

    if (!mounted) return;
    setState(() => _savingDraft = false);

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          res.ok
              ? (res.message ?? 'Document saved to your vault.')
              : (res.error ?? 'Could not save document.'),
        ),
        backgroundColor: res.ok ? AppTheme.brandEmerald : AppTheme.brandError,
      ),
    );

    if (res.ok) {
      await _loadDocuments();
      _tabController.animateTo(0);
    }
  }

  Future<void> _confirmDelete(LegalDocumentItem doc) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        title: const Text(
          'Delete Document?',
          style: TextStyle(
            fontSize: 16,
            fontWeight: FontWeight.w800,
            color: AppTheme.brandNavy,
          ),
        ),
        content: Text(
          'Are you sure you want to permanently delete "${doc.title}" from your vault?',
          style: const TextStyle(fontSize: 13, color: AppTheme.brandSlate),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, true),
            style: ElevatedButton.styleFrom(backgroundColor: AppTheme.brandError),
            child: const Text('Delete'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;

    final ok = await _api.deleteDocument(doc.id);
    if (!mounted) return;
    if (ok) {
      setState(() => _docs.removeWhere((d) => d.id == doc.id));
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Document removed from vault.'),
          backgroundColor: AppTheme.brandNavy,
        ),
      );
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Could not delete document.'),
          backgroundColor: AppTheme.brandError,
        ),
      );
    }
  }

  void _openDocumentViewer(LegalDocumentItem doc) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(18)),
      ),
      builder: (ctx) => DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.8,
        minChildSize: 0.45,
        maxChildSize: 0.95,
        builder: (_, scrollCtrl) => Padding(
          padding: const EdgeInsets.all(18),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Row(
                children: [
                  Expanded(
                    child: Text(
                      doc.title,
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.w800,
                        color: AppTheme.brandNavy,
                      ),
                    ),
                  ),
                  IconButton(
                    icon: const Icon(Icons.copy,
                        size: 19, color: AppTheme.brandEmerald),
                    tooltip: 'Copy Text',
                    onPressed: () {
                      Clipboard.setData(
                          ClipboardData(text: doc.generatedContent));
                      ScaffoldMessenger.of(context).showSnackBar(
                        const SnackBar(
                          content: Text('Document text copied to clipboard'),
                          backgroundColor: AppTheme.brandEmerald,
                        ),
                      );
                    },
                  ),
                  IconButton(
                    icon: const Icon(Icons.delete_outline,
                        size: 19, color: AppTheme.brandError),
                    tooltip: 'Delete Document',
                    onPressed: () {
                      Navigator.pop(ctx);
                      _confirmDelete(doc);
                    },
                  ),
                ],
              ),
              const Divider(),
              const SizedBox(height: 8),
              Expanded(
                child: SingleChildScrollView(
                  controller: scrollCtrl,
                  child: SelectableText(
                    doc.generatedContent,
                    style: const TextStyle(
                      fontSize: 13,
                      color: AppTheme.brandNavy,
                      height: 1.55,
                    ),
                  ),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Container(
          color: Colors.white,
          child: TabBar(
            controller: _tabController,
            indicatorColor: AppTheme.brandEmerald,
            indicatorWeight: 3,
            labelColor: AppTheme.brandNavy,
            unselectedLabelColor: AppTheme.brandSlate,
            labelStyle:
                const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
            tabs: [
              Tab(text: 'Saved Vault (${_docs.length})'),
              const Tab(text: 'Draft Generator'),
            ],
          ),
        ),
        const Divider(),
        Expanded(
          child: TabBarView(
            controller: _tabController,
            children: [
              _buildVaultTab(),
              _buildGeneratorTab(),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildVaultTab() {
    if (_loading) {
      return const Center(
        child: CircularProgressIndicator(color: AppTheme.brandEmerald),
      );
    }

    final filtered = _docs.where((d) {
      if (_searchQuery.trim().isEmpty) return true;
      final q = _searchQuery.toLowerCase();
      return d.title.toLowerCase().contains(q) ||
          d.templateType.toLowerCase().contains(q);
    }).toList();

    if (_docs.isEmpty) {
      return EmptyStateView(
        icon: Icons.folder_open_outlined,
        title: 'No Saved Documents Yet',
        subtitle:
            'Draft a Pakistani Legal Notice, Tenancy Notice, Affidavit, or Power of Attorney in seconds.',
        actionLabel: 'Draft New Document',
        onAction: () => _tabController.animateTo(1),
      );
    }

    return RefreshIndicator(
      onRefresh: _loadDocuments,
      color: AppTheme.brandEmerald,
      child: SingleChildScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        child: ResponsivePageContainer(
          maxWidth: 820,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              TextField(
                onChanged: (v) => setState(() => _searchQuery = v),
                decoration: const InputDecoration(
                  hintText: 'Filter saved documents by title or type...',
                  prefixIcon: Icon(Icons.search, size: 18),
                ),
              ),
              const SizedBox(height: 12),
              if (filtered.isEmpty)
                const Padding(
                  padding: EdgeInsets.all(24),
                  child: Text(
                    'No documents match your filter.',
                    textAlign: TextAlign.center,
                    style: TextStyle(fontSize: 13, color: AppTheme.brandSlate),
                  ),
                )
              else
                ...filtered.map((doc) {
                  final dateLabel = DateFormat('MMM d, y').format(doc.createdAt);
                  return Padding(
                    padding: const EdgeInsets.only(bottom: 10),
                    child: InkWell(
                      onTap: () => _openDocumentViewer(doc),
                      borderRadius: BorderRadius.circular(14),
                      child: Card(
                        child: Padding(
                          padding: const EdgeInsets.all(14),
                          child: Row(
                            children: [
                              Container(
                                width: 42,
                                height: 42,
                                decoration: BoxDecoration(
                                  color: AppTheme.brandMint,
                                  borderRadius: BorderRadius.circular(10),
                                ),
                                child: const Icon(
                                  Icons.description_outlined,
                                  color: AppTheme.brandEmerald,
                                  size: 20,
                                ),
                              ),
                              const SizedBox(width: 12),
                              Expanded(
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      doc.title,
                                      maxLines: 1,
                                      overflow: TextOverflow.ellipsis,
                                      style: const TextStyle(
                                        fontSize: 14,
                                        fontWeight: FontWeight.w700,
                                        color: AppTheme.brandNavy,
                                      ),
                                    ),
                                    const SizedBox(height: 3),
                                    Text(
                                      '${doc.templateType.replaceAll('_', ' ')} • $dateLabel',
                                      style: const TextStyle(
                                        fontSize: 11.5,
                                        color: AppTheme.brandSlate,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              IconButton(
                                icon: const Icon(Icons.delete_outline,
                                    size: 18, color: AppTheme.brandError),
                                tooltip: 'Delete',
                                onPressed: () => _confirmDelete(doc),
                              ),
                            ],
                          ),
                        ),
                      ),
                    ),
                  );
                }),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildGeneratorTab() {
    final tpl = _activeTemplate;
    return SingleChildScrollView(
      child: ResponsivePageContainer(
        maxWidth: 820,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const SectionHeaderBanner(
              icon: Icons.edit_document,
              title: 'Pakistani Legal Document Drafter',
              subtitle:
                  'Select a statutory template, fill in validated party details, preview your draft, and save it directly to your encrypted vault.',
            ),
            const SizedBox(height: 14),

            const Text(
              '1. Choose Legal Template',
              style: TextStyle(
                fontSize: 13.5,
                fontWeight: FontWeight.w800,
                color: AppTheme.brandNavy,
              ),
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: _templates.map((t) {
                final selected = t.id == _selectedTemplateId;
                return ChoiceChip(
                  avatar: Icon(
                    t.icon,
                    size: 15,
                    color: selected ? AppTheme.brandEmerald : AppTheme.brandSlate,
                  ),
                  label: Text(t.title),
                  selected: selected,
                  onSelected: (_) {
                    setState(() {
                      _selectedTemplateId = t.id;
                      _titleCtrl.text = t.title;
                      _generatedPreview = null;
                    });
                  },
                );
              }).toList(),
            ),
            const SizedBox(height: 14),

            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Form(
                  key: _formKey,
                  autovalidateMode: AutovalidateMode.onUserInteraction,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Text(
                        '2. ${tpl.title} Details',
                        style: const TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w800,
                          color: AppTheme.brandNavy,
                        ),
                      ),
                      const SizedBox(height: 3),
                      Text(
                        tpl.subtitle,
                        style: const TextStyle(
                            fontSize: 11.5, color: AppTheme.brandSlate),
                      ),
                      const SizedBox(height: 14),

                      TextFormField(
                        controller: _titleCtrl,
                        maxLength: FieldConstraints.subjectMax,
                        decoration: const InputDecoration(
                          labelText: 'Document Title *',
                          hintText: 'e.g. Recovery Notice for Dishonored Cheque',
                          prefixIcon: Icon(Icons.title, size: 18),
                        ),
                        validator: (v) => FormValidators.requiredText(
                          v,
                          label: 'Document title',
                          min: FieldConstraints.subjectMin,
                          max: FieldConstraints.subjectMax,
                        ),
                      ),
                      const SizedBox(height: 10),

                      TextFormField(
                        controller: _senderNameCtrl,
                        maxLength: FieldConstraints.nameMax,
                        decoration: const InputDecoration(
                          labelText: 'Sender / Deponent Full Name *',
                          hintText: 'e.g. Muhammad Usman Tariq',
                          prefixIcon: Icon(Icons.person_outline, size: 18),
                          counterText: '',
                        ),
                        validator: (v) => FormValidators.fullName(
                          v,
                          label: 'Sender full name',
                        ),
                      ),
                      const SizedBox(height: 10),

                      TextFormField(
                        controller: _senderCnicCtrl,
                        keyboardType: TextInputType.number,
                        inputFormatters: const [
                          CnicInputFormatter(allowNtn: false),
                        ],
                        decoration: const InputDecoration(
                          labelText: 'Sender CNIC (13 digits) *',
                          hintText: '42101-1234567-1',
                          prefixIcon: Icon(Icons.badge_outlined, size: 18),
                        ),
                        validator: (v) =>
                            FormValidators.cnicOrNtn(v, cnicOnly: true),
                      ),
                      const SizedBox(height: 10),

                      if (tpl.requiresRecipient) ...[
                        TextFormField(
                          controller: _recipientNameCtrl,
                          maxLength: FieldConstraints.nameMax,
                          decoration: InputDecoration(
                            labelText: tpl.id == 'power_of_attorney'
                                ? 'Appointed Attorney Full Name *'
                                : 'Recipient / Respondent Name *',
                            hintText: 'e.g. Bilal Ahmed / ABC Traders',
                            prefixIcon:
                                const Icon(Icons.person_pin_outlined, size: 18),
                            counterText: '',
                          ),
                          validator: (v) => FormValidators.requiredText(
                            v,
                            label: 'Recipient name',
                            min: FieldConstraints.nameMin,
                            max: FieldConstraints.nameMax,
                          ),
                        ),
                        const SizedBox(height: 10),
                      ],

                      LayoutBuilder(
                        builder: (_, constraints) {
                          final cityDropdown = DropdownButtonFormField<String>(
                            initialValue: _selectedCity,
                            isExpanded: true,
                            decoration: const InputDecoration(
                              labelText: 'City *',
                              prefixIcon:
                                  Icon(Icons.location_city_outlined, size: 18),
                            ),
                            items: FieldConstraints.pakistanCities
                                .map((c) => DropdownMenuItem(
                                      value: c,
                                      child: Text(c),
                                    ))
                                .toList(),
                            onChanged: (v) {
                              if (v != null) setState(() => _selectedCity = v);
                            },
                          );

                          final amountField = TextFormField(
                            controller: _amountCtrl,
                            keyboardType: TextInputType.number,
                            inputFormatters: const [
                              NumericOnlyFormatter(maxLength: 9),
                            ],
                            decoration: InputDecoration(
                              labelText: tpl.requiresAmount
                                  ? 'Amount (PKR) *'
                                  : 'Amount (PKR, Optional)',
                              hintText: 'e.g. 250000',
                              prefixIcon:
                                  const Icon(Icons.payments_outlined, size: 18),
                            ),
                            validator: (v) => FormValidators.amountPkr(
                              v,
                              label: 'Amount',
                              required: tpl.requiresAmount,
                            ),
                          );

                          if (constraints.maxWidth < 460) {
                            return Column(
                              children: [
                                cityDropdown,
                                const SizedBox(height: 10),
                                amountField,
                              ],
                            );
                          }
                          return Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Expanded(child: cityDropdown),
                              const SizedBox(width: 10),
                              Expanded(child: amountField),
                            ],
                          );
                        },
                      ),
                      const SizedBox(height: 10),

                      TextFormField(
                        controller: _factsCtrl,
                        maxLines: 5,
                        maxLength: 3000,
                        decoration: const InputDecoration(
                          labelText: 'Key Facts, Dates & Legal Grounds *',
                          hintText:
                              'Describe the agreement, cheque number/date, breach details, or facts (min 20 characters)...',
                          alignLabelWithHint: true,
                        ),
                        validator: (v) => FormValidators.requiredText(
                          v,
                          label: 'Facts & grounds',
                          min: 20,
                          max: 3000,
                        ),
                      ),
                      const SizedBox(height: 12),

                      Wrap(
                        spacing: 10,
                        runSpacing: 8,
                        children: [
                          OutlinedButton.icon(
                            onPressed: _generatePreview,
                            icon: const Icon(Icons.visibility_outlined, size: 16),
                            label: const Text('Preview Draft'),
                          ),
                          ElevatedButton.icon(
                            onPressed: _savingDraft ? null : _saveToVault,
                            icon: _savingDraft
                                ? const SizedBox(
                                    width: 15,
                                    height: 15,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2,
                                      color: Colors.white,
                                    ),
                                  )
                                : const Icon(Icons.save_outlined, size: 16),
                            label: Text(
                                _savingDraft ? 'Saving...' : 'Generate & Save'),
                            style: ElevatedButton.styleFrom(
                              backgroundColor: AppTheme.brandEmerald,
                            ),
                          ),
                        ],
                      ),
                    ],
                  ),
                ),
              ),
            ),

            if (_generatedPreview != null) ...[
              const SizedBox(height: 16),
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(
                        children: [
                          const Icon(Icons.description,
                              size: 18, color: AppTheme.brandEmerald),
                          const SizedBox(width: 8),
                          const Expanded(
                            child: Text(
                              'Live Draft Preview',
                              style: TextStyle(
                                fontSize: 14,
                                fontWeight: FontWeight.w800,
                                color: AppTheme.brandNavy,
                              ),
                            ),
                          ),
                          TextButton.icon(
                            onPressed: () {
                              Clipboard.setData(
                                  ClipboardData(text: _generatedPreview!));
                              ScaffoldMessenger.of(context).showSnackBar(
                                const SnackBar(
                                  content: Text('Draft copied to clipboard'),
                                  backgroundColor: AppTheme.brandEmerald,
                                ),
                              );
                            },
                            icon: const Icon(Icons.copy, size: 15),
                            label: const Text('Copy'),
                          ),
                        ],
                      ),
                      const Divider(),
                      const SizedBox(height: 8),
                      SelectableText(
                        _generatedPreview!,
                        style: const TextStyle(
                          fontSize: 12.5,
                          color: AppTheme.brandNavy,
                          height: 1.55,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
