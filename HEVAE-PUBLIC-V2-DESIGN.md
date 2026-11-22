# HEVAE ML — Refonte de la vitrine publique V2

## Décision de conception
La vitrine publique passe d'une page longue organisée en ancres à cinq pages spécialisées : Accueil, Études en Russie, Voyage & tourisme, À propos et Contact.

L'espace étudiant (app.html) et le back-office (admin.html) restent des applications séparées. Leur code, leurs permissions, leur configuration Supabase, les migrations et les données ne font pas partie de cette refonte.

## Référence de méthode
Le dépôt hevae4191-debug/lancetonsite sert de référence de qualité de conception :
- comprendre les parcours et les objections avant de dessiner ;
- donner à chaque page sa composition propre au lieu de dupliquer un même gabarit ;
- choisir des photographies contextualisées et créditer les sources ;
- définir une hiérarchie typographique, une palette à rôles clairs et des composants réutilisables ;
- refuser les dégradés décoratifs, les grilles de cartes identiques, les blobs, les animations gratuites et les faux éléments de preuve ;
- concevoir pour le clavier, les petits écrans et la réduction du mouvement.

La direction visuelle HEVAE est distincte de celle de la vitrine de référence : bleu profond, ivoire, terre cuite et ocre. La composition est éditoriale, avec des titres affirmés et des images traitées comme des contenus plutôt que des fonds décoratifs.

## Identité visuelle V2

### Couleurs
- Encre profonde #0D2230 : fonds institutionnels et titres inversés.
- Bleu HEVAE #1C536D : liens et sections d'action.
- Papier #F4F0E8 : fond principal.
- Ivoire #FAF8F2 : surfaces de lecture.
- Terre cuite #B96D49 : repères éditoriaux et accents.
- Ocre #D5A05D : action principale sur fond sombre.

### Typographies
- Bricolage Grotesque : titres, navigation de marque et chiffres.
- Manrope : texte courant, formulaires et informations pratiques.
- Instrument Serif : accent éditorial ponctuel dans les titres, jamais pour les paragraphes longs.

### Règles d'interface
- Largeur de lecture limitée et marges généreuses.
- Un seul appel à l'action dominant par bloc.
- Les listes structurées remplacent les cartes répétitives lorsque l'information est séquentielle.
- Pas de parallax, de tilt, de halo, de blob ou de fausse interface client.
- Transitions courtes et discrètes ; respect de prefers-reduced-motion.
- Focus clavier visible, libellés de formulaire explicites et navigation mobile native via details.

## Contenu et conversion
Le contenu reprend les activités et coordonnées déjà affichées sur la vitrine HEVAE. Il ne crée pas de témoignages, de chiffres d'activité, de taux de réussite, de partenaires universitaires ou de disponibilités fictives.

Les décisions de visa sont explicitement laissées aux autorités compétentes. Les prix de transport, de logement et de scolarité sont distingués du tarif d'accompagnement. Les conditions de l'offre à 2 500 000 FCFA doivent être détaillées au client avant engagement.

Le formulaire de contact prépare un message WhatsApp ; il ne stocke pas la demande sur le site. Cette différence est indiquée à proximité du formulaire.

## Médias
- Les photographies de Moscou et Saint-Pétersbourg reprennent les images déjà employées par HEVAE et conservent un lien vers leur source Wikimedia Commons.
- La photographie de la falaise de Bandiagara est attribuée à Jialiang Gao, Wikimedia Commons, licence CC BY-SA 3.0 : https://commons.wikimedia.org/wiki/File:Bandiagara_Escarpment_Mali.jpg
- Les logos HEVAE, MMD et Heva Billets existants sont conservés.
- Aucun faux portrait d'équipe ni faux témoignage n'est introduit.

## Contrôles attendus avant publication
1. npm run check
2. npm run build
3. Vérifier les pages à 1440 px, 768 px et 375 px.
4. Vérifier la navigation mobile, les liens vers l'espace étudiant et le formulaire WhatsApp.
5. Vérifier les images distantes, leur attribution et les aperçus Open Graph.
6. Vérifier les pages légales, le sitemap et les en-têtes Netlify.
7. Comparer la vitrine en prévisualisation avant de promouvoir ou fusionner la branche.
