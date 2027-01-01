/* Marasmo · apuntes que prepara Claude desde una conversación.
 * Llegan en el enlace (#apunte=…) o pegados en ⚙. Se enseñan primero y solo se guardan si se pulsa «Añadir».
 * Nunca modifican ni borran nada de lo que ya hay: únicamente añaden.
 * Formato: { v:1, id:'…', cosas:[ … ] } en base64url (o JSON tal cual). Ver README, «Apuntes de Claude». */
(function () {
  'use strict';
  var MAX = 60;
  var st = function () { return window.MarasmoStore; };
  var str = function (v, max) { return typeof v === 'string' ? v.trim().slice(0, max || 300) : ''; };
  var norm = function (s) { return String(s || '').trim().toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, ''); };
  var clon = function (x) { return JSON.parse(JSON.stringify(x)); };
  function datos(ruta) { var r = st().read(ruta); return r && !r.del && r.d && typeof r.d === 'object' ? clon(r.d) : null; }
  function dos(n) { return (n < 10 ? '0' : '') + n; }
  function hoy() { var d = new Date(); return d.getFullYear() + '-' + dos(d.getMonth() + 1) + '-' + dos(d.getDate()); }
  function esDia(s) {
    var m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(s || ''); if (!m) return false;
    var d = new Date(+m[1], +m[2] - 1, +m[3]);
    return d.getFullYear() === +m[1] && d.getMonth() === +m[2] - 1 && d.getDate() === +m[3];
  }
  function esHora(s) { return /^([01]\d|2[0-3]):[0-5]\d$/.test(s || ''); }
  function diaBonito(s) {
    var p = s.split('-'), op = { weekday: 'long', day: 'numeric', month: 'long' };
    if (+p[0] !== new Date().getFullYear()) op.year = 'numeric';
    return new Date(+p[0], +p[1] - 1, +p[2]).toLocaleDateString('es-ES', op);
  }

  /* ---------- leer ---------- */
  function leer(texto) {
    var t = String(texto || '').trim(), m = /#apunte=([^\s]+)/.exec(t), o;
    if (m) t = m[1];
    try {
      if (/^%7b/i.test(t)) t = decodeURIComponent(t);
      if (t.charAt(0) !== '{') {
        var b = atob(t.replace(/\s+/g, '').replace(/-/g, '+').replace(/_/g, '/'));
        t = new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(b, function (c) { return c.charCodeAt(0); }));
      }
      o = JSON.parse(t);
    } catch (e) { throw new Error('No he podido leer el apunte. Puede que el enlace esté cortado: cópialo entero.'); }
    if (!o || o.v !== 1 || !/^[a-z0-9-]{4,40}$/i.test(o.id || '') || !Array.isArray(o.cosas) || !o.cosas.length) throw new Error('Esto no es un apunte de Marasmo.');
    if (o.cosas.length > MAX) throw new Error('El apunte trae demasiadas cosas (máximo ' + MAX + ').');
    return o;
  }

  /* ---------- a qué corresponde cada nombre en tus datos ---------- */
  // Lo mismo que trae bitacora.html de serie, para cuando aún no hay configuración guardada.
  var CATS = [['libro', 'Libro', ''], ['peli', 'Peli', 'película'], ['musica', 'Música', 'disco'], ['juego', 'Juego', 'videojuego'], ['comic', 'Cómic', 'tebeo'], ['hito', 'Hito', ''], ['medico', 'Médico', ''], ['nota', 'Nota', '']];
  var ESTADOS = [['empezado', 'Empezado', 'empiezo'], ['terminado', 'Terminado', 'termino'], ['abandonado', 'Abandonado', 'abandono, dejo']];
  var JORNADAS = [['completa', 'Completa'], ['media', 'Media'], ['casa', 'Casa']];
  var obj = function (a) { return { id: a[0], nombre: a[1], alias: a[2] || '' }; };
  function buscar(lista, nombre) {
    var k = norm(nombre); if (!k) return null;
    return lista.filter(function (x) { return norm(x.nombre) === k; })[0] ||
      lista.filter(function (x) { return String(x.alias || '').split(',').map(norm).indexOf(k) >= 0; })[0] ||
      lista.filter(function (x) { return norm(x.id) === k; })[0] || null;
  }
  function jornadas() {
    var n = (datos('config/pestanas') || {}).nombres || {};
    return JORNADAS.map(function (j) { var o = obj(j); if (n[o.id]) { o.alias = o.nombre; o.nombre = n[o.id]; } return o; });
  }

  /* Cada tipo devuelve { bloque, donde, titulo, detalle, aviso, esta(), guardar() } o lanza un error con el motivo. */
  var vacio = function (v) { return !String(v || '').trim(); };
  function anadirFila(filas, nueva, estaVacia) {
    // Ocupa la primera línea en blanco, como haría uno a mano; si no hay, va al final.
    var i = filas.findIndex(estaVacia);
    if (i < 0) filas.push(nueva); else filas[i] = nueva;
  }
  var TIPOS = {
    bitacora: function (c, id) {
      var cfg = datos('bitacora/config') || {}, cats = Array.isArray(cfg.cats) && cfg.cats.length ? cfg.cats : CATS.map(obj);
      var estados = Array.isArray(cfg.estados) ? cfg.estados : ESTADOS.map(obj);
      var t = str(c.texto), dia = c.dia === undefined ? hoy() : c.dia, avisos = [];
      if (!t) throw new Error('Falta el texto.');
      if (!esDia(dia)) throw new Error('La fecha no es válida.');
      var cat = buscar(cats, c.categoria), e = buscar(estados, c.estado);
      if (!cat) {
        cat = buscar(cats, 'Nota') || cats[cats.length - 1];
        if (c.categoria) avisos.push('No tienes la categoría «' + str(c.categoria, 40) + '»: irá a «' + cat.nombre + '».');
      }
      if (c.estado && !e) avisos.push('No tienes el estado «' + str(c.estado, 40) + '»: irá sin estado.');
      var ruta = 'bitacora/dias/' + dia;
      var items = function () { var d = datos(ruta); return d && Array.isArray(d.items) ? d.items : []; };
      return {
        bloque: 'bitacora', donde: 'Bitácora · ' + diaBonito(dia), titulo: t, aviso: avisos.join(' '),
        detalle: [cat.nombre, e && e.nombre, str(c.nota, 2000)].filter(Boolean).join(' · '),
        esta: function () { return items().some(function (x) { return x && x.id === id; }); },
        guardar: function () { return [ruta, { items: items().concat([{ id: id, cat: cat.id, t: t, n: str(c.nota, 2000), v: null, st: e ? e.id : '', h: Date.now() }]) }]; }
      };
    },
    agenda: function (c, id) {
      var t = str(c.texto), ruta = 'agenda/' + id;
      if (!t) throw new Error('Falta el texto.');
      if (c.dia && !esDia(c.dia)) throw new Error('La fecha no es válida.');
      if (c.hora && !esHora(c.hora)) throw new Error('La hora no es válida.');
      return {
        bloque: 'trabajo', donde: 'Agenda · ' + (c.dia ? diaBonito(c.dia) : 'sin fecha') + (c.hora ? ', ' + c.hora : ''), titulo: t, aviso: '',
        detalle: [str(c.nota), str(c.quien, 40)].filter(Boolean).join(' · '),
        esta: function () { var r = st().read(ruta); return !!r && !r.del; },
        guardar: function () { return [ruta, { titulo: t, dia: c.dia || '', hora: c.hora || '', nota: str(c.nota), quien: str(c.quien, 40), creada: Date.now() }]; }
      };
    },
    tarea: function (c, id) {
      var t = str(c.texto), j = buscar(jornadas(), c.jornada);
      if (!t) throw new Error('Falta el texto.');
      if (!j) throw new Error('No encuentro la jornada «' + str(c.jornada, 40) + '».');
      if (c.hora && !esHora(c.hora)) throw new Error('La hora no es válida.');
      var ruta = 'tabs/' + j.id;
      var filas = function () { var d = datos(ruta); return d && Array.isArray(d.rows) ? d.rows : []; };
      return {
        bloque: 'trabajo', donde: 'Tareas · ' + j.nombre, titulo: t, aviso: '',
        detalle: [str(c.hora), str(c.tiempo, 60), str(c.enlace, 2000)].filter(Boolean).join(' · '),
        esta: function () { return filas().some(function (x) { return x && x.id === id; }); },
        guardar: function () {
          var f = filas();
          anadirFila(f, { id: id, hecho: false, tarea: t, hora: str(c.hora), tiempo: str(c.tiempo, 60), enlace: str(c.enlace, 2000) },
            function (x) { return x && !x.hecho && vacio(x.tarea) && vacio(x.hora) && vacio(x.tiempo) && vacio(x.enlace); });
          return [ruta, { rows: f }];
        }
      };
    },
    rapida: function (c, id) {
      var t = str(c.texto), ruta = 'config/comun';
      if (!t) throw new Error('Falta el texto.');
      var comun = function () { var d = datos(ruta) || {}; if (!Array.isArray(d.rapidas)) d.rapidas = []; return d; };
      return {
        bloque: 'trabajo', donde: 'Tareas rápidas', titulo: t, detalle: '', aviso: '',
        esta: function () { return comun().rapidas.some(function (x) { return x && x.id === id; }); },
        guardar: function () {
          var d = comun();
          d.notas = d.notas || ''; d.aviso = d.aviso || '';
          anadirFila(d.rapidas, { id: id, texto: t, hecho: false }, function (x) { return x && !x.hecho && vacio(x.texto); });
          return [ruta, d];
        }
      };
    },
    lista: function (c, id) {
      var t = str(c.texto), nombre = str(c.lista, 40), ruta = 'listas/datos';
      if (!t) throw new Error('Falta el texto.');
      if (!nombre) throw new Error('Falta decir en qué lista va.');
      var todo = function () { var d = datos(ruta) || {}; if (!Array.isArray(d.listas)) d.listas = []; return d; };
      var cual = function (d) { return d.listas.filter(function (l) { return l && norm(l.nombre) === norm(nombre); })[0]; };
      var ya = cual(todo());
      return {
        bloque: 'listas', donde: 'Listas · ' + (ya ? ya.nombre : nombre), titulo: t, detalle: str(c.enlace, 2000),
        aviso: ya ? '' : 'No tienes la lista «' + nombre + '»: se creará.',
        esta: function () { var l = cual(todo()); return !!l && (l.items || []).some(function (x) { return x && x.id === id; }); },
        guardar: function () {
          var d = todo(), l = cual(d);
          if (!l) { l = { id: 'l' + id, nombre: nombre, items: [] }; d.listas.push(l); }
          if (!Array.isArray(l.items)) l.items = [];
          anadirFila(l.items, { id: id, texto: t, hecho: false, extra: str(c.enlace, 2000) }, function (x) { return x && !x.hecho && vacio(x.texto) && vacio(x.extra); });
          return [ruta, d];
        }
      };
    }
  };

  function preparar(o) {
    return o.cosas.map(function (c, i) {
      var tipo = c && Object.prototype.hasOwnProperty.call(TIPOS, c.en) ? TIPOS[c.en] : null;
      try {
        if (!tipo) throw new Error('Esta versión de Marasmo no sabe dónde ponerlo.');
        var r = tipo(c, 'c-' + o.id + '-' + i);
        r.repetida = r.esta();
        return r;
      } catch (e) { return { error: e.message, titulo: str(c && c.texto) || 'Sin título', donde: '', detalle: '', aviso: '' }; }
    });
  }
  function aplicar(listas) {
    var n = 0;
    listas.forEach(function (r) {
      if (r.error || r.esta()) return;
      var g = r.guardar(), prev = st().read(g[0]);
      st().write(g[0], { ts: Math.max(Date.now(), (prev && prev.ts ? prev.ts : 0) + 1), d: g[1] });
      // Se escribe desde la propia ventana: hay que avisar a la sincronización.
      try { window.dispatchEvent(new StorageEvent('storage', { key: st().prefix + g[0] })); } catch (e) {}
      n++;
    });
    return n;
  }

  /* ---------- ventana ---------- */
  var dlg = null, abierto = null;
  function el(tag, cls, text) { var e = document.createElement(tag); if (cls) e.className = cls; if (text !== undefined) e.textContent = text; return e; }
  function boton(texto, cls, fn) { var b = el('button', 'btn' + (cls ? ' ' + cls : ''), texto); b.type = 'button'; b.addEventListener('click', fn); return b; }

  function abrir(texto, op) {
    op = op || {};
    var S = window.MarasmoSync || { state: 'off' }, o = null, fallo = '';
    try { o = leer(texto); } catch (e) { fallo = e.message; }
    if (!dlg) {
      dlg = el('dialog'); dlg.id = 'dlg-apunte'; dlg.setAttribute('aria-label', 'Apuntes de Claude');
      dlg.addEventListener('close', function () { clearInterval(abierto && abierto.reloj); abierto = null; });
      document.body.appendChild(dlg);
    }
    clearInterval(abierto && abierto.reloj);
    dlg.textContent = '';
    var caja = el('div', 'dlg'), h = el('h2', '', 'Apuntes de Claude'), x = el('button', 'x', '×');
    x.type = 'button'; x.setAttribute('aria-label', 'Cerrar'); x.addEventListener('click', function () { dlg.close(); });
    h.appendChild(x); caja.appendChild(h); dlg.appendChild(caja);
    if (fallo) {
      caja.appendChild(el('div', 'msg err', fallo));
      if (!dlg.open) dlg.showModal();
      return;
    }

    var yo = abierto = { desde: Date.now(), reloj: 0, hecho: false }, cosas = [], casillas = [], firma = '', quitadas = {};
    var intro = el('p'), ul = el('ul', 'apuntes'), aviso = el('div', 'msg'), pie = el('div', 'btns');
    aviso.setAttribute('role', 'status');
    var si = boton('Añadir', 'primary', anadir), no = boton('Cancelar', '', function () { dlg.close(); });
    pie.appendChild(si); pie.appendChild(no);
    [intro, ul, aviso, pie].forEach(function (e) { caja.appendChild(e); });

    function pintar() {
      cosas = preparar(o);
      var f = JSON.stringify(cosas);
      if (f === firma) return; // la sincronización no ha cambiado nada de lo que se ve
      firma = f; casillas = []; ul.textContent = '';
      cosas.forEach(function (r, i) {
        var li = el('li', r.error || r.repetida ? 'no' : ''), lb = el('label'), c = el('input'), t = el('span');
        c.type = 'checkbox'; c.disabled = !!(r.error || r.repetida); c.checked = !c.disabled && !quitadas[i];
        c.addEventListener('change', function () { quitadas[i] = !c.checked; contar(); });
        t.appendChild(el('b', '', r.titulo));
        if (r.donde) t.appendChild(el('small', '', r.donde));
        if (r.detalle) t.appendChild(el('small', '', r.detalle));
        if (r.error) t.appendChild(el('small', 'mal', 'No se puede añadir: ' + r.error));
        else if (r.repetida) t.appendChild(el('small', '', 'Ya lo tienes añadido.'));
        else if (r.aviso) t.appendChild(el('small', 'ojo', r.aviso));
        lb.appendChild(c); lb.appendChild(t); li.appendChild(lb); ul.appendChild(li); casillas.push(c);
      });
    }
    function elegidas() { return cosas.filter(function (r, i) { return casillas[i] && casillas[i].checked; }); }
    function contar() {
      var n = elegidas().length, quedan = cosas.some(function (r) { return !r.error && !r.repetida; });
      intro.textContent = quedan ? 'Esto es lo que se va a añadir. Quita la marca de lo que no quieras.' : 'No hay nada nuevo que añadir.';
      no.textContent = quedan ? 'Cancelar' : 'Cerrar'; si.hidden = !quedan;
      // Con sincronización, antes hay que tener lo último de los otros dispositivos: se añade sobre eso, no sobre una copia vieja.
      var conectado = !!(S.getConfig && S.getConfig()), t = Date.now() - yo.desde, espera = '', cls = '';
      if (!conectado) espera = 'Este navegador no está conectado a tu Firebase: lo que añadas se quedará solo aquí. Si usas Marasmo en otro sitio, pulsa «Copiar» y pégalo allí en ⚙.';
      else if (S.state === 'signedout') espera = 'Aquí no has iniciado sesión: entra primero en ⚙ o lo que añadas puede chocar con lo de tus otros dispositivos.';
      else if (!S.alDia) espera = t < 8000 ? 'Trayendo lo último de tus otros dispositivos…' : 'No consigo sincronizar. Si lo añades ahora, puede pisar lo que hayas cambiado en otro dispositivo. Mejor inténtalo con conexión.';
      var traba = conectado && !S.alDia && S.state !== 'signedout' && t < 8000;
      si.disabled = !n || traba;
      var forzado = conectado && !S.alDia && !traba;
      si.textContent = (n > 1 ? 'Añadir ' + n + ' cosas' : 'Añadir') + (forzado ? ' de todos modos' : '');
      aviso.className = 'msg' + cls; aviso.textContent = quedan ? espera : '';
      copiar.hidden = conectado || !quedan;
    }
    var copiar = boton('Copiar', '', function () {
      var cod = JSON.stringify(o), ok = function () { copiar.textContent = 'Copiado'; };
      if (navigator.clipboard) navigator.clipboard.writeText(cod).then(ok, function () { copiar.textContent = 'No se ha podido copiar'; });
      else copiar.textContent = 'No se ha podido copiar';
    });
    pie.appendChild(copiar);
    function anadir() {
      if (yo.hecho) return;
      yo.hecho = true; clearInterval(yo.reloj); si.disabled = true;
      // Los bloques ignoran durante 4 s los cambios de fuera si acabas de escribir en ellos; se espera a que pase.
      var falta = op.enMarcha ? Math.max(0, 4300 - (Date.now() - yo.desde)) : 0;
      if (falta) aviso.textContent = 'Añadiendo…';
      casillas.forEach(function (c) { c.disabled = true; });
      setTimeout(function () {
        var el1 = elegidas(), n = 0;
        try { n = aplicar(el1); } catch (e) {
          aviso.className = 'msg err'; aviso.textContent = 'No se ha podido guardar todo: el almacenamiento del navegador está lleno.'; return;
        }
        if (op.alAnadir && el1[0]) op.alAnadir(el1[0].bloque);
        intro.textContent = ''; aviso.className = 'msg good';
        aviso.textContent = n === 1 ? 'Añadido.' : 'Añadidas ' + n + ' cosas.';
        si.hidden = true; copiar.hidden = true; no.textContent = 'Cerrar';
      }, falta);
    }
    pintar(); contar();
    yo.reloj = setInterval(function () { if (!yo.hecho) { pintar(); contar(); } }, 400);
    if (!dlg.open) dlg.showModal();
  }

  window.MarasmoApuntes = { leer: leer, preparar: preparar, aplicar: aplicar, abrir: abrir };
})();
