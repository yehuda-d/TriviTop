// Extends app.json.
// Web routes are not split into lazy chunks (expo-router plugin option asyncRoutes.web = false in
// app.json): after a deploy the old chunk files are gone, and a game already open in a browser would
// fail to open its next screen.
// google-services.json (Firebase, for push notifications) is not in git:
// EAS builds get it from the GOOGLE_SERVICES_JSON file variable, local builds from ./google-services.json.
const fs = require('fs');
const path = require('path');

module.exports = ({ config }) => {
  const local = path.join(__dirname, 'google-services.json');
  const googleServicesFile = process.env.GOOGLE_SERVICES_JSON || (fs.existsSync(local) ? './google-services.json' : undefined);
  return {
    ...config,
    android: { ...config.android, ...(googleServicesFile ? { googleServicesFile } : {}) },
    // The browser version lives at trivitop.com/play. Only its build (scripts/build-web.js sets
    // TRIVITOP_WEB=1) gets the base URL, so the Android bundle stays exactly as before.
    ...(process.env.TRIVITOP_WEB === '1' ? { experiments: { ...config.experiments, baseUrl: '/play' } } : {}),
  };
};
