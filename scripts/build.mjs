// Bundles src/ and copies public/ into dist/. With --serve, also hosts dist/ on http://localhost:8080.
import * as esbuild from 'esbuild';
import { cpSync, mkdirSync, readdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
rmSync('dist', { recursive: true, force: true }); mkdirSync('dist');
cpSync('public', 'dist', { recursive: true });
// Some hosts refuse to serve .glb files, so models ship as base64 inside JSON.
for (const f of readdirSync('dist/assets').filter(f => f.endsWith('.glb'))) {
  writeFileSync(`dist/assets/${f.replace('.glb', '.json')}`, JSON.stringify({ glb: readFileSync(`dist/assets/${f}`).toString('base64') }));
  rmSync(`dist/assets/${f}`);
}
const ctx = await esbuild.context({ entryPoints: ['src/main.js'], bundle: true, format: 'esm', minify: true, target: 'es2020', outfile: 'dist/game.js' });
await ctx.rebuild();
if (process.argv.includes('--serve')) { await ctx.watch(); const s = await ctx.serve({ servedir: 'dist', port: 8080 }); console.log(`http://localhost:${s.port}`); }
else await ctx.dispose();
