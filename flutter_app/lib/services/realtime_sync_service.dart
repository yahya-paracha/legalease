import 'dart:async';
import 'package:flutter/foundation.dart';
import 'api_service.dart';

/// Lightweight foreground realtime sync service for the Flutter mobile app.
/// Polls `/api/realtime/poll` every 5 seconds while active and broadcasts a
/// change event whenever any backend record (appointments, messages, payments,
/// notifications, verifications, documents, reviews, support tickets) updates.
class RealtimeSyncService {
  RealtimeSyncService._();
  static final RealtimeSyncService instance = RealtimeSyncService._();

  final StreamController<void> _changeController =
      StreamController<void>.broadcast();
  final ValueNotifier<int> unreadNotifications = ValueNotifier<int>(0);

  Stream<void> get onDataChanged => _changeController.stream;

  Timer? _timer;
  String? _lastVersion;
  bool _inFlight = false;
  bool _paused = false;

  void start() {
    _paused = false;
    _timer?.cancel();
    _checkNow();
    _timer = Timer.periodic(const Duration(seconds: 5), (_) => _checkNow());
  }

  void pause() {
    _paused = true;
  }

  void resume() {
    _paused = false;
    _checkNow();
  }

  void stop() {
    _timer?.cancel();
    _timer = null;
    _lastVersion = null;
    _paused = false;
  }

  Future<void> _checkNow() async {
    if (_paused || _inFlight) return;
    _inFlight = true;
    try {
      final data = await ApiService().pollRealtimeState();
      if (data == null) return;

      final unread = (data['unreadNotifications'] as num?)?.toInt() ?? 0;
      unreadNotifications.value = unread;

      final nextVersion = (data['version'] ??
              '$unread|${data['latestNotificationAt'] ?? ''}')
          .toString();

      final initialized = _lastVersion != null;
      final changed = initialized && nextVersion != _lastVersion;
      _lastVersion = nextVersion;

      if (changed && !_changeController.isClosed) {
        _changeController.add(null);
      }
    } catch (_) {
      // Non-fatal background sync
    } finally {
      _inFlight = false;
    }
  }
}
