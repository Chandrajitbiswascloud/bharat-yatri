import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcryptjs';
import crypto from 'crypto';
import { calculateAuditHash } from '../src/utils/hashChain';

const prisma = new PrismaClient();
const GENESIS_HASH = 'GENESIS_HASH_00000000000000000000000000000000000000000000000000000000';

async function main() {
  console.log('🌱 Starting Bharat Yatri database seeding...');

  // Clean existing tables
  await prisma.auditLog.deleteMany();
  await prisma.accessGrant.deleteMany();
  await prisma.familyMember.deleteMany();
  await prisma.familyGroup.deleteMany();
  await prisma.sosEvent.deleteMany();
  await prisma.geoZone.deleteMany();
  await prisma.monument.deleteMany();
  await prisma.emiInstallment.deleteMany();
  await prisma.emiLoan.deleteMany();
  await prisma.creditAccount.deleteMany();
  await prisma.pass.deleteMany();
  await prisma.travelEvent.deleteMany();
  await prisma.walletTransaction.deleteMany();
  await prisma.wallet.deleteMany();
  await prisma.card.deleteMany();
  await prisma.user.deleteMany();

  const defaultPassword = await bcrypt.hash('123456', 10);

  // 1. Create 5 Users with varied KYC & roles
  const user1 = await prisma.user.create({
    data: {
      name: 'Ramesh Kumar',
      phone: '9876543210',
      email: 'ramesh.kumar@example.com',
      password: defaultPassword,
      role: 'user',
      aadhaarHash: crypto.createHash('sha256').update('123456789012').digest('hex'),
      kycStatus: 'verified'
    }
  });

  const user2 = await prisma.user.create({
    data: {
      name: 'Priya Sharma',
      phone: '9876543211',
      email: 'priya.sharma@example.com',
      password: defaultPassword,
      role: 'user',
      aadhaarHash: crypto.createHash('sha256').update('234567890123').digest('hex'),
      kycStatus: 'verified'
    }
  });

  const user3 = await prisma.user.create({
    data: {
      name: 'Amit Patel',
      phone: '9876543212',
      email: 'amit.patel@example.com',
      password: defaultPassword,
      role: 'user',
      kycStatus: 'pending'
    }
  });

  const user4 = await prisma.user.create({
    data: {
      name: 'Inspector S. Roy (Kolkata Police)',
      phone: '9876543213',
      email: 'authority.police@gov.in',
      password: defaultPassword,
      role: 'authority',
      aadhaarHash: crypto.createHash('sha256').update('456789012345').digest('hex'),
      kycStatus: 'verified'
    }
  });

  const user5 = await prisma.user.create({
    data: {
      name: 'Rahul Verma',
      phone: '9876543214',
      email: 'rahul.verma@example.com',
      password: defaultPassword,
      role: 'user',
      kycStatus: 'rejected'
    }
  });

  console.log('✅ Created 5 Demo Users');

  // 2. Wallets & NCMC Cards for Users
  const users = [user1, user2, user3, user4, user5];
  const initialBalances = [1500, 2400, 350, 5000, 100];

  for (let i = 0; i < users.length; i++) {
    const u = users[i];
    await prisma.wallet.create({
      data: {
        userId: u.id,
        balance: initialBalances[i]
      }
    });

    await prisma.card.create({
      data: {
        userId: u.id,
        ncmcId: `NCMC-IND-WB-${1000 + i}`,
        cardNumber: `2048${400000000000 + i * 11111111111}`,
        status: 'active'
      }
    });
  }
  console.log('✅ Created Wallets and NCMC Yatri Cards');

  // 3. Seed 10 Monuments in West Bengal
  const monumentsData = [
    { name: 'Victoria Memorial Hall', state: 'West Bengal', city: 'Kolkata', entryFee: 50.0, lat: 22.5448, lng: 88.3426 },
    { name: 'Howrah Bridge Cultural Museum', state: 'West Bengal', city: 'Kolkata', entryFee: 20.0, lat: 22.5851, lng: 88.3468 },
    { name: 'Dakshineswar Kali Temple Complex', state: 'West Bengal', city: 'Kolkata', entryFee: 10.0, lat: 22.6548, lng: 88.3576 },
    { name: 'Hazarduari Palace Museum', state: 'West Bengal', city: 'Murshidabad', entryFee: 25.0, lat: 24.1873, lng: 88.2687 },
    { name: 'Sundarbans National Park Eco-Center', state: 'West Bengal', city: 'Sundarbans', entryFee: 100.0, lat: 21.9497, lng: 89.1833 },
    { name: 'Indian Museum Kolkata (Established 1814)', state: 'West Bengal', city: 'Kolkata', entryFee: 50.0, lat: 22.5579, lng: 88.3511 },
    { name: 'Bishnupur Terracotta Temples', state: 'West Bengal', city: 'Bankura', entryFee: 25.0, lat: 23.0678, lng: 87.3164 },
    { name: 'Cooch Behar Rajbari Palace', state: 'West Bengal', city: 'Cooch Behar', entryFee: 20.0, lat: 26.3268, lng: 89.4442 },
    { name: 'Marble Palace Mansion', state: 'West Bengal', city: 'Kolkata', entryFee: 30.0, lat: 22.5822, lng: 88.3592 },
    { name: 'Darjeeling Himalayan Railway Museum', state: 'West Bengal', city: 'Darjeeling', entryFee: 40.0, lat: 27.0410, lng: 88.2663 }
  ];

  for (const m of monumentsData) {
    await prisma.monument.create({ data: m });
  }
  console.log('✅ Seeded 10 Heritage Monuments in West Bengal');

  // 4. Seed 3 GeoZones in Kolkata
  await prisma.geoZone.createMany({
    data: [
      {
        name: 'Park Street Tourism Safe Corridor',
        type: 'safe',
        state: 'West Bengal',
        polygon: { type: 'Polygon', coordinates: [[[88.34, 22.55], [88.36, 22.55], [88.36, 22.56], [88.34, 22.56], [88.34, 22.55]]] }
      },
      {
        name: 'Salt Lake Sector V Tech Hub Transit Zone',
        type: 'safe',
        state: 'West Bengal',
        polygon: { type: 'Polygon', coordinates: [[[88.42, 22.57], [88.44, 22.57], [88.44, 22.59], [88.42, 22.59], [88.42, 22.57]]] }
      },
      {
        name: 'Hooghly Riverbank High Tide Warning Zone',
        type: 'danger',
        state: 'West Bengal',
        polygon: { type: 'Polygon', coordinates: [[[88.33, 22.58], [88.35, 22.58], [88.35, 22.60], [88.33, 22.60], [88.33, 22.58]]] }
      }
    ]
  });
  console.log('✅ Seeded 3 GeoZones in Kolkata');

  // 5. Travel Events for User 1 & User 2
  const card1 = await prisma.card.findFirst({ where: { userId: user1.id } });
  if (card1) {
    await prisma.travelEvent.create({
      data: {
        userId: user1.id,
        cardId: card1.id,
        mode: 'metro',
        operatorId: 'KOLKATA-METRO-LINE-1',
        route: 'Dum Dum → Esplanade',
        fare: 30.0,
        entryTime: new Date(Date.now() - 3600000 * 4),
        exitTime: new Date(Date.now() - 3600000 * 3.5),
        lat: 22.5645,
        lng: 88.3516
      }
    });

    await prisma.travelEvent.create({
      data: {
        userId: user1.id,
        cardId: card1.id,
        mode: 'monument',
        operatorId: 'ASI-HERITAGE',
        route: 'Victoria Memorial Hall',
        fare: 50.0,
        entryTime: new Date(Date.now() - 3600000 * 2),
        exitTime: new Date(Date.now() - 3600000 * 1),
        lat: 22.5448,
        lng: 88.3426
      }
    });
  }

  // 6. Active EMI Credit Account & Loan with Installments
  const creditAccount = await prisma.creditAccount.create({
    data: {
      userId: user1.id,
      lenderName: 'SBI Yatri Smart Credit',
      creditLimit: 30000.0,
      outstanding: 6000.0,
      status: 'active'
    }
  });

  const loan = await prisma.emiLoan.create({
    data: {
      creditAccountId: creditAccount.id,
      principal: 6000.0,
      tenureMonths: 6,
      interestRate: 8.5,
      status: 'active'
    }
  });

  const now = new Date();
  for (let i = 1; i <= 6; i++) {
    const dueDate = new Date();
    dueDate.setDate(now.getDate() + i * 30);
    await prisma.emiInstallment.create({
      data: {
        loanId: loan.id,
        dueDate,
        amount: 1042.5,
        status: i === 1 ? 'paid' : 'pending',
        paidAt: i === 1 ? new Date() : null
      }
    });
  }
  console.log('✅ Seeded Credit Account, EMI Loan & 6 Installments');

  // 7. Seed Hash-Chained Audit Logs
  let currentHash = GENESIS_HASH;
  const auditEntries = [
    { actorType: 'system', actorId: 'SYSTEM', action: 'SYSTEM_INITIALIZED', resourceType: 'System', resourceId: 'SYS-01', reason: 'Bharat Yatri Core Engine Started' },
    { actorType: 'user', actorId: user1.id, action: 'USER_REGISTERED', resourceType: 'User', resourceId: user1.id, reason: 'Initial Registration' },
    { actorType: 'user', actorId: user1.id, action: 'KYC_SUBMITTED', resourceType: 'User', resourceId: user1.id, reason: 'Aadhaar e-KYC Verified' },
    { actorType: 'user', actorId: user1.id, action: 'CARD_ISSUED', resourceType: 'Card', resourceId: card1?.id || 'CARD-1', reason: 'NCMC Smart Card Generated' },
    { actorType: 'authority', actorId: user4.id, action: 'AUTHORITY_ACCESS_REQUEST', resourceType: 'AccessGrant', resourceId: 'GRANT-SEED-01', reason: 'Emergency Safety Supervision' }
  ];

  for (const entry of auditEntries) {
    const timestampIso = new Date().toISOString();
    const newHash = calculateAuditHash(currentHash, entry.actorId, entry.action, entry.resourceId, timestampIso);
    await prisma.auditLog.create({
      data: {
        actorType: entry.actorType,
        actorId: entry.actorId,
        action: entry.action,
        resourceType: entry.resourceType,
        resourceId: entry.resourceId,
        reason: entry.reason,
        prevHash: currentHash,
        hash: newHash,
        createdAt: new Date(timestampIso)
      }
    });
    currentHash = newHash;
  }
  console.log('✅ Seeded 5 Hash-Chained Audit Ledger Rows');

  console.log('🎉 Bharat Yatri Database Seeding Completed Successfully!');
}

main()
  .catch((e) => {
    console.error('Seeding Error:', e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
