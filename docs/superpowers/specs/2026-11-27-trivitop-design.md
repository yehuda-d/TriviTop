# טריוויטופ (TriviTop) — מסמך תכנון

תאריך: 2026-11-27
סטטוס: מאושר

## 1. מה ולמה

הפרויקט הקיים (CodePath — שרת Express + PostgreSQL ללימוד JavaScript עם עץ שלבים) הופך לאפליקציית טריוויה לאנדרואיד בשם **טריוויטופ**.
כותרת ב-Google Play: **"טריוויטופ – טריוויה וחידון ידע כללי"** (המילה "טריוויה" בכותרת כדי שיימצאו בחיפוש).

המטרה: משחק שימשוך אנשים לחזור כל יום (מסלול התקדמות, פרסים, דו-קרבים), ושיכניס כסף מפרסומות ורכישות.
קהל: ישראלי, עברית בלבד בהתחלה. אנגלית אולי בהמשך.

## 2. מטרות, לא-מטרות, אנטי-מטרות

**מטרות**
- חוויית משחק ממכרת: מסלול שלבים, כוכבים, יהלומים, גלגל מזל, בונוס יומי, דו-קרב.
- מאגר שאלות גדול בעברית שלא חוזר על עצמו ומתחדש אוטומטית.
- הכנסה מפרסומות (AdMob) ומרכישות (Google Play).
- עלות תפעול קרובה לאפס בהתחלה.

**לא-מטרות (כרגע)**
- iOS. (Expo מאפשר בהמשך, אבל לא בונים/בודקים עכשיו.)
- ממשק באנגלית — רק מבנה נתונים שמאפשר להוסיף.
- פאנל ניהול גרפי. ניהול שאלות דרך סקריפטים ו-SQL.
- צ'אט בין שחקנים, רשימת חברים, טבלאות דירוג עולמיות (אולי בהמשך).

**אנטי-מטרות (כישלון גם אם עובד)**
- פרסומות שמעצבנות ומבריחות שחקנים.
- שאלות עם תשובות שגויות או שחוזרות על עצמן.
- דו-קרב שאפשר לרמות בו (הלקוח יודע את התשובה מראש).
- חשבונות שעולים כסף לפני שיש הכנסה.

## 3. אילוצים

- אנדרואיד, React Native.
- שרת ב-Render (תוכנית חינמית) + UptimeRobot שמפנג כל 5 דקות כדי שהשרת לא יירדם.
- כמה שיותר חינמי. ההוצאה הבלתי נמנעת היחידה: חשבון מפתח Google Play (25$ חד-פעמי, רק בשלב ההעלאה לחנות).
- עברית, RTL מלא.
- המשתמש חושש מבזבוז טוקנים של Claude Code — העבודה צריכה להיות חסכונית (סוכנים רק כשמקבילים באמת חוסך).

## 4. גישות שנשקלו

| גישה | יתרונות | חסרונות | הוחלט |
|---|---|---|---|
| **1. Expo (dev build) + שרת Express קיים + Socket.IO + Postgres ב-Neon** | בונה על מה שקיים, Render כמו שהמשתמש רצה, שליטה מלאה על לוגיקת יהלומים ודו-קרב, בנייה בענן בלי Android Studio | יותר קוד שרת לכתוב | ✅ נבחר |
| 2. Expo + Firebase/Supabase | משתמשים וזמן-אמת מוכנים | זונח את Render והשרת הקיים, קשה לאכוף חוקי משחק/נגד רמאות | ❌ |
| 3. React Native CLI בלי Expo | שליטה מלאה ב-native | בנייה מסובכת על Windows, תחזוקה כבדה, אין יתרון כאן | ❌ |

**מקור השאלות:** נבחר שילוב של (א) מחוללים אוטומטיים ממידע פתוח (דגלים/בירות/מדינות) — חינם ומדויק, ו-(ב) סקריפט שמייצר שאלות עם LLM — **Google Gemini בשכבה החינמית** (כי המשתמש העדיף חינם על פני Claude API בתשלום). הסקריפט נבנה עם ספק מתחלף.
נשקל ונדחה: תרגום מאגרים באנגלית (Open Trivia DB) — איכות תרגום, שאלות לא רלוונטיות לישראלים, וזקוק בכל מקרה ל-LLM.

## 5. המוצר

### 5.1 מסכים עיקריים
- **בית**: מונה יהלומים, לוגו, הגדרות; עץ המסלול הראשי (מסלול מתפתל עם צמתים); כפתור גדול "המשך – שלב N · נושא"; כפתורים: משחק חופשי, ראש בראש, גלגל מזל, מצב הפוך, חנות.
- **שאלון**: שאלה, 4 תשובות, טיימר, פס התקדמות, כפתורי רמז / דילוג / חשיפת תשובה עם מחיר ביהלומים.
- **סיום שאלון**: כוכבים, יהלומים וניסיון שהתקבלו, "הבא".
- **משחק חופשי**: בחירת נושא + דרגת קושי.
- **ראש בראש**: "מצא יריב" / "אתגר חבר", מסך המתנה, משחק, תוצאה.
- **גלגל מזל**, **חנות**, **פרופיל/הגדרות** (כינוי, תמונה, התחברות Google, מוזיקה וצלילים).

