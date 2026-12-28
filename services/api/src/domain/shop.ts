/*
 * Reward shop. Every XP earned is also a coin; buying things spends coins but
 * never lowers XP or level. The catalogue lives in code, so prices can't be
 * changed by a client: the server looks each price up here.
 */

export type ShopCategory = 'theme' | 'frame';

export interface ShopItem {
  id: string;
  category: ShopCategory;
  name: string;
  icon: string;
  description: string;
  price: number;
}

export const SHOP_ITEMS: ShopItem[] = [
  { id: 'theme-sakura', category: 'theme', name: 'Sakura', icon: '🌸', description: 'The classic pink look.', price: 0 },
  { id: 'theme-lavender', category: 'theme', name: 'Lavender Dream', icon: '💜', description: 'Soft purples and lilac.', price: 150 },
  { id: 'theme-mint', category: 'theme', name: 'Mint Macaron', icon: '🍃', description: 'Fresh mint and cream.', price: 250 },
  { id: 'theme-midnight', category: 'theme', name: 'Starry Night', icon: '🌙', description: 'A dark theme with gold stars.', price: 400 },
  { id: 'frame-none', category: 'frame', name: 'No frame', icon: '○', description: 'Keep it simple.', price: 0 },
  { id: 'frame-hearts', category: 'frame', name: 'Heart Frame', icon: '💗', description: 'Hearts around your level badge.', price: 100 },
  { id: 'frame-stars', category: 'frame', name: 'Star Frame', icon: '⭐', description: 'Sparkly stars around your level.', price: 200 },
  { id: 'frame-crown', category: 'frame', name: 'Royal Crown', icon: '👑', description: 'For true quest royalty.', price: 500 },
];

export const SHOP_ITEM_IDS = SHOP_ITEMS.map((i) => i.id) as [string, ...string[]];

export interface Loadout {
  theme: string;
  frame: string;
}

export const DEFAULT_LOADOUT: Loadout = { theme: 'theme-sakura', frame: 'frame-none' };

export function findItem(id: string): ShopItem | undefined {
  return SHOP_ITEMS.find((i) => i.id === id);
}

export type PurchaseResult = 'ok' | 'owned' | 'insufficient';
