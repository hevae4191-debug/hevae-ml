# HEVAE V6.4.0 — Déploiement

## 1. Sauvegarde
Conserver le ZIP V6.3.0 comme version de retour arrière avant toute mise en production.

## 2. Supabase — migration Phase 7
Dans **Supabase → SQL Editor → New query**, coller tout le contenu de :

`supabase/migrations/20260930_hevae_automation_phase7.sql`

Puis cliquer sur **Run** et attendre `Success`.

Aucune nouvelle migration Phase 2/3/4/5/6 n’est requise.

## 3. Vérifications SQL
Exécuter :

```sql
select routine_name
from information_schema.routines
where routine_schema = 'public'
and routine_name in (
  'hevae_notify_once',
  'hevae_register_document_upload',
  'hevae_create_deadline_notifications'
)
order by routine_name;
```

Puis :

```sql
select column_name
from information_schema.columns
where table_schema='public'
and table_name='document_requests'
and column_name='fulfilled_path';
```

## 4. Test du moteur de rappel
Avant de programmer Cron, lancer manuellement :

```sql
select public.hevae_create_deadline_notifications();
```

Le résultat est un entier correspondant au nombre de notifications créées. Une valeur `0` est normale s’il n’existe aucune échéance aujourd’hui/demain ou rappel récent.

## 5. Supabase Cron
Dans **Supabase → Integrations → Cron**, créer un job :

- **Nom :** `hevae-daily-deadline-reminders`
- **Schedule :** `0 7 * * *` (07:00 UTC)
- **SQL :**

```sql
select public.hevae_create_deadline_notifications();
```

Supabase Cron prend en charge les jobs récurrents via syntaxe cron et l’exécution de fonctions PostgreSQL. citeturn428484search1turn428484search5

Une alternative SQL existe dans :

`supabase/cron/20260930_hevae_daily_deadline_reminders.sql`

Ne pas exécuter ce fichier deux fois sans vérifier qu’un job du même nom n’existe pas déjà.

## 6. Netlify
Déployer le ZIP V6.4.0 à la place de V6.3.0.

## 7. Tests fonctionnels
### Étudiant
- ouvrir **Documents** ;
- constater les demandes en attente ;
- sélectionner une demande dans **Associer à une demande** ;
- envoyer un PDF/JPG/PNG ;
- vérifier que la demande passe à **Reçu** ;
- vérifier que le fichier passe à **En vérification** ;
- revenir dans Notifications et vérifier la notification automatique ;
- se déconnecter/reconnecter pour vérifier la persistance.

### Conseiller
- demander un document ;
- vérifier que l’étudiant reçoit automatiquement une notification ;
- passer une pièce en `in_review`, `validated` ou `needs_correction` ;
- vérifier la notification correspondante ;
- modifier une étape ou une échéance ;
- répondre à un ticket ;
- vérifier que l’étudiant reçoit la notification ;
- ouvrir Échéances et vérifier que les échéances de parcours et de documents sont regroupées.

## 8. Sécurité / production
Ne jamais ajouter de `service_role`, `sb_secret_*`, secret SMTP ou autre secret dans les fichiers publics du site.
