// Export du plan au format iCalendar (.ics) avec rappels, à importer dans Google Agenda / Apple Calendrier.
import { ROUTINES } from './exercises.js';
import { sessionDetail, detailText } from './details.js';

const esc = (s) => String(s).replace(/\\/g, '\\\\').replace(/;/g, '\\;').replace(/,/g, '\\,').replace(/\n/g, '\\n');
const fold = (line) => {
  const out = [];
  while (line.length > 73) { out.push(line.slice(0, 73)); line = ' ' + line.slice(73); }
  out.push(line);
  return out.join('\r\n');
};

export function planToIcs(plan, reminderTime = '07:30', hrMax = null, profile = {}, evening = '19:00') {
  const [hh, mm] = reminderTime.split(':');
  const toMin = (t) => { const [a, b] = String(t || '').split(':').map(Number); return a * 60 + (b || 0); };
  const gap = toMin(evening) - toMin(reminderTime); // 2e alerte le soir, si après celle du matin
  const stamp = new Date().toISOString().replace(/[-:]/g, '').replace(/\.\d+/, '');
  const lines = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//Coach Running//FR', 'CALSCALE:GREGORIAN', 'X-WR-CALNAME:Coach Running'];
  const today = new Date(); today.setHours(0, 0, 0, 0);
  for (const w of plan.weeks) {
    for (const day of w.days) {
      if (day.date < today) continue;
      const s = day.session;
      const routines = day.routines.map((r) => ROUTINES[r]);
      if (s.type === 'rest' && !routines.length) continue;
      const summary = s.type === 'rest'
        ? `Renfo : ${routines.map((r) => r.name).join(' + ')}`
        : `🏃 ${s.title}${s.km ? ` ${s.km} km` : ''}${routines.length ? ' + renfo' : ''}`;
      const desc = [s.desc, detailText(sessionDetail(s, plan.paces, hrMax, profile)), '', ...routines.map((r) => `${r.icon} ${r.name} (${r.duration})`)].join('\n');
      const d = day.ymd.replace(/-/g, '');
      lines.push(
        'BEGIN:VEVENT',
        `UID:coach-${d}@coach-running`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${d}T${hh}${mm}00`,
        `DURATION:PT15M`,
        fold(`SUMMARY:${esc(summary)}`),
        fold(`DESCRIPTION:${esc(desc)}`),
        'BEGIN:VALARM', 'ACTION:DISPLAY', fold(`DESCRIPTION:${esc(summary)}`), 'TRIGGER:PT0M', 'END:VALARM',
        ...(gap > 15 ? ['BEGIN:VALARM', 'ACTION:DISPLAY', 'DESCRIPTION:Pas encore fait ? Même la version courte compte.', `TRIGGER;RELATED=START:PT${gap}M`, 'END:VALARM'] : []),
        'END:VEVENT',
      );
    }
  }
  lines.push('END:VCALENDAR');
  return lines.join('\r\n');
}

export function downloadIcs(text) {
  const blob = new Blob([text], { type: 'text/calendar' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'coach-running.ics';
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
