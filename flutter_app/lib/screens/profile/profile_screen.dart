import 'package:flutter/material.dart';
import '../../config/theme.dart';
import '../../services/api_service.dart';
import '../../utils/validators.dart';
import '../../widgets/brand_widgets.dart';
import '../auth/auth_screen.dart';

class ProfileScreen extends StatefulWidget {
  const ProfileScreen({super.key});

  @override
  State<ProfileScreen> createState() => _ProfileScreenState();
}

class _ProfileScreenState extends State<ProfileScreen> {
  final ApiService _api = ApiService();
  final _profileFormKey = GlobalKey<FormState>();
  final _passwordFormKey = GlobalKey<FormState>();

  final _nameCtrl = TextEditingController();
  final _phoneCtrl = TextEditingController();
  final _areaCtrl = TextEditingController();
  final _passwordCtrl = TextEditingController();
  final _confirmPasswordCtrl = TextEditingController();

  String _selectedCity = 'Karachi';
  String _preferredLanguage = 'English';
  bool _notifyEmail = true;
  bool _notifyAppointments = true;
  bool _notifyMessages = true;

  bool _savingProfile = false;
  bool _savingPassword = false;
  bool _obscureNew = true;
  bool _obscureConfirm = true;

  @override
  void initState() {
    super.initState();
    _hydrate();
  }

  Future<void> _hydrate() async {
    final p = await _api.getCurrentUserProfile() ?? _api.currentProfile;
    if (mounted && p != null) {
      setState(() {
        _nameCtrl.text = p.fullName;
        _phoneCtrl.text = p.phone ?? '';
        _areaCtrl.text = p.area ?? '';
        if (p.city != null && FieldConstraints.pakistanCities.contains(p.city)) {
          _selectedCity = p.city!;
        }
        if (FieldConstraints.supportedLanguages.contains(p.preferredLanguage)) {
          _preferredLanguage = p.preferredLanguage;
        }
        _notifyEmail = p.notificationPreferences['email'] ?? true;
        _notifyAppointments = p.notificationPreferences['appointments'] ?? true;
        _notifyMessages = p.notificationPreferences['messages'] ?? true;
      });
    }
  }

  @override
  void dispose() {
    _nameCtrl.dispose();
    _phoneCtrl.dispose();
    _areaCtrl.dispose();
    _passwordCtrl.dispose();
    _confirmPasswordCtrl.dispose();
    super.dispose();
  }

