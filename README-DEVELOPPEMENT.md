# HEVAE ML — socle de développement V7

Le projet reste une application web HTML/CSS/JavaScript + Supabase. Node.js sert désormais d'environnement de développement et de build, sans imposer une migration de framework.

## Commandes

```bash
npm run dev
npm run check
npm run build
npm run preview
```

## Docker

```bash
docker compose up --build
```

Le site est disponible sur `http://localhost:4173`.

## Git

Après avoir placé le projet dans son dossier définitif :

```bash
git init
git add .
git commit -m "chore: establish HEVAE modern development foundation"
git branch -M main
```

Ajoute ensuite le remote GitHub de ton projet avant de faire `git push`.

## Production Netlify

La configuration `netlify.toml` utilise Node pour construire le dossier `dist`. Le runtime reste statique et compatible avec l'architecture actuelle.

## V7.1
La refonte publique est isolée dans `public-v71.css` et `public-v71.js` afin de ne pas toucher à la logique métier de l'espace étudiant ou du back-office.
