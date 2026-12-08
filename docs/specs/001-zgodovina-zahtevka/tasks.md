# Naloge 001 – Pregled zgodovine servisnega zahtevka

**Specifikacija:** [`spec.md`](spec.md) · **Načrt:** [`plan.md`](plan.md) · **Veja:** `us-15-zgodovina-zahtevka`

Vsaka naloga je zaključena, ko so njeni testi napisani in uspejo. Naloge izvajaj po vrsti;
oznake `Z1`–`Z14` se nanašajo na zahteve v `spec.md`, številke razdelkov (npr. 3.2) na `plan.md`.
Backend testi uporabljajo mockano bazo (`jest.mock("../src/db")`), frontend testi `mockFetch`.

## 0. Priprava

- [x] **P1** Preveri, da si na veji `us-15-zgodovina-zahtevka` (ne na `main`).
- [x] **P2** Zaženi obstoječe teste kot izhodišče: `cd backend && npm run lint && npm test`,
  `cd frontend && npm run lint && npm test` – vse mora biti zeleno pred začetkom.
- [x] **P3** Commit dokumentacije (s potrditvijo uporabnika):
  `docs: dodani specifikacija, načrt in naloge za US-15`.
  - Datoteke: `docs/specs/001-zgodovina-zahtevka/spec.md`, `plan.md`, `tasks.md`

## 1. Backend

Skill: `nova-api-tocka`. Vse spremembe kode so v `backend/src/routes/request.js`, vsi testi v
`backend/tests/requests.test.js`.

### Beleženje zgodovine

- [x] **B1** `POST /api/requests` – vstavljanje zahtevka in vnosa `NULL → NEW` v enem stavku CTE
  (plan 3.1; Z1, Z4).
  - Datoteke: `request.js` (ruta `POST /`)
  - Testi:
    - [x] uspešno ustvarjanje: `pool.query` klican **enkrat**, SQL vsebuje
      `INSERT INTO service_history` in `new_request.status`, odgovor `201` z `request`
    - [x] obstoječi test »zavrne neveljavno vrsto aparata (400)« še vedno uspe (Z5 – brez klica baze)

- [x] **B2** `PATCH /api/requests/:id/assign` – CTE `old` / `updated` / `history`, komentar
  `comment?.trim() || null`; odstrani ločen `INSERT` za komentar (plan 3.2; Z3, Z4).
  - Datoteke: `request.js` (ruta `PATCH /:id/assign`)
  - Testi:
    - [x] dodelitev brez komentarja: SQL 2. klica vsebuje `INSERT INTO service_history`,
      parametri `[technician.id, "10", null, admin.id]`, odgovor `200`
    - [x] komentar `"  Nujno  "` se shrani kot `"Nujno"`
    - [x] neobstoječ zahtevek (2. klic vrne `rows: []`) → `404`
    - [x] obstoječi test »ne dovoli dodelitve uporabniku, ki ni serviser (400)« dopolni s
      `expect(pool.query).toHaveBeenCalledTimes(1)` (Z5)

- [x] **B3** `PATCH /api/requests/:id/status` – `UPDATE` in pogojni `INSERT` zamenjaj s CTE
  `updated` / `history` z `$3::request_status` (plan 3.3; Z2, Z4, Z5).
  - Datoteke: `request.js` (ruta `PATCH /:id/status`)
  - Testi:
    - [x] `ASSIGNED → IN_PROGRESS` brez komentarja: SQL vsebuje `INSERT INTO service_history`,
      parametri `["IN_PROGRESS", "10", "ASSIGNED", null, technician.id]`
    - [x] nedovoljen prehod (`NEW → RESOLVED`) → `400`, `pool.query` klican enkrat
    - [x] serviser na tujem zahtevku → `403`, `pool.query` klican enkrat
    - [x] obstoječa testa »zaključni komentar« (400) in »administrator zapre« (200) še vedno uspeta

### Branje zgodovine

