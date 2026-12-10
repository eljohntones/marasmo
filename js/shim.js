/* Marasmo · capa de datos local-first.
 * Reproduce la parte de claude.use('db') que usan los módulos (doc / collection,
 * set / delete / onSnapshot) sobre localStorage. Cada documento vive en su propia
 * clave "m:<ruta>" con el formato { ts, d } (o { ts, del:true } si se ha borrado).
 * La sincronización con Firebase (opcional) la hace el shell leyendo esas mismas claves. */
(function () {
  'use strict';
  var P = 'm:';
  var listeners = [];

  function clone(x) { return x === undefined ? undefined : JSON.parse(JSON.stringify(x)); }
  function colOf(path) { var i = path.lastIndexOf('/'); return i < 0 ? '' : path.slice(0, i); }
  function read(path) {
    try { var v = localStorage.getItem(P + path); return v ? JSON.parse(v) : null; } catch (e) { return null; }
  }
  function write(path, rec) { localStorage.setItem(P + path, JSON.stringify(rec)); }

  function docSnap(path) {
    var rec = read(path), ok = !!rec && !rec.del;
    return {
      id: path.slice(path.lastIndexOf('/') + 1),
      exists: ok,
      metadata: { hasPendingWrites: false, fromCache: true },
      data: function () { return ok ? clone(rec.d) : undefined; }
    };
  }
  function colSnap(col) {
    var pre = P + col + '/', docs = [];
    for (var i = 0; i < localStorage.length; i++) {
      var k = localStorage.key(i);
      if (!k || k.indexOf(pre) !== 0) continue;
      var id = k.slice(pre.length);
      if (id.indexOf('/') >= 0) continue;
      var rec; try { rec = JSON.parse(localStorage.getItem(k)); } catch (e) { continue; }
      if (rec && !rec.del) docs.push((function (id, d) {
        return { id: id, exists: true, data: function () { return clone(d); } };
      })(id, rec.d));
    }
    return { docs: docs, size: docs.length, empty: !docs.length };
  }

  function fire(path) {
    listeners.slice().forEach(function (l) {
      try {
        if (l.kind === 'doc' && l.path === path) l.cb(docSnap(path));
        else if (l.kind === 'col' && l.col === colOf(path)) l.cb(colSnap(l.col));
      } catch (e) { if (window.console) console.error(e); }
    });
  }

  // Cambios hechos desde otra ventana o iframe (o desde la sincronización del shell).
  window.addEventListener('storage', function (e) {
    if (!e.key) { listeners.slice().forEach(function (l) { fire(l.kind === 'doc' ? l.path : l.col + '/x'); }); return; }
    if (e.key.indexOf(P) === 0) fire(e.key.slice(P.length));
  });

  function put(path, rec) {
    var prev = read(path);
    rec.ts = Math.max(Date.now(), (prev && prev.ts ? prev.ts : 0) + 1);
    try { write(path, rec); return Promise.resolve(); }
    catch (e) {
      var err = new Error('No se pudo guardar'); err.code = e && e.name === 'QuotaExceededError' ? 'quota_exceeded' : 'unavailable';
      return Promise.reject(err);
    }
  }
  function subscribe(l) {
    listeners.push(l);
    setTimeout(function () {
      if (listeners.indexOf(l) < 0) return;
      try { l.kind === 'doc' ? l.cb(docSnap(l.path)) : l.cb(colSnap(l.col)); } catch (e) { if (window.console) console.error(e); }
    }, 0);
    return function () { var i = listeners.indexOf(l); if (i >= 0) listeners.splice(i, 1); };
  }
  function docRef(path) {
    return {
      path: path,
      set: function (data) { return put(path, { d: clone(data) }); },
      delete: function () { return put(path, { del: true }); },
      get: function () { return Promise.resolve(docSnap(path)); },
      onSnapshot: function (cb, err) { return subscribe({ kind: 'doc', path: path, cb: cb, err: err }); }
    };
  }
  var db = {
    doc: docRef,
    collection: function (c) {
      return {
        doc: function (id) { return docRef(c + '/' + id); },
        onSnapshot: function (cb, err) { return subscribe({ kind: 'col', col: c, cb: cb, err: err }); }
      };
    }
  };

  window.claude = window.claude || {};
  window.claude.use = function (name) {
    if (name === 'db') return Promise.resolve(db);
    if (name === 'user') return Promise.resolve({ can: function () { return Promise.resolve(true); } });
    return Promise.resolve(null);
  };

  // API para el shell: copias de seguridad y sincronización.
  window.MarasmoStore = {
    prefix: P,
    read: read,
    write: write,
    paths: function () {
      var out = [];
      for (var i = 0; i < localStorage.length; i++) {
        var k = localStorage.key(i);
        if (k && k.indexOf(P) === 0) out.push(k.slice(P.length));
      }
      return out;
    },
    exportAll: function () {
      var docs = {};
      this.paths().forEach(function (p) { var r = read(p); if (r && !r.del) docs[p] = r; });
      return { app: 'marasmo', version: 1, exportedAt: new Date().toISOString(), docs: docs };
    },
    importAll: function (obj) {
      if (!obj || obj.app !== 'marasmo' || typeof obj.docs !== 'object') throw new Error('El archivo no es una copia de Marasmo');
      var n = 0;
      Object.keys(obj.docs).forEach(function (p) {
        var r = obj.docs[p];
        if (!r || r.del || r.d === undefined) return;
        var prev = read(p);
        write(p, { ts: Math.max(Date.now(), (prev && prev.ts ? prev.ts : 0) + 1) + n, d: r.d });
        n++;
      });
      return n;
    }
  };
})();
