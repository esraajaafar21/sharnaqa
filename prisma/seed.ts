// Demo seed. Safe to re-run: every run brings the demo data back to the
// same state.
//
// - The admin comes from ADMIN_*; an existing admin is kept.
// - Plans and delivery areas are upserted by their unique names.
// - Seed clothing items are found by their current or former name and
//   updated in place, so their ids stay stable. Their images are copied
//   from prisma/seed-assets.
// - Everything owned by the three demo parents (checkouts, payments,
//   wallet transactions, purchases, rentals, subscriptions, boxes,
//   exchanges, trade-ins, cart, children) is deleted and created again.
// - Other users and items created through the API are not touched.
import 'dotenv/config';
import { copyFile, mkdir } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PrismaPg } from '@prisma/adapter-pg';
import { Pool } from 'pg';
import * as bcrypt from 'bcrypt';
import { PrismaClient } from '../src/generated/prisma/client.js';
import type {
  ChildClothingSize,
  ClothingCondition,
  ClothingStatus,
} from '../src/generated/prisma/enums.js';

const SEED_ASSETS_DIR = join(
  dirname(fileURLToPath(import.meta.url)),
  'seed-assets',
);
const UPLOADS_DIR = join(process.cwd(), 'uploads');
const ITEM_IMAGE_PREFIX = '/uploads/clothing-item/seed-';
const DEMO_PASSWORD = 'Parent1234';
const DAY_MS = 24 * 60 * 60 * 1000;

// ==================== DATES ====================

function today(): Date {
  const now = new Date();
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
}

function daysFromToday(days: number): Date {
  return new Date(today().getTime() + days * DAY_MS);
}

function addMonths(date: Date, months: number): Date {
  const target = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth() + months, 1),
  );
  const lastDay = new Date(
    Date.UTC(target.getUTCFullYear(), target.getUTCMonth() + 1, 0),
  ).getUTCDate();
  target.setUTCDate(Math.min(date.getUTCDate(), lastDay));
  return target;
}

function birthDateForAge(years: number, extraDays = 40): Date {
  return new Date(addMonths(today(), -12 * years).getTime() - extraDays * DAY_MS);
}

function rentalDays(start: Date, end: Date): number {
  return Math.round((end.getTime() - start.getTime()) / DAY_MS) + 1;
}

// ==================== STATIC DATA ====================

const PLANS = [
  { name: 'الباقة الأساسية', monthlyPrice: 150000, itemsCount: 5, durationMonths: 6 },
  { name: 'الباقة الفضية', monthlyPrice: 250000, itemsCount: 8, durationMonths: 12 },
  { name: 'الباقة الذهبية', monthlyPrice: 400000, itemsCount: 12, durationMonths: 12 },
];

const DELIVERY_AREAS: Array<[string, string, number]> = [
  ['دمشق', 'المزة', 5000],
  ['دمشق', 'المالكي', 7000],
  ['دمشق', 'باب توما', 6000],
  ['دمشق', 'ركن الدين', 5000],
  ['ريف دمشق', 'جرمانا', 8000],
  ['ريف دمشق', 'صحنايا', 9000],
  ['ريف دمشق', 'قدسيا', 8000],
  ['حلب', 'الفرقان', 12000],
  ['حلب', 'الشهباء', 12000],
  ['حلب', 'العزيزية', 13000],
  ['حمص', 'الإنشاءات', 10000],
  ['حمص', 'الوعر', 11000],
  ['حمص', 'الحمراء', 10000],
  ['اللاذقية', 'الزراعة', 14000],
  ['اللاذقية', 'مشروع الصليبة', 15000],
  ['اللاذقية', 'الرمل الشمالي', 14000],
];

interface SeedItem {
  key: string;
  name: string;
  formerNames?: string[];
  description: string;
  brand: string;
  color: string;
  category: string;
  size: ChildClothingSize;
  condition: ClothingCondition;
  salePrice: number;
  rentPrice: number;
  images: string[];
}

