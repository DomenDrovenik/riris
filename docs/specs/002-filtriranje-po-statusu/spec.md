# Specifikacija 002 – Filtriranje servisnih zahtevkov glede na status

**Uporabniška zgodba:** US-14 (`docs/05-uporabniske-zgodbe.md`)
**Vloga:** administrator (`ADMIN`)
**Status:** osnutek za pregled

## Uporabniška zgodba

Kot administrator želim filtrirati servisne zahtevke glede na njihov status, da lahko hitro najdem
zahtevke v določeni fazi obravnave.

## Trenutno stanje

- `GET /api/requests` (`backend/src/routes/request.js`) vrne zahtevke glede na vlogo (stranka svoje,
  serviser dodeljene, administrator vse), urejene od najnovejšega. Filtriranja ne podpira.
- `RequestsList.jsx` prikaže seznam z naslovom »Vsi zahtevki« za administratorja; filtra ni.
  Ko seznam nima zahtevkov, prikaže »Ni servisnih zahtevkov za prikaz.«
- Statusi so `NEW`, `ASSIGNED`, `IN_PROGRESS`, `RESOLVED`, `CLOSED` (`db/init.sql`, enum `request_status`).

## Zahteve

### Backend

- **Z1** `GET /api/requests` sprejme neobvezen parameter poizvedbe `status`
  (npr. `GET /api/requests?status=NEW`).
- **Z2** Če je `status` podan, odgovor vsebuje samo zahtevke s tem statusom.
- **Z3** Filter se kombinira z obstoječo omejitvijo po vlogi: stranka in serviser s filtrom še vedno
  vidita samo svoje oziroma dodeljene zahtevke. Brez parametra se rezultat ne spremeni.
- **Z4** Neveljavna vrednost (karkoli razen petih statusov, vključno z malimi črkami, npr. `new`)
  vrne `400` s sporočilom »Neveljaven status.« Baza se v tem primeru ne kliče.
- **Z5** Prazna vrednost (`?status=`) se obravnava kot da parametra ni.
- **Z6** Vrednost se v SQL poizvedbo poda kot parameter (`$n`), nikoli z lepljenjem nizov.

### Frontend

- **Z7** Administrator nad seznamom zahtevkov vidi izbirni seznam »Status« z možnostmi
  »Vsi statusi« (privzeto) in `NEW`, `ASSIGNED`, `IN_PROGRESS`, `RESOLVED`, `CLOSED`.
- **Z8** Ob izbiri statusa se seznam ponovno naloži z `GET /api/requests?status=<status>` in prikaže
  samo zahtevke z izbranim statusom.
- **Z9** Izbira »Vsi statusi« odstrani filter in ponovno prikaže vse zahtevke.
- **Z10** Če za izbrani status ni zahtevkov, se prikaže »Ni zahtevkov s statusom <STATUS>.«
  Izbirni seznam ostane viden, da lahko administrator izbere drug status.
- **Z11** Stranka in serviser filtra ne vidita; njun seznam deluje kot doslej.
- **Z12** Če nalaganje ne uspe, se prikaže sporočilo napake z backenda (obstoječe vedenje).

## Sprejemni kriteriji

1. Administrator lahko kot filter izbere `NEW`, `ASSIGNED`, `IN_PROGRESS`, `RESOLVED` ali `CLOSED`.
2. Po izbiri statusa so prikazani samo zahtevki z izbranim statusom.
3. Administrator lahko filter odstrani (»Vsi statusi«) in ponovno vidi vse zahtevke.
4. Če za izbrani status ni zahtevkov, se prikaže obvestilo, da ni rezultatov, filter pa ostane na voljo.
5. `GET /api/requests?status=<neveljavno>` vrne `400`; stranka in serviser s filtrom ne vidita tujih zahtevkov.
6. Obstoječi testi še vedno uspejo; dodani so backend testi (filter za vsako vlogo, neveljaven in prazen
   status) in frontend testi (prikaz filtra samo za administratorja, izbira, odstranitev filtra, prazen rezultat).
7. `npm run lint` in `npm test` uspeta v `backend/` in `frontend/`, `npm run build` v `frontend/`;
   CI cevovod na PR-ju je zelen.

## Izven obsega

- Filter v uporabniškem vmesniku za stranko in serviserja (backend ga podpira, UI ne).
- Izbira več statusov hkrati, iskanje po besedilu, straničenje, razvrščanje.
- Shranjevanje izbranega filtra v URL ali `localStorage`.
- Slovenske oznake statusov (seznam jih prikazuje kot enum vrednosti, enako kot doslej).
- Spremembe sheme baze.
