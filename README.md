# AI Gym App

| Plataforma | Cómo obtenerla |
| --- | --- |
| Web | https://ai-gym-app-curso.pages.dev |
| Android (.apk) | https://github.com/rubenyh/ai-gym-app/releases/tag/v1.0.0 (archivo `AI-Gym-App-1.0.0.apk`) |
| Windows (.exe) | https://github.com/rubenyh/ai-gym-app/releases/tag/v1.0.0 (archivo `AI-Gym-App-Setup-1.0.0-x64.exe`) |

## Objetivo

Una app de gimnasio que hace rápido y confiable lo importante (registrar series, seguir rutinas y ver el progreso)
y que motiva sin hacer sentir culpa: una mascota que crece con el entrenamiento, un coach que reacciona y
celebraciones que solo aparecen cuando el servidor confirmó la recompensa. Funciona sin conexión y sincroniza
la misma cuenta entre teléfono, web y escritorio.

## Plataformas y stack

| Plataforma | Stack | Por qué |
| --- | --- | --- |
| Android | Expo SDK 58 + React Native 0.88 (TypeScript), APK compilado con EAS Build | Un solo código para móvil y web, con componentes nativos (pestañas nativas, vibración, botón atrás). EAS compila en la nube y evita el límite de rutas largas de Windows que rompe el build local (O-13). |
| Web | La misma app de Expo exportada como sitio estático (`npx expo export -p web`), publicada en Cloudflare Pages | Mismo código que Android. Cloudflare Pages permite los encabezados COOP/COEP que necesita SQLite en el navegador (wa-sqlite + OPFS); GitHub Pages no los permite. Se probó primero Netlify, pero en su plan gratis agrega un botón "Powered by Netlify" que en el teléfono tapa "Terminar entrenamiento". |
| Windows | Electron 45 que empaqueta el mismo export web, con instalador NSIS (electron-builder) | Reutiliza la app web completa sin compilar código nativo de Windows. Sirve los archivos desde un esquema propio y seguro (`aigym://`) con los encabezados COOP/COEP, así que funciona sin conexión igual que la web. |
| Backend | Supabase (Postgres con RLS, RPCs, Auth y Storage) | Servicio externo gestionado: cuentas, sincronización y privacidad aplicada en la base de datos, no en la interfaz. |
| Coach (opcional) | FastAPI + LangGraph + OpenAI (`services/coach-api`) | Genera borradores de programa que el usuario aprueba. **No está desplegado en esta entrega** (ver Restricciones). |

Las tres plataformas comparten el mismo código de interfaz (`app/`) y la misma cuenta. Cada una respeta sus
convenciones:
- **Android:** barra de pestañas nativa, vibración al completar series y botón atrás del sistema.
- **Web y Windows (pantalla ancha):** riel lateral desde 1024 px, atajos de teclado en el registro (Enter completa la serie, Tab pasa entre peso y reps), hover y foco visible.
- **Windows:** ventana propia, instancia única y enlaces externos que se abren en el navegador.

## Funciones principales

- **Cuenta:** registro e inicio de sesión con correo y contraseña; perfil público o privado; meta semanal de días.
- **Rutinas y programas:** crear y editar rutinas, programas por semana y catálogo de ejercicios.
- **Registro de entrenamiento:**
  - funciona sin conexión;
  - un solo entrenamiento activo a la vez;
  - series con peso y repeticiones;
  - temporizador de descanso;
  - valores anteriores como referencia;
  - kg o lb.
- **Sincronización:** cada cambio se guarda primero en SQLite en el dispositivo y se sincroniza con Supabase. Los conflictos se resuelven sin perder entrenamientos.
- **Progreso:** gráficas de mejor serie y volumen, récords personales, constancia por semanas y peso corporal privado.
- **Gamificación:**
  - XP, niveles e insignias, que decide el servidor;
  - racha por semanas cumplidas (perder días no castiga);
  - 3 mascotas que crecen en los niveles 1, 5, 10 y 20, y 3 coaches a elegir en "Tu equipo".
- **Coach:** chat y borradores de programa que solo se activan con "Aprobar y activar". Necesita el servicio del coach, así que no aparece en esta entrega (ver Restricciones).
- **Comunidad:** las sesiones son privadas hasta que tocas "Publicar". Puedes seguir a otras personas, dar me gusta, comentar, bloquear y agregar fotos.
- **Experiencia:** modo claro y oscuro, español e inglés según el dispositivo, movimiento reducido y contraste AA.

## Cómo instalar o abrir cada build

### Web
Abre https://ai-gym-app-curso.pages.dev en Chrome, Edge o Firefox de escritorio o Android. Crea una cuenta con correo y contraseña.

### Android
1. En el teléfono, descarga `AI-Gym-App-1.0.0.apk` desde https://github.com/rubenyh/ai-gym-app/releases/tag/v1.0.0.
2. Ábrelo y, si Android lo pide, permite "Instalar apps de fuentes desconocidas" para el navegador o el gestor de archivos.
3. Abre **AI Gym App** e inicia sesión con la misma cuenta que en la web.

### Windows
1. Descarga `AI-Gym-App-Setup-1.0.0-x64.exe` desde https://github.com/rubenyh/ai-gym-app/releases/tag/v1.0.0 y ejecútalo.
2. El instalador no está firmado: si aparece SmartScreen, elige **Más información → Ejecutar de todas formas**.
3. Elige la carpeta de instalación. Se crean accesos en el escritorio y en el menú Inicio.
4. Abre **AI Gym App** e inicia sesión con la misma cuenta.

## Restricciones