// Each item's name, category and colour follow its photo. Rentable items
// (rentPrice > 0) are all occasion clothes. `formerNames` lets a renamed
// item keep its row (and id) on databases seeded before the rename.
// No seed photo shows an accessory, so the accessories category has no
// seed items.
const ITEMS: SeedItem[] = [
  // girls
  { key: 'g1', formerNames: ['فستان قطني بأزهار وردية'], name: 'فستان قطني بياقة دانتيل', description: 'فستان قطني بلون وردي فاتح بياقة دانتيل وأكمام منفوخة وحزام بفيونكة.', brand: 'زارا كيدز', color: 'pink', category: 'girls', size: 'SIZE_4Y', condition: 'LIKE_NEW', salePrice: 65000, rentPrice: 0, images: ['cloth2.png'] },
  { key: 'g2', formerNames: ['بلوزة صوف بأكمام منفوخة'], name: 'كنزة صوف محبوكة بأزرار خشبية', description: 'كنزة صوف خضراء محبوكة بنقشة ضفائر وأزرار خشبية، دافئة وناعمة.', brand: 'إتش آند إم', color: 'green', category: 'girls', size: 'SIZE_5Y', condition: 'GOOD', salePrice: 45000, rentPrice: 0, images: ['cloth3.png'] },
  { key: 'g3', formerNames: ['تنورة جينز بحزام قماشي'], name: 'فستان مخملي بياقة دانتيل', description: 'فستان مخملي أخضر بأكمام طويلة وياقة دانتيل وفيونكة على الخصر.', brand: 'مذركير', color: 'green', category: 'girls', size: 'SIZE_6Y', condition: 'LIKE_NEW', salePrice: 55000, rentPrice: 0, images: ['rent.png'] },
  { key: 'g4', formerNames: ['جاكيت شتوي مبطن'], name: 'فستان أورجانزا مطرز بالورود', description: 'فستان أورجانزا وردي بتطريز ورود ناعم وأكمام كشكش.', brand: 'مونسون كيدز', color: 'pink', category: 'girls', size: 'SIZE_4Y', condition: 'NEW', salePrice: 90000, rentPrice: 0, images: ['rent1.png'] },
  { key: 'g5', formerNames: ['طقم رياضي قطني'], name: 'فستان تول مطرز بالورود', description: 'فستان تول أخضر بتطريز ورود ملونة وأكمام قصيرة.', brand: 'لا بيتيت', color: 'green', category: 'girls', size: 'SIZE_7Y', condition: 'GOOD', salePrice: 85000, rentPrice: 0, images: ['rent4.png'] },
  { key: 'g6', name: 'فستان كتان صيفي', description: 'فستان صيفي بلون خوخي بياقة دانتيل وأكمام قصيرة منفوخة.', brand: 'شرنقة', color: 'pink', category: 'girls', size: 'SIZE_3Y', condition: 'LIKE_NEW', salePrice: 50000, rentPrice: 0, images: ['cloth2.png'] },
  { key: 'g7', formerNames: ['كنزة محبوكة بنقشة قلوب'], name: 'كارديغان محبوك بنقشة ضفائر', description: 'كارديغان محبوك بلون أخضر هادئ بنقشة ضفائر وأزرار خشبية.', brand: 'بيبي لاند', color: 'green', category: 'girls', size: 'SIZE_4Y', condition: 'GOOD', salePrice: 38000, rentPrice: 0, images: ['cloth3.png'] },
  { key: 'g8', formerNames: ['بنطال قطني مريح'], name: 'فستان أورجانزا وردي بأكمام كشكش', description: 'فستان أورجانزا وردي مطرز بالورود بأكمام كشكش، للزيارات والمناسبات الصغيرة.', brand: 'كارترز', color: 'pink', category: 'girls', size: 'SIZE_4Y', condition: 'LIKE_NEW', salePrice: 70000, rentPrice: 0, images: ['rent1.png'] },
  { key: 'g9', formerNames: ['كنزة قطنية مقلمة'], name: 'فستان قطني بأكمام منفوخة', description: 'فستان قطني وردي فاتح بأكمام منفوخة وياقة دانتيل بيضاء.', brand: 'كارترز', color: 'pink', category: 'girls', size: 'SIZE_4Y', condition: 'GOOD', salePrice: 40000, rentPrice: 0, images: ['cloth2.png'] },
  { key: 'g10', name: 'فستان شتوي مخملي', description: 'فستان مخملي أخضر دافئ بياقة دانتيل لأيام الشتاء والمناسبات العائلية.', brand: 'مذركير', color: 'green', category: 'girls', size: 'SIZE_4Y', condition: 'LIKE_NEW', salePrice: 70000, rentPrice: 0, images: ['rent.png'] },
  // boys
  { key: 'b1', formerNames: ['قميص كاروه بأكمام طويلة'], name: 'قميص كتان بأكمام طويلة', description: 'قميص كتان بيج بأزرار أمامية وأكمام طويلة، مناسب للمدرسة والطلعات.', brand: 'زارا كيدز', color: 'beige', category: 'boys', size: 'SIZE_5Y', condition: 'LIKE_NEW', salePrice: 42000, rentPrice: 0, images: ['playing.png'] },
  { key: 'b2', formerNames: ['بنطال جينز مرن'], name: 'بنطال قطني أخضر بخصر مطاطي', description: 'بنطال قطني أخضر مريح بخصر مطاطي يناسب اللعب.', brand: 'كارترز', color: 'green', category: 'boys', size: 'SIZE_6Y', condition: 'GOOD', salePrice: 32000, rentPrice: 0, images: ['playing.png'] },
  { key: 'b3', formerNames: ['هودي قطني بطبعة ديناصور'], name: 'جاكيت بقبعة وسحاب', description: 'جاكيت خفيف بلون زيتي بقبعة وسحاب وجيوب جانبية.', brand: 'إتش آند إم', color: 'green', category: 'boys', size: 'SIZE_4Y', condition: 'LIKE_NEW', salePrice: 52000, rentPrice: 0, images: ['cloth4.png'] },
  { key: 'b4', formerNames: ['جاكيت جلد صناعي'], name: 'جاكيت خفيف مقاوم للمطر', description: 'جاكيت زيتي مقاوم للمطر بقبعة وأكمام مطاطية.', brand: 'مانغو كيدز', color: 'green', category: 'boys', size: 'SIZE_8Y', condition: 'NEW', salePrice: 80000, rentPrice: 0, images: ['cloth4.png'] },
  { key: 'b5', formerNames: ['طقم شورت وتيشرت'], name: 'طقم قميص وشورت مع حمالات', description: 'قميص أبيض وشورت بلون القرميد مع حمالات وببيون.', brand: 'كارترز', color: 'multi', category: 'boys', size: 'SIZE_3Y', condition: 'GOOD', salePrice: 60000, rentPrice: 0, images: ['rent2.png'] },
  { key: 'b6', formerNames: ['كنزة صوف بياقة عالية'], name: 'كنزة صوف بأزرار خشبية للأولاد', description: 'كنزة صوف محبوكة خضراء بأزرار خشبية للأيام الباردة.', brand: 'بيبي لاند', color: 'green', category: 'boys', size: 'SIZE_3Y', condition: 'LIKE_NEW', salePrice: 36000, rentPrice: 0, images: ['cloth3.png'] },
  { key: 'b7', formerNames: ['بيجامة قطنية مخططة'], name: 'طقم كتان قميص وبنطال', description: 'طقم من قميص كتان بيج وبنطال قطني أخضر، مريح للعب.', brand: 'كارترز', color: 'beige', category: 'boys', size: 'SIZE_3Y', condition: 'GOOD', salePrice: 45000, rentPrice: 0, images: ['playing.png'] },
  // newborn
  { key: 'n1', name: 'أفرول قطني ناعم', description: 'أفرول بيج بأكمام قصيرة وأزرار أمامية لسهولة التبديل.', brand: 'مذركير', color: 'beige', category: 'newborn', size: 'SIZE_0_3M', condition: 'NEW', salePrice: 30000, rentPrice: 0, images: ['cloth1.png'] },
  { key: 'n2', formerNames: ['طقم ولادة ثلاث قطع'], name: 'مجموعة ملابس مواليد قطنية', description: 'مجموعة قطع قطنية مطوية بألوان هادئة للمولود الجديد.', brand: 'بيبي لاند', color: 'multi', category: 'newborn', size: 'SIZE_3_6M', condition: 'NEW', salePrice: 55000, rentPrice: 0, images: ['sell.jpg'] },
  { key: 'n3', formerNames: ['بطانية أطفال محبوكة'], name: 'أفرول كتان بأكمام قصيرة', description: 'أفرول كتان بيج بأزرار خشبية وأطراف مطاطية.', brand: 'شرنقة', color: 'beige', category: 'newborn', size: 'SIZE_6_9M', condition: 'LIKE_NEW', salePrice: 32000, rentPrice: 0, images: ['cloth1.png'] },
  { key: 'n4', name: 'بودي بأكمام طويلة (عبوة 3)', description: 'ثلاث قطع بودي قطنية بألوان مختلفة.', brand: 'كارترز', color: 'multi', category: 'newborn', size: 'SIZE_9_12M', condition: 'NEW', salePrice: 33000, rentPrice: 0, images: ['sell.jpg'] },
  // shoes
  { key: 's1', formerNames: ['حذاء رياضي خفيف'], name: 'حذاء باليرينا بفيونكة', description: 'حذاء باليرينا بلون كريمي بفيونكة صغيرة ونعل مرن.', brand: 'كلاركس', color: 'white', category: 'shoes', size: 'SIZE_5Y', condition: 'LIKE_NEW', salePrice: 40000, rentPrice: 0, images: ['rent5.png'] },
  // Was a pair of sandals; no seed photo shows sandals.
  { key: 's2', formerNames: ['صندل جلدي صيفي'], name: 'رومبر كتان بأزرار خشبية', description: 'رومبر كتان بيج بأكمام قصيرة، خفيف لأيام الصيف.', brand: 'شرنقة', color: 'beige', category: 'newborn', size: 'SIZE_3_6M', condition: 'GOOD', salePrice: 28000, rentPrice: 0, images: ['cloth1.png'] },
  { key: 's3', formerNames: ['حذاء مناسبات لامع'], name: 'حذاء مناسبات بفيونكة لؤلؤ', description: 'حذاء كريمي ناعم بفيونكة مزينة باللؤلؤ يكمل إطلالة المناسبات.', brand: 'شرنقة', color: 'white', category: 'shoes', size: 'SIZE_6Y', condition: 'LIKE_NEW', salePrice: 45000, rentPrice: 0, images: ['rent5.png'] },
  // Were accessories (hat, backpack, hair ties); no seed photo shows one.
  { key: 'a1', formerNames: ['قبعة شمس قطنية'], name: 'بدلة كتان بيج', description: 'بدلة كتان بيج من جاكيت وبنطال مع قميص أبيض.', brand: 'زارا كيدز', color: 'beige', category: 'boys', size: 'SIZE_5Y', condition: 'LIKE_NEW', salePrice: 110000, rentPrice: 0, images: ['rent3.png'] },
  { key: 'a2', formerNames: ['حقيبة ظهر صغيرة'], name: 'طقم هدية للمولود الجديد', description: 'طقم هدية من قطع قطنية مطوية وسلة صغيرة للمولود الجديد.', brand: 'شرنقة', color: 'multi', category: 'newborn', size: 'SIZE_0_3M', condition: 'NEW', salePrice: 75000, rentPrice: 0, images: ['sell.jpg'] },
  { key: 'a3', formerNames: ['طقم ربطات شعر'], name: 'جاكيت كاكي للمدرسة', description: 'جاكيت كاكي خفيف بقبعة وسحاب، مناسب لطريق المدرسة.', brand: 'إتش آند إم', color: 'green', category: 'boys', size: 'SIZE_6Y', condition: 'GOOD', salePrice: 48000, rentPrice: 0, images: ['cloth4.png'] },
  // occasion (rental pages)
  { key: 'o1', name: 'فستان أميرات منفوش', description: 'فستان أورجانزا وردي منفوش بتطريز ورود، مثالي لأعياد الميلاد.', brand: 'شرنقة', color: 'pink', category: 'occasion', size: 'SIZE_5Y', condition: 'LIKE_NEW', salePrice: 0, rentPrice: 25000, images: ['rent1.png'] },
  { key: 'o2', formerNames: ['فستان سهرة بالدانتيل'], name: 'طقم مناسبات ببيون وحمالات', description: 'قميص أبيض وشورت بلون القرميد مع حمالات وببيون للحفلات والأعراس.', brand: 'لا بيتيت', color: 'multi', category: 'occasion', size: 'SIZE_4Y', condition: 'LIKE_NEW', salePrice: 90000, rentPrice: 20000, images: ['rent2.png'] },
  { key: 'o3', formerNames: ['فستان عيد بتطريز ذهبي'], name: 'فستان عيد مخملي', description: 'فستان مخملي أخضر بياقة دانتيل وفيونكة ساتان للأعياد.', brand: 'شرنقة', color: 'green', category: 'occasion', size: 'SIZE_6Y', condition: 'GOOD', salePrice: 0, rentPrice: 22000, images: ['rent.png'] },
  { key: 'o4', name: 'فستان حفلة بالتول', description: 'فستان تول أخضر بتطريز ورود ملونة وحزام بفيونكة.', brand: 'مونسون كيدز', color: 'green', category: 'occasion', size: 'SIZE_4Y', condition: 'LIKE_NEW', salePrice: 150000, rentPrice: 28000, images: ['rent4.png'] },
  { key: 'o5', formerNames: ['بدلة رسمية ثلاث قطع'], name: 'بدلة رسمية بيج', description: 'بدلة رسمية بيج من جاكيت وبنطال مع منديل جيب.', brand: 'شرنقة', color: 'beige', category: 'occasion', size: 'SIZE_6Y', condition: 'LIKE_NEW', salePrice: 0, rentPrice: 24000, images: ['rent3.png'] },
  { key: 'o6', formerNames: ['بدلة سموكن مع ببيون'], name: 'بدلة كتان للحفلات', description: 'بدلة كتان بيج أنيقة للحفلات والأعراس.', brand: 'لا بيتيت', color: 'beige', category: 'occasion', size: 'SIZE_8Y', condition: 'GOOD', salePrice: 120000, rentPrice: 26000, images: ['rent3.png'] },
  { key: 'o7', formerNames: ['فستان إشبينة أبيض'], name: 'فستان إشبينة مطرز', description: 'فستان تول أخضر مطرز بالورود للأعراس والمناسبات.', brand: 'مونسون كيدز', color: 'green', category: 'occasion', size: 'SIZE_3Y', condition: 'NEW', salePrice: 0, rentPrice: 20000, images: ['rent4.png'] },
  { key: 'o8', formerNames: ['عباية تقليدية مطرزة'], name: 'طقم صيفي للمناسبات مع حمالات', description: 'طقم صيفي من قميص أبيض وشورت مع حمالات وببيون للمناسبات النهارية.', brand: 'شرنقة', color: 'multi', category: 'occasion', size: 'SIZE_5Y', condition: 'LIKE_NEW', salePrice: 70000, rentPrice: 18000, images: ['rent2.png'] },
];

