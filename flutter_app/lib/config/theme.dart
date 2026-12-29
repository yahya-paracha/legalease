import 'package:flutter/material.dart';

class AppTheme {
  // Official LegalEase Brand Palette matching web `app/globals.css`
  // Deep Navy (#0D2B43), Emerald Green (#0FA176), Mint Soft (#ECFDF5), Slate (#64748B)
  static const Color brandNavy = Color(0xFF0D2B43);
  static const Color brandNavyDark = Color(0xFF071A2A);
  static const Color brandNavyLight = Color(0xFF133959);
  static const Color brandEmerald = Color(0xFF0FA176);
  static const Color brandEmeraldHover = Color(0xFF0C8863);
  static const Color brandMint = Color(0xFFECFDF5);
  static const Color brandSlate = Color(0xFF64748B);
  static const Color brandSlateLight = Color(0xFF94A3B8);
  static const Color brandBackground = Color(0xFFF8FAFC);
  static const Color brandCard = Color(0xFFFFFFFF);
  static const Color brandBorder = Color(0xFFE2E8F0);
  static const Color brandError = Color(0xFFE11D48);
  static const Color brandErrorBg = Color(0xFFFFF1F2);
  static const Color brandWarning = Color(0xFFD97706);
  static const Color brandWarningBg = Color(0xFFFFFBEB);
  static const Color brandInfo = Color(0xFF2563EB);
  static const Color brandInfoBg = Color(0xFFEFF6FF);

  static ThemeData get brandTheme {
    return ThemeData(
      useMaterial3: true,
      brightness: Brightness.light,
      primaryColor: brandNavy,
      scaffoldBackgroundColor: brandBackground,
      colorScheme: const ColorScheme.light(
        primary: brandEmerald,
        secondary: brandNavy,
        surface: brandCard,
        error: brandError,
        onPrimary: Colors.white,
        onSecondary: Colors.white,
        onSurface: brandNavy,
      ),
      fontFamily: 'Roboto',
      appBarTheme: const AppBarTheme(
        backgroundColor: brandCard,
        elevation: 0,
        scrolledUnderElevation: 0,
        centerTitle: false,
        iconTheme: IconThemeData(color: brandNavy),
        titleTextStyle: TextStyle(
          color: brandNavy,
          fontSize: 18,
          fontWeight: FontWeight.w700,
          letterSpacing: -0.3,
        ),
      ),
      cardTheme: CardThemeData(
        color: brandCard,
        elevation: 0,
        margin: EdgeInsets.zero,
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(14),
          side: const BorderSide(color: brandBorder, width: 1),
        ),
      ),
      dividerTheme: const DividerThemeData(
        color: brandBorder,
        thickness: 1,
        space: 1,
      ),
      inputDecorationTheme: InputDecorationTheme(
        filled: true,
        fillColor: brandCard,
        hintStyle: const TextStyle(color: brandSlateLight, fontSize: 13),
        labelStyle: const TextStyle(color: brandSlate, fontSize: 13),
        border: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: brandBorder),
        ),
        enabledBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: brandBorder),
        ),
        focusedBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: brandEmerald, width: 1.5),
        ),
        errorBorder: OutlineInputBorder(
          borderRadius: BorderRadius.circular(10),
          borderSide: const BorderSide(color: brandError),
        ),
        contentPadding: const EdgeInsets.symmetric(horizontal: 14, vertical: 12),
      ),
      elevatedButtonTheme: ElevatedButtonThemeData(
        style: ElevatedButton.styleFrom(
          backgroundColor: brandNavy,
          foregroundColor: Colors.white,
          elevation: 0,
          padding: const EdgeInsets.symmetric(horizontal: 18, vertical: 13),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(10),
          ),
          textStyle: const TextStyle(
            fontSize: 14,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
      outlinedButtonTheme: OutlinedButtonThemeData(
        style: OutlinedButton.styleFrom(
          foregroundColor: brandNavy,
          side: const BorderSide(color: brandBorder, width: 1),
          padding: const EdgeInsets.symmetric(horizontal: 16, vertical: 12),
          shape: RoundedRectangleBorder(
            borderRadius: BorderRadius.circular(10),
          ),
          textStyle: const TextStyle(
            fontSize: 13,
            fontWeight: FontWeight.w600,
          ),
        ),
      ),
      chipTheme: ChipThemeData(
        backgroundColor: brandCard,
        selectedColor: brandMint,
        labelStyle: const TextStyle(fontSize: 12, color: brandSlate),
        secondaryLabelStyle: const TextStyle(
          fontSize: 12,
          fontWeight: FontWeight.w600,
          color: brandEmerald,
        ),
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(9),
          side: const BorderSide(color: brandBorder),
        ),
      ),
      snackBarTheme: SnackBarThemeData(
        behavior: SnackBarBehavior.floating,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(10)),
      ),
    );
  }
}
