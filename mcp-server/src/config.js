import { existsSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { parseEnv } from "node:util";

const DEFAULT_API_URL = "http://localhost:3000";

// mcp-server/.env (neobvezna, v .gitignore). Okoljske spremenljivke imajo prednost,
// zato datoteka nikoli ne povozi vrednosti, ki jo je nastavil npr. .mcp.json.
const envFilePath = join(dirname(fileURLToPath(import.meta.url)), "..", ".env");

const loadEnvFile = (path) => {
  if (!existsSync(path)) {
    return;
  }

  const values = parseEnv(readFileSync(path, "utf8"));

  for (const [key, value] of Object.entries(values)) {
    if (process.env[key] === undefined || process.env[key] === "") {
      process.env[key] = value;
    }
  }
};

// Prebere in preveri nastavitve. Manjkajoče poverilnice niso napaka ob zagonu –
// strežnik se zažene, orodja pa vrnejo jasno sporočilo, kaj je treba nastaviti.
export const loadConfig = (env = process.env, { envFile = envFilePath } = {}) => {
  if (env === process.env) {
    loadEnvFile(envFile);
  }

  const apiUrl = (env.SERVISDESK_API_URL || DEFAULT_API_URL).replace(/\/+$/, "");

  try {
    new URL(apiUrl);
  } catch {
    throw new Error(`SERVISDESK_API_URL ni veljaven URL: ${apiUrl}`);
  }

  return {
    apiUrl,
    email: env.SERVISDESK_EMAIL || "",
    password: env.SERVISDESK_PASSWORD || "",
  };
};