const DEMO_PARENTS = [
  { key: 'rana', name: 'رنا الأحمد', email: 'parent@sharnaqa.test', phone: '0911111111', address: 'دمشق - المزة، شارع الجلاء', walletBalance: 500000 },
  { key: 'laila', name: 'ليلى حداد', email: 'laila@sharnaqa.test', phone: '0922222222', address: 'ريف دمشق - جرمانا', walletBalance: 200000 },
  { key: 'salma', name: 'سلمى خوري', email: 'salma@sharnaqa.test', phone: '0933333333', address: 'حمص - الإنشاءات', walletBalance: 150000 },
] as const;

// ==================== MAIN ====================

async function main() {
  const databaseUrl = process.env.DATABASE_URL;
  const adminEmail = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD;
  const adminName = process.env.ADMIN_NAME;
  const adminPhone = process.env.ADMIN_PHONE;

  if (!databaseUrl || !adminEmail || !adminPassword || !adminName || !adminPhone) {
    throw new Error(
      'DATABASE_URL, ADMIN_EMAIL, ADMIN_PASSWORD, ADMIN_NAME and ADMIN_PHONE are required',
    );
  }

  const pool = new Pool({ connectionString: databaseUrl });
  const prisma = new PrismaClient({ adapter: new PrismaPg(pool) });

  try {
    await seedAdmin(prisma, adminEmail, adminPassword, adminName, adminPhone);
    const plans = await seedPlans(prisma);
    const areas = await seedDeliveryAreas(prisma);
    const parents = await seedDemoParents(prisma);
    await resetDemoActivity(prisma, Object.values(parents));
    const items = await seedItems(prisma);
    await seedDemoActivity(prisma, { plans, areas, parents, items });

    const counts = {
      users: await prisma.user.count(),
      plans: await prisma.subscriptionPlan.count(),
      deliveryAreas: await prisma.deliveryArea.count(),
      clothingItems: await prisma.clothingItem.count(),
      itemImages: await prisma.clothingItemImage.count(),
      subscriptions: await prisma.subscription.count(),
      boxes: await prisma.clothingBox.count(),
      rentals: await prisma.rental.count(),
      purchases: await prisma.purchase.count(),
      tradeIns: await prisma.tradeIn.count(),
      checkouts: await prisma.checkout.count(),
    };

    console.log('Seed finished.', counts);
  } finally {
    await prisma.$disconnect();
    await pool.end();
  }
}

