// Questionnaire de personnalisation du plan (questions / réponses, étape par étape).
import { GOALS, DAY_NAMES, PROGRESSION, parseTime } from './plan.js';

const h = (s) => String(s ?? '').replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]));
const $$ = (sel) => [...document.querySelectorAll(sel)];
const val = (id) => document.getElementById(id)?.value.trim() ?? '';

const SPORTS = ['Vélo', 'Musculation', 'Natation', 'Escalade', 'Football', 'Tennis', 'Randonnée', 'Yoga', 'CrossFit', 'Sport de combat', 'Autre'];

const radio = (name, value, options) => `<div class="choices">${options.map(([v, label, sub]) => `
  <label class="choice"><input type="radio" name="${name}" value="${v}" ${String(value) === String(v) ? 'checked' : ''}>
  <span><b>${label}</b>${sub ? `<small>${sub}</small>` : ''}</span></label>`).join('')}</div>`;
const dayChips = (cls, selected = []) => `<div class="days ${cls}">${DAY_NAMES.map((d, i) => `<label class="chip"><input type="checkbox" value="${i}" ${selected.includes(i) ? 'checked' : ''}>${d.slice(0, 3)}</label>`).join('')}</div>`;
const checkedRadio = (name) => document.querySelector(`input[name="${name}"]:checked`)?.value;
const chipsVal = (sel) => $$(`${sel} input:checked`).map((i) => Number(i.value));

