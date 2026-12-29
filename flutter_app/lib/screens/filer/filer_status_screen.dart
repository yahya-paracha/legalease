import 'package:flutter/material.dart';
import '../../config/theme.dart';
import '../../services/filer_service.dart';
import '../../utils/validators.dart';
import '../../widgets/brand_widgets.dart';

class FilerStatusScreen extends StatefulWidget {
  const FilerStatusScreen({super.key});

  @override
  State<FilerStatusScreen> createState() => _FilerStatusScreenState();
}

class _FilerStatusScreenState extends State<FilerStatusScreen> {
  final _formKey = GlobalKey<FormState>();
  final TextEditingController _queryController = TextEditingController();
  bool _isLoading = false;
  FilerResult? _result;
  final List<String> _recentQueries = [];

  @override
  void dispose() {
    _queryController.dispose();
    super.dispose();
  }

  Future<void> _handleCheck([String? overrideQuery]) async {
    if (overrideQuery != null) {
      _queryController.text = overrideQuery;
    }
    if (!_formKey.currentState!.validate()) return;

    final query = _queryController.text.trim();
    setState(() {
      _isLoading = true;
      _result = null;
    });

    final res = await FilerService.verifyStatus(query);
    if (mounted) {
      setState(() {
        _result = res;
        _isLoading = false;
        _recentQueries.remove(query);
        _recentQueries.insert(0, query);
        if (_recentQueries.length > 5) _recentQueries.removeLast();
      });
    }
  }

