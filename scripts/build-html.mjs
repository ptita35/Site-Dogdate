import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');
const ASSETS_DIR = path.resolve(DIST_DIR, 'assets');
const PUBLIC_ICON = path.resolve(ROOT_DIR, 'public', 'icon.svg');
const OUTPUT_HTML = path.resolve(ROOT_DIR, 'dogdate.html');

if (!fs.existsSync(ASSETS_DIR)) {
  throw new Error('Le dossier dist/assets est introuvable. Lancez "npm run build" d’abord.');
}

const assetFiles = fs.readdirSync(ASSETS_DIR);
const cssFiles = assetFiles.filter((f) => f.endsWith('.css'));
const jsFiles = assetFiles.filter((f) => f.endsWith('.js'));

if (jsFiles.length === 0) {
  throw new Error('Aucun bundle JavaScript compilé trouvé dans dist/assets.');
}

const cssContent = cssFiles
  .map((file) => fs.readFileSync(path.resolve(ASSETS_DIR, file), 'utf-8'))
  .join('\n')
  .replace(/<\/style/gi, '<\\/style');

const rawJs = jsFiles
  .map((file) => fs.readFileSync(path.resolve(ASSETS_DIR, file), 'utf-8'))
  .join('\n');

const transformed = esbuild.transformSync(rawJs, {
  loader: 'js',
  format: 'iife',
  minify: true,
});

const safeJs = transformed.code
  .replace(/\/src\/assets\/images\//g, './src/assets/images/')
  .replace(/<\/script/gi, '<\\/script');

const iconSvg = fs.existsSync(PUBLIC_ICON)
  ? fs.readFileSync(PUBLIC_ICON, 'utf-8').trim()
  : '';
const iconDataUri = iconSvg
  ? `data:image/svg+xml,${encodeURIComponent(iconSvg)}`
  : './public/icon.svg';

const standaloneHtml = `<!doctype html>
<html lang="fr">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <title>DogDate — Rennes Métropole</title>
    <meta name="description" content="Rencontres entre personnes partageant l'amour des animaux à Rennes Métropole : profils humains, affinités, parcs, balades et entraide." />
    <meta property="og:title" content="DogDate — Rennes Métropole" />
    <meta property="og:description" content="Rencontres entre personnes partageant l'amour des animaux à Rennes Métropole : profils humains, affinités, parcs, balades et entraide." />
    <meta property="og:type" content="website" />
    <meta name="twitter:card" content="summary_large_image" />
    <meta name="theme-color" content="#FF5A5F" />
    <link rel="icon" href="${iconDataUri}" type="image/svg+xml" />
    <link rel="apple-touch-icon" href="${iconDataUri}" />
    <link rel="preconnect" href="https://fonts.googleapis.com" />
    <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin />
    <link href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,500;12..96,600;12..96,700&family=JetBrains+Mono:wght@400;500&family=Plus+Jakarta+Sans:wght@400;500;600;700&display=swap" rel="stylesheet" />
    <style>${cssContent}</style>
  </head>
  <body class="bg-[#FAF9F7] text-zinc-900 dark:bg-zinc-950 dark:text-zinc-100 antialiased selection:bg-[#FF5A5F]/15 selection:text-[#FF5A5F]">
    <div id="root"></div>
    <script>${safeJs}</script>
  </body>
</html>
`;

fs.writeFileSync(OUTPUT_HTML, standaloneHtml, 'utf-8');
const sizeKb = (Buffer.byteLength(standaloneHtml, 'utf-8') / 1024).toFixed(1);
console.log(`Generated ${OUTPUT_HTML} (${sizeKb} KB)`);