| Tema | Detalle |
| --- | --- |
| Android | Android 7.0 o superior (minSdk 24; targetSdk 36). APK de prueba firmado por EAS, no publicado en Google Play. |
| Windows | Windows 10 u 11 de 64 bits (x64). Instalador sin firma de código (aviso de SmartScreen). |
| Web | Navegador con OPFS y aislamiento entre orígenes (COEP `credentialless`): Chrome o Edge recientes y Firefox reciente. **Safari y los navegadores de iOS no están soportados.** La web permite una pestaña activa por cuenta. |
| iOS y macOS | No incluidos: compilar para Apple requiere macOS o una cuenta de desarrollador de Apple. |
| Cuentas | Solo correo y contraseña. "Continuar con Google" no está configurado en el servidor de esta entrega. La confirmación por correo está desactivada porque el correo gratuito de Supabase limita los envíos por hora. |
| Coach | No aparece en esta entrega porque su servicio (OpenAI) no está desplegado: la app oculta la pestaña Coach y sus accesos cuando el build no tiene configurado el servicio. Las rutinas y los entrenamientos funcionan sin él, y el personaje del coach sigue en Inicio, Resumen y "Tu equipo". |
| Idioma | La app usa el idioma del dispositivo o del navegador (español o inglés). Algunas pantallas secundarias (acceso, catálogo, logros, peso corporal, detalles) siguen en inglés. Los nombres de los ejercicios del catálogo están en inglés. |
| Personajes | Arte estático provisional (SVG). Las animaciones finales en Rive no existen todavía. |
| Sincronización en segundo plano | Es oportunista: ocurre al abrir la app o al recuperar conexión, no mientras el sistema la suspende. |

## Servicios externos

- **Supabase:**
  - Auth: cuentas y sesiones;
  - Postgres: datos, RPCs de sincronización y recompensas, y políticas RLS de privacidad;
  - Storage: avatares y fotos de publicaciones, en buckets privados.
- **Cloudflare Pages:** hosting HTTPS de la versión web.
- **Expo Application Services (EAS Build):** compilación del APK en la nube.
- **OpenAI:** solo a través de `services/coach-api`; la clave vive solo en el servidor. No se usa en esta entrega porque ese servicio no está desplegado.

## Capturas

Prueba cruzada del 8 de diciembre de 2026 con una sola cuenta: la rutina se creó en Windows, el entrenamiento se
hizo con esa rutina en el teléfono, y la web y Windows muestran el mismo historial y el mismo XP.

| Android (APK) | Web | Windows (.exe) |
| --- | --- | --- |
| ![Resumen del entrenamiento en Android](docs/images/android-resumen.png) | ![Inicio en la web](docs/images/web-inicio.png) | ![Inicio en Windows](docs/images/windows-inicio.png) |

## Arquitectura

![Arquitectura: app ⇄ Supabase](docs/images/architecture.png)

Fuente editable: [docs/architecture/architecture.excalidraw](docs/architecture/architecture.excalidraw) (ábrela en excalidraw.com).

```mermaid
flowchart LR
  subgraph Clientes["Mismo código: app/ (Expo + React Native)"]
    A["Android (.apk)"]
    W["Web (Cloudflare Pages)"]
    D["Windows (.exe, Electron)"]
  end
  subgraph Local["En cada dispositivo"]
    S[("SQLite por cuenta<br/>expo-sqlite / wa-sqlite + OPFS")]
    O["Outbox de operaciones"]
  end
  A & W & D --> S
  S --> O
  O -- "sync_push / sync_pull (HTTPS)" --> SB
  A & W & D -- "Auth, comunidad, fotos (HTTPS)" --> SB
  subgraph SB["Supabase (servicio externo)"]
    AU["Auth"]
    PG[("Postgres + RLS + RPCs<br/>recompensas del servidor")]
    ST["Storage privado"]
  end
  A & W & D -. "opcional, no desplegado" .-> C["coach-api (FastAPI + LangGraph)"]
  C -.-> G["OpenAI"]
  C -.-> PG
```

Cada cambio de entrenamiento se guarda en SQLite junto con su operación de sincronización, en una sola
transacción. Después se envía a Supabase con identificadores estables, revisiones y recibos, así que repetir una
operación nunca la duplica. Las recompensas (XP, niveles, insignias) las calcula el servidor, y la app solo
celebra lo que el servidor confirmó. Detalle: [docs/architecture/ARCHITECTURE.md](docs/architecture/ARCHITECTURE.md)
y [docs/architecture/DATA_AND_SYNC.md](docs/architecture/DATA_AND_SYNC.md).

## Estructura del repositorio

| Carpeta | Contenido |
| --- | --- |
| `app/` | La app (Expo Router, pantallas, SQLite, sync, diseño, i18n) |
| `desktop/` | Envoltorio Electron para Windows |
| `supabase/` | Migraciones, políticas RLS y pruebas (pgTAP y API) |
| `services/coach-api/` | Servicio del coach (FastAPI + LangGraph + OpenAI) |
| `docs/` | Producto, arquitectura, base de datos, decisiones y guías |

Desarrollo local: [docs/guides/SETUP.md](docs/guides/SETUP.md).
Cómo generar y publicar los builds: [docs/guides/RELEASE.md](docs/guides/RELEASE.md).
Instrucciones de ingeniería: [CONTRIBUTING.md](CONTRIBUTING.md).

## Equipo

- [@rubenyh](https://github.com/rubenyh)
- [@Hiram024](https://github.com/Hiram024)
- [@CedricMrtz](https://github.com/CedricMrtz)
