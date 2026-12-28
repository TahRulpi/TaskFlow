import { z } from 'zod';
import { AppError, ConflictError, NotFoundError } from '../domain/errors.js';
import { DEFAULT_LOADOUT, findItem, SHOP_ITEM_IDS, SHOP_ITEMS, type Loadout, type ShopItem } from '../domain/shop.js';
import { parse } from '../domain/validation.js';
import type { PlayerRepository, ShopRepository } from '../repositories/interfaces.js';

const itemInputSchema = z.object({ itemId: z.enum(SHOP_ITEM_IDS) });

export interface ShopItemView extends ShopItem {
  owned: boolean;
  equipped: boolean;
}

export interface ShopView {
  coins: number;
  loadout: Loadout;
  items: ShopItemView[];
}

export class ShopService {
  constructor(
    private readonly shop: ShopRepository,
    private readonly player: PlayerRepository,
  ) {}

  async getShop(userId: string): Promise<ShopView> {
    const [events, purchases, loadout] = await Promise.all([
      this.player.listXpEvents(userId),
      this.shop.listPurchases(userId),
      this.getLoadout(userId),
    ]);
    const earned = events.reduce((sum, e) => sum + e.amount, 0);
    const spent = purchases.reduce((sum, p) => sum + p.price, 0);
    const owned = new Set(purchases.map((p) => p.itemId));
    return {
      coins: earned - spent,
      loadout,
      items: SHOP_ITEMS.map((item) => ({
        ...item,
        owned: item.price === 0 || owned.has(item.id),
        equipped: loadout[item.category] === item.id,
      })),
    };
  }

  async getLoadout(userId: string): Promise<Loadout> {
    return (await this.shop.getLoadout(userId)) ?? DEFAULT_LOADOUT;
  }

  /** The price comes from the server's catalogue, never from the request. */
  async buy(userId: string, input: unknown): Promise<ShopView> {
    const item = this.item(input);
    if (item.price > 0) {
      const result = await this.shop.purchase(userId, item.id, item.price);
      if (result === 'owned') throw new ConflictError(`You already own ${item.name}`);
      if (result === 'insufficient') {
        throw new AppError(`Not enough coins for ${item.name}: finish more quests!`, 409, 'INSUFFICIENT_COINS');
      }
    }
    return this.getShop(userId);
  }

  async equip(userId: string, input: unknown): Promise<ShopView> {
    const item = this.item(input);
    if (item.price > 0) {
      const owned = (await this.shop.listPurchases(userId)).some((p) => p.itemId === item.id);
      if (!owned) throw new AppError(`Buy ${item.name} before equipping it`, 409, 'NOT_OWNED');
    }
    const loadout = await this.getLoadout(userId);
    await this.shop.setLoadout(userId, { ...loadout, [item.category]: item.id });
    return this.getShop(userId);
  }

  private item(input: unknown): ShopItem {
    const { itemId } = parse(itemInputSchema, input);
    const item = findItem(itemId);
    if (!item) throw new NotFoundError('Item');
    return item;
  }
}
