# HEVAE V6.4.0 — Automatisation des opérations

## Objectif
Automatiser les notifications in-app, les rappels d’échéances et rendre le workflow documentaire traçable, sans remplacer l’architecture HTML/CSS/JS + Supabase.

## Livré
- notifications automatiques pour demandes de documents, statuts documentaires, avancée du parcours et tickets/messages support ;
- fonction RPC sécurisée `hevae_register_document_upload` pour enregistrer chaque nouveau dépôt dans `document_reviews` ;
- association d’un upload étudiant à une demande de document ;
- `fulfilled_path` sur `document_requests` pour relier la demande au fichier reçu ;
- rappels d’échéance via `hevae_create_deadline_notifications()` pour les étapes et demandes documentaires ;
- vue admin Échéances enrichie avec les demandes de pièces ;
- rafraîchissement automatique des notifications côté étudiant toutes les 60 secondes lorsque l’onglet est actif ;
- nettoyage automatique du fichier Storage si l’enregistrement du workflow échoue après upload.

## Sécurité
Aucune clé secrète n’est introduite. Les fonctions exposées au client sont limitées au rôle `authenticated` et valident `auth.uid()`. Les RLS existantes ne sont pas désactivées.

## Migration
`supabase/migrations/20260930_hevae_automation_phase7.sql`

## Cron
`supabase/cron/20260930_hevae_daily_deadline_reminders.sql` contient la planification quotidienne.

La migration ne force pas `pg_cron` afin de ne pas supposer qu’il est activé sur le projet. Supabase Cron permet de planifier l’exécution d’une fonction PostgreSQL et de consulter l’historique des runs depuis le Dashboard. citeturn428484search1turn428484search5

## Limites
- la phase automatise les notifications **dans l’application** ; aucun e-mail Brevo n’est envoyé automatiquement ici ;
- la lecture/non-lecture reste locale comme dans la version précédente ;
- la planification quotidienne doit être activée dans Supabase Cron après la migration.
