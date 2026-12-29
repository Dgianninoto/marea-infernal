# Mareas Infernales 2.0

[Jugar en el navegador](https://dgianninoto.github.io/marea-infernal/)

Version 2.5D con personajes, enemigos y jefes ilustrados sobre escenarios 3D. Publicada desde la rama main mediante GitHub Pages.

- HTML: index.html.
- CSS: css/estilos.css y css/interfaz.css.
- JavaScript: js/, separado por responsabilidades.
- Modelos web: assets/3d/. El conjunto GLB pesa aproximadamente 6,7 MB.
- Three.js 0.181.2: vendor/three/, con su licencia. No requiere CDN ni node_modules.

WASD/flechas para moverse, raton para apuntar, Espacio para esquivar, I para
inventario, E para cofres y portales, Esc para pausar. Hay cuatro clases con
sus habilidades: Barbaro, Arquero, Mago y Nigromante.

Para probar esta carpeta localmente, servirla por HTTP; por ejemplo, ejecutar
python -m http.server 8000 y abrir http://localhost:8000/. No abrir index.html
mediante file://. La version publicada usa rutas relativas al repositorio.

Puntuaciones permite consultar el ranking global original por dificultad y el ranking local.
Las partidas de esta version conservan su guardado en el dispositivo. Los modelos detallados y herramientas
de Blender se mantienen en el proyecto de desarrollo y no se descargan al jugar.
Las versiones anteriores siguen disponibles en el historial Git.

Build web: 317c4803666a. Perfil de modelos: web-low.

La actualizacion incorpora los cuatro heroes animados, enemigos y ocho jefes pintados,
cuatro escenarios con texturas ilustradas, efectos de habilidades, cofres y portal.
Incluye el menu renovado y doce iconos de habilidad, inventario adaptable, dificultad
Normal inicial, indicador de esquive separado de experiencia y herramientas temporales
ocultas bajo el simbolo de configuracion de la esquina superior izquierda.

Los avisos de salto, lluvia de fuego, rayos y maniobra del trio final tienen senales
visibles; los proyectiles peligrosos cuentan con prioridad visual. La calidad visual
puede elegirse entre Automatica, Ligera, Equilibrada y Alta.

La publicacion se reviso mediante sintaxis y referencias de recursos. La comprobacion
de funcionamiento en una partida web queda pendiente del usuario; no se ejecutaron
pruebas pesadas para preparar esta entrega.

El santuario queda fuera del area jugable desde el primer escalon hasta la muralla.
No se permiten apariciones ni teletransportes detras del altar.

Configuracion publica del ranking: js/ranking-config.js. Consulta y estados de
conexion: js/ranking-global.js. Global aparece por defecto; Local conserva su
propio borrado. La correccion del limite del santuario sigue incluida.