type Db = PrismaClient;

async function seedAdmin(
  prisma: Db,
  email: string,
  password: string,
  name: string,
  phone: string,
) {
  const existing = await prisma.user.findFirst({
    where: { email: { equals: email, mode: 'insensitive' } },
    select: { id: true, role: true, email: true },
  });

  if (existing) {
    if (existing.role !== 'ADMIN') {
      throw new Error(`A user with email ${email} already exists and is not an ADMIN.`);
    }

    if (existing.email !== email) {
      await prisma.user.update({ where: { id: existing.id }, data: { email } });
    }

    console.log('Admin already exists.');
    return;
  }

  await prisma.user.create({
    data: {
      name,
      email,
      phone,
      password: await bcrypt.hash(password, 12),
      role: 'ADMIN',
    },
  });

  console.log('Admin user created.');
}

async function seedPlans(prisma: Db) {
  const result: Record<string, { id: number; monthlyPrice: number; durationMonths: number }> = {};

  for (const plan of PLANS) {
    const row = await prisma.subscriptionPlan.upsert({
      where: { name: plan.name },
      create: { ...plan, isActive: true },
      update: { ...plan, isActive: true },
    });

    result[plan.name] = {
      id: row.id,
      monthlyPrice: plan.monthlyPrice,
      durationMonths: plan.durationMonths,
    };
  }

  return result;
}

