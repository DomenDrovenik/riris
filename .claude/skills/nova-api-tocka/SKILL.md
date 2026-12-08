---
name: nova-api-tocka
description: Uporabi, ko je treba v backend ServisDeska dodati ali spremeniti REST API končno točko (Express ruto v backend/src/routes), npr. za novo uporabniško zgodbo, filtriranje, komentarje ali nov vir. Vodi skozi ruto z avtentikacijo in vlogami, validacijo, parametriziran SQL, Jest/Supertest teste in posodobitev dokumentacije.
---

# Nova API končna točka (backend)

## 1. Preden začneš

1. Preberi uporabniško zgodbo v `docs/05-uporabniske-zgodbe.md` (acceptance kriteriji = kaj mora
   API omogočiti) in `docs/03-podatkovni-model.md`.
2. Preveri tabelo API-ja v `AGENTS.md`, da točka še ne obstaja.
3. Če potrebuješ novo tabelo, stolpec ali enum vrednost v `db/init.sql`, **ustavi se in vprašaj
   uporabnika** – shema je zaščitena (ni migracij, vpliva na produkcijsko bazo).

## 2. Kam gre koda

- Obstoječ vir → dodaj ruto v obstoječi router: `auth.js` (`/api/auth`), `request.js`
  (`/api/requests`), `user.js` (`/api/users`).
- Nov vir → nova datoteka `backend/src/routes/<vir>.js` in registracija v `backend/src/app.js`:
  `app.use("/api/<vir>", <vir>Routes);`
- Specifične poti (`/technicians`, `/:id/assign`) definiraj **pred** splošnim `/:id`.

## 3. Pravila za ruto

Izhodišče je `templates/route-template.js`. Vsaka ruta:

1. `authenticateToken` + `authorizeRoles("ROLE", ...)` (vloge: `CUSTOMER`, `TECHNICIAN`, `ADMIN`).
   Javne so samo `register` in `login`.
2. Validacija vhoda → `400` s slovenskim `message`. Enum vrednosti preveri proti seznamu
   (npr. `allowedApplianceTypes`); seznam mora ostati usklajen z `db/init.sql` in frontendom.
3. Dostop do podatkov po vlogi: `CUSTOMER` samo svoje (`customer_id = req.user.id`),
   `TECHNICIAN` samo dodeljene (`technician_id = req.user.id`), `ADMIN` vse. Neobstoječ ali
   tuj vir → `404` (`"... ne obstaja ali nimate dostopa."`), napačna vloga na lastnem viru → `403`.
4. SQL samo prek `pool.query(sql, values)` s `$1, $2 …` – nikoli z lepljenjem nizov.
   JSON vhod/izhod v camelCase, stolpci v snake_case. Pri UPDATE nastavi `updated_at = CURRENT_TIMESTAMP`.
5. Sprememba statusa ali komentar → zapis v `service_history` (`comment`, `old_status`,
   `new_status`, `service_request_id`, `user_id`). Prehodi statusov morajo ostati skladni s tabelo
   v `AGENTS.md`.
6. Celotno telo v `try/catch`; v `catch`: `console.error(error)` in `500` s slovenskim `message`.
7. Odgovor: `res.status(2xx).json({ message?, <vir>: ... })` – `201` za ustvarjanje, `200` sicer.

## 4. Testi

Izhodišče je `templates/test-template.js` → `backend/tests/<vir>.test.js` (ali dopolni obstoječo).

- `jest.mock("../src/db", () => ({ query: jest.fn() }))` – testi ne smejo uporabljati prave baze.
- Žetone ustvari s `tokenFor(customer|technician|admin)` iz `tests/helpers.js`.
- `pool.query.mockResolvedValueOnce({ rows: [...] })` za vsak klic baze, v vrstnem redu klicev.
- Pokrij vsaj: uspešen primer, `401` brez žetona, `403` za napačno vlogo, `400` za neveljaven
  vhod. Kjer je pomembno, preveri tudi SQL in parametre (`pool.query.mock.calls[0]`).
- Imena testov v slovenščini (`test("zavrne ... (400)", ...)`).

## 5. Zaključek

1. Dodaj vrstico v tabelo API-ja v `AGENTS.md` (in pravila prehodov, če so se spremenila).
2. Če točko kliče frontend, uporabi skill `nova-stran-ali-komponenta`.
3. V `backend/` zaženi `npm run lint && npm test` – oboje mora uspeti.
4. Commit: `feat: dodan API za <opis> (US-XX)`.
