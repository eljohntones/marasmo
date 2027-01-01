# Marasmo utilitario

Varias apps personales en una sola web que funciona en el móvil y en el ordenador, sin servidor y sin conexión:

| Bloque | Archivo | Qué es |
|---|---|---|
| Trabajo | `trabajo.html` | Curródromo (jornada, tareas rápidas, avisos del mes), Autónomo Paradise (encargos, entrega, factura, cobro), Agenda, Teleprompter (`teleprompter.html`, copia de eljohntones/teleprompter con los guiones sincronizados) y Textos (procesador sencillo con descarga en Word, PDF, Markdown, HTML y texto) |
| Bitácora | `bitacora.html` | Diario breve: línea rápida («peli Arrebato»), cuaderno por meses con búsqueda, el año en un mosaico y categorías, grupos y estados editables. Un documento por día en `bitacora/dias/…` |
| Familia | `familia.html` | El familiómetro: compra, citas médicas, agenda, menú semanal, teléfonos y notas |
| Bebé | `bebe.html` | Diario del bebé: tareas, lactancia, peso y talla, pañales, sueño, salud |
| Lecturas | `lecturas.html` | Lecturódromo: lista de lecturas (tipo, título y casillas que se gestionan desde la app), The Excel (con títulos de columna editables y un punto para señalar una línea) y notas |
| Listas | `listas.html` | Listas propias (cada una, una pestaña que se crea, renombra, mueve y borra) con elementos que se tachan |
| Apps | `apps.html` | Catálogo de todas las apps creadas, dentro y fuera de Marasmo, con «Abrir» y «Modificar» (recuadro con la petición empezada; abre una sesión nueva de Claude con el texto y el repositorio, o la copia para esta conversación). La lista está en `APPS`, dentro del propio archivo |
| Magia | `magia.html` | Lista de trucos: título, enlace, estudiado y categoría (las categorías se pueden añadir, renombrar y quitar) |

## Regla de oro: este repositorio es público

GitHub Pages gratis exige repositorio público. **Nada personal puede entrar en el código ni en el historial**: ni nombres, ni teléfonos, ni correos, ni copias de seguridad (`.gitignore` ya excluye `mis-datos*.json` y `marasmo-copia-*.json`). Tus datos viven en tu navegador y, si lo activas, en tu propio Firebase.

## Cómo funciona

- **Local primero.** Todo se guarda en `localStorage` del navegador (`js/shim.js`). Funciona sin conexión.
- **Instalable.** `manifest.webmanifest` + `sw.js`. En el móvil: menú del navegador → «Añadir a pantalla de inicio».
- **Pestañas a tu gusto.** Todas las pestañas (las de arriba y las de dentro de cada bloque) se mueven arrastrándolas (en el móvil, manteniéndolas pulsadas) y se renombran con doble clic.
- **Ordenar arrastrando.** Las listas tienen un asa (⠿) para mover filas con el ratón o con el dedo (`js/arrastrar.js`).
- **Pestaña default.** El botón del título de cada bloque crea una pestaña propia con una tabla de cinco líneas y tres columnas: nombre, títulos, celdas, líneas, número de columnas (1 a 6), punto delante y apuntes se cambian desde la app (`js/tablas.js`, datos en `tablas-<bloque>/…`).
- **Copia de seguridad.** ⚙ → «Descargar copia» / «Importar copia» (un `.json`).
- **Sincronización opcional.** ⚙ → pega la configuración de tu proyecto de Firebase y entra con correo y contraseña. Los datos van a `users/<tu uid>/docs/…` y las reglas (`firestore.rules`) impiden que nadie más los lea. La configuración se guarda solo en tu navegador, nunca en el repo.
- **Nombres de la familia.** En Familia → Notas → «Quién sale en citas y agenda». Se guardan con tus datos, no en el código.

## Apuntes de Claude

Claude no puede entrar en los datos, pero puede preparar un enlace que los añade: `https://eljohntones.github.io/marasmo/#apunte=<base64url de un JSON>`. Al abrirlo, Marasmo enseña lo que trae y solo lo guarda al pulsar «Añadir» (`js/apuntes.js`). Nunca cambia ni borra lo que ya hay, y abrir dos veces el mismo enlace no duplica nada. También se puede pegar en ⚙ → «Apuntes de Claude». Lo que va detrás de `#` no se envía al servidor, pero quien tenga el enlace puede leerlo: no se guarda en el repositorio ni se comparte.

```json
{ "v": 1, "id": "identificador-nuevo", "cosas": [
  { "en": "bitacora", "dia": "2030-01-31", "categoria": "Peli", "texto": "Título", "estado": "Terminado", "nota": "" },
  { "en": "agenda", "texto": "Qué", "dia": "2030-01-31", "hora": "10:30", "nota": "Dónde", "quien": "" },
  { "en": "tarea", "jornada": "Completa", "texto": "Tarea", "hora": "09:00", "tiempo": "1 h", "enlace": "" },
  { "en": "rapida", "texto": "Tarea rápida" },
  { "en": "lista", "lista": "Nombre de la lista", "texto": "Elemento", "enlace": "" }
] }
```

- `id`: distinto en cada enlace (4 a 40 letras, números o guiones). Máximo 60 cosas.
- Solo son obligatorios `en` y `texto` (más `jornada` en `tarea` y `lista` en `lista`). Sin `dia`, la Bitácora usa el día en que se abre el enlace: mejor ponerlo siempre.
- `jornada`: Completa, Media o Casa, o el nombre que tenga ahora la pestaña. Si la lista no existe, se crea.

Para sacar el enlace, con el JSON en `a.json`:

```bash
python3 -c "import base64,json;print('https://eljohntones.github.io/marasmo/#apunte='+base64.urlsafe_b64encode(json.dumps(json.load(open('a.json')),ensure_ascii=False,separators=(',',':')).encode()).decode().rstrip('='))"
```

## Configurar Firebase (una vez, gratis)

1. <https://console.firebase.google.com> → **Crear proyecto** (sin Google Analytics).
2. **Authentication** → Comenzar → *Sign-in method* → activa **Correo electrónico/contraseña** (y Google si quieres).
3. Authentication → **Settings → Authorized domains** → añade `TU-USUARIO.github.io`.
4. **Firestore Database** → Crear base de datos (región `eur3`, modo producción) → pestaña **Reglas** → pega `firestore.rules` → **Publicar**.
5. Configuración del proyecto → **Tus apps → Web (`</>`)** → registra la app y copia el bloque `firebaseConfig`.
6. En la app: ⚙ → pega el bloque → **Guardar configuración** → **Crear cuenta**. En los demás dispositivos: pega lo mismo y pulsa **Entrar**.

## Actualizar

Cualquier cambio en la rama `main` se publica solo en 1-2 minutos. Con conexión, recargar la app trae la versión nueva (`sw.js` va primero a la red y usa la copia guardada solo sin conexión). Para forzar a todos los móviles a refrescar caché tras un cambio grande, sube el número de `VERSION` en `sw.js` y en `js/shell.js`.

## Añadir otro bloque

1. Crea `lo-que-sea.html` (puede usar `claude.use('db')` de `js/shim.js` tal cual, o `localStorage`).
2. Añádelo a `MODS` en `js/shell.js` y a `CORE` en `sw.js`.

## Probar en local

```bash
python3 -m http.server 8000   # y abrir http://localhost:8000
```
