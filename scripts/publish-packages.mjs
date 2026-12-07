#!/usr/bin/env node
/**
 * Builds and publishes @angkorgate/* packages to npm in topological order,
 * rewriting local `file:../` workspace references to SemVer ranges before publish
 * and cleanly restoring original package.json files afterward.
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = path.resolve(__dirname, "..");

/** Ordered so foundational packages publish before dependents. */
const PACKAGES = [
  { dir: "packages/sdk", name: "@angkorgate/sdk" },
  { dir: "packages/react", name: "@angkorgate/react" },
  { dir: "packages/next", name: "@angkorgate/nextjs" },
  { dir: "packages/express", name: "@angkorgate/express" },
  { dir: "packages/nestjs", name: "@angkorgate/nestjs" },
];

const SEMVER_RE = /^\d+\.\d+\.\d+(?:-[0-9A-Za-z.-]+)?(?:\+[0-9A-Za-z.-]+)?$/;

function parseArgs(argv) {
  const opts = {
    version: "",
    tag: "",
    dryRun: false,
    only: null,
  };

  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--dry-run") {
      opts.dryRun = true;
    } else if (arg === "--version") {
      opts.version = argv[++i] ?? "";
    } else if (arg.startsWith("--version=")) {
      opts.version = arg.slice("--version=".length);
    } else if (arg === "--tag") {
      opts.tag = argv[++i] ?? "";
    } else if (arg.startsWith("--tag=")) {
      opts.tag = arg.slice("--tag=".length);
    } else if (arg === "--only") {
      opts.only = new Set(
        (argv[++i] ?? "")
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      );
    } else if (arg.startsWith("--only=")) {
      opts.only = new Set(
        arg
          .slice("--only=".length)
          .split(",")
          .map((s) => s.trim())
          .filter(Boolean)
      );
    } else if (arg === "-h" || arg === "--help") {
      console.log(
        "Usage: node scripts/publish-packages.mjs [--version <semver>] [--tag <dist-tag>] [--only sdk,react] [--dry-run]"
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown argument: ${arg}`);
    }
  }

  return opts;
}

function isAlreadyPublished(pkgName, version) {
  try {
    execFileSync("npm", ["view", `${pkgName}@${version}`, "version"], {
      stdio: ["ignore", "pipe", "ignore"],
    });
    return true;
  } catch {
    return false;
  }
}

function resolveDistTag(version, explicitTag) {
  if (explicitTag) return explicitTag;
  return version.includes("-") ? "next" : "latest";
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.version && !SEMVER_RE.test(opts.version)) {
    throw new Error(`Invalid SemVer version "${opts.version}"`);
  }

  const resolvedVersions = new Map();
  for (const pkg of PACKAGES) {
    const manifestPath = path.join(ROOT_DIR, pkg.dir, "package.json");
    const manifest = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
    resolvedVersions.set(pkg.name, opts.version || manifest.version);
  }

  const useProvenance =
    !opts.dryRun &&
    process.env.GITHUB_ACTIONS === "true" &&
    Boolean(process.env.ACTIONS_ID_TOKEN_REQUEST_URL);

  for (const pkg of PACKAGES) {
    const shortName = path.basename(pkg.dir);
    if (opts.only && !opts.only.has(shortName) && !opts.only.has(pkg.name)) {
      continue;
    }

    const pkgDir = path.join(ROOT_DIR, pkg.dir);
    const manifestPath = path.join(pkgDir, "package.json");
    const originalRaw = fs.readFileSync(manifestPath, "utf8");
    const manifest = JSON.parse(originalRaw);

    const targetVersion = opts.version || manifest.version;
    if (!SEMVER_RE.test(targetVersion)) {
      throw new Error(`Invalid SemVer in ${pkg.dir}/package.json: ${targetVersion}`);
    }

    const distTag = resolveDistTag(targetVersion, opts.tag);

    if (!opts.dryRun && isAlreadyPublished(pkg.name, targetVersion)) {
      console.log(`[skip] ${pkg.name}@${targetVersion} is already published on npm.`);
      continue;
    }

    try {
      manifest.version = targetVersion;
      manifest.publishConfig = {
        ...(manifest.publishConfig ?? {}),
        access: "public",
      };

      for (const section of ["dependencies", "optionalDependencies", "peerDependencies"]) {
        const deps = manifest[section];
        if (!deps) continue;
        for (const [depName, depRange] of Object.entries(deps)) {
          if (typeof depRange === "string" && depRange.startsWith("file:") && resolvedVersions.has(depName)) {
            deps[depName] = `^${resolvedVersions.get(depName)}`;
          }
        }
      }

      fs.writeFileSync(manifestPath, JSON.stringify(manifest, null, 2) + "\n", "utf8");

      const publishArgs = ["publish", "--access", "public", "--tag", distTag];
      if (useProvenance) publishArgs.push("--provenance");
      if (opts.dryRun) publishArgs.push("--dry-run");

      console.log(`[publish] ${pkg.name}@${targetVersion} (tag=${distTag}${opts.dryRun ? ", dry-run" : ""})`);
      execFileSync("npm", publishArgs, {
        cwd: pkgDir,
        stdio: "inherit",
        env: process.env,
      });
    } finally {
      fs.writeFileSync(manifestPath, originalRaw, "utf8");
    }
  }
}

main();
