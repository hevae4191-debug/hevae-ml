# HEVAE V6.6.0 — Experience & Productivity

## Objectif
Amélioration simultanée de l'espace étudiant et du back-office sans migration Supabase supplémentaire.

## Espace étudiant
- Ajout d'un bloc « Vos prochaines échéances » alimenté uniquement par `dossier_steps` et `document_requests` réellement accessibles.
- Les échéances en retard / aujourd'hui / à 7 jours sont prioritaires.
- Ajout du badge de notifications non lues dans la navigation.
- Raccourci `/` sur les vues disposant d'une recherche.
- États d'échéances et responsive mobile adaptés.

## Back-office
- Filtres rapides dans la vue Étudiants : Tous / Dossiers actifs / À surveiller.
- Synchronisation visuelle des filtres rapides avec les raccourcis de la sidebar.
- Raccourcis `/` et `Ctrl/Cmd+K` pour accéder rapidement aux recherches.
- Ajustements responsive de la barre d'outils.

## Supabase
Aucune nouvelle migration SQL. Les données utilisées sont celles des tables déjà présentes et sécurisées : `dossier_steps`, `document_requests`, `notifications`.

## Validation
- `node --check app.js`
- `node --check admin.js`
- Vérification des références locales et versionnement des scripts.
- Les données d'échéances ne sont jamais inventées.
