// Rappel dans l'agenda (.ics) : deux événements courts, répétés chaque jour, qui invitent à ouvrir l'appli.
// Google Agenda ignore les alertes d'un fichier importé : il applique la notification par défaut de l'agenda choisi.
// Le détail des séances reste dans l'appli : l'agenda ne s'encombre pas, et il n'y a rien à ré-exporter quand le plan change.

const pad = (n) => String(n).padStart(2, '0');
const toMin = (t) => { const [a, b] = String(t || '').split(':').map(Number); return (a || 0) * 60 + (b || 0); };

const esc = (t) => t.replace(/[,;]/g, '\\$&');

/** Deux rappels répétés chaque jour : le matin, et le soir (seulement s'il est après le matin). */
export function reminderIcs(morning = '07:30', evening = '19:00', url = '', now = new Date()) {
  const day = `${now.getFullYear()}${pad(now.getMonth() + 1)}${pad(now.getDate())}`;
  const stamp = now.toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const ev = (id, t, title, desc) => {
    const m = toMin(t);
    return ['BEGIN:VEVENT', `UID:coach-rappel-${id}@coach-running`, `DTSTAMP:${stamp}`,
      `DTSTART:${day}T${pad(Math.floor(m / 60))}${pad(m % 60)}00`, 'DURATION:PT5M', 'RRULE:FREQ=DAILY',
      `SUMMARY:${title}`, `DESCRIPTION:${esc(desc + (url ? ` : ${url}` : ''))}`, ...(url ? [`URL:${url}`] : []),
      'TRANSP:TRANSPARENT', // n'apparaît pas comme « occupé »
      'BEGIN:VALARM', 'ACTION:DISPLAY', `DESCRIPTION:${title}`, 'TRIGGER:PT0M', 'END:VALARM', 'END:VEVENT'];
  };
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Coach Running//FR', 'CALSCALE:GREGORIAN',
    ...ev('matin', morning, '🏃 Coach Running', 'Ouvre l\'appli pour voir ta journée'),
    ...(toMin(evening) - toMin(morning) > 15 ? ev('soir', evening, '🏃 Coach Running : pas encore fait ?', 'Ouvre l\'appli et coche ta journée') : []),
    'END:VCALENDAR'].join('\r\n');
}

export function downloadIcs(text) {
  const blob = new Blob([text], { type: 'text/calendar' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'coach-running-rappel.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
