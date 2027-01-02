# Mareas Infernales 2.0

[Jugar en el navegador](https://dgianninoto.github.io/marea-infernal/)

Juego 2.5D con cuatro personajes, 50 oleadas y desafío final. Personajes, enemigos,
jefes y habilidades ilustrados sobre escenarios 3D con cámara isométrica.
La rama `main` se publica mediante GitHub Pages. La versión del paquete está en
`release.json`.

## Archivos

- `index.html`: estructura de menús y HUD, incluida la distribución final de sus paneles.
- `css/estilos.css` y `css/interfaz.css`: presentación y adaptación a móviles y calidades.
- `css/character-selection.css`, `js/character-selection.js` y `assets/ui/camp-selection/`: selección sobre la portada animada de la fogata.
- `js/mecanica.js`: estado, simulación, equipo e inventario.
- `js/personajes.js`, `js/nigromante.js`, `js/enemigos.js` y `js/jefes.js`: combate y habilidades.
- `js/interfaz.js`: navegación y comportamiento de la interfaz.
- `js/boot3d.js` y `js/arena3d.js`: carga y representación gráfica.
- Otros módulos de `js/`: efectos, animación, controles, escenarios, audio y ranking.
- `assets/art/`: sprites de ocho direcciones y texturas de las cuatro calidades.
- `assets/3d/`: únicamente el escenario isométrico y sus límites; los actores usan sprites 2D.
- `vendor/three/`: Three.js 0.181.2 y su licencia; no necesita CDN ni `node_modules`.

Los scripts clásicos de simulación comparten funciones globales y se cargan en el
orden de `index.html`. La representación gráfica usa módulos ES independientes.
El dibujo ilustrado es el único estilo de personajes, enemigos, jefes e invocaciones.
Las opciones anteriores del debug y los parámetros para activar sus modelos 3D
se retiraron junto con sus archivos. La calidad gráfica y el zoom siguen disponibles.

## Uso

Jugar abre la portada de la fogata: al seleccionar un personaje se pone de pie,
muestra sus habilidades y habilita el botón para entrar. Otro personaje se elige
tocándolo o usando las flechas del teclado. Enter/Espacio seleccionan, y Esc vuelve
al menú. La dificultad comienza en Normal. La selección se dibuja con capas 2D;
no necesita renderizar la arena detrás de la ilustración.

Servir esta carpeta por HTTP, por ejemplo con `python -m http.server 8000`, y abrir
`http://localhost:8000/`. Abrir `index.html` mediante `file://` impide cargar los modelos.

WASD o flechas para moverse, ratón para apuntar, Espacio para esquivar, I/F para
inventario, E para cofres y portales, y Esc para pausar. Las habilidades atacan
automáticamente. En móviles se muestran controles táctiles.

La calidad inicial es **Equilibrada**, salvo que el dispositivo tenga una elección
guardada. Ligera, Equilibrada, Alta y Ultra coordinan personajes, enemigos y escenario.
Las texturas de otras calidades se solicitan al seleccionarlas; el tamaño completo
del repositorio no representa la descarga inicial. Los originales detallados y los
prototipos pausados se conservan en el proyecto de desarrollo.

La configuración pública del ranking está en `js/ranking-config.js`; su consulta,
en `js/ranking-global.js`. Las preferencias y puntuaciones locales se guardan en el
dispositivo. No se incluyen credenciales privadas.

Las galerías SVG, el registro de animación v02, los modelos de actores y sus materiales
anteriores fueron retirados del paquete. Las versiones anteriores siguen disponibles en Git.
La limpieza se revisó mediante análisis de sintaxis, dependencias y referencias,
sin ejecutar partidas, navegador ni pruebas de GPU. La revisión funcional queda a
cargo del usuario.
