import 'server-only';
import type { Asset } from '@prisma/client';
import type { AssetDTO, AssetType } from './types';

export function assetToDTO(a: Asset): AssetDTO {
  return {
    id: a.id,
    type: a.type as AssetType,
    symbol: a.symbol,
    name: a.name,
    currency: a.currency,
    quantity: a.quantity,
    avgPrice: a.avgPrice,
    currentValue: a.currentValue,
    interestRate: a.interestRate,
    borrower: a.borrower,
    location: a.location,
    purchaseDate: a.purchaseDate ? a.purchaseDate.toISOString() : null,
    notes: a.notes,
    createdAt: a.createdAt.toISOString(),
  };
}
