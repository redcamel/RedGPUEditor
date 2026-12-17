import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';

const ROOT_DIR = resolve(import.meta.dirname, '..');

function readText(relPath) {
  return readFileSync(resolve(ROOT_DIR, relPath), 'utf8');
}

function writeIfChanged(relPath, nextContent) {
  const fullPath = resolve(ROOT_DIR, relPath);
  const prevContent = readFileSync(fullPath, 'utf8');
  if (prevContent === nextContent) return false;
  writeFileSync(fullPath, nextContent, 'utf8');
  return true;
}

const rootPkg = JSON.parse(readText('package.json'));
const version = rootPkg.version;
if (typeof version !== 'string' || version.trim().length === 0) {
  throw new Error('Invalid version in root package.json');
}

const badgeVersion = version.replace(/-/g, '--');
const updated = [];

// 1. mcp/package.json
const mcpPkgPath = 'mcp/package.json';
const mcpPkg = JSON.parse(readText(mcpPkgPath));
if (mcpPkg.version !== version) {
  mcpPkg.version = version;
  writeFileSync(resolve(ROOT_DIR, mcpPkgPath), `${JSON.stringify(mcpPkg, null, 2)}\n`, 'utf8');
  updated.push(mcpPkgPath);
}

// 1b. package-lock.json & mcp/package-lock.json root version
for (const lockPath of ['package-lock.json', 'mcp/package-lock.json']) {
  const lockJson = JSON.parse(readText(lockPath));
  let changed = false;
  if (lockJson.version !== version) {
    lockJson.version = version;
    changed = true;
  }
  if (lockJson.packages && lockJson.packages[''] && lockJson.packages[''].version !== version) {
    lockJson.packages[''].version = version;
    changed = true;
  }
  if (changed) {
    writeFileSync(resolve(ROOT_DIR, lockPath), `${JSON.stringify(lockJson, null, 2)}\n`, 'utf8');
    updated.push(lockPath);
  }
}

// 2. mcp/README.md
const mcpReadmePath = 'mcp/README.md';
const mcpReadmeNext = readText(mcpReadmePath).replace(
  /^(# RedGPUEditor MCP Bridge \(`v)[^`]+(`\))/m,
  `$1${version}$2`
);
if (writeIfChanged(mcpReadmePath, mcpReadmeNext)) {
  updated.push(mcpReadmePath);
}

// 3. README.md & README.ko.md
for (const readmePath of ['README.md', 'README.ko.md']) {
  const next = readText(readmePath)
    .replace(
      /(img\.shields\.io\/badge\/version-)[^-]+(?:--[^-]+)*(-[0-9a-fA-F]+)/g,
      `$1${badgeVersion}$2`
    )
    .replace(/(alt="Version )[^"]+(")/g, `$1${version}$2`)
    .replace(/(\*\*(?:Status|현재 상태) \(`v)[^`]+(`\)\*\*)/g, `$1${version}$2`);
  if (writeIfChanged(readmePath, next)) {
    updated.push(readmePath);
  }
}

if (updated.length === 0) {
  console.log(`[version:sync] All files already synchronized at v${version}`);
} else {
  console.log(`[version:sync] Synchronized v${version} -> ${updated.join(', ')}`);
}
