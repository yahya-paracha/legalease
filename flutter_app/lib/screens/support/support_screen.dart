import 'dart:async';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../../config/theme.dart';
import '../../services/api_service.dart';
import '../../services/realtime_sync_service.dart';
import '../../utils/validators.dart';
import '../../widgets/brand_widgets.dart';

class SupportScreen extends StatefulWidget {
  const SupportScreen({super.key});

  @override
  State<SupportScreen> createState() => _SupportScreenState();
}

class _SupportScreenState extends State<SupportScreen> {
  final ApiService _api = ApiService();
  final _formKey = GlobalKey<FormState>();
  StreamSubscription<void>? _realtimeSub;
  final _subjectCtrl = TextEditingController();
  final _descCtrl = TextEditingController();

  String _category = 'technical';
  String _statusFilter = 'all';
  bool _loading = true;
  bool _submitting = false;
  List<SupportTicketItem> _tickets = [];

  final List<Map<String, String>> _categories = const [
    {'value': 'technical', 'label': 'Technical Issue'},
    {'value': 'consultation', 'label': 'Consultation & Booking'},
    {'value': 'payment', 'label': 'Payment & Escrow'},
    {'value': 'verification', 'label': 'Advocate Verification'},
    {'value': 'other', 'label': 'General Inquiry'},
  ];

  @override
  void initState() {
    super.initState();
    _loadTickets();
    _realtimeSub = RealtimeSyncService.instance.onDataChanged.listen((_) {
      _loadTickets(silent: true);
    });
  }

  @override
  void dispose() {
    _realtimeSub?.cancel();
    _subjectCtrl.dispose();
    _descCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadTickets({bool silent = false}) async {
    if (!silent) setState(() => _loading = true);
    final items = await _api.fetchSupportTickets();
    if (mounted) {
      setState(() {
        _tickets = items;
        _loading = false;
      });
    }
  }

  Future<void> _submitTicket() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() => _submitting = true);
    final res = await _api.createSupportTicket(
      category: _category,
      subject: _subjectCtrl.text.trim(),
      description: _descCtrl.text.trim(),
    );

    if (!mounted) return;
    setState(() => _submitting = false);

    if (res.ok) {
      _subjectCtrl.clear();
      _descCtrl.clear();
      _formKey.currentState?.reset();
      await _loadTickets();
    }

    if (!mounted) return;
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(res.ok
            ? (res.message ?? 'Support ticket submitted!')
            : (res.error ?? 'Could not submit ticket.')),
        backgroundColor: res.ok ? AppTheme.brandEmerald : AppTheme.brandError,
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final visibleTickets = _tickets.where((t) {
      if (_statusFilter == 'all') return true;
      if (_statusFilter == 'resolved') {
        return t.status == 'resolved' || t.status == 'closed';
      }
      return t.status == _statusFilter;
    }).toList();

