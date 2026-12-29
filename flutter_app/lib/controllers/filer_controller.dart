import '../services/filer_service.dart';

/// MVC Controller for FBR Active Taxpayers List (ATL) verification.
class FilerController {
  Future<FilerResult> verifyTaxpayerStatus(String cnicOrNtn) {
    return FilerService.verifyStatus(cnicOrNtn);
  }
}
