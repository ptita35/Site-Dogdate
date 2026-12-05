import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import * as esbuild from 'esbuild';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const ROOT_DIR = path.resolve(__dirname, '..');
const DIST_DIR = path.resolve(ROOT_DIR, 'dist');
const ASSETS_DIR = path.resolve(DIST_DIR, 'assets');
const DOCS_DIR = path.resolve(ROOT_DIR, 'docs');
const PUBLIC_ICON = path.resolve(ROOT_DIR, 'public', 'icon.svg');
const PUBLIC_MANIFEST = path.resolve(ROOT_DIR, 'public', 'manifest.webmanifest');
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

// 1. Générer dogdate.html autonome à la racine du dépôt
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

// 2. Générer le dossier /docs prêt pour GitHub Pages (nom-d-utilisateur.github.io)
fs.rmSync(DOCS_DIR, { recursive: true, force: true });
fs.cpSync(DIST_DIR, DOCS_DIR, { recursive: true, force: true });

// Réécrire les chemins absolus dans docs/index.html et docs/assets/*.js pour fonctionner
// aussi bien sur https://nom-d-utilisateur.github.io/ que sur https://nom-d-utilisateur.github.io/depot/
const docsIndexPath = path.resolve(DOCS_DIR, 'index.html');
if (fs.existsSync(docsIndexPath)) {
  const originalDocsHtml = fs.readFileSync(docsIndexPath, 'utf-8');
  const relativeDocsHtml = originalDocsHtml
    .replace(/href="\/icon\.svg"/g, 'href="./icon.svg"')
    .replace(/href="\/manifest\.webmanifest"/g, 'href="./manifest.webmanifest"')
    .replace(/src="\/assets\//g, 'src="./assets/')
    .replace(/href="\/assets\//g, 'href="./assets/');
  fs.writeFileSync(docsIndexPath, relativeDocsHtml, 'utf-8');
  fs.writeFileSync(path.resolve(DOCS_DIR, '404.html'), relativeDocsHtml, 'utf-8');
}

const docsAssetsDir = path.resolve(DOCS_DIR, 'assets');
if (fs.existsSync(docsAssetsDir)) {
  for (const file of fs.readdirSync(docsAssetsDir)) {
    if (file.endsWith('.js')) {
      const filePath = path.resolve(docsAssetsDir, file);
      const js = fs.readFileSync(filePath, 'utf-8');
      fs.writeFileSync(
        filePath,
        js.replace(/\/src\/assets\/images\//g, './src/assets/images/'),
        'utf-8'
      );
    }
  }
}

if (fs.existsSync(PUBLIC_MANIFEST)) {
  const manifestRaw = fs.readFileSync(PUBLIC_MANIFEST, 'utf-8');
  const relativeManifest = manifestRaw
    .replace(/"start_url":\s*"\/"/g, '"start_url": "./"')
    .replace(/"src":\s*"\/icon\.svg"/g, '"src": "./icon.svg"');
  fs.writeFileSync(path.resolve(DOCS_DIR, 'manifest.webmanifest'), relativeManifest, 'utf-8');
}

fs.writeFileSync(path.resolve(DOCS_DIR, '.nojekyll'), '', 'utf-8');
console.log(`Generated GitHub Pages bundle in ${DOCS_DIR}`);
