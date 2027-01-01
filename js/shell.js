/* Marasmo · shell: barra de bloques, ajustes, copia de seguridad y estado de sincronización. */
(function () {
  'use strict';
  var VERSION = '1.11.0';
  var MODS = [
    { id: 'trabajo', label: 'Trabajo', src: 'trabajo.html', icon: 'M3 8h18v11H3z M8 8V5h8v3 M3 13h18' },
    { id: 'bitacora', label: 'Bitácora', src: 'bitacora.html', icon: 'M6 3h13v18H6z M9 3v18 M12 8h4 M12 12h4' },
    { id: 'familia', label: 'Familia', src: 'familia.html', icon: 'M4 11l8-7 8 7v9H4z M10 20v-6h4v6' },
    { id: 'bebe',    label: 'El pussy que mama',    src: 'bebe.html',    icon: 'M12 3a9 9 0 1 0 0 18 9 9 0 0 0 0-18z M8.5 14a4 4 0 0 0 7 0 M9 9.5h.01 M15 9.5h.01' },
    { id: 'lecturas', label: 'Lecturas', src: 'lecturas.html', icon: 'M4 5.5A2.5 2.5 0 0 1 6.5 3H20v15H6.5A2.5 2.5 0 0 0 4 20.5z M4 20.5A2.5 2.5 0 0 0 6.5 23H20v-5 M8 7h8' },
    { id: 'magia',   label: 'Magia',   src: 'magia.html',   icon: 'M4 20L15 9 M13 7l4 4 M18 3v3 M21 6h-3 M20.5 3.5l-2 2' },
    { id: 'listas',  label: 'Listas',  src: 'listas.html',  icon: 'M10 6h10 M10 12h10 M10 18h10 M4.5 6h.01 M4.5 12h.01 M4.5 18h.01' },
    { id: 'apps',    label: 'Apps',    src: 'apps.html', icon: 'M4 4h6v6H4z M14 4h6v6h-6z M4 14h6v6H4z M14 14h6v6h-6z' }
  ];
  var LS_MOD = 'marasmo:module';
  var $ = function (s) { return document.querySelector(s); };
  var S = window.MarasmoSync;
  var esc = function (s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };
  function lsGet(k) { try { return localStorage.getItem(k); } catch (e) { return null; } }
  function lsSet(k, v) { try { localStorage.setItem(k, v); } catch (e) {} }

  /* ---------- bloques ---------- */
  var current = null;
  function build() {
    $('#mods').innerHTML = MODS.map(function (m) {
      return '<button type="button" role="tab" data-m="' + m.id + '" aria-selected="false" aria-label="' + esc(m.label) + '" title="Doble clic para cambiar el nombre; arrastra (en el móvil, mantén pulsada) para moverla"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="' + m.icon + '"/></svg><span class="nombre">' + esc(m.label) + '</span></button>';
    }).join('');
    $('#views').innerHTML = MODS.map(function (m) { return '<div class="view" data-m="' + m.id + '" hidden></div>'; }).join('');
  }
  function show(id) {
    if (!MODS.some(function (m) { return m.id === id; })) id = MODS[0].id;
    current = id;
    document.body.dataset.m = id;
    lsSet(LS_MOD, id);
    MODS.forEach(function (m) {
      var view = $('.view[data-m="' + m.id + '"]'), on = m.id === id;
      $('#mods [data-m="' + m.id + '"]').setAttribute('aria-selected', String(on));
      view.hidden = !on;
      if (on && !view.firstChild) {
        var f = document.createElement('iframe');
        f.title = labelDe(m.id); f.src = m.src; f.loading = 'eager';
        f.allow = 'camera; microphone; fullscreen; screen-wake-lock; picture-in-picture; autoplay; clipboard-write'; f.allowFullscreen = true;
        f.addEventListener('load', (function (id, fr) { return function () { ponerTitulo(id, fr); }; })(m.id, f));
        view.appendChild(f);
      }
    });
    try { history.replaceState(null, '', '#' + id); } catch (e) {}
  }
  $('#mods').addEventListener('click', function (e) {
    var b = e.target.closest('button'); if (b) show(b.dataset.m);
  });

  /* ---------- orden y nombres de los bloques (se guardan y sincronizan como un dato más) ---------- */
  var prefs = { orden: [], nombres: {} }, docPrefs = null, PREFS = 'marasmo/pestanas';
  function labelDe(id) { var m = MODS.filter(function (x) { return x.id === id; })[0]; return prefs.nombres[id] || (m ? m.label : id); }
  function aplicarPrefs() {
    var nav = $('#mods');
    (prefs.orden || []).forEach(function (id) { var b = nav.querySelector('[data-m="' + id + '"]'); if (b) nav.appendChild(b); });
    MODS.forEach(function (m) {
      var b = nav.querySelector('[data-m="' + m.id + '"]'); if (b) { b.querySelector('.nombre').textContent = labelDe(m.id); b.setAttribute('aria-label', labelDe(m.id)); }
      var f = $('.view[data-m="' + m.id + '"] iframe'); if (f) { f.title = labelDe(m.id); ponerTitulo(m.id, f); }
    });
  }
  // El título grande del bloque sigue al nombre de su pestaña; sin nombre propio, vuelve el original.
  function ponerTitulo(id, f) {
    var h = null;
    try { h = f.contentDocument && f.contentDocument.querySelector('h1'); } catch (e) {}
    if (!h) return;
    if (h.dataset.original === undefined) h.dataset.original = h.innerHTML;
    if (prefs.nombres[id]) h.textContent = prefs.nombres[id]; else h.innerHTML = h.dataset.original;
  }
  function guardarPrefs() {
    if (!docPrefs) return;
    docPrefs.set({ orden: prefs.orden, nombres: prefs.nombres }).then(function () {
      // El shell escribe en su propia ventana: avisa a la sincronización como si viniera de un bloque.
      try { window.dispatchEvent(new StorageEvent('storage', { key: 'm:' + PREFS })); } catch (e) {}
    });
  }
  function iniciarPrefs() {
    var nav = $('#mods');
    MarasmoArrastrar(nav, { item: 'button[role="tab"]', mantener: 350, horizontal: true, alMover: function () {
      prefs.orden = Array.prototype.map.call(nav.querySelectorAll('button[role="tab"]'), function (b) { return b.dataset.m; });
      guardarPrefs();
    } });
    MarasmoRenombrar(nav, {
      item: 'button[role="tab"]',
      id: function (b) { return b.dataset.m; },
      nombre: function (b) { return b.querySelector('.nombre').textContent; },
      activa: function () { return nav.querySelector('[data-m="' + current + '"]'); },
      alCambiar: function (id, v) {
        var n = {}; Object.keys(prefs.nombres).forEach(function (k) { n[k] = prefs.nombres[k]; });
        if (v) n[id] = v.slice(0, 40); else delete n[id];
        prefs.nombres = n; guardarPrefs(); aplicarPrefs();
      }
    });
    window.claude.use('db').then(function (db) {
      if (!db) return;
      docPrefs = db.doc(PREFS);
      docPrefs.onSnapshot(function (s) {
        if (!s.exists) return;
        var d = s.data() || {};
        prefs = { orden: Array.isArray(d.orden) ? d.orden : [], nombres: d.nombres && typeof d.nombres === 'object' ? d.nombres : {} };
        aplicarPrefs();
      });
    });
  }

  /* ---------- ajustes ---------- */
  var dlg = $('#dlg'), flash = { text: '', cls: '' };
  var STATE_TEXT = { off: 'Solo en este dispositivo', connecting: 'Conectando…', syncing: 'Sincronizando…', ok: 'Sincronizado', signedout: 'Sin iniciar sesión', error: 'Error' };

  function dot() { $('#dot').dataset.s = S.state; $('#gear').title = 'Ajustes · ' + (STATE_TEXT[S.state] || ''); }

  function syncSection() {
    var cfg = S.getConfig();
    var pill = '<span class="pill" data-s="' + esc(S.state) + '">' + esc(STATE_TEXT[S.state] || S.state) + '</span>';
    var detail = S.msg && S.state === 'error' ? '<div class="msg err">' + esc(S.msg) + '</div>' : '';
    if (!cfg) {
      return '<section><h3>Sincronizar entre dispositivos ' + pill + '</h3>' +
        '<p>Opcional. Tus datos están ya guardados en este dispositivo. Si quieres verlos también en otro móvil u ordenador, conecta tu propio proyecto de Firebase (gratuito). La guía paso a paso está en el README del repositorio.</p>' +
        '<label for="cfg">Configuración de Firebase</label>' +
        '<textarea id="cfg" placeholder="const firebaseConfig = {&#10;  apiKey: &quot;…&quot;,&#10;  authDomain: &quot;…&quot;,&#10;  projectId: &quot;…&quot;,&#10;  …&#10;};" spellcheck="false"></textarea>' +
        '<div class="btns"><button class="btn primary" data-act="savecfg" type="button">Guardar configuración</button></div></section>';
    }
    var body;
    if (S.state === 'signedout' || S.state === 'connecting' && !S.email) {
      body = '<label for="em">Correo</label><input id="em" type="email" autocomplete="username" inputmode="email">' +
        '<label for="pw">Contraseña</label><input id="pw" type="password" autocomplete="current-password">' +
        '<div class="btns"><button class="btn primary" data-act="signin" type="button">Entrar</button>' +
        '<button class="btn" data-act="signup" type="button">Crear cuenta</button>' +
        '<button class="btn" data-act="google" type="button">Google</button></div>';
    } else if (S.email) {
      var inf = S.info ? S.info() : null, hora = function (t) { return t ? new Date(t).toLocaleTimeString('es-ES', { hour: '2-digit', minute: '2-digit' }) : 'aún no'; };
      body = '<p>Sesión iniciada como <b>' + esc(S.email) + '</b>.</p>' +
        (inf ? '<p class="diag">Proyecto <b>' + esc(inf.proyecto) + '</b> · cuenta <b>' + esc(inf.cuenta) + '</b><br>' +
          'En la nube: <b>' + inf.nube + '</b> datos · en este dispositivo: <b>' + inf.local + '</b><br>' +
          'Última subida: ' + hora(inf.subida) + ' · última bajada: ' + hora(inf.bajada) + '</p>' +
          '<p class="diag">Para que dos dispositivos compartan datos, el proyecto y la cuenta tienen que coincidir.</p>' : '') +
        '<div class="btns"><button class="btn" data-act="syncnow" type="button">Sincronizar ahora</button>' +
        '<button class="btn" data-act="signout" type="button">Cerrar sesión</button></div>';
    } else {
      body = '';
    }
    return '<section><h3>Sincronizar entre dispositivos ' + pill + '</h3>' + detail + body +
      '<div class="btns"><button class="btn danger" data-act="clearcfg" type="button">Quitar la configuración</button></div></section>';
  }

  function renderDlg() {
    dlg.innerHTML = '<div class="dlg"><h2>Ajustes <button class="x" data-act="close" type="button" aria-label="Cerrar">×</button></h2>' +
      '<section style="border:0;padding:0"><h3>Copia de seguridad</h3>' +
      '<p>Descarga todos tus datos en un archivo, o restáuralos desde uno. Importar sobrescribe lo que coincida y no borra nada más.</p>' +
      '<div class="btns"><button class="btn primary" data-act="export" type="button">Descargar copia</button>' +
      '<button class="btn" data-act="import" type="button">Importar copia</button></div></section>' +
      '<section><h3>Apuntes de Claude</h3>' +
      '<p>Pídele a Claude que apunte algo en Marasmo y te dará un enlace. Si al tocarlo se abre en otro navegador, pega aquí el enlace: verás lo que trae antes de añadirlo.</p>' +
      '<label for="apunte">Enlace o texto del apunte</label><textarea id="apunte" class="corto" spellcheck="false"></textarea>' +
      '<div class="btns"><button class="btn" data-act="apunte" type="button">Ver apunte</button></div></section>' +
      syncSection() +
      '<div class="msg ' + flash.cls + '" id="flash" role="status">' + esc(flash.text) + '</div>' +
      '<div class="ver">Marasmo utilitario · versión ' + VERSION + '</div></div>';
  }
  function say(text, cls) { flash = { text: text || '', cls: cls || '' }; var f = $('#flash'); if (f) { f.textContent = flash.text; f.className = 'msg ' + flash.cls; } }
  function openDlg() { flash = { text: '', cls: '' }; renderDlg(); if (!dlg.open) dlg.showModal(); }

  $('#gear').addEventListener('click', openDlg);
  dlg.addEventListener('click', function (e) { if (e.target === dlg) dlg.close(); });

  function download(name, text) {
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([text], { type: 'application/json' }));
    a.download = name; document.body.appendChild(a); a.click();
    setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1000);
  }

  function busy(btn, p) {
    btn.disabled = true;
    return p.then(function (v) { btn.disabled = false; return v; }, function (e) { btn.disabled = false; throw e; });
  }

  dlg.addEventListener('click', function (e) {
    var b = e.target.closest('[data-act]'); if (!b) return;
    var act = b.dataset.act;
    if (act === 'close') return dlg.close();
    if (act === 'export') {
      var data = window.MarasmoStore.exportAll(), n = Object.keys(data.docs).length;
      var d = new Date(), stamp = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      download('marasmo-copia-' + stamp + '.json', JSON.stringify(data));
      return say('Copia descargada (' + n + ' documentos).', 'good');
    }
    if (act === 'import') return $('#file').click();
    if (act === 'apunte') {
      var txt = $('#apunte').value;
      if (!txt.trim()) return say('Pega primero el enlace.', 'err');
      try { window.MarasmoApuntes.leer(txt); } catch (err) { return say(err.message, 'err'); }
      dlg.close(); return verApunte(txt, true);
    }
    if (act === 'savecfg') {
      try { S.saveConfig($('#cfg').value); } catch (err) { return say(err.message, 'err'); }
      say(''); S.start(); renderDlg(); return;
    }
    if (act === 'clearcfg') {
      if (!confirm('¿Quitar la configuración de Firebase de este dispositivo? Tus datos locales se quedan.')) return;
      S.signOut().then(function () { S.clearConfig(); say('Configuración quitada.', 'good'); renderDlg(); });
      return;
    }
    if (act === 'signout') return void S.signOut().then(function () { say('Sesión cerrada.', 'good'); });
    if (act === 'syncnow') { S.syncNow(); return say('Sincronizando…', 'good'); }
    if (act === 'signin' || act === 'signup' || act === 'google') {
      var em = ($('#em') || {}).value, pw = ($('#pw') || {}).value;
      if (act !== 'google' && (!em || !pw)) return say('Escribe el correo y la contraseña.', 'err');
      say('Conectando…');
      var p = act === 'signin' ? S.signIn(em, pw) : act === 'signup' ? S.signUp(em, pw) : S.google();
      busy(b, p).then(function () { say('Listo.', 'good'); }, function (err) { say(err.message, 'err'); });
    }
  });

  $('#file').addEventListener('change', function () {
    var f = this.files && this.files[0]; this.value = '';
    if (!f) return;
    var r = new FileReader();
    r.onload = function () {
      try {
        var obj = JSON.parse(r.result);
        var count = Object.keys(obj.docs || {}).length;
        if (!confirm('Vas a importar ' + count + ' documentos. Lo que coincida con tus datos actuales se sobrescribirá. ¿Continuar?')) return;
        var n = window.MarasmoStore.importAll(obj);
        say('Importados ' + n + ' documentos. Recargando…', 'good');
        setTimeout(function () { location.reload(); }, 700);
      } catch (err) { say(err.message || 'No se pudo leer el archivo.', 'err'); }
    };
    r.readAsText(f);
  });

  S.onchange = function () { dot(); if (dlg.open) { var keep = { em: ($('#em') || {}).value, pw: ($('#pw') || {}).value, cfg: ($('#cfg') || {}).value, ap: ($('#apunte') || {}).value }; renderDlg(); if ($('#em') && keep.em) $('#em').value = keep.em; if ($('#pw') && keep.pw) $('#pw').value = keep.pw; if ($('#cfg') && keep.cfg) $('#cfg').value = keep.cfg; if (keep.ap) $('#apunte').value = keep.ap; } };

  /* ---------- apuntes de Claude: #apunte=… ---------- */
  function verApunte(texto, enMarcha) { window.MarasmoApuntes.abrir(texto, { enMarcha: enMarcha, alAnadir: show }); }
  var esApunte = function (h) { return h.indexOf('#apunte=') === 0; };

  /* ---------- arranque ---------- */
  build();
  iniciarPrefs();
  var h = (location.hash || '').slice(1);
  var traido = esApunte(location.hash) ? location.hash : '';
  show(MODS.some(function (m) { return m.id === h; }) ? h : lsGet(LS_MOD)); // quita también el apunte de la dirección
  window.addEventListener('hashchange', function () {
    if (esApunte(location.hash)) { var t = location.hash; show(current); return verApunte(t, true); }
    var x = location.hash.slice(1); if (x !== current && MODS.some(function (m) { return m.id === x; })) show(x);
  });
  dot();
  S.start();
  if (traido) verApunte(traido, false);

  if ('serviceWorker' in navigator && location.protocol !== 'file:') {
    navigator.serviceWorker.register('sw.js').catch(function () {});
  }
})();
