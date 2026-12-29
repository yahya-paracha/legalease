import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../../config/theme.dart';
import '../../controllers/lawyer_controller.dart';
import '../../models/lawyer.dart';
import '../../services/api_service.dart';
import '../../utils/validators.dart';
import '../../widgets/brand_widgets.dart';

class LawyersScreen extends StatefulWidget {
  final VoidCallback? onBookedAppointment;

  const LawyersScreen({super.key, this.onBookedAppointment});

  @override
  State<LawyersScreen> createState() => _LawyersScreenState();
}

class _LawyersScreenState extends State<LawyersScreen> {
  final LawyerController _controller = LawyerController();
  final TextEditingController _searchController = TextEditingController();

  bool _isLoading = true;
  List<Lawyer> _lawyers = [];
  Set<String> _bookmarkedIds = {};
  bool _savedOnly = false;
  String _selectedCity = 'All Cities';
  String _selectedSpecialty = 'All Specialties';
  String _selectedSort = 'recommended';

  final List<String> _cities = const [
    'All Cities',
    'Karachi',
    'Lahore',
    'Islamabad',
    'Rawalpindi',
    'Peshawar',
    'Quetta',
  ];

  final List<String> _specialties = const [
    'All Specialties',
    'Family Law',
    'Criminal Defense',
    'Taxation Law',
    'Property & Real Estate',
    'Corporate Law',
    'Intellectual Property',
    'Constitutional Law',
    'Cybercrime Law',
  ];

  @override
  void initState() {
    super.initState();
    _loadLawyers();
    _loadBookmarks();
  }

  Future<void> _loadBookmarks() async {
    final saved = await ApiService().fetchBookmarks();
    if (mounted) setState(() => _bookmarkedIds = saved);
  }

  Future<void> _toggleBookmark(String lawyerId) async {
    final key = 'lawyer:$lawyerId';
    final saved = await ApiService().toggleBookmark(key);
    if (!mounted || saved == null) return;
    setState(() {
      if (saved) {
        _bookmarkedIds.add(key);
      } else {
        _bookmarkedIds.remove(key);
      }
    });
  }

  @override
  void dispose() {
    _searchController.dispose();
    super.dispose();
  }

  Future<void> _loadLawyers() async {
    setState(() => _isLoading = true);
    final data = await _controller.searchLawyers(
      city: _selectedCity,
      specialization: _selectedSpecialty,
      searchQuery: _searchController.text,
      sort: _selectedSort,
    );
    if (mounted) {
      setState(() {
        _lawyers = data;
        _isLoading = false;
      });
    }
  }