async function seedDeliveryAreas(prisma: Db) {
  const result: Record<string, { id: number; governorate: string; area: string; shippingFee: number }> = {};

  for (const [governorate, area, shippingFee] of DELIVERY_AREAS) {
    const row = await prisma.deliveryArea.upsert({
      where: { governorate_area: { governorate, area } },
      create: { governorate, area, shippingFee, isActive: true },
      update: { shippingFee, isActive: true },
    });

    result[area] = { id: row.id, governorate, area, shippingFee };
  }

  return result;
}

async function seedDemoParents(prisma: Db) {
  const password = await bcrypt.hash(DEMO_PASSWORD, 12);
  const result: Record<string, number> = {};

  for (const parent of DEMO_PARENTS) {
    const data = {
      name: parent.name,
      phone: parent.phone,
      address: parent.address,
      password,
      role: 'PARENT' as const,
      walletBalance: parent.walletBalance,
    };

    const row = await prisma.user.upsert({
      where: { email: parent.email },
      create: { ...data, email: parent.email },
      update: data,
    });

    result[parent.key] = row.id;
  }

  return result as Record<(typeof DEMO_PARENTS)[number]['key'], number>;
}

// Deletes every row owned by the demo parents, in foreign-key order.
async function resetDemoActivity(prisma: Db, userIds: number[]) {
  const mine = { userId: { in: userIds } };
  const mySubscriptions = { subscription: { is: mine } };

  // Items touched by demo activity that are not seed items get released.
  const touched = new Set<number>();
  const collect = (rows: Array<{ clothingItemId: number }>) =>
    rows.forEach((row) => touched.add(row.clothingItemId));

  collect(await prisma.purchase.findMany({ where: mine, select: { clothingItemId: true } }));
  collect(await prisma.rental.findMany({ where: mine, select: { clothingItemId: true } }));
  collect(
    await prisma.boxItem.findMany({
      where: { box: { is: mySubscriptions } },
      select: { clothingItemId: true },
    }),
  );

  const checkouts = await prisma.checkout.findMany({ where: mine, select: { id: true } });
  const checkoutIds = checkouts.map((checkout) => checkout.id);

  await prisma.walletTransaction.deleteMany({ where: mine });
  await prisma.shipment.deleteMany({ where: { checkoutId: { in: checkoutIds } } });
  await prisma.inventoryHold.deleteMany({ where: { checkoutId: { in: checkoutIds } } });
  await prisma.payment.deleteMany({ where: mine });
  await prisma.purchase.deleteMany({ where: mine });
  await prisma.rental.deleteMany({ where: mine });
  await prisma.sizeExchange.deleteMany({ where: mySubscriptions });
  await prisma.clothingBox.deleteMany({ where: mySubscriptions });
  await prisma.subscription.deleteMany({ where: mine });
  await prisma.checkout.deleteMany({ where: mine });
  await prisma.cartItem.deleteMany({ where: { cart: { is: mine } } });
  await prisma.cart.deleteMany({ where: mine });
  await prisma.tradeIn.deleteMany({ where: mine });
  await prisma.child.deleteMany({ where: mine });

  const seedNames = ITEMS.flatMap(itemNames);

  await prisma.clothingItem.updateMany({
    where: {
      id: { in: [...touched] },
      name: { notIn: seedNames },
      status: { in: ['IN_BOX', 'RENTED', 'SOLD'] },
    },
    data: { status: 'AVAILABLE' },
  });
}

