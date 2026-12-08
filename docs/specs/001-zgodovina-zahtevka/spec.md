# Specifikacija 001 – Pregled zgodovine servisnega zahtevka

**Uporabniška zgodba:** US-15 (`docs/05-uporabniske-zgodbe.md`)
**Vloge:** stranka (`CUSTOMER`), serviser (`TECHNICIAN`), administrator (`ADMIN`)
**Status:** osnutek za pregled

## Uporabniška zgodba

Kot uporabnik želim pregledati zgodovino servisnega zahtevka, da lahko spremljam potek njegove
obravnave.

## Trenutno stanje

- Tabela `service_history` (`db/init.sql`) že ima stolpce `old_status`, `new_status`, `comment`,
  `created_at`, `service_request_id` in `user_id`.
- Backend zapiše v `service_history` samo ob dodelitvi (`PATCH /api/requests/:id/assign`) in
  spremembi statusa (`PATCH /api/requests/:id/status`), in to **samo, če je vnesen komentar**.
  Stolpca `old_status` in `new_status` ostaneta prazna.
- Ob ustvarjanju zahtevka (`POST /api/requests`) se v zgodovino ne zapiše nič.
- API za branje zgodovine ne obstaja.
- V `RequestDetails.jsx` je v razdelku »Zgodovina zahtevka« le začasno besedilo.

## Zahteve

### Beleženje zgodovine (backend)

- **Z1** Ob ustvarjanju zahtevka se zapiše vnos z `old_status = NULL` in `new_status = 'NEW'`.
- **Z2** Ob vsaki uspešni spremembi statusa (`/status`) se zapiše vnos s prejšnjim in novim
  statusom, ne glede na to, ali je vnesen komentar. Če je komentar vnesen, se shrani v isti vnos.
- **Z3** Ob uspešni dodelitvi serviserju (`/assign`) se zapiše vnos s prejšnjim statusom in
  `new_status = 'ASSIGNED'` ter neobveznim komentarjem.
- **Z4** Vsak vnos hrani uporabnika, ki je izvedel akcijo (`user_id`), in čas (`created_at`).
- **Z5** Ob neuspešni akciji (napaka validacije, nedovoljen prehod, 403/404) se ne zapiše nič.

### Branje zgodovine (API)

- **Z6** Nova končna točka `GET /api/requests/:id/history` (vloge: `CUSTOMER`, `TECHNICIAN`, `ADMIN`).
- **Z7** Dostop je enak kot pri `GET /api/requests/:id`: stranka samo za svoje zahtevke, serviser
  samo za sebi dodeljene, administrator za vse. Sicer `404` s sporočilom
  »Servisni zahtevek ne obstaja ali nimate dostopa.« Brez žetona `401`.
- **Z8** Odgovor `200`: `{ history: [...] }`, vnosi urejeni kronološko (najstarejši prvi). Vsak vnos
  vsebuje `id`, `old_status`, `new_status`, `comment`, `created_at` ter ime, priimek in vlogo
  uporabnika, ki je akcijo izvedel.
- **Z9** Starejši vnosi brez statusov (samo komentar) se vrnejo enako kot ostali.

### Prikaz zgodovine (frontend)

- **Z10** V razdelku »Zgodovina zahtevka« na strani podrobnosti zahtevka se namesto začasnega
  besedila prikaže seznam vnosov.
- **Z11** Vsak vnos prikaže datum in čas (format `sl-SI`), uporabnika, ki je akcijo izvedel, in:
  - pri spremembi statusa prejšnji in novi status (npr. `ASSIGNED → IN_PROGRESS`),
  - pri ustvarjanju samo novi status,
  - pri starejšem vnosu brez statusov samo komentar (brez prikaza praznih statusov, npr. `null → null`),
  - komentar, če obstaja.
- **Z12** Če zahtevek nima vnosov, se prikaže »Ni zapisov v zgodovini.«
- **Z13** Če nalaganje zgodovine ne uspe, se v razdelku prikaže sporočilo napake, ostala stran
  pa deluje normalno.
- **Z14** Po uspešni dodelitvi ali spremembi statusa se zgodovina na strani osveži brez ponovnega
  nalaganja strani.

## Sprejemni kriteriji

1. Ko stranka ustvari zahtevek, ima ta v zgodovini en vnos z novim statusom `NEW`. Zahtevki,
   ustvarjeni pred to spremembo, tega vnosa nimajo in ga ni treba dodajati za nazaj.
2. Po dodelitvi in vsaki spremembi statusa ima zgodovina nov vnos s prejšnjim in novim statusom,
   tudi kadar komentar ni vnesen.
3. Pri vsakem vnosu sta prikazana datum in čas spremembe.
4. Če je bil ob koraku dodan komentar, je prikazan ob ustreznem vnosu.
5. Stranka vidi zgodovino samo svojih zahtevkov, serviser samo dodeljenih, administrator vseh;
   za tuj ali neobstoječ zahtevek API vrne `404`, brez žetona `401`.
6. Vnosi so prikazani kronološko, najstarejši prvi.
7. Obstoječi backend in frontend testi še vedno uspejo; dodani so testi za novo končno točko,
   za beleženje statusov ob ustvarjanju, dodelitvi in spremembi statusa ter za prikaz zgodovine
   (seznam, prazen seznam, napaka).
8. `npm run lint` in `npm test` uspeta v `backend/` in `frontend/`, `npm run build` v `frontend/`,
   CI cevovod na PR-ju je zelen.

## Izven obsega

- Spremembe sheme baze (`db/init.sql`) – obstoječi stolpci zadoščajo.
- Migracija ali dopolnjevanje obstoječih podatkov zgodovine (stari vnosi ostanejo, kot so).
- Urejanje ali brisanje vnosov zgodovine, straničenje, filtriranje zgodovine.
- Popravek manjkajočega preverjanja statusa `NEW` pri `/assign` (znana pomanjkljivost, ločena naloga).
- Transakcije med posodobitvijo zahtevka in zapisom zgodovine.
- E-poštna obvestila (US-09).
