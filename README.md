# Prépa

Appli mobile (PWA) de suivi d'entraînement vélo et course à pied. Tout est stocké sur le téléphone, sans serveur ni compte.

`public/depart.json` contient les données de départ chiffrées (AES-GCM). Le code d'ouverture et les données en clair restent hors du dépôt.

- `npm run dev` : développement
- `npm test` : tests des règles de calcul
- `npm run chiffrer` : rechiffre `../donnees-initiales.json`
- `npm run publier` : construit et met en ligne
