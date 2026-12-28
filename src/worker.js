// Ex-Ray API: stores anonymous, opt-in reports in D1. Everything else is served from static assets.
const MAX_BODY = 40000;
const SID = /^[a-z0-9-]{16,40}$/;
const str = (v, n = 40) => (typeof v === 'string' ? v.slice(0, n) : '');
const arr = (v, n = 40, m = 40) => (Array.isArray(v) ? v.slice(0, m).map(x => str(x, n)).filter(Boolean) : []);
const int = (v, a, b) => { v = Math.round(+v); return Number.isFinite(v) ? Math.min(b, Math.max(a, v)) : null; };
const json = (o, s = 200) => new Response(JSON.stringify(o), { status: s, headers: { 'content-type': 'application/json', 'cache-control': 'no-store' } });

function clean(d) {
  const exes = (Array.isArray(d.exes) ? d.exes.slice(0, 60) : []).map(x => ({
    label: str(x.label, 30), y: int(x.y, 1950, 2100), mo: int(x.mo, 0, 11), dur: str(x.dur), met: str(x.met),
    vibe: arr(x.vibe), green: arr(x.green), red: arr(x.red), end: str(x.end), who: str(x.who), part: arr(x.part), feel: str(x.feel)
  }));
  const o = d.out || {};
  return {
    v: int(d.v, 0, 99), app: str(d.app, 12),
    profile: { age: str(d.profile?.age, 10), tone: str(d.profile?.tone, 10) },
    now: { status: str(d.now?.status, 30), happy: str(d.now?.happy, 20), vibe: arr(d.now?.vibe) },
    exes,
    out: { score: int(o.score, 0, 100), grade: str(o.grade, 50), archetype: str(o.archetype, 50), dx: arr(o.dx, 50, 8),
      obscurity: int(o.obscurity, 0, 100), tier: str(o.tier, 30) }
  };
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/report') {
      if (request.method === 'POST') {
        const len = +(request.headers.get('content-length') || 0);
        if (len > MAX_BODY) return json({ ok: false, error: 'too_big' }, 413);
        let d; try { const t = await request.text(); if (t.length > MAX_BODY) return json({ ok: false }, 413); d = JSON.parse(t); } catch { return json({ ok: false, error: 'bad_json' }, 400); }
        const sid = str(d.sid, 40);
        if (!SID.test(sid)) return json({ ok: false, error: 'bad_sid' }, 400);
        const c = clean(d), now = new Date().toISOString(), country = str(request.cf?.country || '', 4);
        await env.DB.prepare(`INSERT INTO reports (sid,created,updated,country,n_exes,score,archetype,top_dx,obscurity,now_status,age,data)
          VALUES (?1,?2,?2,?3,?4,?5,?6,?7,?8,?9,?10,?11)
          ON CONFLICT(sid) DO UPDATE SET updated=?2,country=?3,n_exes=?4,score=?5,archetype=?6,top_dx=?7,obscurity=?8,now_status=?9,age=?10,data=?11`)
          .bind(sid, now, country, c.exes.length, c.out.score, c.out.archetype, c.out.dx[0] || '', c.out.obscurity, c.now.status, c.profile.age, JSON.stringify(c)).run();
        return json({ ok: true });
      }
      if (request.method === 'DELETE') {
        const sid = str(url.searchParams.get('sid'), 40);
        if (!SID.test(sid)) return json({ ok: false }, 400);
        await env.DB.prepare('DELETE FROM reports WHERE sid=?1').bind(sid).run();
        return json({ ok: true });
      }
      return json({ ok: false }, 405);
    }
    return env.ASSETS.fetch(request);
  }
};
