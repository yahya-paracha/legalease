import 'package:flutter/material.dart';
import 'package:intl/intl.dart';
import '../../config/theme.dart';
import '../../models/notification_item.dart';
import '../../services/api_service.dart';
import '../../widgets/brand_widgets.dart';

class NotificationsScreen extends StatefulWidget {
  final VoidCallback? onChanged;

  const NotificationsScreen({super.key, this.onChanged});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  final ApiService _api = ApiService();
  bool _loading = true;
  List<NotificationItem> _items = [];

  @override
  void initState() {
    super.initState();
    _load();
  }

  Future<void> _load() async {
    setState(() => _loading = true);
    final list = await _api.fetchNotifications();
    if (mounted) {
      setState(() {
        _items = list;
        _loading = false;
      });
    }
  }

  Future<void> _markAllRead() async {
    final ok = await _api.markNotificationRead(markAll: true);
    if (ok) {
      await _load();
      widget.onChanged?.call();
    }
  }

  Future<void> _markOneRead(NotificationItem item) async {
    if (!item.isUnread) return;
    final ok = await _api.markNotificationRead(notificationId: item.id);
    if (ok) {
      await _load();
      widget.onChanged?.call();
    }
  }

  IconData _iconForType(String type) {
    final lower = type.toLowerCase();
    if (lower.contains('payment') || lower.contains('escrow')) {
      return Icons.credit_card_outlined;
    }
    if (lower.contains('appointment') || lower.contains('consult')) {
      return Icons.calendar_month_outlined;
    }
    if (lower.contains('verif')) return Icons.verified_user_outlined;
    return Icons.notifications_outlined;
  }

  @override
  Widget build(BuildContext context) {
    final unreadCount = _items.where((i) => i.isUnread).length;
    final hPad = ResponsivePageContainer.horizontalPaddingForWidth(
      MediaQuery.sizeOf(context).width,
    );

    return Scaffold(
      backgroundColor: AppTheme.brandBackground,
      appBar: AppBar(
        title: const Text('Notifications'),
        bottom: PreferredSize(
          preferredSize: const Size.fromHeight(1),
          child: Container(color: AppTheme.brandBorder, height: 1),
        ),
        actions: [
          if (unreadCount > 0)
            TextButton(
              onPressed: _markAllRead,
              child: const Text(
                'Mark all read',
                style: TextStyle(
                  fontSize: 12,
                  fontWeight: FontWeight.w700,
                  color: AppTheme.brandEmerald,
                ),
              ),
            ),
        ],
      ),
      body: _loading
          ? const Center(
              child: CircularProgressIndicator(color: AppTheme.brandEmerald),
            )
          : _items.isEmpty
              ? EmptyStateView(
                  icon: Icons.notifications_none_outlined,
                  title: 'All Caught Up',
                  subtitle:
                      'Booking updates, escrow receipts, and platform alerts will appear here in real time.',
                  actionLabel: 'Refresh',
                  onAction: _load,
                )
              : RefreshIndicator(
                  onRefresh: _load,
                  color: AppTheme.brandEmerald,
                  child: Center(
                    child: ConstrainedBox(
                      constraints: const BoxConstraints(maxWidth: 820),
                      child: ListView.builder(
                        padding: EdgeInsets.all(hPad),
                        itemCount: _items.length,
                        itemBuilder: (_, i) {
                          final item = _items[i];
                          return InkWell(
                            onTap: () => _markOneRead(item),
                            borderRadius: BorderRadius.circular(14),
                            child: Card(
                              margin: const EdgeInsets.only(bottom: 10),
                              color: item.isUnread
                                  ? AppTheme.brandMint.withAlpha(110)
                                  : Colors.white,
                              child: Padding(
                                padding: const EdgeInsets.all(14),
                                child: Row(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Container(
                                      padding: const EdgeInsets.all(9),
                                      decoration: BoxDecoration(
                                        color: item.isUnread
                                            ? AppTheme.brandEmerald
                                            : AppTheme.brandBackground,
                                        borderRadius: BorderRadius.circular(10),
                                      ),
                                      child: Icon(
                                        _iconForType(item.type),
                                        size: 18,
                                        color: item.isUnread
                                            ? Colors.white
                                            : AppTheme.brandNavy,
                                      ),
                                    ),
                                    const SizedBox(width: 12),
                                    Expanded(
                                      child: Column(
                                        crossAxisAlignment: CrossAxisAlignment.start,
                                        children: [
                                          Row(
                                            children: [
                                              Expanded(
                                                child: Text(
                                                  item.title,
                                                  style: const TextStyle(
                                                    fontSize: 13.5,
                                                    fontWeight: FontWeight.w700,
                                                    color: AppTheme.brandNavy,
                                                  ),
                                                ),
                                              ),
                                              if (item.isUnread)
                                                Container(
                                                  width: 8,
                                                  height: 8,
                                                  decoration: const BoxDecoration(
                                                    color: AppTheme.brandEmerald,
                                                    shape: BoxShape.circle,
                                                  ),
                                                ),
                                            ],
                                          ),
                                          const SizedBox(height: 4),
                                          Text(
                                            item.message,
                                            style: const TextStyle(
                                              fontSize: 12,
                                              color: AppTheme.brandSlate,
                                              height: 1.35,
                                            ),
                                          ),
                                          const SizedBox(height: 6),
                                          Text(
                                            DateFormat('MMM d, yyyy • h:mm a')
                                                .format(item.createdAt),
                                            style: const TextStyle(
                                              fontSize: 10.5,
                                              color: AppTheme.brandSlateLight,
                                            ),
                                          ),
                                        ],
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                            ),
                          );
                        },
                      ),
                    ),
                  ),
                ),
    );
  }
}