    return RefreshIndicator(
      onRefresh: _loadTickets,
      color: AppTheme.brandEmerald,
      child: SingleChildScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        child: ResponsivePageContainer(
          maxWidth: 820,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SectionHeaderBanner(
                icon: Icons.support_agent_outlined,
                title: 'LegalEase Support Desk',
                subtitle:
                    'Submit inquiries for consultations, escrow payments, or Bar verification and track responses from our admin team.',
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
                        const Text(
                          'Open a Support Ticket',
                          style: TextStyle(
                            fontSize: 14,
                            fontWeight: FontWeight.w800,
                            color: AppTheme.brandNavy,
                          ),
                        ),
                        const SizedBox(height: 12),
                        DropdownButtonFormField<String>(
                          initialValue: _category,
                          decoration:
                              const InputDecoration(labelText: 'Category *'),
                          items: _categories
                              .map((c) => DropdownMenuItem(
                                    value: c['value'],
                                    child: Text(c['label']!),
                                  ))
                              .toList(),
                          onChanged: (v) {
                            if (v != null) setState(() => _category = v);
                          },
                        ),
                        const SizedBox(height: 10),
                        TextFormField(
                          controller: _subjectCtrl,
                          maxLength: FieldConstraints.nameMax,
                          decoration: const InputDecoration(
                            labelText: 'Subject *',
                            hintText: 'Brief summary (5–120 characters)',
                          ),
                          validator: (v) => FormValidators.requiredText(
                            v,
                            label: 'Subject',
                            min: FieldConstraints.subjectMin,
                            max: FieldConstraints.nameMax,
                          ),
                        ),
                        const SizedBox(height: 10),
                        TextFormField(
                          controller: _descCtrl,
                          maxLines: 4,
                          maxLength: FieldConstraints.descriptionMax,
                          decoration: const InputDecoration(
                            labelText: 'Description *',
                            hintText:
                                'Provide details so our team can assist quickly (min 15 chars)...',
                            alignLabelWithHint: true,
                          ),
                          validator: (v) => FormValidators.requiredText(
                            v,
                            label: 'Description',
                            min: FieldConstraints.descriptionMin,
                            max: FieldConstraints.descriptionMax,
                          ),
                        ),
                        const SizedBox(height: 14),
                        ElevatedButton.icon(
                          onPressed: _submitting ? null : _submitTicket,
                          icon: _submitting
                              ? const SizedBox(
                                  width: 15,
                                  height: 15,
                                  child: CircularProgressIndicator(
                                      strokeWidth: 2, color: Colors.white),
                                )
                              : const Icon(Icons.send_outlined, size: 16),
                          label: Text(
                              _submitting ? 'Submitting...' : 'Submit Ticket'),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppTheme.brandEmerald,
                          ),
                        ),
                      ],
                    ),
                  ),
                ),
              ),
              const SizedBox(height: 18),

              Row(
                children: [
                  Expanded(
                    child: Text(
                      'Your Support Tickets (${visibleTickets.length})',
                      style: const TextStyle(
                        fontSize: 14.5,
                        fontWeight: FontWeight.w800,
                        color: AppTheme.brandNavy,
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 8),
              Wrap(
                spacing: 6,
                runSpacing: 6,
                children: [
                  ChoiceChip(
                    label: const Text('All'),
                    selected: _statusFilter == 'all',
                    onSelected: (_) => setState(() => _statusFilter = 'all'),
                  ),
                  ChoiceChip(
                    label: const Text('Open'),
                    selected: _statusFilter == 'open',
                    onSelected: (_) => setState(() => _statusFilter = 'open'),
                  ),
                  ChoiceChip(
                    label: const Text('In Progress'),
                    selected: _statusFilter == 'in_progress',
                    onSelected: (_) =>
                        setState(() => _statusFilter = 'in_progress'),
                  ),
                  ChoiceChip(
                    label: const Text('Resolved'),
                    selected: _statusFilter == 'resolved',
                    onSelected: (_) =>
                        setState(() => _statusFilter = 'resolved'),
                  ),
                ],
              ),
              const SizedBox(height: 10),

              if (_loading)
                const Padding(
                  padding: EdgeInsets.all(24),
                  child: Center(
                    child:
                        CircularProgressIndicator(color: AppTheme.brandEmerald),
                  ),
                )
              else if (visibleTickets.isEmpty)
                const Card(
                  child: Padding(
                    padding: EdgeInsets.all(20),
                    child: Text(
                      'No matching support tickets yet. Use the form above whenever you need help.',
                      textAlign: TextAlign.center,
                      style:
                          TextStyle(fontSize: 12, color: AppTheme.brandSlate),
                    ),
                  ),
                )
              else
                ...visibleTickets.map((t) {
                  StatusBadge badge;
                  if (t.status == 'resolved' || t.status == 'closed') {
                    badge = StatusBadge.emerald(t.status.toUpperCase());
                  } else if (t.status == 'in_progress') {
                    badge = StatusBadge.navy('IN PROGRESS');
                  } else {
                    badge = StatusBadge.warning('OPEN');
                  }

                  return Card(
                    margin: const EdgeInsets.only(bottom: 10),
                    child: Padding(
                      padding: const EdgeInsets.all(14),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Expanded(
                                child: Text(
                                  t.subject,
                                  style: const TextStyle(
                                    fontSize: 13.5,
                                    fontWeight: FontWeight.w700,
                                    color: AppTheme.brandNavy,
                                  ),
                                ),
                              ),
                              const SizedBox(width: 8),
                              badge,
                            ],
                          ),
                          const SizedBox(height: 4),
                          Text(
                            '${t.category.toUpperCase()} • ${DateFormat('MMM d, yyyy').format(t.createdAt)}',
                            style: const TextStyle(
                                fontSize: 11, color: AppTheme.brandSlate),
                          ),
                          const SizedBox(height: 8),
                          Text(
                            t.description,
                            style: const TextStyle(
                              fontSize: 12,
                              color: AppTheme.brandNavy,
                              height: 1.4,
                            ),
                          ),
                          if (t.adminResponse != null &&
                              t.adminResponse!.trim().isNotEmpty) ...[
                            const SizedBox(height: 10),
                            Container(
                              width: double.infinity,
                              padding: const EdgeInsets.all(10),
                              decoration: BoxDecoration(
                                color: AppTheme.brandMint,
                                borderRadius: BorderRadius.circular(8),
                                border: Border.all(
                                  color: AppTheme.brandEmerald.withAlpha(60),
                                ),
                              ),
                              child: Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Text(
                                    'Support Response',
                                    style: TextStyle(
                                      fontSize: 11,
                                      fontWeight: FontWeight.w800,
                                      color: AppTheme.brandEmerald,
                                    ),
                                  ),
                                  const SizedBox(height: 3),
                                  Text(
                                    t.adminResponse!,
                                    style: const TextStyle(
                                      fontSize: 12,
                                      color: AppTheme.brandNavy,
                                      height: 1.35,
                                    ),
                                  ),
                                ],
                              ),
                            ),
                          ],
                        ],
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
}
