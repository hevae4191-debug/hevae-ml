# HEVAE V6.8.0 — Tests

## Automatisés
- JavaScript syntax: `node --check app.js`, `node --check admin.js`, `node --check heva-extras.js`.
- HTML DOM IDs: no duplicate IDs on `index.html`, `app.html`, `admin.html`.
- Static JS → DOM references: no missing referenced IDs in the three primary scripts.
- `data-view` targets: all referenced views exist in the corresponding HTML.
- Local asset references: no missing local `src`/`href` references.
- Buttons: all buttons declare an explicit `type`.
- Runtime secrets: no `sb_secret_` or `service_role` values detected in runtime files.
- Cache-busting: public/app/admin assets all point to V6.8.0.

## Manuels après publication
- Public desktop/mobile: menu, mode Études/Tourisme, parcours, tourisme, équipe, témoignages, FAQ, formulaire, WhatsApp.
- Student: login, profile/photo, dashboard, notifications, deadlines, documents, support, 9-step journey.
- Admin: login, Overview, Students, Student 360, Documents, Tickets, Parcours, Échéances, Équipe, mobile menu.
- Supabase: confirm existing RLS and Cron remain active; no new migration for V6.8.0.

## Limitation
Un test Chromium automatisé complet n’a pas pu naviguer vers les fichiers locaux dans l’environnement de travail (`ERR_BLOCKED_BY_ADMINISTRATOR`). Les contrôles applicatifs réels doivent donc être faits sur l’URL Netlify après publication.
