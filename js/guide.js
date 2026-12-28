// Mode séance guidé : un exercice à la fois, minuteur, bip et vibration.

const h = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));

const REST_SET = 30;   // récupération entre deux séries
const REST_SIDE = 10;  // changement de côté
const REST_HOLD = 5;   // entre deux maintiens d'une même série
const PREP = 5;        // temps pour se mettre en position quand tu lances le chrono

/** Lit une dose écrite en français (« 3 × 12 par côté », « 3 séries de 5 × 10 s », « 30 s par côté »…). */
export function parseDose(dose) {
  const d = String(dose || '').toLowerCase().replace(/x/g, '×');
  const sides = /par côté|chaque côté|chaque jambe/.test(d) ? 2 : 1;
  let m;
  if ((m = d.match(/^(\d+)\s*séries? de (\d+)\s*×\s*(\d+)\s*s/))) return { sets: +m[1], holds: +m[2], hold: +m[3], sides };
  if ((m = d.match(/^(\d+)\s*×\s*(\d+)\s*maintiens? de (\d+)\s*s/))) return { sets: +m[1], holds: +m[2], hold: +m[3], sides };
  if ((m = d.match(/^(\d+)\s*×\s*(\d+)(?:\s*-\s*\d+)?\s*s\b/))) return { sets: +m[1], hold: +m[2], sides };
  if ((m = d.match(/^(\d+)\s*×\s*(\d+)\s*-\s*(\d+)(?!\s*s\b)/))) return { sets: +m[1], reps: `${m[2]}-${m[3]}`, sides };
  if ((m = d.match(/^(\d+)\s*×\s*(\d+)/))) return { sets: +m[1], reps: +m[2], sides };
  if ((m = d.match(/^(\d+)\s*min\b/))) return { sets: 1, hold: +m[1] * 60, sides };
  if ((m = d.match(/^(\d+)\s*s\b/))) return { sets: 1, hold: +m[1], sides };
  if ((m = d.match(/^(\d+)\s*cycles?/))) return { sets: 1, reps: +m[1], sides };
  return { sets: 1, sides };
}

/** Découpe un exercice en étapes : séries chronométrées, séries à compter, récupérations. */
export function buildPhases(dose, restSet = REST_SET) {
  const p = parseDose(dose);
  const out = [];
  const sideTxt = (s) => (p.sides === 2 ? (s === 0 ? ' · 1er côté' : ' · 2e côté') : '');
  for (let set = 0; set < p.sets; set++) {
    for (let side = 0; side < p.sides; side++) {
      const label = `Série ${set + 1}/${p.sets}${sideTxt(side)}`;
      if (p.holds) {
        for (let k = 0; k < p.holds; k++) {
          out.push({ kind: 'timer', secs: p.hold, label: `${label} · maintien ${k + 1}/${p.holds}` });
          if (k < p.holds - 1) out.push({ kind: 'rest', secs: REST_HOLD, label: 'Relâche' });
        }
      } else if (p.hold) {
        out.push({ kind: 'timer', secs: p.hold, label });
      } else {
        out.push({ kind: 'reps', reps: p.reps, label });
      }
      const last = set === p.sets - 1 && side === p.sides - 1;
      if (!last) out.push(side < p.sides - 1 ? { kind: 'rest', secs: REST_SIDE, label: 'Change de côté' } : { kind: 'rest', secs: restSet, label: 'Récupération' });
    }
  }
  return out;
}

let G = null; // état de la séance guidée en cours
let audio = null;
let wakeLock = null;

function root() {
  let el = document.getElementById('guide');
  if (!el) {
    el = document.createElement('div');
    el.id = 'guide';
    el.setAttribute('role', 'dialog');
    el.setAttribute('aria-modal', 'true');
    document.body.appendChild(el);
    el.addEventListener('click', onClick);
  }
  return el;
}

