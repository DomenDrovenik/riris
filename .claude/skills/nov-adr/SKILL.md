---
name: nov-adr
description: Uporabi, ko se v projektu ServisDesk sprejme arhitekturna ali tehnološka odločitev, ki jo je treba zapisati kot ADR v docs/adr/ – npr. uvedba nove knjižnice ali storitve, sprememba podatkovne baze, avtentikacije, shranjevanja datotek, deploya ali načina komunikacije. Ustvari naslednji oštevilčen ADR po predlogi projekta.
---

# Nov ADR (Architecture Decision Record)

## 1. Ali je ADR potreben?

Da, če odločitev vpliva na arhitekturo ali tehnološki sklad (nova odvisnost, storitev, način
shranjevanja, varnost, deploy). Ne, za drobne implementacijske podrobnosti znotraj obstoječih
odločitev. Najprej preberi obstoječe ADR-je v `docs/adr/` – če odločitev spreminja obstoječo,
**obstoječega ADR-ja ne prepisuj**, ampak napiši novega, ki se nanj sklicuje.

## 2. Ustvari datoteko

Iz korena repozitorija:

```bash
node .claude/skills/nov-adr/scripts/new-adr.mjs "Uporaba knjižnice X za Y"
```

Skripta poišče naslednjo prosto številko (`0010`, `0011` …), iz naslova naredi ime
`docs/adr/00NN-uporaba-knjiznice-x-za-y.md` (male črke, brez šumnikov, vezaji), kopira
`docs/adr/adr-template.md` in vstavi naslov. Izpiše pot do nove datoteke.

## 3. Izpolni vsebino

Naslovi razdelkov ostanejo v angleščini (kot v predlogi in obstoječih ADR-jih), vsebina je v
slovenščini. Za zgled glej `docs/adr/0009-uporaba-nodemon.md`.

- **Naslov (`#`)**: kratko, v obliki »Uporaba X za Y« ali »Shranjevanje X v Y«.
- **Context and Problem Statement**: 1–2 odstavka – kaj v ServisDesku potrebujemo in zakaj
  (poveži z uporabniško zgodbo, npr. US-04, če obstaja).
- **Considered Options**: vsaj 2 realni možnosti, vključno z izbrano.
- **Decision Outcome**: `Chosen option: "<možnost>", because <utemeljitev>.`
- **Consequences**: več alinej `- Good, because ...` in vsaj ena `- Bad, because ...`
  (dodatna odvisnost, kompleksnost, stroški, omejitve).

Ne izmišljuj si dejstev o odločitvi – če razlog ali alternative niso znani, vprašaj uporabnika.

## 4. Posodobi dokumentacijo

1. V `docs/04-arhitektura-in-tehnoloski-sklad.md`, razdelek **Arhitekturne odločitve**, dodaj
   odstavek v obliki `<Tehnologija> -> <kratka utemeljitev>.` (kot obstoječi).
2. Če se spremeni tehnološki sklad, posodobi še `README.md` (razdelek Uporabljene tehnologije).
3. V `AGENTS.md` popravi navedbo razpona ADR-jev (npr. `ADR 0001–0010`).

## 5. Zaključek

Commit: `docs: dodan ADR za <kratek opis>`. ADR naj bo v istem PR-ju kot sprememba, ki jo opisuje.