  Future<void> _saveProfile() async {
    if (!_profileFormKey.currentState!.validate()) return;
    setState(() => _savingProfile = true);
    final res = await _api.updateProfile(
      fullName: _nameCtrl.text.trim(),
      phone: _phoneCtrl.text.trim(),
      city: _selectedCity,
      area: _areaCtrl.text.trim(),
      preferredLanguage: _preferredLanguage,
      notificationPreferences: {
        'email': _notifyEmail,
        'appointments': _notifyAppointments,
        'messages': _notifyMessages,
      },
    );
    if (!mounted) return;
    setState(() => _savingProfile = false);

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(res.ok
            ? (res.message ?? 'Profile saved!')
            : (res.error ?? 'Failed to save profile.')),
        backgroundColor: res.ok ? AppTheme.brandEmerald : AppTheme.brandError,
      ),
    );
  }

  Future<void> _changePassword() async {
    if (!_passwordFormKey.currentState!.validate()) return;
    setState(() => _savingPassword = true);
    final res = await _api.updatePassword(_passwordCtrl.text);
    if (!mounted) return;
    setState(() => _savingPassword = false);
    if (res.ok) {
      _passwordCtrl.clear();
      _confirmPasswordCtrl.clear();
    }

    ScaffoldMessenger.of(context).showSnackBar(
      SnackBar(
        content: Text(res.ok
            ? (res.message ?? 'Password updated!')
            : (res.error ?? 'Failed to update password.')),
        backgroundColor: res.ok ? AppTheme.brandEmerald : AppTheme.brandError,
      ),
    );
  }

  Future<void> _confirmSignOut() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        backgroundColor: Colors.white,
        shape: RoundedRectangleBorder(borderRadius: BorderRadius.circular(14)),
        title: const Text(
          'Sign Out of LegalEase?',
          style: TextStyle(
            fontSize: 16,
            fontWeight: FontWeight.w800,
            color: AppTheme.brandNavy,
          ),
        ),
        content: const Text(
          'You will need to log in again to access your consultations and document vault.',
          style: TextStyle(fontSize: 13, color: AppTheme.brandSlate),
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.pop(ctx, false),
            child: const Text('Cancel'),
          ),
          ElevatedButton(
            onPressed: () => Navigator.pop(ctx, true),
            style: ElevatedButton.styleFrom(backgroundColor: AppTheme.brandError),
            child: const Text('Sign Out'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;
    await _api.signOut();
    if (!mounted) return;
    Navigator.of(context).pushAndRemoveUntil(
      MaterialPageRoute(builder: (_) => const AuthScreen()),
      (_) => false,
    );
  }

  @override
  Widget build(BuildContext context) {
    final profile = _api.currentProfile;
    final strength = PasswordStrength.evaluate(_passwordCtrl.text);

    return SingleChildScrollView(
      child: ResponsivePageContainer(
        maxWidth: 740,
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            SectionHeaderBanner(
              icon: Icons.manage_accounts_outlined,
              title: profile?.fullName ?? 'Account Settings',
              subtitle:
                  '${profile?.email ?? ""} • ${(profile?.role ?? "citizen").toUpperCase()}',
            ),
            const SizedBox(height: 14),

            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Form(
                  key: _profileFormKey,
                  autovalidateMode: AutovalidateMode.onUserInteraction,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Text(
                        'Personal Profile & Preferences',
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w800,
                          color: AppTheme.brandNavy,
                        ),
                      ),
                      const SizedBox(height: 12),
                      TextFormField(
                        controller: _nameCtrl,
                        maxLength: FieldConstraints.nameMax,
                        decoration: const InputDecoration(
                          labelText: 'Full Name *',
                          prefixIcon: Icon(Icons.person_outline, size: 18),
                          counterText: '',
                        ),
                        validator: FormValidators.fullName,
                      ),
                      const SizedBox(height: 10),
                      LayoutBuilder(
                        builder: (_, constraints) {
                          final phoneField = TextFormField(
                            controller: _phoneCtrl,
                            keyboardType: TextInputType.phone,
                            inputFormatters: const [PakistanPhoneFormatter()],
                            decoration: const InputDecoration(
                              labelText: 'Phone Number',
                              hintText: '+92 300 1234567',
                              prefixIcon: Icon(Icons.phone_outlined, size: 18),
                            ),
                            validator: (v) => FormValidators.pakistaniPhone(v),
                          );
                          final cityField = DropdownButtonFormField<String>(
                            initialValue: _selectedCity,
                            isExpanded: true,
                            decoration: const InputDecoration(
                              labelText: 'City',
                              prefixIcon:
                                  Icon(Icons.location_city_outlined, size: 18),
                            ),
                            items: FieldConstraints.pakistanCities
                                .map((c) =>
                                    DropdownMenuItem(value: c, child: Text(c)))
                                .toList(),
                            onChanged: (v) {
                              if (v != null) setState(() => _selectedCity = v);
                            },
                          );
                          if (constraints.maxWidth < 460) {
                            return Column(
                              children: [
                                phoneField,
                                const SizedBox(height: 10),
                                cityField,
                              ],
                            );
                          }
                          return Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Expanded(child: phoneField),
                              const SizedBox(width: 10),
                              Expanded(child: cityField),
                            ],
                          );
                        },
                      ),
                      const SizedBox(height: 10),
                      LayoutBuilder(
                        builder: (_, constraints) {
                          final areaField = TextFormField(
                            controller: _areaCtrl,
                            maxLength: FieldConstraints.areaMax,
                            decoration: const InputDecoration(
                              labelText: 'Area / Sector (Optional)',
                              hintText: 'e.g. DHA Phase 6 / F-10',
                              prefixIcon:
                                  Icon(Icons.place_outlined, size: 18),
                              counterText: '',
                            ),
                          );
                          final langField = DropdownButtonFormField<String>(
                            initialValue: _preferredLanguage,
                            isExpanded: true,
                            decoration: const InputDecoration(
                              labelText: 'Preferred Language',
                              prefixIcon: Icon(Icons.translate, size: 18),
                            ),
                            items: FieldConstraints.supportedLanguages
                                .map((l) =>
                                    DropdownMenuItem(value: l, child: Text(l)))
                                .toList(),
                            onChanged: (v) {
                              if (v != null) {
                                setState(() => _preferredLanguage = v);
                              }
                            },
                          );
                          if (constraints.maxWidth < 460) {
                            return Column(
                              children: [
                                areaField,
                                const SizedBox(height: 10),
                                langField,
                              ],
                            );
                          }
                          return Row(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Expanded(child: areaField),
                              const SizedBox(width: 10),
                              Expanded(child: langField),
                            ],
                          );
                        },
                      ),
                      const SizedBox(height: 12),
                      const Divider(),
                      SwitchListTile(
                        contentPadding: EdgeInsets.zero,
                        activeThumbColor: AppTheme.brandEmerald,
                        title: const Text('Appointment Reminders',
                            style: TextStyle(
                                fontSize: 13, fontWeight: FontWeight.w600)),
                        value: _notifyAppointments,
                        onChanged: (v) =>
                            setState(() => _notifyAppointments = v),
                      ),
                      SwitchListTile(
                        contentPadding: EdgeInsets.zero,
                        activeThumbColor: AppTheme.brandEmerald,
                        title: const Text('Consultation Messages',
                            style: TextStyle(
                                fontSize: 13, fontWeight: FontWeight.w600)),
                        value: _notifyMessages,
                        onChanged: (v) => setState(() => _notifyMessages = v),
                      ),
                      SwitchListTile(
                        contentPadding: EdgeInsets.zero,
                        activeThumbColor: AppTheme.brandEmerald,
                        title: const Text('Email Notifications',
                            style: TextStyle(
                                fontSize: 13, fontWeight: FontWeight.w600)),
                        value: _notifyEmail,
                        onChanged: (v) => setState(() => _notifyEmail = v),
                      ),
                      const SizedBox(height: 10),
                      ElevatedButton(
                        onPressed: _savingProfile ? null : _saveProfile,
                        style: ElevatedButton.styleFrom(
                          backgroundColor: AppTheme.brandEmerald,
                        ),
                        child: Text(_savingProfile
                            ? 'Saving...'
                            : 'Save Profile Changes'),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            const SizedBox(height: 14),

            Card(
              child: Padding(
                padding: const EdgeInsets.all(16),
                child: Form(
                  key: _passwordFormKey,
                  autovalidateMode: AutovalidateMode.onUserInteraction,
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      const Text(
                        'Security & Password',
                        style: TextStyle(
                          fontSize: 14,
                          fontWeight: FontWeight.w800,
                          color: AppTheme.brandNavy,
                        ),
                      ),
                      const SizedBox(height: 10),
                      TextFormField(
                        controller: _passwordCtrl,
                        obscureText: _obscureNew,
                        maxLength: FieldConstraints.passwordMax,
                        onChanged: (_) => setState(() {}),
                        decoration: InputDecoration(
                          labelText: 'New Password (min 8 chars) *',
                          prefixIcon: const Icon(Icons.lock_outline, size: 18),
                          counterText: '',
                          suffixIcon: IconButton(
                            icon: Icon(
                              _obscureNew
                                  ? Icons.visibility_outlined
                                  : Icons.visibility_off_outlined,
                              size: 18,
                            ),
                            onPressed: () =>
                                setState(() => _obscureNew = !_obscureNew),
                          ),
                        ),
                        validator: FormValidators.newPassword,
                      ),
                      if (strength.level != PasswordStrengthLevel.empty) ...[
                        const SizedBox(height: 6),
                        ClipRRect(
                          borderRadius: BorderRadius.circular(4),
                          child: LinearProgressIndicator(
                            value: strength.progress,
                            minHeight: 5,
                            backgroundColor: AppTheme.brandBorder,
                            valueColor: AlwaysStoppedAnimation(strength.color),
                          ),
                        ),
                        const SizedBox(height: 4),
                        Text(
                          strength.label,
                          style: TextStyle(
                            fontSize: 11,
                            fontWeight: FontWeight.w600,
                            color: strength.color,
                          ),
                        ),
                      ],
                      const SizedBox(height: 10),
                      TextFormField(
                        controller: _confirmPasswordCtrl,
                        obscureText: _obscureConfirm,
                        maxLength: FieldConstraints.passwordMax,
                        decoration: InputDecoration(
                          labelText: 'Confirm New Password *',
                          prefixIcon: const Icon(Icons.verified_user_outlined,
                              size: 18),
                          counterText: '',
                          suffixIcon: IconButton(
                            icon: Icon(
                              _obscureConfirm
                                  ? Icons.visibility_outlined
                                  : Icons.visibility_off_outlined,
                              size: 18,
                            ),
                            onPressed: () => setState(
                                () => _obscureConfirm = !_obscureConfirm),
                          ),
                        ),
                        validator: (v) => FormValidators.confirmPassword(
                          v,
                          _passwordCtrl.text,
                        ),
                      ),
                      const SizedBox(height: 12),
                      OutlinedButton(
                        onPressed: _savingPassword ? null : _changePassword,
                        child: Text(_savingPassword
                            ? 'Updating...'
                            : 'Update Password'),
                      ),
                    ],
                  ),
                ),
              ),
            ),
            const SizedBox(height: 14),

            Card(
              child: ListTile(
                leading: const Icon(Icons.logout, color: AppTheme.brandError),
                title: const Text(
                  'Sign Out',
                  style: TextStyle(
                    fontSize: 13.5,
                    fontWeight: FontWeight.w700,
                    color: AppTheme.brandError,
                  ),
                ),
                subtitle: const Text(
                  'Sign out of your LegalEase account on this device',
                  style: TextStyle(fontSize: 11.5, color: AppTheme.brandSlate),
                ),
                onTap: _confirmSignOut,
              ),
            ),
          ],
        ),
      ),
    );
  }
}
