# Prépa

Appli mobile (PWA) de suivi d'entraînement vélo et course à pied. Tout est stocké sur le téléphone, sans serveur ni compte.

`public/depart.json` contient les données de départ chiffrées (AES-GCM). Le code d'ouverture et les données en clair restent hors du dépôt.

- `npm run dev` : développement
- `npm test` : tests des règles de calcul
- `npm run chiffrer` : chiffre la mise à jour du programme `../maj-2027-01-01.json` (`-- depart` : aussi `../donnees-initiales.json`, à éviter : la clé en dépend)
- Notifications : `public/notifs-sw.js` compose le texte sur le téléphone ; `scripts/envoyer.mjs` est lancé par GitHub Actions (`scripts/notifs.yml`) ; `node scripts/notifs.mjs <fichier>` règle l'abonnement et les jours
- `npm run publier` : construit et met en ligne