// Item ids that other (non-demo) activity still holds.
async function findBusyItemIds(prisma: Db, ids: number[]): Promise<Set<number>> {
  const busy = new Set<number>();
  const add = (rows: Array<{ clothingItemId: number }>) =>
    rows.forEach((row) => busy.add(row.clothingItemId));

  add(
    await prisma.purchase.findMany({
      where: { clothingItemId: { in: ids }, status: { not: 'CANCELLED' } },
      select: { clothingItemId: true },
    }),
  );
  add(
    await prisma.rental.findMany({
      where: { clothingItemId: { in: ids }, status: { in: ['PENDING', 'ACTIVE', 'OVERDUE'] } },
      select: { clothingItemId: true },
    }),
  );
  add(
    await prisma.boxItem.findMany({
      where: { clothingItemId: { in: ids }, box: { is: { status: { not: 'RETURNED' } } } },
      select: { clothingItemId: true },
    }),
  );
  add(
    await prisma.inventoryHold.findMany({
      where: { clothingItemId: { in: ids }, status: 'ACTIVE' },
      select: { clothingItemId: true },
    }),
  );

  return busy;
}

// The current and former names of a seed item.
function itemNames(item: SeedItem): string[] {
  return [item.name, ...(item.formerNames ?? [])];
}

// A name used by two seed items would let one item take over the other's
// row, so every current and former name must be unique.
function assertUniqueItemNames() {
  const seen = new Set<string>();

  for (const name of ITEMS.flatMap(itemNames)) {
    if (seen.has(name)) {
      throw new Error(`Seed item name "${name}" is used twice.`);
    }

    seen.add(name);
  }
}

async function seedItems(prisma: Db) {
  assertUniqueItemNames();
  await mkdir(join(UPLOADS_DIR, 'clothing-item'), { recursive: true });

  const files = new Set(ITEMS.flatMap((item) => item.images));

  for (const file of files) {
    await copyFile(
      join(SEED_ASSETS_DIR, file),
      join(UPLOADS_DIR, 'clothing-item', `seed-${file}`),
    );
  }

  const ids: Record<string, number> = {};

  for (const item of ITEMS) {
    const data = {
      name: item.name,
      description: item.description,
      brand: item.brand,
      color: item.color,
      category: item.category,
      size: item.size,
      condition: item.condition,
      salePrice: item.salePrice,
      rentPrice: item.rentPrice,
    };

    const existing = await prisma.clothingItem.findFirst({
      where: { name: { in: itemNames(item) } },
      orderBy: { id: 'asc' },
      select: { id: true },
    });

    const row = existing
      ? await prisma.clothingItem.update({ where: { id: existing.id }, data })
      : await prisma.clothingItem.create({ data: { ...data, status: 'AVAILABLE' } });

    ids[item.key] = row.id;

    await prisma.clothingItemImage.deleteMany({
      where: { clothingItemId: row.id, imageUrl: { startsWith: ITEM_IMAGE_PREFIX } },
    });

    await prisma.clothingItemImage.createMany({
      data: item.images.map((file) => ({
        clothingItemId: row.id,
        imageUrl: `${ITEM_IMAGE_PREFIX}${file}`,
      })),
    });
  }

  const allIds = Object.values(ids);
  const busy = await findBusyItemIds(prisma, allIds);
  const free = allIds.filter((id) => !busy.has(id));

  if (busy.size > 0) {
    console.warn(`Kept the status of ${busy.size} seed items used by other users.`);
  }

  await prisma.cleaningRecord.deleteMany({ where: { clothingItemId: { in: free } } });
  await prisma.clothingItem.updateMany({
    where: { id: { in: free } },
    data: { status: 'AVAILABLE' },
  });

  return ids;
}

interface ActivityContext {
  plans: Awaited<ReturnType<typeof seedPlans>>;
  areas: Awaited<ReturnType<typeof seedDeliveryAreas>>;
  parents: Awaited<ReturnType<typeof seedDemoParents>>;
  items: Record<string, number>;
}

async function setItemStatus(prisma: Db, ids: number[], status: ClothingStatus) {
  await prisma.clothingItem.updateMany({ where: { id: { in: ids } }, data: { status } });
}

async function createPaidCheckout(
  prisma: Db,
  input: {
    userId: number;
    total: number;
    createdAt: Date;
    shippingFee?: number;
    area?: { id: number; governorate: string; area: string };
    recipient?: { name: string; phone: string; address: string; time?: string };
  },
) {
  const checkout = await prisma.checkout.create({
    data: {
      userId: input.userId,
      total: input.total,
      status: 'PAID',
      createdAt: input.createdAt,
      expiresAt: new Date(input.createdAt.getTime() + 60 * 60 * 1000),
      shippingFee: input.shippingFee ?? 0,
      deliveryAreaId: input.area?.id ?? null,
      governorate: input.area?.governorate ?? null,
      area: input.area?.area ?? null,
      recipientName: input.recipient?.name ?? null,
      deliveryPhone: input.recipient?.phone ?? null,
      detailedAddress: input.recipient?.address ?? null,
      preferredDeliveryTime: input.recipient?.time ?? null,
    },
  });

  await prisma.payment.create({
    data: {
      userId: input.userId,
      amount: input.total,
      type: 'WALLET',
      status: 'PAID',
      refType: 'CHECKOUT',
      refId: checkout.id,
      checkoutId: checkout.id,
      paidAt: input.createdAt,
      createdAt: input.createdAt,
    },
  });

  await prisma.walletTransaction.create({
    data: {
      userId: input.userId,
      amount: input.total,
      type: 'DEBIT',
      refType: 'CHECKOUT',
      refId: checkout.id,
      checkoutId: checkout.id,
      transactedAt: input.createdAt,
    },
  });

  return checkout;
}