export const STEPS = [
  {
    title: 'Ton objectif',
    render: (p) => `
      <p>Quelle course prépares-tu ?</p>
      ${radio('goal', p.goal, Object.entries(GOALS).map(([k, g]) => [k, g.label, k === 'none' ? 'Progresser sans course précise' : k === 'backyard' ? 'Une boucle de 6,7 km toutes les heures, jusqu\'au dernier debout' : '']))}
      <label>Date de la course (facultatif) <input type="date" id="raceDate" value="${h(p.raceDate)}"></label>
      <fieldset class="card-inner"><legend>Pour une Backyard ultra</legend>
        <label>Nombre de boucles visé <input type="number" id="backyardLaps" min="1" max="100" inputmode="numeric" value="${h(p.backyardLaps || 6)}"></label>
        <label>Temps visé par boucle (min) <input type="number" id="loopMinutes" min="35" max="58" inputmode="numeric" value="${h(p.loopMinutes || 50)}"></label>
        <p class="small muted">Une boucle de 6,7 km toutes les heures. 50 à 55 min par boucle laisse le temps de manger et de récupérer.</p>
      </fieldset>`,
    read: (p) => { p.goal = checkedRadio('goal') || 'none'; p.raceDate = val('raceDate'); p.backyardLaps = val('backyardLaps'); p.loopMinutes = val('loopMinutes'); },
  },
  {
    title: 'Ton historique',
    render: (p, m) => `
      <p class="small muted">Ces réponses priment sur ce que mesure l'appli : elles fixent ton point de départ et la limite à ne pas dépasser.${m ? ` Mesuré sur tes 4 dernières semaines : <b>${m.avg4.toFixed(0)} km/semaine</b>.` : ''}</p>
      <label>Combien de km cours-tu par semaine en ce moment, en moyenne ? <input type="number" id="currentWeeklyKm" min="0" max="200" inputmode="numeric" value="${h(p.currentWeeklyKm)}" placeholder="ex. 18"></label>
      <label>Ta plus grosse semaine de course, toutes périodes confondues (km) ? <input type="number" id="maxWeeklyKmEver" min="0" max="250" inputmode="numeric" value="${h(p.maxWeeklyKmEver)}" placeholder="ex. 25"></label>
      <label>Ta plus longue sortie de ces 2 derniers mois (km) ? <input type="number" id="longestRecentKm" min="0" max="60" inputmode="decimal" value="${h(p.longestRecentKm)}" placeholder="ex. 10"></label>
      <label>Ta FC max en bpm (facultatif) <input type="number" id="hrMax" min="120" max="230" inputmode="numeric" value="${h(p.hrMax)}" placeholder="ex. 192"></label>
      <p class="small muted">Elle sert à te donner des zones cardiaques en bpm. Mets celle de ta montre (Garmin Connect → Paramètres utilisateur → Zones de fréquence cardiaque) ou celle d'un test. Sinon, l'appli prend celle d'intervals.icu si elle existe.</p>
      <p>Depuis quand cours-tu régulièrement ?</p>
      ${radio('runningYears', p.runningYears, [['<1', 'Moins d\'un an'], ['1-3', '1 à 3 ans'], ['3+', 'Plus de 3 ans']])}`,
    read: (p) => {
      p.currentWeeklyKm = val('currentWeeklyKm'); p.maxWeeklyKmEver = val('maxWeeklyKmEver');
      p.longestRecentKm = val('longestRecentKm'); p.hrMax = val('hrMax'); p.runningYears = checkedRadio('runningYears') || '';
    },
  },
  {
    title: 'Tes vrais records',
    render: (p) => `
      <p class="small muted">Ils servent à calculer tes allures. Laisse vide ce que tu n'as jamais couru. Formats acceptés : <code>24:50</code>, <code>1:52:30</code>, <code>1h52</code>.</p>
      ${['5k', '10k', 'semi', 'marathon'].map((k) => `
        <div class="record">
          <label>${GOALS[k].label} <input id="rec_${k}" value="${h(p.records?.[k]?.time)}" placeholder="temps" autocomplete="off"></label>
          <label>Année <input id="recy_${k}" type="number" min="1990" max="2100" inputmode="numeric" value="${h(p.records?.[k]?.year)}"></label>
        </div>`).join('')}`,
    read: (p) => {
      p.records = {};
      for (const k of ['5k', '10k', 'semi', 'marathon']) {
        const time = val('rec_' + k);
        if (time) p.records[k] = { time, year: val('recy_' + k) };
      }
    },
    validate: () => {
      for (const k of ['5k', '10k', 'semi', 'marathon']) {
        const t = val('rec_' + k);
        if (t && !parseTime(t)) return `Temps illisible pour le ${GOALS[k].label} : écris par exemple 24:50 ou 1:52:30.`;
      }
    },
  },
  {
    title: 'Tes créneaux de course',
    render: (p) => `
      <p>Quels jours peux-tu courir ?</p>
      ${dayChips('run-days', p.days || [])}
      <label>Jour de la sortie longue <select id="longDay">${DAY_NAMES.map((d, i) => `<option value="${i}" ${Number(p.longDay) === i ? 'selected' : ''}>${d}</option>`).join('')}</select></label>
      <p>Combien de séances « dures » de course (fractionné, seuil) par semaine au maximum ?</p>
      ${radio('maxQuality', p.maxQuality ?? 'auto', [['auto', 'Laisse le coach décider'], ['0', 'Aucune', 'que de l\'endurance'], ['1', 'Une'], ['2', 'Deux']])}`,
    read: (p) => { p.days = chipsVal('.run-days'); p.longDay = Number(val('longDay')); p.maxQuality = checkedRadio('maxQuality') || 'auto'; },
    validate: () => (chipsVal('.run-days').length < 2 ? 'Choisis au moins 2 jours de course.' : null),
  },
  {
    title: 'Tes autres sports',
    render: (p) => `
      <p class="small muted">Indique tes séances habituelles. Le plan évitera de placer du fractionné le jour d'une séance intense ou le lendemain, et allègera la course si ta charge totale grimpe.</p>
      <div id="others">${(p.otherSports || []).map((o, i) => otherRow(o, i)).join('')}</div>
      <button class="ghost small" id="addOther" type="button">+ Ajouter un sport</button>
      <p>Quelle est ta priorité ?</p>
      ${radio('priority', p.priority || 'equilibre', [
        ['course', 'La course', 'les autres sports s\'adaptent'],
        ['equilibre', 'L\'équilibre', 'la course recule un peu quand les autres sports sont intenses'],
        ['autres', 'Mes autres sports', 'la course progresse doucement, sans empiéter'],
      ])}`,
    read: (p) => {
      p.otherSports = $$('.other-row').map((row) => ({
        sport: row.querySelector('.o-sport').value,
        intensity: row.querySelector('.o-int').value,
        days: [...row.querySelectorAll('.days input:checked')].map((i) => Number(i.value)),
      })).filter((o) => o.days.length);
      p.priority = checkedRadio('priority') || 'equilibre';
    },
  },
  {
    title: 'Santé et rythme de progression',
    render: (p) => `
      <p>As-tu ces fragilités ?</p>
      <label class="check"><input type="checkbox" id="itb" ${p.itb ? 'checked' : ''}> Syndrome de l'essuie-glace (douleur à l'extérieur du genou)</label>
      <label class="check"><input type="checkbox" id="sciatique" ${p.sciatique ? 'checked' : ''}> Sciatique / lombaires</label>
      <p>Ton niveau en renforcement musculaire ?</p>
      ${radio('strengthLevel', p.strengthLevel || 'debutant', [
        ['debutant', 'Débutant', 'versions faciles des exercices pour commencer'],
        ['intermediaire', 'Intermédiaire', 'versions normales'],
      ])}
      <p>À quel rythme veux-tu augmenter ton volume ?</p>
      ${radio('progression', p.progression || (p.runningYears === '<1' ? 'prudente' : 'standard'), Object.entries(PROGRESSION).map(([k, v]) => [k, v.label]))}
      <label>Volume maximum que tu t'autorises (km/semaine, facultatif) <input type="number" id="maxWeeklyKmCap" min="5" max="200" inputmode="numeric" value="${h(p.maxWeeklyKmCap)}" placeholder="ex. 30"></label>`,
    read: (p) => {
      p.itb = document.getElementById('itb').checked; p.sciatique = document.getElementById('sciatique').checked;
      p.progression = checkedRadio('progression') || 'standard'; p.strengthLevel = checkedRadio('strengthLevel') || 'debutant'; p.maxWeeklyKmCap = val('maxWeeklyKmCap');
    },
  },
];