  @override
  Widget build(BuildContext context) {
    return SingleChildScrollView(
      child: ResponsivePageContainer(
        maxWidth: 820,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const SectionHeaderBanner(
              icon: Icons.verified_user_outlined,
              title: 'FBR Active Taxpayer (ATL) Verification',
              subtitle:
                  'Verify CNIC or NTN taxpayer status directly against the active LegalEase FBR ATL dataset to check statutory withholding tax rates.',
            ),
            const SizedBox(height: 14),

            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Form(
                  key: _formKey,
                  autovalidateMode: AutovalidateMode.onUserInteraction,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Text(
                        'Enter 13-Digit Pakistani CNIC',
                        style: TextStyle(
                          fontSize: 13,
                          fontWeight: FontWeight.w700,
                          color: AppTheme.brandNavy,
                        ),
                      ),
                      const SizedBox(height: 8),
                      TextFormField(
                        controller: _queryController,
                        keyboardType: TextInputType.number,
                        textInputAction: TextInputAction.search,
                        inputFormatters: const [
                          CnicInputFormatter(allowNtn: false),
                        ],
                        onFieldSubmitted: (_) => _handleCheck(),
                        decoration: InputDecoration(
                          hintText: 'e.g. 42101-1234567-1',
                          prefixIcon:
                              const Icon(Icons.badge_outlined, size: 19),
                          suffixIcon: _queryController.text.isNotEmpty
                              ? IconButton(
                                  icon: const Icon(Icons.close, size: 17),
                                  onPressed: () {
                                    _queryController.clear();
                                    setState(() => _result = null);
                                  },
                                )
                              : null,
                        ),
                        validator: (v) =>
                            FormValidators.cnicOrNtn(v, cnicOnly: true),
                      ),
                      const SizedBox(height: 12),
                      ElevatedButton.icon(
                        onPressed: _isLoading ? null : () => _handleCheck(),
                        icon: _isLoading
                            ? const SizedBox(
                                width: 15,
                                height: 15,
                                child: CircularProgressIndicator(
                                  strokeWidth: 2,
                                  color: Colors.white,
                                ),
                              )
                            : const Icon(Icons.search, size: 17),
                        label: Text(_isLoading
                            ? 'Checking ATL Records...'
                            : 'Verify Tax Status'),
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppTheme.brandEmerald,
                        ),
                      ),
                      if (_recentQueries.isNotEmpty) ...[
                        const SizedBox(height: 12),
                        const Text(
                          'Recent Lookups',
                          style: TextStyle(
                            fontSize: 11.5,
                            fontWeight: FontWeight.w700,
                            color: AppTheme.brandSlate,
                          ),
                        ),
                        const SizedBox(height: 6),
                        Wrap(
                          spacing: 6,
                          runSpacing: 6,
                          children: _recentQueries
                              .map(
                                (q) => ActionChip(
                                  label: Text(q,
                                      style: const TextStyle(fontSize: 11.5)),
                                  onPressed: () => _handleCheck(q),
                                ),
                              )
                              .toList(),
                        ),
                      ],
                    ],
                  ),
                ),
              ),
            ),

            if (_result != null) ...[
              const SizedBox(height: 14),
              if (!_result!.ok)
                Container(
                  padding: const EdgeInsets.all(14),
                  decoration: BoxDecoration(
                    color: AppTheme.brandErrorBg,
                    borderRadius: BorderRadius.circular(12),
                    border:
                        Border.all(color: AppTheme.brandError.withAlpha(70)),
                  ),
                  child: Row(
                    children: [
                      const Icon(Icons.error_outline,
                          color: AppTheme.brandError, size: 20),
                      const SizedBox(width: 10),
                      Expanded(
                        child: Text(
                          _result!.error ?? _result!.statusText,
                          style: const TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.w600,
                            color: AppTheme.brandError,
                          ),
                        ),
                      ),
                    ],
                  ),
                )
              else
                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(16),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Expanded(
                              child: Text(
                                _result!.isFiler
                                    ? 'ACTIVE TAXPAYER (FILER)'
                                    : 'INACTIVE / NON-FILER',
                                style: TextStyle(
                                  fontSize: 15,
                                  fontWeight: FontWeight.w800,
                                  color: _result!.isFiler
                                      ? AppTheme.brandEmerald
                                      : AppTheme.brandError,
                                ),
                              ),
                            ),
                            Icon(
                              _result!.isFiler
                                  ? Icons.check_circle
                                  : Icons.warning_amber_rounded,
                              color: _result!.isFiler
                                  ? AppTheme.brandEmerald
                                  : AppTheme.brandError,
                              size: 24,
                            ),
                          ],
                        ),
                        const Divider(height: 22),
                        _infoRow('Identifier', _result!.identifier),
                        if (_result!.category != null)
                          _infoRow('Category', _result!.category!),
                        if (_result!.filingDate != null)
                          _infoRow('Tax Year', _result!.filingDate!),
                        if (_result!.source != null)
                          _infoRow('Source', _result!.source!),
                        if (_result!.datasetName != null)
                          _infoRow('Dataset', _result!.datasetName!),
                        const SizedBox(height: 12),
                        Text(
                          _result!.isFiler
                              ? 'Active Statutory Benefits:'
                              : 'Non-Filer Tax Implications:',
                          style: const TextStyle(
                            fontSize: 13,
                            fontWeight: FontWeight.w700,
                            color: AppTheme.brandNavy,
                          ),
                        ),
                        const SizedBox(height: 8),
                        ..._result!.benefits.map(
                          (b) => Padding(
                            padding: const EdgeInsets.only(bottom: 6),
                            child: Row(
                              crossAxisAlignment: CrossAxisAlignment.start,
                              children: [
                                Icon(
                                  _result!.isFiler
                                      ? Icons.check_circle_outline
                                      : Icons.arrow_right,
                                  size: 15,
                                  color: _result!.isFiler
                                      ? AppTheme.brandEmerald
                                      : AppTheme.brandWarning,
                                ),
                                const SizedBox(width: 6),
                                Expanded(
                                  child: Text(
                                    b,
                                    style: const TextStyle(
                                      fontSize: 12,
                                      color: AppTheme.brandSlate,
                                      height: 1.35,
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                        ),
                        if (!_result!.isFiler) ...[
                          const Divider(height: 22),
                          const Text(
                            'How to Become an Active Filer in Pakistan (FBR Iris):',
                            style: TextStyle(
                              fontSize: 13,
                              fontWeight: FontWeight.w800,
                              color: AppTheme.brandNavy,
                            ),
                          ),
                          const SizedBox(height: 8),
                          ...[
                            '1. Register on FBR Iris Portal (iris.fbr.gov.pk) using your 13-digit CNIC, registered SIM, and email.',
                            '2. Complete E-Enrollment (Form 181) with your residential address and bank IBAN.',
                            '3. File your Annual Income Tax Return (Form 114) declaring salary, business, or other income.',
                            '4. Submit your Wealth Statement (Section 116) reconciling assets and annual expenses.',
                            '5. Pay the PKR 1,000 ATL Surcharge (PSID challan) if filing after deadline to appear on the Active Taxpayers List.',
                          ].map(
                            (step) => Padding(
                              padding: const EdgeInsets.only(bottom: 6),
                              child: Text(
                                step,
                                style: const TextStyle(
                                  fontSize: 12,
                                  color: AppTheme.brandNavy,
                                  height: 1.4,
                                ),
                              ),
                            ),
                          ),
                        ],
                      ],
                    ),
                  ),
                ),
            ],
          ],
        ),
      ),
    );
  }

  Widget _infoRow(String label, String value) {
    return Padding(
      padding: const EdgeInsets.only(bottom: 7),
      child: Row(
        mainAxisAlignment: MainAxisAlignment.spaceBetween,
        children: [
          Text(label,
              style:
                  const TextStyle(fontSize: 12, color: AppTheme.brandSlate)),
          const SizedBox(width: 12),
          Flexible(
            child: Text(
              value,
              textAlign: TextAlign.right,
              style: const TextStyle(
                fontSize: 12,
                fontWeight: FontWeight.w700,
                color: AppTheme.brandNavy,
              ),
            ),
          ),
        ],
      ),
    );
  }
}