  void _openLawyerProfileSheet(Lawyer lawyer) {
    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => DraggableScrollableSheet(
        expand: false,
        initialChildSize: 0.72,
        minChildSize: 0.45,
        maxChildSize: 0.92,
        builder: (_, scrollCtrl) => Padding(
          padding: const EdgeInsets.all(20),
          child: ListView(
            controller: scrollCtrl,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  CircleAvatar(
                    radius: 26,
                    backgroundColor: AppTheme.brandNavy,
                    child: Text(
                      lawyer.fullName
                          .replaceAll('Adv.', '')
                          .trim()
                          .split(' ')
                          .where((p) => p.isNotEmpty)
                          .take(2)
                          .map((p) => p[0].toUpperCase())
                          .join(),
                      style: const TextStyle(
                        color: AppTheme.brandEmerald,
                        fontWeight: FontWeight.w800,
                        fontSize: 16,
                      ),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          lawyer.fullName,
                          style: const TextStyle(
                            fontSize: 17,
                            fontWeight: FontWeight.w800,
                            color: AppTheme.brandNavy,
                          ),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          lawyer.professionalTitle,
                          style: const TextStyle(fontSize: 12.5, color: AppTheme.brandSlate),
                        ),
                        const SizedBox(height: 6),
                        StatusBadge.emerald('Verified Advocate', icon: Icons.verified),
                      ],
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 16),
              const Divider(),
              const SizedBox(height: 12),
              _detailRow('City', lawyer.city ?? 'Pakistan'),
              if (lawyer.area != null && lawyer.area!.isNotEmpty)
                _detailRow('Area', lawyer.area!),
              if (lawyer.barCouncilName != null)
                _detailRow('Bar Council', lawyer.barCouncilName!),
              if (lawyer.barLicenseNumber != null)
                _detailRow('License #', lawyer.barLicenseNumber!),
              _detailRow('Experience', '${lawyer.yearsOfExperience} Years'),
              _detailRow('Rating',
                  '${lawyer.averageRating.toStringAsFixed(1)} ★ (${lawyer.totalReviews} reviews)'),
              _detailRow('Consultation Fee',
                  'PKR ${lawyer.consultationFee.toStringAsFixed(0)} / ${lawyer.consultationDuration} min'),
              if (lawyer.officeAddress != null && lawyer.officeAddress!.isNotEmpty)
                _detailRow('Chamber Address', lawyer.officeAddress!),
              if (lawyer.bio != null && lawyer.bio!.isNotEmpty) ...[
                const SizedBox(height: 12),
                const Text(
                  'Practice Overview',
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: AppTheme.brandNavy,
                  ),
                ),
                const SizedBox(height: 4),
                Text(
                  lawyer.bio!,
                  style: const TextStyle(
                    fontSize: 12.5,
                    color: AppTheme.brandSlate,
                    height: 1.45,
                  ),
                ),
              ],
              if (lawyer.specializations.isNotEmpty) ...[
                const SizedBox(height: 14),
                const Text(
                  'Specializations',
                  style: TextStyle(
                    fontSize: 13,
                    fontWeight: FontWeight.w700,
                    color: AppTheme.brandNavy,
                  ),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 6,
                  runSpacing: 6,
                  children: lawyer.specializations.map((s) => StatusBadge.navy(s)).toList(),
                ),
              ],
              const SizedBox(height: 20),
              ElevatedButton.icon(
                onPressed: () {
                  Navigator.pop(ctx);
                  _openBookingSheet(lawyer);
                },
                icon: const Icon(Icons.calendar_month, size: 16),
                label: Text(
                    'Book Consultation (PKR ${lawyer.consultationFee.toStringAsFixed(0)})'),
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

  Widget _detailRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 8),
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.start,
        children: [
          SizedBox(
            width: 115,
            child: Text(
              label,
              style: const TextStyle(fontSize: 12, color: AppTheme.brandSlate),
            ),
          ),
          Expanded(
            child: Text(
              value,
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: AppTheme.brandNavy,
              ),
            ),
          ),
        ],
      ),
    );
  }

  void _openBookingSheet(Lawyer lawyer) {
    final role = ApiService().currentProfile?.role ?? 'citizen';
    if (role != 'citizen') {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Only Citizen accounts can book consultations with advocates.'),
          backgroundColor: AppTheme.brandWarning,
        ),
      );
      return;
    }

    final bookingFormKey = GlobalKey<FormState>();
    DateTime selectedDate = DateTime.now().add(const Duration(days: 1));
    TimeOfDay selectedTime = const TimeOfDay(hour: 11, minute: 0);
    String mode = lawyer.offersVideo ? 'video' : 'in_person';
    int durationMinutes = 60;
    bool agreed = false;
    bool submitting = false;
    bool loadingSlots = false;
    List<String> availableSlots = [];
    String? formError;

    final subjectCtrl = TextEditingController(
      text: lawyer.primarySpecialization != null
          ? '${lawyer.primarySpecialization} Consultation'
          : 'Legal Consultation',
    );
    final notesCtrl = TextEditingController();

    Future<void> fetchSlotsFor(
      DateTime date,
      int duration,
      StateSetter setSheetState,
    ) async {
      setSheetState(() => loadingSlots = true);
      final dateStr = DateFormat('yyyy-MM-dd').format(date);
      final slots = await ApiService().fetchLawyerSlots(
        lawyer.id,
        dateStr,
        durationMinutes: duration,
      );
      setSheetState(() {
        availableSlots = slots;
        loadingSlots = false;
      });
    }

    showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => Padding(
          padding: EdgeInsets.only(
            left: 20,
            right: 20,
            top: 20,
            bottom: MediaQuery.of(ctx).viewInsets.bottom + 20,
          ),
          child: SingleChildScrollView(
            child: Form(
              key: bookingFormKey,
              autovalidateMode: AutovalidateMode.onUserInteraction,
              child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    Container(
                      padding: const EdgeInsets.all(10),
                      decoration: BoxDecoration(
                        color: AppTheme.brandNavy,
                        borderRadius: BorderRadius.circular(10),
                      ),
                      child: const Icon(Icons.gavel, color: AppTheme.brandEmerald, size: 20),
                    ),
                    const SizedBox(width: 12),
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            lawyer.fullName,
                            style: const TextStyle(
                              fontSize: 16,
                              fontWeight: FontWeight.w800,
                              color: AppTheme.brandNavy,
                            ),
                          ),
                          Text(
                            '${lawyer.city ?? "Pakistan"} • PKR ${lawyer.consultationFee.toStringAsFixed(0)} / hr',
                            style: const TextStyle(fontSize: 12, color: AppTheme.brandSlate),
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 16),

                if (formError != null) ...[
                  Container(
                    padding: const EdgeInsets.all(10),
                    decoration: BoxDecoration(
                      color: AppTheme.brandErrorBg,
                      borderRadius: BorderRadius.circular(8),
                    ),
                    child: Text(
                      formError!,
                      style: const TextStyle(
                        fontSize: 12,
                        color: AppTheme.brandError,
                        fontWeight: FontWeight.w600,
                      ),
                    ),
                  ),
                  const SizedBox(height: 12),
                ],

                const Text(
                  'Consultation Mode',
                  style: TextStyle(
                      fontSize: 12, fontWeight: FontWeight.w700, color: AppTheme.brandNavy),
                ),
                const SizedBox(height: 8),
                Wrap(
                  spacing: 8,
                  runSpacing: 6,
                  children: [
                    if (lawyer.offersVideo)
                      ChoiceChip(
                        label: const Text('Video (LiveKit)'),
                        selected: mode == 'video',
                        onSelected: (_) => setSheetState(() => mode = 'video'),
                      ),
                    if (lawyer.offersInPerson)
                      ChoiceChip(
                        label: const Text('In-Person'),
                        selected: mode == 'in_person',
                        onSelected: (_) => setSheetState(() => mode = 'in_person'),
                      ),
                    if (lawyer.offersPhone)
                      ChoiceChip(
                        label: const Text('Phone'),
                        selected: mode == 'phone',
                        onSelected: (_) => setSheetState(() => mode = 'phone'),
                      ),
                  ],
                ),
                const SizedBox(height: 12),

                LayoutBuilder(
                  builder: (_, constraints) {
                    final dateBtn = OutlinedButton.icon(
                      onPressed: () async {
                        final picked = await showDatePicker(
                          context: ctx,
                          initialDate: selectedDate,
                          firstDate: DateTime.now(),
                          lastDate: DateTime.now().add(const Duration(days: 60)),
                        );
                        if (picked != null) {
                          setSheetState(() => selectedDate = picked);
                          fetchSlotsFor(picked, durationMinutes, setSheetState);
                        }
                      },
                      icon: const Icon(Icons.calendar_today, size: 15),
                      label: Text(DateFormat('MMM d, yyyy').format(selectedDate)),
                    );
                    final timeBtn = OutlinedButton.icon(
                      onPressed: () async {
                        final picked = await showTimePicker(
                          context: ctx,
                          initialTime: selectedTime,
                        );
                        if (picked != null) {
                          setSheetState(() => selectedTime = picked);
                        }
                      },
                      icon: const Icon(Icons.access_time, size: 15),
                      label: Text(selectedTime.format(ctx)),
                    );
                    if (constraints.maxWidth < 340) {
                      return Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          dateBtn,
                          const SizedBox(height: 8),
                          timeBtn,
                        ],
                      );
                    }
                    return Row(
                      children: [
                        Expanded(child: dateBtn),
                        const SizedBox(width: 10),
                        Expanded(child: timeBtn),
                      ],
                    );
                  },
                ),
                const SizedBox(height: 12),

                if (loadingSlots)
                  const Padding(
                    padding: EdgeInsets.only(bottom: 10),
                    child: LinearProgressIndicator(
                      color: AppTheme.brandEmerald,
                      minHeight: 3,
                    ),
                  )
                else if (availableSlots.isNotEmpty) ...[
                  const Text(
                    'Available Chamber Slots',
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
                    children: availableSlots.take(8).map((slotStr) {
                      final parts = slotStr.split(':');
                      final h = int.tryParse(parts.isNotEmpty ? parts[0] : '') ?? 11;
                      final m = int.tryParse(parts.length > 1 ? parts[1] : '') ?? 0;
                      final isSelected = selectedTime.hour == h && selectedTime.minute == m;
                      return ChoiceChip(
                        label: Text(slotStr.length >= 5 ? slotStr.substring(0, 5) : slotStr),
                        selected: isSelected,
                        onSelected: (_) => setSheetState(
                          () => selectedTime = TimeOfDay(hour: h, minute: m),
                        ),
                      );
                    }).toList(),
                  ),
                  const SizedBox(height: 12),
                ],

                TextFormField(
                  controller: subjectCtrl,
                  maxLength: FieldConstraints.subjectMax,
                  decoration: const InputDecoration(
                    labelText: 'Legal Matter Subject *',
                    hintText: 'e.g. Property inheritance consultation (5–140 chars)',
                  ),
                  validator: (v) => FormValidators.requiredText(
                    v,
                    label: 'Consultation subject',
                    min: FieldConstraints.subjectMin,
                    max: FieldConstraints.subjectMax,
                  ),
                ),
                const SizedBox(height: 10),
                TextFormField(
                  controller: notesCtrl,
                  maxLines: 3,
                  maxLength: FieldConstraints.notesMax,
                  decoration: const InputDecoration(
                    labelText: 'Case Summary / Notes (Optional)',
                    hintText: 'Briefly describe your case or questions...',
                  ),
                  validator: (v) => FormValidators.optionalText(
                    v,
                    label: 'Case notes',
                    max: FieldConstraints.notesMax,
                  ),
                ),
                const SizedBox(height: 10),

                DropdownButtonFormField<int>(
                  initialValue: durationMinutes,
                  decoration: const InputDecoration(labelText: 'Duration'),
                  items: const [
                    DropdownMenuItem(value: 60, child: Text('60 minutes (Standard)')),
                    DropdownMenuItem(value: 90, child: Text('90 minutes')),
                    DropdownMenuItem(value: 120, child: Text('120 minutes')),
                  ],
                  onChanged: (v) {
                    if (v != null) setSheetState(() => durationMinutes = v);
                  },
                ),
                const SizedBox(height: 10),

                CheckboxListTile(
                  value: agreed,
                  onChanged: (v) => setSheetState(() => agreed = v ?? false),
                  contentPadding: EdgeInsets.zero,
                  activeColor: AppTheme.brandEmerald,
                  controlAffinity: ListTileControlAffinity.leading,
                  title: const Text(
                    'I accept the LegalEase Consultation Booking Agreement (v1.0) & escrow cancellation policy.',
                    style: TextStyle(fontSize: 11.5, color: AppTheme.brandNavy, height: 1.3),
                  ),
                ),
                const SizedBox(height: 12),

                ElevatedButton(
                  onPressed: submitting
                      ? null
                      : () async {
                          if (!bookingFormKey.currentState!.validate()) return;
                          if (!agreed) {
                            setSheetState(() => formError =
                                'Please accept the Consultation Booking Agreement first.');
                            return;
                          }

                          final scheduledDt = DateTime(
                            selectedDate.year,
                            selectedDate.month,
                            selectedDate.day,
                            selectedTime.hour,
                            selectedTime.minute,
                          );
                          if (scheduledDt.isBefore(DateTime.now())) {
                            setSheetState(() => formError =
                                'Please choose a future date and time for your consultation.');
                            return;
                          }

                          setSheetState(() {
                            submitting = true;
                            formError = null;
                          });

                          final res = await _controller.bookConsultation(
                            lawyerId: lawyer.id,
                            scheduledAt: scheduledDt,
                            consultationType: mode,
                            subject: subjectCtrl.text.trim(),
                            legalCategory:
                                lawyer.primarySpecialization ?? 'General Consultation',
                            durationMinutes: durationMinutes,
                            notes: notesCtrl.text.trim(),
                          );

                          if (!ctx.mounted) return;
                          if (res.ok) {
                            Navigator.pop(ctx);
                            if (mounted) {
                              ScaffoldMessenger.of(context).showSnackBar(
                                SnackBar(
                                  content: Text(
                                      res.message ?? 'Consultation requested successfully!'),
                                  backgroundColor: AppTheme.brandEmerald,
                                ),
                              );
                            }
                            widget.onBookedAppointment?.call();
                          } else {
                            setSheetState(() {
                              submitting = false;
                              formError = res.error ?? 'Unable to complete booking.';
                            });
                          }
                        },
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.brandEmerald,
                    padding: const EdgeInsets.symmetric(vertical: 14),
                  ),
                  child: submitting
                      ? const SizedBox(
                          width: 18,
                          height: 18,
                          child: CircularProgressIndicator(
                              strokeWidth: 2, color: Colors.white),
                        )
                      : Text(
                          mode == 'in_person'
                              ? 'Confirm In-Person Booking'
                              : 'Confirm Booking (PKR ${lawyer.consultationFee.toStringAsFixed(0)})',
                        ),
                ),
              ],
            ),
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final hPad = ResponsivePageContainer.horizontalPaddingForWidth(
      MediaQuery.sizeOf(context).width,
    );

    return Column(
      children: [
        // Responsive Search & Filters Header
        Container(
          width: double.infinity,
          color: Colors.white,
          padding: EdgeInsets.fromLTRB(hPad, 12, hPad, 10),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 920),
              child: Column(
                children: [
                  Row(
                    children: [
                      Expanded(
                        child: TextField(
                          controller: _searchController,
                          textInputAction: TextInputAction.search,
                          onSubmitted: (_) => _loadLawyers(),
                          decoration: InputDecoration(
                            hintText: 'Search advocate, specialization, city...',
                            prefixIcon: const Icon(Icons.search,
                                size: 19, color: AppTheme.brandSlate),
                            suffixIcon: _searchController.text.isNotEmpty
                                ? IconButton(
                                    icon: const Icon(Icons.close, size: 16),
                                    onPressed: () {
                                      _searchController.clear();
                                      _loadLawyers();
                                    },
                                  )
                                : null,
                            contentPadding:
                                const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                          ),
                        ),
                      ),
                      const SizedBox(width: 8),
                      ElevatedButton(
                        onPressed: _loadLawyers,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppTheme.brandNavy,
                          padding:
                              const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
                        ),
                        child: const Text('Find'),
                      ),
                    ],
                  ),
                  const SizedBox(height: 10),
                  LayoutBuilder(
                    builder: (_, constraints) {
                      final cityDropdown = DropdownButtonFormField<String>(
                        initialValue: _selectedCity,
                        isExpanded: true,
                        decoration: const InputDecoration(
                          contentPadding:
                              EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                        ),
                        items: _cities
                            .map((c) => DropdownMenuItem(
                                value: c,
                                child: Text(c,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(fontSize: 12))))
                            .toList(),
                        onChanged: (v) {
                          if (v != null) {
                            setState(() => _selectedCity = v);
                            _loadLawyers();
                          }
                        },
                      );

                      final specialtyDropdown = DropdownButtonFormField<String>(
                        initialValue: _selectedSpecialty,
                        isExpanded: true,
                        decoration: const InputDecoration(
                          contentPadding:
                              EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                        ),
                        items: _specialties
                            .map((s) => DropdownMenuItem(
                                value: s,
                                child: Text(s,
                                    overflow: TextOverflow.ellipsis,
                                    style: const TextStyle(fontSize: 12))))
                            .toList(),
                        onChanged: (v) {
                          if (v != null) {
                            setState(() => _selectedSpecialty = v);
                            _loadLawyers();
                          }
                        },
                      );

                      final sortBtn = PopupMenuButton<String>(
                        tooltip: 'Sort Advocates',
                        icon: const Icon(Icons.sort, color: AppTheme.brandNavy),
                        onSelected: (v) {
                          setState(() => _selectedSort = v);
                          _loadLawyers();
                        },
                        itemBuilder: (_) => const [
                          PopupMenuItem(
                              value: 'recommended', child: Text('Recommended')),
                          PopupMenuItem(
                              value: 'highest_rated', child: Text('Highest Rated')),
                          PopupMenuItem(
                              value: 'experience', child: Text('Most Experienced')),
                          PopupMenuItem(value: 'fee_low', child: Text('Lowest Fee')),
                        ],
                      );

                      if (constraints.maxWidth < 460) {
                        return Column(
                          children: [
                            Row(
                              children: [
                                Expanded(child: cityDropdown),
                                const SizedBox(width: 4),
                                sortBtn,
                              ],
                            ),
                            const SizedBox(height: 8),
                            specialtyDropdown,
                          ],
                        );
                      }

                      return Row(
                        children: [
                          Expanded(child: cityDropdown),
                          const SizedBox(width: 8),
                          Expanded(child: specialtyDropdown),
                          const SizedBox(width: 4),
                          sortBtn,
                        ],
                      );
                    },
                  ),
                  const SizedBox(height: 8),
                  Align(
                    alignment: Alignment.centerLeft,
                    child: FilterChip(
                      avatar: Icon(
                        _savedOnly ? Icons.bookmark : Icons.bookmark_border,
                        size: 15,
                        color: _savedOnly
                            ? AppTheme.brandEmerald
                            : AppTheme.brandSlate,
                      ),
                      label: Text('Saved Advocates (${_bookmarkedIds.length})'),
                      selected: _savedOnly,
                      onSelected: (v) => setState(() => _savedOnly = v),
                    ),
                  ),
                ],
              ),
            ),
          ),
        ),
        const Divider(),

        Expanded(
          child: _isLoading
              ? const Center(
                  child: CircularProgressIndicator(color: AppTheme.brandEmerald),
                )
              : () {
                  final visible = _savedOnly
                      ? _lawyers
                          .where((l) => _bookmarkedIds.contains('lawyer:${l.id}'))
                          .toList()
                      : _lawyers;
                  if (visible.isEmpty) {
                    return EmptyStateView(
                      icon: Icons.gavel_outlined,
                      title: _savedOnly
                          ? 'No Saved Advocates Yet'
                          : 'No Verified Advocates Found',
                      subtitle: _savedOnly
                          ? 'Tap the bookmark icon on any advocate card to save them for quick access.'
                          : 'Try clearing filters or searching another city or specialization.',
                      actionLabel: 'Reset Filters',
                      onAction: () {
                        _searchController.clear();
                        setState(() {
                          _selectedCity = 'All Cities';
                          _selectedSpecialty = 'All Specialties';
                          _savedOnly = false;
                        });
                        _loadLawyers();
                      },
                    );
                  }
                  return RefreshIndicator(
                    onRefresh: _loadLawyers,
                    color: AppTheme.brandEmerald,
                    child: Center(
                      child: ConstrainedBox(
                        constraints: const BoxConstraints(maxWidth: 920),
                        child: ListView.builder(
                          padding: EdgeInsets.all(hPad),
                          itemCount: visible.length,
                          itemBuilder: (_, i) => _buildLawyerCard(visible[i]),
                        ),
                      ),
                    ),
                  );
                }(),
        ),
      ],
    );
  }

  Widget _buildLawyerCard(Lawyer lawyer) {
    final initials = lawyer.fullName
        .replaceAll('Adv.', '')
        .trim()
        .split(' ')
        .where((p) => p.isNotEmpty)
        .take(2)
        .map((p) => p[0].toUpperCase())
        .join();

    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: InkWell(
        onTap: () => _openLawyerProfileSheet(lawyer),
        borderRadius: BorderRadius.circular(14),
        child: Padding(
          padding: const EdgeInsets.all(15),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Row(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  CircleAvatar(
                    radius: 23,
                    backgroundColor: AppTheme.brandNavy,
                    child: Text(
                      initials.isEmpty ? 'A' : initials,
                      style: const TextStyle(
                        color: AppTheme.brandEmerald,
                        fontWeight: FontWeight.w800,
                        fontSize: 15,
                      ),
                    ),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Wrap(
                          spacing: 6,
                          runSpacing: 4,
                          crossAxisAlignment: WrapCrossAlignment.center,
                          children: [
                            Text(
                              lawyer.fullName,
                              style: const TextStyle(
                                fontSize: 15,
                                fontWeight: FontWeight.w800,
                                color: AppTheme.brandNavy,
                              ),
                            ),
                            StatusBadge.emerald('Verified', icon: Icons.verified),
                          ],
                        ),
                        const SizedBox(height: 2),
                        Text(
                          lawyer.professionalTitle,
                          style:
                              const TextStyle(fontSize: 12, color: AppTheme.brandSlate),
                        ),
                        const SizedBox(height: 5),
                        Wrap(
                          spacing: 10,
                          runSpacing: 4,
                          children: [
                            Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(Icons.star, size: 13, color: Colors.amber),
                                const SizedBox(width: 3),
                                Text(
                                  '${lawyer.averageRating.toStringAsFixed(1)} (${lawyer.totalReviews})',
                                  style: const TextStyle(
                                    fontSize: 11.5,
                                    fontWeight: FontWeight.w700,
                                    color: AppTheme.brandNavy,
                                  ),
                                ),
                              ],
                            ),
                            Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(Icons.location_on_outlined,
                                    size: 13, color: AppTheme.brandSlate),
                                const SizedBox(width: 2),
                                Text(
                                  lawyer.city ?? 'Pakistan',
                                  style: const TextStyle(
                                      fontSize: 11.5, color: AppTheme.brandSlate),
                                ),
                              ],
                            ),
                            Row(
                              mainAxisSize: MainAxisSize.min,
                              children: [
                                const Icon(Icons.work_outline,
                                    size: 13, color: AppTheme.brandSlate),
                                const SizedBox(width: 3),
                                Text(
                                  '${lawyer.yearsOfExperience}y exp',
                                  style: const TextStyle(
                                      fontSize: 11.5, color: AppTheme.brandSlate),
                                ),
                              ],
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    icon: Icon(
                      _bookmarkedIds.contains('lawyer:${lawyer.id}')
                          ? Icons.bookmark
                          : Icons.bookmark_border,
                      color: _bookmarkedIds.contains('lawyer:${lawyer.id}')
                          ? AppTheme.brandEmerald
                          : AppTheme.brandSlate,
                      size: 21,
                    ),
                    tooltip: 'Save Advocate',
                    onPressed: () => _toggleBookmark(lawyer.id),
                  ),
                ],
              ),
              if (lawyer.bio != null && lawyer.bio!.isNotEmpty) ...[
                const SizedBox(height: 10),
                Text(
                  lawyer.bio!,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 12,
                    color: AppTheme.brandSlate,
                    height: 1.4,
                  ),
                ),
              ],
              if (lawyer.specializations.isNotEmpty) ...[
                const SizedBox(height: 10),
                Wrap(
                  spacing: 6,
                  runSpacing: 5,
                  children: lawyer.specializations
                      .take(3)
                      .map((s) => StatusBadge.navy(s))
                      .toList(),
                ),
              ],
              const SizedBox(height: 12),
              const Divider(),
              const SizedBox(height: 10),
              Wrap(
                spacing: 12,
                runSpacing: 10,
                alignment: WrapAlignment.spaceBetween,
                crossAxisAlignment: WrapCrossAlignment.center,
                children: [
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      const Text(
                        'Consultation Fee',
                        style: TextStyle(fontSize: 10, color: AppTheme.brandSlate),
                      ),
                      Text(
                        'PKR ${lawyer.consultationFee.toStringAsFixed(0)}',
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.w800,
                          color: AppTheme.brandNavy,
                        ),
                      ),
                    ],
                  ),
                  Row(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      OutlinedButton(
                        onPressed: () => _openLawyerProfileSheet(lawyer),
                        style: OutlinedButton.styleFrom(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 12, vertical: 9),
                        ),
                        child: const Text('Profile'),
                      ),
                      const SizedBox(width: 8),
                      ElevatedButton.icon(
                        onPressed: () => _openBookingSheet(lawyer),
                        icon: const Icon(Icons.calendar_month, size: 15),
                        label: const Text('Book'),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppTheme.brandEmerald,
                          padding: const EdgeInsets.symmetric(
                              horizontal: 14, vertical: 10),
                        ),
                      ),
                    ],
                  ),
                ],
              ),
            ],
          ),
        ),
      ),
    );
  }
}
