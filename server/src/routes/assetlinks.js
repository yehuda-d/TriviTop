const { Router } = require('express');

// Android App Links: lets https://<server>/invite/CODE open TriviTop directly (no browser hop).
// Fingerprints (SHA-256) of every key that signs the app: Play app signing (current, previous, PQC)
// and the EAS upload key (internal APK builds). Public values, from Play Console → App signing.
const FINGERPRINTS = [
  '51:75:1E:D9:59:DD:C0:6F:6A:9A:66:4D:F1:1F:06:34:D6:3C:C9:7A:90:5C:50:3A:83:2A:C0:24:61:24:1C:02',
  '2C:7A:85:D3:AE:17:9C:E4:39:7E:59:E9:61:B4:67:86:BF:E4:5D:E5:B5:FD:51:2B:4B:F7:F1:6B:DD:76:30:AD',
  '3A:D2:65:17:B9:43:37:00:86:B0:6A:7E:6F:11:FC:71:C8:0C:01:42:27:B4:00:C3:6A:60:A5:B1:4F:38:11:2B',
  'E9:02:C2:A1:F2:A4:1C:79:F0:65:D0:D3:5A:6C:25:E2:C8:5C:E7:E6:DC:DE:BA:02:11:E1:52:A3:6E:90:CE:D6',
];

const router = Router();
router.get('/.well-known/assetlinks.json', (req, res) => {
  res.json([{
    relation: ['delegate_permission/common.handle_all_urls'],
    target: { namespace: 'android_app', package_name: 'com.trivitop.app', sha256_cert_fingerprints: FINGERPRINTS },
  }]);
});

module.exports = router;
