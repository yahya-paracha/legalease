import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../../config/theme.dart';
import '../../models/lawyer_availability.dart';
import '../../services/api_service.dart';
import '../../utils/validators.dart';
import '../../widgets/brand_widgets.dart';

class LawyerPracticeScreen extends StatefulWidget {
  const LawyerPracticeScreen({super.key});

  @override
  State<LawyerPracticeScreen> createState() => _LawyerPracticeScreenState();
}

class _LawyerPracticeScreenState extends State<LawyerPracticeScreen>
    with SingleTickerProviderStateMixin {
  final ApiService _api = ApiService();
  late final TabController _tabController;

  // Chamber Profile form state
  final _profileFormKey = GlobalKey<FormState>();
  final _titleCtrl = TextEditingController(text: 'Advocate High Court');
  final _licenseCtrl = TextEditingController();
  final _experienceCtrl = TextEditingController(text: '5');
  final _feeCtrl = TextEditingController(text: '3500');
  final _areaCtrl = TextEditingController();
  final _officeNameCtrl = TextEditingController();
  final _officeAddressCtrl = TextEditingController();
  final _bioCtrl = TextEditingController();
  final _educationCtrl = TextEditingController();
  final _bankNameCtrl = TextEditingController();
  final _bankTitleCtrl = TextEditingController();
  final _bankIbanCtrl = TextEditingController();

  String _barCouncil = FieldConstraints.barCouncils.first;
  String _city = 'Karachi';
  String _primarySpec = FieldConstraints.practiceSpecializations.first;
  final Set<String> _selectedSpecs = {'Family Law', 'Civil Litigation'};
  int _durationMinutes = 60;
  bool _offersVideo = true;
  bool _offersInPerson = true;
  bool _offersPhone = false;
  bool _savingProfile = false;

  // Availability state
  bool _loadingSchedule = true;
  bool _savingSchedule = false;
  List<AvailabilitySlot> _weeklySlots = _defaultWeeklySlots();
  List<TimeOffItem> _timeOffs = [];

  // Verification form state
  final _verifyFormKey = GlobalKey<FormState>();
  String _verifyBarCouncil = FieldConstraints.barCouncils.first;
  final _verifyLicenseCtrl = TextEditingController();
  bool _submittingVerify = false;

  static List<AvailabilitySlot> _defaultWeeklySlots() {
    return List.generate(7, (idx) {
      final day = idx; // 0 = Sun .. 6 = Sat
      final weekday = day >= 1 && day <= 5;
      return AvailabilitySlot(
        dayOfWeek: day,
        startTime: '09:00:00',
        endTime: '17:00:00',
        isActive: weekday,
      );
    });
  }

  @override
  void initState() {
    super.initState();
    _tabController = TabController(length: 3, vsync: this);
    final profile = _api.currentProfile;
    if (profile != null &&
        profile.city != null &&
        FieldConstraints.pakistanCities.contains(profile.city)) {
      _city = profile.city!;
    }
    _loadAvailability();
  }

  @override
  void dispose() {
    _tabController.dispose();
    _titleCtrl.dispose();
    _licenseCtrl.dispose();
    _experienceCtrl.dispose();
    _feeCtrl.dispose();
    _areaCtrl.dispose();
    _officeNameCtrl.dispose();
    _officeAddressCtrl.dispose();
    _bioCtrl.dispose();
    _educationCtrl.dispose();
    _bankNameCtrl.dispose();
    _bankTitleCtrl.dispose();
    _bankIbanCtrl.dispose();
    _verifyLicenseCtrl.dispose();
    super.dispose();
  }

  Future<void> _loadAvailability() async {
    setState(() => _loadingSchedule = true);
    final data = await _api.fetchLawyerAvailability();
    if (!mounted) return;
    setState(() {
      if (data.slots.isNotEmpty) {
        final byDay = {for (final s in data.slots) s.dayOfWeek: s};
        _weeklySlots = List.generate(7, (d) {
          return byDay[d] ??
              AvailabilitySlot(
                dayOfWeek: d,
                startTime: '09:00:00',
                endTime: '17:00:00',
                isActive: false,
              );
        });
      }
      _timeOffs = data.timeOff;
      _loadingSchedule = false;
    });
  }

  TimeOfDay _parseTime(String hhmmss) {
    final parts = hhmmss.split(':');
    final h = int.tryParse(parts.isNotEmpty ? parts[0] : '9') ?? 9;
    final m = int.tryParse(parts.length > 1 ? parts[1] : '0') ?? 0;
    return TimeOfDay(hour: h.clamp(0, 23), minute: m.clamp(0, 59));
  }

  String _formatTimeSql(TimeOfDay t) {
    return '${t.hour.toString().padLeft(2, '0')}:${t.minute.toString().padLeft(2, '0')}:00';
  }

  int _toMinutes(String hhmmss) {
    final t = _parseTime(hhmmss);
    return t.hour * 60 + t.minute;
  }

  Future<void> _saveChamberProfile() async {
    if (!_profileFormKey.currentState!.validate()) return;
    if (_selectedSpecs.isEmpty) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Please select at least one practice specialization.'),
          backgroundColor: AppTheme.brandWarning,
        ),
      );
      return;
    }
    if (!_offersVideo && !_offersInPerson && !_offersPhone) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Enable at least one consultation mode (Video, In-Person, or Phone).'),
          backgroundColor: AppTheme.brandWarning,
        ),
      );
      return;
    }

    setState(() => _savingProfile = true);
    final profile = _api.currentProfile;
    final res = await _api.updateLawyerChamberProfile({
      'fullName': profile?.fullName ?? 'Advocate',
      'phone': profile?.phone,
      'professionalTitle': _titleCtrl.text.trim(),
      'bio': _bioCtrl.text.trim(),
      'primarySpecialization': _primarySpec,
      'specializations': _selectedSpecs.toList(),
      'yearsOfExperience': int.tryParse(_experienceCtrl.text.trim()) ?? 0,
      'barCouncil': _barCouncil,
      'barLicenseNumber': _licenseCtrl.text.trim(),
      'city': _city,
      'area': _areaCtrl.text.trim(),
      'officeName': _officeNameCtrl.text.trim(),
      'officeAddress': _officeAddressCtrl.text.trim(),
      'consultationFee': double.tryParse(_feeCtrl.text.trim()) ?? 3000,
      'consultationDuration': _durationMinutes,
      'offersInPerson': _offersInPerson,
      'offersVideo': _offersVideo,
      'offersPhone': _offersPhone,
      'education': _educationCtrl.text.trim(),
      'bankName': _bankNameCtrl.text.trim(),
      'bankAccountTitle': _bankTitleCtrl.text.trim(),
      'bankIban': _bankIbanCtrl.text.replaceAll(' ', '').trim().toUpperCase(),
    });

    if (!mounted) return;
    setState(() => _savingProfile = false);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          res.ok
              ? (res.message ?? 'Chamber profile saved!')
              : (res.error ?? 'Could not save chamber profile.'),
        ),
        backgroundColor: res.ok ? AppTheme.brandEmerald : AppTheme.brandError,
      ),
    );
  }

  Future<void> _saveSchedule() async {
    for (final slot in _weeklySlots.where((s) => s.isActive)) {
      if (_toMinutes(slot.endTime) <= _toMinutes(slot.startTime)) {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(
              '${AvailabilitySlot.dayLabel(slot.dayOfWeek)}: End time must be after start time.',
            ),
            backgroundColor: AppTheme.brandError,
          ),
        );
        return;
      }
    }

    setState(() => _savingSchedule = true);
    final res = await _api.saveLawyerAvailability(
      _weeklySlots.where((s) => s.isActive).toList(),
    );
    if (!mounted) return;
    setState(() => _savingSchedule = false);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          res.ok
              ? (res.message ?? 'Weekly availability saved!')
              : (res.error ?? 'Could not save schedule.'),
        ),
        backgroundColor: res.ok ? AppTheme.brandEmerald : AppTheme.brandError,
      ),
    );
  }

  Future<void> _openAddTimeOffDialog() async {
    final formKey = GlobalKey<FormState>();
    final reasonCtrl = TextEditingController();
    DateTime startDate = DateTime.now().add(const Duration(days: 1));
    DateTime endDate = DateTime.now().add(const Duration(days: 2));
    bool submitting = false;

    await showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          backgroundColor: Colors.white,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
          title: const Text(
            'Schedule Time Off',
            style: TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w800,
              color: AppTheme.brandNavy,
            ),
          ),
          content: Form(
            key: formKey,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                OutlinedButton.icon(
                  onPressed: () async {
                    final picked = await showDatePicker(
                      context: ctx,
                      initialDate: startDate,
                      firstDate: DateTime.now(),
                      lastDate: DateTime.now().add(const Duration(days: 365)),
                    );
                    if (picked != null) {
                      setDialogState(() {
                        startDate = picked;
                        if (endDate.isBefore(startDate)) {
                          endDate = startDate.add(const Duration(days: 1));
                        }
                      });
                    }
                  },
                  icon: const Icon(Icons.calendar_today, size: 15),
                  label: Text(
                      'Start: ${DateFormat('MMM d, yyyy').format(startDate)}'),
                ),
                const SizedBox(height: 8),
                OutlinedButton.icon(
                  onPressed: () async {
                    final picked = await showDatePicker(
                      context: ctx,
                      initialDate: endDate,
                      firstDate: startDate,
                      lastDate: DateTime.now().add(const Duration(days: 365)),
                    );
                    if (picked != null) {
                      setDialogState(() => endDate = picked);
                    }
                  },
                  icon: const Icon(Icons.event, size: 15),
                  label:
                      Text('End: ${DateFormat('MMM d, yyyy').format(endDate)}'),
                ),
                const SizedBox(height: 10),
                TextFormField(
                  controller: reasonCtrl,
                  maxLength: 120,
                  decoration: const InputDecoration(
                    labelText: 'Reason *',
                    hintText: 'e.g. High Court Hearing / Annual Leave',
                  ),
                  validator: (v) => FormValidators.requiredText(
                    v,
                    label: 'Reason',
                    min: 3,
                    max: 120,
                  ),
                ),
              ],
            ),
          ),
          actions: [
            TextButton(
              onPressed: () => Navigator.pop(ctx),
              child: const Text('Cancel'),
            ),
            ElevatedButton(
              onPressed: submitting
                  ? null
                  : () async {
                      if (!formKey.currentState!.validate()) return;
                      setDialogState(() => submitting = true);
                      final res = await _api.addLawyerTimeOff(
                        startDatetime: startDate,
                        endDatetime: endDate,
                        reason: reasonCtrl.text.trim(),
                      );
                      if (!ctx.mounted) return;
                      Navigator.pop(ctx);
                      if (res.ok) _loadAvailability();
                      if (mounted) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          SnackBar(
                            content: Text(
                              res.ok
                                  ? (res.message ?? 'Time-off added.')
                                  : (res.error ?? 'Could not add time off.'),
                            ),
                            backgroundColor: res.ok
                                ? AppTheme.brandEmerald
                                : AppTheme.brandError,
                          ),
                        );
                      }
                    },
              style: ElevatedButton.styleFrom(
                backgroundColor: AppTheme.brandEmerald,
              ),
              child: Text(submitting ? 'Saving...' : 'Add Time Off'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _submitVerification() async {
    if (!_verifyFormKey.currentState!.validate()) return;
    setState(() => _submittingVerify = true);
    final res = await _api.submitLawyerVerification(
      barCouncil: _verifyBarCouncil,
      licenseNumber: _verifyLicenseCtrl.text.trim(),
    );
    if (!mounted) return;
    setState(() => _submittingVerify = false);
    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(
          res.ok
              ? (res.message ?? 'Verification submitted!')
              : (res.error ?? 'Could not submit verification.'),
        ),
        backgroundColor: res.ok ? AppTheme.brandEmerald : AppTheme.brandError,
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
                const TextStyle(fontWeight: FontWeight.w700, fontSize: 12.5),
            tabs: const [
              Tab(text: 'Chamber Profile'),
              Tab(text: 'Availability'),
              Tab(text: 'Bar Verification'),
            ],
          ),
        ),
        const Divider(),
        Expanded(
          child: TabBarView(
            controller: _tabController,
            children: [
              _buildChamberProfileTab(),
              _buildAvailabilityTab(),
              _buildVerificationTab(),
            ],
          ),
        ),
      ],
    );
  }

  Widget _buildChamberProfileTab() {
    return SingleChildScrollView(
      child: ResponsivePageContainer(
        maxWidth: 820,
        child: Form(
          key: _profileFormKey,
          autovalidateMode: AutovalidateMode.onUserInteraction,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              const SectionHeaderBanner(
                icon: Icons.gavel,
                title: 'Advocate Chamber Profile',
                subtitle:
                    'Maintain your verified public directory profile, consultation fees, chamber location, and payout IBAN.',
              ),
              const SizedBox(height: 14),

              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Text(
                        'Credentials & Practice Details',
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w800,
                          color: AppTheme.brandNavy,
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _titleCtrl,
                        maxLength: FieldConstraints.titleMax,
                        decoration: const InputDecoration(
                          labelText: 'Professional Title *',
                          hintText: 'e.g. Advocate High Court / Supreme Court',
                          counterText: '',
                        ),
                        validator: (v) => FormValidators.requiredText(
                          v,
                          label: 'Professional title',
                          min: FieldConstraints.titleMin,
                          max: FieldConstraints.titleMax,
                        ),
                      ),
                      const SizedBox(height: 10),
                      DropdownButtonFormField<String>(
                        initialValue: _barCouncil,
                        isExpanded: true,
                        decoration:
                            const InputDecoration(labelText: 'Bar Council *'),
                        items: FieldConstraints.barCouncils
                            .map((b) =>
                                DropdownMenuItem(value: b, child: Text(b)))
                            .toList(),
                        onChanged: (v) {
                          if (v != null) setState(() => _barCouncil = v);
                        },
                      ),
                      const SizedBox(height: 10),
                      TextFormField(
                        controller: _licenseCtrl,
                        maxLength: FieldConstraints.licenseMax,
                        decoration: const InputDecoration(
                          labelText: 'Bar Council License # *',
                          hintText: 'e.g. SBC-HC-2019-4412',
                          counterText: '',
                        ),
                        validator: FormValidators.barLicenseNumber,
                      ),
                      const SizedBox(height: 10),
                      Row(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Expanded(
                            child: TextFormField(
                              controller: _experienceCtrl,
                              keyboardType: TextInputType.number,
                              inputFormatters: const [
                                NumericOnlyFormatter(maxLength: 2),
                              ],
                              decoration: const InputDecoration(
                                labelText: 'Experience (Yrs) *',
                                hintText: '0–65',
                              ),
                              validator: (v) => FormValidators.integerRange(
                                v,
                                label: 'Experience',
                                min: FieldConstraints.minExperienceYears,
                                max: FieldConstraints.maxExperienceYears,
                              ),
                            ),
                          ),
                          const SizedBox(width: 10),
                          Expanded(
                            child: TextFormField(
                              controller: _feeCtrl,
                              keyboardType: TextInputType.number,
                              inputFormatters: const [
                                NumericOnlyFormatter(maxLength: 6),
                              ],
                              decoration: const InputDecoration(
                                labelText: 'Fee (PKR) *',
                                hintText: '500–250000',
                              ),
                              validator: (v) => FormValidators.amountPkr(
                                v,
                                label: 'Consultation fee',
                                min: FieldConstraints.minConsultationFee,
                                max: FieldConstraints.maxConsultationFee,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: 10),
                      DropdownButtonFormField<int>(
                        initialValue: _durationMinutes,
                        decoration: const InputDecoration(
                            labelText: 'Default Session Duration'),
                        items: const [
                          DropdownMenuItem(value: 30, child: Text('30 minutes')),
                          DropdownMenuItem(value: 45, child: Text('45 minutes')),
                          DropdownMenuItem(value: 60, child: Text('60 minutes')),
                          DropdownMenuItem(value: 90, child: Text('90 minutes')),
                        ],
                        onChanged: (v) {
                          if (v != null) setState(() => _durationMinutes = v);
                        },
                      ),
                      const SizedBox(height: 12),
                      DropdownButtonFormField<String>(
                        initialValue: _primarySpec,
                        isExpanded: true,
                        decoration: const InputDecoration(
                            labelText: 'Primary Specialization *'),
                        items: FieldConstraints.practiceSpecializations
                            .map((s) =>
                                DropdownMenuItem(value: s, child: Text(s)))
                            .toList(),
                        onChanged: (v) {
                          if (v != null) {
                            setState(() {
                              _primarySpec = v;
                              _selectedSpecs.add(v);
                            });
                          }
                        },
                      ),
                      const SizedBox(height: 10),
                      const Text(
                        'All Practice Areas (select at least one)',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: AppTheme.brandNavy,
                        ),
                      ),
                      const SizedBox(height: 6),
                      Wrap(
                        spacing: 6,
                        runSpacing: 6,
                        children: FieldConstraints.practiceSpecializations
                            .map((spec) {
                          final selected = _selectedSpecs.contains(spec);
                          return FilterChip(
                            label: Text(spec),
                            selected: selected,
                            onSelected: (val) {
                              setState(() {
                                if (val) {
                                  _selectedSpecs.add(spec);
                                } else {
                                  _selectedSpecs.remove(spec);
                                }
                              });
                            },
                          );
                        }).toList(),
                      ),
                      const SizedBox(height: 12),
                      const Text(
                        'Consultation Modes',
                        style: TextStyle(
                          fontSize: 12,
                          fontWeight: FontWeight.w700,
                          color: AppTheme.brandNavy,
                        ),
                      ),
                      Wrap(
                        spacing: 8,
                        children: [
                          FilterChip(
                            label: const Text('Video (LiveKit)'),
                            selected: _offersVideo,
                            onSelected: (v) =>
                                setState(() => _offersVideo = v),
                          ),
                          FilterChip(
                            label: const Text('In-Person Chamber'),
                            selected: _offersInPerson,
                            onSelected: (v) =>
                                setState(() => _offersInPerson = v),
                          ),
                          FilterChip(
                            label: const Text('Phone Call'),
                            selected: _offersPhone,
                            onSelected: (v) =>
                                setState(() => _offersPhone = v),
                          ),
                        ],
                      ),
                      const SizedBox(height: 12),
                      DropdownButtonFormField<String>(
                        initialValue: _city,
                        isExpanded: true,
                        decoration:
                            const InputDecoration(labelText: 'Chamber City *'),
                        items: FieldConstraints.pakistanCities
                            .map((c) =>
                                DropdownMenuItem(value: c, child: Text(c)))
                            .toList(),
                        onChanged: (v) {
                          if (v != null) setState(() => _city = v);
                        },
                      ),
                      const SizedBox(height: 10),
                      TextFormField(
                        controller: _areaCtrl,
                        maxLength: FieldConstraints.areaMax,
                        decoration: const InputDecoration(
                          labelText: 'Area / Sector (Optional)',
                          hintText: 'e.g. Clifton Block 5 / Gulberg III / F-7',
                          counterText: '',
                        ),
                      ),
                      const SizedBox(height: 10),
                      TextFormField(
                        controller: _officeAddressCtrl,
                        maxLength: FieldConstraints.addressMax,
                        decoration: const InputDecoration(
                          labelText: 'Chamber Address *',
                          hintText: 'Suite #, Plaza/Court Complex, Street',
                          counterText: '',
                        ),
                        validator: (v) => FormValidators.requiredText(
                          v,
                          label: 'Chamber address',
                          min: FieldConstraints.addressMin,
                          max: FieldConstraints.addressMax,
                        ),
                      ),
                      const SizedBox(height: 10),
                      TextFormField(
                        controller: _bioCtrl,
                        maxLines: 4,
                        maxLength: FieldConstraints.bioMax,
                        decoration: const InputDecoration(
                          labelText: 'Practice Overview / Bio *',
                          hintText:
                              'Summarize your court standing, landmark practice areas, and approach (min 20 chars)...',
                          alignLabelWithHint: true,
                        ),
                        validator: (v) => FormValidators.requiredText(
                          v,
                          label: 'Practice bio',
                          min: FieldConstraints.bioMin,
                          max: FieldConstraints.bioMax,
                        ),
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 14),

              // Payout Bank Account Card
              Card(
                child: Padding(
                  padding: const EdgeInsets.all(16),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Text(
                        'Escrow Payout Account (Optional)',
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w800,
                          color: AppTheme.brandNavy,
                        ),
                      ),
                      const SizedBox(height: 10),
                      TextFormField(
                        controller: _bankNameCtrl,
                        maxLength: 80,
                        decoration: const InputDecoration(
                          labelText: 'Bank Name',
                          hintText: 'e.g. Meezan Bank / HBL / Standard Chartered',
                          counterText: '',
                        ),
                      ),
                      const SizedBox(height: 10),
                      TextFormField(
                        controller: _bankTitleCtrl,
                        maxLength: 120,
                        decoration: const InputDecoration(
                          labelText: 'Account Title',
                          counterText: '',
                        ),
                      ),
                      const SizedBox(height: 10),
                      TextFormField(
                        controller: _bankIbanCtrl,
                        maxLength: 24,
                        textCapitalization: TextCapitalization.characters,
                        decoration: const InputDecoration(
                          labelText: 'Pakistani IBAN (24 characters)',
                          hintText: 'PK36MEZN0002110101234567',
                        ),
                        validator: FormValidators.pakistanIban,
                      ),
                    ],
                  ),
                ),
              ),
              const SizedBox(height: 16),

              ElevatedButton.icon(
                onPressed: _savingProfile ? null : _saveChamberProfile,
                icon: _savingProfile
                    ? const SizedBox(
                        width: 16,
                        height: 16,
                        child: CircularProgressIndicator(
                          strokeWidth: 2,
                          color: Colors.white,
                        ),
                      )
                    : const Icon(Icons.save_outlined, size: 17),
                label: Text(_savingProfile
                    ? 'Saving Profile...'
                    : 'Save Chamber Profile'),
                style: ElevatedButton.styleFrom(
                  backgroundColor: AppTheme.brandEmerald,
                  padding: const EdgeInsets.symmetric(vertical: 14),
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _buildAvailabilityTab() {
    if (_loadingSchedule) {
      return const Center(
        child: CircularProgressIndicator(color: AppTheme.brandEmerald),
      );
    }

    return SingleChildScrollView(
      child: ResponsivePageContainer(
        maxWidth: 820,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const SectionHeaderBanner(
              icon: Icons.schedule,
              title: 'Weekly Chamber Availability',
              subtitle:
                  'Configure your active consultation days, working hours, and court holiday / leave blocks.',
            ),
            const SizedBox(height: 14),

            Card(
              child: Padding(
                padding: const EdgeInsets.all(14),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    ...List.generate(_weeklySlots.length, (i) {
                      final slot = _weeklySlots[i];
                      final startTod = _parseTime(slot.startTime);
                      final endTod = _parseTime(slot.endTime);

                      return Padding(
                        padding: const EdgeInsets.only(bottom: 8),
                        child: Row(
                          children: [
                            Switch(
                              value: slot.isActive,
                              activeThumbColor: AppTheme.brandEmerald,
                              onChanged: (v) {
                                setState(() {
                                  _weeklySlots[i] = slot.copyWith(isActive: v);
                                });
                              },
                            ),
                            SizedBox(
                              width: 92,
                              child: Text(
                                AvailabilitySlot.dayLabel(slot.dayOfWeek),
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                  color: slot.isActive
                                      ? AppTheme.brandNavy
                                      : AppTheme.brandSlateLight,
                                ),
                              ),
                            ),
                            Expanded(
                              child: slot.isActive
                                  ? Wrap(
                                      spacing: 6,
                                      runSpacing: 6,
                                      children: [
                                        OutlinedButton(
                                          onPressed: () async {
                                            final picked = await showTimePicker(
                                              context: context,
                                              initialTime: startTod,
                                            );
                                            if (picked != null) {
                                              setState(() {
                                                _weeklySlots[i] = slot.copyWith(
                                                  startTime:
                                                      _formatTimeSql(picked),
                                                );
                                              });
                                            }
                                          },
                                          style: OutlinedButton.styleFrom(
                                            padding: const EdgeInsets.symmetric(
                                                horizontal: 10, vertical: 6),
                                          ),
                                          child: Text(startTod.format(context),
                                              style: const TextStyle(
                                                  fontSize: 12)),
                                        ),
                                        const Padding(
                                          padding: EdgeInsets.only(top: 8),
                                          child: Text('to',
                                              style: TextStyle(
                                                  fontSize: 11,
                                                  color: AppTheme.brandSlate)),
                                        ),
                                        OutlinedButton(
                                          onPressed: () async {
                                            final picked = await showTimePicker(
                                              context: context,
                                              initialTime: endTod,
                                            );
                                            if (picked != null) {
                                              setState(() {
                                                _weeklySlots[i] = slot.copyWith(
                                                  endTime:
                                                      _formatTimeSql(picked),
                                                );
                                              });
                                            }
                                          },
                                          style: OutlinedButton.styleFrom(
                                            padding: const EdgeInsets.symmetric(
                                                horizontal: 10, vertical: 6),
                                          ),
                                          child: Text(endTod.format(context),
                                              style: const TextStyle(
                                                  fontSize: 12)),
                                        ),
                                      ],
                                    )
                                  : const Text(
                                      'Unavailable',
                                      style: TextStyle(
                                        fontSize: 12,
                                        color: AppTheme.brandSlateLight,
                                      ),
                                    ),
                            ),
                          ],
                        ),
                      );
                    }),
                    const SizedBox(height: 10),
                    ElevatedButton.icon(
                      onPressed: _savingSchedule ? null : _saveSchedule,
                      icon: const Icon(Icons.save_outlined, size: 16),
                      label: Text(_savingSchedule
                          ? 'Saving Schedule...'
                          : 'Save Weekly Availability'),
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppTheme.brandEmerald,
                      ),
                    ),
                  ],
                ),
              ),
            ),
            const SizedBox(height: 16),

            Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                const Text(
                  'Scheduled Time Off',
                  style: TextStyle(
                    fontSize: 14.5,
                    fontWeight: FontWeight.w800,
                    color: AppTheme.brandNavy,
                  ),
                ),
                TextButton.icon(
                  onPressed: _openAddTimeOffDialog,
                  icon: const Icon(Icons.add, size: 16),
                  label: const Text('Add Leave'),
                ),
              ],
            ),
            if (_timeOffs.isEmpty)
              const Card(
                child: Padding(
                  padding: EdgeInsets.all(16),
                  child: Text(
                    'No upcoming time-off blocks scheduled.',
                    style: TextStyle(fontSize: 12, color: AppTheme.brandSlate),
                  ),
                ),
              )
            else
              ..._timeOffs.map(
                (t) => Card(
                  margin: const EdgeInsets.only(bottom: 8),
                  child: ListTile(
                    leading: const Icon(Icons.event_busy,
                        color: AppTheme.brandWarning),
                    title: Text(
                      t.reason,
                      style: const TextStyle(
                        fontSize: 13.5,
                        fontWeight: FontWeight.w700,
                        color: AppTheme.brandNavy,
                      ),
                    ),
                    subtitle: Text(
                      '${DateFormat('MMM d, y').format(t.startDatetime)} – ${DateFormat('MMM d, y').format(t.endDatetime)}',
                      style: const TextStyle(
                          fontSize: 11.5, color: AppTheme.brandSlate),
                    ),
                    trailing: IconButton(
                      icon: const Icon(Icons.delete_outline,
                          size: 18, color: AppTheme.brandError),
                      onPressed: () async {
                        final ok = await _api.deleteLawyerTimeOff(t.id);
                        if (ok && mounted) _loadAvailability();
                      },
                    ),
                  ),
                ),
              ),
          ],
        ),
      ),
    );
  }

  Widget _buildVerificationTab() {
    return SingleChildScrollView(
      child: ResponsivePageContainer(
        maxWidth: 720,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const SectionHeaderBanner(
              icon: Icons.verified_user_outlined,
              title: 'Bar Council Credential Verification',
              subtitle:
                  'Submit your Provincial or Pakistan Bar Council license details to earn the Verified Advocate badge on LegalEase.',
            ),
            const SizedBox(height: 14),
            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Form(
                  key: _verifyFormKey,
                  autovalidateMode: AutovalidateMode.onUserInteraction,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Text(
                        'Submit Bar Enrollment Details',
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w800,
                          color: AppTheme.brandNavy,
                        ),
                      ),
                      const SizedBox(height: 12),
                      DropdownButtonFormField<String>(
                        initialValue: _verifyBarCouncil,
                        isExpanded: true,
                        decoration: const InputDecoration(
                            labelText: 'Enrolling Bar Council *'),
                        items: FieldConstraints.barCouncils
                            .map((b) =>
                                DropdownMenuItem(value: b, child: Text(b)))
                            .toList(),
                        onChanged: (v) {
                          if (v != null) {
                            setState(() => _verifyBarCouncil = v);
                          }
                        },
                      ),
                      const SizedBox(height: 10),
                      TextFormField(
                        controller: _verifyLicenseCtrl,
                        maxLength: FieldConstraints.licenseMax,
                        decoration: const InputDecoration(
                          labelText: 'Bar License / Enrollment Number *',
                          hintText: 'e.g. SBC/HC/2020/1234',
                          prefixIcon: Icon(Icons.badge_outlined, size: 18),
                        ),
                        validator: FormValidators.barLicenseNumber,
                      ),
                      const SizedBox(height: 12),
                      ElevatedButton.icon(
                        onPressed:
                            _submittingVerify ? null : _submitVerification,
                        icon: _submittingVerify
                            ? const SizedBox(
                                width: 15,
                                height: 15,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Colors.white,
                                ),
                              )
                            : const Icon(Icons.verified_outlined, size: 17),
                        label: Text(_submittingVerify
                            ? 'Submitting...'
                            : 'Submit for Bar Verification'),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppTheme.brandEmerald,
                          padding: const EdgeInsets.symmetric(vertical: 14),
                        ),
                      ),
                    ],
                  ),
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}
