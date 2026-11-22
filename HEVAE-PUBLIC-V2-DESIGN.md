# HEVAE ML — Direction artistique V2.1

## Retour utilisateur
La première V2 a été jugée trop générique : elle éloignait l'identité HEVAE de ses couleurs de marque et manquait de mouvement, de profondeur éditoriale et de personnalité. Cette V2.1 corrige ces points.

## Référence de conception
Référence principale : dépôt GitHub hevae4191-debug/lancetonsite.
Règles effectivement reprises :
- choisir une composition au regard du métier et de l'action attendue ;
- éviter le gabarit générique hero photo + deux boutons + trois cartes ;
- concevoir un sujet visuel vivant et une scène qui évolue au défilement ;
- faire suivre la narration à une progression réelle du service ;
- conserver les textes visibles sans animation et respecter prefers-reduced-motion ;
- limiter les effets, utiliser une grille éditoriale, varier les tailles de visuels et ne jamais fabriquer de preuve sociale ;
- rendre la pause de l'animation accessible.

Composition HEVAE : récit éditorial et scène de mobilité. Le visuel principal illustre le départ depuis Bamako et le parcours vers les études en Russie ; il ne prétend pas représenter une route aérienne réelle. Les pages de détail restent plus calmes et privilégient les listes, explications et questions.

## Identité de marque
HEVAE conserve exclusivement sa famille chromatique bleue et blanche :
- Bleu nuit #041A39 / #082B5C : profondeur, fonds institutionnels et textes.
- Bleu principal #0A6CF5 : action et liens.
- Bleu secondaire #2D83FF : lumière, mouvement et accents.
- Bleu clair #8DBAFF et #DCEFFF : reflets, surfaces et profondeur.
- Blanc #FFFFFF et fond froid #F6F9FC.

La sensation de volume vient de plusieurs niveaux de bleu, de reflets, de dégradés de lumière froide, d'ombres bleues et de surfaces translucides. Aucune couleur chaude n'est introduite dans l'identité.

## Typographie
- Satoshi, via le service officiel Fontshare : titres, corps, navigation et interface.
- Hiérarchie créée par les graisses, les tailles, la longueur des lignes et les espacements, pas par une accumulation de polices.
- Pas d'interlettrage excessif ; les grands titres doivent rester lisibles sur téléphone.

Les fichiers de police ne sont pas stockés dans le dépôt. La feuille de style est appelée depuis Fontshare.

## Mouvement et profondeur
- Hero : halo bleu animé, globe stylisé avec éclairage, grille et trajectoire visuelle, cartes flottantes discrètes.
- Interaction de souris à deux plans, uniquement sur appareils à pointeur fin.
- Un visiteur peut mettre en pause l'animation du hero.
- Récit au défilement : les étapes du parcours actualisent le visuel et la légende.
- Révélations de sections et images au défilement, mouvements doux et courts.
- Aucun lissage artificiel du défilement, aucun curseur personnalisé global, aucun mouvement décoratif sur chaque carte.
- Mode réduction du mouvement : pas d'animations continues ni d'épinglage ; le contenu est intégralement lisible.

## Contenu et conversion
- Home structurée autour de deux activités séparées : études en Russie, voyage & tourisme.
- Neuf étapes détaillées du parcours étudiant.
- Comparaison de destinations présentée comme pistes à examiner, pas comme promesse d'admission.
- Exigences de visa et limites de l'accompagnement visibles.
- Heva Billets reste une plateforme distincte pour la réservation.
- Aucun taux de réussite, faux avis, chiffre d'activité, tarif inventé ou disponibilité supposée.
- Le formulaire WhatsApp n'enregistre pas les informations sur le site ; il prépare un message que le visiteur choisit d'envoyer.

## Préservation technique
- app.html, admin.html, scripts d'espace étudiant et de back-office, configuration Supabase et migrations ne sont pas modifiés.
- La vitrine statique continue d'être construite vers dist/ pour Netlify.
- Le CSP autorise les ressources de police Fontshare et les scripts GSAP/ScrollTrigger depuis jsDelivr.

