import 'package:flutter/material.dart';
import '../config/theme.dart';
import '../services/api_service.dart';
import '../services/realtime_sync_service.dart';
import '../widgets/brand_widgets.dart';
import 'ai_assistant/ai_assistant_screen.dart';
import 'appointments/appointments_screen.dart';
import 'documents/documents_screen.dart';
import 'filer/filer_status_screen.dart';
import 'home/home_dashboard_screen.dart';
import 'lawyer/lawyer_practice_screen.dart';
import 'lawyers/lawyers_screen.dart';
import 'notifications/notifications_screen.dart';
import 'profile/profile_screen.dart';
import 'support/support_screen.dart';

class MainNavigationScreen extends StatefulWidget {
  const MainNavigationScreen({super.key});

  @override
  State<MainNavigationScreen> createState() => _MainNavigationScreenState();
}

class _MainNavigationScreenState extends State<MainNavigationScreen>
    with WidgetsBindingObserver {
  int _currentIndex = 0;
  int _toolsSubIndex = 0; // 0: Docs, 1: ATL Filer, 2: Support, 3: Account
  int _unreadCount = 0;

  bool get _isLawyer => ApiService().currentProfile?.role == 'lawyer';

  @override
  void initState() {
    super.initState();
    WidgetsBinding.instance.addObserver(this);
    RealtimeSyncService.instance.unreadNotifications
        .addListener(_onUnreadChanged);
    RealtimeSyncService.instance.start();
    _refreshUnreadCount();
  }

  @override
  void dispose() {
    WidgetsBinding.instance.removeObserver(this);
    RealtimeSyncService.instance.unreadNotifications
        .removeListener(_onUnreadChanged);
    RealtimeSyncService.instance.stop();
    super.dispose();
  }

  @override
  void didChangeAppLifecycleState(AppLifecycleState state) {
    if (state == AppLifecycleState.resumed) {
      RealtimeSyncService.instance.resume();
    } else if (state == AppLifecycleState.paused ||
        state == AppLifecycleState.inactive) {
      RealtimeSyncService.instance.pause();
    }
  }

  void _onUnreadChanged() {
    if (!mounted) return;
    final next = RealtimeSyncService.instance.unreadNotifications.value;
    if (next != _unreadCount) {
      setState(() => _unreadCount = next);
    }
  }

  Future<void> _refreshUnreadCount() async {
    final items = await ApiService().fetchNotifications();
    if (mounted) {
      setState(() {
        _unreadCount = items.where((n) => n.isUnread).length;
      });
    }
  }

  void _openTab(int index) {
    setState(() => _currentIndex = index);
  }

  void _openTool(int toolSubIndex) {
    setState(() {
      _toolsSubIndex = toolSubIndex;
      _currentIndex = 4;
    });
  }

  Future<void> _openNotificationsPage() async {
    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => NotificationsScreen(onChanged: _refreshUnreadCount),
      ),
    );
    _refreshUnreadCount();
  }

  @override
  Widget build(BuildContext context) {
    final isLawyer = _isLawyer;
    final screens = <Widget>[
      HomeDashboardScreen(
        onNavigateTab: _openTab,
        onOpenTool: _openTool,
        onOpenNotifications: _openNotificationsPage,
      ),
      AiAssistantScreen(onFindLawyers: () => _openTab(2)),
      isLawyer
          ? const LawyerPracticeScreen()
          : LawyersScreen(onBookedAppointment: () => _openTab(3)),
      const AppointmentsScreen(),
      _ToolsHubView(
        subIndex: _toolsSubIndex,
        onSelectSubIndex: (idx) => setState(() => _toolsSubIndex = idx),
      ),
    ];

    return LayoutBuilder(
      builder: (context, constraints) {
        final isWide = constraints.maxWidth >= 720;

        return Scaffold(
          backgroundColor: AppTheme.brandBackground,
          appBar: AppBar(
            backgroundColor: Colors.white,
            elevation: 0,
            bottom: PreferredSize(
              preferredSize: const Size.fromHeight(1),
              child: Container(color: AppTheme.brandBorder, height: 1),
            ),
            title: const LegalEaseWordmark(iconSize: 30, fontSize: 18),
            actions: [
              Stack(
                alignment: Alignment.center,
                children: [
                  IconButton(
                    icon: const Icon(
                      Icons.notifications_none_outlined,
                      size: 22,
                      color: AppTheme.brandNavy,
                    ),
                    tooltip: 'Notifications',
                    onPressed: _openNotificationsPage,
                  ),
                  if (_unreadCount > 0)
                    Positioned(
                      right: 8,
                      top: 8,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 5, vertical: 1),
                        decoration: BoxDecoration(
                          color: AppTheme.brandError,
                          borderRadius: BorderRadius.circular(10),
                        ),
                        child: Text(
                          _unreadCount > 9 ? '9+' : '$_unreadCount',
                          style: const TextStyle(
                            fontSize: 9,
                            fontWeight: FontWeight.w800,
                            color: Colors.white,
                          ),
                        ),
                      ),
                    ),
                ],
              ),
              IconButton(
                icon: const Icon(
                  Icons.account_circle_outlined,
                  size: 22,
                  color: AppTheme.brandNavy,
                ),
                tooltip: 'Profile & Settings',
                onPressed: () => _openTool(3),
              ),
            ],
          ),
          body: isWide
              ? Row(
                  children: [
                    NavigationRail(
                      selectedIndex: _currentIndex,
                      onDestinationSelected: _openTab,
                      backgroundColor: Colors.white,
                      extended: constraints.maxWidth >= 980,
                      selectedIconTheme:
                          const IconThemeData(color: AppTheme.brandEmerald),
                      unselectedIconTheme:
                          const IconThemeData(color: AppTheme.brandSlate),
                      selectedLabelTextStyle: const TextStyle(
                        color: AppTheme.brandNavy,
                        fontWeight: FontWeight.w700,
                        fontSize: 12.5,
                      ),
                      unselectedLabelTextStyle: const TextStyle(
                        color: AppTheme.brandSlate,
                        fontWeight: FontWeight.w500,
                        fontSize: 12.5,
                      ),
                      indicatorColor: AppTheme.brandMint,
                      destinations: [
                        const NavigationRailDestination(
                          icon: Icon(Icons.home_outlined),
                          selectedIcon: Icon(Icons.home),
                          label: Text('Home'),
                        ),
                        const NavigationRailDestination(
                          icon: Icon(Icons.auto_awesome_outlined),
                          selectedIcon: Icon(Icons.auto_awesome),
                          label: Text('AI Legal'),
                        ),
                        NavigationRailDestination(
                          icon: const Icon(Icons.gavel_outlined),
                          selectedIcon: const Icon(Icons.gavel),
                          label: Text(isLawyer ? 'Practice' : 'Lawyers'),
                        ),
                        const NavigationRailDestination(
                          icon: Icon(Icons.calendar_today_outlined),
                          selectedIcon: Icon(Icons.calendar_month),
                          label: Text('Consults'),
                        ),
                        const NavigationRailDestination(
                          icon: Icon(Icons.grid_view_outlined),
                          selectedIcon: Icon(Icons.grid_view),
                          label: Text('More Tools'),
                        ),
                      ],
                    ),
                    const VerticalDivider(width: 1),
                    Expanded(
                      child: IndexedStack(
                        index: _currentIndex,
                        children: screens,
                      ),
                    ),
                  ],
                )
              : IndexedStack(
                  index: _currentIndex,
                  children: screens,
                ),
          bottomNavigationBar: isWide
              ? null
              : Container(
                  decoration: const BoxDecoration(
                    color: Colors.white,
                    border: Border(
                      top: BorderSide(color: AppTheme.brandBorder, width: 1),
                    ),
                  ),
                  child: BottomNavigationBar(
                    currentIndex: _currentIndex,
                    onTap: _openTab,
                    backgroundColor: Colors.white,
                    selectedItemColor: AppTheme.brandEmerald,
                    unselectedItemColor: AppTheme.brandSlate,
                    type: BottomNavigationBarType.fixed,
                    elevation: 0,
                    selectedFontSize: 11,
                    unselectedFontSize: 11,
                    selectedLabelStyle:
                        const TextStyle(fontWeight: FontWeight.w700),
                    items: [
                      const BottomNavigationBarItem(
                        icon: Icon(Icons.home_outlined),
                        activeIcon: Icon(Icons.home),
                        label: 'Home',
                      ),
                      const BottomNavigationBarItem(
                        icon: Icon(Icons.auto_awesome_outlined),
                        activeIcon: Icon(Icons.auto_awesome),
                        label: 'AI Legal',
                      ),
                      BottomNavigationBarItem(
                        icon: const Icon(Icons.gavel_outlined),
                        activeIcon: const Icon(Icons.gavel),
                        label: isLawyer ? 'Practice' : 'Lawyers',
                      ),
                      const BottomNavigationBarItem(
                        icon: Icon(Icons.calendar_today_outlined),
                        activeIcon: Icon(Icons.calendar_month),
                        label: 'Consults',
                      ),
                      const BottomNavigationBarItem(
                        icon: Icon(Icons.grid_view_outlined),
                        activeIcon: Icon(Icons.grid_view),
                        label: 'More',
                      ),
                    ],
                  ),
                ),
        );
      },
    );
  }
}

