import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

export function storePrerender(planFile, baselineDirectory) {
  return {
    name: 'store-prerender',
    hooks: {
      'astro:config:setup': ({ config, updateConfig }) => {
        const baseline = resolve(fileURLToPath(config.root), baselineDirectory ?? 'build');
        const output = resolve(fileURLToPath(config.outDir));
        if (baseline === output || baseline.startsWith(output + sep) || output.startsWith(baseline + sep)) {
          throw new Error('The store build output and baseline must be separate directories');
        }
        // The baseline already contains the designer cards for this version of the site.
        updateConfig({
          vite: {
            resolve: { alias: { 'designer-og-manifest': resolve(baseline, 'designers/og-images.json') } },
            plugins: [{
              name: 'store-build-public-files',
              configEnvironment(name) {
                if (name === 'client') return { build: { copyPublicDir: false } };
              },
            }],
          },
        });
      },
      'astro:build:start': async ({ setPrerenderer }) => {
        const { paths } = JSON.parse(await readFile(planFile, 'utf8'));
        // Astro enumerates decoded route parameters and omits the slash on static routes.
        const requested = new Set(paths.map(path => decodeURIComponent(path).normalize().replace(/\/$/, '')));
        setPrerenderer(defaultRenderer => ({
          ...defaultRenderer,
          async getStaticPaths() {
            const entries = await defaultRenderer.getStaticPaths();
            const selected = entries.filter(({ pathname }) => requested.has(pathname.replace(/\/$/, '')));
            const found = new Set(selected.map(({ pathname }) => pathname.replace(/\/$/, '')));
            for (const path of requested) {
              if (!found.has(path)) throw new Error(`Store build requested an unknown Astro route: ${path}`);
            }
            return selected;
          },
        }));
      },
    },
  };
}
