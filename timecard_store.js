// 在宅勤務タイムカード 保存・ログイン（Firebaseプロジェクト geroyado-database を資料庫と共用）
// 打刻(events)と修正(fixes)は追記のみ。時刻はサーバー側で付けるため、端末の時計には影響されない。
import { app as shiryoApp } from './shiryo_common.js';
import { initializeApp } from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-app.js';
import {
  getAuth, signInWithEmailAndPassword, createUserWithEmailAndPassword, signOut, onAuthStateChanged,
  updatePassword, reauthenticateWithCredential, EmailAuthProvider, setPersistence, inMemoryPersistence, deleteUser
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-auth.js';
import {
  getFirestore, doc, getDoc, getDocs, setDoc, addDoc, updateDoc, collection, query, where, onSnapshot, writeBatch, serverTimestamp
} from 'https://www.gstatic.com/firebasejs/10.12.0/firebase-firestore.js';

// 資料庫のログイン状態と混ざらないよう、別名で接続する
const app = initializeApp(shiryoApp.options, 'timecard');
const auth = getAuth(app), db = getFirestore(app);

// 社員番号はメール形式に変換して認証に使う（このアドレスにメールは届かない）
const toEmail = id => id.includes('@') ? id : id.toLowerCase() + '@timecard.geroyado-database.firebaseapp.com';
const staff = emp => doc(db, 'tc_staff', emp);
const sub = (emp, name) => collection(db, 'tc_staff', emp, name);
const by = () => auth.currentUser.uid;
const sign = () => ({ at: serverTimestamp(), by: by() });
const logRow = (batch, emp, text) => batch.set(doc(sub(emp, 'log')), { text, ...sign() });

export const login = (id, pw) => signInWithEmailAndPassword(auth, toEmail(id), pw);
export const logout = () => signOut(auth);
export async function changePassword(cur, next) {
  const u = auth.currentUser;
  await reauthenticateWithCredential(u, EmailAuthProvider.credential(u.email, cur));
  await updatePassword(u, next);
}

// cb(null)＝未ログイン、cb({role:'none'})＝利用者として未登録、cb({role,emp,name})
export function onUser(cb) {
  onAuthStateChanged(auth, async u => {
    if (!u) return cb(null);
    try {
      const m = await getDoc(doc(db, 'tc_members', u.uid));
      if (m.exists() && m.data().active) return cb({ role: 'staff', emp: m.data().emp, name: m.data().name });
      const a = await getDoc(doc(db, 'shiryo_members', u.uid));
      if (a.exists() && a.data().role === 'admin') return cb({ role: 'admin', name: a.data().name || '管理者' });
      cb({ role: 'none' });
    } catch { cb({ role: 'error' }); }
  });
}

export async function staffList() {
  const s = await getDocs(collection(db, 'tc_members')), m = new Map();
  s.docs.forEach(d => { const x = d.data(), o = m.get(x.emp); m.set(x.emp, { emp: x.emp, name: x.name, active: x.active || !!o?.active }); });
  return [...m.values()].sort((a, b) => a.emp.localeCompare(b.emp, 'ja', { numeric: true }));
}

// from（YYYY-MM-DD）以降を読み込み、変更があるたびに cb(raw) を呼ぶ。戻り値で購読を止める
export function watch(emp, from, isAdmin, cb, onErr) {
  const raw = {}, need = ['cfg', 'events', 'fixes', 'notes', 'outs', 'reqs', 'locks', ...(isAdmin ? ['log'] : [])];
  const put = (k, v) => { raw[k] = v; if (need.every(n => raw[n] !== undefined)) cb({ ...raw }); };
  // まだサーバー時刻が確定していない行は、確定してから使う
  const rows = s => s.docs.filter(d => !d.metadata.hasPendingWrites).map(d => {
    const x = d.data(); if (x.at?.toMillis) x.at = x.at.toMillis(); return { id: d.id, ...x };
  });
  const un = [onSnapshot(staff(emp), s => put('cfg', s.data() || {}), onErr)];
  for (const k of need.slice(1)) {
    const c = sub(emp, k), q = ['locks', 'log', 'reqs'].includes(k) ? c : query(c, where('date', '>=', from));
    un.push(onSnapshot(q, { includeMetadataChanges: true }, s => put(k, rows(s)), onErr));
  }
  return () => un.forEach(f => f());
}

export const punch = (emp, date, kind) => addDoc(sub(emp, 'events'), { date, kind, ...sign() });
export const saveNote = (emp, date, n) => setDoc(doc(sub(emp, 'notes'), date), { date, cat: n.cat, memo: n.memo, trip: n.trip, ...sign() });
export const addOut = (emp, date, o) => addDoc(sub(emp, 'outs'), { date, t: o.t, k: o.k, w: o.w, void: false, ...sign() });
export const voidOut = (emp, id) => updateDoc(doc(sub(emp, 'outs'), id), { void: true, voidAt: serverTimestamp(), voidBy: by() });
export const request = (emp, date, v, why, from = '') => addDoc(sub(emp, 'reqs'), { date, v, why, from, status: 'pending', ...sign() });

// 記録を別の日へ移す。すべて一度に書き込み、途中で止まって片方だけ残ることを防ぐ
export function move(emp, { from, to, v, old, note, outs, whyFrom, whyTo, req }) {
  const b = writeBatch(db);
  b.set(doc(sub(emp, 'fixes')), { date: from, v: old, why: whyFrom, req: req || '', ...sign() });
  b.set(doc(sub(emp, 'fixes')), { date: to, v, why: whyTo, req: req || '', ...sign() });
  b.set(doc(sub(emp, 'notes'), to), { date: to, ...note, ...sign() });
  b.set(doc(sub(emp, 'notes'), from), { date: from, cat: [], memo: '', trip: '', ...sign() });
  outs.forEach(o => {
    b.set(doc(sub(emp, 'outs')), { date: to, t: o.t, k: o.k, w: o.w, void: false, firstAt: o.firstAt || o.at, ...sign() });
    b.update(doc(sub(emp, 'outs'), o.id), { void: true, voidAt: serverTimestamp(), voidBy: by() });
  });
  if (req) b.update(doc(sub(emp, 'reqs'), req), { status: 'ok', doneAt: serverTimestamp(), doneBy: by() });
  return b.commit();
}

export function fix(emp, date, v, why, reqId) {
  const b = writeBatch(db);
  b.set(doc(sub(emp, 'fixes')), { date, v, why, req: reqId || '', ...sign() });
  if (reqId) b.update(doc(sub(emp, 'reqs'), reqId), { status: 'ok', doneAt: serverTimestamp(), doneBy: by() });
  return b.commit();
}
// 複数日をまとめて記録する（全部成功するか、全部失敗するか）
export function fixDays(emp, dates, v, why) {
  const b = writeBatch(db);
  dates.forEach(date => b.set(doc(sub(emp, 'fixes')), { date, v, why, req: '', ...sign() }));
  return b.commit();
}
export function requestDays(emp, dates, v, why) {
  const b = writeBatch(db);
  dates.forEach(date => b.set(doc(sub(emp, 'reqs')), { date, v, why, status: 'pending', ...sign() }));
  return b.commit();
}
export const reject = (emp, id) => updateDoc(doc(sub(emp, 'reqs'), id), { status: 'ng', doneAt: serverTimestamp(), doneBy: by() });
// 確定は15日締めの月度ごと（文書名は k2027-01 の形）
export function setLock(emp, month, locked, text) {
  const b = writeBatch(db);
  b.set(doc(sub(emp, 'locks'), 'k' + month), { locked, ...sign() }); logRow(b, emp, text);
  return b.commit();
}
export function saveConfig(emp, patch, text) {
  const b = writeBatch(db);
  b.set(staff(emp), patch, { merge: true }); logRow(b, emp, text);
  return b.commit();
}

// 職員の登録。管理者のログインを保ったまま、別の接続で新しいアカウントを作る
export async function addStaff({ emp, name, pw, start }) {
  const a2 = getAuth(initializeApp(shiryoApp.options, 'timecard-new-' + Date.now()));
  await setPersistence(a2, inMemoryPersistence);
  const { user } = await createUserWithEmailAndPassword(a2, toEmail(emp), pw);
  try {
    const old = await getDoc(staff(emp)), b = writeBatch(db);
    b.set(doc(db, 'tc_members', user.uid), { emp, name, role: 'staff', active: true });
    b.set(staff(emp), old.exists() ? { name } : { name, start, std: 480, flex: '', sp: false, wd: {} }, { merge: true });
    logRow(b, emp, `職員を登録（${name}）`);
    await b.commit();
  } catch (e) { await deleteUser(user).catch(() => {}); throw e; }
  await signOut(a2);
}
export async function setActive(emp, active) {
  const s = await getDocs(query(collection(db, 'tc_members'), where('emp', '==', emp))), b = writeBatch(db);
  s.docs.forEach(d => b.update(d.ref, { active })); logRow(b, emp, active ? '利用を再開' : '利用を停止');
  return b.commit();
}
