/* Marasmo · sincronización opcional con Firebase (Auth + Firestore).
 * Solo vive en el shell. Lee y escribe las mismas claves "m:<ruta>" que usan los módulos
 * y las copia en users/<uid>/docs/<ruta codificada>. Gana siempre la escritura más reciente (ts).
 * Si no hay configuración o no hay red, la app sigue funcionando en local. */
(function () {
  'use strict';
  var VER = '10.12.2';
  var BASE = 'https://www.gstatic.com/firebasejs/' + VER + '/';
  var CFG_KEY = 'marasmo:fbconfig';
  // alDia: ya se ha recibido del servidor lo último de los otros dispositivos.
  var S = window.MarasmoSync = { state: 'off', msg: '', email: '', onchange: null, alDia: false };

  var fb = null, uid = null, unsub = null, started = false;
  var queue = {}, timer = null, first = true, remoteTs = {}, ultimaSubida = 0, ultimaBajada = 0;

  function set(state, msg) { S.state = state; S.msg = msg || ''; if (S.onchange) S.onchange(); }
  function store() { return window.MarasmoStore; }

  function friendly(e) {
    var c = (e && (e.code || e.message)) || '';
    var map = {
      'auth/invalid-credential': 'Correo o contraseña incorrectos.',
      'auth/wrong-password': 'Correo o contraseña incorrectos.',
      'auth/user-not-found': 'No hay ninguna cuenta con ese correo. Usa «Crear cuenta».',
      'auth/email-already-in-use': 'Ese correo ya tiene cuenta. Usa «Entrar».',
      'auth/weak-password': 'La contraseña es demasiado corta (mínimo 6 caracteres).',
      'auth/invalid-email': 'El correo no es válido.',
      'auth/operation-not-allowed': 'En Firebase falta activar ese método en Authentication › Sign-in method.',
      'auth/unauthorized-domain': 'En Firebase, Authentication › Settings › Authorized domains, añade el dominio de esta web.',
      'auth/popup-closed-by-user': 'Has cerrado la ventana de Google antes de terminar.',
      'auth/popup-blocked': 'El navegador ha bloqueado la ventana de Google. Usa correo y contraseña.',
      'auth/network-request-failed': 'Sin conexión.',
      'auth/too-many-requests': 'Demasiados intentos. Espera un rato.',
      'permission-denied': 'Firestore ha rechazado la operación. Revisa que las reglas de seguridad estén publicadas.',
      'unavailable': 'Sin conexión con Firebase.'
    };
    return map[c] || (e && e.message) || 'Error desconocido';
  }

  S.getConfig = function () {
    try { return JSON.parse(localStorage.getItem(CFG_KEY) || 'null'); } catch (e) { return null; }
  };
  S.parseConfig = function (text) {
    var m = /\{[\s\S]*\}/.exec(String(text || ''));
    if (!m) throw new Error('No encuentro la configuración. Copia el bloque que empieza por { y termina en }.');
    var t = m[0].replace(/(^|\s)\/\/.*$/gm, '$1').replace(/'/g, '"')
      .replace(/([{,]\s*)([A-Za-z_$][\w$]*)\s*:/g, '$1"$2":').replace(/,\s*}/g, '}');
    var c;
    try { c = JSON.parse(t); } catch (e) { throw new Error('No he podido leer la configuración. Cópiala entera, tal y como la da Firebase.'); }
    if (!c.apiKey || !c.projectId || !c.appId) throw new Error('Faltan datos (apiKey, projectId o appId). Copia el bloque completo.');
    return c;
  };
  S.saveConfig = function (text) {
    var c = S.parseConfig(text);
    localStorage.setItem(CFG_KEY, JSON.stringify(c));
    return c;
  };
  S.clearConfig = function () {
    stop();
    localStorage.removeItem(CFG_KEY);
    fb = null; started = false; S.email = '';
    set('off');
  };

  function load() {
    if (fb) return Promise.resolve(fb);
    var cfg = S.getConfig();
    if (!cfg) return Promise.reject(new Error('Falta la configuración de Firebase.'));
    return Promise.all([import(BASE + 'firebase-app.js'), import(BASE + 'firebase-auth.js'), import(BASE + 'firebase-firestore.js')])
      .then(function (m) {
        var app = m[0].initializeApp(cfg);
        fb = { app: app, Au: m[1], F: m[2], auth: m[1].getAuth(app), db: m[2].getFirestore(app) };
        return fb;
      });
  }

  function stop() {
    if (unsub) { try { unsub(); } catch (e) {} unsub = null; }
    uid = null; queue = {}; clearTimeout(timer); first = true; remoteTs = {}; S.alDia = false;
  }

  function apply(r) {
    if (!r || typeof r.path !== 'string' || typeof r.ts !== 'number') return;
    remoteTs[r.path] = r.ts; ultimaBajada = Date.now();
    var local = store().read(r.path);
    if (!local || r.ts > local.ts) {
      var rec;
      try { rec = r.del ? { ts: r.ts, del: true } : { ts: r.ts, d: JSON.parse(r.d) }; } catch (e) { return; }
      store().write(r.path, rec);
    } else if (local.ts > r.ts) {
      enqueue(r.path);
    }
  }

  function onSnap(snap) {
    snap.docChanges().forEach(function (ch) { if (ch.type !== 'removed') apply(ch.doc.data()); });
    if (first) {
      first = false;
      store().paths().forEach(function (p) {
        var l = store().read(p);
        if (l && (!(p in remoteTs) || l.ts > remoteTs[p])) enqueue(p);
      });
    }
    if (!snap.metadata || !snap.metadata.fromCache) S.alDia = true;
    if (!Object.keys(queue).length) set('ok', 'Sincronizado');
  }

  function enqueue(path) {
    if (!uid) return;
    queue[path] = 1;
    set('syncing', 'Sincronizando…');
    clearTimeout(timer);
    timer = setTimeout(flush, 500);
  }

  function flush() {
    if (!uid || !fb) return;
    var paths = Object.keys(queue); queue = {};
    var F = fb.F, jobs = paths.map(function (p) {
      var rec = store().read(p);
      if (!rec) return Promise.resolve();
      var ref = F.doc(fb.db, 'users', uid, 'docs', encodeURIComponent(p));
      return F.setDoc(ref, { path: p, ts: rec.ts, del: !!rec.del, d: rec.del ? '' : JSON.stringify(rec.d) });
    });
    Promise.all(jobs).then(function () {
      paths.forEach(function (p) { var r = store().read(p); if (r) remoteTs[p] = r.ts; });
      if (paths.length) ultimaSubida = Date.now();
      if (!Object.keys(queue).length) set('ok', 'Sincronizado');
    }, function (e) { set('error', friendly(e)); });
  }

  window.addEventListener('storage', function (e) {
    if (uid && e.key && e.key.indexOf('m:') === 0) enqueue(e.key.slice(2));
  });
  window.addEventListener('online', function () { if (uid) S.syncNow(); });

  function begin(user) {
    stop();
    uid = user.uid;
    S.email = user.email || user.displayName || 'cuenta';
    set('connecting', 'Sincronizando…');
    var F = fb.F;
    unsub = F.onSnapshot(F.collection(fb.db, 'users', uid, 'docs'), onSnap, function (e) { set('error', friendly(e)); });
  }

  S.start = function () {
    if (started) return Promise.resolve();
    if (!S.getConfig()) { set('off'); return Promise.resolve(); }
    started = true;
    set('connecting', 'Conectando…');
    return load().then(function (f) {
      f.Au.onAuthStateChanged(f.auth, function (u) {
        if (u) begin(u);
        else { stop(); S.email = ''; set('signedout', 'Sin iniciar sesión'); }
      });
    }).catch(function (e) { started = false; set('error', friendly(e)); });
  };

  function auth(fn) {
    return S.start().then(load).then(fn).catch(function (e) { set(S.state === 'ok' ? 'ok' : 'signedout', ''); throw new Error(friendly(e)); });
  }
  S.signIn = function (email, pw) { return auth(function (f) { return f.Au.signInWithEmailAndPassword(f.auth, email, pw); }); };
  S.signUp = function (email, pw) { return auth(function (f) { return f.Au.createUserWithEmailAndPassword(f.auth, email, pw); }); };
  S.google = function () { return auth(function (f) { return f.Au.signInWithPopup(f.auth, new f.Au.GoogleAuthProvider()); }); };
  S.signOut = function () { return fb ? fb.Au.signOut(fb.auth) : Promise.resolve(); };
  // Datos para comprobar que dos dispositivos están conectados al mismo sitio.
  S.info = function () {
    var cfg = S.getConfig() || {}, locales = store() ? store().paths().length : 0;
    return { proyecto: cfg.projectId || '', cuenta: uid ? uid.slice(0, 6) : '', nube: Object.keys(remoteTs).length,
      local: locales, subida: ultimaSubida, bajada: ultimaBajada };
  };
  S.syncNow = function () { if (uid) store().paths().forEach(enqueue); };
})();
