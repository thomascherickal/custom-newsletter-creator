/* Custom Newsletter Creator - upcoming issue dates and a calendar file (.ics) for any calendar app. */
window.NL = window.NL || {};
NL.ext = NL.ext || [];

NL.planner = (function () {
  const pad = n => String(n).padStart(2, '0'), iso = d => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  function dates(state, count) {
    const f = state.delivery.frequency, step = { daily: 1, weekly: 7, fortnightly: 14 }[f], start = new Date((state.meta.date || iso(new Date())) + 'T00:00:00');
    if (isNaN(start)) return [];
    const out = [];
    for (let i = 0; i < (f === 'one-off' ? 1 : count); i++) {
      let d;
      if (f === 'monthly') { const last = new Date(start.getFullYear(), start.getMonth() + i + 1, 0).getDate(); d = new Date(start.getFullYear(), start.getMonth() + i, Math.min(start.getDate(), last)); }
      else d = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i * (step || 7));
      const sp = NL.sponsorFor(state, iso(d));
      out.push({ issue: Number(state.meta.issue || 1) + i, date: iso(d), sponsor: sp ? sp.name : '' });
    }
    return out;
  }
  const text = s => String(s).replace(/\\/g, '\\\\').replace(/([;,])/g, '\\$1').replace(/\r?\n/g, '\\n');
  /* Lines over 75 bytes are folded, as the format requires. */
  function fold(line) {
    const out = []; let cur = '', size = 0;
    for (const ch of line) { const b = new TextEncoder().encode(ch).length; if (size + b > 74) { out.push(cur); cur = ' '; size = 1; } cur += ch; size += b; }
    return out.concat(cur).join('\r\n');
  }
  function ics(state, list) {
    const stamp = new Date().toISOString().replace(/[-:]|\.\d+/g, ''), time = (state.delivery.sendAt || '').split('T')[1];
    const L = ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//The Digital Futurist//Custom Newsletter Creator//EN'];
    list.forEach(x => {
      const day = x.date.replace(/-/g, ''), next = new Date(x.date + 'T00:00:00'); next.setDate(next.getDate() + 1);
      L.push('BEGIN:VEVENT', 'UID:' + NL.slug(state.meta.name) + '-' + x.issue + '-' + day + '@custom-newsletter-creator', 'DTSTAMP:' + stamp);
      if (time) L.push('DTSTART:' + day + 'T' + time.replace(':', '').slice(0, 4) + '00', 'DURATION:PT30M');
      else L.push('DTSTART;VALUE=DATE:' + day, 'DTEND;VALUE=DATE:' + iso(next).replace(/-/g, ''));
      L.push('SUMMARY:' + text('Send ' + state.meta.name + ', issue ' + x.issue));
      if (x.sponsor) L.push('DESCRIPTION:' + text('Sponsor: ' + x.sponsor));
      L.push('END:VEVENT');
    });
    return L.concat('END:VCALENDAR').map(fold).join('\r\n') + '\r\n';
  }
  return { dates, ics };
})();

NL.ui = NL.ui || {};
NL.ui.plannerCard = function (state) {
  const list = NL.planner.dates(state, 6);
  return '<section class="card" style="margin-top:16px"><div class="row"><div><h2>Upcoming issues</h2><p class="hint" style="margin:4px 0 0">Worked out from the issue date in stage 1 and the frequency above.</p></div><span class="spacer"></span><button class="btn" data-act="planIcs">Add to my calendar (.ics)</button></div>'
    + '<ul class="items">' + list.map(x => '<li><div><b>Issue ' + NL.esc(x.issue) + '</b><br><small>' + NL.esc(NL.fmtDate(x.date)) + '</small></div>' + (x.sponsor ? '<span class="badge info">' + NL.esc(x.sponsor) + '</span>' : '') + '</li>').join('') + '</ul>'
    + NL.ui.utmFields(state) + '</section>';
};
/* Link tracking: UTM tags on every web link in the issue, so analytics tools show which clicks came from it. */
NL.ui.utmFields = function (state) {
  const u = (state.delivery && state.delivery.utm) || {}, m = state.meta, esc = NL.esc;
  return '<h3 style="margin:14px 0 6px;font-size:16px">Link tracking</h3>'
    + '<label class="check"><input type="checkbox" data-bind="delivery.utm.on" data-type="bool"' + (u.on ? ' checked' : '') + '><span class="small">Add UTM tags to the links in each issue, so Google Analytics, Plausible and similar tools show the clicks it brings. Unsubscribe and web-version links are left as they are.</span></label>'
    + '<div class="fields" style="margin-top:8px"><label class="field"><span>Source</span><input type="text" data-bind="delivery.utm.source" value="' + esc(u.source || 'newsletter') + '"></label>'
    + '<label class="field"><span>Medium</span><input type="text" data-bind="delivery.utm.medium" value="' + esc(u.medium || 'email') + '"></label>'
    + '<label class="field"><span>Campaign (empty means name and issue number)</span><input type="text" data-bind="delivery.utm.campaign" value="' + esc(u.campaign || '') + '" placeholder="' + esc(NL.slug(m.name) + '-issue-' + (m.issue || 1)) + '"></label></div>';
};
NL.ext.push(function (ctx) {
  ctx.A.planIcs = () => ctx.download(NL.slug(ctx.state.meta.name) + '-issues.ics', 'text/calendar', NL.planner.ics(ctx.state, NL.planner.dates(ctx.state, 12)));
});
