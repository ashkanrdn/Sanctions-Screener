import { readdirSync, rmSync, statSync } from "node:fs";
import { join, resolve } from "node:path";

const root = resolve(process.cwd());

const DIR_NAMES = new Set([
  ".next",
  ".turbo",
  "coverage",
  "dist",
  "build",
  ".cache",
  "__pycache__",
  ".pytest_cache",
  ".mypy_cache"
]);

const FILE_NAMES = new Set([".eslintcache"]);
const FILE_SUFFIXES = [".tsbuildinfo"];
const SKIP_DIRS = new Set([".git", "node_modules", ".pnpm-store"]);

const removed = [];

walk(root);

if (removed.length === 0) {
  console.log("No cache or artifact paths found.");
} else {
  console.log("Removed cache/artifact paths:");
  for (const target of removed) {
    console.log(`- ${target}`);
  }
}

function walk(dir) {
  for (const entry of readdirSync(dir, { withFileTypes: true })) {
    if (SKIP_DIRS.has(entry.name)) {
      continue;
    }

    const fullPath = join(dir, entry.name);
    const relativePath = fullPath.slice(root.length + 1);

    if (entry.isDirectory()) {
      if (DIR_NAMES.has(entry.name)) {
        remove(fullPath, relativePath);
        continue;
      }

      walk(fullPath);
      continue;
    }

    if (!entry.isFile()) {
      continue;
    }

    if (FILE_NAMES.has(entry.name) || FILE_SUFFIXES.some((suffix) => entry.name.endsWith(suffix))) {
      remove(fullPath, relativePath);
    }
  }
}

function remove(fullPath, relativePath) {
  const stats = statSync(fullPath);
  rmSync(fullPath, { recursive: stats.isDirectory(), force: true });
  removed.push(relativePath);
}