- [x] **B4** Nova ruta `GET /api/requests/:id/history` – avtentikacija, vloge in preverjanje
  dostopa (1. poizvedba); ruta definirana **pred** `GET /:id` (plan 3.4; Z6, Z7).
  - Datoteke: `request.js` (nova ruta)
  - Testi (nov `describe("zgodovina zahtevka", ...)`):
    - [x] brez žetona → `401`
    - [x] neveljaven žeton (`Bearer neveljaven`) → `401`, baza ni klicana
    - [x] stranka: SQL 1. klica vsebuje `AND customer_id = $2`, parametri `["10", customer.id]`
    - [x] serviser: SQL 1. klica vsebuje `AND technician_id = $2`
    - [x] administrator: parametri 1. klica `["10"]`, brez dodatnega pogoja
    - [x] tuj ali neobstoječ zahtevek → `404` s »Servisni zahtevek ne obstaja ali nimate dostopa.«,
      `pool.query` klican enkrat

- [x] **B5** Ista ruta – poizvedba zgodovine z `JOIN users`, razvrščanje in oblika odgovora
  (2. poizvedba; plan 3.4; Z8, Z9).
  - Datoteke: `request.js`
  - Testi:
    - [x] `200` z `{ history: [...] }` iz 2. klica; vnos vsebuje `old_status`, `new_status`,
      `comment`, `created_at`, `user_first_name`, `user_last_name`, `user_role`
    - [x] SQL 2. klica vsebuje `ORDER BY h.created_at ASC, h.id ASC`
    - [x] zahtevek brez vnosov → `200 { history: [] }`
    - [x] napaka baze (`mockRejectedValueOnce`) → `500` z
      »Napaka pri pridobivanju zgodovine servisnega zahtevka.«

- [x] **B6** Preverjanje backenda: `cd backend && npm run lint && npm test` – vse zeleno.
- [x] **B7** Commit (s potrditvijo): `feat: beleženje in API za zgodovino zahtevka (US-15)`.

## 2. Frontend

Skill: `nova-stran-ali-komponenta`.

### Komponenta `RequestHistory`

- [x] **F1** Ogrodje predstavitvene komponente s stanji nalaganja, napake in praznega seznama
  (plan 4.1; Z12, Z13).
  - Datoteke: `frontend/src/components/RequestHistory.jsx` (nova),
    `frontend/src/styles/RequestHistory.css` (nova)
  - Testi – `frontend/src/test/RequestHistory.test.jsx` (nova):
    - [x] `loading` → »Nalaganje zgodovine...«
    - [x] `error` → prikaže podano sporočilo
    - [x] prazen seznam → »Ni zapisov v zgodovini.«

- [x] **F2** Prikaz vnosov: `<ol>` / `<li>`, datum `toLocaleString("sl-SI")`, uporabnik z oznako
  vloge (`roleLabels`), status po treh različicah, komentar (plan 4.1; Z10, Z11).
  - Datoteke: `RequestHistory.jsx`, `RequestHistory.css`
  - Testi – `RequestHistory.test.jsx`:
    - [x] vnosi v podanem vrstnem redu (`getAllByRole("listitem")`), z uporabnikom in vlogo
    - [x] prehod prikaže `ASSIGNED → IN_PROGRESS`, ustvarjanje samo `NEW`
    - [x] starejši vnos brez statusov prikaže komentar in nikjer besedila `null`
    - [x] komentar je prikazan ob ustreznem vnosu

### Integracija v `RequestDetails`

- [x] **F3** Stanja `history` / `historyLoading` / `historyError`, funkcija `loadHistory`
  (`useCallback`, `[id]`), klic v `fetchData` po `setRequest` in pred serviserji; začasno besedilo
  zamenjaj z `<RequestHistory ... />` (plan 4.2, točke 1–3 in 5; Z10).
  - Datoteke: `frontend/src/components/RequestDetails.jsx`
  - Testi – `frontend/src/test/RequestDetails.test.jsx` (nova):
    - [x] naloži podrobnosti in zgodovino (`me` → zahtevek → zgodovina) in prikaže vnose
    - [x] klic gre na `.../api/requests/10/history` z `Authorization: Bearer <žeton>`

