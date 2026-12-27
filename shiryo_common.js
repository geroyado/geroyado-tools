// 資料庫（名刺・FAX・発注書・取説・参考資料）共通モジュール
// Firebaseプロジェクト: geroyado-database（在宅勤務タイムカードと共用。Firestore と Cloud Storage を使用）
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import {
  getAuth, signInWithEmailAndPassword, signOut, onAuthStateChanged, sendPasswordResetEmail,
  createUserWithEmailAndPassword, updateProfile, sendEmailVerification
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import {
  getFirestore, doc, getDoc, setDoc, serverTimestamp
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
auth.languageCode = 'ja'; // 確認メール・再設定メールを日本語で送る
export const db = getFirestore(app);
export const storage = getStorage(app);

export const TYPES = {
  meishi:    { label: '名刺',   icon: '📇' },
  fax:       { label: 'FAX',    icon: '📠' },
  hacchu:    { label: '発注書', icon: '📝' },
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
  hacchu: [
    ['company', '発注先'], ['subject', '品名・件名'], ['orderNo', '発注番号'], ['person', '担当者'],
    ['tel', '電話'], ['fax', 'FAX'],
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

// 共用パソコン対策：この端末に保存した資料を消す
function clearCache() {
  try {
    Object.keys(localStorage).filter(k => k.startsWith('shiryo_cache_')).forEach(k => localStorage.removeItem(k));
  } catch {}
}

const SIGNUP_ERR = {
  'auth/email-already-in-use': 'このメールアドレスは登録済みです。「ログインに戻る」からログインしてください。',
  'auth/invalid-email': 'メールアドレスの形が正しくありません。',
  'auth/weak-password': 'パスワードが簡単すぎます。別のものにしてください。',
  'auth/admin-restricted-operation': '今は新しい申請を受け付けていません。管理者にお知らせください。',
  'auth/operation-not-allowed': '今は新しい申請を受け付けていません。管理者にお知らせください。',
  'auth/network-request-failed': '通信がつながっていません。',
};
const WAIT = {
  verify: ['メールアドレスの確認がまだです', e => `${e} に届く確認メールを開き、リンクを押してください。そのあと、この画面に戻って「確認しました」を押すと、申請が管理者に届きます。メールが見つからないときは、迷惑メールの中もご覧ください。`, '確認しました'],
  pending: ['承認待ちです', () => '申請は管理者に届いています。承認されると資料を見られるようになります。', '承認されたか確かめる'],
  rejected: ['申請は承認されませんでした', () => 'お心当たりがない場合は、管理者にお問い合わせください。', 'もう一度確かめる'],
  stopped: ['利用が停止されています', () => '再び使う必要がある場合は、管理者にお問い合わせください。', 'もう一度確かめる'],
  error: ['申請の状況を確認できませんでした', () => '通信の状態を確かめて、もう一度お試しください。続く場合は管理者にお知らせください。', 'もう一度確かめる'],
};

// 利用者として登録されていない人の状態を返す。メール確認が済んでいて未申請なら、ここで申請を出す
async function requestState(user) {
  if (!user.emailVerified) await user.reload();
  if (!user.emailVerified) return 'verify';
  const r = doc(db, 'shiryo_requests', user.uid);
  const snap = await getDoc(r);
  if (snap.exists()) return snap.data().status === 'approved' ? 'pending' : snap.data().status;
  await user.getIdToken(true); // メール確認済みの印を、ログイン情報にも反映させる
  await setDoc(r, { name: (user.displayName || user.email).slice(0, 40), email: user.email, status: 'pending', at: serverTimestamp() });
  return 'pending';
}

// ログイン画面の制御。ログインしてメンバー登録済みなら onReady(user, member) を呼ぶ
export function setupLogin({ onReady, requireEditor = false }) {
  const $ = id => document.getElementById(id);
  const box = $('login'), main = $('main'), msg = $('login-msg'), form = $('login-form'), su = $('signup-form');
  let signingUp = false; // 申請の途中（氏名の保存と確認メールの送信が済むまで画面を切り替えない）

  const panel = name => {
    for (const p of ['login-panel', 'signup-panel', 'wait-panel']) $(p).hidden = p !== name;
    box.hidden = false; main.hidden = true;
  };
  const logoutButtons = show => document.querySelectorAll('[data-logout]').forEach(b => b.hidden = !show);

  form.addEventListener('submit', async e => {
    e.preventDefault();
    msg.textContent = 'ログインしています…';
    try {
      await signInWithEmailAndPassword(auth, form.email.value.trim(), form.password.value);
    } catch (err) {
      msg.textContent = 'ログインできませんでした。メールアドレスとパスワードを確認してください。';
    }
  });
  $('reset-link').addEventListener('click', async e => {
    e.preventDefault();
    const email = form.email.value.trim();
    if (!email) { msg.textContent = '先にメールアドレスを入力してください。'; return; }
    try {
      await sendPasswordResetEmail(auth, email);
      msg.textContent = 'パスワード再設定のメールを送りました。';
    } catch { msg.textContent = '再設定メールを送れませんでした。'; }
  });

  // 申請は閲覧ページだけで受け付ける
  $('signup-open-row').hidden = requireEditor;
  $('signup-open').addEventListener('click', () => { msg.textContent = ''; panel('signup-panel'); $('su-name').focus(); });
  $('signup-close').addEventListener('click', e => { e.preventDefault(); msg.textContent = ''; panel('login-panel'); });
  su.addEventListener('submit', async e => {
    e.preventDefault();
    const name = $('su-name').value.trim();
    if (!name) { msg.textContent = '氏名を入力してください。'; return; }
    if ($('su-pw').value !== $('su-pw2').value) { msg.textContent = '2つのパスワードが一致しません。'; return; }
    msg.textContent = '申請しています…'; $('su-go').disabled = true; signingUp = true;
    let user, note = '';
    try {
      ({ user } = await createUserWithEmailAndPassword(auth, $('su-email').value.trim(), $('su-pw').value));
      await updateProfile(user, { displayName: name });
      await sendEmailVerification(user);
    } catch (err) {
      note = SIGNUP_ERR[err.code] || `うまくいきませんでした（${err.code || err.message}）。`;
      if (user) note = '確認メールを送れませんでした。少し待ってから「確認メールを送り直す」を押してください。';
    }
    signingUp = false; $('su-go').disabled = false;
    if (user) { su.reset(); await route(user); }
    msg.textContent = note;
  });

  $('wait-check').addEventListener('click', async () => {
    const b = $('wait-check'); b.disabled = true; msg.textContent = '確かめています…';
    await route(auth.currentUser, true);
    b.disabled = false;
  });
  $('wait-resend').addEventListener('click', async () => {
    try { await sendEmailVerification(auth.currentUser); msg.textContent = '確認メールを送りました。'; }
    catch (err) {
      msg.textContent = err.code === 'auth/too-many-requests' ? '続けて送ることはできません。しばらく待ってからお試しください。' : '確認メールを送れませんでした。';
    }
  });
  document.querySelectorAll('[data-logout]').forEach(b => b.addEventListener('click', () => { clearCache(); msg.textContent = ''; signOut(auth); }));

  async function route(user, again = false) {
    if (!user || user.isAnonymous) { panel('login-panel'); logoutButtons(false); return; }
    let member = null, failed = false;
    try { member = await getMember(user); } catch { failed = true; }
    if (auth.currentUser !== user) return; // 確認中にログアウトした
    if (member && (!requireEditor || canEdit(member))) {
      msg.textContent = '';
      box.hidden = true; main.hidden = false;
      document.querySelectorAll('[data-user]').forEach(el => el.textContent = member.name || user.email);
      onReady(user, member);
      return;
    }
    if (requireEditor) {
      msg.textContent = failed ? '利用者の情報を確認できませんでした。時間をおいてお試しください。'
        : member ? 'このページを使う権限がありません。' : 'このアカウントは社内資料データベースの利用者として登録されていません。';
      panel('login-panel');
      await signOut(auth);
      return;
    }
    let state = 'error';
    if (!failed) {
      clearCache(); // 利用を停止された人の端末に資料を残さない
      try { state = await requestState(user); } catch (e) { console.error(e); }
    }
    if (auth.currentUser !== user) return;
    const same = again && $('wait-title').textContent === (WAIT[state] || WAIT.error)[0];
    const [title, text, button] = WAIT[state] || WAIT.error;
    $('wait-title').textContent = title;
    $('wait-text').textContent = text(user.email);
    $('wait-check').textContent = button;
    $('wait-resend').hidden = state !== 'verify';
    msg.textContent = !same ? '' : state === 'verify' ? 'まだ確認できていません。メールのリンクを押してから、もう一度お試しください。'
      : state === 'pending' ? 'まだ承認されていません。' : '';
    panel('wait-panel'); logoutButtons(true);
  }

  onAuthStateChanged(auth, user => { if (!signingUp) route(user); });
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
    <div id="login-panel">
    <p style="font-size:14px; margin-bottom:4px;">社内資料データベースを見るにはログインしてください。</p>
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
    <div id="signup-open-row" style="margin-top:24px; padding-top:16px; border-top:0.5px solid var(--border);">
      <p class="muted" style="margin-bottom:8px;">初めて使う方は、利用の申請をしてください。管理者が承認すると見られるようになります。</p>
      <button class="btn sub" type="button" id="signup-open">初めての方はこちら</button>
    </div>
    </div>

    <div id="signup-panel" hidden>
      <p style="font-size:14px; margin-bottom:4px;">社内資料データベースの利用申請</p>
      <p class="muted">会社の方だけがお使いいただけます。確認メールを受け取れるメールアドレスを入れてください。</p>
      <form id="signup-form" autocomplete="on">
        <label for="su-name">氏名</label>
        <input id="su-name" name="name" autocomplete="name" maxlength="40" required>
        <label for="su-email">メールアドレス</label>
        <input id="su-email" name="email" type="email" autocomplete="username" required>
        <label for="su-pw">パスワード（8文字以上。ご自分で決めてください）</label>
        <input id="su-pw" name="new-password" type="password" autocomplete="new-password" minlength="8" required>
        <label for="su-pw2">パスワード（確認のためもう一度）</label>
        <input id="su-pw2" name="new-password2" type="password" autocomplete="new-password" minlength="8" required>
        <div style="margin-top:16px; display:flex; gap:12px; align-items:center;">
          <button class="btn" type="submit" id="su-go">申請する</button>
          <a href="#" id="signup-close" class="muted">ログインに戻る</a>
        </div>
      </form>
    </div>

    <div id="wait-panel" hidden>
      <p id="wait-title" style="font-size:15px; font-weight:500; margin-bottom:8px;"></p>
      <p id="wait-text" style="font-size:13px; line-height:1.8;"></p>
      <div style="margin-top:16px; display:flex; gap:10px; flex-wrap:wrap;">
        <button class="btn" type="button" id="wait-check"></button>
        <button class="btn sub" type="button" id="wait-resend">確認メールを送り直す</button>
      </div>
    </div>
    <div id="login-msg" class="msg" role="status"></div>
  </div>
`;
