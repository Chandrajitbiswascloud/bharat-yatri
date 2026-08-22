import { Response } from 'express';
import { AuthRequest } from '../../middleware/auth';
import { prisma } from '../../config/db';
import { z } from 'zod';
import { calculateFare } from '../../services/fareCalculator';
import { createChainedAuditLog } from '../../utils/hashChain';

export const tapInSchema = z.object({
  cardId: z.string(),
  mode: z.enum(['metro', 'bus', 'rail', 'monument', 'toll', 'parking']),
  operatorId: z.string().optional(),
  route: z.string().optional(),
  lat: z.number().optional(),
  lng: z.number().optional()
});

export const tapOutSchema = z.object({
  travelEventId: z.string(),
  lat: z.number().optional(),
  lng: z.number().optional()
});

export async function tapIn(req: AuthRequest, res: Response) {
  const userId = req.user?.userId;
  const { cardId, mode, operatorId, route, lat, lng } = req.body;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  // 1. Verify card exists and is active
  const card = await prisma.card.findFirst({
    where: {
      OR: [{ id: cardId }, { cardNumber: cardId }, { ncmcId: cardId }]
    }
  });

  if (!card || card.status !== 'active') {
    return res.status(400).json({ error: 'Card is invalid or blocked' });
  }

  // 2. Check if user has an active pass OR sufficient wallet balance
  const now = new Date();
  const activePass = await prisma.pass.findFirst({
    where: {
      userId,
      status: 'active',
      validFrom: { lte: now },
      validTo: { gte: now }
    }
  });

  const wallet = await prisma.wallet.findUnique({ where: { userId } });
  const balance = wallet ? Number(wallet.balance) : 0;

  if (!activePass && balance <= 0) {
    return res.status(402).json({
      error: 'Tap-in rejected: Insufficient wallet balance and no active pass found. Please top up your wallet.'
    });
  }

  // 3. Create TravelEvent
  const travelEvent = await prisma.travelEvent.create({
    data: {
      userId,
      cardId: card.id,
      mode,
      operatorId: operatorId || 'NCMC-OPERATOR-DEFAULT',
      route: route || 'City Route',
      fare: 0.0,
      entryTime: now,
      lat: lat || null,
      lng: lng || null
    }
  });

  await createChainedAuditLog(prisma, {
    actorType: 'user',
    actorId: userId,
    action: 'TRAVEL_TAP_IN',
    resourceType: 'TravelEvent',
    resourceId: travelEvent.id,
    reason: `Tap-in recorded for ${mode} at ${route || 'station'}`
  });

  return res.status(201).json({
    message: 'Tap-in successful! Journey started.',
    travelEvent,
    passApplied: !!activePass
  });
}

export async function tapOut(req: AuthRequest, res: Response) {
  const userId = req.user?.userId;
  const { travelEventId, lat, lng } = req.body;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  const travelEvent = await prisma.travelEvent.findUnique({
    where: { id: travelEventId }
  });

  if (!travelEvent || travelEvent.userId !== userId) {
    return res.status(404).json({ error: 'Travel event not found' });
  }

  if (travelEvent.exitTime) {
    return res.status(400).json({ error: 'Already tapped out for this travel event' });
  }

  const exitTime = new Date();
  let calculatedFare = calculateFare(travelEvent.mode, travelEvent.route, travelEvent.entryTime, exitTime);

  // Check if active pass covers this route
  const activePass = await prisma.pass.findFirst({
    where: {
      userId,
      status: 'active',
      validFrom: { lte: exitTime },
      validTo: { gte: exitTime }
    }
  });

  if (activePass) {
    calculatedFare = 0; // Covered 100% by active pass
  }

  // Wallet check & debit
  const wallet = await prisma.wallet.findUnique({ where: { userId } });
  if (!wallet) return res.status(404).json({ error: 'User wallet not found' });

  const currentBalance = Number(wallet.balance);

  if (calculatedFare > 0 && currentBalance < calculatedFare) {
    return res.status(402).json({
      error: `Insufficient wallet balance to exit. Required: ₹${calculatedFare}, Current Balance: ₹${currentBalance}. Please topup wallet.`
    });
  }

  // Perform balance update & transaction creation
  let transaction = null;
  if (calculatedFare > 0) {
    await prisma.wallet.update({
      where: { id: wallet.id },
      data: { balance: { decrement: calculatedFare } }
    });

    transaction = await prisma.walletTransaction.create({
      data: {
        walletId: wallet.id,
        type: 'debit',
        amount: calculatedFare,
        referenceType: 'fare',
        referenceId: travelEvent.id,
        description: `${travelEvent.mode.toUpperCase()} fare for ${travelEvent.route}`
      }
    });
  }

  // Update TravelEvent
  const updatedTravelEvent = await prisma.travelEvent.update({
    where: { id: travelEventId },
    data: {
      exitTime,
      fare: calculatedFare,
      lat: lat || travelEvent.lat,
      lng: lng || travelEvent.lng
    }
  });

  await createChainedAuditLog(prisma, {
    actorType: 'user',
    actorId: userId,
    action: 'TRAVEL_TAP_OUT',
    resourceType: 'TravelEvent',
    resourceId: travelEvent.id,
    reason: `Tap-out recorded. Fare debited: ₹${calculatedFare}`
  });

  return res.json({
    message: 'Tap-out successful! Journey completed.',
    travelEvent: updatedTravelEvent,
    fareDebited: calculatedFare,
    passApplied: !!activePass,
    transaction
  });
}

export async function getTravelHistory(req: AuthRequest, res: Response) {
  const userId = req.user?.userId;
  if (!userId) return res.status(401).json({ error: 'Unauthorized' });

  const history = await prisma.travelEvent.findMany({
    where: { userId },
    orderBy: { entryTime: 'desc' }
  });

  return res.json(history);
}