class _ToolsHubView extends StatelessWidget {
  final int subIndex;
  final ValueChanged<int> onSelectSubIndex;

  const _ToolsHubView({
    required this.subIndex,
    required this.onSelectSubIndex,
  });

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Container(
          width: double.infinity,
          color: Colors.white,
          padding: const EdgeInsets.symmetric(horizontal: 12, vertical: 10),
          child: Center(
            child: ConstrainedBox(
              constraints: const BoxConstraints(maxWidth: 820),
              child: SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    _segmentBtn(0, Icons.edit_document, 'Docs & Drafter'),
                    const SizedBox(width: 8),
                    _segmentBtn(1, Icons.verified_user_outlined, 'ATL Filer'),
                    const SizedBox(width: 8),
                    _segmentBtn(2, Icons.support_agent_outlined, 'Support'),
                    const SizedBox(width: 8),
                    _segmentBtn(3, Icons.manage_accounts_outlined, 'Account'),
                  ],
                ),
              ),
            ),
          ),
        ),
        const Divider(),
        Expanded(
          child: IndexedStack(
            index: subIndex,
            children: const [
              DocumentsScreen(),
              FilerStatusScreen(),
              SupportScreen(),
              ProfileScreen(),
            ],
          ),
        ),
      ],
    );
  }

  Widget _segmentBtn(int idx, IconData icon, String label) {
    final active = subIndex == idx;
    return InkWell(
      onTap: () => onSelectSubIndex(idx),
      borderRadius: BorderRadius.circular(10),
      child: Container(
        padding: const EdgeInsets.symmetric(horizontal: 14, vertical: 9),
        decoration: BoxDecoration(
          color: active ? AppTheme.brandNavy : AppTheme.brandBackground,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(
            color: active ? AppTheme.brandNavy : AppTheme.brandBorder,
          ),
        ),
        child: Row(
          mainAxisSize: MainAxisSize.min,
          children: [
            Icon(
              icon,
              size: 15,
              color: active ? AppTheme.brandEmerald : AppTheme.brandSlate,
            ),
            const SizedBox(width: 6),
            Text(
              label,
              style: TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: active ? Colors.white : AppTheme.brandNavy,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
