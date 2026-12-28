import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { describeError, rest } from '../api';
import { usePlayer } from '../player';
import type { Shop, ShopItem } from '../types';

const SECTIONS: { category: ShopItem['category']; title: string; hint: string }[] = [
  { category: 'theme', title: 'Themes', hint: 'Recolour the whole app.' },
  { category: 'frame', title: 'Level frames', hint: 'Decorate your avatar in the top bar and profile.' },
];

export default function ShopPage() {
  const [shop, setShop] = useState<Shop | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const { refresh } = usePlayer();

  const load = useCallback(async () => {
    try {
      setShop(await rest<Shop>('GET', '/shop'));
    } catch (err) {
      setError(describeError(err));
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(item: ShopItem) {
    setBusy(item.id);
    setError(null);
    try {
      // Buying something new equips it straight away; owned items just equip.
      if (!item.owned) await rest<Shop>('POST', '/shop/buy', { itemId: item.id });
      setShop(await rest<Shop>('POST', '/shop/equip', { itemId: item.id }));
      await refresh(); // applies the new theme or frame everywhere
    } catch (err) {
      setError(describeError(err));
      void load();
    } finally {
      setBusy(null);
    }
  }

  if (!shop) return error ? <p className="error">{error}</p> : <p className="muted">Loading…</p>;

  return (
    <div>
      <Link to="/" className="back">
        ◂ All projects
      </Link>
      <div className="page-head shop-head">
        <div>
          <h2>Reward shop</h2>
          <p className="muted">Every XP you earn is also a coin. Spending coins never lowers your level.</p>
        </div>
        <span className="coins big" aria-label={`${shop.coins} coins`}>
          💰 {shop.coins}
        </span>
      </div>
      {error && <p className="error">{error}</p>}

      {SECTIONS.map((section) => (
        <section key={section.category} className="shop-section">
          <h3>{section.title}</h3>
          <p className="muted small">{section.hint}</p>
          <ul className="shop-grid">
            {shop.items
              .filter((i) => i.category === section.category)
              .map((item) => {
                const short = !item.owned && shop.coins < item.price;
                return (
                  <li key={item.id} className={`window shop-item ${item.equipped ? 'equipped' : ''}`}>
                    <span className={`shop-swatch ${item.id}`} aria-hidden="true">
                      {item.icon}
                    </span>
                    <span className="shop-name">{item.name}</span>
                    <span className="muted small">{item.description}</span>
                    {item.equipped ? (
                      <span className="shop-state">✓ Equipped</span>
                    ) : (
                      <button
                        className={item.owned ? 'btn ghost small' : 'btn primary small'}
                        onClick={() => act(item)}
                        disabled={busy !== null || short}
                      >
                        {item.owned ? 'Equip' : short ? `Need ${item.price - shop.coins} more` : `Buy for 💰 ${item.price}`}
                      </button>
                    )}
                  </li>
                );
              })}
          </ul>
        </section>
      ))}
    </div>
  );
}
