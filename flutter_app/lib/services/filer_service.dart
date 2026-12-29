import 'dart:convert';
import 'package:flutter/foundation.dart';
import 'package:http/http.dart' as http;
import '../config/env.dart';

class FilerResult {
  final bool ok;
  final bool isFiler;
  final String identifier;
  final String? name;
  final String? category;
  final String? filingDate;
  final String? datasetName;
  final String? source;
  final String statusText;
  final String? error;
  final List<String> benefits;

  FilerResult({
    this.ok = true,
    required this.isFiler,
    required this.identifier,
    this.name,
    this.category,
    this.filingDate,
    this.datasetName,
    this.source,
    required this.statusText,
    this.error,
    required this.benefits,
  });
}

class FilerService {
  static Future<FilerResult> verifyStatus(String query) async {
    final cleanQuery = query.replaceAll(RegExp(r'[^0-9]'), '').trim();

    if (cleanQuery.length < 7 || cleanQuery.length > 15) {
      return FilerResult(
        ok: false,
        isFiler: false,
        identifier: query,
        statusText: 'Invalid CNIC or NTN format',
        error: 'Please enter a valid 13-digit CNIC or 7+ digit NTN.',
        benefits: [],
      );
    }

    try {
      final url = Uri.parse(
        '${AppEnv.activeServerUrl}/api/filer-check?query=${Uri.encodeQueryComponent(cleanQuery)}',
      );
      final res = await http.get(url).timeout(const Duration(seconds: 12));
      final data = jsonDecode(res.body) as Map<String, dynamic>;

      if (res.statusCode == 200) {
        final bool active = (data['isFiler'] ?? data['active'] ?? false) == true;
        return FilerResult(
          ok: true,
          isFiler: active,
          identifier: data['identifier']?.toString() ?? query,
          name: data['name']?.toString(),
          category: cleanQuery.length == 13
              ? 'Individual Taxpayer (CNIC)'
              : 'Business / AOP (NTN)',
          filingDate: data['filingDate']?.toString() ?? 'Current Tax Year',
          datasetName: data['datasetName']?.toString(),
          source: data['source']?.toString() ?? 'FBR Active Taxpayers List',
          statusText: active
              ? 'Active Taxpayer (ATL Verified)'
              : 'Non-Filer / Not Found in Active ATL',
          benefits: _getFilerBenefits(active),
        );
      }

      return FilerResult(
        ok: false,
        isFiler: false,
        identifier: query,
        statusText: 'Lookup Error',
        error: data['error']?.toString() ?? 'Server returned HTTP ${res.statusCode}',
        benefits: [],
      );
    } catch (e) {
      debugPrint('Backend filer API check failed: $e');
      return FilerResult(
        ok: false,
        isFiler: false,
        identifier: query,
        statusText: 'Connection Error',
        error:
            'Could not reach the LegalEase FBR verification service. Please check your internet connection and try again.',
        benefits: [],
      );
    }
  }

  static List<String> _getFilerBenefits(bool isFiler) {
    if (isFiler) {
      return [
        'Reduced Advance Tax on Property Purchase & Sale (Sections 236C & 236K)',
        'Exempt from 0.6% Cash Withdrawal Tax over PKR 50,000/day (Section 231AB)',
        '50% Lower Motor Vehicle Registration and Annual Token Tax',
        'Standard 15% Withholding Tax on Bank Profits & Dividends (vs 30-35% for non-filers)',
        'Eligible for Government Tenders & Commercial Registrations',
      ];
    }
    return [
      'Subject to 100%–200% Higher Withholding Taxes on Property & Banking Transactions',
      '30%–35% Withholding Tax on Bank Profit and Dividends',
      'Double Advance Tax on Vehicle Registration and Token Renewals',
      'Consider consulting a verified Tax Advocate in the Lawyers tab to file your FBR return',
    ];
  }
}
