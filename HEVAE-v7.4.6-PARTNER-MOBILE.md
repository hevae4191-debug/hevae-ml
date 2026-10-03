# HEVAE ML V7.4.6 — Partner mobile overflow

## Objectif
Corriger le débordement restant dans la section « Partenaire voyage / Heva Billets » sur les écrans très étroits, notamment 372 × 739 px.

## Cause identifiée
La couche V7.2 applique `white-space: nowrap` aux balises `em` des grands titres, y compris le titre partenaire. À 372 px, la ligne « Heva Billets simplifie le trajet. » peut donc dépasser la largeur utile et être coupée.

## Correction
- retour à la ligne du titre partenaire sous 390 px ;
- sécurisation du paragraphe ;
- badges « Réservation », « E-billet » et « Paiement » en une colonne sous 390 px ;
- aucun changement JavaScript, Supabase, espace étudiant ou back-office.

## Validation
- `npm run check`
- `npm run build`
- `git diff --check`
- contrôle ciblé à 372 × 739 px
