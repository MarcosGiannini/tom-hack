# TOM HACK

**TOM HACK** es un videojuego completo de plataformas y acción 2D para navegador. Tom, un DJ convertido en héroe, debe recuperar cinco frecuencias musicales del control de DR. SILENCIO. Está hecho con HTML5 Canvas, CSS3, JavaScript modular, Web Audio API e IndexedDB, sin backend, bibliotecas externas ni servicios de pago.

## Jugar

Abre la página publicada y pulsa **Iniciar gira**. Las cuatro primeras fases pueden seleccionarse en cualquier orden. Cada victoria desbloquea un poder y, al derrotar a los cuatro jefes, se abre el enfrentamiento final de DR. SILENCIO.

### Controles

| Acción | Teclado | Mando | Táctil |
| --- | --- | --- | --- |
| Moverse | Flechas / `A`, `D` | Stick / cruceta | Flechas |
| Agacharse / Bass Drop | Flecha abajo / `S` | Abajo / stick hacia abajo | `▼` |
| Saltar | `Z` / Espacio | `A` / botón 0 | `A` |
| Disparar / poder | `X` | `X` / botón 2 | `X` |
| Cambiar poder | `C` | `Y` / botón 3 | `PWR` |
| Pausa | `Esc` / `P` | Start / botón 9 | — |

El salto es variable: mantén el botón para saltar más alto y suéltalo antes para acortar el salto. El motor incluye coyote time, jump buffering y activación simultánea de teclado, mando Gamepad API y controles táctiles.

### Poderes

- **BASS DROP:** en el aire, selecciona el poder y pulsa abajo para hacer un pisotón. Rompe bloques, golpea en área y rebota.
- **LASER ARPEGGIO:** dispara una ráfaga de tres ondas.
- **HALF-TIME:** dispara para ralentizar enemigos y plataformas durante cuatro segundos.
- **808 DOUBLE JUMP:** permite un segundo salto mientras Tom está en el aire.

Saltar o disparar cerca del pulso añade un bono visual y mejoras de impulso o daño. Estar fuera de tempo nunca causa daño.

## Mi Música (Modo DJ)

El menú **Mi Música** acepta archivos `.mp3` o `.wav` y los guarda localmente con IndexedDB. Selecciona una pista, ajusta sus BPM o usa **Tap Tempo**, y vuelve a la selección de fases. La pista elegida acompaña cualquier fase; los gráficos y plataformas siguen su pulso. Si eliges la banda sonora procedural, cada jefe usa su propio patrón techno creado con Web Audio API.

Los archivos musicales no salen del dispositivo y no forman parte del repositorio. El navegador necesita la primera interacción del usuario para activar el audio.

## Opciones y accesibilidad

- **Modo Confort Visual:** elimina flashes rápidos, reduce vibración y suaviza el brillo.
- **Modo Sin Estrés:** vidas infinitas, energía ampliada y checkpoints frecuentes.
- Volumen independiente de **Música** y **Efectos**.
- Interfaz íntegramente en español de España.
- Los mandos, teclado y pantalla táctil pueden usarse simultáneamente.

El progreso, poderes y opciones se guardan en `localStorage`. Las pistas de Modo DJ se guardan aparte en IndexedDB.

## Ejecución local

Los módulos ES y el Service Worker requieren servir el proyecto por HTTP. Desde la raíz:

```bash
python3 -m http.server 8000
```

Abre `http://localhost:8000/`.

## Despliegue en GitHub Pages

1. Publica todos los archivos del repositorio en una rama compatible con GitHub Pages.
2. En **Settings → Pages**, elige **Deploy from a branch**.
3. Selecciona la rama y la carpeta `/ (root)`.

Todos los recursos, el manifiesto y el Service Worker usan rutas relativas `./`, de modo que el juego funciona tanto en la raíz de un dominio como en una subcarpeta del tipo `https://usuario.github.io/tom-hack/`.

## Estructura

```text
index.html          Interfaz, menús y Canvas
styles.css          Diseño responsive y controles táctiles
manifest.json       Metadatos PWA
sw.js               Caché offline y funcionamiento en subcarpetas
assets/icon.svg     Icono vectorial
js/main.js          Estado global, navegación y persistencia
js/engine.js        Bucle, físicas del mundo, colisiones y render
js/audio.js         Síntesis techno, reloj BPM, IndexedDB y pistas propias
js/player.js        Tom, salto, armas y poderes
js/levels.js        Fases, plataformas, enemigos y ritmo de neón
js/bosses.js        Jefes, ataques y telegráficos
js/input.js         Teclado, Gamepad API y táctil simultáneo
js/ui.js            HUD, menús y accesibilidad
```

No se necesitan archivos externos, compilación ni credenciales para jugar o desplegar.