#!/usr/bin/env node
// Builds snac-sharkey.user.js from:
//   - userscript/snac-sharkey.template.js  (userscript shell + bridge)
//   - snac-sharkey.aiscript                (behaviour)
//   - @syuilo/aiscript                     (interpreter, bundled inline)
//
// Usage (after `npm install --no-save @syuilo/aiscript@1.3.0 esbuild@0.25.0`):
//   node userscript/build-userscript.mjs

import { readFile, writeFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const require = createRequire(import.meta.url);
const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');

// Resolve the interpreter. The package only exports an ESM entry, so use
// import.meta.resolve (not require.resolve). The entry is built/esm/index.js,
// so the package root is two levels up from built/esm.
const entry = fileURLToPath(import.meta.resolve('@syuilo/aiscript'));
const pkgDir = path.resolve(path.dirname(entry), '../..');
const pkg = JSON.parse(await readFile(path.join(pkgDir, 'package.json'), 'utf8'));
const license = (await readFile(path.join(pkgDir, 'LICENSE'), 'utf8')).trim();
const esbuild = require('esbuild');

const bullet = (text) => text.split('\n').map((line) => (' * ' + line).trimEnd()).join('\n');

// 1. Bundle the interpreter as a minified IIFE. It defines the
//    global __snacAiScript inside the wrapper below.
const build = await esbuild.build({
  entryPoints: [entry],
  bundle: true,
  format: 'iife',
  globalName: '__snacAiScript',
  minify: true,
  target: ['es2020'],
  legalComments: 'none',
  write: false
});
const bundleCode = build.outputFiles[0].text.trim();

// 2. Keep the interpreter license notice at the top of the embedded part.
const notice = [
  '/*!',
  ` * AiScript interpreter: ${pkg.name} ${pkg.version} (${pkg.license} License)`,
  ` * ${pkg.repository.url}`,
  ' * Bundled inline with esbuild ' + esbuild.version + '.',
  ' *',
  bullet(license),
  ' */'
].join('\n');

const interpreterCode = [
  'var AiScript = (function () {',
  notice,
  bundleCode,
  'return __snacAiScript;',
  '})();'
].join('\n');

// 3. Fill the template.
const aiscript = (await readFile(path.join(root, 'snac-sharkey.aiscript'), 'utf8')).replace(/\r\n/g, '\n');
const template = (await readFile(path.join(root, 'userscript/snac-sharkey.template.js'), 'utf8')).replace(/\r\n/g, '\n');

if (!template.includes('/*@@INTERPRETER@@*/') || !template.includes('/*@@AISCRIPT_JSON@@*/')) {
  throw new Error('Template placeholders are missing');
}

const out = template
  .replace('/*@@INTERPRETER@@*/', () => interpreterCode)
  .replace('/*@@AISCRIPT_JSON@@*/', () => JSON.stringify(aiscript));

const outPath = path.join(root, 'snac-sharkey.user.js');
await writeFile(outPath, out);
console.log(`Built ${path.relative(root, outPath)}: ${out.length} bytes`);
console.log(`  interpreter: ${pkg.name} ${pkg.version}, bundle ${bundleCode.length} bytes`);
console.log(`  AiScript source: ${aiscript.length} bytes`);