/** Signal sonore et vibration : 1 au départ d'un effort, 2 à la fin d'un effort chronométré. */
function signal(kind) {
  const n = kind === 'end' ? 2 : 1;
  try {
    audio ||= new (window.AudioContext || window.webkitAudioContext)();
    for (let k = 0; k < n; k++) {
      const t0 = audio.currentTime + k * 0.35;
      const o = audio.createOscillator();
      const g = audio.createGain();
      o.frequency.value = kind === 'end' ? 660 : kind === 'tick' ? 520 : 880;
      g.gain.setValueAtTime(0.0001, t0);
      g.gain.exponentialRampToValueAtTime(kind === 'tick' ? 0.15 : 0.35, t0 + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t0 + (kind === 'tick' ? 0.08 : 0.25));
      o.connect(g).connect(audio.destination);
      o.start(t0);
      o.stop(t0 + 0.3);
    }
  } catch { /* pas de son disponible */ }
  if (kind !== 'tick') navigator.vibrate?.(n === 2 ? [250, 150, 250] : 250);
}

async function keepAwake() {
  try { if (G && 'wakeLock' in navigator && document.visibilityState === 'visible') wakeLock = await navigator.wakeLock.request('screen'); } catch { /* refusé */ }
}
if (typeof document !== 'undefined') document.addEventListener('visibilitychange', () => { if (G && !document.hidden) keepAwake(); });

/**
 * Ouvre le mode guidé.
 * @param {object} o { title, items: [{ id, name, dose, how, feel, notFeel, level, levelTxt }], startAt, onDone(id), onClose() }
 */
export function openGuide(o) {
  G = { ...o, i: Math.max(0, o.startAt || 0), p: 0, phases: null, left: 0, endAt: 0, running: false, finished: false };
  enterExercise();
  document.body.classList.add('guiding');
  keepAwake();
  draw();
  G.timer = setInterval(tick, 200);
}

export const isGuiding = () => !!G;

function close() {
  if (!G) return;
  clearInterval(G.timer);
  const cb = G.onClose;
  G = null;
  wakeLock?.release?.().catch(() => {});
  wakeLock = null;
  document.body.classList.remove('guiding');
  root().innerHTML = '';
  root().hidden = true;
  cb?.();
}

function enterExercise() {
  G.info = false;
  const it = G.items[G.i];
  G.phases = buildPhases(it.dose, it.rest || REST_SET);
  G.p = 0;
  G.running = false;
  G.prep = false;
  G.left = G.phases[0]?.secs || 0;
}

function startPhase(autostart) {
  const ph = G.phases[G.p];
  G.left = ph.secs || 0;
  G.prep = false;
  G.running = !!ph.secs && autostart;
  if (G.running) G.endAt = Date.now() + G.left * 1000;
}

function nextPhase(byTimer = false) {
  const prev = G.phases[G.p];
  if (byTimer && prev.kind === 'timer') signal('end'); // fin de l'effort : 2 vibrations
  if (G.p < G.phases.length - 1) {
    G.p++;
    startPhase(true);
    // Départ d'un effort (fin de la récupération ou récupération passée) : 1 vibration.
    if (G.phases[G.p].kind !== 'rest' && (prev.kind === 'rest' || G.running)) setTimeout(() => signal('start'), byTimer && prev.kind === 'timer' ? 900 : 0);
  } else {
    finishExercise();
  }
  draw();
}

function finishExercise() {
  G.onDone?.(G.items[G.i].id);
  G.doneCount = (G.doneCount || 0) + 1;
  if (G.i < G.items.length - 1) { G.i++; enterExercise(); } else { G.finished = true; G.running = false; }
}

function tick() {
  if (G?.prep) {
    // Compte à rebours de mise en position, puis départ de l'effort.
    const left = (G.prepEnd - Date.now()) / 1000;
    if (left <= 0) {
      G.prep = false; G.running = true; G.endAt = Date.now() + G.left * 1000;
      signal('start'); draw(); return;
    }
    const sec = Math.ceil(left);
    if (sec !== G.prepSec) { G.prepSec = sec; if (sec <= 3) signal('tick'); }
    const t = document.getElementById('g-time');
    const ring = document.getElementById('g-ring');
    if (t) t.textContent = String(sec);
    if (ring) ring.style.setProperty('--pct', `${Math.round((1 - left / PREP) * 100)}%`);
    return;
  }
  if (!G?.running) return;
  G.left = Math.max(0, (G.endAt - Date.now()) / 1000);
  if (G.left <= 0) { nextPhase(true); return; }
  const t = document.getElementById('g-time');
  const ring = document.getElementById('g-ring');
  if (t) t.textContent = fmt(G.left);
  if (ring) ring.style.setProperty('--pct', pct());
}

