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


// ---------- encrypted cloud vault: server stores only ciphertext ----------
const VID = /^[a-f0-9]{32}$/, TOK = /^[a-f0-9]{64}$/, B64 = /^[A-Za-z0-9+/=]+$/;
const MAX_VAULT = 400000;
async function sha256hex(t) { const b = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(t)); return [...new Uint8Array(b)].map(x => x.toString(16).padStart(2, '0')).join(''); }
async function vault(request, env, vid) {
  if (!VID.test(vid)) return json({ ok: false, error: 'bad_id' }, 400);
  const token = request.headers.get('x-vault-token') || '';
  if (!TOK.test(token)) return json({ ok: false, error: 'bad_token' }, 401);
  const th = await sha256hex('exray-vault|' + token);
  const row = await env.DB.prepare('SELECT token_hash,iv,data,rev,updated FROM vaults WHERE vid=?1').bind(vid).first();
  if (row && row.token_hash !== th) return json({ ok: false, error: 'forbidden' }, 403);
  const now = new Date().toISOString();
  if (request.method === 'GET') {
    if (!row) return json({ ok: false, error: 'not_found' }, 404);
    return json({ ok: true, iv: row.iv, data: row.data, rev: row.rev, updated: row.updated });
  }
  if (request.method === 'PUT') {
    const t = await request.text();
    if (t.length > MAX_VAULT) return json({ ok: false, error: 'too_big' }, 413);
    let d; try { d = JSON.parse(t); } catch { return json({ ok: false, error: 'bad_json' }, 400); }
    if (typeof d.iv !== 'string' || typeof d.data !== 'string' || !B64.test(d.iv) || !B64.test(d.data) || d.iv.length > 40) return json({ ok: false, error: 'bad_body' }, 400);
    if (!row) {
      await env.DB.prepare('INSERT INTO vaults (vid,token_hash,iv,data,rev,created,updated) VALUES (?1,?2,?3,?4,1,?5,?5)').bind(vid, th, d.iv, d.data, now).run();
      return json({ ok: true, rev: 1, updated: now });
    }
    const rev = row.rev + 1;
    await env.DB.prepare('UPDATE vaults SET iv=?2,data=?3,rev=?4,updated=?5 WHERE vid=?1').bind(vid, d.iv, d.data, rev, now).run();
    return json({ ok: true, rev, updated: now });
  }
  if (request.method === 'DELETE') {
    if (row) await env.DB.prepare('DELETE FROM vaults WHERE vid=?1').bind(vid).run();
    return json({ ok: true });
  }
  return json({ ok: false }, 405);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const vm = url.pathname.match(/^\/api\/vault\/([^/]+)$/);
    if (vm) return vault(request, env, vm[1]);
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
      return json({ ok: false }, 405);
    }
    return env.ASSETS.fetch(request);
  }
};
