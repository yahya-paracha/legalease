import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:legalease_app/config/theme.dart';
import 'package:legalease_app/screens/ai_assistant/ai_assistant_screen.dart';
import 'package:legalease_app/screens/auth/auth_screen.dart';
import 'package:legalease_app/screens/documents/documents_screen.dart';
import 'package:legalease_app/screens/filer/filer_status_screen.dart';
import 'package:legalease_app/screens/lawyer/lawyer_practice_screen.dart';
import 'package:legalease_app/screens/support/support_screen.dart';
import 'package:legalease_app/utils/validators.dart';

void main() {
  group('FormValidators field constraints', () {
    test('fullName enforces length and allowed characters', () {
      expect(FormValidators.fullName(''), isNotNull);
      expect(FormValidators.fullName('A'), isNotNull);
      expect(FormValidators.fullName('Ali123'), isNotNull);
      expect(FormValidators.fullName('Ali Raza Khan'), isNull);
      expect(FormValidators.fullName('Adv. Sana-ullah'), isNull);
    });

    test('email validates standard email format', () {
      expect(FormValidators.email(''), isNotNull);
      expect(FormValidators.email('not-an-email'), isNotNull);
      expect(FormValidators.email('user@legalease.pk'), isNull);
    });

    test('newPassword enforces min 8 chars with letter and digit', () {
      expect(FormValidators.newPassword('short1'), isNotNull);
      expect(FormValidators.newPassword('onlyletters'), isNotNull);
      expect(FormValidators.newPassword('12345678'), isNotNull);
      expect(FormValidators.newPassword('LegalEase123'), isNull);
    });

    test('pakistaniPhone validates 03XX and +92 formats', () {
      expect(FormValidators.pakistaniPhone(''), isNull);
      expect(FormValidators.pakistaniPhone('12345'), isNotNull);
      expect(FormValidators.pakistaniPhone('03001234567'), isNull);
      expect(FormValidators.pakistaniPhone('+92 300 1234567'), isNull);
    });

    test('cnicOrNtn enforces 13-digit CNIC and 7-15 digit NTN', () {
      expect(FormValidators.cnicOrNtn('12345', cnicOnly: false), isNotNull);
      expect(FormValidators.cnicOrNtn('7894561', cnicOnly: false), isNull);
      expect(FormValidators.cnicOrNtn('7894561', cnicOnly: true), isNotNull);
      expect(
        FormValidators.cnicOrNtn('42101-1234567-1', cnicOnly: true),
        isNull,
      );
    });

    test('pakistanIban validates 24-character PK IBAN', () {
      expect(FormValidators.pakistanIban(''), isNull);
      expect(FormValidators.pakistanIban('PK123'), isNotNull);
      expect(
        FormValidators.pakistanIban('PK36MEZN0002110101234567'),
        isNull,
      );
    });

    test('amountPkr and integerRange enforce numeric bounds', () {
      expect(
        FormValidators.amountPkr('200',
            label: 'Fee', min: 500, max: 250000),
        isNotNull,
      );
      expect(
        FormValidators.amountPkr('3500',
            label: 'Fee', min: 500, max: 250000),
        isNull,
      );
      expect(
        FormValidators.integerRange('70', label: 'Exp', min: 0, max: 65),
        isNotNull,
      );
      expect(
        FormValidators.integerRange('10', label: 'Exp', min: 0, max: 65),
        isNull,
      );
    });

    test('CnicInputFormatter formats 13 digits as XXXXX-XXXXXXX-X', () {
      const formatter = CnicInputFormatter(allowNtn: false);
      final result = formatter.formatEditUpdate(
        TextEditingValue.empty,
        const TextEditingValue(text: '4210112345671'),
      );
      expect(result.text, '42101-1234567-1');
    });
  });

  group('Core screens render cleanly without layout overflow', () {
    Widget wrap(Widget child) {
      return MaterialApp(
        theme: AppTheme.brandTheme,
        home: Scaffold(body: child),
      );
    }

    testWidgets('AuthScreen validates empty login form', (tester) async {
      await tester.pumpWidget(wrap(const AuthScreen()));
      await tester.tap(find.text('Log In to Portal'));
      await tester.pumpAndSettle();
      expect(find.text('Email address is required.'), findsOneWidget);
      expect(find.text('Password is required.'), findsOneWidget);
    });

    testWidgets('FilerStatusScreen renders and validates CNIC/NTN',
        (tester) async {
      await tester.pumpWidget(wrap(const FilerStatusScreen()));
      await tester.tap(find.text('Verify Tax Status'));
      await tester.pumpAndSettle();
      expect(
        find.text('Please enter a 13-digit CNIC number.'),
        findsOneWidget,
      );
    });

    testWidgets('AiAssistantScreen renders starter prompts & disclaimer',
        (tester) async {
      await tester.pumpWidget(wrap(const AiAssistantScreen()));
      await tester.pump();
      expect(find.text('LegalEase Statutory AI Assistant'), findsOneWidget);
      expect(find.text('Cheque Bounce (§ 489-F)'), findsOneWidget);
    });

    testWidgets('DocumentsScreen renders Vault and Draft Generator tabs',
        (tester) async {
      await tester.pumpWidget(wrap(const DocumentsScreen()));
      await tester.pump();
      expect(find.text('Draft Generator'), findsOneWidget);
    });

    testWidgets('LawyerPracticeScreen renders 3 practice tabs', (tester) async {
      await tester.pumpWidget(wrap(const LawyerPracticeScreen()));
      await tester.pump();
      expect(find.text('Chamber Profile'), findsOneWidget);
      expect(find.text('Availability'), findsOneWidget);
      expect(find.text('Bar Verification'), findsOneWidget);
    });

    testWidgets('SupportScreen renders ticket form and validates constraints',
        (tester) async {
      await tester.pumpWidget(wrap(const SupportScreen()));
      await tester.pump();
      await tester.tap(find.text('Submit Ticket'));
      await tester.pumpAndSettle();
      expect(find.text('Subject is required.'), findsOneWidget);
      expect(find.text('Description is required.'), findsOneWidget);
    });
  });
}
