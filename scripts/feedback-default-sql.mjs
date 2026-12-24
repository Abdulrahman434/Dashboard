/**
 * Writes public.feedback_default() in supabase/sql/feedback.sql from the dashboard's own defaults (defaultFeedback() in
 * src/services/feedbackDefaults.ts), so the server knows what a site asks before it changes anything.
 * Run after changing the first surveys or topics:  node scripts/feedback-default-sql.mjs   then run feedback.sql again.
 */
import { build } from 'esbuild';
import { readFileSync, writeFileSync } from 'node:fs';

const out = await build({ entryPoints: ['src/services/feedbackDefaults.ts'], bundle: true, format: 'esm', write: false, platform: 'neutral', external: ['react', 'lucide-react'], logLevel: 'error' });
const { defaultFeedback } = await import('data:text/javascript;base64,' + Buffer.from(out.outputFiles[0].text).toString('base64'));
const file = 'supabase/sql/feedback.sql', sql = readFileSync(file, 'utf8');
const json = JSON.stringify(defaultFeedback());
const next = sql.replace(/(\$fb\$ select ').*?('::jsonb \$fb\$;)/s, (_, a, b) => a + json.replace(/'/g, "''") + b);
if (process.argv[2] === '--print') console.log(json);
else { writeFileSync(file, next); console.log(next === sql ? 'Already up to date' : 'Updated ' + file); }
