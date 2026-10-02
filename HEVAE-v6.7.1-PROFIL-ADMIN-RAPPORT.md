# HEVAE V6.7.1 — Correctif modification profil administrateur

## Problème traité
Le formulaire de modification du profil affichait un message générique « droits conseiller » même lorsque l'erreur pouvait provenir d'une ligne de profil inexistante ou d'un rafraîchissement post-enregistrement.

## Correctifs
- `admin.js` utilise désormais `upsert(..., { onConflict: "user_id" })` sur `student_profiles`.
- Retour détaillé avec `.select(...).single()` pour vérifier que l'enregistrement a réellement été écrit.
- Les modifications `full_name` / `field` sont répercutées dans `dossiers` si la ligne existe.
- Le rafraîchissement des listes ne transforme plus une sauvegarde réussie en faux échec.
- Les erreurs Supabase sont journalisées avec message/code/details/hint.
- `admin.html` charge `admin.js?v=6.7.1` pour éviter l'ancien cache.
- Nouvelle policy RLS additive `student_profiles_staff_insert` pour permettre à un membre HEVAE autorisé de créer le miroir d'un étudiant qui n'en possède pas encore.

## Migration
Exécuter une seule fois :
`supabase/migrations/20261001_hevae_profile_admin_write.sql`

Aucune donnée existante n'est supprimée.
