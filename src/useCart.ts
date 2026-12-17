import { useCallback, useEffect, useState } from 'react';
import type { CartItem } from './data';

const CART_KEY = 'romstil_cart_v1';

export function useCart() {
  const [items, setItems] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem(CART_KEY);
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed)
        ? parsed.filter((i): i is CartItem => i && typeof i.key === 'string' && typeof i.price === 'number' && typeof i.qty === 'number')
        : [];
    } catch {
      return [];
    }
  });

  useEffect(() => {
    try {
      localStorage.setItem(CART_KEY, JSON.stringify(items));
    } catch {
      // Storage full (custom designs carry their image): retry without the heavy images
      try {
        const light = items.map(i =>
          i.mockup
            ? { ...i, mockup: { ...i.mockup, image: undefined, back: i.mockup.back ? { ...i.mockup.back, image: undefined } : undefined } }
            : i
        );
        localStorage.setItem(CART_KEY, JSON.stringify(light));
      } catch {
        /* keep in memory only */
      }
    }
  }, [items]);

  const add = useCallback((item: Omit<CartItem, 'key'> & { key: string }) => {
    setItems(prev => {
      const existing = prev.find(i => i.key === item.key);
      if (existing) {
        return prev.map(i => (i.key === item.key ? { ...i, qty: i.qty + item.qty } : i));
      }
      return [...prev, item];
    });
  }, []);

  const setQty = useCallback((key: string, qty: number) => {
    setItems(prev =>
      qty <= 0 ? prev.filter(i => i.key !== key) : prev.map(i => (i.key === key ? { ...i, qty } : i))
    );
  }, []);

  const remove = useCallback((key: string) => {
    setItems(prev => prev.filter(i => i.key !== key));
  }, []);

  const clear = useCallback(() => setItems([]), []);

  const subtotal = items.reduce((sum, i) => sum + i.price * i.qty, 0);

  return { items, add, setQty, remove, clear, subtotal };
}
