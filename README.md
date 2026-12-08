# BIOBUZZ – Simulador de Match

Simulador 3D en el navegador para practicar el TELEOP (2:00) de **BIOBUZZ** (FIRST Tech Challenge, temporada 2026‑27, Manual TU12).
Configuras los parámetros de tu lanzador y de tu robot, conduces una caja genérica con ruedas durante 2 minutos y al final ves el puntaje del equipo.

## Cómo usarlo

**Jugar en línea:** https://churrasco77taylorsversion-hash.github.io/biobuzz-simulador/

O bien, descarga el repositorio y abre `index.html` con doble clic (Chrome, Edge o Firefox). No necesita servidor ni internet.

## Qué incluye

- **Parámetros de lanzamiento:** altura, ángulo, offset de mira, diámetro y RPM del flywheel, coeficiente de arrastre y desviaciones estándar de velocidad, ángulo y mira. Una gráfica lateral muestra a qué distancia conviene tirar.
- **Parámetros del robot:** velocidad máxima, aceleración, velocidad de giro y tiempo entre lanzamientos.
- **Campo 3D** con las medidas del manual: HIVE con TIP biestable, 4 FLOWERS, GARDENS, LOADING ZONES y elementos (40 POLLEN, NECTAR rojo y azul).
- **Física del tiro** con gravedad y arrastre cuadrático; entrada limpia, rebote en el borde o fallo según el pentágono de la abertura de la CELL.
- **Reglas:** TIP vacía la CELL y libera un NECTAR en tu LOADING ZONE; a 1:00 entra todo el NECTAR restante; NECTAR en FLOWER antes de 1:00 = MAJOR FOUL (G410); máximo 4 elementos (G407); no se puede controlar NECTAR rival (G408).
- **Puntaje** según la tabla 10‑2 (TIP 20, CELL 2, bonus NECTAR inferior 5, FLOWER propia 2, GARDEN 1, PARK 5) y RP de POLLINATOR.
- Tres cámaras (piloto, seguimiento, cenital), minimapa, trayectoria prevista y sonidos de match.

## Controles

| Tecla | Acción |
|---|---|
| W A S D | Mover (relativo a la cámara) |
| Q / E, ← / → | Girar |
| Espacio | Lanzar |
| I | Intake on/off |
| R | Colocar en la FLOWER de enfrente |
| G | Soltar elemento al piso |
| Tab | Rotar orden de la carga |
| ↑ / ↓ | RPM ±100 en vivo |
| C | Cambiar cámara |
| T | Mostrar/ocultar trayectoria |
| P / Esc | Pausa |

Gamepad: stick izq. mover, stick der. girar, RT/A lanzar, X colocar, B soltar, Y rotar, LB intake, cruceta ↑↓ RPM, Start pausa.

## Supuestos

- Velocidad de salida = ½ · π · D · RPM / 60 (un flywheel).
- Masa del POLLEN 25 g; masa del NECTAR 45 g (no figura en el manual).
- La masa necesaria para un TIP no está en el manual: es ajustable (150 g por defecto).
- Un solo robot rojo, sin compañero ni rivales, sin período AUTO.

## Archivos

- `index.html` – interfaz (ajustes, HUD, resultados)
- `sim.js` – motor: campo 3D, física, reglas y puntaje
- `three.min.js` – [three.js](https://threejs.org) r159 (licencia MIT)

Proyecto no oficial; BIOBUZZ y FIRST son marcas de sus respectivos dueños.
