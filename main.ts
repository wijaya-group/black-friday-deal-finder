// Black Friday Deal Finder — hand-in program (Node 22, standard library
// only). It gathers the entry and writes it to the output directory:
//
//   * app/         the static deal-finder site, copied whole
//   * screenshots/ the four browser renders of the site
//   * dossier.json the judge's summary, written by buildDossier from the
//     vendored make.fun library in vendor/makefun-frontend.ts
//
// Outside the grader, MAKEFUN_OUTPUT_DIR stands in for /output:
//   mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
//
// The run is deterministic: the same repo in gives the same /output out,
// byte for byte, so running it twice proves nothing drifted. The caps
// below are the scorer's own: the dossier text is capped at 160 KiB, at
// most 4 screenshots of at most 256 KiB each, app/ at most 993 entries
// and 16 MiB. If buildDossier refuses the entry, every refusal is printed
// and the run exits non-zero instead of writing a partial dossier.

import { cpSync, existsSync, mkdirSync, writeFileSync } from "node:fs";
import { closeSync, lstatSync, openSync, readdirSync, readSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import {
  APP_PATH_MAX_BYTES,
  DOSSIER_MAX_BYTES,
  DOSSIER_MAX_IMAGES,
  DossierError,
  INDEX_HTML_MAX_BYTES,
  buildDossier,
  type DossierCaps,
} from "./vendor/makefun-frontend.ts";

const repoRoot = fileURLToPath(new URL(".", import.meta.url));
const outputDir = process.env.MAKEFUN_OUTPUT_DIR ?? "/output";

const caps: DossierCaps = {
  text_max_bytes: 163840,
  screenshots: { max: 4, max_bytes: 262144 },
  app_max_files: 993,
  app_max_bytes: 16777216,
};

mkdirSync(outputDir, { recursive: true });
cpSync(join(repoRoot, "app"), join(outputDir, "app"), { recursive: true });
mkdirSync(join(outputDir, "screenshots"), { recursive: true });
if (existsSync(join(repoRoot, "screenshots"))) {
  cpSync(join(repoRoot, "screenshots"), join(outputDir, "screenshots"), { recursive: true });
}

try {
  writeFileSync(join(outputDir, "dossier.json"), buildDossier(outputDir, caps));
} catch (error) {
  if (!(error instanceof DossierError)) throw error;
  console.error(listRefusals(outputDir, caps, error));
  process.exitCode = 1;
}

// Every refusal buildDossier would make of the output directory, one line
// each. buildDossier itself stops at the first refusal it meets; this walk
// reports all of them at once so a failed local run says everything that
// is wrong in one go. It reads only directory listings and each
// screenshot's first 8 bytes.
function listRefusals(dir: string, caps: DossierCaps): string {
  const found: string[] = [];
  const fmt = (v: number): string => v.toLocaleString("en-US");
  const isDir = (path: string): boolean => {
    try {
      return lstatSync(path).isDirectory();
    } catch {
      return false;
    }
  };
  const listDir = (path: string, shown: string) => {
    try {
      return readdirSync(path, { withFileTypes: true });
    } catch {
      found.push(`dossier: ${shown} cannot be read`);
      return [];
    }
  };

  // app/: every file, directory and link counts as an entry; file sizes sum.
  const appDir = join(dir, "app");
  const maxEntries = caps.app_max_files ?? Infinity;
  const maxAppBytes = caps.app_max_bytes ?? Infinity;
  const maxPathBytes = caps.app_path_max_bytes ?? APP_PATH_MAX_BYTES;
  if (!isDir(appDir)) {
    found.push("dossier: app/ is missing or not a directory");
  } else {
    const files: { path: string; bytes: number }[] = [];
    let entries = 0;
    const pending = [""];
    while (pending.length > 0) {
      const rel = pending.pop()!;
      for (const entry of listDir(rel === "" ? appDir : join(appDir, rel), rel === "" ? "app/" : `app/${rel}/`)) {
        const path = rel === "" ? entry.name : `${rel}/${entry.name}`;
        const pathBytes = Buffer.byteLength(path);
        if (pathBytes > maxPathBytes) {
          found.push(`dossier cap: app/${path} is a path of ${fmt(pathBytes)} bytes (max ${fmt(maxPathBytes)})`);
        }
        entries++;
        const info = lstatSync(join(appDir, path));
        if (info.isDirectory()) pending.push(path);
        else if (info.isFile()) files.push({ path, bytes: info.size });
        else found.push(`dossier: app/${path} is a symbolic link or special file`);
      }
    }
    if (entries > maxEntries) {
      found.push(`dossier cap: app/ has ${fmt(entries)} files and directories (max ${fmt(maxEntries)})`);
    }
    const total = files.reduce((sum, f) => sum + f.bytes, 0);
    if (total > maxAppBytes) {
      const biggest = [...files]
        .sort((a, b) => b.bytes - a.bytes)
        .slice(0, 3)
        .map((f) => `app/${f.path} (${fmt(f.bytes)} bytes)`);
      found.push(`dossier cap: app/'s files come to ${fmt(total)} bytes (max ${fmt(maxAppBytes)}); the largest: ${biggest.join(", ")}`);
    }
    const index = files.find((f) => f.path === "index.html");
    if (index === undefined) found.push("dossier: app/index.html is missing");
    else if (index.bytes > INDEX_HTML_MAX_BYTES) {
      found.push(`dossier cap: app/index.html is ${fmt(index.bytes)} bytes (max ${fmt(INDEX_HTML_MAX_BYTES)})`);
    }
  }

  // screenshots/: plain files whose names do not start with ".", in order.
  const shotsDir = join(dir, "screenshots");
  const maxShots = Math.min(caps.screenshots?.max ?? DOSSIER_MAX_IMAGES, DOSSIER_MAX_IMAGES);
  const maxShotBytes = Math.min(caps.screenshots?.max_bytes ?? DOSSIER_MAX_BYTES, DOSSIER_MAX_BYTES);
  if (!isDir(shotsDir)) {
    found.push("dossier: screenshots/ is missing or not a directory");
  } else {
    const shots = listDir(shotsDir, "screenshots/")
      .filter((e) => e.isFile() && !e.name.startsWith("."))
      .map((e) => e.name)
      .sort();
    if (shots.length === 0) found.push("dossier: screenshots/ holds no image");
    if (shots.length > maxShots) {
      found.push(`dossier cap: screenshots/ has ${fmt(shots.length)} files (max ${fmt(maxShots)}): ${shots.join(", ")}`);
    }
    const pngMagic = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
    for (const name of shots) {
      const path = join(shotsDir, name);
      if (!/^[A-Za-z0-9_][A-Za-z0-9._-]{0,127}$/.test(name)) {
        found.push(`dossier: screenshots/${name}: a name is letters, digits and . _ -, 1 to 128 characters, not starting with . or -`);
      }
      const bytes = lstatSync(path).size;
      if (bytes > maxShotBytes) {
        found.push(`dossier cap: screenshots/${name} is ${fmt(bytes)} bytes (max ${fmt(maxShotBytes)})`);
      }
      const head = Buffer.alloc(8);
      const fd = openSync(path, "r");
      try {
        readSync(fd, head, 0, 8, 0);
      } finally {
        closeSync(fd);
      }
      if (!head.equals(pngMagic) && !(head[0] === 0xff && head[1] === 0xd8 && head[2] === 0xff)) {
        found.push(`dossier: screenshots/${name} is neither a PNG nor a JPEG`);
      }
    }
  }

  if (found.length === 0) return `main.ts: no dossier.json written`;
  return [
    `main.ts: no dossier.json written: buildDossier refuses this entry (${found.length === 1 ? "1 reason" : `${found.length} reasons`}):`,
    ...found.map((line) => `  ${line}`),
  ].join("\n");
}
