// 이름: ios.js / 설명: 아이폰(사파리)에서 앱 대신 해 주는 것들 — 센서, 위치, 사람 찾는 엔진. 웹판에만 들어가요
const WEB_CONFIG = { VERSION: 15, NAME: '1.1.2', APK: 'https://github.com/zoongum/ppang/raw/main/ppang.apk', TURN_MAX: 12 }; // VERSION은 앱과 같아야 같이 할 수 있어요
(() => {
  /* ---------- 방향 센서: 폰이 어떻게 돌아가 있는지(R) 하나로 회전, 기울기, 나침반을 다 구해요 ---------- */
  let R = null, at = 0, turn = '', lean = '', face = '', s = 1, off = null, az0 = null, orb = 0; const D = Math.PI / 180;
  const see = e => { if (e.alpha === null || e.beta === null) return; const [a, b, g] = [e.alpha * D, e.beta * D, e.gamma * D], ca = Math.cos(a), sa = Math.sin(a), cb = Math.cos(b), sb = Math.sin(b), cg = Math.cos(g), sg = Math.sin(g), t = (e.timeStamp || performance.now()) / 1000;
    const N = [ca * cg - sa * sb * sg, -cb * sa, cg * sa * sb + ca * sg, cg * sa + ca * sb * sg, ca * cb, sa * sg - ca * cg * sb, -cb * sg, sb, cb * cg];
    if (Math.abs(N[6]) > .35) s = N[6] > 0 ? 1 : -1; // 가로로 든 쪽
    lean = `${Math.asin(Math.max(-1, Math.min(1, -N[8]))).toFixed(4)},${Math.atan2(-s * N[7], s * N[6]).toFixed(4)}`;
    if (R && t > at && t - at < .2) { const q = (i, j) => R[i] * N[j] + R[i + 3] * N[j + 3] + R[i + 6] * N[j + 6], dt = t - at, wx = (q(2, 1) - q(1, 2)) / 2 / dt, wy = (q(0, 2) - q(2, 0)) / 2 / dt; if (Math.hypot(wx, wy) < WEB_CONFIG.TURN_MAX) turn = `${(s * wx).toFixed(3)},${(-s * wy).toFixed(3)}`; }
    { const az = Math.atan2(N[2], -N[5]), d = az0 === null ? 0 : ((az - az0) % 6.283185 + 9.424778) % 6.283185 - 3.141593; if (Math.abs(d) < 1) orb += d; az0 = az; } // 물건 둘레를 돈 각도
    if (t !== at) { R = N; at = t; }
    const h = e.webkitCompassHeading; if (typeof h === 'number' && h >= 0 && !(e.webkitCompassAccuracy < 0)) { const y = Math.atan2(N[1], N[4]) / D, d = ((h - y) % 360 + 540) % 360 - 180; off = off === null ? d : off + (((d - off) % 360 + 540) % 360 - 180) * .1; }
    if (off !== null) { const x = -N[2] + s * N[0], y = -N[5] + s * N[3]; if (x * x + y * y > .02) face = ((Math.atan2(x, y) / D + off + 720) % 360).toFixed(1); } };
  addEventListener('deviceorientation', see);
  let asked = false; const allow = () => { if (asked) return; asked = true; for (const C of [window.DeviceOrientationEvent, window.DeviceMotionEvent]) if (C && C.requestPermission) C.requestPermission().catch(() => { asked = false; }); };
  addEventListener('click', allow, true);

  /* ---------- 위치: 죽었을 때 레이더에만 ---------- */
  let spot = null, watch = null;
  window.PB = { web: true, version: () => WEB_CONFIG.VERSION, versionName: () => WEB_CONFIG.NAME, vibrate() { }, stop() { }, room() { }, code: () => '-',
    gyro: () => performance.now() / 1000 - at < .3 ? turn : '', tilt: () => lean, orbit: () => orb, north: () => face,
    locStart() { if (watch === null && navigator.geolocation) watch = navigator.geolocation.watchPosition(p => { spot = p; }, () => { }, { enableHighAccuracy: true, maximumAge: 2000 }); }, locStop() { if (watch !== null) navigator.geolocation.clearWatch(watch); watch = spot = null; },
    loc: () => spot ? `${spot.coords.latitude.toFixed(7)},${spot.coords.longitude.toFixed(7)},${Math.round(spot.coords.accuracy)},${Math.max(0, Date.now() - spot.timestamp)}` : '' };

  /* ---------- 사람 찾는 엔진: 앱과 똑같은 엔진(eye.wasm)을 따로 도는 일꾼에서 ---------- */
  const work = () => { let e, o; const buf = {}; const put = b => { const p = e.alloc(b.length); new Uint8Array(e.memory.buffer, p, b.length).set(b); return p; };
    onmessage = async m => { const { id, wasm, model, n, rgb } = m.data; try { let r = null; if (wasm) { e = (await WebAssembly.instantiate(wasm, {})).instance.exports; o = e.alloc(204); } if (model) { const b = new Uint8Array(model); if (!e.open(put(b), b.length, n)) throw Error('model'); } if (rgb) { if (!buf[n]) buf[n] = e.alloc(rgb.length); new Uint8Array(e.memory.buffer, buf[n], rgb.length).set(rgb); e.run(buf[n], o, n); r = new Float32Array(e.memory.buffer, o, 51).slice(); } postMessage({ id, r }); } catch (x) { postMessage({ id, e: String(x) }); } }; };
  const get = async u => { const r = await fetch(u); if (!r.ok) throw Error(u); return r.arrayBuffer(); }, wait = new Map(); let W, no = 0;
  const ask = (m, tr) => new Promise((ok, bad) => { m.id = ++no; wait.set(m.id, [ok, bad]); W.postMessage(m, tr || []); });
  window.EYE = { big: false, async init() { const [a, b] = await Promise.all([get('lib/eye.wasm'), get('lib/pose.nn')]); W = new Worker(URL.createObjectURL(new Blob([`(${work})()`], { type: 'text/javascript' }))); W.onmessage = e => { const f = wait.get(e.data.id); wait.delete(e.data.id); if (f) e.data.e ? f[1](Error(e.data.e)) : f[0](e.data.r); }; W.onerror = e => { for (const f of wait.values()) f[1](Error(e.message || 'worker')); wait.clear(); };
      await ask({ wasm: a, model: b, n: 0 }); await this.run(new Uint8Array(192 * 192 * 3), 0); get('lib/pose2.nn').then(d => ask({ model: d, n: 1 }, [d])).then(() => { this.big = true; }).catch(() => { }); }, // 큰 모델은 뒤에서 천천히 받아요
    run: (rgb, n) => ask({ rgb, n }, [rgb.buffer]) };

  /* ---------- 사파리에 없는 흐리게(filter)를 흉내 내요 ---------- */
  const C = CanvasRenderingContext2D.prototype; if (!('filter' in C)) { const V = new WeakMap(), draw = C.drawImage; Object.defineProperty(C, 'filter', { get() { return V.get(this) || 'none'; }, set(v) { V.set(this, v); } });
    C.drawImage = function (...a) { const r = /blur\(([\d.]+)px/.exec(V.get(this) || ''); if (!r) return draw.apply(this, a); const q = +r[1], i = a.length > 5 ? 5 : 1, A = this.globalAlpha; let k = 0; for (const x of [0, -1, 1]) for (const y of [0, -1, 1]) { this.globalAlpha = A / ++k; const b = [...a]; b[i] += x * q * 1.2; b[i + 1] += y * q * 1.2; draw.apply(this, b); } this.globalAlpha = A; }; }

  /* ---------- 화면: 확대 막기, 안 꺼지게, 안내 ---------- */
  for (const t of ['gesturestart', 'dblclick', 'contextmenu']) document.addEventListener(t, e => e.preventDefault(), { passive: false });
  let lock = null; const awake = async () => { try { if (navigator.wakeLock && !document.hidden && (!lock || lock.released)) lock = await navigator.wakeLock.request('screen'); } catch { } }; addEventListener('click', awake); document.addEventListener('visibilitychange', awake);
  try { if (navigator.audioSession) navigator.audioSession.type = 'playback'; } catch { }
  addEventListener('DOMContentLoaded', () => { const $ = i => document.getElementById(i), U = navigator.userAgent; $('ver').textContent = WEB_CONFIG.NAME;
    const kk = /KAKAOTALK/i.test(U), app = kk || /Instagram|FBAN|FBAV|Line\/|NAVER\(inapp|DaumApps/i.test(U); if (app || !navigator.mediaDevices) { $('inapp').style.display = 'flex'; if (kk) $('openout').onclick = () => { location.href = 'kakaotalk://web/openExternal?url=' + encodeURIComponent(location.href); }; else $('openout').style.display = 'none'; }
    if (/Android/i.test(U)) { $('bup').style.display = ''; $('bup').textContent = '안드로이드 앱 받기'; setTimeout(() => $('bup').onclick = () => { location.href = WEB_CONFIG.APK; }); }
    if (navigator.standalone || matchMedia('(display-mode:standalone)').matches) $('hint').remove(); });
})();
