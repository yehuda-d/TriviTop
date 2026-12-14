# גיבוי המסד ושחזור

## איך זה עובד
- כל לילה ב-00:30 UTC רצה הפעולה **Backup database** ב-GitHub Actions (`.github/workflows/backup-db.yml`).
- היא שומרת עותק מלא של מסד הייצור (Neon), מוצפן ב-AES-256 עם הסיסמה שבסוד `BACKUP_PASSPHRASE`.
- כל גיבוי נשמר 30 יום בתור artifact של הריצה (Actions ← Backup database ← הריצה ← Artifacts).
- המאגר ציבורי, ולכן הקובץ מוצפן. בלי הסיסמה אי אפשר לקרוא אותו.
- אפשר להריץ גיבוי ידני: Actions ← Backup database ← Run workflow.

## הגדרה חד-פעמית
1. ב-GitHub: Settings ← Secrets and variables ← Actions ← New repository secret.
2. שם: `BACKUP_PASSPHRASE`. ערך: סיסמה ארוכה ואקראית.
3. **לשמור את הסיסמה גם במנהל סיסמאות.** GitHub לא מציג אותה שוב, ובלעדיה אי אפשר לשחזר.

## שחזור
1. מורידים את ה-artifact מהריצה הרצויה ופותחים את ה-zip (בפנים `db.dump.gpg`).
2. מפענחים:
   ```
   gpg --decrypt --output db.dump db.dump.gpg
   ```
3. משחזרים למסד ריק (למשל branch חדש ב-Neon, או המסד המקומי ב-Docker), עם pg_restore בגרסה 18 ומעלה:
   ```
   pg_restore --no-owner --no-privileges --dbname "<connection string>" db.dump
   ```
4. בודקים שהנתונים תקינים, ורק אז מחליפים את `DATABASE_URL` ב-Render וב-GitHub.
