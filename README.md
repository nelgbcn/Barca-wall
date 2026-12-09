# BARÇA WALL
Aplicació independent en català per seguir el Barça. GitHub + Cloudflare Workers.

## Publicació
Cloudflare Workers & Pages → Create → connecta GitHub → Barca-wall. Root `/`, build `npm install`, deploy `npx wrangler deploy`. Afegeix el secret `FOOTBALL_API_KEY` al Worker (mai al repositori). Consulta https://dashboard.api-football.com/ per obtenir una clau i comprova cobertura i quota.

`npm install`, `npm run check`, `npm run dev`. Les dades esportives requereixen clau i cobertura. Ràdio i premsa: enllaços externs; valors de mercat i rumors automatitzats pendents. Projecte no oficial.
