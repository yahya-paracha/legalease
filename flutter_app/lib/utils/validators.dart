import 'package:flutter/services.dart';

/// Shared Pakistan-specific constants & strict field constraints matching
/// the LegalEase backend Zod schemas (`lib/models/*.model.ts`) and DB limits.
class FieldConstraints {
  static const int nameMin = 2;
  static const int nameMax = 120;

  static const int emailMax = 254;

  static const int passwordMin = 8;
  static const int passwordMax = 128;

  static const int phoneMax = 32;
  static const int cityMax = 80;
  static const int areaMax = 120;

  static const int subjectMin = 5;
  static const int subjectMax = 140;

  static const int notesMax = 1500;
  static const int descriptionMin = 15;
  static const int descriptionMax = 2000;
  static const int messageMax = 1000;
  static const int aiPromptMax = 4000;
  static const int reviewCommentMax = 1000;

  static const int titleMin = 3;
  static const int titleMax = 100;
  static const int licenseMin = 3;
  static const int licenseMax = 40;
  static const int bioMin = 20;
  static const int bioMax = 1500;
  static const int addressMin = 5;
  static const int addressMax = 250;
  static const int minExperienceYears = 0;
  static const int maxExperienceYears = 65;
  static const double minConsultationFee = 500;
  static const double maxConsultationFee = 250000;

  static const double maxClaimAmountPkr = 100000000;

  static const List<String> pakistanCities = [
    'Karachi',
    'Lahore',
    'Islamabad',
    'Rawalpindi',
    'Faisalabad',
    'Multan',
    'Peshawar',
    'Quetta',
    'Hyderabad',
    'Sialkot',
    'Gujranwala',
    'Bahawalpur',
    'Sukkur',
    'Abbottabad',
  ];

  static const List<String> barCouncils = [
    'Sindh Bar Council (SBC)',
    'Punjab Bar Council (PBC)',
    'Islamabad Bar Council (IBC)',
    'Khyber Pakhtunkhwa Bar Council (KPBC)',
    'Balochistan Bar Council (BBC)',
    'Pakistan Bar Council (Supreme Court)',
  ];

  static const List<String> practiceSpecializations = [
    'Family Law',
    'Criminal Defense',
    'Property & Real Estate',
    'Taxation Law',
    'Corporate Law',
    'Civil Litigation',
    'Constitutional Law',
    'Banking & Finance',
    'Cybercrime Law (PECA)',
    'Intellectual Property',
    'Labor & Employment',
    'Consumer Protection',
  ];

  static const List<String> supportedLanguages = [
    'English',
    'Urdu',
    'Sindhi',
    'Punjabi',
    'Pashto',
    'Balochi',
  ];
}

enum PasswordStrengthLevel { empty, weak, fair, strong }

class PasswordStrength {
  final PasswordStrengthLevel level;
  final double progress;
  final String label;
  final Color color;

  const PasswordStrength({
    required this.level,
    required this.progress,
    required this.label,
    required this.color,
  });

  static PasswordStrength evaluate(String value) {
    if (value.isEmpty) {
      return const PasswordStrength(
        level: PasswordStrengthLevel.empty,
        progress: 0,
        label: '',
        color: Color(0xFF94A3B8),
      );
    }
    int score = 0;
    if (value.length >= FieldConstraints.passwordMin) score++;
    if (value.length >= 12) score++;
    if (RegExp(r'[A-Z]').hasMatch(value) && RegExp(r'[a-z]').hasMatch(value)) {
      score++;
    }
    if (RegExp(r'[0-9]').hasMatch(value)) score++;
    if (RegExp(r'[!@#$%^&*(),.?":{}|<>_\-+=/\\[\]]').hasMatch(value)) score++;

    if (value.length < FieldConstraints.passwordMin || score <= 2) {
      return const PasswordStrength(
        level: PasswordStrengthLevel.weak,
        progress: 0.33,
        label: 'Weak — use 8+ chars with letters & numbers',
        color: Color(0xFFE11D48),
      );
    }
    if (score <= 3) {
      return const PasswordStrength(
        level: PasswordStrengthLevel.fair,
        progress: 0.66,
        label: 'Fair — add uppercase or a symbol for stronger security',
        color: Color(0xFFD97706),
      );
    }
    return const PasswordStrength(
      level: PasswordStrengthLevel.strong,
      progress: 1.0,
      label: 'Strong password',
      color: Color(0xFF0FA176),
    );
  }
}

