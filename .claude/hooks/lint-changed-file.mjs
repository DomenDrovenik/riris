#!/usr/bin/env node
// PostToolUse hook (Edit/Write/MultiEdit): po urejanju .js/.jsx datoteke v frontend/ ali backend/
// zažene `eslint --fix` samo na tej datoteki. Če ostanejo napake, jih vrne agentu (exit 2),
// da jih takoj popravi.
import { spawnSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";

let input = {};
try {
  input = JSON.parse(readFileSync(0, "utf8") || "{}");
} catch {
  process.exit(0);
}

const filePath = input.tool_input?.file_path;
if (!filePath || !/\.(js|jsx|mjs|cjs)$/.test(filePath)) process.exit(0);

const projectDir = process.env.CLAUDE_PROJECT_DIR || input.cwd || process.cwd();
const absolute = resolve(projectDir, filePath);

const pkg = ["frontend", "backend"].find((name) =>
  absolute.startsWith(join(projectDir, name) + "/"),
);
if (!pkg) process.exit(0);

const pkgDir = join(projectDir, pkg);
const eslintBin = join(pkgDir, "node_modules", ".bin", "eslint");

if (!existsSync(eslintBin)) {
  console.error(
    `[lint-hook] ESLint ni nameščen v ${pkg}/ – zaženi "npm ci" v ${pkg}/. Lint preskočen.`,
  );
  process.exit(0);
}

const result = spawnSync(eslintBin, ["--fix", relative(pkgDir, absolute)], {
  cwd: pkgDir,
  encoding: "utf8",
});

if (result.status !== 0) {
  console.error(
    `[lint-hook] ESLint je v ${relative(projectDir, absolute)} našel napake, popravi jih:\n` +
      `${result.stdout}${result.stderr}`,
  );
  process.exit(2);
}

process.exit(0);
