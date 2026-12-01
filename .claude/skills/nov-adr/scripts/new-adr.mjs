#!/usr/bin/env node
// Ustvari nov oštevilčen ADR iz docs/adr/adr-template.md.
// Uporaba (iz korena repozitorija): node .claude/skills/nov-adr/scripts/new-adr.mjs "Naslov odločitve"
import { existsSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

const title = process.argv.slice(2).join(" ").trim();

if (!title) {
  console.error('Uporaba: node .claude/skills/nov-adr/scripts/new-adr.mjs "Naslov odločitve"');
  process.exit(1);
}

const adrDir = join(process.cwd(), "docs", "adr");
const templatePath = join(adrDir, "adr-template.md");

if (!existsSync(templatePath)) {
  console.error(`Ne najdem predloge ${templatePath}. Skripto zaženi iz korena repozitorija.`);
  process.exit(1);
}

const numbers = readdirSync(adrDir)
  .map((file) => /^(\d{4})-.*\.md$/.exec(file))
  .filter(Boolean)
  .map((match) => Number(match[1]));
const next = String((numbers.length ? Math.max(...numbers) : 0) + 1).padStart(4, "0");

const slug = title
  .toLowerCase()
  .replace(/č/g, "c")
  .replace(/š/g, "s")
  .replace(/ž/g, "z")
  .replace(/ć/g, "c")
  .replace(/đ/g, "d")
  .normalize("NFD")
  .replace(/[̀-ͯ]/g, "")
  .replace(/[^a-z0-9]+/g, "-")
  .replace(/^-+|-+$/g, "");

const target = join(adrDir, `${next}-${slug}.md`);

if (existsSync(target)) {
  console.error(`Datoteka ${target} že obstaja.`);
  process.exit(1);
}

const content = readFileSync(templatePath, "utf8").replace(
  "{Naslov arhitekturne odločitve}",
  title,
);

writeFileSync(target, content);
console.log(`Ustvarjen ADR: docs/adr/${next}-${slug}.md`);
