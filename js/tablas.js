/* Marasmo · «Pestaña default»: tablas que crea el usuario en cualquier bloque.
 * Cada bloque llama a MarasmoTablas({ ... }) y engancha estas piezas:
 *   bloque     nombre del bloque; las tablas viven en "tablas-<bloque>/<id>" y el orden en "tablas-orden/<bloque>"
 *   barra      barra de pestañas del bloque; idNativa(b) da el id de una pestaña suya
 *   clase      clase de los botones de pestaña del bloque (si la tiene); icono: true si la barra lleva iconos
 *   boton      dónde va el botón «Pestaña default»
 *   nativo     selectores de lo que se esconde mientras hay una tabla abierta
 *   despuesDe  elemento tras el que se coloca la tabla
 *   alCerrar() vuelve a marcar la pestaña del bloque; alCambiar() avisa de que hay más o menos tablas
 * El bloque llama a T.pintar() cada vez que repinta su barra, y a T.iniciar() al terminar de montarse.
 * T.arrastrar(op) y T.renombrar(op) envuelven las opciones de MarasmoArrastrar y MarasmoRenombrar. */
var MarasmoTablas = (function () {
  'use strict';
  var MAX = 6, FILAS = 5, COLS = 3;
  var CSS = [
    '.mt,.mt-boton,.mt-aviso,.mt-tabs{--t-ink:var(--ink);--t-muted:var(--muted,var(--ink-60,var(--soft)));--t-line:var(--line,var(--ink-12,var(--plano)));',
    '--t-fondo:var(--surface,var(--paper-2,var(--bg)));--t-base:var(--bg,var(--paper,var(--ground)));--t-acento:var(--accent,var(--azul,var(--ink)));--t-sobre:var(--accent-ink,var(--on-accent,var(--paper,var(--bg))))}',
    '.mt-abierta .mt-nativo{display:none!important}',
    '.mt [hidden],.mt-boton[hidden],.mt-tabs[hidden]{display:none!important}',
    '.mt,.mt *,.mt-boton,.mt-aviso{box-sizing:border-box}',
    '.mt-boton{flex:none;appearance:none;font:inherit;font-size:14px;font-weight:600;line-height:1.2;letter-spacing:0;color:var(--t-acento);background:none;border:1px dashed var(--t-acento);border-radius:999px;padding:8px 14px;cursor:pointer;white-space:nowrap;min-height:0}',
    '.mt-boton::before{content:"+ "}',
    '.mt-boton:hover{background:var(--t-fondo)}',
    '.mt-boton:focus-visible,.mt button:focus-visible{outline:2px solid var(--t-acento);outline-offset:2px}',
    '.mt{display:flex;flex-direction:column;gap:12px;color:var(--t-ink);font-size:16px;line-height:1.4;min-width:0}',
    '.mt-cab{display:flex;align-items:center;justify-content:flex-end}',
    '.mt button.mt-txt{appearance:none;font:inherit;font-size:14.5px;font-weight:600;color:var(--t-acento);background:none;border:0;border-radius:6px;padding:8px 4px;min-height:0;cursor:pointer}',
    '.mt-ajustes{display:grid;gap:14px;background:var(--t-fondo);border:1px solid var(--t-line);border-radius:10px;padding:14px}',
    '.mt-op{display:flex;flex-wrap:wrap;align-items:center;gap:8px 14px}',
    '.mt-op>.mt-rot{flex:0 0 8.5em;font-size:14.5px;font-weight:600;color:var(--t-ink);letter-spacing:0;text-transform:none;margin:0}',
    '.mt input.mt-nombre{flex:1 1 180px;width:auto;min-width:0;font:inherit;font-size:16px;color:var(--t-ink);background:var(--t-base);border:1px solid var(--t-line);border-radius:6px;padding:9px 10px;margin:0;min-height:0}',
    '.mt input.mt-nombre:focus,.mt textarea.mt-apuntes:focus{outline:2px solid var(--t-acento);outline-offset:0}',
    '.mt-grupo{display:inline-flex;align-items:center;border:1px solid var(--t-line);border-radius:8px;overflow:hidden;background:var(--t-base)}',
    '.mt-grupo button{appearance:none;font:inherit;font-size:14.5px;font-weight:600;color:var(--t-muted);background:none;border:0;border-radius:0;padding:9px 13px;min-height:0;cursor:pointer}',
    '.mt-grupo button+button{border-left:1px solid var(--t-line)}',
    '.mt-grupo button[aria-pressed="true"]{background:var(--t-acento);color:var(--t-sobre)}',
    '.mt-grupo button:focus-visible{outline-offset:-3px}',
    '.mt-grupo button:disabled{opacity:.35;cursor:default}',
    '.mt-grupo output{min-width:2.4em;text-align:center;font-weight:700}',
    '.mt button.mt-borrar{appearance:none;justify-self:start;font:inherit;font-size:14.5px;font-weight:600;color:var(--t-muted);background:none;border:1px solid var(--t-line);border-radius:8px;padding:9px 13px;min-height:0;cursor:pointer}',
    '.mt button.mt-borrar.seguro{background:#b3261e;border-color:#b3261e;color:#fff}',
    '.mt-marco{overflow-x:auto;-webkit-overflow-scrolling:touch}',
    '.mt-fila{display:grid;align-items:start;gap:0 5px;border-bottom:1px solid var(--t-line)}',
    '.mt-fila.mt-titulos{border-bottom-width:2px;align-items:end}',
    '.mt textarea.mt-celda{display:block;width:100%;min-width:0;min-height:44px;height:44px;margin:0;resize:none;overflow:hidden;field-sizing:content;font:inherit;font-size:16px;line-height:1.35;color:var(--t-ink);background:none;border:0;border-radius:0;box-shadow:none;outline:none;padding:11px 3px;overflow-wrap:anywhere}',
    '@supports (field-sizing:content){.mt textarea.mt-celda{height:auto}}',
    '.mt textarea.mt-celda::placeholder{color:var(--t-muted);opacity:.65}',
    '.mt textarea.mt-celda:focus{box-shadow:inset 0 -2px 0 var(--t-acento)}',
    '.mt-titulos textarea.mt-celda{font-size:15px;font-weight:700}',
    '.mt .asa{width:26px;height:44px;padding:0;min-height:0;border:0;background:none;color:var(--t-muted);display:inline-grid;place-items:center;cursor:grab;touch-action:none;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}',
    '.mt button.mt-punto{appearance:none;width:28px;height:44px;min-height:0;padding:0;background:none;border:0;display:grid;place-items:center;cursor:pointer;border-radius:6px}',
    '.mt-punto::before{content:"";box-sizing:border-box;width:18px;height:18px;border-radius:50%;border:2px solid var(--t-muted);transition:background-color .12s,border-color .12s}',
    '.mt-punto[aria-pressed="true"]::before{background:var(--t-acento);border-color:var(--t-acento)}',
    '.mt button.mt-x{appearance:none;width:26px;height:44px;min-height:0;padding:0;background:none;border:0;border-radius:6px;font:inherit;font-size:20px;line-height:1;color:var(--t-muted);cursor:pointer}',
    '.mt button.mt-x:hover{color:var(--t-ink)}',
    '.mt-fila.arrastrando{position:relative;z-index:2;background:var(--t-fondo);outline:2px dashed var(--t-acento);outline-offset:-2px;border-radius:6px}',
    '.mt .ordenando,.mt .ordenando *{cursor:grabbing!important;user-select:none;-webkit-user-select:none}',
    '.mt button.mt-mas{align-self:flex-start}',
    '.mt textarea.mt-apuntes{display:block;width:100%;min-height:130px;margin:0;resize:vertical;font:inherit;font-size:16px;line-height:1.5;color:var(--t-ink);background:var(--t-fondo);border:1px solid var(--t-line);border-radius:10px;padding:12px}',
    '.mt-aviso{position:fixed;left:50%;bottom:calc(24px + var(--mt-bajo,0px) + env(safe-area-inset-bottom,0px));transform:translateX(-50%);z-index:60;display:flex;align-items:center;gap:14px;width:max-content;max-width:calc(100% - 32px);background:var(--t-ink);color:var(--t-base);border-radius:9px;padding:11px 15px;font-size:15px}',
    '.mt-aviso[hidden]{display:none!important}',
    '.mt-aviso button{appearance:none;font:inherit;font-weight:700;color:inherit;background:none;border:0;padding:0;min-height:0;text-decoration:underline;text-underline-offset:3px;cursor:pointer}',
    '.mt-tabs{display:flex;gap:4px;overflow-x:auto;scrollbar-width:none;border-bottom:1px solid var(--t-line)}',
    '.mt-tabs button[role="tab"]{flex:none;white-space:nowrap;font:inherit;font-weight:600;color:var(--t-muted);background:none;border:0;border-bottom:3px solid transparent;padding:10px 14px;cursor:pointer;user-select:none;-webkit-user-select:none;-webkit-touch-callout:none}',
    '.mt-tabs button[role="tab"][aria-selected="true"]{color:var(--t-ink);border-bottom-color:var(--t-ink)}',
    '.mt-tabs .pestana-edit{flex:none;align-self:center;font:inherit;font-weight:600;color:var(--t-ink);background:var(--t-base);border:2px solid var(--t-ink);padding:5px 8px}',
    '@media (prefers-reduced-motion:reduce){.mt-punto::before{transition:none}}'
  ].join('\n');
  var ICONO = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h16v14H4z M4 10h16 M10 10v9 M15 10v9"/></svg>';

  function uid() { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); }
  function str(v, n) { return typeof v === 'string' ? (n ? v.slice(0, n) : v) : ''; }
  function fila() { return { id: uid(), c: [], m: false }; }
  function nuevaTabla(nombre) {
    var f = []; for (var i = 0; i < FILAS; i++) f.push(fila());
    return { id: uid(), nombre: nombre, creada: Date.now(), n: COLS, titulos: [], filas: f, punto: 'uno', apuntes: true, notas: '' };
  }
  // Las columnas ocultas conservan lo escrito: se guardan siempre todas y solo se enseñan las n primeras.
  function limpiar(id, d) {
    d = d || {};
    var t = {
      id: id, nombre: str(d.nombre, 40) || 'Pestaña', creada: +d.creada || 0,
      n: Math.min(MAX, Math.max(1, parseInt(d.n, 10) || COLS)),
      titulos: (Array.isArray(d.titulos) ? d.titulos : []).slice(0, MAX).map(function (x) { return str(x, 60); }),
      filas: (Array.isArray(d.filas) ? d.filas : []).map(function (f) {
        return { id: String((f && f.id) || uid()), c: (f && Array.isArray(f.c) ? f.c : []).slice(0, MAX).map(function (x) { return str(x); }), m: !!(f && f.m) };
      }),
      punto: ['no', 'uno', 'varios'].indexOf(d.punto) >= 0 ? d.punto : 'uno',
      apuntes: d.apuntes !== false, notas: str(d.notas)
    };
    if (t.punto === 'uno') unSoloPunto(t);
    return t;
  }
  function unSoloPunto(t) { var ya = false; t.filas.forEach(function (f) { if (f.m && ya) f.m = false; if (f.m) ya = true; }); }
  function el(tag, cls, txt) { var e = document.createElement(tag); if (cls) e.className = cls; if (txt !== undefined) e.textContent = txt; if (tag === 'button') e.type = 'button'; return e; }

  return function (op) {
    var tablas = [], orden = [], abierta = '', db = null, editada = {}, listo = false;
    var col = 'tablas-' + op.bloque, docOrden = 'tablas-orden/' + op.bloque;
    var barra = op.barra, ajustes = false, relojBorrar = null, relojAviso = null, toque = { t: 0, x: 0, y: 0 };

    if (!document.getElementById('mt-css')) { var s = el('style'); s.id = 'mt-css'; s.textContent = CSS; document.head.appendChild(s); }
    var panel = el('section', 'mt'); panel.hidden = true; panel.id = 'mt-panel'; panel.setAttribute('role', 'tabpanel');
    var aviso = el('div', 'mt-aviso'); aviso.hidden = true; aviso.setAttribute('role', 'status');
    var boton = el('button', 'mt-boton', 'Pestaña default');
    boton.title = 'Crea una pestaña nueva con una tabla de cinco líneas y tres columnas';

    function tabla(id) { return tablas.filter(function (t) { return t.id === id; })[0] || null; }
    function clave(b) { return b.dataset.mt ? 'mt:' + b.dataset.mt : String(op.idNativa(b)); }
    function pestanas() { return Array.prototype.slice.call(barra.querySelectorAll('[role="tab"]')); }
    function guardar(t) { editada[t.id] = Date.now(); if (db) db.doc(col + '/' + t.id).set(t).catch(function () { avisar('No se ha podido guardar.'); }); }
    function avisar(txt, deshacer) {
      aviso.textContent = ''; aviso.appendChild(el('span', '', txt));
      if (deshacer) { var b = el('button', '', 'Deshacer'); b.onclick = function () { aviso.hidden = true; deshacer(); }; aviso.appendChild(b); }
      aviso.hidden = false; clearTimeout(relojAviso); relojAviso = setTimeout(function () { aviso.hidden = true; }, 7000);
    }

    /* ---------- pestañas ---------- */
    function pintar() {
      if (!barra || barra.querySelector('.pestana-edit, .arrastrando')) return;
      pestanas().forEach(function (b) { if (b.dataset.mt) b.remove(); });
      var pos = function (t) { var i = orden.indexOf('mt:' + t.id); return i < 0 ? 1e6 : i; };
      tablas.slice().sort(function (a, b) { return pos(a) - pos(b) || a.creada - b.creada; }).forEach(function (t) {
        var b = el('button', op.clase || ''); b.id = 'mt-tab-' + t.id; b.dataset.mt = t.id;
        b.setAttribute('role', 'tab'); b.setAttribute('aria-controls', 'mt-panel');
        if (op.icono) { b.innerHTML = ICONO; b.appendChild(document.createTextNode(t.nombre)); }
        else { b.textContent = t.nombre; b.title = 'Doble clic para cambiar el nombre; arrastra (en el móvil, mantén pulsada) para moverla'; }
        b.addEventListener('click', function (e) { if (abierta !== t.id) { toque = { t: Date.now(), x: e.clientX, y: e.clientY }; abrir(t.id); } });
        // Se coloca detrás de la pestaña que la precedía la última vez que se ordenaron.
        var i = orden.indexOf('mt:' + t.id), hechas = pestanas(), antes = null;
        if (i < 0) { barra.appendChild(b); return; }
        for (var k = i - 1; k >= 0 && !antes; k--) antes = hechas.filter(function (x) { return clave(x) === orden[k]; })[0] || null;
        if (antes) antes.after(b); else barra.insertBefore(b, hechas[0] || null);
      });
      marcar();
    }
    function marcar() {
      pestanas().forEach(function (b) {
        if (b.dataset.mt) b.setAttribute('aria-selected', String(b.dataset.mt === abierta));
        else if (abierta) b.setAttribute('aria-selected', 'false');
      });
    }
    function guardarOrden() { orden = pestanas().map(clave); if (db) db.doc(docOrden).set({ orden: orden }).catch(function () {}); }
    function abrir(id) {
      abierta = id; ajustes = false; document.body.classList.add('mt-abierta'); panel.hidden = false;
      marcar(); pintarPanel();
      // Con espera: si la barra se moviera entre los dos toques de un doble clic, el segundo caería en otra pestaña.
      setTimeout(function () {
        var b = document.getElementById('mt-tab-' + id); if (!b || b.hidden || abierta !== id || !b.scrollIntoView) return;
        b.scrollIntoView({ block: 'nearest', inline: 'nearest' });
      }, 500);
    }
    function cerrar() {
      if (!abierta) return;
      abierta = ''; document.body.classList.remove('mt-abierta'); panel.hidden = true; panel.textContent = '';
      if (op.alCerrar) op.alCerrar(); pintar();
    }
    function renombrar(id, v) {
      var t = tabla(id); if (!t || !v) { pintar(); return; }
      t.nombre = v.slice(0, 40); guardar(t); pintar();
      var n = panel.querySelector('.mt-nombre'); if (n && abierta === id && n !== document.activeElement) n.value = t.nombre;
    }
    function cambio() { if (op.alCambiar) op.alCambiar(); }
    function crear() {
      var n = tablas.length + 1, nombre = 'Pestaña ' + n;
      while (tablas.some(function (t) { return t.nombre === nombre; })) nombre = 'Pestaña ' + (++n);
      var t = nuevaTabla(nombre); tablas.push(t); guardar(t); cambio(); pintar(); abrir(t.id);
      // Pide el nombre directamente: en la propia pestaña o, si la barra es de iconos, en los ajustes.
      setTimeout(function () {
        barra.scrollLeft = barra.scrollWidth;
        if (barra.__renombrar) { barra.__renombrar.editar(document.getElementById('mt-tab-' + t.id)); return; }
        ajustes = true; pintarPanel(); var i = panel.querySelector('.mt-nombre'); i.focus(); i.select();
      }, 0);
    }

    /* ---------- tabla ---------- */
    function crecer(ta) { if (window.CSS && CSS.supports && CSS.supports('field-sizing', 'content')) return; ta.style.height = 'auto'; ta.style.height = Math.max(44, ta.scrollHeight) + 'px'; }
    function celda(id, valor, etiqueta, alEscribir) {
      var ta = el('textarea', 'mt-celda'); ta.rows = 1; ta.id = id; ta.value = valor || ''; ta.setAttribute('aria-label', etiqueta);
      ta.addEventListener('input', function () { alEscribir(ta.value); crecer(ta); });
      return ta;
    }
    function rejilla(t) { return (t.punto === 'no' ? '' : '28px ') + '26px repeat(' + t.n + ', minmax(78px, 1fr)) 26px'; }
    function titulo(t, k) { return (t.titulos[k] || '').trim(); }

    function pintarPanel() {
      var t = tabla(abierta); if (!t) return;
      var f = document.activeElement, fid = f && panel.contains(f) ? f.id : '', a = null, z = null, izq = 0;
      try { if (fid) { a = f.selectionStart; z = f.selectionEnd; } } catch (e) {}
      var viejo = panel.querySelector('.mt-marco'); if (viejo) izq = viejo.scrollLeft;
      panel.textContent = ''; panel.setAttribute('aria-labelledby', 'mt-tab-' + t.id);

      var cab = el('div', 'mt-cab'), aj = el('button', 'mt-txt', ajustes ? 'Cerrar ajustes' : 'Ajustes de la pestaña');
      aj.id = 'mt-aj'; aj.setAttribute('aria-expanded', String(ajustes));
      aj.onclick = function () { ajustes = !ajustes; pintarPanel(); };
      cab.appendChild(aj); panel.appendChild(cab);
      if (ajustes) panel.appendChild(pintarAjustes(t));

      var marco = el('div', 'mt-marco'), cols = rejilla(t);
      var tit = el('div', 'mt-fila mt-titulos'); tit.style.gridTemplateColumns = cols;
      if (t.punto !== 'no') tit.appendChild(el('span'));
      tit.appendChild(el('span'));
      for (var k = 0; k < t.n; k++) (function (k) {
        var c = celda('mt-t' + k, t.titulos[k], 'Título de la columna ' + (k + 1), function (v) {
          while (t.titulos.length < k) t.titulos.push('');
          t.titulos[k] = v.slice(0, 60); guardar(t);
          Array.prototype.forEach.call(filas.querySelectorAll('[data-k="' + k + '"]'), function (x) { x.placeholder = titulo(t, k); });
        });
        c.placeholder = 'Título ' + (k + 1); c.maxLength = 60;
        c.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); c.blur(); } });
        tit.appendChild(c);
      })(k);
      tit.appendChild(el('span')); marco.appendChild(tit);

      var filas = el('div'); marco.appendChild(filas); panel.appendChild(marco);
      t.filas.forEach(function (r, i) {
        var d = el('div', 'mt-fila'); d.style.gridTemplateColumns = cols;
        if (t.punto !== 'no') {
          var p = el('button', 'mt-punto'); p.id = 'mt-p-' + r.id; p.title = 'Señalar esta línea';
          p.setAttribute('aria-label', 'Señalar la línea ' + (i + 1)); p.setAttribute('aria-pressed', String(r.m));
          p.onclick = function () {
            var on = !r.m; if (t.punto === 'uno') t.filas.forEach(function (x) { x.m = false; });
            r.m = on; guardar(t);
            Array.prototype.forEach.call(filas.querySelectorAll('.mt-punto'), function (b, j) { b.setAttribute('aria-pressed', String(t.filas[j].m)); });
          };
          d.appendChild(p);
        }
        d.appendChild(MarasmoArrastrar.asa('Arrastrar la línea ' + (i + 1)));
        for (var k = 0; k < t.n; k++) (function (k) {
          var c = celda('mt-c-' + r.id + '-' + k, r.c[k], (titulo(t, k) || 'Columna ' + (k + 1)) + ', línea ' + (i + 1), function (v) {
            while (r.c.length < k) r.c.push('');
            r.c[k] = v; guardar(t);
          });
          c.dataset.k = k; c.placeholder = titulo(t, k);
          // Intro baja a la misma columna de la línea siguiente.
          c.addEventListener('keydown', function (e) {
            if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
            e.preventDefault(); var sig = t.filas[t.filas.indexOf(r) + 1], x = sig && document.getElementById('mt-c-' + sig.id + '-' + k);
            if (x) x.focus(); else c.blur();
          });
          d.appendChild(c);
        })(k);
        var x = el('button', 'mt-x', '×'); x.title = 'Borrar esta línea'; x.setAttribute('aria-label', 'Borrar la línea ' + (i + 1));
        x.onclick = function () {
          var j = t.filas.indexOf(r); t.filas.splice(j, 1); guardar(t); pintarPanel();
          if (r.c.some(function (v) { return v && v.trim(); })) avisar('Línea borrada.', function () {
            var tt = tabla(t.id); if (!tt) return;
            tt.filas.splice(Math.min(j, tt.filas.length), 0, r); if (tt.punto === 'uno') unSoloPunto(tt);
            guardar(tt); if (abierta === tt.id) pintarPanel();
          });
        };
        d.appendChild(x); filas.appendChild(d);
      });
      MarasmoArrastrar(filas, { item: '.mt-fila', asa: '.asa', alMover: function (d, h) { MarasmoArrastrar.mueve(t.filas, d, h); guardar(t); pintarPanel(); } });

      var mas = el('button', 'mt-txt mt-mas', '+ Añadir línea'); mas.id = 'mt-mas';
      mas.onclick = function () { var r = fila(); t.filas.push(r); guardar(t); pintarPanel(); document.getElementById('mt-c-' + r.id + '-0').focus(); };
      panel.appendChild(mas);
      if (t.apuntes) {
        var ap = el('textarea', 'mt-apuntes'); ap.id = 'mt-apuntes'; ap.value = t.notas; ap.placeholder = 'Apuntes de esta pestaña'; ap.setAttribute('aria-label', 'Apuntes de esta pestaña');
        ap.addEventListener('input', function () { t.notas = ap.value; guardar(t); }); panel.appendChild(ap);
      }
      Array.prototype.forEach.call(panel.querySelectorAll('.mt-celda'), crecer);
      marco.scrollLeft = izq;
      if (fid) { var g = document.getElementById(fid); if (g) { g.focus({ preventScroll: true }); try { if (a !== null) g.setSelectionRange(a, z); } catch (e) {} } }
    }

    function pintarAjustes(t) {
      var caja = el('div', 'mt-ajustes');
      function linea(txt) { var d = el('div', 'mt-op'); d.appendChild(el('span', 'mt-rot', txt)); caja.appendChild(d); return d; }
      function grupo(d, nombre, ops, valor, alElegir) {
        var g = el('div', 'mt-grupo'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', nombre);
        ops.forEach(function (o) {
          var b = el('button', '', o[1]); b.id = 'mt-o-' + nombre.replace(/\W/g, '') + '-' + o[0]; b.setAttribute('aria-pressed', String(o[0] === valor));
          b.onclick = function () { alElegir(o[0]); guardar(t); pintarPanel(); }; g.appendChild(b);
        });
        d.appendChild(g);
      }
      var l = linea('Nombre'), n = el('input', 'mt-nombre'); n.type = 'text'; n.id = 'mt-nombre'; n.maxLength = 40; n.value = t.nombre; n.autocomplete = 'off'; n.setAttribute('aria-label', 'Nombre de la pestaña');
      n.addEventListener('input', function () { var v = n.value.replace(/\s+/g, ' ').trim(); if (v) renombrar(t.id, v); });
      n.addEventListener('blur', function () { n.value = t.nombre; });
      n.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); n.blur(); } });
      l.appendChild(n);

      l = linea('Columnas'); var g = el('div', 'mt-grupo'), menos = el('button', '', '−'), num = el('output', '', String(t.n)), mas = el('button', '', '+');
      menos.id = 'mt-menos'; mas.id = 'mt-mascol'; menos.setAttribute('aria-label', 'Quitar la última columna'); mas.setAttribute('aria-label', 'Añadir una columna');
      menos.disabled = t.n <= 1; mas.disabled = t.n >= MAX;
      menos.onclick = function () {
        t.n--; guardar(t); pintarPanel();
        if (t.filas.some(function (r) { return (r.c[t.n] || '').trim(); }) || titulo(t, t.n)) avisar('Columna oculta. Lo escrito se guarda y vuelve si la añades.');
      };
      mas.onclick = function () { t.n++; guardar(t); pintarPanel(); };
      g.appendChild(menos); g.appendChild(num); g.appendChild(mas); l.appendChild(g);

      grupo(linea('Punto delante'), 'Punto delante', [['uno', 'Solo uno'], ['varios', 'Varios'], ['no', 'Sin punto']], t.punto, function (v) { t.punto = v; if (v === 'uno') unSoloPunto(t); });
      grupo(linea('Apuntes debajo'), 'Apuntes debajo', [['si', 'Sí'], ['no', 'No']], t.apuntes ? 'si' : 'no', function (v) { t.apuntes = v === 'si'; });

      var b = el('button', 'mt-borrar', 'Borrar esta pestaña'); b.id = 'mt-borrar';
      b.onclick = function () {
        clearTimeout(relojBorrar);
        if (!b.classList.contains('seguro')) {
          b.classList.add('seguro'); b.textContent = '¿Seguro? Pulsa otra vez para borrarla';
          relojBorrar = setTimeout(function () { b.classList.remove('seguro'); b.textContent = 'Borrar esta pestaña'; }, 3500);
          return;
        }
        tablas = tablas.filter(function (x) { return x !== t; }); delete editada[t.id];
        if (db) db.doc(col + '/' + t.id).delete().catch(function () {});
        cerrar(); cambio();
      };
      caja.appendChild(b);
      return caja;
    }

    /* ---------- datos ---------- */
    function conectar(d) {
      if (!d) { boton.hidden = true; return; }
      db = d;
      db.doc(docOrden).onSnapshot(function (s) {
        var o = s.exists && s.data().orden; if (!Array.isArray(o) || JSON.stringify(o) === JSON.stringify(orden)) return;
        orden = o.map(String); pintar();
      });
      db.collection(col).onSnapshot(function (s) {
        var antes = JSON.stringify(tablas), abiertaAntes = JSON.stringify(tabla(abierta)), ids = {};
        var nuevas = s.docs.map(function (x) {
          ids[x.id] = 1; var mia = tabla(x.id);
          // Lo que se está escribiendo aquí manda durante unos segundos.
          return mia && Date.now() - (editada[x.id] || 0) < 4000 ? mia : limpiar(x.id, x.data());
        });
        tablas = nuevas.sort(function (a, b) { return a.creada - b.creada; });
        if (JSON.stringify(tablas) === antes) return;
        cambio();
        if (abierta && !ids[abierta]) { cerrar(); return; }
        pintar();
        if (abierta && JSON.stringify(tabla(abierta)) !== abiertaAntes) pintarPanel();
      });
    }

    return {
      hay: function () { return tablas.length > 0; },
      abierta: function () { return !!abierta; },
      pintar: pintar,
      cerrar: cerrar,
      arrastrar: function (o) {
        var suyo = o.alMover; o.alMover = function (d, h) { guardarOrden(); suyo(d, h); pintar(); }; return o;
      },
      renombrar: function (o) {
        return {
          item: o.item,
          id: function (b) { return b.dataset.mt ? 'mt:' + b.dataset.mt : o.id(b); },
          nombre: function (b) { return b.dataset.mt ? tabla(b.dataset.mt).nombre : o.nombre(b); },
          activa: function () { return abierta ? document.getElementById('mt-tab-' + abierta) : o.activa(); },
          alCambiar: function (id, v) { if (String(id).indexOf('mt:') === 0) renombrar(id.slice(3), v); else o.alCambiar(id, v); }
        };
      },
      iniciar: function () {
        if (listo) return; listo = true;
        op.nativo.forEach(function (q) { Array.prototype.forEach.call(document.querySelectorAll(q), function (n) { n.classList.add('mt-nativo'); }); });
        op.despuesDe.after(panel); document.body.appendChild(aviso); op.boton.appendChild(boton);
        boton.addEventListener('click', crear);
        // Al tocar una pestaña del bloque se cierra la tabla antes de que el bloque reaccione.
        barra.addEventListener('click', function (e) {
          var b = e.target.closest && e.target.closest('[role="tab"]');
          if (!b || b.dataset.mt || e.defaultPrevented) return;
          // Al abrir una tabla la barra puede recolocarse y dejar otra pestaña bajo el dedo: si el toque
          // es el segundo de un doble clic, cuenta para la que se acaba de abrir.
          if (abierta && Date.now() - toque.t < 450 && Math.abs(e.clientX - toque.x) < 12 && Math.abs(e.clientY - toque.y) < 12) {
            e.preventDefault(); e.stopPropagation();
            var id = abierta; setTimeout(function () { if (barra.__renombrar) barra.__renombrar.editar(document.getElementById('mt-tab-' + id)); }, 0);
            return;
          }
          cerrar();
        }, true);
        if (window.claude && typeof window.claude.use === 'function') window.claude.use('db').then(conectar, function () { conectar(null); });
        else conectar(null);
      }
    };
  };
})();
