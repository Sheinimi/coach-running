// « Pas de zéro » : ce qui compte comme séance séchée, ce qui excuse, la dette du haut du corps.
// Jamais de pénalité un jour de douleur, de maladie ou de pause : te forcer ces jours-là serait dangereux.

/** Ce qui compte : la course prévue et les vrais renfos. Les étirements et la routine dos quotidienne n'entrent pas dans le compteur. */
export const COUNTED = ['itb', 'core', 'sciatique_renfo', 'haut_a', 'haut_b'];
export const UPPER = ['haut_a', 'haut_b'];
export const EXCUSES = ['douleur', 'malade'];

const add = (d, n) => { const x = new Date(d + 'T12:00'); x.setDate(x.getDate() + n); return x.toISOString().slice(0, 10); };

/** « 3 × 8-12 » → « 1 × 8-12 », « 3 séries de 5 × 10 s » → « 1 série de 5 × 10 s ». Les autres doses restent telles quelles. */
export function shortDose(d) {
  const s = String(d || '');
  if (/^\d+\s*séries? de/.test(s)) return s.replace(/^\d+\s*séries? de/, '1 série de');
  if (/^\d+\s*×/.test(s)) return s.replace(/^\d+\s*×/, '1 ×');
  return s;
}

/** Gêne qui excuse : « Gênante » ou plus (sciatique ou genou), ou qui descend sous le genou, ce jour-là ou la veille. */
export function painExcuse(checkins, d) {
  return [d, add(d, -1)].some((x) => { const c = checkins?.[x]; return c && ((c.sciatique || 0) >= 4 || (c.itb || 0) >= 4 || c.irr === 2); });
}

export function excused(d, { checkins, skips, snap }) {
  return !!snap?.paused || EXCUSES.includes(skips?.[d]?.reason) || painExcuse(checkins, d);
}

const routineComplete = (doneDay, rid, exs) => exs.length > 0 && exs.every((e) => doneDay?.[rid]?.[e]);

/**
 * Bilan d'un jour passé. snap : { km, r: { rid: [exercices] }, debt: [rid], paused }.
 * Renvoie les éléments séchés (course, renfo) ; vide si le jour est excusé.
 */
export function missedOn(d, snap, { done, ranKm, checkins, skips }) {
  if (!snap || excused(d, { checkins, skips, snap })) return [];
  const out = [];
  if (skips?.[d]?.sechee) out.push('séance');
  else if (snap.km > 0 && !(ranKm?.[d] > 0)) out.push('course');
  for (const [rid, exs] of Object.entries(snap.r || {})) if (COUNTED.includes(rid) && !routineComplete(done?.[d], rid, exs)) out.push(rid);
  return out;
}

/** Séances séchées du mois en cours et semaines complètes d'affilée (jusqu'à la semaine dernière). */
export function ledger(snaps, ctx, today, since) {
  const month = today.slice(0, 7);
  let monthMissed = 0;
  for (const [d, s] of Object.entries(snaps)) if (d < today && d >= since && d.startsWith(month)) monthMissed += missedOn(d, s, ctx).length;
  // Semaines entières passées : complètes si au moins un jour noté et rien de séché.
  const t = new Date(today + 'T12:00');
  let monday = add(today, -((t.getDay() + 6) % 7));
  let streak = 0;
  for (let k = 0; k < 52; k++) {
    monday = add(monday, -7);
    if (monday < since) break;
    const days = Array.from({ length: 7 }, (_, i) => add(monday, i)).filter((d) => snaps[d]);
    const active = days.filter((d) => snaps[d].km > 0 || Object.keys(snaps[d].r || {}).some((r) => COUNTED.includes(r)));
    if (!active.length || active.some((d) => missedOn(d, snaps[d], ctx).length)) break;
    streak++;
  }
  return { monthMissed, streak };
}

/**
 * Dette : un haut du corps séché (sans excuse) ces 3 derniers jours revient une fois, le premier jour libre
 * à partir d'aujourd'hui, sans haut du corps ce jour-là ni le lendemain. Une dette séchée ne revient pas.
 * days : jours du plan [{ ymd, routines, session }]. Renvoie les nouvelles dettes { [jour séché]: { rid, to } }.
 */
export function newDebts(snaps, debts, days, ctx, today, since) {
  const out = {};
  const has = (x) => x && x.routines.some((r) => UPPER.includes(r));
  if (Object.values(debts).some((x) => x.to >= today)) return out; // une seule dette à la fois
  const taken = new Set(Object.values(debts).map((x) => x.to));
  for (let k = 1; k <= 3; k++) {
    const d = add(today, -k);
    if (d < since || debts[d] || !snaps[d]) continue;
    const rid = missedOn(d, snaps[d], ctx).find((r) => UPPER.includes(r) && !(snaps[d].debt || []).includes(r));
    if (!rid) continue;
    const i = days.findIndex((x) => x.ymd === today);
    if (i < 0) break;
    for (let j = i; j < Math.min(days.length, i + 4); j++) {
      const x = days[j];
      // Jamais deux jours de haut du corps d'affilée. La veille d'aujourd'hui ne gêne que si elle a vraiment été faite.
      const prev = days[j - 1];
      const prevBusy = j > i ? has(prev) : has(prev) && UPPER.some((r) => prev.routines.includes(r) && Object.values(ctx.done?.[prev.ymd]?.[r] || {}).some(Boolean));
      if (has(x) || has(days[j + 1]) || prevBusy || x.session.paused || x.session.off || taken.has(x.ymd)) continue;
      out[d] = { rid, to: x.ymd };
      break;
    }
    break; // une seule dette à la fois
  }
  return out;
}
