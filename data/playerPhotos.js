// @ts-check
// Photos des joueurs réels sous licence libre (cahier des charges, section 6), affichées dans la fiche joueur.
// Seules les images libres de droits (domaine public, CC0, CC BY, CC BY-SA) sont listées, avec leur crédit.
// Les fichiers photos/<id>.jpg sont téléchargés par tools/fetchPhotos.ps1 (url = miniature Wikimedia Commons).
// Sans photo (ou fichier absent), la fiche montre une silhouette avec le logo de l'équipe.
//
// Recherche du 29/11/2026 : Wikimedia Commons (catégorie « Rocket League players », recherche « Rocket League ») et
// Wikidata (personnes liées à Rocket League avec une image). Seul Vatira a une photo libre parmi les joueurs du jeu.
// Les images de Liquipedia ne sont pas reprises : leur licence dépend de chaque fichier (souvent droits réservés).
// Piste pour en ajouter : le photographe Michał Konkol (Flickr « ishootesport ») publie des photos RLCS en domaine public.

/**
 * @typedef {{ file: string, url: string, author: string, license: string, source: string }} PlayerPhoto
 * file : chemin local ; url : image à télécharger ; source : page de la licence et de l'auteur.
 */

/** @type {Record<string, PlayerPhoto>} clé = id du joueur (data/teams.json) */
export const PLAYER_PHOTOS = {
  "eu-vatira": {
    file: "photos/eu-vatira.jpg",
    url: "https://upload.wikimedia.org/wikipedia/commons/thumb/2/2f/Vatira_%28esport%29.jpg/330px-Vatira_%28esport%29.jpg",
    author: "Michał Konkol",
    license: "public domain",
    source: "https://commons.wikimedia.org/wiki/File:Vatira_(esport).jpg",
  },
};