const fmt = (s) => { const v = Math.ceil(s); return `${Math.floor(v / 60)}:${String(v % 60).padStart(2, '0')}`; };
const pct = () => { const ph = G.phases[G.p]; return ph?.secs ? `${Math.round((1 - G.left / ph.secs) * 100)}%` : '0%'; };

function onClick(e) {
  const b = e.target.closest('button');
  if (!b || !G) return;
  const a = b.dataset.g;
  if (a === 'close' || a === 'end') return close();
  if (a === 'main') {
    const ph = G.phases[G.p];
    if (ph.kind === 'reps') return nextPhase();
    if (G.prep) G.prep = false; // annule la mise en position
    else if (G.running) { G.running = false; G.left = Math.max(0, (G.endAt - Date.now()) / 1000); }
    else if (ph.kind === 'timer' && G.left >= ph.secs - 0.1) { G.prep = true; G.prepEnd = Date.now() + PREP * 1000; G.prepSec = PREP + 1; }
    else { G.running = true; G.endAt = Date.now() + G.left * 1000; signal('start'); }
    return draw();
  }
  if (a === 'info') { G.info = !G.info; root().scrollTop = 0; return draw(); }
  if (a === 'skiprest') return nextPhase();
  if (a === 'prev') { if (G.p > 0) { G.p = 0; startPhase(false); } else if (G.i > 0) { G.i--; enterExercise(); } return draw(); }
  if (a === 'next') { if (G.i < G.items.length - 1) { G.i++; enterExercise(); } else { G.finished = true; G.running = false; } return draw(); }
  if (a === 'done') { finishExercise(); return draw(); }
}

const ICON = {
  x: '<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18"/></svg>',
  prev: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M6 5h2v14H6zM20 5v14L9 12z"/></svg>',
  next: '<svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M16 5h2v14h-2zM4 5v14l11-7z"/></svg>',
  play: '<svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 4v16l13-8z"/></svg>',
  pause: '<svg width="28" height="28" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true"><path d="M7 5h4v14H7zM13 5h4v14h-4z"/></svg>',
  check: '<svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>',
};