// An ACTIVE subscription paid through a checkout, with monthly payments.
async function createSubscription(
  prisma: Db,
  input: {
    userId: number;
    childId: number;
    plan: { id: number; monthlyPrice: number; durationMonths: number };
    startDate: Date;
    paidCycles: number;
    // The first box address given at checkout. Without it the boxes
    // fall back to the profile address.
    delivery?: {
      area: { id: number; governorate: string; area: string };
      recipient: { name: string; phone: string; address: string; time?: string };
    };
  },
) {
  const checkout = await createPaidCheckout(prisma, {
    userId: input.userId,
    total: input.plan.monthlyPrice,
    createdAt: input.startDate,
    area: input.delivery?.area,
    recipient: input.delivery?.recipient,
  });

  const subscription = await prisma.subscription.create({
    data: {
      userId: input.userId,
      childId: input.childId,
      planId: input.plan.id,
      status: 'ACTIVE',
      startDate: input.startDate,
      endDate: addMonths(input.startDate, input.plan.durationMonths),
      checkoutId: checkout.id,
      createdAt: input.startDate,
    },
  });

  for (let cycle = 1; cycle <= input.plan.durationMonths; cycle++) {
    const dueAt = addMonths(input.startDate, cycle - 1);
    const paid = cycle <= input.paidCycles;

    const payment = await prisma.subscriptionMonthlyPayment.create({
      data: {
        subscriptionId: subscription.id,
        cycleNumber: cycle,
        amount: input.plan.monthlyPrice,
        dueAt,
        status: paid ? 'PAID' : 'PENDING',
        paidAt: paid ? dueAt : null,
      },
    });

    // Cycle 1 was paid by the checkout; later cycles from the wallet.
    if (paid && cycle > 1) {
      await prisma.walletTransaction.create({
        data: {
          userId: input.userId,
          amount: input.plan.monthlyPrice,
          type: 'DEBIT',
          refType: 'SUBSCRIPTION',
          refId: subscription.id,
          subscriptionMonthlyPaymentId: payment.id,
          transactedAt: dueAt,
        },
      });
    }
  }

  return subscription;
}

async function createBox(
  prisma: Db,
  input: {
    subscriptionId: number;
    cycleNumber: number;
    status: 'PREPARING' | 'SHIPPED' | 'DELIVERED' | 'RETURNED';
    createdAt: Date;
    itemIds: number[];
  },
) {
  const day = DAY_MS;
  const shipped = input.status !== 'PREPARING';
  const delivered = input.status === 'DELIVERED' || input.status === 'RETURNED';

  return prisma.clothingBox.create({
    data: {
      subscriptionId: input.subscriptionId,
      cycleNumber: input.cycleNumber,
      status: input.status,
      createdAt: input.createdAt,
      shippedAt: shipped ? new Date(input.createdAt.getTime() + 2 * day) : null,
      deliveredAt: delivered ? new Date(input.createdAt.getTime() + 4 * day) : null,
      returnedAt: input.status === 'RETURNED' ? new Date(input.createdAt.getTime() + 28 * day) : null,
      boxItems: {
        create: input.itemIds.map((clothingItemId) => ({ clothingItemId })),
      },
    },
  });
}

