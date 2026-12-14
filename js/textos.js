/* Marasmo · procesador de textos sencillo para Curródromo.
 * MarasmoTextos(seccion, { db, doc }) monta la pestaña Textos dentro de `seccion`.
 *  - db: el almacén de claude.use("db") (o null: entonces guarda en este navegador).
 *  - doc: el document del módulo (en Claude, acotado a su bloque), para foco y selección.
 * Guarda cada texto como documento de la colección "textos": { titulo, html, mod, orden }.
 * Descarga en Word (.docx), PDF, Markdown, HTML y texto plano, todo generado en el navegador. */
var MarasmoTextos = (function () {
  'use strict';

  /* ===================== limpieza del HTML ===================== */
  var ETIQUETAS = { P: 'p', DIV: 'p', H1: 'h1', H2: 'h2', H3: 'h3', H4: 'h3', H5: 'h3', H6: 'h3',
    B: 'b', STRONG: 'b', I: 'i', EM: 'i', U: 'u', S: 's', STRIKE: 's', DEL: 's',
    UL: 'ul', OL: 'ol', LI: 'li', BLOCKQUOTE: 'blockquote', BR: 'br', A: 'a' };
  var BLOQUES = { p: 1, h1: 1, h2: 1, h3: 1, ul: 1, ol: 1, li: 1, blockquote: 1 };
  var esc = function (s) { return String(s).replace(/[&<>"']/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]; }); };

  function urlSegura(u) {
    u = String(u || '').trim();
    if (!u) return '';
    if (/^(https?:|mailto:)/i.test(u)) return u;
    if (/^[a-z][a-z0-9+.-]*:/i.test(u)) return '';
    if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u)) return 'mailto:' + u;
    if (/^[\w-]+(\.[\w-]+)+/.test(u)) return 'https://' + u;
    return '';
  }

  function limpiar(html) {
    var d = new DOMParser().parseFromString('<!doctype html><body>' + (html || ''), 'text/html');
    function nodo(n) {
      if (n.nodeType === 3) return esc(n.nodeValue);
      if (n.nodeType !== 1) return '';
      var t = n.tagName;
      if (t === 'SCRIPT' || t === 'STYLE' || t === 'TEMPLATE' || t === 'HEAD' || t === 'TITLE' || t === 'META') return '';
      var dentro = Array.prototype.map.call(n.childNodes, nodo).join('');
      var e = ETIQUETAS[t];
      if (!e && t === 'SPAN') {
        var st = (n.getAttribute('style') || '').toLowerCase(), envoltura = dentro;
        if (/font-weight\s*:\s*(bold|[6-9]00)/.test(st)) envoltura = '<b>' + envoltura + '</b>';
        if (/font-style\s*:\s*italic/.test(st)) envoltura = '<i>' + envoltura + '</i>';
        if (/text-decoration[^;]*underline/.test(st)) envoltura = '<u>' + envoltura + '</u>';
        if (/text-decoration[^;]*line-through/.test(st)) envoltura = '<s>' + envoltura + '</s>';
        return envoltura;
      }
      if (!e) return dentro;
      if (e === 'br') return '<br>';
      if (e === 'a') {
        var h = urlSegura(n.getAttribute('href'));
        return h ? '<a href="' + esc(h) + '">' + dentro + '</a>' : dentro;
      }
      return '<' + e + '>' + dentro + '</' + e + '>';
    }
    return Array.prototype.map.call(d.body.childNodes, nodo).join('');
  }

  /* ===================== de HTML a bloques ===================== */
  // Cada bloque: { tipo: p|h1|h2|h3|cita|li, runs: [{t, b, i, u, s, href} | {br:true}], nivel, ord, n, lista, cont }
  function bloques(html) {
    var d = new DOMParser().parseFromString('<!doctype html><body>' + limpiar(html), 'text/html');
    var out = [], cur = null, listas = 0;
    function nuevo(base) { cur = { tipo: base.tipo, runs: [], nivel: base.nivel || 0, ord: base.ord, n: base.n, lista: base.lista, cont: base.cont }; out.push(cur); return cur; }
    function enLinea(n, f, base) {
      if (n.nodeType === 3) {
        var t = n.nodeValue.replace(/[\s ]+/g, ' ');
        if (!t) return;
        if (!cur) nuevo(typeof base === 'function' ? base() : base);
        cur.runs.push({ t: t, b: f.b, i: f.i, u: f.u, s: f.s, href: f.href });
        return;
      }
      if (n.nodeType !== 1) return;
      var tag = n.tagName.toLowerCase();
      if (tag === 'br') { if (!cur) nuevo(typeof base === 'function' ? base() : base); cur.runs.push({ br: true }); return; }
      var g = { b: f.b, i: f.i, u: f.u, s: f.s, href: f.href };
      if (tag === 'b') g.b = true; if (tag === 'i') g.i = true; if (tag === 'u') g.u = true; if (tag === 's') g.s = true;
      if (tag === 'a') g.href = n.getAttribute('href');
      Array.prototype.forEach.call(n.childNodes, function (c) { enLinea(c, g, base); });
    }
    function contenedor(n, base) {
      Array.prototype.forEach.call(n.childNodes, function (c) {
        var tag = c.nodeType === 1 ? c.tagName.toLowerCase() : '';
        if (BLOQUES[tag]) { cur = null; bloque(c, base); cur = null; }
        else enLinea(c, {}, base);
      });
      cur = null;
    }
    function bloque(n, base) {
      var tag = n.tagName.toLowerCase();
      if (tag === 'p') return contenedor(n, base);
      if (tag === 'h1' || tag === 'h2' || tag === 'h3') return contenedor(n, { tipo: tag });
      if (tag === 'blockquote') return contenedor(n, { tipo: 'cita' });
      if (tag === 'ul' || tag === 'ol') {
        var id = ++listas, k = 0, nivel = (base.tipo === 'li' ? base.nivel : 0) + 1;
        Array.prototype.forEach.call(n.childNodes, function (c) {
          if (c.nodeType === 3 && !c.nodeValue.trim()) return;
          k++;
          var li = { tipo: 'li', nivel: nivel, ord: tag === 'ol', n: k, lista: id };
          var sigue = { tipo: 'li', nivel: nivel, cont: true, lista: id }, usado = false;
          var base = function () { var b = usado ? sigue : li; usado = true; return b; };
          cur = null;
          if (c.nodeType === 1 && c.tagName === 'LI') {
            Array.prototype.forEach.call(c.childNodes, function (h) {
              var t = h.nodeType === 1 ? h.tagName.toLowerCase() : '';
              if (t === 'ul' || t === 'ol') { cur = null; bloque(h, li); cur = null; usado = true; }
              else if (BLOQUES[t]) { cur = null; bloque(h, base()); cur = null; }
              else enLinea(h, {}, base);
            });
          } else enLinea(c, {}, base);
          cur = null;
        });
        return;
      }
      if (tag === 'li') return contenedor(n, base);
    }
    contenedor(d.body, { tipo: 'p' });
    out.forEach(function (b) {
      var r = b.runs;
      while (r.length && r[0].t !== undefined && !r[0].t.trim()) r.shift();
      if (r.length && r[0].t) r[0].t = r[0].t.replace(/^ +/, '');
      while (r.length && (r[r.length - 1].br || !r[r.length - 1].t.trim())) r.pop();
      if (r.length && r[r.length - 1].t) r[r.length - 1].t = r[r.length - 1].t.replace(/ +$/, '');
    });
    while (out.length && !out[out.length - 1].runs.length) out.pop();
    while (out.length && !out[0].runs.length) out.shift();
    return out;
  }
  var finLista = function (b, sig) { return !sig || sig.tipo !== 'li' || (sig.lista !== b.lista && sig.nivel <= b.nivel && sig.nivel === 1); };
  var texto = function (b) { return b.runs.map(function (r) { return r.br ? '\n' : r.t; }).join(''); };

  /* ===================== exportar: texto, Markdown, HTML ===================== */
  function aTexto(titulo, bs) {
    var s = titulo ? titulo + '\n' + '='.repeat(Math.min(titulo.length, 60)) + '\n\n' : '';
    bs.forEach(function (b, i) {
      var t = texto(b), sig = bs[i + 1];
      if (b.tipo === 'li') {
        var sang = '   '.repeat(b.nivel - 1);
        s += sang + (b.cont ? '   ' : b.ord ? b.n + '. ' : '• ') + t.replace(/\n/g, '\n' + sang + '   ') + '\n';
        if (finLista(b, sig)) s += '\n';
      } else if (b.tipo === 'cita') s += t.split('\n').map(function (l) { return '> ' + l; }).join('\n') + '\n\n';
      else if (b.tipo === 'h1' || b.tipo === 'h2') s += t.toUpperCase() + '\n\n';
      else s += t + '\n\n';
    });
    return s.replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  function aMarkdown(titulo, bs) {
    var e = function (t) { return t.replace(/([\\`*_[\]])/g, '\\$1'); };
    function runs(rs) {
      return rs.map(function (r) {
        if (r.br) return '  \n';
        var m = /^(\s*)(.*?)(\s*)$/.exec(r.t), t = e(m[2]);
        if (!t) return r.t;
        if (r.s) t = '~~' + t + '~~';
        if (r.i) t = '*' + t + '*';
        if (r.b) t = '**' + t + '**';
        if (r.href) t = '[' + t + '](' + r.href.replace(/\)/g, '%29') + ')';
        return m[1] + t + m[3];
      }).join('').replace(/\*\*\*\*/g, '').replace(/~~~~/g, '');
    }
    var s = titulo ? '# ' + e(titulo) + '\n\n' : '', baja = titulo ? 1 : 0;
    bs.forEach(function (b, i) {
      var t = runs(b.runs), sig = bs[i + 1];
      if (b.tipo === 'li') {
        var sang = '   '.repeat(b.nivel - 1);
        s += sang + (b.cont ? '   ' : b.ord ? b.n + '. ' : '- ') + t.replace(/\n/g, '\n' + sang + '   ') + '\n';
        if (finLista(b, sig)) s += '\n';
      } else if (b.tipo === 'cita') s += t.split('\n').map(function (l) { return '> ' + l; }).join('\n') + '\n\n';
      else if (/^h\d$/.test(b.tipo)) s += '#'.repeat(Math.min(6, +b.tipo[1] + baja)) + ' ' + t + '\n\n';
      else s += t.replace(/^(\s*)([#>+-]|\d+\.)/, '$1\\$2') + '\n\n';
    });
    return s.replace(/\n{3,}/g, '\n\n').trim() + '\n';
  }

  function aHtml(titulo, html) {
    return '<!DOCTYPE html>\n<html lang="es">\n<head>\n<meta charset="utf-8">\n<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
      '<title>' + esc(titulo || 'Texto') + '</title>\n<style>\nbody{max-width:42rem;margin:3rem auto;padding:0 1.2rem;font:17px/1.65 Georgia,"Times New Roman",serif;color:#1d1d1f}\n' +
      'h1,h2,h3{font-family:-apple-system,"Segoe UI",Helvetica,Arial,sans-serif;line-height:1.2}\nblockquote{margin:1em 0;padding-left:1em;border-left:3px solid #ccc;color:#555;font-style:italic}\na{color:#0b63c5}\n</style>\n</head>\n<body>\n' +
      (titulo ? '<h1>' + esc(titulo) + '</h1>\n' : '') + limpiar(html) + '\n</body>\n</html>\n';
  }

  /* ===================== exportar: Word (.docx) ===================== */
  var CRC = (function () { var t = [], c; for (var n = 0; n < 256; n++) { c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(u) { var c = 0xFFFFFFFF; for (var i = 0; i < u.length; i++) c = CRC[(c ^ u[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(archivos) {
    var enc = new TextEncoder(), partes = [], centro = [], pos = 0, d = new Date();
    var hora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    var fecha = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    archivos.forEach(function (a) {
      var nombre = enc.encode(a.nombre), datos = typeof a.datos === 'string' ? enc.encode(a.datos) : a.datos, crc = crc32(datos);
      var cab = new DataView(new ArrayBuffer(30));
      cab.setUint32(0, 0x04034b50, true); cab.setUint16(4, 20, true); cab.setUint16(6, 0x0800, true); cab.setUint16(8, 0, true);
      cab.setUint16(10, hora, true); cab.setUint16(12, fecha, true); cab.setUint32(14, crc, true);
      cab.setUint32(18, datos.length, true); cab.setUint32(22, datos.length, true); cab.setUint16(26, nombre.length, true); cab.setUint16(28, 0, true);
      partes.push(new Uint8Array(cab.buffer), nombre, datos);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, hora, true); c.setUint16(14, fecha, true); c.setUint32(16, crc, true); c.setUint32(20, datos.length, true); c.setUint32(24, datos.length, true);
      c.setUint16(28, nombre.length, true); c.setUint32(42, pos, true);
      centro.push(new Uint8Array(c.buffer), nombre);
      pos += 30 + nombre.length + datos.length;
    });
    var tam = centro.reduce(function (s, p) { return s + p.length; }, 0);
    var fin = new DataView(new ArrayBuffer(22));
    fin.setUint32(0, 0x06054b50, true); fin.setUint16(8, archivos.length, true); fin.setUint16(10, archivos.length, true);
    fin.setUint32(12, tam, true); fin.setUint32(16, pos, true);
    var todo = partes.concat(centro, [new Uint8Array(fin.buffer)]);
    var out = new Uint8Array(todo.reduce(function (s, p) { return s + p.length; }, 0)), o = 0;
    todo.forEach(function (p) { out.set(p, o); o += p.length; });
    return out;
  }

  function aDocx(titulo, bs) {
    var x = function (s) { return String(s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, ''); };
    var enlaces = [], numeros = {}, sigNum = 2;
    function run(r) {
      if (r.br) return '<w:r><w:br/></w:r>';
      var p = (r.href ? '<w:rStyle w:val="Hyperlink"/>' : '') + (r.b ? '<w:b/>' : '') + (r.i ? '<w:i/>' : '') + (r.u ? '<w:u w:val="single"/>' : '') + (r.s ? '<w:strike/>' : '');
      var w = '<w:r>' + (p ? '<w:rPr>' + p + '</w:rPr>' : '') + '<w:t xml:space="preserve">' + x(r.t) + '</w:t></w:r>';
      if (!r.href) return w;
      enlaces.push(r.href);
      return '<w:hyperlink r:id="rIdL' + enlaces.length + '">' + w + '</w:hyperlink>';
    }
    function par(estilo, extra, contenido) {
      return '<w:p><w:pPr>' + (estilo ? '<w:pStyle w:val="' + estilo + '"/>' : '') + (extra || '') + '</w:pPr>' + contenido + '</w:p>';
    }
    var cuerpo = titulo ? par('Title', '', run({ t: titulo })) : '';
    bs.forEach(function (b) {
      var c = b.runs.map(run).join('');
      if (b.tipo === 'h1') cuerpo += par('Heading1', '', c);
      else if (b.tipo === 'h2') cuerpo += par('Heading2', '', c);
      else if (b.tipo === 'h3') cuerpo += par('Heading3', '', c);
      else if (b.tipo === 'cita') cuerpo += par('Quote', '', c);
      else if (b.tipo === 'li') {
        var lvl = Math.min(b.nivel, 3) - 1;
        if (b.cont) cuerpo += par('ListParagraph', '<w:ind w:left="' + (720 * (lvl + 1)) + '"/>', c);
        else {
          var num = 1;
          if (b.ord) { if (!numeros[b.lista]) numeros[b.lista] = sigNum++; num = numeros[b.lista]; }
          cuerpo += par('ListParagraph', '<w:numPr><w:ilvl w:val="' + lvl + '"/><w:numId w:val="' + num + '"/></w:numPr>', c);
        }
      } else cuerpo += par('', '', c);
    });
    if (!cuerpo) cuerpo = '<w:p/>';
    var NS = 'xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"';
    var documento = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:document ' + NS + '><w:body>' + cuerpo +
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1417" w:right="1417" w:bottom="1417" w:left="1417" w:header="708" w:footer="708" w:gutter="0"/></w:sectPr></w:body></w:document>';
    var rels = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
      '<Relationship Id="rIdS" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/styles" Target="styles.xml"/>' +
      '<Relationship Id="rIdN" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/numbering" Target="numbering.xml"/>' +
      enlaces.map(function (h, i) { return '<Relationship Id="rIdL' + (i + 1) + '" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/hyperlink" Target="' + x(h) + '" TargetMode="External"/>'; }).join('') +
      '</Relationships>';
    function niveles(ordenada) {
      var vinetas = ['•', '◦', '▪'], s = '';
      for (var l = 0; l < 3; l++) {
        s += '<w:lvl w:ilvl="' + l + '"><w:start w:val="1"/><w:numFmt w:val="' + (ordenada ? (l === 1 ? 'lowerLetter' : 'decimal') : 'bullet') + '"/>' +
          '<w:lvlText w:val="' + (ordenada ? '%' + (l + 1) + '.' : vinetas[l]) + '"/><w:lvlJc w:val="left"/>' +
          '<w:pPr><w:ind w:left="' + (720 * (l + 1)) + '" w:hanging="360"/></w:pPr>' +
          (ordenada ? '' : '<w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial"/></w:rPr>') + '</w:lvl>';
      }
      return s;
    }
    var numeracion = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:numbering ' + NS + '>' +
      '<w:abstractNum w:abstractNumId="0"><w:multiLevelType w:val="hybridMultilevel"/>' + niveles(false) + '</w:abstractNum>' +
      '<w:abstractNum w:abstractNumId="1"><w:multiLevelType w:val="hybridMultilevel"/>' + niveles(true) + '</w:abstractNum>' +
      '<w:num w:numId="1"><w:abstractNumId w:val="0"/></w:num>' +
      Object.keys(numeros).map(function (k) {
        return '<w:num w:numId="' + numeros[k] + '"><w:abstractNumId w:val="1"/>' +
          [0, 1, 2].map(function (l) { return '<w:lvlOverride w:ilvl="' + l + '"><w:startOverride w:val="1"/></w:lvlOverride>'; }).join('') + '</w:num>';
      }).join('') + '</w:numbering>';
    function estilo(id, nombre, ppr, rpr, tipo) {
      return '<w:style w:type="' + (tipo || 'paragraph') + '" w:styleId="' + id + '"><w:name w:val="' + nombre + '"/>' +
        (tipo === 'character' ? '' : '<w:basedOn w:val="Normal"/><w:next w:val="Normal"/>') + '<w:qFormat/>' +
        (ppr ? '<w:pPr>' + ppr + '</w:pPr>' : '') + (rpr ? '<w:rPr>' + rpr + '</w:rPr>' : '') + '</w:style>';
    }
    var estilos = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<w:styles ' + NS + '>' +
      '<w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Calibri" w:hAnsi="Calibri" w:eastAsia="Calibri" w:cs="Calibri"/><w:sz w:val="22"/><w:szCs w:val="22"/><w:lang w:val="es-ES"/></w:rPr></w:rPrDefault>' +
      '<w:pPrDefault><w:pPr><w:spacing w:after="160" w:line="276" w:lineRule="auto"/></w:pPr></w:pPrDefault></w:docDefaults>' +
      '<w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/><w:qFormat/></w:style>' +
      estilo('Title', 'Title', '<w:spacing w:after="240"/>', '<w:b/><w:sz w:val="48"/><w:szCs w:val="48"/>') +
      estilo('Heading1', 'heading 1', '<w:keepNext/><w:spacing w:before="360" w:after="120"/><w:outlineLvl w:val="0"/>', '<w:b/><w:sz w:val="36"/><w:szCs w:val="36"/>') +
      estilo('Heading2', 'heading 2', '<w:keepNext/><w:spacing w:before="240" w:after="80"/><w:outlineLvl w:val="1"/>', '<w:b/><w:sz w:val="28"/><w:szCs w:val="28"/>') +
      estilo('Heading3', 'heading 3', '<w:keepNext/><w:spacing w:before="200" w:after="60"/><w:outlineLvl w:val="2"/>', '<w:b/><w:sz w:val="24"/><w:szCs w:val="24"/>') +
      estilo('Quote', 'Quote', '<w:ind w:left="567" w:right="567"/>', '<w:i/><w:color w:val="555555"/>') +
      estilo('ListParagraph', 'List Paragraph', '<w:spacing w:after="60"/><w:ind w:left="720"/><w:contextualSpacing/>', '') +
      estilo('Hyperlink', 'Hyperlink', '', '<w:color w:val="0563C1"/><w:u w:val="single"/>', 'character') +
      '</w:styles>';
    var ahora = new Date().toISOString().replace(/\.\d+Z$/, 'Z');
    var core = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/" xmlns:dcterms="http://purl.org/dc/terms/" xmlns:xsi="http://www.w3.org/2001/XMLSchema-instance">' +
      '<dc:title>' + x(titulo || '') + '</dc:title><dc:creator>Marasmo utilitario</dc:creator>' +
      '<dcterms:created xsi:type="dcterms:W3CDTF">' + ahora + '</dcterms:created><dcterms:modified xsi:type="dcterms:W3CDTF">' + ahora + '</dcterms:modified></cp:coreProperties>';
    return zip([
      { nombre: '[Content_Types].xml', datos: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">' +
        '<Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/>' +
        '<Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/>' +
        '<Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/>' +
        '<Override PartName="/word/numbering.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.numbering+xml"/>' +
        '<Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></Types>' },
      { nombre: '_rels/.rels', datos: '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">' +
        '<Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/>' +
        '<Relationship Id="rId2" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></Relationships>' },
      { nombre: 'docProps/core.xml', datos: core },
      { nombre: 'word/_rels/document.xml.rels', datos: rels },
      { nombre: 'word/document.xml', datos: documento },
      { nombre: 'word/styles.xml', datos: estilos },
      { nombre: 'word/numbering.xml', datos: numeracion }
    ]);
  }

  /* ===================== exportar: PDF ===================== */
  var CP1252 = { 0x20AC: 0x80, 0x201A: 0x82, 0x0192: 0x83, 0x201E: 0x84, 0x2026: 0x85, 0x2020: 0x86, 0x2021: 0x87, 0x02C6: 0x88, 0x2030: 0x89, 0x0160: 0x8A, 0x2039: 0x8B, 0x0152: 0x8C, 0x017D: 0x8E,
    0x2018: 0x91, 0x2019: 0x92, 0x201C: 0x93, 0x201D: 0x94, 0x2022: 0x95, 0x2013: 0x96, 0x2014: 0x97, 0x02DC: 0x98, 0x2122: 0x99, 0x0161: 0x9A, 0x203A: 0x9B, 0x0153: 0x9C, 0x017E: 0x9E, 0x0178: 0x9F };
  function win(t) {
    var s = '';
    for (var i = 0; i < t.length; i++) {
      var c = t.charCodeAt(i);
      if (c === 0xA0) c = 0x20;
      if (c >= 0x20 && c < 0x7F || c >= 0xA0 && c <= 0xFF) s += String.fromCharCode(c);
      else if (CP1252[c]) s += String.fromCharCode(CP1252[c]);
      else if (c >= 0xD800 && c <= 0xDBFF) { s += '?'; i++; }
      else s += '?';
    }
    return s;
  }
  function hex(s) { var h = ''; for (var i = 0; i < s.length; i++) h += (s.charCodeAt(i) < 16 ? '0' : '') + s.charCodeAt(i).toString(16).toUpperCase(); return '<' + h + '>'; }

  function aPdf(titulo, bs) {
    var lienzo = document.createElement('canvas').getContext('2d'), cache = {};
    function ancho(t, b, i, tam) {
      var k = (b ? 1 : 0) + (i ? 2 : 0) + t;
      if (cache[k] === undefined) {
        lienzo.font = (i ? 'italic ' : '') + (b ? 'bold ' : '') + '100px Arial, Helvetica, "Liberation Sans", Arimo, sans-serif';
        cache[k] = lienzo.measureText(win(t)).width / 100;
      }
      return cache[k] * tam * 1.02;
    }
    var PW = 595.28, PH = 841.89, ML = 68, MR = 68, MT = 72, MB = 76, W = PW - ML - MR;
    var EST = {
      titulo: { tam: 22, lh: 28, b: 1, antes: 0, despues: 14 },
      h1: { tam: 18, lh: 23, b: 1, antes: 14, despues: 6 },
      h2: { tam: 14.5, lh: 19, b: 1, antes: 12, despues: 5 },
      h3: { tam: 12.5, lh: 17, b: 1, antes: 10, despues: 4 },
      p: { tam: 11, lh: 16, antes: 0, despues: 8 },
      cita: { tam: 11, lh: 16, i: 1, antes: 2, despues: 10, sang: 20, gris: 1 },
      li: { tam: 11, lh: 16, antes: 0, despues: 3 }
    };
    var paginas = [], pag = null, y = 0;
    function nuevaPagina() { pag = { ops: [], enlaces: [] }; paginas.push(pag); y = PH - MT; }
    nuevaPagina();
    var fuente = function (b, i) { return '/F' + (1 + (b ? 1 : 0) + (i ? 2 : 0)); };

    function parrafo(tipo, runs, extra) {
      var e = EST[tipo], sang = (e.sang || 0) + (extra && extra.sang || 0), anchoLinea = W - sang - (tipo === 'cita' ? 10 : 0);
      // trocear en palabras con su formato
      var piezas = [];
      runs.forEach(function (r) {
        if (r.br) { piezas.push({ br: true }); return; }
        r.t.split(/( +)/).forEach(function (w) {
          if (!w) return;
          piezas.push({ t: w, esp: /^ +$/.test(w), b: r.b || e.b, i: r.i || e.i, u: r.u || !!r.href, s: r.s, href: r.href });
        });
      });
      var lineas = [], linea = [], x = 0;
      function cerrar() { while (linea.length && linea[linea.length - 1].esp) { x -= linea.pop().w; } lineas.push(linea); linea = []; x = 0; }
      piezas.forEach(function (p) {
        if (p.br) { cerrar(); return; }
        p.w = ancho(p.t, p.b, p.i, e.tam);
        if (p.esp && !linea.length) return;
        if (x + p.w > anchoLinea && linea.length && !p.esp) cerrar();
        if (p.w > anchoLinea && !p.esp) {
          var resto = p.t;
          while (resto) {
            var n = resto.length;
            while (n > 1 && ancho(resto.slice(0, n), p.b, p.i, e.tam) > anchoLinea - x) n--;
            var trozo = Object.assign({}, p, { t: resto.slice(0, n) }); trozo.w = ancho(trozo.t, p.b, p.i, e.tam);
            linea.push(trozo); x += trozo.w; resto = resto.slice(n);
            if (resto) cerrar();
          }
          return;
        }
        linea.push(p); x += p.w;
      });
      if (linea.length || !lineas.length) cerrar();

      if (pag.ops.length) y -= e.antes;
      var primera = true, yInicio = y;
      lineas.forEach(function (l) {
        if (y - e.lh < MB) { nuevaPagina(); yInicio = y; }
        y -= e.lh;
        var base = y + (e.lh - e.tam) * 0.5 + e.tam * 0.22, cx = ML + sang;
        if (primera && extra && extra.marca) {
          var m = extra.marca, mw = ancho(m, false, false, e.tam);
          pag.ops.push('BT ' + fuente(false, false) + ' ' + e.tam + ' Tf 0.15 0.15 0.15 rg ' + (cx - mw - 6).toFixed(2) + ' ' + base.toFixed(2) + ' Td ' + hex(win(m)) + ' Tj ET');
        }
        l.forEach(function (p) {
          if (!p.esp) {
            var col = p.href ? '0.04 0.39 0.77' : e.gris ? '0.33 0.33 0.33' : '0.1 0.1 0.12';
            pag.ops.push('BT ' + fuente(p.b, p.i) + ' ' + e.tam + ' Tf ' + col + ' rg ' + cx.toFixed(2) + ' ' + base.toFixed(2) + ' Td ' + hex(win(p.t)) + ' Tj ET');
            if (p.u) pag.ops.push(col + ' rg ' + cx.toFixed(2) + ' ' + (base - e.tam * 0.12).toFixed(2) + ' ' + p.w.toFixed(2) + ' ' + (e.tam * 0.055).toFixed(2) + ' re f');
            if (p.s) pag.ops.push(col + ' rg ' + cx.toFixed(2) + ' ' + (base + e.tam * 0.28).toFixed(2) + ' ' + p.w.toFixed(2) + ' ' + (e.tam * 0.055).toFixed(2) + ' re f');
            if (p.href) pag.enlaces.push([cx, base - e.tam * 0.25, cx + p.w, base + e.tam * 0.85, p.href]);
          }
          cx += p.w;
        });
        primera = false;
      });
      if (tipo === 'cita') pag.ops.push('0.75 0.75 0.75 rg ' + (ML + sang - 12).toFixed(2) + ' ' + y.toFixed(2) + ' 2.2 ' + Math.max(0, yInicio - y).toFixed(2) + ' re f');
      y -= e.despues;
    }

    if (titulo) parrafo('titulo', [{ t: titulo }]);
    bs.forEach(function (b, i) {
      if (b.tipo === 'li') {
        var marca = b.cont ? '' : b.ord ? (b.nivel === 2 ? String.fromCharCode(96 + ((b.n - 1) % 26) + 1) + '.' : b.n + '.') : (b.nivel === 1 ? '•' : '-');
        var sig = bs[i + 1];
        parrafo('li', b.runs, { sang: 20 * b.nivel, marca: marca });
        if (finLista(b, sig)) y -= 6;
      } else parrafo(b.tipo === 'cita' ? 'cita' : EST[b.tipo] ? b.tipo : 'p', b.runs);
    });

    // Montaje del archivo
    var objs = [], total = paginas.length;
    function obj(s) { objs.push(s); return objs.length; }
    var cat = obj(''), raiz = obj('');
    var fuentes = ['Helvetica', 'Helvetica-Bold', 'Helvetica-Oblique', 'Helvetica-BoldOblique'].map(function (f) {
      return obj('<< /Type /Font /Subtype /Type1 /BaseFont /' + f + ' /Encoding /WinAnsiEncoding >>');
    });
    var hijos = [];
    paginas.forEach(function (p, n) {
      var pie = 'BT /F1 8.5 Tf 0.55 0.55 0.55 rg ' + (PW / 2 - 10).toFixed(2) + ' 40 Td ' + hex((n + 1) + ' / ' + total) + ' Tj ET';
      var flujo = p.ops.concat([pie]).join('\n');
      var contenido = obj('<< /Length ' + flujo.length + ' >>\nstream\n' + flujo + '\nendstream');
      var anots = p.enlaces.map(function (a) {
        return '<< /Type /Annot /Subtype /Link /Border [0 0 0] /Rect [' + a.slice(0, 4).map(function (v) { return v.toFixed(2); }).join(' ') + '] /A << /S /URI /URI ' + hex(win(a[4])) + ' >> >>';
      });
      hijos.push(obj('<< /Type /Page /Parent ' + raiz + ' 0 R /MediaBox [0 0 ' + PW + ' ' + PH + '] /Resources << /Font << ' +
        fuentes.map(function (f, k) { return '/F' + (k + 1) + ' ' + f + ' 0 R'; }).join(' ') + ' >> >> /Contents ' + contenido + ' 0 R' +
        (anots.length ? ' /Annots [' + anots.join(' ') + ']' : '') + ' >>'));
    });
    objs[cat - 1] = '<< /Type /Catalog /Pages ' + raiz + ' 0 R >>';
    objs[raiz - 1] = '<< /Type /Pages /Kids [' + hijos.map(function (h) { return h + ' 0 R'; }).join(' ') + '] /Count ' + total + ' >>';
    var t16 = 'FEFF'; for (var k = 0; k < (titulo || '').length; k++) t16 += ('000' + titulo.charCodeAt(k).toString(16).toUpperCase()).slice(-4);
    var info = obj('<< /Title <' + t16 + '> /Producer (Marasmo utilitario) >>');
    var s = '%PDF-1.4\n%\xE2\xE3\xCF\xD3\n', pos = [];
    objs.forEach(function (o, i) { pos.push(s.length); s += (i + 1) + ' 0 obj\n' + o + '\nendobj\n'; });
    var xref = s.length;
    s += 'xref\n0 ' + (objs.length + 1) + '\n0000000000 65535 f \n' + pos.map(function (p) { return ('0000000000' + p).slice(-10) + ' 00000 n \n'; }).join('');
    s += 'trailer\n<< /Size ' + (objs.length + 1) + ' /Root ' + cat + ' 0 R /Info ' + info + ' 0 R >>\nstartxref\n' + xref + '\n%%EOF\n';
    var u = new Uint8Array(s.length);
    for (var j = 0; j < s.length; j++) u[j] = s.charCodeAt(j) & 0xFF;
    return u;
  }

  /* ===================== almacenes ===================== */
  function almacenDb(db) {
    var col = db.collection('textos');
    return {
      escuchar: function (cb, err) { col.onSnapshot(function (s) { cb(s.docs.map(function (d) { var o = d.data() || {}; o.id = d.id; return o; })); }, err); },
      poner: function (id, d) { return col.doc(id).set(d); },
      quitar: function (id) { return col.doc(id).delete(); }
    };
  }
  function almacenLocal() {
    var K = 'marasmo-textos', cbs = [];
    function leer() { try { return JSON.parse(localStorage.getItem(K) || '{}') || {}; } catch (e) { return {}; } }
    function emitir() { var o = leer(); cbs.forEach(function (cb) { cb(Object.keys(o).map(function (id) { var d = o[id]; d.id = id; return d; })); }); }
    function guardar(o) { try { localStorage.setItem(K, JSON.stringify(o)); return Promise.resolve(); } catch (e) { return Promise.reject(e); } }
    return {
      escuchar: function (cb) { cbs.push(cb); setTimeout(emitir, 0); },
      poner: function (id, d) { var o = leer(); o[id] = d; return guardar(o).then(emitir); },
      quitar: function (id) { var o = leer(); delete o[id]; return guardar(o).then(emitir); }
    };
  }

  /* ===================== descargas ===================== */
  var TIPOS = { docx: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document', pdf: 'application/pdf', md: 'text/markdown;charset=utf-8', html: 'text/html;charset=utf-8', txt: 'text/plain;charset=utf-8' };
  function descargar(nombre, datos, ext) {
    var cl = window.claude && typeof window.claude.use === 'function' ? window.claude.use('downloads').catch(function () { return null; }) : Promise.resolve(null);
    return cl.then(function (d) {
      if (d && typeof d.save === 'function') {
        return d.save({ filename: nombre, data: datos }).then(function () { return 'ok'; }, function (e) {
          if (e && e.code === 'declined') return 'no';
          throw e;
        });
      }
      var a = document.createElement('a');
      a.href = URL.createObjectURL(new Blob([datos], { type: TIPOS[ext] }));
      a.download = nombre; a.rel = 'noopener';
      document.body.appendChild(a); a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
      return 'ok';
    });
  }

  /* ===================== interfaz ===================== */
  var BOTONES = [
    ['bloque', 'p', 'Normal', 'Texto normal'], ['bloque', 'h1', 'Título', 'Título'], ['bloque', 'h2', 'Subtítulo', 'Subtítulo'], ['bloque', 'blockquote', 'Cita', 'Cita'], ['|'],
    ['cmd', 'bold', '<b>N</b>', 'Negrita (Ctrl/⌘ + B)'], ['cmd', 'italic', '<i>C</i>', 'Cursiva (Ctrl/⌘ + I)'], ['cmd', 'underline', '<u>S</u>', 'Subrayado (Ctrl/⌘ + U)'], ['cmd', 'strikeThrough', '<s>T</s>', 'Tachado'], ['|'],
    ['cmd', 'insertUnorderedList', '• Lista', 'Lista con viñetas'], ['cmd', 'insertOrderedList', '1. Lista', 'Lista numerada'], ['|'],
    ['enlace', '', 'Enlace', 'Poner o quitar enlace'], ['cmd', 'removeFormat', 'Limpiar', 'Quitar el formato del texto seleccionado'], ['|'],
    ['cmd', 'undo', '↶', 'Deshacer'], ['cmd', 'redo', '↷', 'Rehacer']
  ];
  var MARCO =
    '<div class="tx">' +
    '<aside class="tx-lista" aria-label="Tus textos"><div class="tx-lista-cab"><h2>Textos</h2><button type="button" class="tx-nuevo">+ Nuevo</button></div><ul class="tx-docs"></ul></aside>' +
    '<div class="tx-hoja">' +
    '<p class="tx-vacio" hidden>Aún no hay textos. Pulsa «+ Nuevo» para empezar uno: se guarda solo y lo verás en todos tus dispositivos.</p>' +
    '<div class="tx-doc" hidden>' +
    '<input class="tx-titulo" type="text" placeholder="Título" aria-label="Título del texto" autocomplete="off">' +
    '<div class="tx-barra" role="toolbar" aria-label="Formato">' + BOTONES.map(function (b) {
      return b[0] === '|' ? '<span class="tx-sep" aria-hidden="true"></span>'
        : '<button type="button" data-k="' + b[0] + '" data-v="' + b[1] + '" title="' + b[3] + '" aria-label="' + b[3] + '"' + (b[0] === 'cmd' && /^(bold|italic|underline|strikeThrough|insert)/.test(b[1]) || b[0] === 'bloque' ? ' aria-pressed="false"' : '') + '>' + b[2] + '</button>';
    }).join('') + '</div>' +
    '<div class="tx-enlace" hidden><input type="url" inputmode="url" placeholder="https://…" aria-label="Dirección del enlace"><button type="button" data-e="ok" class="tx-prim">Poner enlace</button><button type="button" data-e="quitar">Quitar enlace</button><button type="button" data-e="no">Cancelar</button></div>' +
    '<div class="tx-editor" contenteditable="true" role="textbox" aria-multiline="true" aria-label="Texto" spellcheck="true" lang="es"></div>' +
    '<div class="tx-pie"><span class="tx-cuenta"></span><span class="tx-estado" role="status"></span></div>' +
    '<div class="tx-descargas"><span>Descargar como</span>' +
    '<button type="button" data-f="docx">Word</button><button type="button" data-f="pdf">PDF</button><button type="button" data-f="md">Markdown</button><button type="button" data-f="html">HTML</button><button type="button" data-f="txt">Texto</button></div>' +
    '<p class="tx-msg" role="status"></p>' +
    '<div class="tx-final"><button type="button" class="tx-borrar">Borrar este texto</button></div>' +
    '</div></div></div>';

  function crear(sec, op) {
    op = op || {};
    var doc = op.doc || document;
    sec.innerHTML = MARCO;
    var q = function (s) { return sec.querySelector(s); };
    var lista = q('.tx-docs'), vacio = q('.tx-vacio'), hoja = q('.tx-doc'), titulo = q('.tx-titulo'), ed = q('.tx-editor'),
      barra = q('.tx-barra'), cuenta = q('.tx-cuenta'), estado = q('.tx-estado'), msg = q('.tx-msg'), barraEnlace = q('.tx-enlace'), campoEnlace = barraEnlace.querySelector('input');
    var alm = op.db ? almacenDb(op.db) : almacenLocal();
    var docs = new Map(), abierto = null, relojes = {}, ultimoCambio = 0, cargado = false, rango = null;
    var LS = 'marasmo-texto-abierto';
    try { abierto = localStorage.getItem(LS); } catch (e) {}

    var uid = function () { return Date.now().toString(36) + Math.random().toString(36).slice(2, 7); };
    var ordenados = function () { return Array.from(docs.values()).sort(function (a, b) { return (a.orden || 0) - (b.orden || 0) || (a.mod || 0) - (b.mod || 0); }); };
    var fechaCorta = function (t) { try { return new Date(t).toLocaleDateString('es-ES', { day: 'numeric', month: 'short' }).replace('.', ''); } catch (e) { return ''; } };

    function pintarLista() {
      var items = ordenados();
      lista.textContent = '';
      items.forEach(function (d, i) {
        var li = document.createElement('li');
        li.setAttribute('aria-current', String(d.id === abierto));
        li.appendChild(MarasmoArrastrar.asa('Arrastrar ' + (d.titulo || 'texto sin título')));
        var b = document.createElement('button'); b.type = 'button'; b.className = 'tx-abrir';
        var t = document.createElement('span'); t.className = 'tx-nombre'; t.textContent = d.titulo || 'Sin título';
        var f = document.createElement('span'); f.className = 'tx-fecha'; f.textContent = fechaCorta(d.mod);
        b.appendChild(t); b.appendChild(f);
        b.addEventListener('click', function () { guardarYa(); abrir(d.id); });
        li.appendChild(b);
        lista.appendChild(li);
      });
      vacio.hidden = !cargado || items.length > 0;
      if (!items.length) hoja.hidden = true;
    }
    MarasmoArrastrar(lista, {
      item: 'li', asa: '.asa', alMover: function (desde, hasta) {
        var items = MarasmoArrastrar.mueve(ordenados(), desde, hasta);
        items.forEach(function (d, i) { if (d.orden !== i + 1) { d.orden = i + 1; escribir(d.id); } });
        pintarLista();
      }
    });

    function contar() {
      var t = (ed.innerText || '').replace(/ /g, ' ').trim();
      var p = t ? t.split(/\s+/).length : 0;
      cuenta.textContent = p + (p === 1 ? ' palabra' : ' palabras') + ' · ' + t.length + ' caracteres';
      ed.classList.toggle('vacio', !t && !ed.querySelector('li'));
    }

    function abrir(id) {
      var d = docs.get(id);
      if (!d) { hoja.hidden = true; abierto = null; pintarLista(); return; }
      abierto = id;
      try { localStorage.setItem(LS, id); } catch (e) {}
      hoja.hidden = false; vacio.hidden = true;
      titulo.value = d.titulo || '';
      ed.innerHTML = limpiar(d.html) || '<p><br></p>';
      barraEnlace.hidden = true; msg.textContent = ''; estado.textContent = ''; borrarListo(false);
      contar(); pintarLista(); estadoBarra();
    }

    function escribir(id) {
      var d = docs.get(id); if (!d) return;
      var datos = { titulo: d.titulo || '', html: d.html || '', mod: d.mod || Date.now(), orden: d.orden || 0 };
      estado.textContent = 'Guardando…';
      alm.poner(id, datos).then(function () { if (!relojes[id]) estado.textContent = 'Guardado'; },
        function () { estado.textContent = 'No se ha podido guardar. Recarga la página.'; });
    }
    function programar() {
      var id = abierto, d = docs.get(id); if (!d) return;
      d.titulo = titulo.value; d.html = limpiar(ed.innerHTML); d.mod = Date.now();
      ultimoCambio = Date.now();
      estado.textContent = 'Guardando…';
      clearTimeout(relojes[id]);
      relojes[id] = setTimeout(function () { relojes[id] = null; escribir(id); }, 700);
    }
    function guardarYa() {
      Object.keys(relojes).forEach(function (id) { if (relojes[id]) { clearTimeout(relojes[id]); relojes[id] = null; escribir(id); } });
    }

    alm.escuchar(function (filas) {
      cargado = true;
      var nuevos = new Map();
      filas.forEach(function (d) {
        var mio = docs.get(d.id);
        nuevos.set(d.id, mio && relojes[d.id] ? mio : d);
      });
      docs.forEach(function (d, id) { if (!nuevos.has(id) && relojes[id]) nuevos.set(id, d); });
      docs = nuevos;
      if (abierto && docs.has(abierto)) {
        var d = docs.get(abierto), enFoco = doc.activeElement === ed || doc.activeElement === titulo;
        if (!relojes[abierto] && !enFoco && Date.now() - ultimoCambio > 4000) {
          if (titulo.value !== (d.titulo || '')) titulo.value = d.titulo || '';
          var limpio = limpiar(d.html) || '<p><br></p>';
          if (limpiar(ed.innerHTML) !== limpiar(d.html)) { ed.innerHTML = limpio; contar(); }
        }
        if (hoja.hidden && visible()) abrir(abierto);
      } else if (abierto && !docs.has(abierto)) {
        abierto = null; hoja.hidden = true;
        if (visible()) elegir();
      } else if (visible()) elegir();
      pintarLista();
    }, function () { estado.textContent = 'Se ha perdido la conexión. Recarga la página.'; });

    function visible() { return !sec.hidden; }
    function elegir() {
      if (abierto && docs.has(abierto)) { if (hoja.hidden) abrir(abierto); return; }
      var primero = ordenados()[0];
      if (primero) abrir(primero.id); else { hoja.hidden = true; pintarLista(); }
    }

    q('.tx-nuevo').addEventListener('click', function () {
      guardarYa();
      var id = uid(), max = ordenados().reduce(function (m, d) { return Math.max(m, d.orden || 0); }, 0);
      docs.set(id, { id: id, titulo: '', html: '', mod: Date.now(), orden: max + 1 });
      escribir(id); abrir(id); titulo.focus();
    });

    titulo.addEventListener('input', function () { programar(); var n = lista.querySelector('[aria-current="true"] .tx-nombre'); if (n) n.textContent = titulo.value || 'Sin título'; });
    titulo.addEventListener('keydown', function (e) { if (e.key === 'Enter') { e.preventDefault(); ed.focus(); } });
    ed.addEventListener('input', function () { programar(); contar(); estadoBarra(); });
    ed.addEventListener('blur', function () { guardarYa(); });
    window.addEventListener('pagehide', guardarYa);
    document.addEventListener('visibilitychange', function () { if (document.hidden) guardarYa(); });
    ed.addEventListener('focus', function () {
      try { document.execCommand('defaultParagraphSeparator', false, 'p'); document.execCommand('styleWithCSS', false, false); } catch (e) {}
    });

    // Pegar y soltar: siempre pasan por la limpieza.
    function meter(dt) {
      var h = dt.getData('text/html'), t = dt.getData('text/plain');
      if (h) document.execCommand('insertHTML', false, limpiar(h));
      else if (t) document.execCommand('insertText', false, t);
    }
    ed.addEventListener('paste', function (e) { if (!e.clipboardData) return; e.preventDefault(); meter(e.clipboardData); });
    ed.addEventListener('drop', function (e) { if (!e.dataTransfer) return; e.preventDefault(); meter(e.dataTransfer); });

    // Selección (dentro de un shadow root, Chrome la da el propio root).
    function seleccion() { try { return (doc.getSelection && doc.getSelection()) || document.getSelection(); } catch (e) { return document.getSelection(); } }
    function guardarRango() {
      var s = seleccion();
      if (s && s.rangeCount && ed.contains(s.getRangeAt(0).commonAncestorContainer)) rango = s.getRangeAt(0).cloneRange();
    }
    function recuperarRango() {
      ed.focus();
      if (!rango) return;
      var s = seleccion();
      try { s.removeAllRanges(); s.addRange(rango); } catch (e) {}
    }
    ['keyup', 'mouseup', 'touchend', 'input'].forEach(function (t) { ed.addEventListener(t, function () { guardarRango(); estadoBarra(); }); });
    document.addEventListener('selectionchange', function () { if (doc.activeElement === ed) { guardarRango(); estadoBarra(); } });

    function estadoBarra() {
      var bloque = '';
      try { bloque = String(document.queryCommandValue('formatBlock') || '').toLowerCase().replace(/[<>]/g, ''); } catch (e) {}
      barra.querySelectorAll('button[aria-pressed]').forEach(function (b) {
        var on = false;
        try { on = b.dataset.k === 'bloque' ? bloque === b.dataset.v || (b.dataset.v === 'p' && (bloque === 'p' || bloque === 'div' || bloque === '')) : document.queryCommandState(b.dataset.v); } catch (e) {}
        b.setAttribute('aria-pressed', String(!!on));
      });
    }

    barra.addEventListener('mousedown', function (e) { if (e.target.closest('button')) e.preventDefault(); });
    barra.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      recuperarRango();
      if (b.dataset.k === 'bloque') document.execCommand('formatBlock', false, '<' + b.dataset.v + '>');
      else if (b.dataset.k === 'enlace') return abrirEnlace();
      else document.execCommand(b.dataset.v, false, null);
      if (b.dataset.v === 'removeFormat') document.execCommand('unlink', false, null);
      guardarRango(); programar(); contar(); estadoBarra();
    });

    function enlaceActual() {
      var s = seleccion(), n = s && s.rangeCount ? s.getRangeAt(0).startContainer : null;
      while (n && n !== ed) { if (n.nodeType === 1 && n.tagName === 'A') return n; n = n.parentNode; }
      return null;
    }
    function abrirEnlace() {
      guardarRango();
      var a = enlaceActual();
      campoEnlace.value = a ? a.getAttribute('href') : '';
      barraEnlace.hidden = false; campoEnlace.focus();
    }
    function ponerEnlace() {
      var url = urlSegura(campoEnlace.value);
      if (!url) { campoEnlace.focus(); msg.textContent = 'Escribe una dirección web válida (por ejemplo, xataka.com).'; return; }
      msg.textContent = '';
      barraEnlace.hidden = true;
      recuperarRango();
      var s = seleccion();
      if (s && s.rangeCount && !s.getRangeAt(0).collapsed) document.execCommand('createLink', false, url);
      else document.execCommand('insertHTML', false, '<a href="' + esc(url) + '">' + esc(campoEnlace.value.trim()) + '</a>&nbsp;');
      programar();
    }
    barraEnlace.addEventListener('click', function (e) {
      var b = e.target.closest('button'); if (!b) return;
      if (b.dataset.e === 'ok') return ponerEnlace();
      barraEnlace.hidden = true; msg.textContent = '';
      recuperarRango();
      if (b.dataset.e === 'quitar') {
        var a = enlaceActual();
        if (a) { var r = document.createRange(); r.selectNodeContents(a); var s = seleccion(); s.removeAllRanges(); s.addRange(r); }
        document.execCommand('unlink', false, null); programar();
      }
    });
    campoEnlace.addEventListener('keydown', function (e) {
      if (e.key === 'Enter') { e.preventDefault(); ponerEnlace(); }
      if (e.key === 'Escape') { barraEnlace.hidden = true; recuperarRango(); }
    });
    ed.addEventListener('click', function (e) {
      var a = e.target.closest && e.target.closest('a');
      if (a && (e.metaKey || e.ctrlKey)) { e.preventDefault(); var w = document.createElement('a'); w.href = a.href; w.target = '_blank'; w.rel = 'noopener noreferrer'; w.click(); }
    });

    // Descargas
    q('.tx-descargas').addEventListener('click', function (e) {
      var b = e.target.closest('button[data-f]'); if (!b || !abierto) return;
      guardarYa();
      var f = b.dataset.f, t = titulo.value.trim(), html = limpiar(ed.innerHTML), bs = bloques(html), datos;
      try {
        if (f === 'docx') datos = aDocx(t, bs);
        else if (f === 'pdf') datos = aPdf(t, bs);
        else if (f === 'md') datos = aMarkdown(t, bs);
        else if (f === 'html') datos = aHtml(t, html);
        else datos = aTexto(t, bs);
      } catch (err) { msg.textContent = 'No se ha podido preparar el archivo.'; return; }
      var base = (t || 'texto').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80) || 'texto';
      msg.textContent = 'Preparando la descarga…';
      descargar(base + '.' + f, datos, f).then(function (r) {
        msg.textContent = r === 'ok' ? 'Descargado: ' + base + '.' + f : '';
      }, function (err) {
        msg.textContent = err && err.code === 'host_unavailable' ? 'Esta app no puede guardar archivos aquí: ábrela en el navegador o en el ordenador.'
          : err && err.code === 'rate_limited' ? 'Espera un momento y vuelve a pulsar.' : 'No se ha podido descargar el archivo.';
      });
    });

    // Borrar en dos pasos
    var borrar = q('.tx-borrar'), relojBorrar;
    function borrarListo(si) {
      clearTimeout(relojBorrar);
      borrar.classList.toggle('seguro', si);
      borrar.textContent = si ? '¿Seguro? Pulsa otra vez para borrarlo' : 'Borrar este texto';
      if (si) relojBorrar = setTimeout(function () { borrarListo(false); }, 3500);
    }
    borrar.addEventListener('click', function () {
      if (!borrar.classList.contains('seguro')) return borrarListo(true);
      borrarListo(false);
      var id = abierto, lista = ordenados(), i = lista.findIndex(function (d) { return d.id === id; });
      clearTimeout(relojes[id]); relojes[id] = null;
      docs.delete(id);
      alm.quitar(id).catch(function () { estado.textContent = 'No se ha podido borrar. Recarga la página.'; });
      var sig = lista[i + 1] || lista[i - 1];
      abierto = null;
      if (sig && sig.id !== id) abrir(sig.id); else { hoja.hidden = true; pintarLista(); }
    });

    return { mostrar: function () { elegir(); pintarLista(); } };
  }

  crear.limpiar = limpiar; crear.bloques = bloques;
  crear.exportar = { docx: aDocx, pdf: aPdf, md: aMarkdown, html: aHtml, txt: aTexto };
  return crear;
})();
