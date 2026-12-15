<div align="center">
  <img src="./client/public/favicon.svg" alt="Kovexo Logo" width="64" height="64" />
  <h1>Kovexo</h1>
  <p><strong>Plataforma E-Commerce Full-Stack con Panel Administrativo y Motor Híbrido de Recomendaciones ML</strong></p>

  <p>
    <a href="https://kovexo.vercel.app/">
      <img src="https://img.shields.io/badge/Demo_en_Vivo-kovexo.vercel.app-0F172A?style=for-the-badge&logo=vercel&logoColor=white" alt="Demo en Vivo" />
    </a>
    <a href="https://youtu.be/AmVdIsIcVvY">
      <img src="https://img.shields.io/badge/Video_Demo-Ver_Sistema-FF0000?style=for-the-badge&logo=youtube&logoColor=white" alt="Video Demo" />
    </a>
    <a href="https://github.com/ADRDevp/Kovexo">
      <img src="https://img.shields.io/badge/Repositorio-GitHub-181717?style=for-the-badge&logo=github&logoColor=white" alt="Repositorio GitHub" />
    </a>
  </p>

  <p>
    <img src="https://img.shields.io/badge/TypeScript-3178C6?style=flat-square&logo=typescript&logoColor=white" alt="TypeScript" />
    <img src="https://img.shields.io/badge/React-20232A?style=flat-square&logo=react&logoColor=61DAFB" alt="React" />
    <img src="https://img.shields.io/badge/Node.js-339933?style=flat-square&logo=nodedotjs&logoColor=white" alt="Node.js" />
    <img src="https://img.shields.io/badge/Express-000000?style=flat-square&logo=express&logoColor=white" alt="Express" />
    <img src="https://img.shields.io/badge/Python-3776AB?style=flat-square&logo=python&logoColor=white" alt="Python" />
    <img src="https://img.shields.io/badge/FastAPI-009688?style=flat-square&logo=fastapi&logoColor=white" alt="FastAPI" />
    <img src="https://img.shields.io/badge/scikit--learn-F7931E?style=flat-square&logo=scikitlearn&logoColor=white" alt="scikit-learn" />
    <img src="https://img.shields.io/badge/Prisma-2D3748?style=flat-square&logo=prisma&logoColor=white" alt="Prisma" />
    <img src="https://img.shields.io/badge/PostgreSQL-316192?style=flat-square&logo=postgresql&logoColor=white" alt="PostgreSQL" />
    <img src="https://img.shields.io/badge/Redis-DC382D?style=flat-square&logo=redis&logoColor=white" alt="Redis" />
    <img src="https://img.shields.io/badge/PayPal_API-00457C?style=flat-square&logo=paypal&logoColor=white" alt="PayPal API" />
  </p>
</div>

---

### 🔗 Enlaces del Proyecto

