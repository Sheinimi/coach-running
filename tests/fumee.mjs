// Test de fumée : node tests/fumee.mjs   (option --captures <dossier> pour garder les écrans)
// 1. moteur du plan (et tests/moteur.mjs), 2. fichiers du mode hors ligne, 3. tous les onglets en clair et en sombre.
import { createServer } from 'node:http';
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { createRequire } from 'node:module';
import { join, extname, normalize } from 'node:path';
import { fileURLToPath } from 'node:url';
import { analyze, buildPlan, GOALS } from '../js/plan.js';
import { demoActivities } from './demo.mjs';
import './moteur.mjs'; // reprise sciatique, haut du corps, doses
import './discipline.mjs'; // pas de zéro, dette, alertes de l'agenda

const racine = fileURLToPath(new URL('..', import.meta.url));
const erreurs = [];
const verifier = (ok, msg) => { if (!ok) erreurs.push(msg); };

// 1. Moteur : un plan complet et chiffré pour chaque objectif, avec et sans historique
const base = { days: [1, 3, 6], longDay: 6, itb: true, sciatique: true, currentWeeklyKm: 20, maxWeeklyKmEver: 30, otherSports: [], weekModes: {}, records: {}, progression: 'standard' };
for (const goal of Object.keys(GOALS)) for (const [cas, items] of [['démo', demoActivities().items], ['sans données', []]]) {
  const plan = buildPlan({ ...base, goal }, analyze(items), {});
  verifier(plan.weeks.length > 0, `plan ${goal} (${cas}) : aucune semaine`);
  verifier(plan.weeks.every((w) => w.days.length === 7 && Number.isFinite(w.targetKm) && w.targetKm >= 0), `plan ${goal} (${cas}) : semaine incomplète ou km invalide`);
  verifier(!/NaN|undefined/.test(JSON.stringify(plan.weeks.map((w) => w.days.map((d) => [d.session.title, d.session.km])))), `plan ${goal} (${cas}) : séance mal calculée`);
}

// 2. Hors ligne : chaque script de js/ est en cache et chaque fichier en cache existe
const assets = [...readFileSync(join(racine, 'sw.js'), 'utf8').match(/ASSETS = \[(.*?)\]/s)[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
for (const f of readdirSync(join(racine, 'js'))) verifier(assets.includes(`js/${f}`), `js/${f} absent de ASSETS dans sw.js`);
for (const a of assets) verifier(existsSync(join(racine, a)), `${a} est dans ASSETS mais n'existe pas`);

// 3. Interface
let chromium;
try { ({ chromium } = createRequire(import.meta.url)('playwright')); } catch { console.log('Playwright absent : interface non testée'); }
if (chromium) {
  const types = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.svg': 'image/svg+xml', '.webmanifest': 'application/manifest+json' };
  const serveur = createServer((q, r) => {
    const f = join(racine, normalize(decodeURIComponent(new URL(q.url, 'http://x').pathname)).replace(/\/$/, '/index.html'));
    if (!existsSync(f)) { r.writeHead(404).end(); return; }
    r.writeHead(200, { 'content-type': types[extname(f)] || 'application/octet-stream' }).end(readFileSync(f));
  });
  await new Promise((ok) => serveur.listen(0, '127.0.0.1', ok));
  const url = `http://127.0.0.1:${serveur.address().port}/`;
  const dossier = process.argv.includes('--captures') ? process.argv[process.argv.indexOf('--captures') + 1] : null;
  const nav = await chromium.launch();
  try {
    for (const theme of ['light', 'dark']) {
      const ctx = await nav.newContext({ viewport: { width: 390, height: 844 }, colorScheme: theme, serviceWorkers: 'block' });
      const page = await ctx.newPage();
      page.setDefaultTimeout(5000);
      page.on('pageerror', (e) => erreurs.push(`${theme} : ${e.message}`));
      page.on('console', (m) => m.type() === 'error' && erreurs.push(`${theme}, console : ${m.text()}`));
      await page.goto(url);
      await page.evaluate(([p, items]) => {
        localStorage.clear();
        localStorage.setItem('profile', JSON.stringify({ ...p, goal: '10k', onboarded: true }));
        localStorage.setItem('activities', JSON.stringify({ items, syncedAt: Date.now(), demo: true }));
      }, [base, demoActivities().items]);
      await page.reload();
      for (const onglet of ['today', 'week', 'exercises', 'stats', 'settings']) {
        await page.click(`nav [data-tab=${onglet}]`);
        const texte = await page.innerText('#main');
        verifier(texte.trim().length > 40, `${theme}, ${onglet} : écran vide`);
        verifier(!/\bNaN\b|\bundefined\b|\[object /.test(texte), `${theme}, ${onglet} : valeur brute affichée`);
        verifier(await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth + 1), `${theme}, ${onglet} : déborde en largeur`);
        if (dossier) await page.screenshot({ path: join(dossier, `${theme}-${onglet}.png`), fullPage: true });
      }
      await ctx.close();
    }
  } catch (e) { erreurs.push(`interface : ${e.message.split('\n')[0]}`); } finally { await nav.close(); serveur.close(); }
}

if (erreurs.length) { console.error(`ÉCHEC\n- ${[...new Set(erreurs)].join('\n- ')}`); process.exit(1); }
console.log('OK');
