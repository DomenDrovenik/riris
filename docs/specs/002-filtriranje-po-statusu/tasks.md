# Naloge 002 – Filtriranje servisnih zahtevkov glede na status

**Specifikacija:** [`spec.md`](spec.md) · **Načrt:** [`plan.md`](plan.md) · **Veja:** `us-14-filtriranje-po-statusu`

Vsaka naloga je zaključena, ko so njeni testi napisani in uspejo. Naloge izvajaj po vrsti;
oznake `Z1`–`Z12` se nanašajo na zahteve v `spec.md`, številke razdelkov (npr. 3.2) na `plan.md`.
Backend testi uporabljajo mockano bazo (`jest.mock("../src/db")`), frontend testi `mockFetch`.

## 0. Priprava

- [x] **P1** Preveri, da si na veji `us-14-filtriranje-po-statusu` (ne na `main`).
- [x] **P2** Zaženi obstoječe teste kot izhodišče: `cd backend && npm run lint && npm test`,
  `cd frontend && npm run lint && npm test` – vse mora biti zeleno pred začetkom.
- [x] **P3** Commit dokumentacije (s potrditvijo uporabnika):
  `docs: dodani specifikacija, načrt in naloge za US-14`.
  - Datoteke: `docs/specs/002-filtriranje-po-statusu/spec.md`, `plan.md`, `tasks.md`

## 1. Backend

Skill: `nova-api-tocka`. Vse spremembe kode so v `backend/src/routes/request.js` (ruta `GET /`),
vsi testi v `backend/tests/requests.test.js` v novem `describe("filtriranje po statusu", ...)`.

- [x] **B1** Konstanta `allowedStatuses` ob `allowedApplianceTypes` (plan 3.1).
  - Datoteke: `request.js`
  - Testi: brez lastnih – pokrita z B2 in B3

- [x] **B2** Validacija parametra `status` **pred** `try` blokom: prazen niz → brez filtra,
  vrednost izven `allowedStatuses` → `400 { message: "Neveljaven status." }` (plan 3.2; Z1, Z4, Z5).
  - Datoteke: `request.js`
  - Testi:
    - [x] `?status=new` → `400` s »Neveljaven status.«, `pool.query` ni klican
    - [x] `?status=UNKNOWN` → `400`, `pool.query` ni klican
    - [x] `?status=NEW&status=CLOSED` → `400`, `pool.query` ni klican
    - [x] administrator `?status=` → SQL brez `WHERE`, vrednosti `[]` (enako kot brez parametra)

- [x] **B3** Sestavljanje pogojev WHERE kot seznam (`conditions`, `values`, `$${values.length}`);
  dva ločena `query += " WHERE ..."` se odstranita (plan 3.3; Z2, Z3, Z6).
  - Datoteke: `request.js`
  - Testi:
    - [x] administrator `?status=NEW` → `200`, SQL vsebuje `WHERE status = $1` in
      `ORDER BY created_at DESC`, vrednosti `["NEW"]`, odgovor vsebuje `requests` iz mocka
    - [x] stranka `?status=NEW` → SQL vsebuje `WHERE customer_id = $1 AND status = $2`,
      vrednosti `[customer.id, "NEW"]`
    - [x] serviser `?status=IN_PROGRESS` → SQL vsebuje `WHERE technician_id = $1 AND status = $2`,
      vrednosti `[technician.id, "IN_PROGRESS"]`
    - [x] administrator brez parametra → SQL ne vsebuje `WHERE`, vrednosti `[]`
    - [x] `?status=CLOSED` → SQL ne vsebuje niza `CLOSED` (vrednost samo v parametrih)
    - [x] prazen rezultat (`rows: []`) → `200 { requests: [] }`
    - [x] obstoječi test »stranka dobi samo svoje zahtevke« uspe brez sprememb

- [x] **B4** Preverjanje backenda: `cd backend && npm run lint && npm test` – vse zeleno.
- [x] **B5** Commit (s potrditvijo): `feat: filtriranje zahtevkov po statusu v API-ju (US-14)`.

## 2. Frontend

Skill: `nova-stran-ali-komponenta`. Vse spremembe kode so v
`frontend/src/components/RequestsList.jsx`, testi v `frontend/src/test/RequestsList.test.jsx`
(dopolnitev obstoječe datoteke), izbira z `userEvent.selectOptions`.

- [x] **F1** Glava strani (`requests-header`) se izriše vedno; nalaganje, napaka, prazen seznam
  in seznam se prikažejo pod njo (plan 4.1, točka 4; Z11, Z12).
  - Datoteke: `RequestsList.jsx`
  - Testi:
    - [x] obstoječi test za stranko (naslov, zahtevek, `NEW`, gumb »+ Nov zahtevek«) uspe brez sprememb

