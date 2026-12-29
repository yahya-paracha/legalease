import 'dart:async';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import 'package:url_launcher/url_launcher.dart';
import '../../config/theme.dart';
import '../../controllers/appointment_controller.dart';
import '../../models/appointment.dart';
import '../../services/api_service.dart';
import '../../services/realtime_sync_service.dart';
import '../../utils/validators.dart';
import '../../widgets/brand_widgets.dart';

class AppointmentsScreen extends StatefulWidget {
  const AppointmentsScreen({super.key});

  @override
  State<AppointmentsScreen> createState() => _AppointmentsScreenState();
}

class _AppointmentsScreenState extends State<AppointmentsScreen> {
  final AppointmentController _controller = AppointmentController();
  final ApiService _api = ApiService();
  StreamSubscription<void>? _realtimeSub;
  bool _isLoading = true;
  String? _busyId;
  String _modeFilter = 'all';
  List<Appointment> _appointments = [];

  @override
  void initState() {
    super.initState();
    _loadAppointments();
    _realtimeSub = RealtimeSyncService.instance.onDataChanged.listen((_) {
      _loadAppointments(silent: true);
    });
  }

  @override
  void dispose() {
    _realtimeSub?.cancel();
    super.dispose();
  }

  Future<void> _loadAppointments({bool silent = false}) async {
    if (!silent) setState(() => _isLoading = true);
    final data = await _controller.loadAppointments();
    if (mounted) {
      setState(() {
        _appointments = data;
        _isLoading = false;
      });
    }
  }

