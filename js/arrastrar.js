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
        var antes = op.horizontal ? x < pri.left : y < pri.top, despues = op.horizontal ? x > ult.right : y > ult.bottom;
        if (antes && lista[0] !== a.el) otro = lista[0];
        else if (despues && lista[lista.length - 1] !== a.el) otro = lista[lista.length - 1];
      }
      if (!otro) return;
      var suyo = lista.indexOf(otro);
      cont.insertBefore(a.el, suyo > yo ? otro.nextSibling : otro);
    }

    function bucle() {
      if (!activo) return;
      var m = 70, h = window.innerHeight, v = 0;
      if (op.horizontal) {
        var r = cont.getBoundingClientRect(), mh = 40;
        if (activo.x < r.left + mh) v = -Math.ceil((r.left + mh - activo.x) / 4);
        else if (activo.x > r.right - mh) v = Math.ceil((activo.x - (r.right - mh)) / 4);
        if (v && cont.scrollWidth > cont.clientWidth) { cont.scrollLeft += v; mover(activo.x, activo.y); }
        activo.raf = requestAnimationFrame(bucle);
        return;
      }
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
      window.removeEventListener('touchmove', sinScroll, { capture: true });
      a.el.classList.remove('arrastrando');
      if (op.mantener) { tapar = true; setTimeout(function () { tapar = false; }, 400); }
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

    function empezar(el, e) {
      activo = { el: el, id: e.pointerId, desde: items().indexOf(el), x: e.clientX, y: e.clientY, raf: 0 };
      el.classList.add('arrastrando');
      cont.classList.add('ordenando');
      window.addEventListener('pointermove', alMoverPuntero, true);
      window.addEventListener('pointerup', alSoltar, true);
      window.addEventListener('pointercancel', alCancelar, true);
      window.addEventListener('touchmove', sinScroll, { capture: true, passive: false });
      activo.raf = requestAnimationFrame(bucle);
    }
    function sinScroll(e) { if (activo) e.preventDefault(); }

    // Modo "mantener": todo el elemento es el asa. Con ratón arranca al moverlo unos píxeles;
    // con el dedo, al mantenerlo pulsado (así no se confunde con desplazar la barra).
    var espera = null, tapar = false;
    function soltarEspera() {
      if (!espera) return;
      clearTimeout(espera.reloj);
      window.removeEventListener('pointermove', moverEspera, true);
      window.removeEventListener('pointerup', soltarEspera, true);
      window.removeEventListener('pointercancel', soltarEspera, true);
      espera = null;
    }
    function moverEspera(e) {
      if (!espera || e.pointerId !== espera.e.pointerId) return;
      var dx = e.clientX - espera.x, dy = e.clientY - espera.y, d = Math.sqrt(dx * dx + dy * dy);
      if (espera.raton && d > 6) { var el = espera.el; soltarEspera(); empezar(el, e); mover(e.clientX, e.clientY); }
      else if (!espera.raton && d > 10) soltarEspera();
    }

    cont.addEventListener('pointerdown', function (e) {
      if (activo || espera || (e.pointerType === 'mouse' && e.button !== 0)) return;
      if (op.mantener) {
        var it = e.target.closest ? e.target.closest(op.item) : null;
        if (!it || it.parentNode !== cont) return;
        espera = { el: it, e: e, x: e.clientX, y: e.clientY, raton: e.pointerType === 'mouse' };
        window.addEventListener('pointermove', moverEspera, true);
        window.addEventListener('pointerup', soltarEspera, true);
        window.addEventListener('pointercancel', soltarEspera, true);
        if (!espera.raton) espera.reloj = setTimeout(function () {
          var el = espera.el, ev = espera.e; soltarEspera();
          try { if (navigator.vibrate) navigator.vibrate(12); } catch (x) {}
          empezar(el, ev);
        }, op.mantener);
        return;
      }
      var h = e.target.closest ? e.target.closest(op.asa) : null;
      if (!h || !cont.contains(h)) return;
      var el = h.closest(op.item);
      if (!el || el.parentNode !== cont) return;
      e.preventDefault();
      empezar(el, e);
    });
    // Tras arrastrar una pestaña no se cuenta como pulsación.
    cont.addEventListener('click', function (e) { if (tapar) { e.preventDefault(); e.stopPropagation(); tapar = false; } }, true);
    // Sin menú contextual ni selección al mantener pulsado en el móvil.
    cont.addEventListener('contextmenu', function (e) {
      if (e.target.closest && (op.mantener ? e.target.closest(op.item) : e.target.closest(op.asa))) e.preventDefault();
    });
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
