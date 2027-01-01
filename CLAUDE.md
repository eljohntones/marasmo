# Instrucciones para trabajar en este repositorio

- La pestaña **Apps** (`apps.html`) es el catálogo de todo lo que creamos para Herbert, dentro y fuera de Marasmo. Cada app nueva, o cada cambio de nombre, enlace o descripción de una existente, actualiza su entrada en la lista `APPS` de ese archivo, con un `contexto` que diga dónde vive el código.
- Cada versión nueva sube `VERSION` en `sw.js` y en `js/shell.js`.
- Los cambios van en una rama con su pull request; se fusionan en `main` solo cuando Herbert lo pide.
- Si Herbert pide apuntar o añadir algo en Marasmo (Bitácora, Agenda, tareas, tareas rápidas o Listas), no se toca el código: se le da un enlace `#apunte=…` como explica el README en «Apuntes de Claude». Si cambia el formato de los datos de uno de esos bloques, hay que actualizar también `js/apuntes.js`.
