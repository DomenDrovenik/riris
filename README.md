# ServisDesk

[![CI/CD](https://github.com/DomenDrovenik/riris/actions/workflows/ci-cd.yml/badge.svg)](https://github.com/DomenDrovenik/riris/actions/workflows/ci-cd.yml)

**Nameščena aplikacija:** https://luminous-mermaid-d475a0.netlify.app
(backend: https://servisdesk-backend-latest.onrender.com)

ServisDesk je spletna aplikacija za prijavo in obravnavo servisnih zahtevkov za gospodinjske aparate.

Aplikacija omogoča strankam prijavo okvare in spremljanje poteka servisnega zahtevka. Administrator lahko zahtevke pregleduje in dodeljuje serviserjem, serviserji pa obravnavajo dodeljene zahtevke, spreminjajo njihov status ter zabeležijo izvedeno rešitev.

## Uporabljene tehnologije

### Frontend

- React
- Vite
- JavaScript
- HTML
- CSS

### Backend

- Node.js
- Express
- Multer
- Nodemailer

### Podatkovna baza

- PostgreSQL

### Avtentikacija

- JWT
- bcrypt

### Lokalni razvoj

- Docker
- Docker Compose
- npm

## CI/CD cevovod

Cevovod (`.github/workflows/ci-cd.yml`) se zažene ob vsakem pull requestu in pushu na `main`.

1. **lint** – ESLint preveri kodo frontenda in backenda.
2. **build** – zgradi frontend (`dist/`) in Docker sliko backenda ter ju shrani kot artefakta.
3. **test** – zažene teste (Vitest, Jest) in shrani poročilo o pokritosti kode.
4. **deploy** – samo ob pushu na `main`, ko so prejšnji jobi uspešni: frontend namesti na Netlify, backend sliko pa prek GitHub Container Registry na Render. Baza teče na Neon (PostgreSQL).

## Dokumentacija

Celotna projektna dokumentacija je na voljo v direktoriju [docs](./docs/).

## Agentno programiranje

Projekt je pripravljen za razvoj z AI agentom. Uporabljamo **Claude Code** (v terminalu ali kot
razširitev za VS Code); navodila v `AGENTS.md` veljajo tudi za druge agente.

### Zagon na projektu

1. Namesti Claude Code (CLI ali razširitev za VS Code) po [uradnih navodilih](https://code.claude.com/docs).
2. Namesti odvisnosti, da delujejo lint, testi in hook za lint:
   ```bash
   cd backend && npm ci && cd ../frontend && npm ci && cd ..
   ```
3. Za GitHub MCP ustvari *fine-grained* žeton (GitHub → Settings → Developer settings →
   Personal access tokens), omejen na ta repozitorij (Contents: read, Pull requests in Issues:
   read/write, Actions: read), in ga nastavi kot okoljsko spremenljivko – **nikoli v repozitorij**:
   ```bash
   # ~/.zshrc
   export GITHUB_PERSONAL_ACCESS_TOKEN="github_pat_..."
   ```
   Aplikacije, odprte iz Docka (npr. VS Code), `~/.zshrc` ne preberejo; za njih enkrat po zagonu
   računalnika poženi `launchctl setenv GITHUB_PERSONAL_ACCESS_TOKEN "$GITHUB_PERSONAL_ACCESS_TOKEN"`
   in aplikacijo ponovno odpri.
4. V korenu repozitorija zaženi `claude` (ali odpri Claude Code v VS Code), odobri MCP strežnika iz
   `.mcp.json` in z `/mcp` preveri, da sta oba povezana.
5. Novo funkcionalnost razvijaj po specifikacijskem toku v `docs/specs/NNN-ime/`:
   `spec.md` (zahteve in sprejemni kriteriji, piše človek) → `plan.md` (tehnični načrt agenta,
   pregleda človek) → `tasks.md` (naloge) → implementacija s testi → pull request.
   Primer: [`docs/specs/001-zgodovina-zahtevka/`](./docs/specs/001-zgodovina-zahtevka/).

### Datoteke za agenta

| Datoteka / mapa | Namen |
|---|---|
| `AGENTS.md` | glavna navodila: ukazi, struktura, API in pravila prehodov, dokumentacija, konvencije, git potek, varnost (največ 150 vrstic) |
| `CLAUDE.md` | za Claude Code uvozi `AGENTS.md` (`@AGENTS.md`) |
| `.claude/settings.json` | dovoljenja: kaj sme agent brez vprašanja (lint, testi, build), kaj samo s potrditvijo (commit, push, Docker, zaščitene datoteke) in kaj je prepovedano (`.env`, ključi, `rm -rf`, `git push --force`, push na `main` …); registracija hookov |
| `.claude/hooks/lint-changed-file.mjs` | po vsakem urejanju `.js`/`.jsx` datoteke zažene `eslint --fix` in agentu vrne preostale napake |
| `.claude/hooks/block-dangerous-commands.mjs` | pred vsakim ukazom v terminalu blokira nevarne ukaze in dostop do skrivnosti |
| `.claude/skills/nova-api-tocka/` | postopek in predloge za novo REST končno točko s testi |
| `.claude/skills/nova-stran-ali-komponenta/` | postopek in predloge za novo React stran ali komponento s testi |
| `.claude/skills/nov-adr/` | postopek in skripta za nov oštevilčen ADR v `docs/adr/` |
| `.mcp.json` | MCP strežniki: GitHub (PR-ji, issue, CI; žeton iz okoljske spremenljivke), Playwright (preverjanje UI v brskalniku) in `servisdesk` (lasten strežnik) |
| `mcp-server/` | lasten MCP strežnik, prek katerega agent uporablja ServisDesk API – glej [`mcp-server/README.md`](./mcp-server/README.md) |
| `docs/specs/` | specifikacije, načrti in naloge funkcionalnosti, razvitih z agentom |
| `docs/05-uporabniske-zgodbe.md`, `docs/adr/` | uporabniške zgodbe in arhitekturne odločitve, ki jih agent prebere pred delom |

Osebne nastavitve (`.claude/settings.local.json`) in izpisi Playwright MCP (`.playwright-mcp/`) so v
`.gitignore`.
