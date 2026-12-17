/**
 * Rappels « Suivi des œuvres »
 * Tourne toutes les 10 minutes. Pour chaque membre qui a activé les notifications :
 *  - calcule ses heures de prière (sa ville, son degré, ses ajustements, son fuseau) ;
 *  - envoie un rappel uniquement si ce qui est attendu n'est pas fait.
 */
const { onSchedule } = require('firebase-functions/v2/scheduler');
const { logger } = require('firebase-functions');
const admin = require('firebase-admin');

admin.initializeApp();
const db = admin.firestore();

// >>> Remplace par l'adresse GitHub Pages de ton app (avec le / final)
const APP_URL = 'https://TON-PSEUDO.github.io/suivi-des-oeuvres/';

const NP = 604;
const WINDOW_MS = 12 * 60 * 1000; // un rappel part dans les 12 min qui suivent son heure
const PR = [['f', 'Fajr'], ['d', 'Dhuhr'], ['a', 'Asr'], ['m', 'Maghrib'], ['i', 'Isha']];
const METH = { uoif: { f: 12, i: 12 }, fr15: { f: 15, i: 15 }, mwl: { f: 18, i: 17 }, fr18: { f: 18, i: 18 }, eg: { f: 19.5, i: 17.5 }, uq: { f: 18.5, i: 0, im: 90 } };
const MOTIV = [
  "À côté de la difficulté, il y a certes une facilité. (Coran, ash-Sharh 94:5)",
  "Ne désespérez pas de la miséricorde d'Allah. (Coran, az-Zumar 39:53)",
  "Allah n'impose à aucune âme une charge supérieure à sa capacité. (Coran, al-Baqara 2:286)",
  "Les œuvres les plus aimées d'Allah sont les plus régulières, même peu nombreuses. (al-Bukhârî 6464, Muslim 783)",
  "Attache-toi à ce qui t'est utile, demande l'aide d'Allah et ne faiblis pas. (Muslim 2664)",
  "Quiconque place sa confiance en Allah, Il lui suffit. (Coran, at-Talâq 65:3)",
  "Si vous êtes reconnaissants, J'augmenterai Mes bienfaits pour vous. (Coran, Ibrâhîm 14:7)",
  "Appelez-Moi, Je vous répondrai. (Coran, Ghâfir 40:60)",
  "Personne n'a mangé meilleure nourriture que celle gagnée par le travail de ses mains. (al-Bukhârî 2072)",
  "Cherchez secours dans l'endurance et la prière. Allah est avec les endurants. (Coran, al-Baqara 2:153)",
];

/* ---------- dates dans le fuseau de l'utilisateur ---------- */
function parts(date, tz) {
  const p = {};
  for (const x of new Intl.DateTimeFormat('en-US', { timeZone: tz, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit' }).formatToParts(date)) p[x.type] = x.value;
  return p;
}
function localDay(date, tz) { const p = parts(date, tz); return `${p.year}-${p.month}-${p.day}`; }
function tzOffsetH(dstr, tz) { // décalage (heures) de ce fuseau ce jour-là, à midi
  const [y, m, d] = dstr.split('-').map(Number);
  const ref = new Date(Date.UTC(y, m - 1, d, 12));
  const p = parts(ref, tz);
  return (Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute) - ref.getTime()) / 36e5;
}
function addDay(dstr, n) { const [y, m, d] = dstr.split('-').map(Number); const t = new Date(Date.UTC(y, m - 1, d + n)); return t.toISOString().slice(0, 10); }
function localTime(dstr, hour, tz) { const [y, m, d] = dstr.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d, hour) - tzOffsetH(dstr, tz) * 36e5); }
function hm(date, tz) { const p = parts(date, tz); return `${p.hour}:${p.minute}`; }

