# HEVAE V6.5.0 — Déploiement

## Supabase
Aucune nouvelle migration.
Le contrôle facultatif est `supabase/verification/20261001_hevae_production_audit.sql`.

## Netlify
1. Conserver le déploiement V6.4.0 comme point de retour.
2. Déployer le ZIP V6.5.0.
3. Attendre `Published`.
4. Tester `/`, `/app.html` et `/admin.html`.
5. Faire `Ctrl + Shift + R`.
6. Tester connexion étudiant, photo, documents, notifications, tickets, parcours 9 étapes et connexion admin.
7. Tester sur un téléphone.

## Retour arrière
Utiliser l'ancien déploiement Netlify si un problème critique apparaît.