export function otherRow(o = {}, i = 0) {
  return `<div class="other-row card-inner">
    <div class="row">
      <select class="o-sport" aria-label="Sport">${SPORTS.map((s) => `<option ${o.sport === s ? 'selected' : ''}>${s}</option>`).join('')}</select>
      <select class="o-int" aria-label="Intensité">
        <option value="facile" ${o.intensity === 'facile' ? 'selected' : ''}>Facile</option>
        <option value="modere" ${!o.intensity || o.intensity === 'modere' ? 'selected' : ''}>Modérée</option>
        <option value="dur" ${o.intensity === 'dur' ? 'selected' : ''}>Intense</option>
      </select>
      <button class="ghost small o-del" type="button" aria-label="Retirer">✕</button>
    </div>
    ${dayChips('o-days-' + i, o.days || [])}
  </div>`;
}

export function renderWizard(draft, step, metrics) {
  const s = STEPS[step];
  return `<section class="card wizard">
    <div class="steps">${STEPS.map((_, i) => `<span class="${i === step ? 'on' : i < step ? 'done' : ''}"></span>`).join('')}</div>
    <h2>${step + 1}. ${s.title}</h2>
    <form id="wizard">${s.render(draft, metrics)}</form>
    <div class="row between">
      ${step > 0 ? '<button class="ghost" id="wizPrev" type="button">← Retour</button>' : '<button class="ghost" id="wizCancel" type="button">Annuler</button>'}
      <button id="wizNext" type="button">${step === STEPS.length - 1 ? 'Générer mon plan ✓' : 'Suivant →'}</button>
    </div>
  </section>`;
}
