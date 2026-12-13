# בקשת גישה לייצור (Production access) – טיוטת תשובות

מגישים ב-Play Console ← מרכז שליטה ← "הגשת בקשה לגישה לסביבת הייצור", אחרי 14 ימים רצופים עם 12 בודקים לפחות (בערך 21.12.2026).
התשובות באנגלית, כי הן נקראות על ידי צוות הבדיקה של Google. לפני ההגשה כדאי לעדכן את המספרים (נכונים ל-13.12.2026).

**לאמת לפני ההגשה:** רשימת המשוב ב-Part 1 (סאונד, מגוון, התקדמות) מבוססת על השינויים שעשינו בעקבות מה שסיפרת על הבודקים. תמחק כל שורה שלא באמת הגיעה מהם. המשפט על הדיווחים נכון רק אחרי שנטפל בשאלות שדווחו.

## Part 1 – About your closed test

**How easy was it to recruit testers for your app?**
Easy (friends and family who enjoy trivia, invited by email list).

**Describe the engagement you received from testers during your closed test.**
17 testers joined the closed test (Israel). During the test the app had about 70 player accounts (testers plus the people they invited to duels), 43 of whom played at least one game, for 174 quiz games and 24 live head-to-head duels. Testers used every main mode: the level path, free play, reverse mode, the daily challenge, the wheel of fortune and live duels. Two testers linked a Google account to keep their progress across devices, and one completed a real in-app purchase, which verified the purchase flow end to end. Testers reported 27 questions through the in-app "report a question" button.

**Provide a summary of the feedback that you received from testers. Include how you collected the feedback.**
We collected feedback in three ways: the in-app "report a question" button (wrong answer / unclear), an in-app feedback form, and direct conversations with testers. Crash and error reports came from Sentry and Android vitals (no crashes or ANRs in the last 28 days). The main feedback was:
- Some questions had a wrong or ambiguous answer. We reviewed every report and removed or fixed the problematic questions.
- Players wanted more variety: we added 12 special fan topics and a daily challenge.
- Players wanted clearer progress: we added a level map, achievements and unlockable avatars.
- Google sign-in failed on some installs; we fixed it (an OAuth client was missing for one signing key).
- Requests for sound, music, haptics and notifications, which we added.

## Part 2 – About your app or game

**Who is the intended audience of your app?**
Hebrew-speaking adults and teenagers in Israel who enjoy general-knowledge trivia and quiz games.

**Describe how your app provides value to users.**
TriviTop is a Hebrew trivia game with thousands of questions in 20 general-knowledge topics plus 12 special topics. Players learn while they play: every answer comes with a short explanation. They can progress through a level path, play freely by topic and difficulty, take a daily challenge, or challenge friends to a live duel. Hebrew trivia apps of this kind are rare, so it fills a real gap for Hebrew speakers.

**How many installs do you expect your app to have in your first year?**
1,000–10,000 (choose the closest range offered).

## Part 3 – Production readiness

**What changes did you make to your app based on what you learned during your closed test?**
We released three new versions during the test (versionCode 5 to 7). Changes: sound effects, music and haptics; a time-running-out warning; in-app feedback and question reports; crash reporting; push notifications for duel invites and new versions; achievements, avatars and sharing; a new home screen with a level map; 12 special topics; a settings screen; rebalanced in-game prices; an in-app update prompt; a fix for Google sign-in; and server-side protections (rate limiting, verified ad rewards and purchases). We also removed or fixed questions that testers reported as wrong.

**How did you decide that your app is ready for production?**
Testers played all modes on a range of devices without crashes or ANRs (Android vitals and Sentry show a clean record for the latest version). In-app purchases, rewarded ads and Google sign-in were verified with real accounts. The server is monitored, has rate limiting, and question quality is checked automatically before questions are published, with an in-app report button for anything that slips through.
