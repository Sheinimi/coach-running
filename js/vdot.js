// Formules de Jack Daniels (VDOT) : estimation de la forme et des allures d'entraînement.

const vo2 = (v) => -4.6 + 0.182258 * v + 0.000104 * v * v; // v en m/min
const pctMax = (t) =>
  0.8 + 0.1894393 * Math.exp(-0.012778 * t) + 0.2989558 * Math.exp(-0.1932605 * t); // t en min

/** VDOT à partir d'une performance (distance en m, temps en s). */
export function vdotFrom(distM, timeS) {
  const t = timeS / 60;
  return vo2(distM / t) / pctMax(t);
}

/** Temps prédit (s) sur une distance pour un VDOT donné. */
export function predictTime(vdot, distM) {
  let lo = (distM / 1000) * 100;
  let hi = (distM / 1000) * 1200;
  for (let i = 0; i < 80; i++) {
    const mid = (lo + hi) / 2;
    if (vdotFrom(distM, mid) > vdot) lo = mid;
    else hi = mid;
  }
  return (lo + hi) / 2;
}

/** Allure (s/km) correspondant à une consommation d'O2 cible. */
function paceAt(vo2Target) {
  const a = 0.000104, b = 0.182258, c = -4.6 - vo2Target;
  const v = (-b + Math.sqrt(b * b - 4 * a * c)) / (2 * a);
  return 60000 / v;
}

/** Allures d'entraînement (s/km). */
export function paces(vdot) {
  const I = paceAt(vdot * 0.975);
  return {
    R: I - 15, // répétitions courtes
    I, // VMA / intervalles
    T: paceAt(vdot * 0.88), // seuil
    M: predictTime(vdot, 42195) / 42.195, // allure marathon
    Efast: paceAt(vdot * 0.74),
    E: paceAt(vdot * 0.7), // endurance fondamentale
    Eslow: paceAt(vdot * 0.62), // récupération
  };
}

export function fmtPace(s) {
  if (!s || !isFinite(s)) return '–';
  const m = Math.floor(s / 60);
  const ss = Math.round(s - m * 60);
  return ss === 60 ? `${m + 1}:00` : `${m}:${String(ss).padStart(2, '0')}`;
}

export function fmtTime(s) {
  s = Math.round(s);
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const ss = s % 60;
  return h ? `${h}h${String(m).padStart(2, '0')}'${String(ss).padStart(2, '0')}` : `${m}'${String(ss).padStart(2, '0')}`;
}
