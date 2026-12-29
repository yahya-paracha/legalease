import 'package:flutter/material.dart';
import '../../config/theme.dart';
import '../../controllers/auth_controller.dart';
import '../../utils/validators.dart';
import '../../widgets/brand_widgets.dart';
import '../main_navigation_screen.dart';

class AuthScreen extends StatefulWidget {
  const AuthScreen({super.key});

  @override
  State<AuthScreen> createState() => _AuthScreenState();
}

class _AuthScreenState extends State<AuthScreen> {
  final AuthController _auth = AuthController();
  final _formKey = GlobalKey<FormState>();

  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _confirmPasswordController = TextEditingController();
  final _nameController = TextEditingController();
  final _phoneController = TextEditingController();

  bool _isLogin = true;
  bool _isLoading = false;
  bool _obscurePassword = true;
  bool _obscureConfirm = true;
  String _selectedRole = 'citizen';
  String _selectedCity = 'Karachi';
  String? _errorMessage;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    _confirmPasswordController.dispose();
    _nameController.dispose();
    _phoneController.dispose();
    super.dispose();
  }

  Future<void> _submit() async {
    if (!_formKey.currentState!.validate()) return;

    setState(() {
      _isLoading = true;
      _errorMessage = null;
    });

    try {
      if (_isLogin) {
        await _auth.login(
          email: _emailController.text.trim().toLowerCase(),
          password: _passwordController.text,
        );
      } else {
        await _auth.register(
          email: _emailController.text.trim().toLowerCase(),
          password: _passwordController.text,
          fullName: _nameController.text.trim(),
          role: _selectedRole,
          phone: _phoneController.text.trim(),
          city: _selectedCity,
        );
      }

      if (!mounted) return;
      Navigator.of(context).pushReplacement(
        MaterialPageRoute(builder: (_) => const MainNavigationScreen()),
      );
    } catch (e) {
      if (mounted) {
        setState(() {
          _errorMessage = e.toString().replaceFirst('Exception: ', '');
        });
      }
    } finally {
      if (mounted) setState(() => _isLoading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final strength = PasswordStrength.evaluate(_passwordController.text);

    return Scaffold(
      backgroundColor: AppTheme.brandBackground,
      body: SafeArea(
        child: SingleChildScrollView(
          child: ResponsivePageContainer(
            maxWidth: 480,
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: 4),
                  child: Align(
                    alignment: Alignment.centerLeft,
                    child: LegalEaseWordmark(iconSize: 34, fontSize: 21),
                  ),
                ),
                const SizedBox(height: 16),

                Container(
                  padding: const EdgeInsets.all(20),
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(
                      colors: [AppTheme.brandNavy, AppTheme.brandNavyLight],
                      begin: Alignment.topLeft,
                      end: Alignment.bottomRight,
                    ),
                    borderRadius: BorderRadius.circular(16),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Container(
                        padding: const EdgeInsets.symmetric(
                            horizontal: 10, vertical: 4),
                        decoration: BoxDecoration(
                          color: AppTheme.brandEmerald.withAlpha(45),
                          borderRadius: BorderRadius.circular(20),
                        ),
                        child: const Text(
                          'PAKISTAN LEGALTECH PORTAL',
                          style: TextStyle(
                            fontSize: 10,
                            fontWeight: FontWeight.w800,
                            color: Colors.white,
                            letterSpacing: 0.5,
                          ),
                        ),
                      ),
                      const SizedBox(height: 10),
                      Text(
                        _isLogin
                            ? 'Welcome back to LegalEase'
                            : 'Create your LegalEase account',
                        style: const TextStyle(
                          fontSize: 20,
                          fontWeight: FontWeight.w800,
                          color: Colors.white,
                          letterSpacing: -0.3,
                        ),
                      ),
                      const SizedBox(height: 4),
                      Text(
                        _isLogin
                            ? 'Sign in to access Pakistani statutory AI legal guidance, verified advocates, document drafting, and video chambers.'
                            : 'Join as a Citizen seeking legal clarity or a verified Bar Council Advocate offering consultations.',
                        style: TextStyle(
                          fontSize: 12,
                          color: Colors.white.withAlpha(210),
                          height: 1.4,
                        ),
                      ),
                    ],
                  ),
                ),
                const SizedBox(height: 18),

                Card(
                  child: Padding(
                    padding: const EdgeInsets.all(18),
                    child: Form(
                      key: _formKey,
                      autovalidateMode: AutovalidateMode.onUserInteraction,
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.stretch,
                        children: [
                          // Segmented Switch
                          Container(
                            padding: const EdgeInsets.all(4),
                            decoration: BoxDecoration(
                              color: AppTheme.brandBackground,
                              borderRadius: BorderRadius.circular(10),
                              border: Border.all(color: AppTheme.brandBorder),
                            ),
                            child: Row(
                              children: [
                                Expanded(
                                  child: GestureDetector(
                                    onTap: () => setState(() {
                                      _isLogin = true;
                                      _errorMessage = null;
                                    }),
                                    child: Container(
                                      padding: const EdgeInsets.symmetric(
                                          vertical: 9),
                                      decoration: BoxDecoration(
                                        color: _isLogin
                                            ? AppTheme.brandNavy
                                            : Colors.transparent,
                                        borderRadius: BorderRadius.circular(8),
                                      ),
                                      child: Text(
                                        'Log In',
                                        textAlign: TextAlign.center,
                                        style: TextStyle(
                                          fontSize: 13,
                                          fontWeight: FontWeight.w700,
                                          color: _isLogin
                                              ? Colors.white
                                              : AppTheme.brandSlate,
                                        ),
                                      ),
                                    ),
                                  ),
                                ),
                                Expanded(
                                  child: GestureDetector(
                                    onTap: () => setState(() {
                                      _isLogin = false;
                                      _errorMessage = null;
                                    }),
                                    child: Container(
                                      padding: const EdgeInsets.symmetric(
                                          vertical: 9),
                                      decoration: BoxDecoration(
                                        color: !_isLogin
                                            ? AppTheme.brandNavy
                                            : Colors.transparent,
                                        borderRadius: BorderRadius.circular(8),
                                      ),
                                      child: Text(
                                        'Create Account',
                                        textAlign: TextAlign.center,
                                        style: TextStyle(
                                          fontSize: 13,
                                          fontWeight: FontWeight.w700,
                                          color: !_isLogin
                                              ? Colors.white
                                              : AppTheme.brandSlate,
                                        ),
                                      ),
                                    ),
                                  ),
                                ),
                              ],
                            ),
                          ),
                          const SizedBox(height: 18),

                          if (_errorMessage != null) ...[
                            Container(
                              padding: const EdgeInsets.all(12),
                              decoration: BoxDecoration(
                                color: AppTheme.brandErrorBg,
                                borderRadius: BorderRadius.circular(10),
                                border: Border.all(
                                  color: AppTheme.brandError.withAlpha(70),
                                ),
                              ),
                              child: Row(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  const Icon(Icons.error_outline,
                                      color: AppTheme.brandError, size: 18),
                                  const SizedBox(width: 8),
                                  Expanded(
                                    child: Text(
                                      _errorMessage!,
                                      style: const TextStyle(
                                        fontSize: 12,
                                        color: AppTheme.brandError,
                                        fontWeight: FontWeight.w500,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ),
                            const SizedBox(height: 14),
                          ],

                          if (!_isLogin) ...[
                            const Text(
                              'Account Role',
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w700,
                                color: AppTheme.brandNavy,
                              ),
                            ),
                            const SizedBox(height: 8),
                            Row(
                              children: [
                                Expanded(
                                  child: _roleOption(
                                    value: 'citizen',
                                    title: 'Citizen',
                                    subtitle: 'Seek legal help',
                                    icon: Icons.person_outline,
                                  ),
                                ),
                                const SizedBox(width: 10),
                                Expanded(
                                  child: _roleOption(
                                    value: 'lawyer',
                                    title: 'Advocate',
                                    subtitle: 'Practice portal',
                                    icon: Icons.gavel_outlined,
                                  ),
                                ),
                              ],
                            ),
                            const SizedBox(height: 14),

                            TextFormField(
                              controller: _nameController,
                              maxLength: FieldConstraints.nameMax,
                              textCapitalization: TextCapitalization.words,
                              textInputAction: TextInputAction.next,
                              decoration: const InputDecoration(
                                labelText: 'Full Name *',
                                hintText: 'e.g. Ali Raza Khan',
                                prefixIcon:
                                    Icon(Icons.badge_outlined, size: 19),
                                counterText: '',
                              ),
                              validator: (v) =>
                                  _isLogin ? null : FormValidators.fullName(v),
                            ),
                            const SizedBox(height: 12),

                            LayoutBuilder(
                              builder: (_, constraints) {
                                final phoneField = TextFormField(
                                  controller: _phoneController,
                                  keyboardType: TextInputType.phone,
                                  textInputAction: TextInputAction.next,
                                  inputFormatters: const [
                                    PakistanPhoneFormatter(),
                                  ],
                                  decoration: const InputDecoration(
                                    labelText: 'Phone (Pakistan)',
                                    hintText: '+92 300 1234567',
                                    prefixIcon:
                                        Icon(Icons.phone_outlined, size: 18),
                                  ),
                                  validator: (v) => _isLogin
                                      ? null
                                      : FormValidators.pakistaniPhone(v),
                                );

                                final cityField =
                                    DropdownButtonFormField<String>(
                                  initialValue: _selectedCity,
                                  isExpanded: true,
                                  decoration: const InputDecoration(
                                    labelText: 'City *',
                                    prefixIcon: Icon(
                                        Icons.location_city_outlined,
                                        size: 18),
                                  ),
                                  items: FieldConstraints.pakistanCities
                                      .map((c) => DropdownMenuItem(
                                            value: c,
                                            child: Text(c,
                                                overflow:
                                                    TextOverflow.ellipsis),
                                          ))
                                      .toList(),
                                  onChanged: (v) {
                                    if (v != null) {
                                      setState(() => _selectedCity = v);
                                    }
                                  },
                                );

                                if (constraints.maxWidth < 380) {
                                  return Column(
                                    children: [
                                      phoneField,
                                      const SizedBox(height: 12),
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
                            const SizedBox(height: 12),
                          ],

                          TextFormField(
                            controller: _emailController,
                            keyboardType: TextInputType.emailAddress,
                            maxLength: FieldConstraints.emailMax,
                            textInputAction: TextInputAction.next,
                            decoration: const InputDecoration(
                              labelText: 'Email Address *',
                              hintText: 'you@example.com',
                              prefixIcon: Icon(Icons.email_outlined, size: 19),
                              counterText: '',
                            ),
                            validator: FormValidators.email,
                          ),
                          const SizedBox(height: 12),

                          TextFormField(
                            controller: _passwordController,
                            obscureText: _obscurePassword,
                            maxLength: FieldConstraints.passwordMax,
                            textInputAction: _isLogin
                                ? TextInputAction.done
                                : TextInputAction.next,
                            onChanged: (_) {
                              if (!_isLogin) setState(() {});
                            },
                            onFieldSubmitted: (_) {
                              if (_isLogin) _submit();
                            },
                            decoration: InputDecoration(
                              labelText: 'Password *',
                              hintText: _isLogin
                                  ? '••••••••'
                                  : 'Min 8 chars, letters & numbers',
                              prefixIcon:
                                  const Icon(Icons.lock_outline, size: 19),
                              counterText: '',
                              suffixIcon: IconButton(
                                icon: Icon(
                                  _obscurePassword
                                      ? Icons.visibility_outlined
                                      : Icons.visibility_off_outlined,
                                  size: 19,
                                  color: AppTheme.brandSlate,
                                ),
                                onPressed: () => setState(
                                    () => _obscurePassword = !_obscurePassword),
                              ),
                            ),
                            validator: (v) => _isLogin
                                ? FormValidators.loginPassword(v)
                                : FormValidators.newPassword(v),
                          ),

                          if (!_isLogin &&
                              strength.level !=
                                  PasswordStrengthLevel.empty) ...[
                            const SizedBox(height: 6),
                            ClipRRect(
                              borderRadius: BorderRadius.circular(4),
                              child: LinearProgressIndicator(
                                value: strength.progress,
                                minHeight: 5,
                                backgroundColor: AppTheme.brandBorder,
                                valueColor:
                                    AlwaysStoppedAnimation(strength.color),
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

                          if (!_isLogin) ...[
                            const SizedBox(height: 12),
                            TextFormField(
                              controller: _confirmPasswordController,
                              obscureText: _obscureConfirm,
                              maxLength: FieldConstraints.passwordMax,
                              textInputAction: TextInputAction.done,
                              onFieldSubmitted: (_) => _submit(),
                              decoration: InputDecoration(
                                labelText: 'Confirm Password *',
                                hintText: 'Re-enter your password',
                                prefixIcon: const Icon(
                                    Icons.verified_user_outlined,
                                    size: 19),
                                counterText: '',
                                suffixIcon: IconButton(
                                  icon: Icon(
                                    _obscureConfirm
                                        ? Icons.visibility_outlined
                                        : Icons.visibility_off_outlined,
                                    size: 19,
                                    color: AppTheme.brandSlate,
                                  ),
                                  onPressed: () => setState(
                                      () => _obscureConfirm = !_obscureConfirm),
                                ),
                              ),
                              validator: (v) => FormValidators.confirmPassword(
                                v,
                                _passwordController.text,
                              ),
                            ),
                          ],

                          const SizedBox(height: 20),

                          ElevatedButton(
                            onPressed: _isLoading ? null : _submit,
                            style: ElevatedButton.styleFrom(
                              backgroundColor: AppTheme.brandEmerald,
                              padding: const EdgeInsets.symmetric(vertical: 14),
                            ),
                            child: _isLoading
                                ? const SizedBox(
                                    width: 18,
                                    height: 18,
                                    child: CircularProgressIndicator(
                                      strokeWidth: 2.2,
                                      color: Colors.white,
                                    ),
                                  )
                                : Text(_isLogin
                                    ? 'Log In to Portal'
                                    : 'Create Account'),
                          ),
                        ],
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        ),
      ),
    );
  }

  Widget _roleOption({
    required String value,
    required String title,
    required String subtitle,
    required IconData icon,
  }) {
    final selected = _selectedRole == value;
    return InkWell(
      onTap: () => setState(() => _selectedRole = value),
      borderRadius: BorderRadius.circular(10),
      child: Container(
        padding: const EdgeInsets.symmetric(vertical: 10, horizontal: 12),
        decoration: BoxDecoration(
          color: selected ? AppTheme.brandMint : Colors.white,
          borderRadius: BorderRadius.circular(10),
          border: Border.all(
            color: selected ? AppTheme.brandEmerald : AppTheme.brandBorder,
            width: selected ? 1.5 : 1,
          ),
        ),
        child: Row(
          children: [
            Icon(
              icon,
              size: 18,
              color: selected ? AppTheme.brandEmerald : AppTheme.brandSlate,
            ),
            const SizedBox(width: 8),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    title,
                    overflow: TextOverflow.ellipsis,
                    style: TextStyle(
                      fontSize: 13,
                      fontWeight: FontWeight.w700,
                      color:
                          selected ? AppTheme.brandNavy : AppTheme.brandSlate,
                    ),
                  ),
                  Text(
                    subtitle,
                    overflow: TextOverflow.ellipsis,
                    style: const TextStyle(
                        fontSize: 10.5, color: AppTheme.brandSlate),
                  ),
                ],
              ),
            ),
          ],
        ),
      ),
    );
  }
}
