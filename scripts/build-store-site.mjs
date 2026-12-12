import { execFileSync, spawnSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { constants } from 'node:fs';
import { copyFile, cp, mkdir, mkdtemp, readFile, readdir, rename, rm, rmdir, writeFile } from 'node:fs/promises';
import { dirname, join, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { readStores } from '../src/lib/oshen-store-data.ts';
import { indexEntry } from '../src/lib/store-public.mjs';
import { planSiteUpdate } from './store-build-plan.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(root, 'build');
const catalogue = 'data/stores.json';
const eventInput = /^(?:public\/data\/store-events\/[a-z0-9-]+\.json|data\/[a-z0-9-]+-stores\.json|src\/assets\/store-events\/[a-z0-9-]+\.png)$/;
const storeMedia = /^public\/media\/library\/([a-z0-9-]+)\/[\w.-]+\.(?:avif|gif|jpe?g|png|webp)$/i;
const git = (...args) => execFileSync('git', args, { cwd: root, maxBuffer: 32 * 1024 * 1024 });

async function changedInputs(baseSha) {
  if (!/^[a-f0-9]{40}$/.test(baseSha)) throw new Error('Missing baseline commit');
  git('merge-base', '--is-ancestor', baseSha, 'HEAD');
  const changes = git('diff', '--raw', '--no-renames', '-z', baseSha, 'HEAD').toString().split('\0');
  const inputs = [];
  const { designers } = JSON.parse(await readFile(join(root, 'public/data/oshen-designers.json')));
  const designerIds = new Set(designers.map(designer => designer.id));
  for (let i = 0; i < changes.length - 1; i += 2) {
    const path = changes[i + 1];
    const match = storeMedia.exec(path);
    if (path !== catalogue && !eventInput.test(path) && (!match || designerIds.has(match[1]))) {
      throw new Error(`Change outside store data: ${path}`);
    }
    // Only regular tracked files can be copied into the published site.
    if (!/^:(?:100644|000000) (?:100644|000000) \w+ \w+ [AMD]$/.test(changes[i])) {
      throw new Error(`Unsupported file change: ${path}`);
    }
    inputs.push({ path, deleted: changes[i].endsWith(' D') });
  }
  return inputs;
}

function buildAstro(extraEnv) {
  const env = { ...process.env };
  delete env.STORE_BUILD_OUT_DIR;
  delete env.STORE_BUILD_PLAN_FILE;
  const result = spawnSync('npm', ['run', 'build'], { cwd: root, stdio: 'inherit', env: { ...env, ...extraEnv } });
  if (result.error) throw result.error;
  if (result.status !== 0) throw new Error(`Astro failed (${result.signal || result.status})`);
}

function routeFile(path) {
  if (!path.startsWith('/') || /[?#]/.test(path)) throw new Error(`Invalid route: ${path}`);
  const isPage = path.endsWith('/');
  const segments = path.slice(1, isPage ? -1 : undefined).split('/').map(decodeURIComponent);
  if (segments.some(s => !s || s === '.' || s === '..' || /[\/\\\0]/.test(s))) {
    throw new Error(`Unsupported route: ${path}`);
  }
  if (isPage) segments.push('index.html');
  return join(...segments);
}

async function verifyAssets(baseline, partial, directory = '_astro') {
  const entries = await readdir(join(partial, directory), { withFileTypes: true });
  const previous = new Set(await readdir(join(baseline, directory)));
  if (previous.size !== entries.length || entries.some(entry => !previous.has(entry.name))) {
    throw new Error(`Shared client asset list changed: ${directory}`);
  }
  for (const entry of entries) {
    const path = join(directory, entry.name);
    if (entry.isDirectory()) {
      await verifyAssets(baseline, partial, path);
    } else if (!(await readFile(join(partial, path))).equals(await readFile(join(baseline, path)))) {
      throw new Error(`Shared client asset changed: ${path}`);
    }
  }
}

async function copyInto(source, destination) {
  await mkdir(dirname(destination), { recursive: true });
  await copyFile(source, destination, constants.COPYFILE_FICLONE);
}

async function removeOutput(site, relative) {
  const file = join(site, relative);
  await rm(file, { force: true });
  for (let directory = dirname(file); directory !== site; directory = dirname(directory)) {
    try {
      await rmdir(directory);
    } catch (error) {
      if (error.code === 'ENOTEMPTY' || error.code === 'EEXIST') break;
      if (error.code !== 'ENOENT') throw error;
    }
  }
}

async function incremental(baseline, baseSha) {
  const inputs = await changedInputs(baseSha);
  const oldData = git('show', `${baseSha}:${catalogue}`);
  const old = JSON.parse(oldData);
  const index = Buffer.from(JSON.stringify({ copyright: old.copyright, stores: readStores(old, 'https://minicourse.dev').map(indexEntry) }));
  if (!index.equals(await readFile(join(baseline, 'data/stores.json')))) {
    throw new Error('Baseline catalogue does not match its commit');
  }
  const data = JSON.parse(await readFile(join(root, catalogue)));
  const since = Number(git('show', '-s', '--format=%ct', baseSha)) * 1000;
  const plan = planSiteUpdate(old, data, inputs, since);
  const scratch = await mkdtemp(join(root, '.astro/store-update-'));
  try {
    const partial = join(scratch, 'partial');
    const planFile = join(scratch, 'plan.json');
    await writeFile(planFile, JSON.stringify(plan));
    buildAstro({ STORE_BUILD_BASE_DIR: baseline, STORE_BUILD_PLAN_FILE: planFile, STORE_BUILD_OUT_DIR: partial });
    await verifyAssets(baseline, partial);

    // Apply the patch to a fresh copy. A failed partial build never modifies its baseline.
    const site = join(scratch, 'site');
    await cp(baseline, site, { recursive: true, mode: constants.COPYFILE_FICLONE });
    for (const route of plan.remove) await removeOutput(site, routeFile(route));
    for (const route of plan.paths) {
      const relative = routeFile(route);
      await copyInto(join(partial, relative), join(site, relative));
    }
    for (const { path, deleted } of inputs) {
      if (!path.startsWith('public/')) continue;
      const relative = path.slice('public/'.length);
      if (deleted) await removeOutput(site, relative);
      else await copyInto(join(root, path), join(site, relative));
    }
    await rm(output, { force: true, recursive: true });
    await rename(site, output);
    console.log(`[store-build] Incremental: rebuilt ${plan.paths.length} routes, removed ${plan.remove.length}, applied ${inputs.length} source changes. Complete site ready in build/.`);
  } finally {
    await rm(scratch, { recursive: true, force: true });
  }
}

const [action, arg] = process.argv.slice(2);
if (action === '--artifact-name') {
  const runtime = [process.platform, process.arch, process.versions, process.env.ImageOS, process.env.ImageVersion];
  const digest = createHash('sha256').update(JSON.stringify(runtime)).digest('hex').slice(0, 24);
  console.log(`github-pages-${digest}`);
} else if (action === '--eligible') {
  try {
    await changedInputs(arg);
  } catch (error) {
    console.log(`[store-build] Full build required: ${error.message}`);
    process.exitCode = 1;
  }
} else if (action !== undefined) {
  throw new Error(`Unknown argument: ${action}`);
} else {
  const { STORE_BUILD_BASE_DIR: directory, STORE_BUILD_BASE_SHA: sha } = process.env;
  let built = false;
  if (directory && sha) {
    try {
      const baseline = resolve(directory);
      if (resolve(root) === baseline || resolve(root).startsWith(baseline + sep) ||
          baseline === output || baseline.startsWith(output + sep)) throw new Error('Baseline requires its own directory');
      await mkdir(join(root, '.astro'), { recursive: true });
      await incremental(baseline, sha);
      built = true;
    } catch (error) {
      console.warn(`[store-build] Baseline unavailable or unsuitable: ${error.message}`);
    }
  }
  if (!built) {
    console.log('[store-build] Building the full site');
    buildAstro();
  }
}
