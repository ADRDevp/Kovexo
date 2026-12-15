import 'dotenv/config';
import bcrypt from 'bcryptjs';
import { OrderStatus, PrismaClient, UserEventType, UserRole } from '@prisma/client';
import { EVENT_WEIGHTS } from '@kovexo/shared';

const prisma = new PrismaClient();

/** Deterministic PRNG (Mulberry32) so seeded datasets are reproducible across environments. */
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function pickRandom<T>(items: readonly T[], rng: () => number): T {
  const index = Math.floor(rng() * items.length);
  const item = items[index];
  if (item === undefined) {
    throw new Error('Cannot pick from an empty array');
  }
  return item;
}

function daysAgoDate(daysAgo: number, rng: () => number): Date {
  const now = Date.now();
  const offsetMs = daysAgo * 86_400_000 + Math.floor(rng() * 86_400_000);
  return new Date(now - offsetMs);
}

interface SeedCategory {
  name: string;
  slug: string;
}

interface SeedProduct {
  name: string;
  slug: string;
  description: string;
  priceCents: number;
  stock: number;
  imageUrl: string;
  tags: string[];
  categorySlug: string;
  cluster: 'audio' | 'gaming' | 'mobility';
}

const CATEGORIES: readonly SeedCategory[] = [
  { name: 'Audio & Estudio', slug: 'audio-estudio' },
  { name: 'Gaming & Setup', slug: 'gaming-setup' },
  { name: 'Movilidad Urbana', slug: 'movilidad-urbana' },
  { name: 'Workspace & Productividad', slug: 'workspace-productividad' },
  { name: 'Wearables & Salud', slug: 'wearables-salud' },
];