async function seedDemoActivity(prisma: Db, ctx: ActivityContext) {
  const { plans, areas, parents, items } = ctx;
  const item = (key: string) => {
    const id = items[key];
    if (!id) throw new Error(`Unknown seed item ${key}`);
    return id;
  };

  // ---------- Demo parent: رنا الأحمد ----------
  const salma = await prisma.child.create({
    data: {
      userId: parents.rana,
      name: 'سلمى',
      birthDate: birthDateForAge(4),
      height: 104,
      stylePrefs: { gender: 'girl', colors: ['pink', 'white'], styles: ['casual', 'dresses'] },
    },
  });

  await prisma.child.create({
    data: {
      userId: parents.rana,
      name: 'آدم',
      birthDate: birthDateForAge(2),
      height: 88,
      stylePrefs: { gender: 'boy', colors: ['blue', 'green'], styles: ['sporty'] },
    },
  });

  // One ACTIVE subscription with one box in each status.
  const silverStart = addMonths(today(), -3);
  const silver = await createSubscription(prisma, {
    userId: parents.rana,
    childId: salma.id,
    plan: plans['الباقة الفضية'],
    startDate: silverStart,
    paidCycles: 4,
    // Boxes go to the grandmother, not to the profile address.
    delivery: {
      area: areas['المالكي'],
      recipient: {
        name: 'هدى الأحمد',
        phone: '0944444444',
        address: 'شارع أبو رمانة، بناء 7، الطابق الثاني',
        time: 'مساءً بعد الساعة 5',
      },
    },
  });

  await createBox(prisma, { subscriptionId: silver.id, cycleNumber: 1, status: 'RETURNED', createdAt: silverStart, itemIds: [item('g3'), item('g2')] });
  await createBox(prisma, { subscriptionId: silver.id, cycleNumber: 2, status: 'DELIVERED', createdAt: addMonths(silverStart, 1), itemIds: [item('g7'), item('g8')] });
  await createBox(prisma, { subscriptionId: silver.id, cycleNumber: 3, status: 'SHIPPED', createdAt: addMonths(silverStart, 2), itemIds: [item('g9')] });
  await createBox(prisma, { subscriptionId: silver.id, cycleNumber: 4, status: 'PREPARING', createdAt: addMonths(silverStart, 3), itemIds: [item('g10')] });
  await setItemStatus(prisma, [item('g7'), item('g8'), item('g9'), item('g10')], 'IN_BOX');

  // One paid purchase, delivered to Damascus.
  const mazzeh = areas['المزة'];
  const purchasePrice = ITEMS.find((i) => i.key === 'g6')!.salePrice;
  const purchaseDate = daysFromToday(-10);
  const purchaseCheckout = await createPaidCheckout(prisma, {
    userId: parents.rana,
    total: purchasePrice + mazzeh.shippingFee,
    createdAt: purchaseDate,
    shippingFee: mazzeh.shippingFee,
    area: mazzeh,
    recipient: { name: 'رنا الأحمد', phone: '0911111111', address: 'شارع الجلاء، بناء 12، الطابق الثالث' },
  });

  await prisma.purchase.create({
    data: {
      userId: parents.rana,
      clothingItemId: item('g6'),
      price: purchasePrice,
      status: 'PAID',
      checkoutId: purchaseCheckout.id,
      createdAt: purchaseDate,
    },
  });
  await prisma.shipment.create({ data: { checkoutId: purchaseCheckout.id, status: 'PENDING' } });
  await setItemStatus(prisma, [item('g6')], 'SOLD');

  // One PENDING trade-in with a photo.
  await mkdir(join(UPLOADS_DIR, 'trade-in'), { recursive: true });
  await copyFile(join(SEED_ASSETS_DIR, 'sell.jpg'), join(UPLOADS_DIR, 'trade-in', 'seed-sell.jpg'));
  await prisma.tradeIn.create({
    data: {
      userId: parents.rana,
      description: 'فستان صيفي قطني بحالة ممتازة، لبسته ابنتي مرتين فقط.',
      size: 'SIZE_4Y',
      condition: 'LIKE_NEW',
      brand: 'زارا كيدز',
      category: 'girls',
      color: 'multi',
      status: 'PENDING',
      images: { create: [{ imageUrl: '/uploads/trade-in/seed-sell.jpg' }] },
    },
  });

  // ---------- ليلى حداد ----------
  const yousef = await prisma.child.create({
    data: {
      userId: parents.laila,
      name: 'يوسف',
      birthDate: birthDateForAge(3),
      height: 96,
      stylePrefs: { gender: 'boy', colors: ['blue'], styles: ['casual'] },
    },
  });

  const basicStart = addMonths(today(), -1);
  const basic = await createSubscription(prisma, {
    userId: parents.laila,
    childId: yousef.id,
    plan: plans['الباقة الأساسية'],
    startDate: basicStart,
    paidCycles: 1,
  });

  const lailaBox = await createBox(prisma, { subscriptionId: basic.id, cycleNumber: 1, status: 'DELIVERED', createdAt: basicStart, itemIds: [item('b6'), item('b7')] });
  await setItemStatus(prisma, [item('b6'), item('b7')], 'IN_BOX');

  await prisma.sizeExchange.create({
    data: {
      subscriptionId: basic.id,
      oldBoxId: lailaBox.id,
      reason: 'المقاس صغير على يوسف، نحتاج مقاس 4 سنوات.',
      status: 'PENDING',
    },
  });

  // ACTIVE rental: the suit is with the customer.
  const suitStart = daysFromToday(-2);
  const suitEnd = daysFromToday(1);
  await prisma.rental.create({
    data: {
      userId: parents.laila,
      clothingItemId: item('o5'),
      startDate: suitStart,
      endDate: suitEnd,
      price: ITEMS.find((i) => i.key === 'o5')!.rentPrice * rentalDays(suitStart, suitEnd),
      status: 'ACTIVE',
      notes: 'تقصير الأكمام 2 سم قبل التسليم.',
    },
  });
  await setItemStatus(prisma, [item('o5')], 'RENTED');

  // ---------- سلمى خوري ----------
  await prisma.child.create({
    data: {
      userId: parents.salma,
      name: 'نور',
      birthDate: birthDateForAge(7),
      height: 122,
      stylePrefs: { gender: 'girl', colors: ['white', 'beige'], styles: ['classic'] },
    },
  });

  // PENDING rental: booked for next week, item stays AVAILABLE.
  const dressStart = daysFromToday(5);
  const dressEnd = daysFromToday(7);
  await prisma.rental.create({
    data: {
      userId: parents.salma,
      clothingItemId: item('o1'),
      startDate: dressStart,
      endDate: dressEnd,
      price: ITEMS.find((i) => i.key === 'o1')!.rentPrice * rentalDays(dressStart, dressEnd),
      status: 'PENDING',
      notes: 'حفلة عيد ميلاد، التسليم صباحاً.',
    },
  });
}

main().catch((error) => {
  console.error('Seed failed:', error);
  process.exit(1);
});
