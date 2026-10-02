# Déploiement HEVAE V6.7.1

1. Dans Supabase SQL Editor, exécuter `supabase/migrations/20261001_hevae_profile_admin_write.sql`.
2. Vérifier `Success`.
3. Sur Netlify, déployer ce package.
4. Ouvrir `/admin.html` et faire `Ctrl + Shift + R`.
5. Ouvrir un étudiant, Modifier le profil, enregistrer.

Aucune autre migration précédente ne doit être rejouée.
