// The latest app version that is live in Google Play.
// When a new release is published in Play Console, raise versionCode (and update the message) and deploy:
// on boot the server pushes the message once to every device on an older build,
// and the app shows an "update available" prompt to players on older builds.
module.exports = {
  versionCode: 8,
  message: 'גרסה חדשה של טריוויטופ זמינה! עכשיו אפשר לעבור ישר לשלב הבא. עדכנו כדי ליהנות מהחידושים.',
};
