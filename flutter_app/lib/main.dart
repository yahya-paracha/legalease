import 'package:flutter/material.dart';
import 'config/theme.dart';
import 'screens/splash_screen.dart';
import 'services/api_service.dart';

void main() async {
  WidgetsFlutterBinding.ensureInitialized();

  try {
    await ApiService.initialize();
  } catch (e) {
    debugPrint('API initialization handled: $e');
  }

  runApp(const LegalEaseApp());
}

class LegalEaseApp extends StatelessWidget {
  const LegalEaseApp({super.key});

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'LegalEase Pakistan',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.brandTheme,
      home: const SplashScreen(),
    );
  }
}