const PRODUCTS: readonly SeedProduct[] = [
  // Audio & Estudio (5)
  {
    name: 'Kovexo Studio ANC Pro',
    slug: 'kovexo-studio-anc-pro',
    description:
      'Auriculares circumaurales con cancelación activa híbrida de 48 dB, drivers de berilio de 40 mm y 45 horas de autonomía.',
    priceCents: 24900,
    stock: 22,
    imageUrl:
      'https://images.unsplash.com/photo-1505740420928-5e560c06d30e?auto=format&fit=crop&w=900&q=80',
    tags: ['audio', 'anc', 'wireless', 'hi-fi'],
    categorySlug: 'audio-estudio',
    cluster: 'audio',
  },
  {
    name: 'Micrófono Dinámico Kovexo Vox XLR/USB',
    slug: 'microfono-kovexo-vox-xlr-usb',
    description:
      'Micrófono broadcast cardioide dual XLR/USB-C con preamplificador limpio integrado y soporte antivibración.',
    priceCents: 16900,
    stock: 18,
    imageUrl:
      'https://images.unsplash.com/photo-1590602847861-f357a9332bbc?auto=format&fit=crop&w=900&q=80',
    tags: ['audio', 'podcast', 'streaming', 'usb-c'],
    categorySlug: 'audio-estudio',
    cluster: 'audio',
  },
  {
    name: 'DAC & Amplificador de Escritorio K-Amp 2',
    slug: 'dac-amplificador-k-amp-2',
    description:
      'Conversor digital-analógico balanceado de 32-bit/384kHz con salida 4.4 mm y chasis de aluminio mecanizado.',
    priceCents: 21500,
    stock: 14,
    imageUrl:
      'https://images.unsplash.com/photo-1545454675-3531b543be5d?auto=format&fit=crop&w=900&q=80',
    tags: ['audio', 'dac', 'hi-fi', 'estudio'],
    categorySlug: 'audio-estudio',
    cluster: 'audio',
  },
  {
    name: 'Monitores de Estudio Kovexo NearField 5"',
    slug: 'monitores-kovexo-nearfield-5',
    description:
      'Pareja de monitores activos biamplificados con woofer de kevlar de 5 pulgadas y respuesta plana para mezcla.',
    priceCents: 38900,
    stock: 9,
    imageUrl:
      'https://images.unsplash.com/photo-1608043152269-423dbba4e7e1?auto=format&fit=crop&w=900&q=80',
    tags: ['audio', 'monitores', 'estudio', 'produccion'],
    categorySlug: 'audio-estudio',
    cluster: 'audio',
  },
  {
    name: 'Interfaz de Audio Kovexo Duo 2x2',
    slug: 'interfaz-audio-kovexo-duo-2x2',
    description:
      'Interfaz USB-C de latencia ultrabaja con dos previos Clase A, phantom power 48V y monitoreo directo.',
    priceCents: 18500,
    stock: 16,
    imageUrl:
      'https://images.unsplash.com/photo-1598488035139-bdbb2231ce04?auto=format&fit=crop&w=900&q=80',
    tags: ['audio', 'interfaz', 'grabacion', 'usb-c'],
    categorySlug: 'audio-estudio',
    cluster: 'audio',
  },

  // Gaming & Setup (5)
  {
    name: 'Teclado Mecánico Kovexo Tactile 75%',
    slug: 'teclado-mecanico-kovexo-tactile-75',
    description:
      'Teclado gasket-mount en aluminio CNC, switches táctiles lubricados hot-swap, keycaps PBT y conectividad tri-modo.',
    priceCents: 17900,
    stock: 28,
    imageUrl:
      'https://images.unsplash.com/photo-1587829741301-dc798b83add3?auto=format&fit=crop&w=900&q=80',
    tags: ['gaming', 'teclado', 'mecanico', 'wireless'],
    categorySlug: 'gaming-setup',
    cluster: 'gaming',
  },
  {
    name: 'Mouse Ultraligero Kovexo Pulse 4K',
    slug: 'mouse-ultraligero-kovexo-pulse-4k',
    description:
      'Ratón inalámbrico de 49 g con sensor óptico PAW3950 de 30,000 DPI, polling rate de 4000 Hz y switches ópticos.',
    priceCents: 11900,
    stock: 34,
    imageUrl:
      'https://images.unsplash.com/photo-1527814050087-3793815479db?auto=format&fit=crop&w=900&q=80',
    tags: ['gaming', 'mouse', 'esports', '4k'],
    categorySlug: 'gaming-setup',
    cluster: 'gaming',
  },
  {
    name: 'Monitor Curvo Kovexo OLED 34" 240Hz',
    slug: 'monitor-curvo-kovexo-oled-34',
    description:
      'Panel QD-OLED ultraancho WQHD de 34 pulgadas, tiempo de respuesta 0.03 ms y calibración de fábrica Delta E < 2.',
    priceCents: 89900,
    stock: 6,
    imageUrl:
      'https://images.unsplash.com/photo-1527443224154-c4a3942d3acf?auto=format&fit=crop&w=900&q=80',
    tags: ['gaming', 'monitor', 'oled', 'ultrawide'],
    categorySlug: 'gaming-setup',
    cluster: 'gaming',
  },
  {
    name: 'Alfombrilla Deskmat Kovexo Cordura XL',
    slug: 'alfombrilla-deskmat-kovexo-cordura-xl',
    description:
      'Superficie micro-tejida en Cordura hidrofóbica de 900x400 mm con bordes cosidos de perfil bajo.',
    priceCents: 3900,
    stock: 65,
    imageUrl:
      'https://images.unsplash.com/photo-1616588589676-62b3bd4ff6d2?auto=format&fit=crop&w=900&q=80',
    tags: ['gaming', 'deskmat', 'setup', 'accesorios'],
    categorySlug: 'gaming-setup',
    cluster: 'gaming',
  },
  {
    name: 'Barra de Luz LED Kovexo Halo Monitor',
    slug: 'barra-luz-kovexo-halo-monitor',
    description:
      'Lámpara asimétrica antireflejos para monitor con dial inalámbrico de aluminio y CRI 97+ para sesiones nocturnas.',
    priceCents: 6900,
    stock: 31,
    imageUrl:
      'https://images.unsplash.com/photo-1593640408182-31c70c8268f5?auto=format&fit=crop&w=900&q=80',
    tags: ['gaming', 'iluminacion', 'setup', 'ergonomia'],
    categorySlug: 'gaming-setup',
    cluster: 'gaming',
  },

  // Movilidad Urbana (5)
  {
    name: 'Mochila Tech Kovexo Transit 24L',
    slug: 'mochila-tech-kovexo-transit-24l',
    description:
      'Mochila impermeable en nylon balístico 1680D con compartimento acolchado para portátil de 16" y cremalleras YKK AquaGuard.',
    priceCents: 15900,
    stock: 25,
    imageUrl:
      'https://images.unsplash.com/photo-1553062407-98eeb64c6a62?auto=format&fit=crop&w=900&q=80',
    tags: ['movilidad', 'mochila', 'viaje', 'impermeable'],
    categorySlug: 'movilidad-urbana',
    cluster: 'mobility',
  },
  {
    name: 'Power Bank Kovexo Volt 27,000 mAh 140W',
    slug: 'power-bank-kovexo-volt-140w',
    description:
      'Batería externa aprobada para cabina con carga rápida USB-C PD 3.1 de 140W y pantalla OLED de telemetría.',
    priceCents: 10900,
    stock: 40,
    imageUrl:
      'https://images.unsplash.com/photo-1609091839311-d5365f9ff1c5?auto=format&fit=crop&w=900&q=80',
    tags: ['movilidad', 'bateria', 'usb-c', 'viaje'],
    categorySlug: 'movilidad-urbana',
    cluster: 'mobility',
  },
  {
    name: 'Cargador GaN Kovexo Tri-Port 100W',
    slug: 'cargador-gan-kovexo-100w',
    description:
      'Adaptador de nitruro de galio ultracompacto con 2 puertos USB-C y 1 USB-A con enchufe plegable internacional.',
    priceCents: 5900,
    stock: 52,
    imageUrl:
      'https://images.unsplash.com/photo-1583863788434-e58a36330cf0?auto=format&fit=crop&w=900&q=80',
    tags: ['movilidad', 'cargador', 'gan', 'usb-c'],
    categorySlug: 'movilidad-urbana',
    cluster: 'mobility',
  },
  {
    name: 'Organizador Tech Kovexo Folio Slim',
    slug: 'organizador-tech-kovexo-folio',
    description:
      'Estuche modular con bandas elásticas, bolsillo RFID y apertura tipo acordeón para cables, SSD y adaptadores.',
    priceCents: 4500,
    stock: 48,
    imageUrl:
      'https://images.unsplash.com/photo-1526738549149-8e07eca6c147?auto=format&fit=crop&w=900&q=80',
    tags: ['movilidad', 'organizador', 'viaje', 'edc'],
    categorySlug: 'movilidad-urbana',
    cluster: 'mobility',
  },
  {
    name: 'Localizador Inteligente Kovexo Tag Pack x4',
    slug: 'localizador-kovexo-tag-x4',
    description:
      'Pack de 4 rastreadores ultrafinos compatibles con Apple Find My y Android con altavoz integrado de 95 dB.',
    priceCents: 7900,
    stock: 37,
    imageUrl:
      'https://images.unsplash.com/photo-1511707171634-5f897ff02aa9?auto=format&fit=crop&w=900&q=80',
    tags: ['movilidad', 'tracker', 'edc', 'seguridad'],
    categorySlug: 'movilidad-urbana',
    cluster: 'mobility',
  },

  // Workspace & Productividad (5)
  {
    name: 'Dock Thunderbolt 4 Kovexo Pro 12-en-1',
    slug: 'dock-thunderbolt-4-kovexo-pro',
    description:
      'Estación de acoplamiento de 40 Gbps con doble salida 4K@60Hz, Ethernet 2.5GbE, lector SD UHS-II y entrega de 96W.',
    priceCents: 26900,
    stock: 15,
    imageUrl:
      'https://images.unsplash.com/photo-1547082299-de196ea013d6?auto=format&fit=crop&w=900&q=80',
    tags: ['workspace', 'thunderbolt', 'dock', 'productividad'],
    categorySlug: 'workspace-productividad',
    cluster: 'audio',
  },
  {
    name: 'Soporte Vertical Aluminio Kovexo Aero',
    slug: 'soporte-aluminio-kovexo-aero',
    description:
      'Elevador ergonómico de aluminio anodizado con ajuste de ángulo y disipación pasiva para laptops de hasta 17".',
    priceCents: 6500,
    stock: 30,
    imageUrl:
      'https://images.unsplash.com/photo-1527864550417-7fd91fc51a46?auto=format&fit=crop&w=900&q=80',
    tags: ['workspace', 'soporte', 'ergonomia', 'aluminio'],
    categorySlug: 'workspace-productividad',
    cluster: 'audio',
  },
  {
    name: 'Brazo Articulado Kovexo Lift Dual',
    slug: 'brazo-articulado-kovexo-lift-dual',
    description:
      'Brazo neumático dual VESA para monitores de hasta 34 pulgadas con gestión interna de cables y montaje C-clamp.',
    priceCents: 13900,
    stock: 19,
    imageUrl:
      'https://images.unsplash.com/photo-1547394765-185e1e68f34e?auto=format&fit=crop&w=900&q=80',
    tags: ['workspace', 'monitor', 'ergonomia', 'setup'],
    categorySlug: 'workspace-productividad',
    cluster: 'gaming',
  },
  {
    name: 'Webcam 4K Kovexo Lens AI',
    slug: 'webcam-4k-kovexo-lens-ai',
    description:
      'Cámara Sony Starvis 4K con enfoque automático por detección de fase, HDR y encuadre inteligente por IA.',
    priceCents: 18900,
    stock: 21,
    imageUrl:
      'https://images.unsplash.com/photo-1587826080692-f439cd0b70da?auto=format&fit=crop&w=900&q=80',
    tags: ['workspace', 'webcam', '4k', 'streaming'],
    categorySlug: 'workspace-productividad',
    cluster: 'gaming',
  },
  {
    name: 'SSD Externo NVMe Kovexo Vault 2TB',
    slug: 'ssd-externo-kovexo-vault-2tb',
    description:
      'Unidad portátil USB 3.2 Gen 2x2 de hasta 2,000 MB/s con carcasa IP67 resistente a caídas de 2 metros.',
    priceCents: 19900,
    stock: 27,
    imageUrl:
      'https://images.unsplash.com/photo-1597872200969-2b65d56bd16b?auto=format&fit=crop&w=900&q=80',
    tags: ['workspace', 'ssd', 'almacenamiento', 'movilidad'],
    categorySlug: 'workspace-productividad',
    cluster: 'mobility',
  },

  // Wearables & Salud (4) -> Total 24 productos
  {
    name: 'Reloj Inteligente Kovexo Chrono Titanium',
    slug: 'reloj-kovexo-chrono-titanium',
    description:
      'Smartwatch con caja de titanio grado 5, pantalla AMOLED zafiro, GPS dual y 14 días de batería.',
    priceCents: 32900,
    stock: 13,
    imageUrl:
      'https://images.unsplash.com/photo-1523275335684-37898b6baf30?auto=format&fit=crop&w=900&q=80',
    tags: ['wearables', 'smartwatch', 'titanio', 'salud'],
    categorySlug: 'wearables-salud',
    cluster: 'mobility',
  },
  {
    name: 'Anillo Biométrico Kovexo Ring S1',
    slug: 'anillo-biometrico-kovexo-ring-s1',
    description:
      'Monitor continuo de sueño, variabilidad cardíaca (HRV) y recuperación en titanio ultraligero de 2.9 gramos.',
    priceCents: 27900,
    stock: 17,
    imageUrl:
      'https://images.unsplash.com/photo-1575311373937-040b8e1fd5b6?auto=format&fit=crop&w=900&q=80',
    tags: ['wearables', 'sueno', 'salud', 'biometria'],
    categorySlug: 'wearables-salud',
    cluster: 'mobility',
  },
  {
    name: 'Auriculares Deportivos Kovexo AirRun Open',
    slug: 'auriculares-kovexo-airrun-open',
    description:
      'Conducción aérea ultraligera IP68 para entrenamiento urbano con conciencia situacional y carga magnética rápida.',
    priceCents: 12900,
    stock: 29,
    imageUrl:
      'https://images.unsplash.com/photo-1590658268037-6bf12165a8df?auto=format&fit=crop&w=900&q=80',
    tags: ['wearables', 'audio', 'deporte', 'running'],
    categorySlug: 'wearables-salud',
    cluster: 'audio',
  },
  {
    name: 'Gafas con Filtro Azul Kovexo Optic Zero',
    slug: 'gafas-kovexo-optic-zero',
    description:
      'Montura japonesa de acetato ultraligero con lentes antirreflejantes que reducen la fatiga ocular frente a pantallas OLED.',
    priceCents: 8900,
    stock: 44,
    imageUrl:
      'https://images.unsplash.com/photo-1574258495973-f010dfbb5371?auto=format&fit=crop&w=900&q=80',
    tags: ['wearables', 'ergonomia', 'salud', 'setup'],
    categorySlug: 'wearables-salud',
    cluster: 'gaming',
  },
];