/* ---------- heures de prière (même calcul que l'app) ---------- */
const D2R = Math.PI / 180, R2D = 180 / Math.PI, dsin = (d) => Math.sin(d * D2R), dcos = (d) => Math.cos(d * D2R), dtan = (d) => Math.tan(d * D2R);
const fixA = (a) => { a -= 360 * Math.floor(a / 360); return a < 0 ? a + 360 : a; }, fixH = (a) => { a -= 24 * Math.floor(a / 24); return a < 0 ? a + 24 : a; };
function julian(y, m, d) { if (m <= 2) { y -= 1; m += 12; } const A = Math.floor(y / 100), B = 2 - A + Math.floor(A / 4); return Math.floor(365.25 * (y + 4716)) + Math.floor(30.6001 * (m + 1)) + d + B - 1524.5; }
function sunPos(jd) { const D = jd - 2451545, g = fixA(357.529 + 0.98560028 * D), q = fixA(280.459 + 0.98564736 * D), L = fixA(q + 1.915 * dsin(g) + 0.02 * dsin(2 * g)), e = 23.439 - 0.00000036 * D, RA = R2D * Math.atan2(dcos(e) * dsin(L), dcos(L)) / 15; return { decl: R2D * Math.asin(dsin(e) * dsin(L)), eqt: q / 15 - fixH(RA) }; }
function times(dstr, P, tz) {
  const [y, mo, da] = dstr.split('-').map(Number), lat = +P.lat, lng = +P.lng, off = tzOffsetH(dstr, tz);
  const M = METH[P.method] || METH.uoif, fa = P.method === 'custom' ? +P.fa || 12 : M.f, ia = P.method === 'custom' ? +P.ia || 12 : M.i, im = P.method === 'custom' ? 0 : (M.im || 0);
  const jd = julian(y, mo, da) - lng / (15 * 24);
  const mid = (t) => fixH(12 - sunPos(jd + t).eqt);
  const ang = (a, t, ccw) => { const dc = sunPos(jd + t).decl, x = (-dsin(a) - dsin(dc) * dsin(lat)) / (dcos(dc) * dcos(lat)); if (Math.abs(x) > 1) return NaN; const T = R2D * Math.acos(x) / 15; return mid(t) + (ccw ? -T : T); };
  const asr = (f, t) => { const dc = sunPos(jd + t).decl; return ang(-R2D * Math.atan(1 / (f + dtan(Math.abs(lat - dc)))), t); };
  let T = { f: 5, s: 6, d: 12, a: 13, m: 18, i: 18 };
  for (let k = 0; k < 2; k++) { const t = (x) => (isNaN(x) ? 12 : x) / 24; T = { f: ang(fa, t(T.f), 1), s: ang(0.833, t(T.s), 1), d: mid(t(T.d)), a: asr(+P.asr === 2 ? 2 : 1, t(T.a)), m: ang(0.833, t(T.m)), i: im ? NaN : ang(ia, t(T.i)) }; }
  const adj = off - lng / 15; for (const k in T) T[k] += adj;
  if (im) T.i = T.m + im / 60;
  const night = fixH(T.s - T.m), pf = fa / 60 * night;
  if (isNaN(T.f) || fixH(T.s - T.f) > pf) T.f = T.s - pf;
  if (!im) { const pi = ia / 60 * night; if (isNaN(T.i) || fixH(T.i - T.m) > pi) T.i = T.m + pi; }
  const o = P.off || {}, out = {};
  for (const k of ['f', 's', 'd', 'a', 'm', 'i']) out[k] = new Date(Date.UTC(y, mo - 1, da) + (Math.round((T[k] - off) * 60) + (parseInt(o[k], 10) || 0)) * 6e4);
  return out;
}

const DEFP = { lat: 48.8566, lng: 2.3522, method: 'uoif', asr: 1, off: {}, n: { adhan: true, quran: true, tah: false, goals: true, motiv: true }, remH: 21, motH: 9 };
const pages = (p, n) => { const e = (p - 1 + n - 1) % NP + 1; return n === 1 ? `la page ${p}` : `les pages ${p} à ${e}`; };

/* ---------- envoi ---------- */
async function send(uid, tokens, title, body) {
  const res = await admin.messaging().sendEachForMulticast({
    tokens,
    notification: { title, body },
    webpush: { notification: { icon: APP_URL + 'icons/icon-192.png', badge: APP_URL + 'icons/icon-192.png' }, fcmOptions: { link: APP_URL } },
  });
  const dead = [];
  res.responses.forEach((r, i) => { const c = r.error && r.error.code; if (c === 'messaging/registration-token-not-registered' || c === 'messaging/invalid-registration-token') dead.push(tokens[i]); });
  if (dead.length) await db.doc(`data/users/${uid}/push`).update({ tokens: admin.firestore.FieldValue.arrayRemove(...dead) });
}

