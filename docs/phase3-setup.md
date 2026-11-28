# הגדרות לשלב 3: פרסומות, חנות והתחברות עם Google

המדריך מסביר מה להגדיר ידנית בשירותים של Google, כדי שהפרסומות, הקניות וההתחברות יעבדו באפליקציה האמיתית.
עד שמסיימים, האפליקציה עובדת עם **פרסומות בדיקה** של Google, והחנות מציגה "החנות תיפתח בקרוב".

## 0. גרסת פיתוח (חובה מעכשיו)

פרסומות, קניות והתחברות עם Google לא עובדים ב-Expo Go. לכן בונים פעם אחת "גרסת פיתוח": אפליקציה שמתחברת למחשב, בדיוק כמו Expo Go.

```
cd client
npx eas-cli@latest build -p android --profile development
```

1. מתקינים את ה-APK שנוצר בטלפון.
2. בכל פעם שעובדים על האפליקציה, מריצים במחשב:
   ```
   npx expo start --dev-client
   ```
3. פותחים בטלפון את האפליקציה **TriviTop** (במקום Expo Go).

צריך לבנות מחדש רק כשמוסיפים ספרייה חדשה עם קוד native. שינויים רגילים בקוד נטענים מיד.

## 1. בדיקות עם פרסומות בדיקה (בזמן הפיתוח)

כשמשתמשים בפרסומות בדיקה, Google לא שולחת לשרת אישור צפייה (SSV). כדי שאפשר יהיה לבדוק בכל זאת:

1. **ב-Render:** נכנסים לשירות **trivitop**, ואז **Environment**, ומוסיפים `ADS_TRUST_CLIENT` = `true`.
2. **באפליקציה:**
   - גרסת הפיתוח (עם המחשב): הקובץ `client/.env.local` מכיל `EXPO_PUBLIC_ADS_TRUST_CLIENT=true` (כבר קיים, לא עולה לגיטהב).
   - APK לחברים (`preview`): ההגדרה כבר נמצאת ב-`client/eas.json` תחת `preview` → `env`.
   - גרסת החנות (`production`): **אסור** שתהיה שם ההגדרה הזו.

⚠️ **לפני ההשקה חובה למחוק את שני המשתנים האלה.** אחרת אפשר לקבל יהלומים בלי לצפות בפרסומת.

## 2. AdMob (פרסומות אמיתיות)

1. ב-https://admob.google.com לוחצים **Apps**, ואז **Add app**, ובוחרים **Android**. אם האפליקציה עוד לא בחנות, עונים **No**.
2. מעתיקים את **App ID** (נראה כמו `ca-app-pub-XXXX~YYYY`) ושולחים לי אותו. אני אעדכן את `app.json`.
3. יוצרים שתי **Ad units**:
   - **Rewarded**: בהגדרות שלה מפעילים **Server-side verification** ומכניסים את ה-URL (ובנוסף ב-Render מוסיפים `ADMOB_REWARDED_AD_UNITS` עם ה-ID של יחידה זו — בלעדיו השרת דוחה את כל האישורים):
     `https://trivitop.onrender.com/api/ads/ssv`
   - **Interstitial**.
4. שולחים לי את שני ה-Ad unit IDs (נראים כמו `ca-app-pub-XXXX/ZZZZ`). אני אכניס אותם לבנייה.

## 3. Google Play: יצירת האפליקציה ומוצרי החנות

1. ב-Play Console לוחצים **Create app**, נותנים את השם **טריוויטופ**, בוחרים **Game**, **Free**, ומאשרים את ההצהרות.
2. מעלים לפחות גרסה אחת ל-**Internal testing**. בלי זה אי אפשר ליצור מוצרים. את קובץ ה-AAB לגרסה זו ניצור יחד.
3. נכנסים ל-**Monetize**, ואז **Products**, ואז **In-app products**, ויוצרים 4 מוצרים. ה-**Product ID** חייב להיות בדיוק כמו בטבלה:

| Product ID | שם | מחיר |
|---|---|---|
| `diamonds_small` | 100 יהלומים | ₪5 |
| `diamonds_medium` | 350 יהלומים | ₪15 |
| `diamonds_large` | 900 יהלומים | ₪35 |
| `no_ads` | בלי פרסומות | ₪19.90 |

## 4. Google Cloud: חשבון שירות לאימות קניות

השרת צריך הרשאה לשאול את Google Play אם קנייה אמיתית.

1. ב-https://console.cloud.google.com בוחרים פרויקט (אפשר את זה של Gemini), ואז **IAM & Admin**, ואז **Service Accounts**, ואז **Create**. שם לדוגמה: `trivitop-play`.
2. נכנסים לחשבון שנוצר, ואז **Keys**, ואז **Add key**, ואז **JSON**. קובץ יורד למחשב. **הקובץ הזה סודי.**
3. ב-Play Console נכנסים ל-**Users and permissions** ומזמינים את האימייל של חשבון השירות, עם הרשאת **View financial data** ו-**Manage orders**.
4. ב-Render נכנסים ל-**Environment** ומוסיפים `GOOGLE_PLAY_SERVICE_ACCOUNT`. בערך מדביקים את **כל התוכן** של קובץ ה-JSON.

## 5. התחברות עם Google (OAuth)

1. ב-Google Cloud נכנסים ל-**APIs & Services**, ואז **OAuth consent screen**, וממלאים שם אפליקציה ואימייל.
2. נכנסים ל-**Credentials**, ואז **Create credentials**, ואז **OAuth client ID**:
   - **Web application**: מעתיקים את ה-Client ID.
     - ב-Render מוסיפים `GOOGLE_WEB_CLIENT_ID` עם הערך הזה.
     - שולחים לי אותו, ואני אוסיף `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` לבנייה.
   - **Android**: Package name הוא `com.trivitop.app`. את **SHA-1** מקבלים מהפקודה:
     ```
     cd client
     npx eas-cli@latest credentials -p android
     ```
     שם בוחרים את פרופיל ה-build ורואים את ה-SHA-1 fingerprint.
     אחרי ההעלאה ל-Play מוסיפים עוד Android client עם ה-SHA-1 מ-**Play Console**, תחת **App integrity** ואז **App signing**.

## סיכום משתני הסביבה

| איפה | משתנה | מתי |
|---|---|---|
| Render | `ADS_TRUST_CLIENT=true` | רק בבדיקות. למחוק לפני ההשקה |
| Render | `GOOGLE_PLAY_SERVICE_ACCOUNT` | שלב 4 |
| Render | `GOOGLE_WEB_CLIENT_ID` | שלב 5 |
| Render | `ADMOB_REWARDED_AD_UNITS` | שלב 2 (ה-ID של יחידת ה-Rewarded) |
| EAS / בנייה | `EXPO_PUBLIC_ADMOB_REWARDED_ID`, `EXPO_PUBLIC_ADMOB_INTERSTITIAL_ID` | שלב 2 |
| EAS / בנייה | `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` | שלב 5 |
