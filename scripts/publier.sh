#!/bin/sh
# Construit l'appli et remplace le contenu de la branche gh-pages.
set -e
cd "$(dirname "$0")/.."
npm test && npm run build
touch dist/.nojekyll
T=$(mktemp -d)
cp -R dist/. "$T"
URL=$(git remote get-url origin); NOM=$(git config user.name); MAIL=$(git config user.email)
cd "$T" && git init -q -b gh-pages && git config user.name "$NOM" && git config user.email "$MAIL"
git add -A && git commit -q -m "Mise en ligne" && git push -f "$URL" gh-pages
