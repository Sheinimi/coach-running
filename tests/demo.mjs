// Données fictives pour essayer l'appli sans compte connecté.
export function demoActivities() {
  const items = [];
  const now = new Date();
  let id = 1;
  for (let d = 90; d >= 1; d--) {
    const date = new Date(now);
    date.setDate(now.getDate() - d);
    const wd = (date.getDay() + 6) % 7;
    if (![1, 3, 5, 6].includes(wd)) continue;
    const prog = 1 + (90 - d) / 300;
    let km, pace;
    if (wd === 6) { km = 12 * prog; pace = 345; }
    else if (wd === 3) { km = 8 * prog; pace = d % 14 < 7 ? 290 : 320; }
    else { km = 7 * prog; pace = 340; }
    date.setHours(18, 30, 0, 0);
    items.push({
      id: id++, name: wd === 6 ? 'Sortie longue' : wd === 3 ? 'Fractionné' : 'Footing',
      type: 'Run', sport_type: 'Run',
      start_date_local: `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}T18:30:00Z`,
      distance: Math.round(km * 1000), moving_time: Math.round(km * pace), elapsed_time: Math.round(km * pace) + 60,
      total_elevation_gain: 40, average_heartrate: wd === 3 ? 162 : 142, average_speed: 1000 / pace,
    });
  }
  return { items, syncedAt: Date.now(), demo: true };
}