/// Centralized field validators aligned with backend Zod & SQL constraints.
class FormValidators {
  static final RegExp _emailRegex = RegExp(
    r'^[a-zA-Z0-9._%+\-]+@[a-zA-Z0-9.\-]+\.[a-zA-Z]{2,}$',
  );
  static final RegExp _nameRegex = RegExp(r"^[a-zA-Z\s.\-']+$");
  static final RegExp _pkIbanRegex = RegExp(r'^PK[0-9]{2}[A-Z0-9]{4}[0-9]{16}$');

  static String? fullName(String? value, {String label = 'Full name'}) {
    final v = (value ?? '').trim();
    if (v.isEmpty) return '$label is required.';
    if (v.length < FieldConstraints.nameMin) {
      return '$label must be at least ${FieldConstraints.nameMin} characters.';
    }
    if (v.length > FieldConstraints.nameMax) {
      return '$label must be under ${FieldConstraints.nameMax} characters.';
    }
    if (!_nameRegex.hasMatch(v)) {
      return '$label can only contain letters, spaces, dots, and hyphens.';
    }
    return null;
  }

  static String? email(String? value) {
    final v = (value ?? '').trim().toLowerCase();
    if (v.isEmpty) return 'Email address is required.';
    if (v.length > FieldConstraints.emailMax) {
      return 'Email address is too long.';
    }
    if (!_emailRegex.hasMatch(v)) {
      return 'Please enter a valid email address (e.g. name@domain.com).';
    }
    return null;
  }

  static String? loginPassword(String? value) {
    if (value == null || value.isEmpty) return 'Password is required.';
    if (value.length > FieldConstraints.passwordMax) {
      return 'Password exceeds maximum length.';
    }
    return null;
  }

  static String? newPassword(String? value) {
    final v = value ?? '';
    if (v.isEmpty) return 'Password is required.';
    if (v.length < FieldConstraints.passwordMin) {
      return 'Password must be at least ${FieldConstraints.passwordMin} characters.';
    }
    if (v.length > FieldConstraints.passwordMax) {
      return 'Password must be at most ${FieldConstraints.passwordMax} characters.';
    }
    if (!RegExp(r'[A-Za-z]').hasMatch(v) || !RegExp(r'[0-9]').hasMatch(v)) {
      return 'Include at least one letter and one number.';
    }
    return null;
  }

  static String? confirmPassword(String? value, String original) {
    if (value == null || value.isEmpty) return 'Please confirm your password.';
    if (value != original) return 'Passwords do not match.';
    return null;
  }

  static String? pakistaniPhone(String? value, {bool required = false}) {
    final v = (value ?? '').trim();
    if (v.isEmpty) {
      return required ? 'Phone number is required.' : null;
    }
    if (v.length > FieldConstraints.phoneMax) {
      return 'Phone number is too long.';
    }
    final digits = v.replaceAll(RegExp(r'[^0-9]'), '');
    if (digits.length < 10 || digits.length > 13) {
      return 'Enter a valid Pakistani phone (e.g. +92 300 1234567 or 0300-1234567).';
    }
    if (digits.startsWith('92') && digits.length != 12) {
      return 'International +92 number must have 12 digits total.';
    }
    if (digits.startsWith('03') && digits.length != 11) {
      return 'Mobile number starting with 03 must be 11 digits.';
    }
    return null;
  }

  static String? cnicOrNtn(String? value, {bool cnicOnly = false}) {
    final raw = (value ?? '').trim();
    if (raw.isEmpty) {
      return cnicOnly
          ? 'Please enter a 13-digit CNIC number.'
          : 'Please enter a 13-digit CNIC or 7–9 digit NTN.';
    }
    final digits = raw.replaceAll(RegExp(r'[^0-9]'), '');
    if (cnicOnly) {
      if (digits.length != 13) {
        return 'CNIC must be exactly 13 digits (e.g. 42101-1234567-1).';
      }
      return null;
    }
    if (digits.length < 7 || digits.length > 15) {
      return 'Enter a valid 13-digit CNIC or 7–15 digit NTN.';
    }
    return null;
  }

  static String? requiredText(
    String? value, {
    required String label,
    int min = 2,
    int max = 200,
  }) {
    final v = (value ?? '').trim();
    if (v.isEmpty) return '$label is required.';
    if (v.length < min) return '$label must be at least $min characters.';
    if (v.length > max) return '$label must be at most $max characters.';
    return null;
  }

  static String? optionalText(
    String? value, {
    required String label,
    int max = 1000,
  }) {
    final v = (value ?? '').trim();
    if (v.isEmpty) return null;
    if (v.length > max) return '$label must be at most $max characters.';
    return null;
  }

