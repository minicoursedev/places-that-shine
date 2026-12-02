import { execFileSync, spawnSync } from 'node:child_process';
import { appendFileSync } from 'node:fs';

const { GITHUB_REPOSITORY, GITHUB_REPOSITORY_ID, GITHUB_RUN_ID, GITHUB_OUTPUT, PAGES_RUNTIME_NAME } = process.env;
const repositoryId = Number(GITHUB_REPOSITORY_ID);
const actions = `repos/${GITHUB_REPOSITORY}/actions`;

function api(path) {
  return JSON.parse(execFileSync('gh', ['api', `${actions}/${path}`], { encoding: 'utf8' }));
}

function findDeployedBuild() {
  const { workflow_runs: runs } = api('workflows/pages.yml/runs?branch=production&status=success&per_page=10');
  const run = runs.find(run =>
    run.id !== Number(GITHUB_RUN_ID) && run.status === 'completed' && run.conclusion === 'success' &&
    ['push', 'workflow_dispatch'].includes(run.event) && run.head_branch === 'production' &&
    run.repository.id === repositoryId && run.head_repository?.id === repositoryId);
  if (!run) return;

  // Check the commit range before downloading the entire published site.
  const eligible = spawnSync(process.execPath, ['scripts/build-store-site.mjs', '--eligible', run.head_sha], { stdio: 'inherit' });
  if (eligible.status !== 0) return;

  const name = `${PAGES_RUNTIME_NAME}-${run.run_attempt}`;
  const { artifacts } = api(`runs/${run.id}/artifacts?name=${encodeURIComponent(name)}`);
  const matches = artifacts.filter(artifact =>
    artifact.name === name && !artifact.expired && /^sha256:[0-9a-f]{64}$/.test(artifact.digest) &&
    artifact.workflow_run?.id === run.id && artifact.workflow_run.head_sha === run.head_sha &&
    artifact.workflow_run.repository_id === repositoryId && artifact.workflow_run.head_repository_id === repositoryId);
  if (matches.length !== 1) return;

  return { run, artifact: matches[0] };
}

const previous = findDeployedBuild();
if (previous) {
  const { run, artifact } = previous;
  console.log(`Restoring Pages artifact ${artifact.id} from successful production run ${run.id} at ${run.head_sha}.`);
  appendFileSync(GITHUB_OUTPUT, `run_id=${run.id}\nartifact_id=${artifact.id}\nsha=${run.head_sha}\n`);
} else {
  console.log('No compatible previous deployment. Building the whole site.');
}
