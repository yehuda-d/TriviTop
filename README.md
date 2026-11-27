# טריוויטופ (TriviTop)

**טריוויטופ – טריוויה וחידון ידע כללי**

אפליקציית טריוויה לאנדרואיד (React Native / Expo) עם שרת Express + PostgreSQL.

- תכנון: [docs/superpowers/specs/2026-11-27-trivitop-design.md](docs/superpowers/specs/2026-11-27-trivitop-design.md)
- העלאה לאוויר: [docs/deploy.md](docs/deploy.md)

## הרצה מקומית

```bash
docker compose up -d
cd server
cp .env.example .env
npm i
npm run migrate
npm run dev
```

בדיקות: `cd server && npm test`

אפליקציה: `cd client && npm i && npx expo start` (פותחים ב-Expo Go בטלפון).