- **Aplicación en Producción (Frontend):** [https://kovexo.vercel.app/](https://kovexo.vercel.app/)
- **Recorrido del Sistema (Video Demo):** [https://youtu.be/AmVdIsIcVvY](https://youtu.be/AmVdIsIcVvY)
- **Código Fuente (Monorepo):** [https://github.com/ADRDevp/Kovexo](https://github.com/ADRDevp/Kovexo)

> **Nota sobre servidores en producción:** El backend y el microservicio de Machine Learning están alojados en instancias gratuitas de Render; si llevan inactivos unos minutos, la primera petición puede tardar ~30–40 segundos en despertar.

---

### 🔐 Acceso de Prueba y Credenciales

- **Cuenta Cliente Demo:** Disponible con acceso rápido en 1 clic desde `/login` (`customer1@kovexo.dev`) para probar el catálogo, las recomendaciones personalizadas del motor ML, el carrito persistente en Redis y el flujo de checkout.
- **Usuario Administrador (`/admin`):** Por seguridad del entorno en producción, las credenciales de administrador no están publicadas. **Para solicitar acceso como usuario administrador y probar el panel de métricas, inventario y reentrenamiento en vivo del modelo ML, por favor escríbeme:**
  - 📧 **Correo:** [magabriel1604@gmail.com](mailto:magabriel1604@gmail.com)
  - 💼 **LinkedIn:** [Gabriel Mejía Acosta](https://linkedin.com/in/gabriel-mejia-acosta-7258962aa)

---

### 🏗️ Arquitectura del Sistema

```mermaid
flowchart LR
    Client["Cliente Web\n(React + Vite + Tailwind)\nVercel"]
    API["Core API\n(Node.js + Express + Prisma)\nRender"]
    ML["ML Recommendation Service\n(Python + FastAPI + scikit-learn)\nRender"]
    PG[("PostgreSQL\nNeon")]
    Redis[("Redis Cache\nUpstash")]
    PayPal["PayPal REST API v2\n(Sandbox + Webhooks)"]

    Client -->|REST JSON + JWT| API
    API -->|Consultas & Transacciones| PG
    API -->|Carrito TTL 7d| Redis
    API -->|Órdenes & Captura| PayPal
    PayPal -->|Webhook Idempotente| API
    API -->|GET /recommendations & POST /train| ML
    ML -->|Lectura de Catálogo y UserEvents| PG
```

---

### 🧠 Características Principales

1. **Motor Híbrido de Recomendaciones (`ml-service`):**
   - **Filtrado Colaborativo Item-Item:** Construye la matriz ponderada Usuario × Producto a partir de eventos de comportamiento (`VIEW = 1.0`, `ADD_TO_CART = 3.0`, `PURCHASE = 5.0`) y calcula similitud del coseno con `scikit-learn`.
   - **Similitud Basada en Contenido (TF-IDF):** Vectoriza nombre, descripción, etiquetas y categoría para recomendar artículos afines incluso con bajo historial.
   - **Fusión Híbrida y Cold Start:** Combina `70%` similitud colaborativa + `30%` TF-IDF (`COLLABORATIVE_HYBRID`), aplica fallback por popularidad diversificada entre categorías (`COLD_START_TRENDING`) para usuarios nuevos y mantiene tolerancia a fallos desde el backend Node.js.
2. **Backend Transaccional y Carrito en Redis (`server`):**
   - Carrito persistente en Redis para usuarios autenticados (`cart:<userId>`) e invitados (`cart:guest:<sessionId>`) con TTL de 7 días y validación de inventario en tiempo real.
   - Integración con **PayPal REST API v2 (Sandbox)** y modo **Checkout Demo**, con procesamiento atómico e idempotente (`prisma.$transaction`) que descuenta stock y registra eventos `PURCHASE` para retroalimentar el modelo ML.
3. **Panel Administrativo y Monitor ML (`client`):**
   - Métricas de ingresos, órdenes pagadas, ticket promedio, serie de ventas diarias (14 días) y alertas de bajo inventario (`stock < 5`).
   - Gestión de productos y estados de órdenes, más panel de estado de matrices del modelo ML con botón de reentrenamiento bajo demanda (`POST /api/admin/ml/retrain`).
4. **Contratos Estrictos Compartidos (`@kovexo/shared`):**
   - Esquemas Zod y DTOs TypeScript compartidos entre frontend y backend para validación end-to-end.

---

### 📂 Estructura del Monorepo

```text
Kovexo/
├── packages/shared/   # Contratos Zod y DTOs TypeScript (@kovexo/shared)
├── server/            # API REST Express, Prisma ORM, Redis, PayPal y tests de integración
├── ml-service/        # Microservicio FastAPI, motor híbrido scikit-learn/pandas y Dockerfile
├── client/            # SPA React + Vite + Tailwind CSS + Vitest
├── docker-compose.yml # PostgreSQL 16 y Redis 7 para desarrollo local
└── render.yaml        # Blueprint de despliegue para Core API y ML Service
```

---

### 🚀 Ejecución Local

1. **Clonar e instalar dependencias:**
   ```bash
   git clone [https://github.com/ADRDevp/Kovexo.git](https://github.com/ADRDevp/Kovexo.git)
   cd Kovexo
   npm install
   ```
2. **Levantar PostgreSQL y Redis con Docker:**
   ```bash
   docker compose up -d
   ```
3. **Configurar variables de entorno:**
   Copia `.env.example` a `.env` en la raíz, `server/`, `ml-service/` y `client/`.
4. **Aplicar migraciones y poblar datos iniciales:**
   ```bash
   npm run prisma:migrate --workspace=@kovexo/server
   npm run prisma:seed
   ```
5. **Iniciar el microservicio ML (Python 3.11+):**
   ```bash
   cd ml-service
   python -m venv .venv
   # Windows: .venv\Scripts\activate | Linux/macOS: source .venv/bin/activate
   pip install -r requirements.txt
   uvicorn app.main:app --reload --port 8000
   ```
6. **Iniciar Backend y Frontend (en otra terminal desde la raíz):**
   ```bash
   npm run dev --workspace=@kovexo/server
   npm run dev --workspace=@kovexo/client
   ```