- [x] **F2** Stanje `statusFilter` (`""`), `useEffect` z odvisnostjo `[statusFilter]`,
  `setLoading(true)` / `setError("")` ob vsaki spremembi izbire (v upravljalniku, ne v učinku), URL z
  `?status=${encodeURIComponent(statusFilter)}` samo ob nastavljenem filtru, zastavica `ignore`
  v čiščenju učinka (plan 4.1, točka 3; Z8, Z9).
  - Datoteke: `RequestsList.jsx`
  - Testi: pokrita s testi F3

- [x] **F3** Konstanta `statusOptions` in izbirni seznam »Status« (`<label htmlFor="status-filter">`,
  možnost »Vsi statusi« z vrednostjo `""`) samo za `role === "ADMIN"` (plan 4.1, točki 1 in 5; Z7, Z8, Z9, Z11).
  - Datoteke: `RequestsList.jsx`
  - Testi:
    - [x] administrator vidi »Vsi zahtevki« in izbirni seznam »Status« s 6 možnostmi, privzeto
      »Vsi statusi«; prvi klic `fetch` gre na `.../api/requests` brez parametra
    - [x] stranka in serviser izbirnega seznama ne vidita (`queryByLabelText("Status")` je `null`)
    - [x] izbira `ASSIGNED` → 2. klic `fetch` na `.../api/requests?status=ASSIGNED` z
      `Authorization: Bearer <žeton>`, prikazan je samo vrnjen zahtevek
    - [x] nato izbira »Vsi statusi« → 3. klic na `.../api/requests` brez parametra, ponovno
      prikazani vsi zahtevki

- [x] **F4** Sporočilo za prazen rezultat: ob filtru `` `Ni zahtevkov s statusom ${statusFilter}.` ``,
  sicer obstoječe »Ni servisnih zahtevkov za prikaz.« (plan 4.1, točka 6; Z10).
  - Datoteke: `RequestsList.jsx`
  - Testi:
    - [x] izbira `CLOSED` s praznim odgovorom → »Ni zahtevkov s statusom CLOSED.«, izbirni seznam
      je še vedno prikazan

- [x] **F5** Napaka pri filtriranju prikaže sporočilo z backenda, filter ostane na voljo (plan 4.1, točka 3; Z12).
  - Datoteke: `RequestsList.jsx`
  - Testi:
    - [x] 2. klic vrne `jsonResponse({ message: "Neveljaven status." }, false)` → prikazano
      sporočilo, izbirni seznam ostane

- [x] **F6** Stil `.status-filter` (oznaka in `select` v vrstici, razmik `8px`, pisava `16px`,
  obroba `#777`) (plan 4.2).
  - Datoteke: `frontend/src/styles/CustomerRequests.css`
  - Testi: brez – preveri se v V1 (Playwright)

- [x] **F7** Preverjanje frontenda: `cd frontend && npm run lint && npm test && npm run build` – vse zeleno.
- [x] **F8** Commit (s potrditvijo): `feat: filter po statusu na seznamu zahtevkov za administratorja (US-14)`.

## 3. Dokumentacija

- [x] **D1** `AGENTS.md` – pet zamenjav 1 : 1 iz plana 6.1 (skupaj 7 vrstic), brez novih vrstic:
  - [x] vrstici 3–4 (uvod): pravilo »največ 150 vrstic, spreminjaj z zamenjavo obstoječih vrstic«;
    potek statusov ostane v celoti
  - [x] vrstica 59 (tabela API-ja): `GET /api/requests[?status=]` in »neveljaven `status` → 400«
  - [x] vrstica 74 (podvojeni enumi): dodan `allowedStatuses`
  - [x] vrstici 79–80 (Dokumentacija): zgoščen opis uporabniških zgodb (»Preberi pred novo
    funkcionalnostjo in se drži kriterijev.«) in specifikacijski tok `docs/specs/NNN-ime/`
    (`spec.md` → `plan.md` → `tasks.md`, zgled `001`)
  - [x] vrstica 116 (Git potek dela): PR v `DomenDrovenik/riris` (fork, ne original), base `main`
  - Datoteke: `AGENTS.md`
  - Preverjanje: `wc -l AGENTS.md` vrne točno `150`; ob pregledu diffa se ni izgubilo nobeno pravilo
- [x] **D2** `docs/07-pregled-projekta.md` – nova vrstica US-14 za US-12; v zaključku odstrani
  »filtriranje po statusu« s seznama neimplementiranih funkcionalnosti (plan 6.2).
