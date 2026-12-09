<img src="logo.png" width="110" alt="Logo del equipo">

# Redstoners Biobuzz Season Simulator

Simulador del match BIOBUZZ (FTC 2026‑27) del equipo Redstoners. Interfaz en inglés por defecto, con botón para cambiar a español, y modo claro u oscuro.

Simulador 3D en el navegador para practicar el TELEOP (2:00) de **BIOBUZZ** (FIRST Tech Challenge, temporada 2026‑27, Manual TU12).
Configuras los parámetros de tu lanzador y de tu robot, conduces una caja genérica con ruedas durante 2 minutos y al final ves el puntaje del equipo.

## Cómo usarlo

**Jugar en línea:** https://churrasco77taylorsversion-hash.github.io/biobuzz-simulador/

O bien, descarga el repositorio y abre `index.html` con doble clic (Chrome, Edge o Firefox). No necesita servidor ni internet.

## Qué incluye

- **Planificador de estrategia (página de inicio):** indicas alianza, si tu robot tiene shooter, qué AUTO hará (ninguno, LEAVE + PARK o lanzar + PARK), si alcanza a colocar en las FLOWERS, si saca POLLEN de su base y qué tiene tu compañero. Te devuelve el rol recomendado, la posición inicial legal (G304), la ruta del AUTO, los puntos de tiro ① ②, el ciclo del TELEOP, el plan del último minuto, el reparto con la alianza, el puntaje estimado y los RP alcanzables, todo dibujado en un mapa. Con «Ver a mi robot jugarlo» o «Ver la alianza completa» el plan se juega solo, sin conducir: AUTO de 30 s (con LEAVE, AUTO PARK y TIP), transición, TELEOP y final, con las rutas dibujadas en el campo y velocidad 1×, 2× o 4×.
- **Parámetros de lanzamiento:** altura, ángulo, offset de mira, diámetro y RPM del flywheel, coeficiente de arrastre y desviaciones estándar de velocidad, ángulo y mira. Una gráfica lateral muestra a qué distancia conviene tirar.
- **Parámetros del robot:** velocidad máxima (m/s), aceleración (m/s²), velocidad de giro, tiempo entre lanzamientos, tiempo para agarrar cada pelota del piso y tiempo para colocar en una FLOWER.
- **Tracción:** Mecanum Drive (se mueve en cualquier dirección) o Tank Drive (solo avanza/retrocede y gira, con orugas).
- **Recolección:** automática (intake siempre encendido), manual (recoge solo mientras mantienes Shift/J) o sin recolección del piso (solo saca POLLEN de las FLOWERS).
- **Piezas que puede agarrar:** ambas, solo POLLEN o solo NECTAR.
- **Estrategia al final del match:** mapa con el recorrido, tiros (limpios, fallos, borde) y recogidas, estadísticas (precisión, ciclos, distancia, tiempo detenido) y recomendaciones para el equipo.
- **Bots opcionales:** compañero rojo, 2 rivales azules o match completo 2 vs 2, con nivel fácil, normal o difícil. Los bots recogen, lanzan a su HIVE, colocan NECTAR en las FLOWERS después de 1:00 y vuelven a hacer PARK al final.
- **Campo 3D** con las medidas del manual: HIVE con TIP biestable, 4 FLOWERS, GARDENS, LOADING ZONES y elementos (40 POLLEN, NECTAR rojo y azul).
- **Física del tiro** con gravedad y arrastre cuadrático; entrada limpia, rebote en el borde o fallo según el pentágono de la abertura de la CELL.
- **Reglas:** TIP vacía la CELL y libera un NECTAR en tu LOADING ZONE; a 1:00 entra todo el NECTAR restante; NECTAR en FLOWER antes de 1:00 = MAJOR FOUL (G410); máximo 4 elementos (G407); no se puede controlar NECTAR rival (G408).
- **Puntaje** según la tabla 10‑2 (TIP 20, CELL 2, bonus NECTAR inferior 5, FLOWER propia 2, GARDEN 1, PARK 5) y RP de POLLINATOR.
- Cuatro cámaras (piloto, seguimiento, cenital y público) con zoom y giro de la vista, minimapa, trayectoria prevista y sonidos de match.

## Controles

| Tecla | Acción |
|---|---|
| W A S D | Mover relativo a la cámara (Mecanum) · en Tank: W/S avanzar, A/D girar |
| Q / E, ← / → | Girar |
| Espacio | Lanzar |
| I | Intake on/off (modo automático) |
| Shift / J (mantener) | Recoger (modos manual y sin piso) |
| R | Colocar en la FLOWER de enfrente |
| G | Soltar elemento al piso |
| Tab | Rotar orden de la carga |
| ↑ / ↓ | RPM ±100 en vivo |
| 1 – 4 / C | Elegir o recorrer cámaras |
| Rueda del mouse / + − | Zoom |
| Arrastrar con el mouse | Girar la vista (doble clic o 0 para restablecer) |
| T | Mostrar/ocultar trayectoria |
| P / Esc | Pausa |

Gamepad: stick izq. mover, stick der. girar, RT/A lanzar, X colocar, B soltar, Y rotar, LB intake, cruceta ↑↓ RPM, cruceta ←→ zoom, Back cámara, Start pausa.

## Supuestos

- Velocidad de salida = ½ · π · D · RPM / 60 (un flywheel).
- Masa del POLLEN 25 g; masa del NECTAR 45 g (no figura en el manual).
- La masa necesaria para un TIP no está en el manual: es ajustable (150 g por defecto).
- Los bots usan un lanzador fijo (65°, 2350 RPM, flywheel de 90 mm). No se simula el período AUTO.

## Archivos

- `index.html` – interfaz (ajustes, HUD, resultados)
- `sim.js` – motor: campo 3D, física, reglas y puntaje
- `three.min.js` – [three.js](https://threejs.org) r159 (licencia MIT)

Proyecto no oficial; BIOBUZZ y FIRST son marcas de sus respectivos dueños.
