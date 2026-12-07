// Supabase client for the tracker: email + password sign-in, per-user progress, public friends stats.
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
    invalid_credentials: 'Неверная почта или пароль',
    user_already_exists: 'Эта почта уже зарегистрирована, войдите',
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

  const email = e => String(e || '').trim().toLowerCase();

  return {
    user,
    onChange: f => listeners.push(f),
    async nameTaken(name) { return !!await call('/rest/v1/rpc/username_taken', { method: 'POST', body: { name } }); },
    // returns { needsConfirm: true } when the project still requires email confirmation
    async signUp(mail, password, username) {
      if (await this.nameTaken(username)) throw new CloudError('Это имя уже занято', 409, 'username_taken');
      const j = await call('/auth/v1/signup', { method: 'POST', body: { email: email(mail), password, data: { username } } });
      if (j && j.access_token) { setSession(toSession(j)); return {}; }
      return { needsConfirm: true };
    },
    async signIn(mail, password) {
      const j = await call('/auth/v1/token?grant_type=password', { method: 'POST', body: { email: email(mail), password } });
      setSession(toSession(j));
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
