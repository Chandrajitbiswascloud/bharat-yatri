import { Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { prisma } from '../../config/db';
import { createChainedAuditLog } from '../../utils/hashChain';

export async function getMonuments(req: AuthRequest, res: Response) {
  const { state, city } = req.query;

  const whereClause: any = {};
  if (state) whereClause.state = { contains: String(state), mode: 'insensitive' };
  if (city) whereClause.city = { contains: String(city), mode: 'insensitive' };

  const monuments = await prisma.monument.findMany({
    where: whereClause,
    orderBy: { name: 'asc' }
  });

  return res.json(monuments);
}

export async function bookMonumentTicket(req: AuthRequest, res: Response) {
  const userId = req.user?.userId;
  const { id } = req.params; // Monument ID
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  const monument = await prisma.monument.findUnique({ where: { id } });
  if (!monument) {
    return res.status(404).json({ error: 'Monument not found' });
  }

  const fee = Number(monument.entryFee);
  const wallet = await prisma.wallet.findUnique({ where: { userId } });

  if (!wallet || Number(wallet.balance) < fee) {
    return res.status(402).json({
      error: `Insufficient wallet balance for monument ticket. Fee: ₹${fee}, Balance: ₹${wallet?.balance || 0}`
    });
  }

  // Get or issue active Yatri card for user
  let card = await prisma.card.findFirst({ where: { userId, status: 'active' } });
  if (!card) {
    const cardNumber = `2048${Math.floor(100000000000 + Math.random() * 900000000000)}`;
    card = await prisma.card.create({
      data: {
        userId,
        ncmcId: `NCMC-TOURISM-${Date.now()}`,
        cardNumber,
        status: 'active'
      }
    });
  }

  // Deduct Wallet Balance
  await prisma.wallet.update({
    where: { id: wallet.id },
    data: { balance: { decrement: fee } }
  });

  await prisma.walletTransaction.create({
    data: {
      walletId: wallet.id,
      type: 'debit',
      amount: fee,
      referenceType: 'monument',
      referenceId: monument.id,
      description: `Heritage Monument Pass: ${monument.name} (${monument.city})`
    }
  });

  // Create TravelEvent
  const travelEvent = await prisma.travelEvent.create({
    data: {
      userId,
      cardId: card.id,
      mode: 'monument',
      operatorId: 'ASI-HERITAGE-INDIA',
      route: `${monument.name}, ${monument.city}`,
      fare: fee,
      entryTime: new Date(),
      exitTime: new Date(),
      lat: monument.lat,
      lng: monument.lng
    }
  });

  await createChainedAuditLog(prisma, {
    actorType: 'user',
    actorId: userId,
    action: 'MONUMENT_TICKET_BOOKED',
    resourceType: 'Monument',
    resourceId: monument.id,
    reason: `Booked digital entry pass for ${monument.name}`
  });

  return res.status(201).json({
    message: `Digital Entry Ticket booked for ${monument.name}!`,
    monument: {
      name: monument.name,
      city: monument.city,
      state: monument.state,
      entryFee: fee
    },
    travelEvent,
    passQRCode: `BHARAT-YATRI-ASI-${travelEvent.id}`
  });
}
