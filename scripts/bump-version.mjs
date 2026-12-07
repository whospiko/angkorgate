#!/usr/bin/env node
/**
 * Bumps the SemVer version across the root workspace, Core, Console, and all
 * @angkorgate/* SDK packages in lockstep.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

const MANIFESTS = [
  "package.json",
  "angkorgate-core/package.json",
  "angkorgate-console/package.json",
  "packages/sdk/package.json",
  "packages/react/package.json",
  "packages/next/package.json",
  "packages/express/package.json",
  "packages/nestjs/package.json",
];

const SEMVER_RE = /^(\d+)\.(\d+)\.(\d+)(?:-[0-9A-Za-z.-]+)?$/;

function computeNextVersion(current, bumpOrVersion) {
  if (SEMVER_RE.test(bumpOrVersion)) {
    return bumpOrVersion;
  }
  const match = current.match(SEMVER_RE);
  if (!match) {
    throw new Error(`Cannot parse current version "${current}"`);
  }
  const major = Number(match[1]);
  const minor = Number(match[2]);
  const patch = Number(match[3]);

  if (bumpOrVersion === "patch") return `${major}.${minor}.${patch + 1}`;
  if (bumpOrVersion === "minor") return `${major}.${minor + 1}.0`;
  if (bumpOrVersion === "major") return `${major + 1}.0.0`;

  throw new Error(
    `Invalid version or bump keyword "${bumpOrVersion}". Use patch, minor, major, or x.y.z.`
  );
}

function main() {
  const input = process.argv[2];
  if (!input || input === "-h" || input === "--help") {
    console.log("Usage: node scripts/bump-version.mjs <patch|minor|major|x.y.z>");
    process.exit(input ? 0 : 1);
  }

  const rootManifest = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, "package.json"), "utf8"));
  const nextVersion = computeNextVersion(rootManifest.version, input);

  for (const rel of MANIFESTS) {
    const filePath = path.join(ROOT_DIR, rel);
    const data = JSON.parse(fs.readFileSync(filePath, "utf8"));
    data.version = nextVersion;
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2) + "\n", "utf8");
    console.log(`Updated ${rel} -> ${nextVersion}`);
  }

  console.log(`\nNext step to trigger CI/CD release:\n  git add -A && git commit -m "chore(release): v${nextVersion}"\n  git tag v${nextVersion} && git push origin main v${nextVersion}`);
}

main();
