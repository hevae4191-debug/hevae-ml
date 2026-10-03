# HEVAE ML V7.4.4 — Hero + logo refinement

## Objectif
Renforcer le Hero et les animations du site public sans toucher à Supabase, à l’espace étudiant ou au back-office.

## Logo HEVAE ML
- `Image/logo.JPG` reste la source originale.
- Ajout d’un recadrage haute qualité `Image/logo-hd.webp` pour les emplacements de marque de la page publique.
- Suppression des transformations sur les logos publics (pas de scale au hover, pas de filtre, pas d’animation).
- Tailles légèrement augmentées sur desktop et mobile.

## Hero
- nouvelle couche de lumière et de profondeur pilotée par la position du pointeur sur desktop ;
- anneau de composition autour de l’aperçu du portail ;
- halo animé derrière l’aperçu ;
- sheen sur le sélecteur de mode et le CTA principal ;
- soulignement animé discret du message clé ;
- retours visuels lors du changement Études/Tourisme ;
- interactions conservées GPU-friendly et désactivées avec `prefers-reduced-motion`.

## Sécurité / architecture
- aucune modification Supabase ;
- aucune migration SQL ;
- aucune nouvelle dépendance npm ;
- aucun secret ajouté ;
- uniquement la page publique et les scripts de build/check pour enregistrer les nouveaux assets.
