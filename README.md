# Mareas Infernales 2.0

[Jugar en el navegador](https://dgianninoto.github.io/marea-infernal/)

Primera version 3D liviana publicada desde la rama main mediante GitHub Pages.

- HTML: index.html.
- CSS: css/estilos.css.
- JavaScript: js/, separado por responsabilidades.
- Modelos web: assets/3d/. El conjunto GLB pesa aproximadamente 6,7 MB.
- Three.js 0.181.2: vendor/three/, con su licencia. No requiere CDN ni node_modules.

WASD/flechas para moverse, raton para apuntar, Espacio para esquivar, I para
inventario, E para cofres y portales, Esc para pausar. Hay cuatro clases con
sus habilidades: Barbaro, Arquero, Mago y Nigromante.

Para probar esta carpeta localmente, servirla por HTTP; por ejemplo, ejecutar
python -m http.server 8000 y abrir http://localhost:8000/. No abrir index.html
mediante file://. La version publicada usa rutas relativas al repositorio.

El ranking se guarda en el dispositivo. Los modelos detallados y herramientas
de Blender se mantienen en el proyecto de desarrollo y no se descargan al jugar.
Las versiones anteriores siguen disponibles en el historial Git.

Build web: 3881ce5e41c7. Perfil de modelos: web-low.

El santuario queda fuera del area jugable desde el primer escalon hasta la muralla.
No se permiten apariciones ni teletransportes detras del altar.