  static String? integerRange(
    String? value, {
    required String label,
    required int min,
    required int max,
  }) {
    final v = (value ?? '').trim();
    if (v.isEmpty) return '$label is required.';
    final parsed = int.tryParse(v);
    if (parsed == null) return '$label must be a whole number.';
    if (parsed < min || parsed > max) {
      return '$label must be between $min and $max.';
    }
    return null;
  }

  static String? amountPkr(
    String? value, {
    required String label,
    double min = 1,
    double max = FieldConstraints.maxClaimAmountPkr,
    bool required = true,
  }) {
    final v = (value ?? '').replaceAll(',', '').trim();
    if (v.isEmpty) {
      return required ? '$label is required.' : null;
    }
    final parsed = double.tryParse(v);
    if (parsed == null) return 'Enter a valid numeric PKR amount.';
    if (parsed < min || parsed > max) {
      return '$label must be between PKR ${min.toStringAsFixed(0)} and PKR ${max.toStringAsFixed(0)}.';
    }
    return null;
  }

  static String? barLicenseNumber(String? value) {
    final v = (value ?? '').trim();
    if (v.isEmpty) return 'Bar license number is required.';
    if (v.length < FieldConstraints.licenseMin ||
        v.length > FieldConstraints.licenseMax) {
      return 'License # must be ${FieldConstraints.licenseMin}–${FieldConstraints.licenseMax} characters.';
    }
    if (!RegExp(r'^[A-Za-z0-9\-/\s]+$').hasMatch(v)) {
      return 'Use only letters, numbers, hyphens, or slashes.';
    }
    return null;
  }

  static String? pakistanIban(String? value) {
    final v = (value ?? '').replaceAll(' ', '').trim().toUpperCase();
    if (v.isEmpty) return null;
    if (!_pkIbanRegex.hasMatch(v)) {
      return 'Enter a valid 24-character Pakistani IBAN (e.g. PK36SCBL0000001123456702).';
    }
    return null;
  }
}

/// Auto-formats 13-digit Pakistani CNIC as `XXXXX-XXXXXXX-X` while allowing
/// shorter 7–9 digit NTNs when [allowNtn] is true.
class CnicInputFormatter extends TextInputFormatter {
  final bool allowNtn;

  const CnicInputFormatter({this.allowNtn = false});

  @override
  TextEditingValue formatEditUpdate(
    TextEditingValue oldValue,
    TextEditingValue newValue,
  ) {
    final maxDigits = allowNtn ? 15 : 13;
    var digits = newValue.text.replaceAll(RegExp(r'[^0-9]'), '');
    if (digits.length > maxDigits) {
      digits = digits.substring(0, maxDigits);
    }

    // Format as XXXXX-XXXXXXX-X when typing CNIC (more than 9 digits or cnicOnly)
    String formatted;
    if (!allowNtn || digits.length > 9) {
      final buf = StringBuffer();
      for (var i = 0; i < digits.length; i++) {
        if (i == 5 || i == 12) buf.write('-');
        buf.write(digits[i]);
      }
      formatted = buf.toString();
    } else {
      formatted = digits;
    }

    return TextEditingValue(
      text: formatted,
      selection: TextSelection.collapsed(offset: formatted.length),
    );
  }
}

/// Restricts phone input to digits, `+`, `-`, and spaces, max 20 chars.
class PakistanPhoneFormatter extends TextInputFormatter {
  const PakistanPhoneFormatter();

  @override
  TextEditingValue formatEditUpdate(
    TextEditingValue oldValue,
    TextEditingValue newValue,
  ) {
    final cleaned = newValue.text.replaceAll(RegExp(r'[^0-9+\-\s]'), '');
    final clipped = cleaned.length > 20 ? cleaned.substring(0, 20) : cleaned;
    return TextEditingValue(
      text: clipped,
      selection: TextSelection.collapsed(offset: clipped.length),
    );
  }
}

/// Formats positive integer PKR amounts with thousand separators.
class NumericOnlyFormatter extends TextInputFormatter {
  final int maxLength;
  const NumericOnlyFormatter({this.maxLength = 10});

  @override
  TextEditingValue formatEditUpdate(
    TextEditingValue oldValue,
    TextEditingValue newValue,
  ) {
    final digits = newValue.text.replaceAll(RegExp(r'[^0-9]'), '');
    final clipped =
        digits.length > maxLength ? digits.substring(0, maxLength) : digits;
    return TextEditingValue(
      text: clipped,
      selection: TextSelection.collapsed(offset: clipped.length),
    );
  }
}