- [x] **F4** Ločena obravnava napake zgodovine (plan 4.2, točka 2; Z13).
  - Datoteke: `RequestDetails.jsx`
  - Testi – `RequestDetails.test.jsx`:
    - [x] `/history` vrne napako → sporočilo v razdelku zgodovine, naslov in osnovni podatki
      zahtevka so še vedno prikazani

- [x] **F5** Osvežitev zgodovine po uspešni dodelitvi in spremembi statusa (plan 4.2, točka 4; Z14).
  - Datoteke: `RequestDetails.jsx` (`handleAssign`, `handleStatusChange`)
  - Testi – `RequestDetails.test.jsx`:
    - [x] serviser klikne »Prevzemi zahtevek« → po uspešnem `PATCH` ponoven klic `/history` in
      prikaz novega vnosa `ASSIGNED → IN_PROGRESS`

- [x] **F6** Preverjanje frontenda: `cd frontend && npm run lint && npm test && npm run build` – vse zeleno.
- [x] **F7** Commit (s potrditvijo): `feat: prikaz zgodovine zahtevka v uporabniškem vmesniku (US-15)`.

## 3. Dokumentacija

- [ ] **D1** `AGENTS.md` – štiri zamenjave 1 : 1 iz plana 6.1 (vrstice 46, 59, 70, 73–75).
  - Datoteke: `AGENTS.md`
  - Preverjanje: `wc -l AGENTS.md` vrne točno `150`
- [ ] **D2** Status implementacije – nastavi **pred** PR-jem, da je del istega PR-ja.
  - Datoteke: `docs/07-pregled-projekta.md` (US-15 označena kot implementirana),
    `docs/specs/001-zgodovina-zahtevka/spec.md` (`**Status:** implementirano`)
- [ ] **D3** Commit (s potrditvijo): `docs: posodobljena dokumentacija za US-15`.

## 4. Preverjanje in oddaja

- [ ] **V1** Ročni preizkus na lokalni bazi (`docker compose up --build` – s potrditvijo uporabnika):
  stranka ustvari zahtevek → admin dodeli → serviser prevzame in reši → admin zapre.
  - [ ] `GET /api/requests/:id/history` vrne 5 vnosov v pravem vrstnem redu (CTE in
    `::request_status` delujeta na pravi bazi)
  - [ ] prikaz na `/requests/:id` preverjen s Playwright MCP (posnetek zaslona)
  - [ ] stranka nima dostopa do tujega zahtevka (`404`)
- [ ] **V2** Ponovno zaženi preverjanja iz B6 in F6 (obvezno pred PR-jem po `AGENTS.md`).
- [ ] **V3** `git push -u origin us-15-zgodovina-zahtevka` in PR (s potrditvijo):
  - repozitorij **`DomenDrovenik/riris`** (fork, ne originalni projekt) – head
    `us-15-zgodovina-zahtevka`, base `main`; pri `gh pr create` podaj `--repo DomenDrovenik/riris
    --base main`, da PR ne gre v upstream
  - CI na PR-ju mora biti zelen; merge naredi uporabnik.

## Pokritost zahtev

| Zahteva | Naloge |
|---|---|
| Z1 | B1 |
| Z2 | B3 |
| Z3 | B2 |
| Z4 | B1, B2, B3 |
| Z5 | B1, B2, B3 |
| Z6, Z7 | B4 |
| Z8, Z9 | B5 |
| Z10, Z11 | F2, F3 |
| Z12 | F1 |
| Z13 | F1, F4 |
| Z14 | F5 |
| Sprejemni kriteriji 7–8 | B6, F6, V2, V3 |