### 5.2 עיצוב
כיוון **C · מלכותי וזהב** (נבחר בהדמיה): רקע כחול עמוק (#0b1f4d → #06122e), זהב (#fde68a → #f59e0b) לכפתורים ראשיים ולצמתים פעילים, צמתים שהושלמו — כחול עם מסגרת זהב, צמתים נעולים — שקופים עם מנעול, יהלומים כמוטיב חוזר, כתר בפסגת כל "עולם". אנימציות עדינות (זוהר, ניצוצות בזכייה, רטט בטעות).
פרטי עיצוב מלאים (פונטים, אייקונים, אנימציות) — לשיקול הבונה, בכיוון הזה. פונט עברי מעוגל וקריא (למשל Heebo / Rubik) — החלטה שלי.

### 5.3 נושאים
מהמשתמש: היסטוריה, רכבים, סרטים, ספורט, תנ"ך, קוד/תכנות, טבע, גיאוגרפיה, דגלים, מוזיקה, אוכל.
הצעה שלי (המשתמש לא התנגד): מדע, חלל, גוף האדם, ספרות, טלוויזיה וסדרות, ידיעת ישראל, מיתולוגיה, טכנולוגיה, מותגים.
נושאים נשמרים בטבלה — הוספת נושא לא דורשת עדכון אפליקציה.

### 5.4 דרגות קושי
קל / בינוני / קשה לכל שאלה. במשחק חופשי בוחרים. במסלול הראשי הקושי עולה בהדרגה (שלבים מוקדמים בעיקר קל, בהמשך תמהיל עם יותר קשה).

### 5.5 מסלול ראשי (עץ השלבים)
- מסלול אחד ארוך, מחולק ל"עולמות" של ~20 שלבים, כל עולם בעיצוב מעט שונה ובסופו "שלב בוס".
- כל שלב: שאלון של 10 שאלות מנושא אחד או מיקס.
- כוכבים: 1 כוכב = 6+ נכונות, 2 = 8+, 3 = 10. כוכב אחד פותח את השלב הבא. (ספים — החלטה שלי, ניתנים לשינוי.)
- כל כמה שלבים: שלב "הפוך" מיוחד (5.7).
- אפשר לחזור לשלב ישן כדי לשפר כוכבים.

### 5.6 משחק חופשי
נושא + קושי, 10 שאלות, מקבלים יהלומים וניסיון (פחות מבמסלול, כדי שהמסלול יישאר העיקר).

### 5.7 מצב הפוך ("בחר את התשובה הלא נכונה")
מוצגת שאלה עם 2 תשובות — אחת נכונה, אחת שגויה בעליל או שגויה בעדינות — וצריך לבחור את **השגויה**. דוגמה: "מתי הוקמה ישראל?" 1948 / 2025 → עונים 2025.
זמין: כמצב נפרד מהבית, כשלבים מיוחדים במסלול, וכאפשרות בדו-קרב.
מבחינת נתונים — משתמש בשאלות הרגילות (תשובה נכונה + אחת מהשגויות), אין צורך במאגר נפרד.
קושי: בקל — המסיח שגוי בעליל; בקשה — מסיח קרוב. (דורש שהמסיחים של כל שאלה יסומנו לפי "קרבה" — ראו 6.4.)

### 5.8 ראש בראש
- **מצא יריב**: חיפוש שחקן אמיתי (התאמה לפי רמה). אם אין תוך ~10 שניות — בוט עם שם ותמונה של שחקן, ברמה שמותאמת לשחקן (אחוז הצלחה וזמן תגובה). לא חושפים שזה בוט.
- **אתגר חבר**: נוצר קישור (שיתוף לוואטסאפ וכו'). אצל מי שמותקנת האפליקציה — נפתח ישר לחדר; מי שלא — מגיע לדף ב-Google Play. הקישור תקף ~24 שעות.
- **משחק**: 7 שאלות, 15 שניות לכל אחת, נקודות לפי נכונות ומהירות. כל שחקן בוחר נושא אחד, השאר מיקס. אפשרות לשחק במצב הפוך.
- **דמי כניסה**: כל שחקן משלם 💎20 כדי להיכנס (גם מול בוט). אין מספיק? צפייה בפרסומת נותנת את דמי הכניסה.
- **תוצאה**: המנצח לוקח את כל הקופה (💎40), ושני השחקנים מקבלים ניסיון. בתיקו כל אחד מקבל את דמי הכניסה שלו בחזרה. (הסכומים — הצעה שלי, ניתנים לשינוי מהשרת.)
- **נגד רמאות**: השרת שולח שאלה בלי התשובה, מקבל את בחירת השחקן, מודד זמן בעצמו ומכריע. הלקוח לא יודע תשובה נכונה עד אחרי שענה.
- **ניתוק**: שחקן שהתנתק יותר מ-~20 שניות — מפסיד טכנית; אם החיבור חוזר בזמן — ממשיך.
- אין רמזים/דילוגים בדו-קרב (החלטה שלי — הוגנות).

### 5.9 כלכלת יהלומים (כל המספרים ניתנים לשינוי מהשרת בלי עדכון אפליקציה)
| פעולה | מחיר | מגבלה לשאלון |
|---|---|---|
| רמז (מעלים 2 תשובות שגויות) | 💎20 | עד 3 |
| דילוג על שאלה (השאלה מוחלפת בשאלה אחרת מאותו נושא וקושי — השאלון נשאר 10 שאלות שנענו) | 💎30 | 1 |
| חשיפת התשובה | 💎50 | 1 |

- אין מספיק יהלומים → חלון: "צפה בסרטון" (פרסומת מתגמלת → מקבלים את הפעולה מיד) או "קנה יהלומים".
- הערה: במצב הפוך יש רק 2 תשובות, לכן "רמז" לא זמין שם; דילוג וחשיפה כן.
- **הוצאת יהלומים**: רמז, דילוג וחשיפת תשובה (במסלול ובמשחק החופשי) + דמי כניסה לדו-קרב (5.8).
- **הרווחת יהלומים**: יהלומי פתיחה, פרסומות מתגמלות, סיום שלב (לפי כוכבים), ניצחון בדו-קרב, בונוס כניסה יומית שגדל עם רצף ימים (עד תקרה, מתאפס אם פוספס יום), גלגל המזל, משחק חופשי (מעט).
- יהלומי פתיחה לשחקן חדש: ~💎100 (החלטה שלי) — כדי שיטעם רמזים.
- **יתרת היהלומים נשמרת בשרת** ומשתנה רק דרך פעולות שהשרת מאשר.

### 5.10 גלגל מזל
- גלגול חינם אחד ביום.
- אחריו — צפייה בפרסומת = גלגול נוסף, עד 3 נוספים ביום.
- פרסים: יהלומים בכמויות שונות (רובם קטנים, נדיר — גדול), רמז חינם, ניסיון כפול לשעה.
- תוצאת הגלגול נקבעת **בשרת** (לא בלקוח), האנימציה רק מציגה.

### 5.11 פרסומות (AdMob)
- **פרסומות מתגמלות** (בחירה): לרמז/דילוג/חשיפה כשאין יהלומים, לגלגולים נוספים, ואופציה "צפה וקבל 💎X" בחנות (עם מגבלה יומית).
- **פרסומת קופצת (interstitial)**: לא ב-5 השלבים הראשונים (אושר על ידי המשתמש); לכל היותר פעם ב-4 שאלונים; לפחות 5 דקות בין פרסומות; לעולם לא באמצע שאלון או דו-קרב — רק במעבר בין מסכים. ספים ניתנים לשינוי מהשרת.
- בפיתוח משתמשים במזהי בדיקה של AdMob.

### 5.12 חנות (Google Play Billing)
- **חבילות יהלומים** (מוצרים מתכלים): קטנה / בינונית / גדולה, הגדולה הכי משתלמת. מחירים מוצעים ~₪5 / ₪15 / ₪35.
- **"בלי פרסומות"** (חד-פעמי, ~₪19.90): מבטל פרסומות קופצות, ופרסומות מתגמלות הופכות ל"קבל מיד" (עם אותן מגבלות יומיות).
- אימות רכישה בשרת מול Google Play לפני זיכוי.
- שחזור רכישות אחרי התקנה מחדש (דרך החשבון ו-Google Play).

### 5.13 משתמשים
- כניסה ראשונה: נוצר אוטומטית חשבון אורח (מזהה מכשיר + טוקן), עם כינוי ותמונה (אווטאר מתוך סט).
- אפשרות להתחבר עם Google כדי לשמור התקדמות במעבר טלפון; התחברות מקשרת את חשבון האורח הקיים.
- הסיסמה/אימייל מהסכמה הישנה לא בשימוש — מחליפים במודל אורח + Google.

### 5.14 מוזיקה וצלילים (שלב מאוחר)
מוזיקת רקע בלופ + אפקטים (נכון, טעות, זכייה, גלגל). מתג נפרד למוזיקה ולצלילים בהגדרות, נשמר במכשיר. מוזיקה ברישיון חופשי לשימוש מסחרי.

### 5.15 דיווח על שאלה
כפתור "דווח" במסך התוצאה של כל שאלה (תשובה שגויה / שאלה לא ברורה). שאלה שמקבלת כמה דיווחים — מושבתת אוטומטית עד בדיקה.

## 6. ארכיטקטורה

### 6.1 רכיבים
```
[אפליקציית Expo (Android)] ──HTTPS/REST──┐
           │                              ├── [שרת Express + Socket.IO ב-Render (חינם)] ── [PostgreSQL ב-Neon (חינם)]
           └──────WebSocket (דו-קרב)─────┘                    ▲
[UptimeRobot] ── פינג כל 5 דק' ל-/health ─────────────────────┘
[GitHub Actions – פעם בשבוע] ── סקריפט מחולל שאלות (Gemini + מידע פתוח) ── כותב ל-Neon
```

### 6.2 אפליקציה
- Expo (SDK עדכני), TypeScript, expo-router לניווט.
- **Development build** דרך EAS (לא Expo Go) — נדרש ל-AdMob ול-Billing.
- RTL: `I18nManager.forceRTL(true)` + בדיקה שכל המסכים נראים נכון.
- ספריות מוצעות: `react-native-google-mobile-ads`, `react-native-iap` (או RevenueCat בתוכנית החינמית — לשיקול הבונה), `socket.io-client`, `expo-audio`, `react-native-reanimated` לאנימציות (גלגל, כוכבים).
- מחרוזות הממשק בקובץ תרגום (עברית בלבד כרגע) — מכין להוספת אנגלית.
- קישורי הזמנה: Android App Links לדומיין של השרת (`/invite/:code`), עם קובץ `assetlinks.json` בשרת; דף fallback שמפנה ל-Google Play.

### 6.3 שרת
- Express 5 הקיים + `socket.io` לחדרי דו-קרב, באותו תהליך.
- `/health` ל-UptimeRobot (לא נוגע במסד, כדי ש-Neon יוכל להירדם). `/health/db` לבדיקת מסד ידנית.
- הגבלת קצב בזיכרון (`src/rateLimit.js`, תשובה 429 `rate_limited`) על `/api`: 1000 בדקה לכתובת IP, 120 בדקה לשחקן, 20 חשבונות אורח ל-10 דקות לכתובת, 20 פידבקים ודיווחים לשעה לשחקן. כתובת ה-IP נלקחת מ-`CF-Connecting-IP` (Render יושב מאחורי Cloudflare).
- הפורט מגיע מ-`process.env.PORT` (Render), חיבור DB דרך `DATABASE_URL` (Neon, SSL).
- הגדרות משחק (מחירים, ספים, פרסים בגלגל) בטבלת `config` — אפשר לשנות בלי לשחרר גרסה.
- בפיתוח מקומי: docker-compose הקיים ל-Postgres.
- מגבלת Render החינמי: 750 שעות בחודש לשירות — שירות אחד שרץ 24/7 נכנס במגבלה.

### 6.4 מודל נתונים (טיוטה — הבונה רשאי לשפר)
- `users` — id, device_id, google_id (nullable), nickname, avatar, diamonds, xp, level, streak, last_daily_claim, no_ads (bool), ads_state (מונים לפרסומות קופצות), created_at.
- `topics` — id, slug, name_he, icon, is_active.
- `questions` — id, topic_id, language ('he'), difficulty (1–3), text, correct_answer, wrong_answers (JSONB — מערך עם סימון "קרבה" לכל מסיח), image_url (nullable — לדגלים), source ('llm' / 'generated' / 'manual'), text_hash (ייחודי), reports_count, is_active, created_at.
- `user_seen_questions` — user_id, question_id, seen_at (כדי לא לחזור על שאלות; כשמשתמש "גמר" נושא/קושי — ממחזרים את הישנות ביותר).
- `path_levels` — id, world, index, topic_id (nullable = מיקס), difficulty_mix, is_reverse, is_boss.
- `user_level_progress` — user_id, level_id, stars, best_score.
- `quiz_sessions` — שאלון פעיל: user_id, mode, question_ids, hints_used, skips_used, reveal_used, answers, started_at, finished_at. השרת בודק תשובות ומחשב פרסים.
- `duels` — id, invite_code, players, bot (bool), questions, scores, status, created_at.
- `wheel_spins`, `purchases` (אימות Google Play), `diamond_transactions` (יומן כל שינוי ביתרה).
- `question_reports`.
- הטבלאות הישנות של CodePath (`skill_nodes`, `challenges`, `submissions`) — מוחלפות.

### 6.5 מחולל שאלות
- סקריפט Node בתיקייה `server/scripts/` (או `generator/`), שרץ:
  - **ידנית** — למילוי ראשוני.
  - **אוטומטית** — GitHub Actions מתוזמן (שבועי), עם `DATABASE_URL` ומפתח Gemini כ-secrets.
- **מחוללים מידע פתוח**: מאגר מדינות (שם, בירה, דגל, יבשת, אוכלוסייה, שטח) → שאלות דגלים, בירות, גיאוגרפיה. תמונות דגלים מ-CDN חינמי (flagcdn) או ארוזות באפליקציה. שמות המדינות בעברית — מקובץ תרגום שנבנה פעם אחת.
- **מחולל LLM**: לכל נושא+קושי מבקש אצווה של שאלות ב-JSON מוגדר (שאלה, תשובה נכונה, 3 מסיחים עם דירוג קרבה, הסבר קצר). ספק ברירת מחדל: Gemini (שכבה חינמית); ממשק ספק מתחלף.
- **בקרת איכות**:
  1. בדיקת מבנה (JSON תקין, 4 תשובות שונות, אורך סביר).
  2. מניעת כפילויות: hash של טקסט מנורמל + בדיקת דמיון טקסט (`pg_trgm`) מול שאלות קיימות באותו נושא.
  3. סבב אימות שני ב-LLM: "האם התשובה הזו נכונה? האם יש יותר מתשובה נכונה אחת?" — שאלות שנכשלות נזרקות.
  4. דיווחי משתמשים (5.15) כרשת ביטחון אחרונה.
- יעד מאגר ראשוני: ~200 שאלות לכל נושא×קושי שבו יש מקור (≈ כמה אלפים), ואז כמה מאות חדשות בשבוע. כפוף למגבלות השכבה החינמית.

## 7. שלבי בנייה

0. **הכנה**: שינוי שם הריפו בגיטהב ל-`TriviTop` (פעולה חיצונית — באישור המשתמש), עדכון השם בקוד, ניקוי הסכמה הישנה, הקמת אפליקציית Expo בתיקייה `client`.
1. **ליבה**: משתמש אורח, נושאים, שאלות (מאגר זרע קטן + מחולל דגלים), שאלון, משחק חופשי, מסלול ראשי עם עץ וכוכבים, יהלומים, עיצוב מלכותי-זהב, RTL. פריסה ל-Render + Neon + UptimeRobot.
2. **מחולל שאלות מלא**: Gemini + בקרת איכות + GitHub Actions שבועי.
3. **כלכלה**: רמזים/דילוג/חשיפה, בונוס יומי, גלגל מזל, AdMob (מתגמלות + קופצות), חנות + "בלי פרסומות", התחברות Google.
4. **מצב הפוך**.
5. **ראש בראש**: Socket.IO, התאמה, בוט, קישורי הזמנה.
6. **מוזיקה וצלילים**.
7. **השקה**: חשבון Google Play, מדיניות פרטיות (חובה עם AdMob/Google login), דף חנות, צילומי מסך, גרסת בדיקה סגורה.

כל שלב מקבל תוכנית מימוש משלו לפני שמתחילים אותו.

## 8. מה נשאר לשיקול הבונה
- מבנה תיקיות וקוד, ספריות משנה, ניהול state באפליקציה.
- פרטי אנימציה ואייקונים בכיוון העיצוב שנבחר.
- הנוסחה המדויקת לניקוד בדו-קרב ולהתאמת רמת הבוט.
- Prompt-ים של מחולל השאלות.
- בחירה בין `react-native-iap` ל-RevenueCat.

## 9. החלטות שקיבלתי (לבדיקת המשתמש)
- Gemini במקום Claude API (חינם), GitHub Actions במקום cron של Render (חינם), Neon במקום Postgres של Render (לא נמחק).
- ספי כוכבים, יהלומי פתיחה, מגבלת דילוגים (2), מחירים — כולם ניתנים לשינוי מהשרת.
- אין רמזים בדו-קרב; אין "רמז" במצב הפוך (יש רק 2 תשובות).
- דילוג מחליף את השאלה בשאלה אחרת (לא "מתנה" כוכבים). מגבלה: דילוג אחד וחשיפה אחת לשאלון (אושר על ידי המשתמש, 2026-11-27).
- דמי כניסה לדו-קרב 💎20, המנצח לוקח 💎40, תיקו מחזיר (אושר העיקרון על ידי המשתמש; הסכומים הצעה שלי).
- רשימת הנושאים המורחבת.
- כל ההחלטות בסעיף 10.

## 10. הבהרות אחרי בדיקת בונה

**זהות האפליקציה**
- Package name: `com.trivitop.app`. אחרי ההעלאה ל-Google Play הוא קבוע לתמיד.
- קישורי הזמנה עובדים על תת-הדומיין של Render (`trivitop.onrender.com`). השרת מגיש בעצמו את `/.well-known/assetlinks.json`, עם טביעת האצבע של מפתח החתימה מ-EAS, ובשלב ההשקה גם של Play App Signing.
- דומיין מותאם אישית רק בהמשך, אם יהיה צורך.

**מצב הדו-קרב**
- חדרים פעילים נשמרים בזיכרון של תהליך אחד בשרת. אין הרחבה למספר שרתים בשלב הזה.
- אם השרת מופעל מחדש באמצע דו-קרב, הדו-קרב מבוטל, ושני השחקנים מקבלים הודעה ואת יהלומי הכניסה בחזרה, אם היו כאלה.
- דו-קרב שהסתיים נכתב ל-DB.
- חוק ה-20 שניות לחזרה אחרי ניתוק מתייחס להתנתקות של הלקוח בלבד.

**חשבון אורח**
- השרת יוצר טוקן אקראי ארוך. הלקוח שומר אותו ב-`expo-secure-store`, ובשרת נשמר רק ה-hash שלו.
- אין מזהה מכשיר כמפתח זהות.
- התחברות עם Google מקשרת את חשבון האורח הנוכחי.
- אם לחשבון ה-Google כבר יש פרופיל אחר, השחקן בוחר איזה פרופיל לשמור, ואין מיזוג. הפרופיל שלא נבחר נשאר יתום.
- רכישת "בלי פרסומות" משוחזרת מ-Google Play לפי חשבון Google Play של המכשיר.

**מאגר זרע לשלב 1**
- מחולל הדגלים והגיאוגרפיה נכנס לשלב 1.
- שמות המדינות בעברית מגיעים מחבילת `i18n-iso-countries`, שמבוססת על נתוני CLDR וכוללת עברית.
- מחולל ה-Gemini הבסיסי, בלי סבב האימות ובלי GitHub Actions, מוקדם לשלב 1, כדי שיהיו שאלות בכל הנושאים כבר מההתחלה. בקרת האיכות המלאה והתזמון השבועי נשארים בשלב 2.

**מסלול בהשקה**
- 5 עולמות של 20 שלבים, כלומר 100 שלבים.
- נוצרים בסקריפט seed, עם סבב קבוע של נושאים ו"מיקס" בכל עולם.
- כל 5 שלבים יש שלב הפוך, והשלב ה-20 בכל עולם הוא שלב בוס.
- `difficulty_mix` הוא אחוזים, למשל `{"1":70,"2":30,"3":0}`, והקושי עולה מעולם לעולם.
- אפשר להוסיף עולמות מה-DB בלי עדכון לאפליקציה.

**מבנה המסיחים**
- `wrong_answers` הוא מערך של `{text, closeness}`, כש-`closeness` הוא 1 (רחוק) עד 3 (קרוב).
- במחוללי מידע פתוח: מדינה מאותה יבשת או אזור מקבלת 3, מיבשת שכנה 2, ואחרת 1.
- אם אין דירוג, כל המסיחים מקבלים 2.
- במצב הפוך מוצגות התשובה הנכונה ומסיח אחד שנבחר לפי הקושי, בסדר אקראי. השרת יודע איזו מהן "השגויה" ומכריע.

**פרסומות מתגמלות**
- תגמולים מאושרים דרך AdMob Server-Side Verification, עם endpoint ציבורי בשרת ואימות חתימה.
- המגבלות היומיות נשמרות לכל משתמש ב-DB.
- בפיתוח משתמשים במזהי בדיקה, ותגמולים מאושרים בלי SSV רק בסביבת פיתוח.

**EAS ובנייה**
- בונים בענן של EAS בתוכנית החינמית.
- את ה-development build בונים מחדש רק כשמוסיפים ספרייה native. שינויי JS נטענים משרת הפיתוח, בלי בנייה.

**חשבון Google Play**
- החשבון (25$) נפתח בתחילת שלב 3 (אושר על ידי המשתמש).
- אחרי זה אפשר לבדוק רכישות אמיתיות, להשתמש ב-Service Account לאימות רכישות ולהגדיר התחברות Google עם טביעת האצבע של המפתח.
- עד אז: AdMob במזהי בדיקה, ופרויקט ב-Google Cloud (חינם) בשביל OAuth.

## 11. עדכונים מהמשתמש (2026-11-29)

### 11.1 מטבעות 🪙: מטבע שני לראש בראש
במקום יהלומים, הכניסה לדו-קרב עולה **מטבעות**. היהלומים נשארים לרמזים, דילוג וחשיפה. סעיף זה מחליף את דמי הכניסה ב-5.8.

| נושא | ערך (ניתן לשינוי מהשרת) |
|---|---|
| מטבעות לשחקן חדש | 100 |
| כניסה לדו-קרב | 20 מטבעות, גם מול בוט |
| ניצחון | כל הקופה (40 מטבעות) ועוד 💎10 |
| תיקו | כל שחקן מקבל את דמי הכניסה שלו בחזרה |
| הפסד | לא מקבלים כלום (הניסיון ניתן כרגיל) |
| צפייה בסרטון | +20 מטבעות, עד 3 ביום (בנפרד מהמגבלה של סרטוני היהלומים) |
| מילוי יומי | פעם ביום, אם יש פחות מ-40 מטבעות, היתרה מתמלאת ל-40 (2 דו-קרבים בחינם) |
| המרה מיהלומים | 💎10 = 50 מטבעות |
| קנייה בכסף | חבילות מטבעות בחנות: `coins_small` (300 מטבעות, ₪5) ו-`coins_large` (1,000 מטבעות, ₪12). הסכומים הם הצעה שלי |

- **אושר על ידי המשתמש:** המטבע עצמו, 3 סרטונים ביום, ניצחון שנותן מטבעות ויהלומים, מילוי יומי, המרה מיהלומים וקנייה בכסף.
- **הצעות שלי:** כל המספרים בטבלה.
- היתרה נשמרת בשרת, ויש יומן תנועות (`coin_transactions`), בדיוק כמו ביהלומים.

### 11.2 ניקוד כללי וטבלת שיאים עולמית 🏆
- **הניקוד הרשמי** הוא ה-XP הקיים, שמוצג למשתמש בשם "נקודות". הוא מצטבר אחרי כל שאלון לפי ההצלחה, ונוספות לו נקודות על ניצחון בדו-קרב (הצעה: 50).
- **שתי טבלאות:**
  - **שבועית:** מתאפסת ביום ראשון בחצות לפי שעון ישראל.
  - **כל הזמנים.**
- **מה מוצג בכל טבלה:**
  - 100 הראשונים, עם כינוי, דמות ונקודות
  - תמיד גם המקום של השחקן עצמו
- **חישוב:** הנקודות מחושבות בשרת בלבד (כבר היום כך), ולכן אי אפשר לזייף אותן.
- **הנקודות השבועיות:** נצברות בטבלה נפרדת (`weekly_points`), שהשרת מעדכן אחרי כל שאלון או דו-קרב.
- **אושר על ידי המשתמש:** ניקוד אחרי כל שאלון וטבלה עולמית.
- **הצעות שלי:** טבלה שבועית בנוסף, ושימוש ב-XP כניקוד.

### 11.3 סדר בנייה מעודכן
- **שלב 4:** מצב הפוך + טבלת שיאים (11.2)
- **שלב 5:** ראש בראש + מטבעות (11.1)

## 12. לבבות, שאלון ארוך ושלב מאסטר (אושר על ידי המשתמש 2026-11-29)

**שאלון רגיל**
- 15 שאלות, 20 שניות לכל שאלה.
- השאלות מסודרות מהקלה לקשה.
- כוכבים לפי הלבבות שנשארו: ⭐⭐⭐ = בלי טעויות, ⭐⭐ = טעות אחת, ⭐ = שתי טעויות או חזרה לחיים. (בהתחלה הוצעו ספי 9/12/15 נכונות, אבל עם 3 לבבות מי שמסיים כבר ענה נכון על 13 לפחות.)

**לבבות**
- בכל שאלון יש 3 לבבות. תשובה שגויה או סוף הזמן מורידים לב.
- כשנגמרים הלבבות השחקן נפסל, ולא ניתן לענות יותר.
- מסך "נפסלת!" מציע חזרה אחת בשאלון עם ❤️ אחד: בצפייה בסרטון (סוג פרס `revive`) או ב-💎30.
- אם מוותרים: השלב נכשל (0 כוכבים, בלי יהלומים), ומקבלים נקודות רק על התשובות הנכונות.

**שלב מאסטר**
- **מתי נפתח:** לכל שלב במסלול, אחרי שעוברים אותו (לפחות ⭐).
- **מבנה:** 15 שאלות, 10 שניות לכל שאלה, תמהיל `{2:30, 3:70}`, אותם 3 לבבות ואותה חזרה אחת.
- **מעבר:** מסיימים בלי להיפסל.
- **פרס על המעבר הראשון:** 💎25 וכתר 👑 על השלב במפה. כל תשובה נכונה שווה 15 נקודות.

**החלטות שלי:**
- ספי הכוכבים
- מחיר החזרה ביהלומים
- תמהיל הקושי, סף המעבר והפרס של שלב המאסטר
- המיקום של כפתור המאסטר: מסך הסיום

**כפתור "לשלב הבא" (נוסף 2026-12-14, לבקשת בודק):** במסך הסיום, אחרי מעבר שלב או אחרי שלב מאסטר, מופיע כפתור שמתחיל ישר את השלב הבא במסלול. השרת מחזיר `nextLevelId` בתוצאה, או `null` אם השלב נכשל או שזה השלב האחרון.

## 13. משחק חופשי אינסופי (אושר על ידי המשתמש 2026-11-30)

- **בלי לבבות ובלי מגבלת שאלות:** השאלות מגיעות במנות של 10 (`POST /api/quiz/:id/more` כשנשארות ≤3). טעות לא עוצרת את המשחק; השחקן מסיים בכפתור "סיים משחק" (או כשנגמרות השאלות בנושא). כשנגמרות השאלות ברמה שנבחרה, משלימים מרמה שכנה. בבינוני משלימים קודם מקשה ורק אחר כך מקל, כדי שהמשחק לא ייעשה קל יותר (נוסף 2026-12-14).
- **רצף 🔥:** תשובות נכונות ברצף; טעות או נגמר הזמן מאפסים. שיא אישי לכל נושא (`free_bests`), כולל "🏆 שיא חדש!" בסוף.
- **פרסים:** כל 5 ברצף → 💎5 ו־25 XP (XP כפול בזמן בונוס). תקרה: 💎50 ביום ממשחק חופשי; הנקודות ממשיכות גם אחרי התקרה. הפרס ניתן מיד עם התשובה.
- **5 משחקים ביום** (כל נושא, לפי שעון ישראל). כל משחק נוסף: צפייה בסרטון אחד (`free_game`), בלי הגבלת כמות; סרטונים אלה לא נספרים במגבלת 20 הסרטונים היומית.
- הגדרות: `free_batch`, `free_more_when_left`, `free_games_per_day`, `free_streak_every`, `free_streak_diamonds`, `free_streak_xp`, `free_daily_diamond_cap`.

## 14. שלב 4: מצב הפוך וטבלת שיאים (אושר על ידי המשתמש 2026-11-30)

- **מצב הפוך מהבית** = משחק חופשי עם מתג "מצב הפוך" (אפשרות א'): אינסופי, רצף 🔥, אותם פרסים, נספר ב-5 המשחקים היומיים. שיא נפרד לכל נושא במצב הפוך (`free_bests.reverse`).
- **שלבים הפוכים במסלול:** כל שלב חמישי (5, 10, 15 בכל עולם; לא הבוס). מסומנים ב-🔄 במפה. שלב המאסטר שלהם רגיל.
- **שאלה הפוכה:** התשובה הנכונה ומסיח אחד – בקל המסיח הרחוק ביותר (closeness 1), בבינוני 2, בקשה הקרוב ביותר (3). השרת שומר בסשן איזה מסיח הוצג (`reverse_wrong`) ומכריע לפיו.
- **עזרים בהפוך:** אין רמז (`hint_unavailable`); חשיפה מראה את התשובה השגויה (זו שצריך לבחור); דילוג מביא שאלה הפוכה חדשה.
- **נקודות** = XP (מוצג "נקודות"). כל XP שניתן נכנס גם לטבלה השבועית (`weekly_points`, שבוע מתחיל ביום ראשון לפי שעון ישראל).
- **טבלת שיאים:** `GET /api/leaderboard?period=week|all` – 100 הראשונים (דירוג RANK, שוויון = אותו מקום) + המקום של השחקן. כפתור 🏆 בבית, לשוניות "השבוע" / "כל הזמנים", השורה שלי מודגשת.

## 15. שלב 5: ראש בראש (אושר על ידי המשתמש 2026-11-30)

- **חדר חי** (אפשרות ב'): שני השחקנים משחקים באותו זמן דרך Socket.IO על השרת הקיים. 7 שאלות **מאותו נושא**, 15 שניות לשאלה.
- **מצא יריב:** תור נפרד לכל נושא ולכל מצב (רגיל/הפוך) – מותאמים רק שחקנים שבחרו אותו נושא ומצב. אחרי 10 שניות בלי יריב – בוט עם שם ודמות, שרמתו לפי נקודות השחקן.
- **אתגר חבר:** מי שיוצר את הקישור בוחר נושא ומצב ומחכה בחדר (עד 10 דקות, כל עוד הוא במסך). הקישור `https://<server>/invite/CODE` פותח את האפליקציה ישר לחדר (intent של Android, scheme `trivitop`).
- **ניקוד:** נכונה = 10 + שנייה שנשארה (עד 25); השאלה האחרונה כפולה. השרת מודד זמן ומכריע; הלקוח לא יודע את התשובה מראש.
- **כסף:** כניסה 🪙20 (נגבית רק כשהמשחק מתחיל). מנצח: 🪙40 + 💎10 + 50 נקודות; כל שחקן: 5 נקודות לתשובה נכונה; תיקו: הכניסה חוזרת. ניתוק מעל 20 שניות או יציאה = הפסד. הפעלה מחדש של השרת מחזירה את הכניסה בדו-קרבים פתוחים.
- **מטבעות:** מילוי יומי עד 🪙40, סרטון = 🪙20 (3 ביום, בנפרד ממגבלת הסרטונים הכללית), המרה 💎70 → 🪙20 (עודכן ב-2026-12-11; היה 💎10 → 🪙50). חבילות בכסף – בשלב Google Play.
- בלי עזרים בדו-קרב.

## 16. הערות מהמשתמש (2026-12-02)

- **מצב הפוך (בכל מקום – חופשי, מסלול, דו-קרב):** רק שאלות קלות, 7 שניות לשאלה, ועדיפות לשאלות קצרות (עד 45 תווים; אם אין מספיק – ארוכות יותר, ורק בלית ברירה רמה שכנה). במשחק החופשי ההפוך אין בחירת קושי.
- **מחולל השאלות:** שאלות קלות נכתבות קצרות (עד 8 מילים).
- **שאלה שהתשובה כתובה בה** (למשל "מי היה אבא של בני קורח?") נפסלת במחולל ומכובה במאגר בכל הפעלה של השרת.
- **מסלול:** לכל שלב נושא משלו; השאלון המעורב יעבור ל"אתגר יומי" עתידי.
- **מסך תוצאה:** הכפתור "המשך" נקרא עכשיו "🏠 למסך הבית".

## 17. מטבעות בחנות, רקעי עולמות, דמויות ואתגר יומי (אושר על ידי המשתמש 2026-12-04)
- **מטבעות בחנות:** אזור מטבעות בחנות (מילוי יומי, סרטון +🪙20 עד 3 ביום, המרת יהלומים) וחבילות `coins_small` (300, ₪5) ו-`coins_large` (1000, ₪12).
- **רקע לכל עולם:** 5 ערכות צבע (כחול לילה, שקיעה סגולה, יער אזמרגד, ארמון בורדו, חלל עמוק). הרקע של כל האפליקציה עוקב אחרי העולם הנוכחי של השחקן ונשמר במכשיר.
- **דמויות:** 24 דמויות. 8 פתוחות, והשאר נפתחות לפי סך הנקודות (100 עד 15,000). מסגרת כסף/זהב/יהלום לפי נדירות. השרת דוחה בחירה של דמות נעולה; הדמות הנוכחית תמיד נשארת.
- **אתגר יומי:** פעם ביום, 10 שאלות מכל הנושאים (קושי 40/40/20), 20 שניות, בלי לבבות. פחות מ-7 נכונות: ⭐10. 7–9: 💎15 + 🪙20 + ⭐50. 10/10: 💎30 + 🪙40 + ⭐100. רצף ימים של אתגרים מוצלחים: בונוס ביום ה-3 (💎10 + 🪙20) וביום ה-7 (💎30 + 🪙50). כישלון מאפס את הרצף.

## 18. Version 6: sound, notifications, achievements, crash reports

- **Sound and haptics.** Original synthesized effects (`client/assets/sounds`, generated by a script, no third-party audio) for answers, the last-seconds tick, time up, win/lose, coins and achievements, plus a 37-second background music loop. Vibration via expo-haptics. Profile → Settings has switches for sound, music, vibration and notifications (stored on the device). Music respects silent mode, mixes with other apps and pauses during ads.
- **Time warning.** In the last 5 seconds of a question (quiz and duel), a red glow pulses in from the screen edges and the timer ticks.
- **Store rating.** Play in-app review after a win, only once the app is 14+ days old on the device, at most every 60 days.
- **Achievements.** 17 goals computed from recorded play (levels, 3-star levels, master, correct answers, duel wins, best daily streak, free-play streak, points, wheel spins), each claimed once for diamonds. New counters: `users.correct_answers`, `users.best_challenge_streak`.
- **Notifications.** Local reminders rescheduled on every home visit: daily challenge (18:00) or streak at risk (20:00), wheel, and a comeback reminder after 4 days. Push (Expo push service + Firebase): a player can invite a past human opponent to a duel (recent opponents list, "invite again" after a duel). Limits: only past opponents, 1 per pair per 2 minutes, 20 sent / 10 received per hour.
- **Feedback.** Profile → "Send feedback" stores the text with app version and phone model (`feedback` table, 5 a day).
- **Share.** Result screen shares an image of the result card.
- **Crash reports.** Sentry for the app (`trivitop-app`, native and JS crashes, source maps uploaded during EAS builds) and the server (`trivitop-server`, only when `SENTRY_DSN` is set). No personal data (no IPs, headers or bodies).
- **App Links.** `https://<server>/invite/CODE` opens the app directly; `/.well-known/assetlinks.json` lists the signing keys.

## 19. Special topics (v7)

- **What:** 12 fan/niche topics shown in their own "⭐ special topics" section of the topic pickers (free play and duels): Friends, Harry Potter, Marvel, Disney, World War II, Star Wars, Pokémon, The Simpsons, inventors & inventions, the World Cup, the Champions League, NBA. Rows live in `db/seeds/topics.sql` with `is_special = true`; `prompt_name` tells the question generator what an ambiguous name means.
- **Access:** each topic is unlocked once, for good, for `special_topic_cost` diamonds (150) via `POST /api/topics/:id/unlock` (`user_topics`). Free play returns `403 topic_locked` for a locked topic. In duels both players need the topic: invite/find check the inviter, join checks the joiner (`topic_locked`), and a push invite to an opponent without it fails with `opponent_topic_locked`.
- **Ready:** a topic is offered (and can be unlocked) only once it has `special_topic_min_questions` (60) active questions; until then the app shows it as "coming soon". The nightly fill job generates questions for special topics like any other (thinnest first).
- **Kept apart:** `GET /api/topics` lists general topics only (older app versions would otherwise show special topics unlocked); the level path and mixed-topic games (daily challenge) never use special topics.
- **Not doing:** Bagrut prep; user-requested topics.

## 20. Home screen, settings and prices (v7)
- **Home screen:**
  - A "🌳 My path" card showing world, level and topic, total stars, and buttons for the tree map (`/path`) and "continue".
  - Tiles for: daily challenge, head-to-head, free play, reverse mode, special topics (`/free-play?special=1`), wheel.
  - The top bar holds ⚙️ settings, achievements, the leaderboard and the profile.
- **Map:** moved to its own screen. After a path or master level, the result screen returns to the map; other modes return home.
- **Settings screen** (`/settings`): sound, music, vibration, notifications, feedback and privacy policy. These moved out of the profile screen.
- **Prices raised** (diamonds were too easy to spend freely): hint 💎30, skip 💎50, reveal 💎80, revive 💎50, special topic 💎300. Income is unchanged. Production values are updated by migration 014.

## 21. Update notices (v7)
- `server/src/release.js` holds the latest build that is live in Google Play, plus a message.
- **Release flow:** after the new version is *published* in Play Console (managed publishing is on), raise `versionCode` there, update the message, then push.
  - On boot, the server claims `announced_version_code` in `config` atomically.
  - It then pushes the message once to every device whose token build is older or unknown.
  - Tapping the push opens the Play Store page.
- **App:** sends its build with the push token, and calls `GET /api/app/version` on launch. If Play has a newer build, it shows a "new version available" prompt with "update" and "later" buttons, once per launch.
- Version 6 has no prompt and does not send its build. Those devices still get the push.

## 22. Israeli songs: fact and lyric checks (2026-12-21)
- **Facts:** topics with `verify_source = 'wiki'` (now only `israeli-songs`) send each question to the verifier with Hebrew Wikipedia intros (`src/questions/wiki.js`). The verifier approves only what the source states.
- **Lyrics ("השלם את השורה"):** allowed at every difficulty. The prompt asks for `השלם את השורה מתוך "שם השיר": 'תחילת השורה...'`.
  - Easy: the chorus of a very well-known song.
  - Medium: a verse line.
  - Hard: old songs, or poems that were set to music.
- **Lyric checks** (`src/questions/lyrics.js`): a lyric question is rejected unless it passes one of these:
  1. **Hebrew Wikisource** (public-domain poems) has the line followed by the answer. If Wikisource has the line with a different continuation, the question is rejected.
  2. **Blind check:** other Gemini models (never the one that wrote the question) get only the start of the line and complete it themselves. Two must give the marked answer. A model that is unsure answers empty, and the next model is asked in its place (up to three models). A different completion rejects the question at once. The comparison ignores niqqud, punctuation, a leading ו, doubled ו/י spelling, and a word repeated from the end of the line start.
- **Manual approval:** questions that pass are still saved inactive (`needs_review`), with `review_note` saying which check passed. They go live only after the user approves them by hand.
- Hebrew question text is stored without niqqud.
- **Going live (2026-12-25, migration 022):** israeli-songs is active and takes path level 6 in every world (replacing code, which stays in free play). The hebrew topic stays inactive.
- **Hebrew goes live (2026-12-26, migration 023):** hebrew is active and takes path level 19 in every world (replacing tech, which stays in free play). It is a review-all topic too.
- **Review-all topics** (`topics.review_all`, set for israeli-songs and hebrew): every new generated question waits for manual review, even after the Wikipedia check. In the nightly fill, waiting questions count toward the target, and a review-all topic gets at most 20 waiting questions per difficulty (`MAX_WAITING` in `fill.js`).

## 23. Web version at /play (2027-01)

Full design: [2026-12-27-web-version-design.md](2026-12-27-web-version-design.md).

- The same Expo app is exported for the browser (`web.output: "single"`, base URL `/play`) and served by the Express server at `https://trivitop.com/play` (`server/src/routes/play.js`). It is mainly for iPhone players, who have no store app.
- The build is committed in `server/public/play`, so Render needs no extra build step. Run `cd client && npm run build:web` and commit the result after any client change that should reach the web.
- The web build uses the public values of the eas.json `production` profile, ignores local `.env` files, and talks to the server that served it (page origin).
- Phase 1 has no ads and no purchases on web: every "watch a video" button is hidden, the paywall only says how to earn diamonds, and the store points to the Android app.
- Google sign-in on web uses Google Identity Services with the same web client ID. `https://trivitop.com` must be listed under "Authorized JavaScript origins" of that OAuth client.
- Web-only prompts: a sign-in nudge (at most once a day, after a game, diamonds or a leaderboard rank) and, on iPhone Safari, an "add to home screen" guide (every 3 days until dismissed or installed). Only one of them shows per visit; the nudge comes first.
- The landing page and the duel invite page have a "שחק בדפדפן" button.
