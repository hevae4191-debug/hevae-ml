# HEVAE V6.8.0 — Quality & UX

## Objectif
Stabiliser et homogénéiser le site public, le portail étudiant et le back-office sans migration d’architecture.

## Public
- Correction de doublons dans la navigation.
- Menu mobile plus accessible : Escape, focus initial, focus trap, retour de focus.
- Navigation de section avec `aria-current=location`.
- Cache des assets aligné sur V6.8.0.
- Sécurité UX contre le flash de contenu caché : le contenu reste visible si JavaScript n’est pas disponible.
- Amélioration des attributs d’images et prévention de layout shift sur les logos connus.
- Conservation de Témoignages, Équipe et Tourisme.
- Mode Études/Tourisme mémorisé pendant la session.

## Espace étudiant
- Cache des CSS/JS/config aligné sur V6.8.0.
- `aria-busy` couvre maintenant l’ensemble du chargement initial des données.
- Au retour en ligne, le dossier, les notifications, les demandes et les tickets sont rafraîchis.
- La barre mobile respecte les safe areas.

## Back-office
- Cache CSS/JS/config aligné sur V6.8.0.
- Accès rapide « Voir le site » dans la topbar.
- Menu mobile : fermeture par Escape et clic extérieur.
- Focus-visible renforcé.
- Rafraîchissement automatique périodique du tableau de bord lorsque l’agent n’est pas en train d’éditer.

## Supabase
Aucune nouvelle migration. Les RLS existantes sont conservées.

## Contrôles réalisés
- node --check : app.js, admin.js, heva-extras.js.
- IDs HTML uniques sur index/app/admin.
- Références locales contrôlées.
- Absence de clés `sb_secret_` / `service_role` dans le package.
- Cache-busting versionné sur les trois surfaces.
- Les tests Chromium complets restent limités par l’environnement d’exécution (`ERR_BLOCKED_BY_ADMINISTRATOR` sur les navigations locales).