const CUSTOMER_PROFILES: readonly {
  name: string;
  email: string;
  cluster: 'audio' | 'gaming' | 'mobility';
}[] = [
  { name: 'Lucía Mendoza', email: 'customer1@kovexo.dev', cluster: 'audio' },
  { name: 'Mateo Herrera', email: 'customer2@kovexo.dev', cluster: 'audio' },
  { name: 'Sofía Castro', email: 'customer3@kovexo.dev', cluster: 'audio' },
  { name: 'Daniel Vega', email: 'customer4@kovexo.dev', cluster: 'audio' },
  { name: 'Valentina Ríos', email: 'customer5@kovexo.dev', cluster: 'audio' },
  { name: 'Alejandro Navarro', email: 'customer6@kovexo.dev', cluster: 'gaming' },
  { name: 'Camila Delgado', email: 'customer7@kovexo.dev', cluster: 'gaming' },
  { name: 'Diego Paredes', email: 'customer8@kovexo.dev', cluster: 'gaming' },
  { name: 'Paula Morales', email: 'customer9@kovexo.dev', cluster: 'gaming' },
  { name: 'Sebastián Ortiz', email: 'customer10@kovexo.dev', cluster: 'gaming' },
  { name: 'Elena Vargas', email: 'customer11@kovexo.dev', cluster: 'mobility' },
  { name: 'Nicolás Romero', email: 'customer12@kovexo.dev', cluster: 'mobility' },
  { name: 'Mariana Silva', email: 'customer13@kovexo.dev', cluster: 'mobility' },
  { name: 'Tomás Aguilar', email: 'customer14@kovexo.dev', cluster: 'mobility' },
  { name: 'Andrea Flores', email: 'customer15@kovexo.dev', cluster: 'mobility' },
];

