#!/usr/bin/env bash
# PUBLICA A VERSÃO SIMPLES À PARTE, num Worker da Cloudflare só com ficheiros (mentaconecta-simples-site, no workers.dev),
# para a loja a comparar com o site que está no ar. Não toca no site nem no servidor dele: esses só mudam com a main.
# Do Mac, com tudo gravado no git: bash scripts/previa-simples.sh
set -euo pipefail
cd "$(dirname "$0")/.."
test -z "$(git status --porcelain)" || { echo "Há alterações por gravar: grava-as primeiro."; exit 1; }
SITIO=https://mentaconecta-simples-site.renato-lima-valente-dcb.workers.dev
SAIDA="$PWD/_previa" BASE='' SITE="$SITIO" node scripts/gerar.mjs
grep -q 'name="robots" content="noindex' _previa/index.html || { echo "a pré-visualização tem de ser noindex"; exit 1; }
printf '.htaccess\n.nojekyll\n' > _previa/.assetsignore
printf '/*\n  X-Robots-Tag: noindex\n  X-Content-Type-Options: nosniff\n  Referrer-Policy: strict-origin-when-cross-origin\n' > _previa/_headers
npx --yes wrangler@4.145.0 deploy --config scripts/previa-simples.json 2>&1 | grep -E "Uploaded|Deployed|https://|Version|rror"