## Contrôles avant fusion
1. npm run check
2. npm run build
3. Contrôle visuel 1440, 1280, 768, 390 et 360 px.
4. Contrôle du hero et de son bouton pause.
5. Contrôle du récit au défilement sur ordinateur et de son repli vertical sur mobile.
6. Contrôle avec prefers-reduced-motion.
7. Contrôle du formulaire WhatsApp, de ses champs conditionnels, des liens de l'espace étudiant et de Heva Billets.
8. Vérification des médias et des crédits.
9. Confirmer que le tarif affiché de 2 500 000 FCFA et le périmètre exact de l'offre sont toujours à jour avant publication.


## HEVAE 2.2 — compositions réalisées
- Hero de départ : fenêtre d’avion en perspective, canvas 2D avec quatre textures de nuages FBM périodiques de 512 × 160 px, aile dessinée en canvas, éclairage bleu-lavande et mise à l’échelle au défilement.
- Pause explicite, rendu suspendu hors écran et onglet masqué ; version statique sans épinglage avec mouvement réduit.
- Méthode : cinq étapes d’accompagnement mises en regard d’un viseur photo sticky, cinq photographies avec crédits et activation de l’étape la plus proche du centre de l’écran.
- Orientation : quatre repères reliés par arcs SVG, centres mesurés avec les offsets des cartes et recalculés par ResizeObserver ; progression ScrollTrigger en scrub.
- FAQ : accordéon natif details/summary nommé, verre dépoli liquide, focus intérieur, liens directs e-mail et téléphone, repli opaque.
- Boutons pilules : flèche circulaire qui traverse le libellé sans changer la largeur du bouton.
- Les photos de la méthode proviennent de Wikimedia Commons ; licences et crédits sont indiqués sous la section. Vérifier les URL de média au contrôle visuel du Deploy Preview.

- Médias confirmés : Student on the desk (Hajjare, CC BY-SA 4.0), Classmate Taking Notes While Instructor Explains Concept (Heidy Garcia, CC BY 4.0), Passport documents desk (Alex Robert, CC0), Student Listening During Study Session (Heidy Garcia, CC BY 4.0), Luggage awaiting loading at airport (Billy Hathorn, CC BY 3.0). Dimensions originales confirmées sur Wikimedia Commons, largeur supérieure à 1 800 px.


## HEVAE V2.3 — typographie, profondeur et contenu
- Satoshi est chargée sur toutes les pages publiques dans les graisses 400, 500, 600, 700, 800 et 900.
- Les emphases de titres restent droites : aucun italique serif automatique. Les accents utilisent un dégradé bleu et une profondeur typographique discrète.
- Palette renforcée vers les bleus profonds, les surfaces froides, les fonds bleu nuit et les halos cobalt.
- Les zones claires utilisent des gradients froids, des reliefs, des ombres portées et des reflets internes ; les zones sombres reçoivent plusieurs couches lumineuses bleues.
- Le contenu des pages Accueil, Études, Voyage, À propos et Contact a été développé pour expliciter le rôle, les étapes, les informations à préparer et les limites de l’accompagnement.
- Le contrôle Chromium vérifie désormais le chargement des fichiers Satoshi, la graisse et le style des titres, les ombres, l’absence de débordement et les captures des cinq pages publiques.


## V2.5 — conversion, visual integrity and enquiry qualification

- The desktop header now prioritizes direct contact with a HEVAE adviser; the student portal remains available as a secondary destination.
- The homepage clearly separates the three visitor paths: adviser contact, studies in Russia, and travel/tourism.
- The image information card is positioned fully inside its image container at desktop and mobile widths.
- The study accompaniment price panel uses a translucent frosted-glass treatment, with readable scope, exclusions and a request for detailed terms before commitment.
- The enquiry form captures the intended study intake year, or travel period, traveller count and optional budget, then passes those fields into the WhatsApp message. Sending remains under the visitor's control; no lead is stored by the site.
- The study page links to the official Study in Russia portal so applicants can cross-check university and admissions guidance.
- Public CSS and JS asset query versions are advanced to 2.5.0.
- Do not add unverified awards, accreditation claims, customer testimonials, response-time promises or live inventory claims.
