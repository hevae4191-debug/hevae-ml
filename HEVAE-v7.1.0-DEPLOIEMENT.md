# HEVAE ML V7.1.0 — Déploiement

## Développement local
```powershell
npm run check
npm run build
npm run dev
```

Ouvrir `http://localhost:4173`.

## Git
La version doit être développée sur :
`feature/v7.1-public-redesign`

Après validation :
```powershell
git add .
git commit -m "feat: redesign public experience"
git push -u origin feature/v7.1-public-redesign
```

## Production
Ne pas déployer sur `main` avant validation complète.
Le build Netlify reste `npm run build` et publie `dist/`.
