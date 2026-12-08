// Supabase client for the tracker: name + password sign-in (name is mapped to a fake email), per-user progress, public friends stats.
// Plain fetch against the Auth and REST APIs, no SDK. The key below is a publishable key: safe to ship,
// access is limited by row level security (see supabase/schema.sql).
const Cloud = (() => {
  const URL_BASE = 'https://nemovqggnwczzoexlege.supabase.co';
  const KEY = 'sb_publishable_V82bi2fvqABZyLxAvLFNcA_qTgt1sRh';
  const SESSION_KEY = 'gta6-tracker:session';
  let session = null;
  try { session = JSON.parse(localStorage.getItem(SESSION_KEY)); } catch {}
  const listeners = [];

  const MESSAGES = {
    invalid_credentials: 'Неверное имя или пароль',
    user_already_exists: 'Это имя уже занято или пароль неверный',
    email_address_invalid: 'Укажите настоящую почту',
    weak_password: 'Пароль слишком простой, минимум 6 символов',
    email_not_confirmed: 'Почта не подтверждена: в Supabase включено подтверждение почты',
    over_request_rate_limit: 'Слишком много попыток, подождите минуту',
    over_email_send_rate_limit: 'Слишком много писем, попробуйте позже',
    signup_disabled: 'Регистрация закрыта',
    PGRST202: 'База не настроена: выполните supabase/schema.sql в SQL Editor',
    PGRST205: 'База не настроена: выполните supabase/schema.sql в SQL Editor',
    '42P01': 'База не настроена: выполните supabase/schema.sql в SQL Editor',
  };

  function setSession(s) {
    session = s;
    try { s ? localStorage.setItem(SESSION_KEY, JSON.stringify(s)) : localStorage.removeItem(SESSION_KEY); } catch {}
    listeners.forEach(f => f(user()));
  }
  function toSession(j) {
    return { access_token: j.access_token, refresh_token: j.refresh_token, expires_at: j.expires_at || Math.floor(Date.now() / 1000) + (j.expires_in || 3600), user: j.user };
  }
  const user = () => session && session.user ? { id: session.user.id, email: session.user.email, username: (session.user.user_metadata || {}).username || '' } : null;

  class CloudError extends Error {
    constructor(message, status, code) { super(message); this.status = status; this.code = code; }
  }

  async function call(path, { method = 'GET', body, auth = false, headers = {} } = {}) {
    const h = { apikey: KEY, 'Content-Type': 'application/json', ...headers };
    if (auth) h.Authorization = 'Bearer ' + await token();
    let r;
    try { r = await fetch(URL_BASE + path, { method, headers: h, body: body === undefined ? undefined : JSON.stringify(body) }); }
    catch { throw new CloudError('Нет связи с сервером', 0, 'network'); }
    const text = await r.text();
    let j = null; try { j = text ? JSON.parse(text) : null; } catch {}
    if (!r.ok) {
      const code = (j && (j.error_code || j.code)) || '';
      const raw = (j && (j.msg || j.message || j.error_description || j.error)) || r.statusText;
      throw new CloudError(MESSAGES[code] || (r.status === 409 ? 'Это имя уже занято' : raw), r.status, code);
    }
    return j;
  }

  let refreshing = null;
  async function token() {
    if (!session) throw new CloudError('Нужно войти', 401, 'no_session');
    if (session.expires_at - 60 > Date.now() / 1000) return session.access_token;
    refreshing = refreshing || call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: { refresh_token: session.refresh_token } })
      .then(j => { setSession(toSession(j)); })
      .catch(e => { if (e.status === 400 || e.status === 401 || e.status === 403) setSession(null); throw e; })
      .finally(() => { refreshing = null; });
    await refreshing;
    return session.access_token;
  }

  const cleanName = n => String(n || '').trim().replace(/\s+/g, ' ');
  // Supabase wants an email. The name maps to a stable fake address; no mail is ever sent to it.
  async function nameToEmail(name) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(cleanName(name).toLowerCase()));
    const hex = Array.from(new Uint8Array(buf), b => b.toString(16).padStart(2, '0')).join('');
    return 'u' + hex.slice(0, 32) + '@example.com';
  }

  return {
    user,
    onChange: f => listeners.push(f),
    async nameTaken(name) { return !!await call('/rest/v1/rpc/username_taken', { method: 'POST', body: { name } }); },
    // One form for both: sign in, and if the name is free create the account on the spot.
    // Returns { created: true } when a new account was made.
    async enter(name, password) {
      name = cleanName(name);
      const mail = await nameToEmail(name);
      try {
        setSession(toSession(await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: mail, password } })));
        return { created: false };
      } catch (e) {
        if (e.code !== 'invalid_credentials') throw e;
      }
      if (await this.nameTaken(name)) throw new CloudError('Неверный пароль для этого имени', 400, 'invalid_credentials');
      const j = await call('/auth/v1/signup', { method: 'POST', body: { email: mail, password, data: { username: name } } });
      if (!(j && j.access_token)) throw new CloudError('В Supabase включено подтверждение почты: выключите «Confirm email»', 400, 'email_not_confirmed');
      setSession(toSession(j));
      return { created: true };
    },
    async signOut() {
      try { await call('/auth/v1/logout', { method: 'POST', auth: true }); } catch {}
      setSession(null);
    },
    async getProgress() {
      const u = user();
      const rows = await call(`/rest/v1/progress?select=state,updated_at&user_id=eq.${u.id}`, { auth: true });
      return rows && rows[0] || null;
    },
    async saveProgress(state, stats) {
      const u = user(), now = new Date().toISOString();
      const up = { method: 'POST', auth: true, headers: { Prefer: 'resolution=merge-duplicates,return=minimal' } };
      await call('/rest/v1/progress?on_conflict=user_id', { ...up, body: { user_id: u.id, state, updated_at: now } });
      await call('/rest/v1/friends_stats?on_conflict=user_id', { ...up, body: { user_id: u.id, username: u.username, ...stats, updated_at: now } });
      return now;
    },
    async listFriends() {
      return call('/rest/v1/friends_stats?select=user_id,username,found,total,by_cat,updated_at&order=found.desc,username.asc', { auth: true });
    },
    async deleteAccount() {
      await call('/rest/v1/rpc/delete_my_account', { method: 'POST', auth: true, body: {} });
      setSession(null);
    },
  };
})();
