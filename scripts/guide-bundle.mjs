// Bundles a .tsx entry that uses the dashboard's Moments code so Node can run it (guide builder only).
// The publish module is replaced by an empty one: building the guide must never send moments to screens.
import { build } from 'esbuild';
export async function bundle(entry, outfile) {
  const noPublish = {
    name: 'no-publish',
    setup(b) {
      b.onResolve({ filter: /\/publish$/ }, a => (a.importer.includes('moments') ? { path: 'no-publish', namespace: 'stub' } : undefined));
      b.onLoad({ filter: /.*/, namespace: 'stub' }, () => ({
        contents: 'export const publishConfigured = false; export const usePublishState = () => ({ at: null, error: null });' +
          'export async function uploadMedia(d) { return d; } export function payloadFor() { return null; } export function schedulePublish() {}',
        loader: 'js',
      }));
    },
  };
  // ScreenPreview sizes itself with Fit (a ResizeObserver, so empty on a server). In the guide a .fx box
  // holds the full-size screen and a small script scales it to the page.
  const staticFit = {
    name: 'static-fit',
    setup(b) {
      b.onLoad({ filter: /moments[\\/]MomentCard\.tsx$/ }, async a => {
        const src = (await import('node:fs')).readFileSync(a.path, 'utf8');
        const from = 'return <div ref={ref} className={className}>{width > 0 && <Scaled w={w} h={h} width={width}>{children}</Scaled>}</div>;';
        if (!src.includes(from)) throw new Error('MomentCard.tsx: Fit changed; update scripts/guide-bundle.mjs');
        const to = 'return <div className="fx" data-w={w} data-h={h} style={{ aspectRatio: `${w}/${h}` }}><div className="fx-in" style={{ width: w, height: h }}>{children}</div></div>;';
        return { contents: src.replace(from, to), loader: 'tsx' };
      });
    },
  };
  await build({
    entryPoints: [entry], bundle: true, platform: 'node', format: 'cjs', outfile, jsx: 'automatic', logLevel: 'error',
    loader: { '.png': 'dataurl', '.jpg': 'dataurl', '.jpeg': 'dataurl', '.webp': 'dataurl', '.svg': 'dataurl' },
    alias: { 'sonner@2.0.3': 'sonner' }, define: { 'import.meta.env': '{}' }, plugins: [noPublish, staticFit],
  });
}