- [x] **D3** Status implementacije – nastavi **pred** PR-jem, da je del istega PR-ja.
  - Datoteke: `docs/specs/002-filtriranje-po-statusu/spec.md` (`**Status:** implementirano`),
    `plan.md` (`**Status:** implementirano`)
- [x] **D4** Skill `nova-stran-ali-komponenta` – v razdelek »Pravila« dodano pravilo 8: stanja
  (`loading`, `error`) ne nastavljaj sinhrono na začetku `useEffect` (ESLint
  `react-hooks/set-state-in-effect`), ponastavi ga v upravljalniku dogodka, ki sproži ponovno nalaganje.
  Razlog: odstopanje od plana 4.1 pri F2 – da ga agent pri naslednjih komponentah upošteva že v načrtu.
  - Datoteke: `.claude/skills/nova-stran-ali-komponenta/SKILL.md`
- [x] **D5** Commit (s potrditvijo): `docs: posodobljena dokumentacija za US-14`.

## 4. Preverjanje in oddaja

- [x] **V1** Ročni preizkus na lokalni bazi (`docker compose up --build` – s potrditvijo uporabnika):
  - [x] administrator izbere vsak status in »Vsi statusi« – prikazani so pravi zahtevki
    (primerjava enuma s parametrom deluje na pravi bazi)
  - [x] status brez zahtevkov prikaže »Ni zahtevkov s statusom …«, filter ostane
  - [x] stranka: `GET /api/requests?status=NEW` vrne samo njene zahtevke; `?status=new` vrne `400`
  - [x] prikaz filtra preverjen s Playwright MCP na `http://localhost:5173` (posnetek zaslona);
    stranka in serviser filtra ne vidita
- [x] **V2** Ponovno zaženi preverjanja iz B4 in F7 (obvezno pred PR-jem po `AGENTS.md`).
- [x] **V3** `git push -u origin us-14-filtriranje-po-statusu` in PR (s potrditvijo):
  - repozitorij **`DomenDrovenik/riris`** (fork, ne originalni projekt) – head
    `us-14-filtriranje-po-statusu`, base `main`; pri `gh pr create` podaj `--repo DomenDrovenik/riris
    --base main`, da PR ne gre v upstream
  - opis PR-ja vsebuje razdelek **»Agentno programiranje«**:
    - [x] orodje in model (npr. Claude Code v VS Code, model Claude Opus 5.5)
    - [x] kako sta bila uporabljena skilla `nova-api-tocka` (backend, B1–B3) in
      `nova-stran-ali-komponenta` (frontend, F1–F6); `nov-adr` ni bil potreben
    - [x] seznam posegov uporabnika – **kaj** je uporabnik popravil ali odločil in **zakaj**
      (npr. dodane zamenjave v `AGENTS.md`, ohranjen »in se drži kriterijev«, repozitorij za PR,
      zahtevan pregled osnutka opisa PR-ja); seznam se dopolni z vsemi posegi med implementacijo
    - [x] spremembe `AGENTS.md` in razlog zanje:
      - pravilo največ 150 vrstic in sprememb z zamenjavo 1 : 1 – agent ga je doslej poznal le iz plana 001;
      - PR v fork `DomenDrovenik/riris` z base `main` – v načrtu je manjkalo, PR bi lahko šel v upstream;
      - specifikacijski tok `docs/specs/NNN-ime/` (`spec.md` → `plan.md` → `tasks.md`, zgled `001`) –
        da ga agent uporabi tudi pri naslednjih funkcionalnostih;
      - tabela API-ja (`?status=`) in `allowedStatuses` med podvojenimi enumi – posledica te funkcionalnosti
    - [x] sprememba skilla `nova-stran-ali-komponenta` (D4) in razlog: novo pravilo 8 o
      `react-hooks/set-state-in-effect` – lint je pri F2 zavrnil `setLoading(true)` v `useEffect`,
      načrt je bil zato popravljen; pravilo prepreči isto napako pri naslednjih komponentah
  - [x] **osnutek opisa PR-ja pokaži uporabniku in počakaj na potrditev, preden odpreš PR**
  - CI na PR-ju mora biti zelen; merge naredi uporabnik.

## Pokritost zahtev

| Zahteva | Naloge |
|---|---|
| Z1 | B2, B3 |
| Z2, Z3 | B3 |
| Z4, Z5 | B2 |
| Z6 | B3 |
| Z7 | F3 |
| Z8, Z9 | F2, F3 |
| Z10 | F1, F4 |
| Z11 | F1, F3 |
| Z12 | F1, F5 |
| Sprejemni kriteriji 1–4 | F3, F4, V1 |
| Sprejemni kriterij 5 | B2, B3, V1 |
| Sprejemni kriteriji 6–7 | B4, F7, V2, V3 |