async function forUser(uid, member, now) {
  const pushSnap = await db.doc(`data/users/${uid}/push`).get();
  const push = pushSnap.exists ? pushSnap.data() : {};
  const tokens = push.tokens || [];
  if (!tokens.length) return;
  const prefSnap = await db.doc(`data/users/${uid}/prefs`).get();
  const P = { ...DEFP, ...(prefSnap.exists ? prefSnap.data() : {}) };
  P.n = { ...DEFP.n, ...(P.n || {}) };
  const tz = P.tz || push.tz || 'Europe/Paris';
  const t = localDay(now, tz), T = times(t, P, tz), Ty = times(addDay(t, -1), P, tz);
  const qday = now < T.f ? addDay(t, -1) : t;

  // journal chargé seulement si un rappel est dû
  let logs = null;
  const getLogs = async () => {
    if (!logs) { logs = {}; (await db.collection(`logs/${uid}/d`).get()).forEach((d) => { logs[d.id] = d.data(); }); }
    return logs;
  };
  const qInfo = async () => {
    const L = await getLogs(); let tot = 0;
    for (const k in L) if (L[k] && L[k].qr && L[k].qr.n) tot += L[k].qr.n | 0;
    const n = member.qPages || 2, start = Math.min(NP, Math.max(1, member.qStart | 0 || 1));
    return { n, pos: (start - 1 + tot) % NP + 1 };
  };
  const quranDone = async () => !!((await getLogs())[qday] || {}).qr;

  const ev = [];
  if (P.n.adhan) for (const [k, nm] of PR) ev.push([`ad_${k}`, T[k], async () => [nm, `C'est l'heure de ${nm} (${hm(T[k], tz)}).`]]);
  if (P.n.quran) {
    ev.push(['q_fajr', new Date(T.f.getTime() + 60e3), async () => { if (await quranDone()) return null; const q = await qInfo(); return ['Sobh · ta lecture du jour', `Lis ${pages(q.pos, q.n)} et valide avant le Fajr de demain.`]; }]);
    for (const [k, nm] of [['m', 'Maghrib'], ['i', 'Isha']]) ev.push([`q_${k}`, new Date(T[k].getTime() + 5 * 60e3), async () => { if (await quranDone()) return null; const q = await qInfo(); return [`${nm} · lecture pas encore validée`, `Il te reste ${pages(q.pos, q.n)} à lire, avant le Fajr (${hm(times(addDay(qday, 1), P, tz).f, tz)}).`]; }]);
  }
  if (P.n.tah) ev.push(['tah', new Date(Ty.m.getTime() + (T.f - Ty.m) * 2 / 3), async () => ['Dernier tiers de la nuit', `Le moment de tahajjud et de l'istighfar. Fajr à ${hm(T.f, tz)}.`]]);
  if (P.n.goals) ev.push(['goals', localTime(t, P.remH ?? 21, tz), async () => {
    const L = (await getLogs())[t] || {}, miss = [];
    const ist = L.ist | 0, istT = L.istT || 1000;
    if (ist < istT) miss.push(`istighfar ${ist}/${istT}`);
    const late = PR.filter(([k]) => ((L.sal || {})[k] | 0) !== 2 && T[k] <= now).map(([, n]) => n);
    if (late.length) miss.push(`prières à noter : ${late.join(', ')}`);
    if ((L.sw | 0) < 10) miss.push(`salawat ${L.sw | 0}/10`);
    if (!(await quranDone())) miss.push('lecture du Coran');
    return miss.length ? ['Fais le point sur ta journée', 'Il reste : ' + miss.join(' · ') + '.'] : null;
  }]);
  if (P.n.motiv) ev.push(['motiv', localTime(t, P.motH ?? 9, tz), async () => ['Rappel du jour', MOTIV[Math.floor(Date.parse(t) / 864e5) % MOTIV.length]]]);

  const sent = push.sent && push.sent.d === t ? push.sent : { d: t, k: [] };
  let changed = false;
  for (const [key, at, make] of ev) {
    if (!at || isNaN(at) || sent.k.includes(key)) continue;
    const late = now - at;
    if (late < 0 || late > WINDOW_MS) continue;
    sent.k.push(key); changed = true;
    const msg = await make();
    if (msg) await send(uid, tokens, msg[0], msg[1]);
  }
  if (changed) await db.doc(`data/users/${uid}/push`).set({ sent }, { merge: true });
}

exports.rappels = onSchedule({ schedule: 'every 10 minutes', timeZone: 'Europe/Paris', region: 'europe-west1', memory: '256MiB' }, async () => {
  const now = new Date();
  const members = await db.collection('members').get();
  for (const m of members.docs) {
    try { await forUser(m.id, m.data(), now); } catch (e) { logger.error('rappel', m.id, e); }
  }
});

// exporté pour les tests locaux
exports._times = times;
