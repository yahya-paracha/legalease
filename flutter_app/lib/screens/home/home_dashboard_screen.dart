import 'dart:async';
import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../../config/theme.dart';
import '../../models/appointment.dart';
import '../../models/user_profile.dart';
import '../../services/api_service.dart';
import '../../services/realtime_sync_service.dart';
import '../../widgets/brand_widgets.dart';

class HomeDashboardScreen extends StatefulWidget {
  final ValueChanged<int> onNavigateTab;
  final void Function(int toolSubTab) onOpenTool;
  final VoidCallback onOpenNotifications;

  const HomeDashboardScreen({
    super.key,
    required this.onNavigateTab,
    required this.onOpenTool,
    required this.onOpenNotifications,
  });

  @override
  State<HomeDashboardScreen> createState() => _HomeDashboardScreenState();
}

class _HomeDashboardScreenState extends State<HomeDashboardScreen> {
  final ApiService _api = ApiService();
  StreamSubscription<void>? _realtimeSub;
  bool _loading = true;
  UserProfile? _profile;
  List<Appointment> _appointments = [];
  int _docsCount = 0;
  int _unreadCount = 0;

  @override
  void initState() {
    super.initState();
    _loadDashboard();
    _realtimeSub = RealtimeSyncService.instance.onDataChanged.listen((_) {
      _loadDashboard(silent: true);
    });
  }

  @override
  void dispose() {
    _realtimeSub?.cancel();
    super.dispose();
  }

  Future<void> _loadDashboard({bool silent = false}) async {
    if (!silent) setState(() => _loading = true);
    final results = await Future.wait([
      _api.getCurrentUserProfile(),
      _api.fetchAppointments(),
      _api.fetchDocuments(),
      _api.fetchNotifications(),
    ]);
    if (!mounted) return;

    final profile = results[0] as UserProfile?;
    final appointments = results[1] as List<Appointment>;
    final docs = results[2] as List;
    final notifications = results[3] as List;

    setState(() {
      _profile = profile ?? _api.currentProfile;
      _appointments = appointments;
      _docsCount = docs.length;
      _unreadCount = notifications.where((n) => n.isUnread == true).length;
      _loading = false;
    });
  }

