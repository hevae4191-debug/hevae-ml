# HEVAE ML V7.4.5 — Mobile Overflow Fix

## Objectif
Corriger le débordement horizontal observé sur smartphone dans les sections contact et partenaire, sans modifier l'espace étudiant, le back-office ou Supabase.

## Correction
- limitation des largeurs intrinsèques des grilles/flex sur mobile ;
- `min-width: 0` sur les conteneurs susceptibles de forcer la largeur ;
- retour à `width: 100%` des blocs de formulaire/contact ;
- retour à la ligne des contenus longs ;
- garde-fou `overflow-x: hidden` sur le viewport mobile uniquement.

## Impact
Aucune modification de JavaScript applicatif, Supabase, app.html ou admin.html.
