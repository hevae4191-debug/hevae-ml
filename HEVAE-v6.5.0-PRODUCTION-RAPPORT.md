# HEVAE V6.5.0 — Stabilisation production

## But
Passer d'une plateforme fonctionnelle à une base plus propre pour la mise en production : sécurité HTTP, cache contrôlé, accessibilité, état réseau et vérification Supabase.

## Changements
- `_headers` réécrit au format Netlify valide.
- CSP et headers de sécurité appliqués via une règle `/*`.
- `/app.html` et `/admin.html` renvoient `X-Robots-Tag: noindex`.
- `supabase-config.js` utilise un cache court afin qu'une rotation de clé publique soit rapidement prise en compte.
- JS/CSS versionnés 6.5.0 et cache long pour les assets versionnés.
- Bandeau réseau uniquement lorsque le navigateur passe hors ligne.
- Skip-link pour clavier/accessibilité.
- Version du portail étudiant passée à v6.5.0.
- Audit Supabase SQL strictement en lecture seule.

## Supabase
Aucune migration de schéma requise.
Le fichier `supabase/verification/20261001_hevae_production_audit.sql` peut être exécuté pour contrôler les tables, RLS, fonctions, buckets et Cron.

## Tests statiques
- `node --check admin.js`
- `node --check app.js`
- `node --check heva-extras.js`
- contrôles des versions d'assets
- contrôle des références `networkStatus`
- recherche de secrets serveur (`service_role`, `sb_secret`, `private_key`, secrets SMTP)
- contrôle du contenu du ZIP à sa racine

## Limite
La validation Chromium automatisée n'est pas disponible dans l'environnement actuel ; les tests visuels finaux restent à effectuer après publication sur Netlify.