function draw() {
  const el = root();
  el.hidden = false;
  if (G.finished) {
    el.innerHTML = `<div class="g-wrap g-end">
      <div class="g-big">✔</div>
      <h2>${h(G.title)} terminée</h2>
      <p class="g-muted">${G.doneCount || 0} exercice${G.doneCount > 1 ? 's' : ''} coché${G.doneCount > 1 ? 's' : ''} sur ${G.items.length}.${G.doneCount ? ' Bravo !' : ''}</p>
      <button class="g-cta" data-g="end">Fermer</button>
    </div>`;
    return;
  }
  const it = G.items[G.i];
  const ph = G.phases[G.p];
  const nextIt = G.items[G.i + 1];
  if (G.info) {
    el.innerHTML = `<div class="g-wrap">
      <div class="g-top">
        <button class="g-link g-back" data-g="info">← Retour au minuteur</button>
        <span class="g-muted">${ph.secs ? `⏱ <span id="g-time">${fmt(G.left)}</span>${G.running ? '' : ' (en pause)'}` : h(ph.label)}</span>
      </div>
      <h2 class="g-info-t">${h(it.name)}</h2>
      <p class="g-muted">${h(it.dose)}${it.levelTxt ? ` · ${h(it.levelTxt)}` : ''}</p>
      <div class="g-cue">
        ${it.baseHow ? `<b class="g-how">LE MOUVEMENT DE BASE${it.baseName && it.baseName !== it.name ? ` · ${h(it.baseName.toUpperCase())}` : ''}</b><span>${h(it.baseHow)}</span><b class="g-ok">DANS TA VERSION ${h(it.levelWord.toUpperCase())}</b><span>${h(it.how)}</span>` : `<b class="g-how">COMMENT</b><span>${h(it.how)}</span>`}
        ${it.steps?.length ? `<b class="g-how">ÉTAPE PAR ÉTAPE</b><ol>${it.steps.map((x) => `<li>${h(x)}</li>`).join('')}</ol>` : ''}
        ${it.feel ? `<b class="g-feel">TU DOIS SENTIR</b><span>${h(it.feel)}</span>` : ''}
        ${it.notFeel ? `<b class="g-warn">SI TU SENS PLUTÔT</b><span>${h(it.notFeel)}</span>` : ''}
        ${it.mistakes?.length ? `<b class="g-warn">ERREURS FRÉQUENTES</b><ul>${it.mistakes.map((x) => `<li>${h(x)}</li>`).join('')}</ul>` : ''}
        ${it.tip ? `<b class="g-how">CONSEIL</b><span>${h(it.tip)}</span>` : ''}
      </div>
      ${it.video ? `<a class="g-link g-video" href="https://www.youtube.com/results?search_query=${encodeURIComponent(it.video)}" target="_blank" rel="noopener noreferrer">🎥 Voir des vidéos de démonstration</a>` : ''}
      <button class="g-cta" data-g="info">Retour au minuteur</button>
    </div>`;
    return;
  }
  const isRest = ph.kind === 'rest';
  const center = G.prep
    ? `<div class="g-ring prep" id="g-ring" style="--pct:0%"><div><span class="g-time" id="g-time">${PREP}</span><span class="g-muted">mets-toi en position</span></div></div>`
    : ph.kind === 'reps'
    ? `<div class="g-ring g-reps"><div><span class="g-time">${ph.reps || '✓'}</span><span class="g-muted">${ph.reps ? 'répétitions' : 'à ton rythme'}</span></div></div>`
    : `<div class="g-ring ${isRest ? 'rest' : ''}" id="g-ring" style="--pct:${pct()}"><div><span class="g-time" id="g-time">${fmt(G.left)}</span><span class="g-muted">${isRest ? h(ph.label) : G.running ? 'tiens bon' : 'appuie sur ▶'}</span></div></div>`;
  const mainIcon = ph.kind === 'reps' ? ICON.check : G.running || G.prep ? ICON.pause : ICON.play;
  const mainLabel = ph.kind === 'reps' ? 'Série faite' : G.prep ? 'Annuler le départ' : G.running ? 'Pause' : 'Démarrer';
  el.innerHTML = `<div class="g-wrap">
    <div class="g-top">
      <button class="g-round" data-g="close" aria-label="Quitter le mode guidé">${ICON.x}</button>
      <span class="g-muted">${h(G.title)} · ${G.i + 1} / ${G.items.length}</span>
      <span class="g-sp"></span>
    </div>
    <div class="g-bars">${G.items.map((_, k) => `<span class="${k < G.i ? 'done' : k === G.i ? 'on' : ''}"></span>`).join('')}</div>
    <div class="g-head">
      <h2>${h(it.name)}</h2>
      <p class="g-muted">${isRest ? 'Prochaine : ' + h(G.phases[G.p + 1]?.label || '') : h(ph.label)}</p>
      ${it.levelTxt ? `<span class="g-pill">${h(it.levelTxt)}</span>` : ''}
    </div>
    ${center}
    ${isRest ? '<button class="g-link" data-g="skiprest">Passer la récupération</button>' : ''}
    <div class="g-cue">
      ${it.baseHow ? `<b class="g-how">LE MOUVEMENT DE BASE${it.baseName && it.baseName !== it.name ? ` · ${h(it.baseName.toUpperCase())}` : ''}</b><span>${h(it.baseHow)}</span>
        <b class="g-ok">DANS TA VERSION ${h(it.levelWord.toUpperCase())}</b><span>${h(it.how)}</span>` : it.how ? `<b class="g-how">COMMENT</b><span>${h(it.how)}</span>` : ''}
      ${it.feel ? `<b class="g-feel">TU DOIS SENTIR</b><span>${h(it.feel)}</span>` : ''}
      ${it.notFeel ? `<b class="g-warn">SI TU SENS PLUTÔT</b><span>${h(it.notFeel)}</span>` : ''}
      <button class="g-link g-info" data-g="info">ℹ️ Fiche complète de l'exercice</button>
    </div>
    <div class="g-ctrl">
      <button class="g-round big2" data-g="prev" aria-label="Revenir au début de l'exercice ou à l'exercice précédent">${ICON.prev}</button>
      <button class="g-main" data-g="main" aria-label="${mainLabel}">${mainIcon}</button>
      <button class="g-round big2" data-g="next" aria-label="Passer à l'exercice suivant sans le cocher">${ICON.next}</button>
    </div>
    <button class="g-link" data-g="done">Exercice fait, suivant</button>
    <p class="g-muted g-c">${nextIt ? `Ensuite : ${h(nextIt.name)} · ${h(nextIt.dose)}` : 'Dernier exercice'}</p>
  </div>`;
}
