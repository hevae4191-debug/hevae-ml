# HEVAE V6.8.0 — Déploiement

## Netlify
Déployer le contenu du ZIP à la racine du site.

## Supabase
Aucune nouvelle migration SQL pour V6.8.0. Les migrations déjà installées (parcours 9 étapes, activité, automatisation, profil admin) sont conservées.

## Contrôles post-déploiement
1. Site public : menu mobile, mode Études/Tourisme, parcours interactif, équipe, témoignages, FAQ, formulaire.
2. Espace étudiant : connexion, dashboard, notifications, échéances, documents, profil/photo, support.
3. Back-office : connexion admin/conseiller, navigation mobile, étudiants, Student 360°, documents, tickets, parcours, échéances, équipe.
4. Vérifier `Ctrl + Shift + R` après publication pour purger le cache du navigateur.

## Rollback
Conserver le ZIP V6.7.2 comme version de repli immédiat.
