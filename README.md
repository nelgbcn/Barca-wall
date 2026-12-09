# BARÇA WORLD
Aplicació independent en català per seguir el Barça. GitHub + Cloudflare Workers.

## Publicació
Cloudflare Workers & Pages → Create → connecta GitHub → Barca-wall. Root `/`, build `npm install`, deploy `npx wrangler deploy`. Afegeix el secret `FOOTBALL_API_KEY` al Worker (mai al repositori). Consulta https://dashboard.api-football.com/ per obtenir una clau i comprova cobertura i quota.

`npm install`, `npm run check`, `npm run dev`. Les dades esportives utilitzen ESPN com a font pública no oficial quan no hi ha una clau API-Football. Les fonts de notícies i rumors són RSS; el radar es refresca automàticament quan s'obre l'app (memòria cau de 15 minuts). Cal comprovar la cobertura, les condicions d'ús i les dades del desplegament. Ràdio i premsa: enllaços externs; valors de mercat automàtics pendents. Projecte no oficial.