async function main(): Promise<void> {
  const rng = createRng(20261215);

  console.log('Limpiando base de datos Kovexo...');
  await prisma.userEvent.deleteMany();
  await prisma.orderItem.deleteMany();
  await prisma.order.deleteMany();
  await prisma.product.deleteMany();
  await prisma.category.deleteMany();
  await prisma.user.deleteMany();

  const adminEmail = (process.env.ADMIN_EMAIL ?? 'admin@kovexo.dev').trim().toLowerCase();
  const rawAdminPassword = process.env.ADMIN_PASSWORD;
  if (process.env.NODE_ENV === 'production' && !rawAdminPassword) {
    throw new Error('ADMIN_PASSWORD environment variable is required when seeding in production');
  }
  const adminPassword = rawAdminPassword ?? 'Admin123!';

  const adminHash = await bcrypt.hash(adminPassword, 10);
  const customerHash = await bcrypt.hash('Customer123!', 10);

  if (adminEmail !== 'admin@kovexo.dev') {
    await prisma.user.updateMany({
      where: { email: 'admin@kovexo.dev', role: UserRole.ADMIN },
      data: { role: UserRole.CUSTOMER },
    });
  }

  const admin = await prisma.user.upsert({
    where: { email: adminEmail },
    update: {
      passwordHash: adminHash,
      name: 'Administrador Kovexo',
      role: UserRole.ADMIN,
    },
    create: {
      email: adminEmail,
      passwordHash: adminHash,
      name: 'Administrador Kovexo',
      role: UserRole.ADMIN,
    },
  });

  const customers = await Promise.all(
    CUSTOMER_PROFILES.map((profile) =>
      prisma.user.create({
        data: {
          email: profile.email,
          passwordHash: customerHash,
          name: profile.name,
          role: UserRole.CUSTOMER,
        },
      }),
    ),
  );

  const categoryMap = new Map<string, string>();
  for (const cat of CATEGORIES) {
    const created = await prisma.category.create({
      data: {
        name: cat.name,
        slug: cat.slug,
      },
    });
    categoryMap.set(cat.slug, created.id);
  }

  interface CreatedProductRecord {
    id: string;
    priceCents: number;
    cluster: 'audio' | 'gaming' | 'mobility';
  }

  const createdProducts: CreatedProductRecord[] = [];
  for (const item of PRODUCTS) {
    const categoryId = categoryMap.get(item.categorySlug);
    if (!categoryId) {
      throw new Error(`Missing categoryId for slug ${item.categorySlug}`);
    }
    const product = await prisma.product.create({
      data: {
        name: item.name,
        slug: item.slug,
        description: item.description,
        priceCents: item.priceCents,
        stock: item.stock,
        imageUrl: item.imageUrl,
        tags: item.tags,
        categoryId,
        isActive: true,
      },
    });
    createdProducts.push({
      id: product.id,
      priceCents: product.priceCents,
      cluster: item.cluster,
    });
  }

  const productsByCluster = {
    audio: createdProducts.filter((p) => p.cluster === 'audio'),
    gaming: createdProducts.filter((p) => p.cluster === 'gaming'),
    mobility: createdProducts.filter((p) => p.cluster === 'mobility'),
  };

  const eventPayloads: {
    userId: string | null;
    sessionId: string;
    productId: string;
    eventType: UserEventType;
    weight: number;
    createdAt: Date;
  }[] = [];

  let ordersCreated = 0;
  const orderStatuses: readonly OrderStatus[] = [
    OrderStatus.PAID,
    OrderStatus.SHIPPED,
    OrderStatus.DELIVERED,
  ];

  // For each customer, create coherent affinity events (~21 events each = 315) + 3-4 orders
  for (let idx = 0; idx < customers.length; idx++) {
    const customer = customers[idx];
    const profile = CUSTOMER_PROFILES[idx];
    if (!customer || !profile) {
      continue;
    }

    const primaryPool = productsByCluster[profile.cluster];
    const secondaryPool = createdProducts.filter((p) => p.cluster !== profile.cluster);
    const baseSessionId = `sess-${customer.id.slice(-8)}`;

    // 11 primary VIEWs
    for (let v = 0; v < 11; v++) {
      const prod = pickRandom(primaryPool, rng);
      eventPayloads.push({
        userId: customer.id,
        sessionId: `${baseSessionId}-${Math.floor(v / 4) + 1}`,
        productId: prod.id,
        eventType: UserEventType.VIEW,
        weight: EVENT_WEIGHTS.VIEW,
        createdAt: daysAgoDate(Math.floor(rng() * 28), rng),
      });
    }

    // 3 cross-cluster exploratory VIEWs
    for (let v = 0; v < 3; v++) {
      const prod = pickRandom(secondaryPool, rng);
      eventPayloads.push({
        userId: customer.id,
        sessionId: `${baseSessionId}-explore`,
        productId: prod.id,
        eventType: UserEventType.VIEW,
        weight: EVENT_WEIGHTS.VIEW,
        createdAt: daysAgoDate(Math.floor(rng() * 28), rng),
      });
    }

    // 4 primary ADD_TO_CART events
    for (let c = 0; c < 4; c++) {
      const prod = pickRandom(primaryPool, rng);
      eventPayloads.push({
        userId: customer.id,
        sessionId: `${baseSessionId}-cart`,
        productId: prod.id,
        eventType: UserEventType.ADD_TO_CART,
        weight: EVENT_WEIGHTS.ADD_TO_CART,
        createdAt: daysAgoDate(Math.floor(rng() * 25), rng),
      });
    }

    // 3 Orders per customer (1-2 items from primary cluster, creating coherent purchase clusters)
    const numOrders = 3;
    for (let o = 0; o < numOrders; o++) {
      const firstItem = pickRandom(primaryPool, rng);
      const secondItem = rng() > 0.45 ? pickRandom(primaryPool, rng) : null;

      const selectedItems =
        secondItem && secondItem.id !== firstItem.id ? [firstItem, secondItem] : [firstItem];

      const orderDate = daysAgoDate(Math.floor(rng() * 26), rng);
      const lineItems = selectedItems.map((prod) => ({
        productId: prod.id,
        quantity: rng() > 0.8 ? 2 : 1,
        unitPriceCents: prod.priceCents,
      }));

      const totalCents = lineItems.reduce(
        (sum, item) => sum + item.quantity * item.unitPriceCents,
        0,
      );

      await prisma.order.create({
        data: {
          userId: customer.id,
          status: pickRandom(orderStatuses, rng),
          totalCents,
          paymentSessionId: `pp_seed_${idx + 1}_${o + 1}_${Math.floor(rng() * 100000)}`,
          paymentCaptureId: `cap_seed_${idx + 1}_${o + 1}_${Math.floor(rng() * 100000)}`,
          createdAt: orderDate,
          items: {
            create: lineItems,
          },
        },
      });
      ordersCreated += 1;

      for (const line of lineItems) {
        eventPayloads.push({
          userId: customer.id,
          sessionId: `${baseSessionId}-checkout-${o + 1}`,
          productId: line.productId,
          eventType: UserEventType.PURCHASE,
          weight: EVENT_WEIGHTS.PURCHASE,
          createdAt: orderDate,
        });
      }
    }
  }

  // Add anonymous guest sessions (~30 events) to simulate pre-login browsing
  const guestClusters: readonly ('audio' | 'gaming' | 'mobility')[] = [
    'audio',
    'gaming',
    'mobility',
  ];
  for (let g = 0; g < guestClusters.length; g++) {
    const cluster = guestClusters[g];
    if (!cluster) {
      continue;
    }
    const pool = productsByCluster[cluster];
    const guestSessionId = `guest-session-0${g + 1}`;
    for (let e = 0; e < 10; e++) {
      const prod = pickRandom(pool, rng);
      const eventType = e >= 8 ? UserEventType.ADD_TO_CART : UserEventType.VIEW;
      eventPayloads.push({
        userId: null,
        sessionId: guestSessionId,
        productId: prod.id,
        eventType,
        weight: EVENT_WEIGHTS[eventType],
        createdAt: daysAgoDate(Math.floor(rng() * 7), rng),
      });
    }
  }

  await prisma.userEvent.createMany({
    data: eventPayloads,
  });

  console.log('Seed de Kovexo completado con éxito:');
  console.table({
    adminEmail: admin.email,
    customers: customers.length,
    categories: CATEGORIES.length,
    products: createdProducts.length,
    orders: ordersCreated,
    userEvents: eventPayloads.length,
  });
}

main()
  .catch((error: unknown) => {
    console.error('Error ejecutando seed de Kovexo:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
