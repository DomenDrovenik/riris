#!/usr/bin/env node
// PreToolUse hook (Bash): blokira nevarne ukaze in branje občutljivih datotek, ki jih
// pravila v settings.json ne ujamejo (npr. `cat backend/.env`). Exit 2 = ukaz se ne izvede,
// razlog se vrne agentu.
import { readFileSync } from "node:fs";

let input = {};
try {
  input = JSON.parse(readFileSync(0, "utf8") || "{}");
} catch {
  process.exit(0);
}

const command = input.tool_input?.command ?? "";

const rules = [
  [/\brm\s+(-[a-zA-Z]*r[a-zA-Z]*f|-[a-zA-Z]*f[a-zA-Z]*r|--recursive\s+--force|--force\s+--recursive)\b/, "rm -rf ni dovoljen"],
  [/\bgit\s+push\b.*(\s--force\b|\s--force-with-lease\b|\s-f\b|\s\+\S+)/, "git push --force ni dovoljen"],
  [/\bgit\s+push\b.*\s(main|origin\/main|HEAD:main)\b/, "push na main ni dovoljen – uporabi vejo in pull request"],
  [/\bgit\s+reset\s+--hard\b/, "git reset --hard ni dovoljen brez potrditve uporabnika"],
  [/\bgit\s+clean\s+-[a-zA-Z]*f/, "git clean -f ni dovoljen brez potrditve uporabnika"],
  [/\bdocker(-compose|\s+compose)\b.*\bdown\b.*(\s-v\b|--volumes)/, "brisanje Docker volumnov (baza, slike) ni dovoljeno brez potrditve"],
  [/\b(DROP|TRUNCATE)\s+(TABLE|DATABASE|SCHEMA)\b/i, "brisanje tabel/baze ni dovoljeno brez potrditve"],
  [/(^|[\s/'"=])\.env(?!\.example)(\.[\w-]+)?(?=$|[\s'";|&)])/, "dostop do .env datotek (skrivnosti) ni dovoljen"],
  [/\bid_(rsa|ed25519|ecdsa)\b|\.(pem|key|p12|pfx)\b|\.ssh\//, "dostop do zasebnih ključev ni dovoljen"],
];

for (const [pattern, reason] of rules) {
  if (pattern.test(command)) {
    console.error(`[varnost] Blokirano: ${reason}. Ukaz: ${command}\nČe je ukaz res potreben, vprašaj uporabnika, naj ga izvede sam.`);
    process.exit(2);
  }
}

process.exit(0);
