import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type JSX,
  type ReactNode,
} from 'react';
import type { CartDTO } from '@kovexo/shared';
import { ApiError, cartApi, eventsApi } from '../lib/api';
import { useAuth } from './AuthContext';

const EMPTY_CART: CartDTO = {
  items: [],
  totalItems: 0,
  subtotalCents: 0,
};

interface CartContextValue {
  cart: CartDTO;
  isOpen: boolean;
  isLoading: boolean;
  isUpdating: boolean;
  error: string | null;
  openCart: () => void;
  closeCart: () => void;
  clearError: () => void;
  refreshCart: () => Promise<void>;
  addItem: (productId: string, quantity?: number, openDrawer?: boolean) => Promise<void>;
  updateQuantity: (productId: string, quantity: number) => Promise<void>;
  removeItem: (productId: string) => Promise<void>;
  clearCart: () => Promise<void>;
}

const CartContext = createContext<CartContextValue | null>(null);

export function CartProvider({ children }: { children: ReactNode }): JSX.Element {
  const { user, isLoading: authLoading } = useAuth();
  const [cart, setCart] = useState<CartDTO>(EMPTY_CART);
  const [isOpen, setIsOpen] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [isUpdating, setIsUpdating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const refreshCart = useCallback(async (): Promise<void> => {
    setIsLoading(true);
    try {
      const next = await cartApi.getCart();
      setCart(next);
      setError(null);
    } catch {
      setCart(EMPTY_CART);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    if (!authLoading) {
      void refreshCart();
    }
  }, [user?.id, authLoading, refreshCart]);

  const addItem = useCallback(
    async (productId: string, quantity = 1, openDrawer = true): Promise<void> => {
      setIsUpdating(true);
      setError(null);
      try {
        const updated = await cartApi.addItem(productId, quantity);
        setCart(updated);
        eventsApi.trackEvent(productId, 'ADD_TO_CART');
        if (openDrawer) {
          setIsOpen(true);
        }
      } catch (err) {
        const message =
          err instanceof ApiError ? err.message : 'No se pudo añadir el producto al carrito';
        setError(message);
        throw err;
      } finally {
        setIsUpdating(false);
      }
    },
    [],
  );

  const updateQuantity = useCallback(async (productId: string, quantity: number): Promise<void> => {
    setIsUpdating(true);
    setError(null);
    try {
      const updated = await cartApi.updateItem(productId, quantity);
      setCart(updated);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'No se pudo actualizar la cantidad';
      setError(message);
    } finally {
      setIsUpdating(false);
    }
  }, []);

  const removeItem = useCallback(async (productId: string): Promise<void> => {
    setIsUpdating(true);
    setError(null);
    try {
      const updated = await cartApi.removeItem(productId);
      setCart(updated);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'No se pudo eliminar el artículo';
      setError(message);
    } finally {
      setIsUpdating(false);
    }
  }, []);

  const clearCart = useCallback(async (): Promise<void> => {
    setIsUpdating(true);
    setError(null);
    try {
      const updated = await cartApi.clearCart();
      setCart(updated);
    } catch (err) {
      const message = err instanceof ApiError ? err.message : 'No se pudo vaciar el carrito';
      setError(message);
    } finally {
      setIsUpdating(false);
    }
  }, []);

  const openCart = useCallback(() => setIsOpen(true), []);
  const closeCart = useCallback(() => setIsOpen(false), []);
  const clearError = useCallback(() => setError(null), []);

  const value = useMemo<CartContextValue>(
    () => ({
      cart,
      isOpen,
      isLoading,
      isUpdating,
      error,
      openCart,
      closeCart,
      clearError,
      refreshCart,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
    }),
    [
      cart,
      isOpen,
      isLoading,
      isUpdating,
      error,
      openCart,
      closeCart,
      clearError,
      refreshCart,
      addItem,
      updateQuantity,
      removeItem,
      clearCart,
    ],
  );

  return <CartContext.Provider value={value}>{children}</CartContext.Provider>;
}

export function useCart(): CartContextValue {
  const ctx = useContext(CartContext);
  if (!ctx) {
    throw new Error('useCart must be used inside CartProvider');
  }
  return ctx;
}
