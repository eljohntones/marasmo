/* Marasmo · arrastrar para ordenar (ratón y dedo).
 * MarasmoArrastrar(contenedor, { item: ".fila", asa: ".asa", alMover: function (desde, hasta) {} })
 * El contenedor debe seguir existiendo entre repintados; los elementos pueden cambiar.
 * Mientras se arrastra, el elemento se mueve en la lista; al soltar se llama a alMover
 * con la posición de partida y la de llegada (contando solo los elementos que casan con item). */
var MarasmoArrastrar = (function () {
  'use strict';
  var ASA_SVG = '<svg viewBox="0 0 12 18" width="10" height="16" aria-hidden="true" fill="currentColor"><circle cx="3" cy="3" r="1.6"/><circle cx="9" cy="3" r="1.6"/><circle cx="3" cy="9" r="1.6"/><circle cx="9" cy="9" r="1.6"/><circle cx="3" cy="15" r="1.6"/><circle cx="9" cy="15" r="1.6"/></svg>';

  function asa(etiqueta) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'asa';
    b.title = 'Arrastra para mover';
    b.setAttribute('aria-label', etiqueta || 'Arrastrar para mover');
    b.innerHTML = ASA_SVG;
    return b;
  }

  function arrastrar(cont, op) {
    if (!cont || cont.__arrastre) return;
    cont.__arrastre = true;
    var activo = null;

    function items() {
      return Array.prototype.filter.call(cont.children, function (n) { return n.matches && n.matches(op.item); });
    }
    function dentro(r, x, y) { return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom; }

    function mover(x, y) {
      var a = activo, lista = items(), yo = lista.indexOf(a.el);
      if (yo < 0) return;
      var otro = null;
      for (var i = 0; i < lista.length; i++) {
        if (lista[i] === a.el) continue;
        if (dentro(lista[i].getBoundingClientRect(), x, y)) { otro = lista[i]; break; }
      }
      if (!otro) {
        var pri = lista[0].getBoundingClientRect(), ult = lista[lista.length - 1].getBoundingClientRect();
        if (y < pri.top && lista[0] !== a.el) otro = lista[0];
        else if (y > ult.bottom && lista[lista.length - 1] !== a.el) otro = lista[lista.length - 1];
      }
      if (!otro) return;
      var suyo = lista.indexOf(otro);
      cont.insertBefore(a.el, suyo > yo ? otro.nextSibling : otro);
    }

    function bucle() {
      if (!activo) return;
      var m = 70, h = window.innerHeight, v = 0;
      if (activo.y < m) v = -Math.ceil((m - activo.y) / 5);
      else if (activo.y > h - m) v = Math.ceil((activo.y - (h - m)) / 5);
      if (v) { window.scrollBy(0, v); mover(activo.x, activo.y); }
      activo.raf = requestAnimationFrame(bucle);
    }

    function fin(e, cancelar) {
      if (!activo || (e && e.pointerId !== activo.id)) return;
      var a = activo; activo = null;
      cancelAnimationFrame(a.raf);
      window.removeEventListener('pointermove', alMoverPuntero, true);
      window.removeEventListener('pointerup', alSoltar, true);
      window.removeEventListener('pointercancel', alCancelar, true);
      a.el.classList.remove('arrastrando');
      cont.classList.remove('ordenando');
      if (!a.el.isConnected) return;
      // Si el navegador corta el gesto, se queda donde lo dejó el dedo: es lo que se ve en pantalla.
      var hasta = items().indexOf(a.el);
      if (hasta >= 0 && hasta !== a.desde) op.alMover(a.desde, hasta);
    }
    function alMoverPuntero(e) {
      if (!activo || e.pointerId !== activo.id) return;
      e.preventDefault();
      activo.x = e.clientX; activo.y = e.clientY;
      mover(e.clientX, e.clientY);
    }
    function alSoltar(e) { fin(e, false); }
    function alCancelar(e) { fin(e, true); }

    cont.addEventListener('pointerdown', function (e) {
      if (activo || (e.pointerType === 'mouse' && e.button !== 0)) return;
      var h = e.target.closest ? e.target.closest(op.asa) : null;
      if (!h || !cont.contains(h)) return;
      var el = h.closest(op.item);
      if (!el || el.parentNode !== cont) return;
      e.preventDefault();
      activo = { el: el, id: e.pointerId, desde: items().indexOf(el), x: e.clientX, y: e.clientY, raf: 0 };
      el.classList.add('arrastrando');
      cont.classList.add('ordenando');
      window.addEventListener('pointermove', alMoverPuntero, true);
      window.addEventListener('pointerup', alSoltar, true);
      window.addEventListener('pointercancel', alCancelar, true);
      activo.raf = requestAnimationFrame(bucle);
    });
    // Sin menú contextual ni selección al mantener pulsada el asa en el móvil.
    cont.addEventListener('contextmenu', function (e) { if (e.target.closest && e.target.closest(op.asa)) e.preventDefault(); });
  }

  function mueve(lista, desde, hasta) {
    var x = lista.splice(desde, 1)[0];
    lista.splice(hasta, 0, x);
    return lista;
  }

  arrastrar.asa = asa;
  arrastrar.mueve = mueve;
  return arrastrar;
})();
