<img src="logo.png" width="110" alt="Logo del equipo">

# Redstoners Biobuzz Season Simulator

Hoja de estrategia para **reuniones de alianza** en BIOBUZZ (FIRST Tech Challenge 2026‑27, Manual TU12). Le dice a cada drive team, paso a paso, qué hacer para que el plan funcione de punta a punta: desde la cola hasta el PARK.

Interfaz en inglés por defecto, con botón para cambiar a español, y modo claro u oscuro. Funciona en el celular y se imprime.

**Abrir en línea:** https://churrasco77taylorsversion-hash.github.io/biobuzz-simulador/

También puedes descargar el repositorio y abrir `index.html` con doble clic.

## Cómo se usa en la reunión

1. En **Equipos**, crea o edita el perfil del compañero con sus respuestas: shooter, AUTO y su confiabilidad, intake de piso, si saca POLLEN de las FLOWERS, si llega arriba de la FLOWER, tiempo de ciclo y precisión.
2. En **Hoja del match**, elige el match, la alianza, tu robot y el compañero. La hoja recomienda un reparto de roles; puedes cambiarlo en «Reparto de roles».
3. **Imprimir hoja** o **Compartir link** con el compañero: el link abre la misma hoja con su robot como «nuestro».

## Qué dice la hoja

Una tabla con una columna por robot y una fila por momento del match, cada paso con su casilla:

- **Antes (en la cola):** programa de AUTO, precarga, posición inicial medida en pulgadas desde las paredes (G304) y chequeos.
- **AUTO (0:00–0:30):** a qué punto ir, cuánto lanzar y dónde hacer PARK.
- **TELEOP (2:00–1:00):** el ciclo de cada robot, dónde recoger, desde qué punto lanzar (punto 1 o punto 2, que se alternan después de cada TIP porque la HIVE se voltea) y la meta de piezas.
- **FLOWERS (1:00–0:20):** quién lleva NECTAR a qué FLOWER y cómo llenarla.
- **PARK (0:20–0:00):** a qué lugar va cada robot y antes de cuándo.

Además incluye:

- un mapa del campo con las posiciones;
- los acuerdos de alianza: zonas de trabajo, FLOWERS, HUMAN PLAYER y llamadas del drive coach;
- metas de control (fin del AUTO, 1:00, final) para saber si el plan va bien;
- qué hacer si algo falla (punto de respaldo, robot detenido, FLOWER llena, rival bloqueando);
- las reglas que no se pueden romper.

## Medir

Para que los números no sean suposiciones:

- **Cronómetro de ciclos** (en el celular): Nuevo ciclo, Cargado, Entró, Falló. Calcula el ciclo y la precisión y los pasa al perfil.
- **Calibración del lanzador:** con tiros reales calcula la eficiencia del flywheel, el rango confiable y una tabla distancia → RPM para copiar en Java.

La hoja avisa cuando el ciclo o la precisión de un robot todavía son estimados.

## Supuestos del puntaje

- Un shooter anota `ciclos × 4 × precisión`; el GARDEN se llena hasta 24 piezas; tope de 56 piezas lanzadas por alianza.
- Un TIP cada 6 POLLEN (150 g; la masa para un TIP no está en el manual).
- Escenario bajo = 20 % peor; alto = 12 % mejor.
- Los puntos de tiro se calcularon con física de tiro con arrastre para un lanzador típico. Las distancias son a la HIVE y conviene medirlas en el campo.

## Datos

Todo se guarda en el navegador (localStorage). Para pasarlo a otro dispositivo, exporta los equipos o comparte el link de la hoja.

## Archivos

- `index.html`: estructura y estilos (incluye la versión para imprimir).
- `app.js`: perfiles, plan de alianza, hoja, cronómetro y calibración.
- `i18n.js`: textos en inglés y español.
