# HEVAE V6.3.0 — Déploiement Student 360 interactif

## 1. Supabase

Exécuter une seule fois dans `SQL Editor` :

`supabase/migrations/20260930_hevae_activity_log.sql`

Cette migration crée `public.hevae_activity_log`, son RLS, la fonction `log_hevae_activity()` et les triggers d'historique.

Vérifier ensuite :

```sql
select count(*) as total from public.hevae_activity_log;
```

Puis vérifier que RLS est active :

```sql
select tablename, rowsecurity
from pg_tables
where schemaname='public'
  and tablename='hevae_activity_log';
```

Le résultat attendu est `rowsecurity = true`.

## 2. Netlify

Déployer le ZIP V6.3.0 à la racine du site, en remplacement de la version précédente.

Après publication, ouvrir :

`https://hevamaliprocedure.netlify.app/admin.html`

## 3. Tests métier

1. Ouvrir un étudiant.
2. Modifier son profil et enregistrer.
3. Modifier l'étape et renseigner une échéance.
4. Ouvrir un ticket depuis la fiche 360°.
5. Répondre directement depuis la fiche étudiant.
6. Ajouter une note interne.
7. Demander un document.
8. Modifier le statut d'un document.
9. Vérifier que l'historique 360° s'enrichit avec les nouvelles actions.

Aucune clé secrète ne doit être ajoutée au dépôt public. La configuration Supabase côté navigateur doit utiliser uniquement la clé Publishable déjà en place.