  @override
  Widget build(BuildContext context) {
    final name = _profile?.fullName ?? 'Welcome';
    final roleStr = _profile?.role ?? 'citizen';
    final isLawyer = roleStr == 'lawyer';
    final roleLabel = isLawyer ? 'ADVOCATE PORTAL' : 'CITIZEN PORTAL';
    final upcoming = _appointments
        .where((a) => a.status == 'pending' || a.status == 'confirmed')
        .toList();

    return RefreshIndicator(
      onRefresh: _loadDashboard,
      color: AppTheme.brandEmerald,
      child: SingleChildScrollView(
        physics: const AlwaysScrollableScrollPhysics(),
        child: ResponsivePageContainer(
          maxWidth: 960,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.stretch,
            children: [
              // Role-Aware Navy Welcome Hero
              Container(
                padding: const EdgeInsets.all(18),
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    colors: [AppTheme.brandNavy, AppTheme.brandNavyLight],
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                  ),
                  borderRadius: BorderRadius.circular(16),
                ),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.symmetric(
                              horizontal: 9, vertical: 3),
                          decoration: BoxDecoration(
                            color: AppTheme.brandEmerald.withAlpha(48),
                            borderRadius: BorderRadius.circular(20),
                          ),
                          child: Text(
                            roleLabel,
                            style: const TextStyle(
                              fontSize: 10,
                              fontWeight: FontWeight.w800,
                              color: Colors.white,
                              letterSpacing: 0.4,
                            ),
                          ),
                        ),
                        const Spacer(),
                        if (_loading)
                          const SizedBox(
                            width: 14,
                            height: 14,
                            child: CircularProgressIndicator(
                              strokeWidth: 2,
                              color: Colors.white,
                            ),
                          ),
                      ],
                    ),
                    const SizedBox(height: 10),
                    Text(
                      'Assalam-o-Alaikum, $name',
                      style: const TextStyle(
                        fontSize: 19,
                        fontWeight: FontWeight.w800,
                        color: Colors.white,
                        letterSpacing: -0.3,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      isLawyer
                          ? 'Manage your Bar Council chamber profile, consultation slots, client video sessions, and statutory research.'
                          : 'Ask Pakistani statutory AI questions, find verified Bar Council advocates, draft legal notices, and verify FBR ATL status.',
                      style: TextStyle(
                        fontSize: 12,
                        color: Colors.white.withAlpha(205),
                        height: 1.4,
                      ),
                    ),
                    const SizedBox(height: 14),
                    LayoutBuilder(
                      builder: (_, constraints) {
                        final primaryBtn = ElevatedButton.icon(
                          onPressed: () =>
                              widget.onNavigateTab(isLawyer ? 2 : 1),
                          icon: Icon(
                            isLawyer ? Icons.gavel : Icons.auto_awesome,
                            size: 16,
                          ),
                          label: Text(
                            isLawyer ? 'Practice Suite' : 'Ask Legal AI',
                          ),
                          style: ElevatedButton.styleFrom(
                            backgroundColor: AppTheme.brandEmerald,
                            padding: const EdgeInsets.symmetric(
                                vertical: 11, horizontal: 14),
                          ),
                        );
                        final secondaryBtn = OutlinedButton.icon(
                          onPressed: () =>
                              widget.onNavigateTab(isLawyer ? 3 : 2),
                          icon: Icon(
                            isLawyer ? Icons.calendar_month : Icons.gavel,
                            size: 16,
                            color: Colors.white,
                          ),
                          label: Text(
                            isLawyer ? 'Consultations' : 'Find Advocate',
                            style: const TextStyle(color: Colors.white),
                          ),
                          style: OutlinedButton.styleFrom(
                            side: BorderSide(color: Colors.white.withAlpha(90)),
                            padding: const EdgeInsets.symmetric(
                                vertical: 11, horizontal: 14),
                          ),
                        );
                        if (constraints.maxWidth < 330) {
                          return Column(
                            crossAxisAlignment: CrossAxisAlignment.stretch,
                            children: [
                              primaryBtn,
                              const SizedBox(height: 8),
                              secondaryBtn,
                            ],
                          );
                        }
                        return Row(
                          children: [
                            Expanded(child: primaryBtn),
                            const SizedBox(width: 10),
                            Expanded(child: secondaryBtn),
                          ],
                        );
                      },
                    ),
                  ],
                ),
              ),
              const SizedBox(height: 16),

              // Live KPI Strip
              LayoutBuilder(
                builder: (_, constraints) {
                  final compact = constraints.maxWidth < 340;
                  const gap = 10.0;
                  final tileWidth = compact
                      ? constraints.maxWidth
                      : (constraints.maxWidth - gap * 2) / 3;
                  return Wrap(
                    spacing: gap,
                    runSpacing: gap,
                    children: [
                      SizedBox(
                        width: tileWidth,
                        child: _kpiTile(
                          label: 'Upcoming',
                          value: '${upcoming.length}',
                          icon: Icons.calendar_month_outlined,
                          onTap: () => widget.onNavigateTab(3),
                        ),
                      ),
                      SizedBox(
                        width: tileWidth,
                        child: _kpiTile(
                          label: 'Saved Docs',
                          value: '$_docsCount',
                          icon: Icons.description_outlined,
                          onTap: () => widget.onOpenTool(0),
                        ),
                      ),
                      SizedBox(
                        width: tileWidth,
                        child: _kpiTile(
                          label: 'Unread Alerts',
                          value: '$_unreadCount',
                          icon: Icons.notifications_active_outlined,
                          highlight: _unreadCount > 0,
                          onTap: widget.onOpenNotifications,
                        ),
                      ),
                    ],
                  );
                },
              ),
              const SizedBox(height: 20),

              const Text(
                'LegalEase Platform Services',
                style: TextStyle(
                  fontSize: 15,
                  fontWeight: FontWeight.w800,
                  color: AppTheme.brandNavy,
                ),
              ),
              const SizedBox(height: 10),

              LayoutBuilder(
                builder: (_, constraints) {
                  final w = constraints.maxWidth;
                  final cols = w >= 700 ? 3 : (w >= 330 ? 2 : 1);
                  const gap = 10.0;
                  final cardWidth = (w - gap * (cols - 1)) / cols;

                  final services = [
                    _serviceCard(
                      width: cardWidth,
                      icon: Icons.auto_awesome,
                      title: 'AI Legal Assistant',
                      subtitle: 'Pakistani statutes & PPC RAG',
                      badge: 'AI RAG',
                      onTap: () => widget.onNavigateTab(1),
                    ),
                    _serviceCard(
                      width: cardWidth,
                      icon: Icons.gavel_outlined,
                      title: isLawyer ? 'Practice Suite' : 'Verified Advocates',
                      subtitle: isLawyer
                          ? 'Chamber, schedule & Bar ID'
                          : 'Search, bookmark & book',
                      badge: 'SBC/PBC',
                      onTap: () => widget.onNavigateTab(2),
                    ),
                    _serviceCard(
                      width: cardWidth,
                      icon: Icons.calendar_month_outlined,
                      title: 'Consultations',
                      subtitle: 'Video chambers, chat & notes',
                      badge: 'LiveKit',
                      onTap: () => widget.onNavigateTab(3),
                    ),
                    _serviceCard(
                      width: cardWidth,
                      icon: Icons.edit_document,
                      title: 'Docs & Drafter',
                      subtitle: 'Notices, affidavits & vault',
                      badge: '6 Templates',
                      onTap: () => widget.onOpenTool(0),
                    ),
                    _serviceCard(
                      width: cardWidth,
                      icon: Icons.verified_user_outlined,
                      title: 'FBR ATL Check',
                      subtitle: 'Instant CNIC / NTN lookup',
                      badge: 'FBR',
                      onTap: () => widget.onOpenTool(1),
                    ),
                    _serviceCard(
                      width: cardWidth,
                      icon: Icons.support_agent_outlined,
                      title: 'Support Desk',
                      subtitle: 'Tickets & platform help',
                      onTap: () => widget.onOpenTool(2),
                    ),
                  ];

                  return Wrap(
                    spacing: gap,
                    runSpacing: gap,
                    children: services,
                  );
                },
              ),
              const SizedBox(height: 20),

              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  const Text(
                    'Next Consultation',
                    style: TextStyle(
                      fontSize: 15,
                      fontWeight: FontWeight.w800,
                      color: AppTheme.brandNavy,
                    ),
                  ),
                  TextButton(
                    onPressed: () => widget.onNavigateTab(3),
                    child: const Text(
                      'View all',
                      style: TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w700,
                        color: AppTheme.brandEmerald,
                      ),
                    ),
                  ),
                ],
              ),
              if (upcoming.isEmpty)
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Row(
                      children: [
                        Container(
                          padding: const EdgeInsets.all(10),
                          decoration: BoxDecoration(
                            color: AppTheme.brandMint,
                            borderRadius: BorderRadius.circular(10),
                          ),
                          child: const Icon(
                            Icons.calendar_today_outlined,
                            color: AppTheme.brandEmerald,
                            size: 20,
                          ),
                        ),
                        const SizedBox(width: 12),
                        Expanded(
                          child: Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              const Text(
                                'No upcoming consultations yet',
                                style: TextStyle(
                                  fontSize: 13,
                                  fontWeight: FontWeight.w700,
                                  color: AppTheme.brandNavy,
                                ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                isLawyer
                                    ? 'Configure your weekly availability in Practice Suite to accept client bookings.'
                                    : 'Browse verified High Court & District advocates to book a session.',
                                style: const TextStyle(
                                    fontSize: 11, color: AppTheme.brandSlate),
                              ),
                            ],
                          ),
                        ),
                      ],
                    ),
                  ),
                )
              else
                _nextAppointmentCard(upcoming.first, isLawyer: isLawyer),
            ],
          ),
        ),
      ),
    );
  }

  Widget _kpiTile({
    required String label,
    required String value,
    required IconData icon,
    bool highlight = false,
    required VoidCallback onTap,
  }) {
    return InkWell(
      onTap: onTap,
      borderRadius: BorderRadius.circular(14),
      child: Card(
        child: Padding(
          padding: const EdgeInsets.all(12),
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Icon(
                icon,
                size: 18,
                color: highlight ? AppTheme.brandError : AppTheme.brandEmerald,
              ),
              const SizedBox(height: 8),
              Text(
                value,
                style: const TextStyle(
                  fontSize: 20,
                  fontWeight: FontWeight.w800,
                  color: AppTheme.brandNavy,
                ),
              ),
              Text(
                label,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style:
                    const TextStyle(fontSize: 11, color: AppTheme.brandSlate),
              ),
            ],
          ),
        ),
      ),
    );
  }

  Widget _serviceCard({
    required double width,
    required IconData icon,
    required String title,
    required String subtitle,
    String? badge,
    required VoidCallback onTap,
  }) {
    return SizedBox(
      width: width,
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(14),
        child: Card(
          child: Padding(
            padding: const EdgeInsets.all(13),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              mainAxisSize: MainAxisSize.min,
              children: [
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Container(
                      padding: const EdgeInsets.all(8),
                      decoration: BoxDecoration(
                        color: AppTheme.brandMint,
                        borderRadius: BorderRadius.circular(9),
                      ),
                      child:
                          Icon(icon, size: 18, color: AppTheme.brandEmerald),
                    ),
                    if (badge != null) StatusBadge.emerald(badge),
                  ],
                ),
                const SizedBox(height: 12),
                Text(
                  title,
                  maxLines: 1,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w700,
                    color: AppTheme.brandNavy,
                  ),
                ),
                const SizedBox(height: 3),
                Text(
                  subtitle,
                  maxLines: 2,
                  overflow: TextOverflow.ellipsis,
                  style: const TextStyle(
                    fontSize: 11,
                    color: AppTheme.brandSlate,
                    height: 1.3,
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _nextAppointmentCard(Appointment appt, {required bool isLawyer}) {
    final formatted = DateFormat('EEE, MMM d • h:mm a').format(appt.scheduledAt);
    return InkWell(
      onTap: () => widget.onNavigateTab(3),
      borderRadius: BorderRadius.circular(14),
      child: Card(
        child: Padding(
          padding: const EdgeInsets.all(15),
          child: Row(
            children: [
              Container(
                padding: const EdgeInsets.all(11),
                decoration: BoxDecoration(
                  color: AppTheme.brandNavy,
                  borderRadius: BorderRadius.circular(11),
                ),
                child: Icon(
                  appt.consultationType == 'video'
                      ? Icons.videocam_outlined
                      : Icons.business_outlined,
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
                      isLawyer
                          ? (appt.citizenName ?? 'Citizen Client')
                          : (appt.lawyerName ?? 'Assigned Advocate'),
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: const TextStyle(
                        fontSize: 14,
                        fontWeight: FontWeight.w700,
                        color: AppTheme.brandNavy,
                      ),
                    ),
                    const SizedBox(height: 2),
                    Text(
                      formatted,
                      style: const TextStyle(
                          fontSize: 12, color: AppTheme.brandSlate),
                    ),
                  ],
                ),
              ),
              const SizedBox(width: 8),
              appt.status == 'confirmed'
                  ? StatusBadge.emerald('CONFIRMED')
                  : StatusBadge.warning(appt.status.toUpperCase()),
            ],
          ),
        ),
      ),
    );
  }
}
