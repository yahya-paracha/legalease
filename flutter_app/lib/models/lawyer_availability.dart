class AvailabilitySlot {
  final int dayOfWeek; // 0 = Sunday .. 6 = Saturday
  final String startTime; // "09:00:00"
  final String endTime; // "17:00:00"
  final bool isActive;

  const AvailabilitySlot({
    required this.dayOfWeek,
    required this.startTime,
    required this.endTime,
    this.isActive = true,
  });

  factory AvailabilitySlot.fromJson(Map<String, dynamic> json) {
    return AvailabilitySlot(
      dayOfWeek: (json['day_of_week'] is num)
          ? (json['day_of_week'] as num).toInt()
          : int.tryParse((json['day_of_week'] ?? '1').toString()) ?? 1,
      startTime: (json['start_time'] ?? '09:00:00').toString(),
      endTime: (json['end_time'] ?? '17:00:00').toString(),
      isActive: json['is_active'] != false,
    );
  }

  Map<String, dynamic> toJson() => {
        'day_of_week': dayOfWeek,
        'start_time': startTime,
        'end_time': endTime,
        'is_active': isActive,
      };

  AvailabilitySlot copyWith({
    int? dayOfWeek,
    String? startTime,
    String? endTime,
    bool? isActive,
  }) {
    return AvailabilitySlot(
      dayOfWeek: dayOfWeek ?? this.dayOfWeek,
      startTime: startTime ?? this.startTime,
      endTime: endTime ?? this.endTime,
      isActive: isActive ?? this.isActive,
    );
  }

  static String dayLabel(int day) {
    switch (day) {
      case 0:
        return 'Sunday';
      case 1:
        return 'Monday';
      case 2:
        return 'Tuesday';
      case 3:
        return 'Wednesday';
      case 4:
        return 'Thursday';
      case 5:
        return 'Friday';
      case 6:
        return 'Saturday';
      default:
        return 'Day $day';
    }
  }
}

class TimeOffItem {
  final String id;
  final DateTime startDatetime;
  final DateTime endDatetime;
  final String reason;

  const TimeOffItem({
    required this.id,
    required this.startDatetime,
    required this.endDatetime,
    required this.reason,
  });

  factory TimeOffItem.fromJson(Map<String, dynamic> json) {
    return TimeOffItem(
      id: (json['id'] ?? '').toString(),
      startDatetime:
          DateTime.tryParse((json['start_datetime'] ?? '').toString()) ??
              DateTime.now(),
      endDatetime:
          DateTime.tryParse((json['end_datetime'] ?? '').toString()) ??
              DateTime.now().add(const Duration(days: 1)),
      reason: (json['reason'] ?? 'Scheduled Leave').toString(),
    );
  }
}
