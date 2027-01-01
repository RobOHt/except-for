#!/bin/sh
# Builds the site and pushes it to the gh-pages branch.
set -e
cd "$(dirname "$0")/.."; npm run build >/dev/null; touch dist/.nojekyll; T=$(mktemp -d); cp -R dist/. "$T/"
cd "$T"; git init -q -b gh-pages; git add -A; git commit -qm "Site"; git push -qf https://github.com/RobOHt/except-for.git gh-pages 2>/dev/null
echo "pushed $(grep -o 'assets/index[^"]*js' index.html)"
