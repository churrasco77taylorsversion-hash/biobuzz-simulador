<img src="logo.png" width="110" alt="Logo del equipo">

# Redstoners Biobuzz Season Simulator

Herramienta del equipo Redstoners para **reuniones de alianza** en BIOBUZZ (FIRST Tech Challenge 2026‑27, Manual TU12). Sirve para armar en 2 minutos, con el compañero, el plan del match con datos medidos: quién lanza, dónde arranca cada robot, qué hace en AUTO, en TELEOP y al final, y cuántos puntos y RP se pueden esperar.

Interfaz en inglés por defecto, con botón para cambiar a español, y modo claro u oscuro. Funciona en el celular.

**Abrir en línea:** https://churrasco77taylorsversion-hash.github.io/biobuzz-simulador/

También puedes descargar el repositorio y abrir `index.html` con doble clic (Chrome, Edge o Firefox).

## Secciones

- **Plan del match:** eliges el match, la alianza (roja o azul), tu robot y el compañero. Te devuelve:
  - una hoja con el puntaje típico y su rango (bajo y alto) y los RP alcanzables (SWARM, POLLINATOR 1 y 2);
  - un mapa con los dos robots: posición inicial legal (G304), ruta del AUTO, ciclo del TELEOP, puntos de tiro ① ②, FLOWER asignada, zona de trabajo de cada uno y lugar de PARK;
  - una tarjeta por robot (Inicio, AUTO, TELEOP, De 1:00 al final) y los acuerdos de alianza.

  Botones:
  - **Compartir link**: tu compañero abre el mismo plan, con su robot como "nuestro".
  - **Imprimir / PDF**: imprime solo la hoja del plan.
  - **Ver el plan en 3D**: animación autónoma de los dos robots. El motor 3D se carga solo cuando lo pides.
- **Comparar:** todos los repartos de roles posibles (shooter, alimentador, GARDEN + FLOWERS, apoyo), ordenados por puntaje, con TIPS y RP. Puedes elegir cualquiera para el plan. Incluye los puntos por minuto de cada robot en cada mecanismo.
- **Equipos:** un perfil por robot: el tuyo y cada compañero que scoutees. Guarda shooter, AUTO y su confiabilidad, intake de piso, si saca de las FLOWERS, si llega arriba, qué piezas maneja, tiempo de ciclo, precisión, velocidad y rango de tiro. Cada dato indica si es *estimado*, *ingresado*, *cronometrado* o *calibrado*. Los perfiles se exportan e importan en JSON.
- **Lanzador:** anotas tiros reales (distancia, RPM, cuántos entraron de cuántos) y la herramienta:
  - ajusta la eficiencia real del flywheel, con física de tiro con arrastre;
  - avisa si las filas no concuerdan entre sí;
  - marca las distancias a las que el ángulo del hood no permite que la pieza caiga en la CELL;
  - genera una tabla distancia → RPM lista para copiar en Java (`SHOT_TABLE`);
  - aplica la precisión y el rango medidos a tu perfil.
- **Cronómetro:** pensado para el celular en la práctica. Botones grandes: Nuevo ciclo, Cargado, Entró, Falló, Deshacer. Calcula el ciclo promedio, el mejor, la desviación, el tiempo de recoger y de anotar, la precisión y el ciclo normalizado a 4 piezas. Las sesiones se guardan, se exportan en CSV y se aplican al perfil.

## Modelo de puntaje (supuestos)

- TELEOP de 120 s, menos 7 s para ir al PARK (24 s si también coloca en la FLOWER) y 4 s de margen.
- Un shooter anota `ciclos × 4 × precisión`; con alimentador su ciclo baja al 72 %. El GARDEN se llena hasta 24 piezas. Tope de 56 piezas lanzadas por alianza.
- TIP: la primera necesita 1 pieza si el AUTO no la logró; las siguientes, 6 POLLEN (150 g; la masa para un TIP no está en el manual).
- AUTO: LEAVE 3 + AUTO PARK 5, multiplicados por la confiabilidad. La probabilidad de TIP en AUTO es `confiabilidad × (1 − (1 − precisión)⁴)`.
- Escenarios: bajo = precisión ×0,8 y ciclo ×1,2; alto = precisión ×1,12 y ciclo ×0,88.
- La animación 3D muestra la idea del plan con fallos al azar; no predice el match.

## Datos

Todo se guarda en el navegador (localStorage). Para pasarlo a otro dispositivo, exporta los equipos o comparte el link del plan.

## Archivos

- `index.html`: estructura y estilos (incluye la hoja para imprimir).
- `app.js`: perfiles, motor de plan de alianza, comparador, calibración y cronómetro.
- `sim.js`: motor 3D de la animación (campo, física, robots autónomos con A*).
- `i18n.js`: textos en inglés y español.
- `three.min.js`: Three.js local. Si falta, se usa el CDN.
