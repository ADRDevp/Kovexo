# Kovexo — Plataforma E-Commerce Full Stack + Motor de Recomendaciones ML

![TypeScript](https://img.shields.io/badge/TypeScript-5.7-3178C6?logo=typescript&logoColor=white)
![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![Node.js](https://img.shields.io/badge/Node.js-22+-339933?logo=node.js&logoColor=white)
![Express](https://img.shields.io/badge/Express-4.21-000000?logo=express&logoColor=white)
![Python](https://img.shields.io/badge/Python-3.12-3776AB?logo=python&logoColor=white)
![FastAPI](https://img.shields.io/badge/FastAPI-0.115+-009688?logo=fastapi&logoColor=white)
![scikit-learn](https://img.shields.io/badge/scikit--learn-ML-F7931E?logo=scikit-learn&logoColor=white)
![Prisma](https://img.shields.io/badge/Prisma-6-2D3748?logo=prisma&logoColor=white)
![PostgreSQL](https://img.shields.io/badge/PostgreSQL-16-4169E1?logo=postgresql&logoColor=white)
![Redis](https://img.shields.io/badge/Redis-7-DC382D?logo=redis&logoColor=white)
![PayPal](https://img.shields.io/badge/PayPal-REST_API_v2-00457C?logo=paypal&logoColor=white)

**Kovexo** es una plataforma de comercio electrónico de hardware, setup y movilidad construida como un monorepo tipado de extremo a extremo. Combina un backend transaccional robusto en Node.js + Express + Prisma + PostgreSQL + Redis + **PayPal REST API v2 (Sandbox + Checkout Demo Integrado)** con un microservicio independiente de Machine Learning en Python (FastAPI + scikit-learn + pandas + numpy) y una SPA en React + Vite + Tailwind CSS v4 que incluye storefront, carrito persistente, checkout y panel administrativo con monitor ML.

---

## Arquitectura del Sistema

```mermaid
flowchart LR
  subgraph Client["Frontend SPA (Vercel · React + Vite + Tailwind)"]
    UI["Storefront · Detalle · Carrito Drawer · Panel Admin"]
  end

  subgraph Shared["@kovexo/shared"]
    ZOD["Contratos Zod & DTOs Estrictos"]
  end

  subgraph CoreAPI["Backend Transaccional (Render · Node.js + Express + Prisma)"]
    AUTH["Auth JWT & RBAC"]
    CATALOG["Catálogo & Órdenes"]
    CART["Servicio Carrito"]
    CHECKOUT["PayPal REST v2 / Checkout Demo & Webhook"]
    BRIDGE["Puente ML + Fallbacks (3s timeout)"]
  end

  subgraph Data["Capa de Datos e Infraestructura"]
    PG[("PostgreSQL 16 (Neon)")]
    REDIS[("Redis 7 (Upstash)")]
    PAYPAL["PayPal REST API v2 (Sandbox)"]
  end

  subgraph ML["Microservicio ML (Render Docker · FastAPI + scikit-learn)"]
    ENGINE["HybridRecommender (Item-Item Cosine + TF-IDF + Cold Start)"]
  end

  UI -- "REST + JWT + x-session-id" --> CoreAPI
  ZOD -. "Tipado compartido" .-> UI
  ZOD -. "Validación runtime" .-> CoreAPI
  AUTH & CATALOG & CHECKOUT --> PG
  CART -- "Hashes cart:* (TTL 7d)" --> REDIS
  CHECKOUT -- "OAuth2 + Orders v2 + Capture" --> PAYPAL
  PAYPAL -- "Webhook PAYMENT.CAPTURE.COMPLETED" --> CHECKOUT
  BRIDGE -- "GET /recommendations/* · POST /train" --> ENGINE
  ENGINE -- "Lectura directa Product + UserEvent (psycopg)" --> PG
```

---

## Estructura del Monorepo

```text
Kovexo/
├── packages/shared/     # @kovexo/shared: contratos Zod, DTOs y EVENT_WEIGHTS
├── server/              # @kovexo/server: API Express, Prisma ORM, Redis, PayPal v2 y pruebas Supertest
├── ml-service/          # Python 3.12 + FastAPI + scikit-learn + pandas + numpy + Dockerfile
├── client/              # @kovexo/client: SPA React 19 + Vite + Tailwind v4 + vercel.json
├── docker-compose.yml   # PostgreSQL 16 (puerto 5433) y Redis 7 (puerto 6380)
└── render.yaml          # Blueprint de despliegue en Render (Core API + ML Service)
```

---

## Decisiones Técnicas Clave

### 1. Motor Híbrido de Recomendaciones (`ml-service/`)

El microservicio implementa `HybridRecommender` en memoria con seguridad multi-hilo (`threading.RLock` + intercambio atómico de snapshots) y entrenamiento automático al arranque (`lifespan` de FastAPI):

- **Filtrado Colaborativo Item-Item (70%):** Construye una matriz ponderada Actor × Producto a partir de `"UserEvent"` usando los pesos de interacción `VIEW = 1.0`, `ADD_TO_CART = 3.0` y `PURCHASE = 5.0`, calculando la similitud del coseno entre ítems (`sklearn.metrics.pairwise.cosine_similarity`).
- **Similitud Basada en Contenido TF-IDF (30%):** Vectoriza `name + description + tags + categoryName` con `TfidfVectorizer` (unigramas y bigramas) y calcula similitud semántica. Si un producto nuevo aún no tiene historial colaborativo, el motor utiliza 100% TF-IDF (`CONTENT_BASED`).
- **Personalización y _Cold Start_:**
  - Usuarios con `>= 3` interacciones reciben `COLLABORATIVE_HYBRID`, penalizando productos ya comprados (`× 0.10`) y devolviendo una explicación contextual en español (`reason`).
  - Usuarios nuevos o con `< 3` interacciones reciben `COLD_START_TRENDING`: ranking por popularidad global ponderada diversificado _round-robin_ entre categorías.
- **Resiliencia en el Backend Node.js:** Todas las llamadas desde `@kovexo/server` hacia `ml-service` aplican `AbortSignal.timeout(3000)` y degradan automáticamente a `POPULAR_FALLBACK` o `CATEGORY_FALLBACK` si el servicio ML no está disponible.

### 2. Pasarela PayPal REST API v2 + Checkout Demo Integrado e Idempotencia

- **Integración nativa con `fetch` (`server/src/services/paypal.service.ts`):** Autenticación OAuth2 (`POST /v1/oauth2/token`), creación de órdenes (`POST /v2/checkout/orders` con redirección `approve` hacia `${CLIENT_ORIGIN}/checkout/success`), captura al regresar (`POST /api/checkout/capture`) y webhook `POST /api/webhooks/paypal` para `PAYMENT.CAPTURE.COMPLETED`.
- **Checkout Demo de Respaldo:** Si `PAYPAL_CLIENT_ID` y `PAYPAL_CLIENT_SECRET` están vacíos (o al pulsar _"Simular Pago Demo"_ en el carrito), la plataforma permite confirmar la compra en 1 clic mediante `POST /api/checkout/demo-confirm` sin requerir cuenta PayPal Sandbox.
- **Idempotencia estricta y transacción atómica:** Tanto la captura PayPal, el webhook `PAYMENT.CAPTURE.COMPLETED` como la confirmación demo convergen en `fulfillOrderPayment` dentro de `prisma.$transaction`:
  1. Si la orden ya está en estado `PAID` (o posterior), retorna `200 OK` con `alreadyPaid: true` sin duplicar efectos.
  2. Descuenta el stock de cada producto con condición atómica (`stock >= quantity`) para impedir sobreventa concurrente.
  3. Actualiza la orden a `PAID` guardando `paymentCaptureId`, inserta eventos `PURCHASE` (`weight: 5.0`) en `UserEvent` y limpia el carrito en Redis.

### 3. Carrito Persistente en Redis

- Los carritos se almacenan como hashes Redis con clave `cart:<userId>` (usuarios autenticados) o `cart:guest:<sessionId>` (invitados identificados por header `x-session-id` persistido en `localStorage`) con un **TTL automático de 7 días** (`604800` segundos).
- Cada operación valida existencia, estado activo y stock disponible contra PostgreSQL antes de persistir en Redis.

---

## Credenciales de Demostración

El script determinista `server/prisma/seed.ts` crea 1 administrador (configurado por `ADMIN_EMAIL` / `ADMIN_PASSWORD`), 15 clientes agrupados en 3 clústeres de interés (_Audio & Estudio_, _Gaming & Setup_, _Movilidad Urbana_), 5 categorías, 24 productos, 45 órdenes y 366 interacciones `UserEvent`:

| Rol        | Correo                 | Contraseña     | Perfil                                                                    |
| ---------- | ---------------------- | -------------- | ------------------------------------------------------------------------- |
| `CUSTOMER` | `customer1@kovexo.dev` | `Customer123!` | Lucía Mendoza (clúster _Audio & Estudio_ — activa `COLLABORATIVE_HYBRID`) |

> La pantalla `/login` incluye un botón de acceso rápido en **1 clic** para la cuenta cliente demo (`customer1@kovexo.dev`). El acceso `ADMIN` se configura exclusivamente mediante las variables de entorno privadas `ADMIN_EMAIL` y `ADMIN_PASSWORD` al ejecutar el seed.

---

## Ejecución Local Paso a Paso

### Prerrequisitos

- **Node.js 22+** y **npm 10+**
- **Python 3.11 / 3.12+**
- **Docker** (en Windows puede ejecutarse vía WSL)

### 1. Levantar PostgreSQL 16 (`5433`) y Redis 7 (`6380`)

```bash
docker compose up -d --wait
```

### 2. Configurar Variables de Entorno

Copia las plantillas `.env.example` a `.env`:

```powershell
Copy-Item .env.example .env
Copy-Item server\.env.example server\.env
Copy-Item ml-service\.env.example ml-service\.env
Copy-Item client\.env.example client\.env
```

### 3. Instalar Dependencias, Migrar y Poblar Base de Datos

```bash
npm install
npm run prisma:generate
npx prisma migrate deploy --schema=server/prisma/schema.prisma
npm run prisma:seed
npm run build
```

### 4. Preparar el Microservicio ML (`ml-service/`)

```powershell
py -3.12 -m venv ml-service\.venv
ml-service\.venv\Scripts\pip.exe install -r ml-service\requirements.txt
```

### 5. Iniciar los 3 Servicios en Desarrollo

- **Terminal 1 — Microservicio ML (`http://localhost:8000`):**
  ```powershell
  Push-Location ml-service
  .\.venv\Scripts\python.exe -m uvicorn app.main:app --reload --port 8000
  ```
- **Terminal 2 — Backend Core API (`http://localhost:4000`):**
  ```bash
  npm run dev --workspace=@kovexo/server
  ```
- **Terminal 3 — Frontend SPA (`http://localhost:5173`):**
  ```bash
  npm run dev --workspace=@kovexo/client
  ```

### 6. Validación y Pruebas

```bash
npm run format:check
npm run typecheck
npm run lint
npm test
npm run build
```

```powershell
Push-Location ml-service
.\.venv\Scripts\python.exe -m pytest -v
.\.venv\Scripts\ruff.exe check app tests
.\.venv\Scripts\mypy.exe --strict app
Pop-Location
```

---

## Guía de Despliegue en Producción

### 1. Bases de Datos Gestionadas (Neon + Upstash)

1. **PostgreSQL (Neon):** Crea un proyecto en [Neon](https://neon.tech) y obtén la cadena de conexión `DATABASE_URL` (`postgresql://...?sslmode=require`).
2. **Redis (Upstash):** Crea una base de datos Redis en [Upstash](https://upstash.com) y copia la URL TLS (`rediss://default:...@...upstash.io:6379`) para `REDIS_URL`.

### 2. Backend y Microservicio ML en Render (`render.yaml`)

1. Conecta el repositorio en [Render](https://render.com) mediante **New -> Blueprint** (detecta automáticamente `render.yaml`).
2. Render aprovisionará dos Web Services:
   - **`kovexo-ml-service`** (Docker usando `ml-service/Dockerfile`): configura `DATABASE_URL` con la URL de Neon.
   - **`kovexo-core-api`** (Node.js): ejecuta automáticamente `prisma migrate deploy` al iniciar; configura `DATABASE_URL`, `REDIS_URL`, `PAYPAL_CLIENT_ID`, `PAYPAL_CLIENT_SECRET`, `PAYPAL_API_BASE` (`https://api-m.sandbox.paypal.com`), `PAYPAL_WEBHOOK_ID` (opcional), `ML_SERVICE_URL` (URL HTTPS pública de `kovexo-ml-service`) y `CLIENT_ORIGIN` (URL HTTPS de Vercel).
3. _(Opcional)_ Ejecuta el seed inicial contra producción para poblar el catálogo demo:
   `DATABASE_URL="<neon-url>" npm run prisma:seed`

### 3. Webhook de PayPal Sandbox (Opcional)

En el Developer Dashboard de PayPal (`Apps & Credentials -> Webhooks`), registra `https://<tu-api>.onrender.com/api/webhooks/paypal` para el evento `PAYMENT.CAPTURE.COMPLETED` y copia el Webhook ID en `PAYPAL_WEBHOOK_ID` dentro de Render.

### 4. Frontend SPA en Vercel (`client/vercel.json`)

1. Importa el repositorio en [Vercel](https://vercel.com) configurando **Root Directory** como `client`.
2. Configura **Install Command**: `npm install --prefix ..`, **Build Command**: `npm run build --prefix .. --workspace=@kovexo/shared && npm run build --prefix .. --workspace=@kovexo/client` y **Output Directory**: `dist`.
3. Define la variable de entorno `VITE_API_URL=https://<tu-api>.onrender.com`.
4. `client/vercel.json` enruta automáticamente todas las rutas SPA (`/(.*) -> /index.html`) para React Router.
