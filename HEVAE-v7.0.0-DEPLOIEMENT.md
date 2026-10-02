# HEVAE V7.0.0 — Déploiement et développement

## Netlify

Le projet est maintenant prêt à utiliser Node.js pour le build :

```bash
npm run build
```

Le résultat de production est dans `dist/`.

`netlify.toml` contient :

- build command : `npm run build`
- publish directory : `dist`
- Node.js : `22`

Pour un déploiement manuel, vous pouvez aussi envoyer le contenu du ZIP `HEVAE-v7.0.0-netlify.zip`.

## Développement Node.js

```bash
npm run dev
```

Puis ouvrir : `http://localhost:4173`.

Validation :

```bash
npm run check
```

Build :

```bash
npm run build
```

## Docker

Docker est un environnement de développement, pas une dépendance obligatoire du site en production :

```bash
docker compose up --build
```

Puis : `http://localhost:4173`.

## Git

Le dépôt de travail V7.0.0 a été initialisé avec un premier commit :

`271893a chore: establish HEVAE modern development foundation`

Pour brancher le projet à GitHub :

```bash
git remote add origin <URL_DU_DEPOT>
git push -u origin main
```

## Supabase

Aucune nouvelle migration SQL n'est requise pour V7.0.0. Le build et l'outillage n'altèrent pas Auth, RLS, Storage, les tables métier ou les automatisations existantes.
