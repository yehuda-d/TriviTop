const { OAuth2Client } = require('google-auth-library');

let oauth = null;

// Verifies a Google Sign-In ID token issued for our web client id; returns the stable Google user id (sub).
async function verifyGoogleIdToken(idToken) {
  const audience = process.env.GOOGLE_WEB_CLIENT_ID;
  if (!audience) throw new Error('GOOGLE_WEB_CLIENT_ID is not set');
  if (!oauth) oauth = new OAuth2Client(audience);
  const ticket = await oauth.verifyIdToken({ idToken, audience });
  const payload = ticket.getPayload();
  return { sub: payload.sub, email: payload.email };
}

module.exports = { verifyGoogleIdToken };
