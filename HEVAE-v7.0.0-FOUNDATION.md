# HEVAE V7.0.0 — Modern Foundation

Cette version prépare HEVAE ML à une évolution progressive vers un niveau produit plus proche d'une plateforme moderne comme Heva Billets, sans réécriture brutale.

## Changements

- Node.js ajouté comme outil de développement/build via `npm`.
- Build reproductible vers `dist/`.
- Serveur de développement Node sans dépendance externe.
- Dockerfile + docker-compose pour un environnement reproductible.
- Git/EditorConfig prêts pour le dépôt source.
- Netlify configuré pour construire avec Node puis publier `dist/`.
- Contrôles automatiques des assets, références locales, IDs et secrets publics.
- Version de cache préparée pour V7.0.0.

## Philosophie

Supabase, Auth, Storage, RLS, parcours 9 étapes, tickets, documents, notifications et Student 360° restent inchangés fonctionnellement dans cette phase.
