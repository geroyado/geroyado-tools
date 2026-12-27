// 資料庫（名刺・FAX・取説・参考資料）共通モジュール
// Firebaseプロジェクト: geroyado-database（資料庫専用。Firestore と Cloud Storage を使用）
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import {
  getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, sendPasswordResetEmail
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import {
  getFirestore, doc, getDoc
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';
import { getStorage } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-storage.js';

const firebaseConfig = {
  apiKey: "AIzaSyD8AB5wv0g-tIdRZk66mgQLqvDKaSumskI",
  authDomain: "geroyado-database.firebaseapp.com",
  projectId: "geroyado-database",
  storageBucket: "geroyado-database.firebasestorage.app",
  messagingSenderId: "921359094594",
  appId: "1:921359094594:web:a46780aaef03253d856edb"
};

// 資料庫専用のプロジェクト。匿名ログインは使わない
export const app = initializeApp(firebaseConfig, 'shiryo');
export const auth = getAuth(app);
export const db = getFirestore(app);
export const storage = getStorage(app);

export const TYPES = {
  meishi:    { label: '名刺',   icon: '📇' },
  fax:       { label: 'FAX',    icon: '📠' },
  torisetsu: { label: '取説',   icon: '📘' },
  sankou:    { label: '参考資料', icon: '📊' },
};

// 種別ごとの入力項目（表示順）
export const FIELDS = {
  meishi: [
    ['company', '会社名'], ['person', '氏名'], ['kana', 'ふりがな'], ['dept', '部署・役職'],
    ['tel', '電話'], ['mobile', '携帯'], ['fax', 'FAX'], ['email', 'メール'],
    ['address', '住所'], ['url', 'URL'],
  ],
  fax: [
    ['company', '発信元'], ['person', '担当者'], ['subject', '件名'], ['tel', '電話'], ['fax', 'FAX'],
  ],
  torisetsu: [
    ['equipment', '機材名'], ['maker', 'メーカー'], ['model', '型番'], ['location', '設置場所'],
    ['vendor', '購入先・保守業者'], ['tel', '問い合わせ電話'],
  ],
  sankou: [
    ['title', '資料名'], ['company', '発行元'], ['meeting', '会議・行事名'],
  ],
};
export const COMMON_FIELDS = [['date', '日付'], ['tags', 'タグ'], ['note', 'メモ'], ['text', '本文（読み取り）']];

export function esc(s) {
  return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}

// 検索用に全角・半角、大文字・小文字、ハイフン類の違いをならす
export function normalize(s) {
  return String(s ?? '')
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[\s\-‐－―ー()（）]/g, '');
}

export function buildSearchText(item) {
  const parts = [];
  for (const [k] of [...(FIELDS[item.type] || []), ...COMMON_FIELDS]) {
    const v = item[k];
    if (Array.isArray(v)) parts.push(v.join(' ')); else if (v) parts.push(v);
  }
  return normalize(parts.join(' '));
}

// メンバー情報（権限）を取得する。登録されていなければ null
export async function getMember(user) {
  if (!user) return null;
  const snap = await getDoc(doc(db, 'shiryo_members', user.uid));
  return snap.exists() ? snap.data() : null;
}

export const canEdit = m => !!m && (m.role === 'editor' || m.role === 'admin');

// ログイン画面の制御。ログインしてメンバー登録済みなら onReady(user, member) を呼ぶ
export function setupLogin({ onReady, requireEditor = false }) {
  const box = document.getElementById('login');
  const main = document.getElementById('main');
  const msg = document.getElementById('login-msg');
  const form = document.getElementById('login-form');

  form.addEventListener('submit', async e => {
    e.preventDefault();
    msg.textContent = 'ログインしています…';
    try {
      await signInWithEmailAndPassword(auth, form.email.value.trim(), form.password.value);
    } catch (err) {
      msg.textContent = 'ログインできませんでした。メールアドレスとパスワードを確認してください。';
    }
  });
  document.getElementById('reset-link')?.addEventListener('click', async e => {
    e.preventDefault();
    const email = form.email.value.trim();
    if (!email) { msg.textContent = '先にメールアドレスを入力してください。'; return; }
    try {
      await sendPasswordResetEmail(auth, email);
      msg.textContent = 'パスワード再設定のメールを送りました。';
    } catch { msg.textContent = '再設定メールを送れませんでした。'; }
  });
  document.querySelectorAll('[data-logout]').forEach(b => b.addEventListener('click', () => {
    // 共用パソコン対策：ログアウト時にこの端末の資料キャッシュも消す
    try {
      Object.keys(localStorage).filter(k => k.startsWith('shiryo_cache_')).forEach(k => localStorage.removeItem(k));
    } catch {}
    signOut(auth);
  }));

  onAuthStateChanged(auth, async user => {
    if (!user || user.isAnonymous) {
      box.hidden = false; main.hidden = true;
      document.querySelectorAll('[data-logout]').forEach(b => b.hidden = true);
      return;
    }
    let member = null;
    try { member = await getMember(user); } catch { member = null; }
    if (!member || (requireEditor && !canEdit(member))) {
      msg.textContent = member ? 'このページを使う権限がありません。' : 'このアカウントは社内資料データベースの利用者として登録されていません。';
      await signOut(auth);
      return;
    }
    msg.textContent = '';
    box.hidden = true; main.hidden = false;
    document.querySelectorAll('[data-user]').forEach(el => el.textContent = member.name || user.email);
    onReady(user, member);
  });
}

export const BASE_CSS = `
  *, *::before, *::after { box-sizing: border-box; margin: 0; padding: 0; }
  :root {
    --bg: #f4f2ed; --bg-card: #ffffff; --bg-secondary: #f0ede8;
    --text-primary: #1a1a1a; --text-secondary: #5a5a5a; --text-tertiary: #8a8a8a;
    --border: rgba(0,0,0,0.12); --border-med: rgba(0,0,0,0.22);
    --radius-md: 8px; --radius-lg: 12px;
    --header-bg: #1a2332; --header-text: #e8ecf0; --accent: #2d5a8e; --danger: #b3261e;
    --font: 'Hiragino Kaku Gothic ProN', 'Hiragino Sans', 'Noto Sans JP', sans-serif;
  }
  @media (prefers-color-scheme: dark) {
    :root {
      --bg: #141414; --bg-card: #1e1e1e; --bg-secondary: #252525;
      --text-primary: #e8e8e8; --text-secondary: #aaaaaa; --text-tertiary: #777777;
      --border: rgba(255,255,255,0.10); --border-med: rgba(255,255,255,0.18); --accent: #6d9bd1;
    }
  }
  body { font-family: var(--font); background: var(--bg); color: var(--text-primary);
         min-height: 100vh; display: flex; flex-direction: column; align-items: center; padding: 24px 16px 48px; }
  .app { width: 100%; max-width: 760px; background: var(--bg-card); border-radius: var(--radius-lg);
         border: 0.5px solid var(--border); overflow: hidden; box-shadow: 0 2px 16px rgba(0,0,0,0.06); }
  .header { background: var(--header-bg); color: var(--header-text); padding: 16px 20px;
            display: flex; align-items: center; gap: 12px; }
  .header h1 { font-size: 15px; font-weight: 500; }
  .header-sub { font-size: 11px; color: #8fa3bb; }
  .header .spacer { flex: 1; }
  .header a, .header button.link { color: #b9c8d8; font-size: 12px; background: none; border: none; cursor: pointer; text-decoration: none; font-family: inherit;
            display: inline-flex; align-items: center; height: 28px; padding: 0 8px; line-height: 1; border-radius: 6px; }
  .header span > a { display: inline-flex; }
  .header a:hover, .header button.link:hover { background: rgba(255,255,255,0.08); }
  .header a, .header button.link { white-space: nowrap; }
  @media (max-width: 560px) { .header { flex-wrap: wrap; } .header > div:first-child { flex: 1 0 100%; } }
  .header a:focus { outline: none; }
  .header a:focus-visible, .header button.link:focus-visible { outline: 2px solid #8fa3bb; outline-offset: 1px; }
  .pad { padding: 20px; }
  label { display: block; font-size: 12px; color: var(--text-secondary); margin: 12px 0 4px; }
  input, select, textarea { width: 100%; font: inherit; font-size: 14px; padding: 9px 10px; border-radius: var(--radius-md);
         border: 0.5px solid var(--border-med); background: var(--bg-card); color: var(--text-primary); }
  textarea { min-height: 72px; resize: vertical; }
  button.btn { font: inherit; font-size: 14px; padding: 9px 16px; border-radius: var(--radius-md); border: none;
         background: var(--accent); color: #fff; cursor: pointer; }
  button.btn.sub { background: var(--bg-secondary); color: var(--text-primary); border: 0.5px solid var(--border-med); }
  button.btn:disabled { opacity: .5; cursor: default; }
  .msg { font-size: 13px; color: var(--text-secondary); margin-top: 12px; min-height: 1em; }
  .muted { color: var(--text-tertiary); font-size: 12px; }
  [hidden] { display: none !important; }
`;

export const LOGIN_HTML = `
  <div id="login" class="pad" hidden>
    <p style="font-size:14px; margin-bottom:4px;">社内資料データベースを見るにはログインしてください。</p>
    <p class="muted">アカウントは管理者が発行します。</p>
    <form id="login-form" autocomplete="on">
      <label for="email">メールアドレス</label>
      <input id="email" name="email" type="email" autocomplete="username" required>
      <label for="password">パスワード</label>
      <input id="password" name="password" type="password" autocomplete="current-password" required>
      <div style="margin-top:16px; display:flex; gap:12px; align-items:center;">
        <button class="btn" type="submit">ログイン</button>
        <a href="#" id="reset-link" class="muted">パスワードを忘れた場合</a>
      </div>
    </form>
    <div id="login-msg" class="msg"></div>
  </div>
`;
