class AppEnv {
  static const String productionServerUrl = 'https://legaleasehelp.cloud';

  /// Optional compile-time override via:
  ///   flutter build apk --dart-define=API_BASE_URL=https://legaleasehelp.cloud
  static const String _compiledBaseUrl = String.fromEnvironment(
    'API_BASE_URL',
    defaultValue: '',
  );

  static String get activeServerUrl {
    if (_compiledBaseUrl.isNotEmpty) {
      var trimmed = _compiledBaseUrl.trim();
      while (trimmed.endsWith('/')) {
        trimmed = trimmed.substring(0, trimmed.length - 1);
      }
      return trimmed;
    }
    return productionServerUrl;
  }
}
