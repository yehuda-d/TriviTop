# העלאת השרת של טריוויטופ לאוויר

המדריך מסביר איך להעלות את השרת לאוויר בחינם. הסדר: מסד נתונים ב-Neon, שרת ב-Render, ושמירה על השרת ער עם UptimeRobot.

## 0. שינוי שם הריפו בגיטהב (חד-פעמי)

1. בגיטהב, נכנסים לריפו `CodePath-`, ואז **Settings** → **General** → **Repository name**.
2. משנים את השם ל-`TriviTop` ולוחצים **Rename**.
3. במחשב, בתיקיית הפרויקט, מריצים:
   ```bash
   git remote set-url origin https://github.com/yehuda-d/TriviTop.git
   ```

## 1. מפתח Gemini (חינם), בשביל יצירת שאלות

1. נכנסים ל-https://aistudio.google.com ומתחברים עם חשבון Google.
2. לוחצים **Get API key**, ואז **Create API key**, ומעתיקים את המפתח.
3. פותחים את הקובץ `server/.env` ומוסיפים שורה:
   ```
   GEMINI_API_KEY=המפתח-שהעתקת
   ```
   הקובץ `.env` לא עולה לגיט, כך שהמפתח נשאר אצלך במחשב.

## 2. מסד נתונים ב-Neon (חינם)

1. נרשמים ב-https://neon.tech.
2. יוצרים פרויקט חדש:
   - **Name:** `trivitop`
   - **Region:** `AWS Europe Central (Frankfurt)`, כי הוא קרוב ל-Render.
3. במסך **Connection Details**, מעתיקים את ה-**Connection string**. הוא מתחיל ב-`postgresql://` ומסתיים ב-`?sslmode=require`.

## 3. שרת ב-Render (חינם)

1. נרשמים ב-https://render.com עם חשבון הגיטהב.
2. לוחצים **New**, בוחרים **Blueprint**, ובוחרים את הריפו `TriviTop`. Render יזהה את הקובץ `render.yaml`.
3. כש-Render מבקש ערכים:
   - `DATABASE_URL`: ה-Connection string מ-Neon.
   - `GEMINI_API_KEY`: המפתח משלב 1.
4. לוחצים **Apply**. הבנייה לוקחת כמה דקות.
5. כשהבנייה מסתיימת, פותחים בדפדפן את `https://trivitop.onrender.com/health`. אמור להופיע:
   ```json
   {"ok":true,"db":true}
   ```
   אם Render נתן כתובת אחרת, למשל עם מספר בסוף, צריך להשתמש בה בכל מקום במדריך.

## 4. מילוי שאלות במסד הנתונים באוויר

מהמחשב, בתיקייה `server`. מחליפים את `<NEON_URL>` ב-Connection string מ-Neon:

```bash
DATABASE_URL="<NEON_URL>" npm run gen:geo
DATABASE_URL="<NEON_URL>" npm run gen:llm -- --all --count 30
```

- הפקודה הראשונה יוצרת כ-540 שאלות דגלים וגיאוגרפיה תוך שניות.
- הפקודה השנייה יוצרת שאלות לכל הנושאים ולכל דרגות הקושי. היא לוקחת זמן, כי השכבה החינמית של Gemini מוגבלת בקצב. אפשר להריץ אותה שוב מתי שרוצים, ושאלות כפולות מסוננות אוטומטית.

## 5. שמירה על השרת ער עם UptimeRobot (חינם)

בתוכנית החינמית של Render, השרת "נרדם" אחרי 15 דקות בלי פניות, והפנייה הבאה לוקחת כחצי דקה עד דקה.

1. נרשמים ב-https://uptimerobot.com.
2. לוחצים **New monitor** וממלאים:
   - **Type:** HTTP(s)
   - **URL:** `https://trivitop.onrender.com/health`
   - **Interval:** 5 minutes
3. שומרים.

## בדיקה

```bash
curl https://trivitop.onrender.com/health
curl https://trivitop.onrender.com/api/topics
```

הפקודה הראשונה צריכה להחזיר `{"ok":true,"db":true}`, והשנייה רשימה של 20 נושאים.