  Future<void> _launchExternalUrl(String rawUrl) async {
    final uri = Uri.tryParse(rawUrl);
    if (uri == null) return;
    final launched = await launchUrl(uri, mode: LaunchMode.externalApplication);
    if (!launched && mounted) {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text('Could not open $rawUrl'),
          backgroundColor: AppTheme.brandError,
        ),
      );
    }
  }

  Future<void> _handlePayEscrow(Appointment appt) async {
    setState(() => _busyId = appt.id);
    final res = await _controller.payEscrow(appt.id);
    if (!mounted) return;
    setState(() => _busyId = null);

    if (res.ok) {
      final checkoutUrl = res.data?['checkoutUrl']?.toString();
      if (checkoutUrl != null && checkoutUrl.isNotEmpty) {
        await _launchExternalUrl(checkoutUrl);
      } else {
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(
            content: Text(res.message ?? 'Payment completed!'),
            backgroundColor: AppTheme.brandEmerald,
          ),
        );
      }
      _loadAppointments();
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(res.error ?? 'Unable to start payment'),
          backgroundColor: AppTheme.brandError,
        ),
      );
    }
  }

  Future<void> _handleJoinVideo(Appointment appt) async {
    setState(() => _busyId = appt.id);
    final res = await _controller.fetchVideoRoom(appt.id);
    if (!mounted) return;
    setState(() => _busyId = null);

    if (res.ok && res.data?['joinUrl'] != null) {
      await _launchExternalUrl(res.data!['joinUrl'].toString());
    } else {
      ScaffoldMessenger.of(context).showSnackBar(
        SnackBar(
          content: Text(res.error ?? 'Video chamber is not available yet.'),
          backgroundColor: AppTheme.brandWarning,
        ),
      );
    }
  }

  Future<void> _handleStatusChange(Appointment appt, String newStatus) async {
    setState(() => _busyId = appt.id);
    final res = await _controller.updateStatus(appt.id, newStatus);
    if (!mounted) return;
    setState(() => _busyId = null);

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(res.ok
            ? (res.message ?? 'Appointment updated.')
            : (res.error ?? 'Could not update appointment.')),
        backgroundColor: res.ok ? AppTheme.brandEmerald : AppTheme.brandError,
      ),
    );
    if (res.ok) _loadAppointments();
  }

  Future<void> _openMessagesSheet(Appointment appt) async {
    final msgCtrl = TextEditingController();
    List<AppointmentMessageItem> messages =
        await _api.fetchAppointmentMessages(appt.id);
    bool sending = false;
    if (!mounted) return;

    await showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => Padding(
          padding: EdgeInsets.only(
            left: 16,
            right: 16,
            top: 16,
            bottom: MediaQuery.of(ctx).viewInsets.bottom + 16,
          ),
          child: SizedBox(
            height: MediaQuery.sizeOf(ctx).height * 0.65,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                Row(
                  children: [
                    const Icon(Icons.forum_outlined,
                        color: AppTheme.brandEmerald, size: 20),
                    const SizedBox(width: 8),
                    Expanded(
                      child: Text(
                        appt.subject,
                        maxLines: 1,
                        overflow: TextOverflow.ellipsis,
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w800,
                          color: AppTheme.brandNavy,
                        ),
                      ),
                    ),
                    IconButton(
                      icon: const Icon(Icons.refresh, size: 18),
                      onPressed: () async {
                        final fresh = await _api.fetchAppointmentMessages(appt.id);
                        setSheetState(() => messages = fresh);
                      },
                    ),
                  ],
                ),
                const Divider(),
                Expanded(
                  child: messages.isEmpty
                      ? const Center(
                          child: Text(
                            'No messages yet. Start communicating securely with your consultation participant.',
                            textAlign: TextAlign.center,
                            style: TextStyle(fontSize: 12, color: AppTheme.brandSlate),
                          ),
                        )
                      : ListView.builder(
                          padding: const EdgeInsets.symmetric(vertical: 8),
                          itemCount: messages.length,
                          itemBuilder: (_, i) {
                            final m = messages[i];
                            final isMe = m.senderId == _api.currentProfile?.id;
                            return Align(
                              alignment: isMe
                                  ? Alignment.centerRight
                                  : Alignment.centerLeft,
                              child: Container(
                                margin: const EdgeInsets.only(bottom: 8),
                                padding: const EdgeInsets.all(10),
                                constraints: BoxConstraints(
                                  maxWidth: MediaQuery.sizeOf(ctx).width * 0.72,
                                ),
                                decoration: BoxDecoration(
                                  color: isMe
                                      ? AppTheme.brandNavy
                                      : AppTheme.brandBackground,
                                  borderRadius: BorderRadius.circular(12),
                                  border: isMe
                                      ? null
                                      : Border.all(color: AppTheme.brandBorder),
                                ),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      m.senderName,
                                      style: TextStyle(
                                        fontSize: 10,
                                        fontWeight: FontWeight.w700,
                                        color: isMe
                                            ? AppTheme.brandEmerald
                                            : AppTheme.brandSlate,
                                      ),
                                    ),
                                    const SizedBox(height: 3),
                                    Text(
                                      m.message,
                                      style: TextStyle(
                                        fontSize: 12.5,
                                        color: isMe
                                            ? Colors.white
                                            : AppTheme.brandNavy,
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            );
                          },
                        ),
                ),
                const SizedBox(height: 8),
                Row(
                  children: [
                    Expanded(
                      child: TextField(
                        controller: msgCtrl,
                        maxLength: FieldConstraints.messageMax,
                        decoration: const InputDecoration(
                          hintText: 'Write a consultation message...',
                          counterText: '',
                          contentPadding:
                              EdgeInsets.symmetric(horizontal: 12, vertical: 10),
                        ),
                      ),
                    ),
                    const SizedBox(width: 8),
                    ElevatedButton(
                      onPressed: sending
                          ? null
                          : () async {
                              if (msgCtrl.text.trim().isEmpty) return;
                              setSheetState(() => sending = true);
                              final res = await _api.sendAppointmentMessage(
                                appointmentId: appt.id,
                                message: msgCtrl.text.trim(),
                              );
                              if (res.ok) {
                                msgCtrl.clear();
                                final fresh =
                                    await _api.fetchAppointmentMessages(appt.id);
                                setSheetState(() {
                                  messages = fresh;
                                  sending = false;
                                });
                              } else {
                                setSheetState(() => sending = false);
                              }
                            },
                      style: ElevatedButton.styleFrom(
                        backgroundColor: AppTheme.brandEmerald,
                        padding: const EdgeInsets.symmetric(
                            horizontal: 14, vertical: 12),
                      ),
                      child: sending
                          ? const SizedBox(
                              width: 15,
                              height: 15,
                              child: CircularProgressIndicator(
                                  strokeWidth: 2, color: Colors.white),
                            )
                          : const Icon(Icons.send, size: 17),
                    ),
                  ],
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Future<void> _openReviewDialog(Appointment appt) async {
    int rating = 5;
    final commentCtrl = TextEditingController();
    bool submitting = false;

    await showDialog(
      context: context,
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setDialogState) => AlertDialog(
          backgroundColor: Colors.white,
          shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(16)),
          title: const Text(
            'Rate Your Consultation',
            style: TextStyle(
              fontSize: 16,
              fontWeight: FontWeight.w800,
              color: AppTheme.brandNavy,
            ),
          ),
          content: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              Text(
                appt.lawyerName ?? 'Advocate',
                style: const TextStyle(fontSize: 13, color: AppTheme.brandSlate),
              ),
              const SizedBox(height: 12),
              Row(
                mainAxisAlignment: MainAxisAlignment.center,
                children: List.generate(5, (idx) {
                  final star = idx + 1;
                  return IconButton(
                    onPressed: () => setDialogState(() => rating = star),
                    icon: Icon(
                      star <= rating ? Icons.star : Icons.star_border,
                      color: Colors.amber,
                      size: 30,
                    ),
                  );
                }),
              ),
              const SizedBox(height: 8),
              TextField(
                controller: commentCtrl,
                maxLines: 3,
                maxLength: FieldConstraints.reviewCommentMax,
                decoration: const InputDecoration(
                  labelText: 'Feedback (Optional)',
                  hintText: 'Share your experience with this advocate...',
                ),
              ),
            ],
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
                      setDialogState(() => submitting = true);
                      final res = await _api.submitReview(
                        appointmentId: appt.id,
                        rating: rating,
                        comment: commentCtrl.text.trim(),
                      );
                      if (!ctx.mounted) return;
                      Navigator.pop(ctx);
                      if (mounted) {
                        ScaffoldMessenger.of(context).showSnackBar(
                          SnackBar(
                            content: Text(res.ok
                                ? (res.message ?? 'Review submitted!')
                                : (res.error ?? 'Could not submit review.')),
                            backgroundColor: res.ok
                                ? AppTheme.brandEmerald
                                : AppTheme.brandError,
                          ),
                        );
                      }
                    },
              style: ElevatedButton.styleFrom(backgroundColor: AppTheme.brandEmerald),
              child: Text(submitting ? 'Submitting...' : 'Submit Review'),
            ),
          ],
        ),
      ),
    );
  }

  Future<void> _openCaseNotesSheet(Appointment appt) async {
    final notesCtrl = TextEditingController(text: appt.notes ?? '');
    final formKey = GlobalKey<FormState>();
    bool saving = false;

    await showModalBottomSheet(
      context: context,
      isScrollControlled: true,
      backgroundColor: Colors.white,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(20)),
      ),
      builder: (ctx) => StatefulBuilder(
        builder: (ctx, setSheetState) => Padding(
          padding: EdgeInsets.only(
            left: 18,
            right: 18,
            top: 18,
            bottom: MediaQuery.of(ctx).viewInsets.bottom + 18,
          ),
          child: Form(
            key: formKey,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Row(
                  children: [
                    Icon(Icons.note_alt_outlined,
                        color: AppTheme.brandEmerald, size: 20),
                    SizedBox(width: 8),
                    Text(
                      'Private Advocate Case Notes',
                      style: TextStyle(
                        fontSize: 15,
                        fontWeight: FontWeight.w800,
                        color: AppTheme.brandNavy,
                      ),
                    ),
                  ],
                ),
                const SizedBox(height: 6),
                Text(
                  '${appt.citizenName ?? "Client"} • ${appt.subject}',
                  style: const TextStyle(
                      fontSize: 12, color: AppTheme.brandSlate),
                ),
                const SizedBox(height: 12),
                TextFormField(
                  controller: notesCtrl,
                  maxLines: 5,
                  maxLength: FieldConstraints.descriptionMax,
                  decoration: const InputDecoration(
                    labelText: 'Private Case Notes (visible only to you)',
                    hintText:
                        'Record key statutory references, next hearing dates, or evidence checklist...',
                    alignLabelWithHint: true,
                  ),
                  validator: (v) => FormValidators.optionalText(
                    v,
                    label: 'Case notes',
                    max: FieldConstraints.descriptionMax,
                  ),
                ),
                const SizedBox(height: 12),
                ElevatedButton.icon(
                  onPressed: saving
                      ? null
                      : () async {
                          if (!formKey.currentState!.validate()) return;
                          setSheetState(() => saving = true);
                          final res = await _api.saveAppointmentNotes(
                            appointmentId: appt.id,
                            lawyerNotes: notesCtrl.text.trim(),
                          );
                          if (!ctx.mounted) return;
                          Navigator.pop(ctx);
                          if (mounted) {
                            ScaffoldMessenger.of(context).showSnackBar(
                              SnackBar(
                                content: Text(res.ok
                                    ? (res.message ?? 'Case notes saved.')
                                    : (res.error ?? 'Could not save notes.')),
                                backgroundColor: res.ok
                                    ? AppTheme.brandEmerald
                                    : AppTheme.brandError,
                              ),
                            );
                          }
                        },
                  icon: const Icon(Icons.save_outlined, size: 16),
                  label: Text(saving ? 'Saving...' : 'Save Private Notes'),
                  style: ElevatedButton.styleFrom(
                    backgroundColor: AppTheme.brandEmerald,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final modeFiltered = _modeFilter == 'all'
        ? _appointments
        : _appointments
            .where((a) => a.consultationType == _modeFilter)
            .toList();
    final upcoming = modeFiltered
        .where((a) => a.status == 'pending' || a.status == 'confirmed')
        .toList();
    final past = modeFiltered
        .where((a) =>
            a.status == 'completed' ||
            a.status == 'cancelled' ||
            a.status == 'rejected')
        .toList();

    return DefaultTabController(
      length: 2,
      child: Column(
        children: [
          Container(
            color: Colors.white,
            child: TabBar(
              indicatorColor: AppTheme.brandEmerald,
              indicatorWeight: 3,
              labelColor: AppTheme.brandNavy,
              unselectedLabelColor: AppTheme.brandSlate,
              labelStyle: const TextStyle(fontWeight: FontWeight.w700, fontSize: 13),
              tabs: [
                Tab(text: 'Upcoming (${upcoming.length})'),
                Tab(text: 'History (${past.length})'),
              ],
            ),
          ),
          const Divider(),
          Container(
            width: double.infinity,
            color: Colors.white,
            padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 8),
            child: SingleChildScrollView(
              scrollDirection: Axis.horizontal,
              child: Row(
                children: [
                  ChoiceChip(
                    label: const Text('All Modes'),
                    selected: _modeFilter == 'all',
                    onSelected: (_) => setState(() => _modeFilter = 'all'),
                  ),
                  const SizedBox(width: 6),
                  ChoiceChip(
                    label: const Text('Video'),
                    selected: _modeFilter == 'video',
                    onSelected: (_) => setState(() => _modeFilter = 'video'),
                  ),
                  const SizedBox(width: 6),
                  ChoiceChip(
                    label: const Text('In-Person'),
                    selected: _modeFilter == 'in_person',
                    onSelected: (_) =>
                        setState(() => _modeFilter = 'in_person'),
                  ),
                  const SizedBox(width: 6),
                  ChoiceChip(
                    label: const Text('Phone'),
                    selected: _modeFilter == 'phone',
                    onSelected: (_) => setState(() => _modeFilter = 'phone'),
                  ),
                ],
              ),
            ),
          ),
          const Divider(),
          Expanded(
            child: _isLoading
                ? const Center(
                    child: CircularProgressIndicator(color: AppTheme.brandEmerald),
                  )
                : TabBarView(
                    children: [
                      _buildList(upcoming, isUpcoming: true),
                      _buildList(past, isUpcoming: false),
                    ],
                  ),
          ),
        ],
      ),
    );
  }

  Widget _buildList(List<Appointment> list, {required bool isUpcoming}) {
    if (list.isEmpty) {
      return EmptyStateView(
        icon: isUpcoming ? Icons.calendar_month_outlined : Icons.history,
        title: isUpcoming ? 'No Upcoming Consultations' : 'No Past Consultations',
        subtitle: isUpcoming
            ? 'Book a verified Pakistani advocate from the Lawyers tab to schedule your consultation.'
            : 'Completed or cancelled consultations will appear here for your records.',
        actionLabel: 'Refresh',
        onAction: _loadAppointments,
      );
    }

    final hPad = ResponsivePageContainer.horizontalPaddingForWidth(
      MediaQuery.sizeOf(context).width,
    );

    return RefreshIndicator(
      onRefresh: _loadAppointments,
      color: AppTheme.brandEmerald,
      child: Center(
        child: ConstrainedBox(
          constraints: const BoxConstraints(maxWidth: 860),
          child: ListView.builder(
            padding: EdgeInsets.all(hPad),
            itemCount: list.length,
            itemBuilder: (_, i) => _buildAppointmentCard(list[i]),
          ),
        ),
      ),
    );
  }

  Widget _buildAppointmentCard(Appointment appt) {
    final role = ApiService().currentProfile?.role ?? 'citizen';
    final isLawyer = role == 'lawyer';
    final isCitizen = role == 'citizen';
    final isBusy = _busyId == appt.id;
    final formattedDate =
        DateFormat('EEE, MMM d, yyyy • h:mm a').format(appt.scheduledAt);
    final isPaid = appt.paymentStatus == 'paid' || appt.paymentStatus == 'waived';

    StatusBadge statusBadge;
    switch (appt.status) {
      case 'confirmed':
        statusBadge = StatusBadge.emerald('CONFIRMED');
        break;
      case 'completed':
        statusBadge = StatusBadge.navy('COMPLETED');
        break;
      case 'cancelled':
      case 'rejected':
        statusBadge = StatusBadge.error(appt.status.toUpperCase());
        break;
      default:
        statusBadge = StatusBadge.warning('PENDING');
    }

    return Card(
      margin: const EdgeInsets.only(bottom: 12),
      child: Padding(
        padding: const EdgeInsets.all(15),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        isLawyer
                            ? (appt.citizenName ?? 'Citizen Client')
                            : (appt.lawyerName ?? 'Consulting Advocate'),
                        style: const TextStyle(
                          fontSize: 15,
                          fontWeight: FontWeight.w800,
                          color: AppTheme.brandNavy,
                        ),
                      ),
                      const SizedBox(height: 2),
                      Text(
                        appt.subject,
                        style: const TextStyle(fontSize: 12, color: AppTheme.brandSlate),
                      ),
                    ],
                  ),
                ),
                const SizedBox(width: 8),
                statusBadge,
              ],
            ),
            const SizedBox(height: 10),
            Row(
              children: [
                const Icon(Icons.access_time, size: 14, color: AppTheme.brandSlate),
                const SizedBox(width: 6),
                Expanded(
                  child: Text(
                    formattedDate,
                    style: const TextStyle(fontSize: 12, color: AppTheme.brandSlate),
                  ),
                ),
              ],
            ),
            const SizedBox(height: 6),
            Wrap(
              spacing: 12,
              runSpacing: 6,
              alignment: WrapAlignment.spaceBetween,
              crossAxisAlignment: WrapCrossAlignment.center,
              children: [
                Row(
                  mainAxisSize: MainAxisSize.min,
                  children: [
                    Icon(
                      appt.consultationType == 'video'
                          ? Icons.videocam_outlined
                          : appt.consultationType == 'phone'
                              ? Icons.phone_outlined
                              : Icons.business_outlined,
                      size: 14,
                      color: AppTheme.brandEmerald,
                    ),
                    const SizedBox(width: 6),
                    Text(
                      appt.consultationType == 'video'
                          ? 'Video Chamber (${appt.durationMinutes}m)'
                          : appt.consultationType == 'phone'
                              ? 'Phone Call (${appt.durationMinutes}m)'
                              : 'In-Person (${appt.durationMinutes}m)',
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: AppTheme.brandEmerald,
                      ),
                    ),
                  ],
                ),
                Text(
                  'PKR ${appt.totalAmount.toStringAsFixed(0)}',
                  style: const TextStyle(
                    fontSize: 14,
                    fontWeight: FontWeight.w800,
                    color: AppTheme.brandNavy,
                  ),
                ),
              ],
            ),
            const SizedBox(height: 8),
            Wrap(
              spacing: 6,
              runSpacing: 4,
              children: [
                isPaid
                    ? StatusBadge.emerald('Escrow Paid', icon: Icons.verified_user)
                    : StatusBadge.warning('Payment ${appt.paymentStatus.toUpperCase()}'),
              ],
            ),
            const SizedBox(height: 12),
            const Divider(),
            const SizedBox(height: 10),
            Wrap(
              spacing: 8,
              runSpacing: 8,
              children: [
                if (isCitizen || isLawyer)
                  OutlinedButton.icon(
                    onPressed: () => _openMessagesSheet(appt),
                    icon: const Icon(Icons.forum_outlined, size: 15),
                    label: const Text('Messages'),
                    style: OutlinedButton.styleFrom(
                      padding:
                          const EdgeInsets.symmetric(horizontal: 11, vertical: 8),
                    ),
                  ),
                if (isLawyer)
                  OutlinedButton.icon(
                    onPressed: () => _openCaseNotesSheet(appt),
                    icon: const Icon(Icons.note_alt_outlined, size: 15),
                    label: const Text('Case Notes'),
                    style: OutlinedButton.styleFrom(
                      padding:
                          const EdgeInsets.symmetric(horizontal: 11, vertical: 8),
                    ),
                  ),
                if (isCitizen && !isPaid && (appt.status == 'pending' || appt.status == 'confirmed'))
                  ElevatedButton.icon(
                    onPressed: isBusy ? null : () => _handlePayEscrow(appt),
                    icon: const Icon(Icons.credit_card, size: 15),
                    label: const Text('Pay Escrow'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.brandEmerald,
                      padding:
                          const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                    ),
                  ),
                if (appt.consultationType == 'video' && appt.status == 'confirmed')
                  ElevatedButton.icon(
                    onPressed: isBusy ? null : () => _handleJoinVideo(appt),
                    icon: const Icon(Icons.videocam, size: 15),
                    label: const Text('Join Video Room'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.brandNavy,
                      padding:
                          const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                    ),
                  ),
                if (isLawyer && appt.status == 'pending') ...[
                  ElevatedButton(
                    onPressed:
                        isBusy ? null : () => _handleStatusChange(appt, 'confirmed'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.brandEmerald,
                      padding:
                          const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                    ),
                    child: const Text('Accept'),
                  ),
                  OutlinedButton(
                    onPressed:
                        isBusy ? null : () => _handleStatusChange(appt, 'rejected'),
                    child: const Text('Decline',
                        style: TextStyle(color: AppTheme.brandError)),
                  ),
                ],
                if (isLawyer && appt.status == 'confirmed')
                  OutlinedButton(
                    onPressed:
                        isBusy ? null : () => _handleStatusChange(appt, 'completed'),
                    child: const Text('Mark Completed'),
                  ),
                if (isCitizen && appt.status == 'pending')
                  OutlinedButton(
                    onPressed:
                        isBusy ? null : () => _handleStatusChange(appt, 'cancelled'),
                    child: const Text('Cancel',
                        style: TextStyle(color: AppTheme.brandError)),
                  ),
                if (isCitizen && appt.status == 'completed')
                  ElevatedButton.icon(
                    onPressed: () => _openReviewDialog(appt),
                    icon: const Icon(Icons.star_outline, size: 15),
                    label: const Text('Leave Review'),
                    style: ElevatedButton.styleFrom(
                      backgroundColor: AppTheme.brandNavy,
                      padding:
                          const EdgeInsets.symmetric(horizontal: 12, vertical: 9),
                    ),
                  ),
              ],
            ),
          ],
        ),
      ),
    );
  }
}
