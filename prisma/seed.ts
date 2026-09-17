import { PrismaClient, DonationType, PaymentMethod, BookRegion, BookOrderStatus } from '@prisma/client';
import * as bcrypt from 'bcrypt';

const prisma = new PrismaClient();

const NAMES = [
  'John Wick',
  'Aarya Bajracharya',
  'Sita Sharma',
  'Ram Thapa',
  'Maya Gurung',
  'Bikash Karki',
  'Nisha Adhikari',
  'Prakash Rai',
  'Anjali Shrestha',
  'Hari Poudel',
  'Sunita Magar',
  'Dipesh Tamang',
  'Kiran Basnet',
  'Pooja KC',
  'Rajan Bhandari',
  'Meera Joshi',
  'Sanjay Lama',
  'Binita Dahal',
  'Gopal Singh',
  'Laxmi Pandey',
];

const CITIES = [
  { city: 'Kathmandu', country: 'NP', region: 'INSIDE_VALLEY' as BookRegion },
  { city: 'Lalitpur', country: 'NP', region: 'INSIDE_VALLEY' as BookRegion },
  { city: 'Bhaktapur', country: 'NP', region: 'INSIDE_VALLEY' as BookRegion },
  { city: 'Pokhara', country: 'NP', region: 'OUTSIDE_VALLEY' as BookRegion },
  { city: 'Biratnagar', country: 'NP', region: 'OUTSIDE_VALLEY' as BookRegion },
  { city: 'London', country: 'GB', region: 'OUTSIDE_VALLEY' as BookRegion },
  { city: 'New York', country: 'US', region: 'OUTSIDE_VALLEY' as BookRegion },
];

function pad(prefix: string, n: number, width = 4) {
  return `${prefix}${String(n).padStart(width, '0')}`;
}

function atYearMonth(year: number, month: number, day = 12) {
  return new Date(year, month, day, 12, 9, 0);
}

async function main() {
  await prisma.membershipScan.deleteMany();
  await prisma.doctor.deleteMany();
  await prisma.walletTransaction.deleteMany();
  await prisma.bookOrderItem.deleteMany();
  await prisma.bookOrder.deleteMany();
  await prisma.donation.deleteMany();
  await prisma.membership.deleteMany();
  await prisma.clinicMember.deleteMany();
  await prisma.driverRegistration.deleteMany();
  await prisma.deviceToken.deleteMany();
  await prisma.payment.deleteMany();
  await prisma.wallet.deleteMany();
  await prisma.otpChallenge.deleteMany();
  await prisma.passwordResetToken.deleteMany();
  await prisma.refreshToken.deleteMany();
  await prisma.adminNotification.deleteMany();
  await prisma.pushCampaign.deleteMany();
  await prisma.video.deleteMany();
  await prisma.bookChapter.deleteMany();
  await prisma.book.deleteMany();
  await prisma.clinic.deleteMany();
  await prisma.membershipPlan.deleteMany();
  await prisma.walletAccount.deleteMany();
  await prisma.bankAccount.deleteMany();
  await prisma.appUser.deleteMany();
  await prisma.admin.deleteMany();

  const passwordHash = await bcrypt.hash('KalkiAdmin@123', 10);
  const userPasswordHash = await bcrypt.hash('KalkiUser@123', 10);
  const admin = await prisma.admin.create({
    data: {
      name: 'Jacob Jones',
      email: 'admin@kalki.local',
      passwordHash,
      role: 'SUPER_ADMIN',
    },
  });

  const users: Awaited<ReturnType<typeof prisma.appUser.create>>[] = [];
  for (let i = 0; i < NAMES.length; i++) {
    const loc = CITIES[i % CITIES.length];
    const user = await prisma.appUser.create({
      data: {
        publicId: String(10001 + i),
        memberCode: pad('K', 999 + i),
        name: NAMES[i],
        email: `${NAMES[i].toLowerCase().replace(/\s+/g, '.')}@mail.com`,
        phone: `984${String(1000000 + i).slice(-7)}`,
        passwordHash: userPasswordHash,
        emailVerifiedAt: new Date(),
        countryCode: loc.country,
        city: loc.city,
        wallet: { create: { balanceCents: 50_000_00 } },
      },
    });
    users.push(user);
  }

  const [basic, gold, lifetime] = await Promise.all([
    prisma.membershipPlan.create({
      data: { name: 'Basic', code: 'BASIC', priceCents: 15_000_00, durationMonths: 12 },
    }),
    prisma.membershipPlan.create({
      data: { name: 'Gold', code: 'GOLD', priceCents: 35_000_00, durationMonths: 12 },
    }),
    prisma.membershipPlan.create({
      data: { name: 'Lifetime', code: 'LIFE', priceCents: 99_000_00, durationMonths: 120 },
    }),
    prisma.membershipPlan.create({
      data: {
        name: 'Book Bonus 2 Year',
        code: 'BOOK_BONUS_2Y',
        priceCents: 0,
        durationMonths: 24,
        isActive: false,
      },
    }),
  ]);
  const plans = [basic, gold, lifetime];

  const clinics = await Promise.all(
    ['Kathmandu Clinic', 'Lalitpur Clinic', 'Pokhara Clinic', 'Biratnagar Clinic'].map((name, i) =>
      prisma.clinic.create({
        data: {
          publicId: pad('ID', i + 1, 3),
          name,
          email: `clinic${i + 1}@kalki.local`,
          phone: `01-4${400000 + i}`,
          city: ['Kathmandu', 'Lalitpur', 'Pokhara', 'Biratnagar'][i],
          address: `${name} Road`,
          mapUrl: `https://maps.google.com/?q=${encodeURIComponent(name)}`,
        },
      }),
    ),
  );

  for (let i = 0; i < users.length; i++) {
    await prisma.clinicMember.create({
      data: { userId: users[i].id, clinicId: clinics[i % clinics.length].id },
    });
  }

  const doctorPasswordHash = await bcrypt.hash('KalkiDoctor@123', 10);
  await prisma.doctor.create({
    data: {
      publicId: pad('DOC', 1, 3),
      name: 'Dr. Subhodip Bagchi',
      email: 'doctor@kalki.local',
      passwordHash: doctorPasswordHash,
      phone: '9800000001',
      clinicId: clinics[0].id,
    },
  });

  let payN = 99;
  const years = [2024, 2025, 2026];
  const donationTypes: DonationType[] = ['DOCTOR', 'DOWRY', 'GENERAL'];
  const methods: PaymentMethod[] = ['BANK', 'WALLET'];

  for (let i = 0; i < 48; i++) {
    const user = users[i % users.length];
    const year = years[i % years.length];
    const month = i % 12;
    const type = donationTypes[i % 3];
    const method = methods[i % 2];
    const amount = [150_00, 500_00, 2000_00, 5000_00][i % 4];
    const createdAt = atYearMonth(year, month, 10 + (i % 15));
    const payment = await prisma.payment.create({
      data: {
        publicId: pad('TRA', payN++),
        userId: user.id,
        amountCents: amount,
        method,
        purpose: 'DONATION',
        status: i % 9 === 0 ? 'PENDING' : 'APPROVED',
        paidAt: i % 9 === 0 ? null : createdAt,
        createdAt,
      },
    });
    await prisma.donation.create({
      data: { userId: user.id, type, paymentId: payment.id, createdAt },
    });
  }

  for (let i = 0; i < users.length; i++) {
    const plan = plans[i % plans.length];
    const user = users[i];
    const createdAt = atYearMonth(2025, i % 12, 5);
    const payment = await prisma.payment.create({
      data: {
        publicId: pad('TRA', payN++),
        userId: user.id,
        amountCents: plan.priceCents,
        method: 'BANK',
        purpose: 'MEMBERSHIP',
        status: 'APPROVED',
        paidAt: createdAt,
        createdAt,
      },
    });
    const expiresAt = new Date(createdAt);
    expiresAt.setMonth(expiresAt.getMonth() + plan.durationMonths);
    await prisma.membership.create({
      data: {
        userId: user.id,
        planId: plan.id,
        paymentId: payment.id,
        startedAt: createdAt,
        expiresAt,
        createdAt,
      },
    });
  }

  const books = await Promise.all(
    [
      ['Bhagavad Gita', 'Vyasa', 800_00, 40, 'PHYSICAL', 'en', 'Sacred dialogue on duty and devotion.'],
      ['Kalki Purana', 'Various', 1200_00, 25, 'PHYSICAL', 'en', 'Account of the tenth avatar of Vishnu.'],
      ['Yoga Sutras', 'Patanjali', 600_00, 30, 'DIGITAL', 'en', 'Foundational text of classical yoga.'],
      ['Nepal Itihas', 'Baburam Acharya', 450_00, 18, 'PHYSICAL', 'np', 'History of Nepal for general readers.'],
      ['Srimad Bhagavatam', 'Vyasa', 1500_00, 12, 'PHYSICAL', 'en', 'Stories of Krishna and the devotees.'],
    ].map(([title, author, price, stock, type, language, description]) =>
      prisma.book.create({
        data: {
          title: String(title),
          author: String(author),
          priceCents: Number(price),
          stock: Number(stock),
          type: type as 'PHYSICAL' | 'DIGITAL',
          language: String(language),
          description: String(description),
          shortDetails: 'Includes 2 year membership free on purchase.',
          offerKind: title === 'Bhagavad Gita' ? 'VALLEY_CLINIC' : title === 'Kalki Purana' ? 'SPONSOR_GENZ' : 'NONE',
        },
      }),
    ),
  );

  const orderStatuses: BookOrderStatus[] = ['APPROVED', 'SHIPPED', 'DELIVERED', 'PENDING'];
  for (let i = 0; i < 36; i++) {
    const user = users[i % users.length];
    const loc = CITIES[i % CITIES.length];
    const book = books[i % books.length];
    const qty = 1 + (i % 3);
    const year = years[i % years.length];
    const createdAt = atYearMonth(year, i % 12, 8);
    const payment = await prisma.payment.create({
      data: {
        publicId: pad('TRA', payN++),
        userId: user.id,
        amountCents: book.priceCents * qty,
        method: i % 3 === 0 ? 'WALLET' : 'BANK',
        purpose: 'BOOK_ORDER',
        status: i % 8 === 0 ? 'PENDING' : 'APPROVED',
        paidAt: i % 8 === 0 ? null : createdAt,
        createdAt,
      },
    });
    await prisma.bookOrder.create({
      data: {
        publicId: pad('BO', 1001 + i),
        userId: user.id,
        paymentId: payment.id,
        region: loc.region,
        city: loc.city,
        countryCode: loc.country,
        status: orderStatuses[i % orderStatuses.length],
        createdAt,
        items: {
          create: {
            bookId: book.id,
            titleSnapshot: book.title,
            qty,
            unitPriceCents: book.priceCents,
          },
        },
      },
    });
  }

  for (let i = 0; i < 12; i++) {
    const user = users[i];
    await prisma.driverRegistration.create({
      data: {
        publicId: pad('DR', 1001 + i),
        userId: user.id,
        name: user.name,
        phone: user.phone ?? `984${String(1000000 + i).slice(-7)}`,
        email: user.email,
        licenseNumber: `NP-${10000 + i}`,
        vehicleType: i % 2 === 0 ? 'Bike' : 'Car',
        vehicleNumber: `BA ${10 + i} PA ${1000 + i}`,
        city: user.city,
        countryCode: user.countryCode,
        status: i % 5 === 0 ? 'PENDING' : i % 5 === 1 ? 'REJECTED' : 'APPROVED',
        reviewedAt: i % 5 === 0 ? null : new Date(),
      },
    });
  }

  await prisma.video.createMany({
    data: [
      {
        title: 'Message from Mr 666',
        description: 'लुसिफर भन्दा ठूलो शैतान',
        sourceUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        published: true,
        isFeatured: true,
        sortOrder: 0,
      },
      {
        title: 'Kalki Sena Introduction',
        description: 'Who we are and how Drive helps the community.',
        sourceUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        published: true,
        sortOrder: 1,
      },
      {
        title: 'Clinic membership walkthrough',
        sourceUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        published: true,
        sortOrder: 2,
      },
      {
        title: 'Draft: Driver onboarding',
        sourceUrl: 'https://www.youtube.com/watch?v=dQw4w9WgXcQ',
        published: false,
        sortOrder: 3,
      },
    ],
  });

  await prisma.bankAccount.createMany({
    data: [
      {
        bankName: 'Nabil Bank',
        accountName: 'Kalki Sena Drive',
        accountNumberMasked: '****4521',
        branch: 'Durbar Marg',
        isDefault: true,
      },
      {
        bankName: 'NIC Asia',
        accountName: 'Kalki Sena Drive',
        accountNumberMasked: '****8890',
        branch: 'New Road',
        isDefault: false,
      },
    ],
  });

  await prisma.walletAccount.createMany({
    data: [
      {
        name: 'eSewa',
        details: '9806800001',
        isDefault: true,
      },
      {
        name: 'Khalti',
        details: '9800000005',
        isDefault: false,
      },
    ],
  });

  await prisma.pushCampaign.createMany({
    data: [
      {
        title: 'Membership renewal',
        body: 'Renew your Kalki Sena membership this month.',
        audience: 'MEMBERS',
        status: 'SENT',
        sentAt: new Date(),
        sentCount: 20,
      },
      {
        title: 'New book arrival',
        body: 'Bhagavad Gita restocked in the catalog.',
        audience: 'ALL',
        status: 'DRAFT',
      },
    ],
  });

  await prisma.adminNotification.createMany({
    data: [
      { adminId: admin.id, title: 'New donation', body: 'A doctor donation of रू 5,000 is pending approval.' },
      { adminId: admin.id, title: 'Driver application', body: '3 new driver registrations need review.' },
      { title: 'System', body: 'Daily backup completed.' },
    ],
  });
}

main()
  .then(async () => {
    await prisma.$disconnect();
  })
  .catch(async (e) => {
    console.error(e);
    await prisma.$disconnect();
    process.exit(1);
  });
