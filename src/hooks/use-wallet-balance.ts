import { useState, useEffect, useCallback } from 'react';
import { Connection, PublicKey, LAMPORTS_PER_SOL } from '@solana/web3.js';
import { useAuth } from '@/contexts/AuthContext';

const connection = new Connection('https://api.devnet.solana.com', 'confirmed');
const EMPRESA_WALLET = import.meta.env.VITE_EMPRESA_WALLET_ADDRESS ?? '';

export function useWalletBalance() {
  const { user } = useAuth();
  const [balance, setBalance] = useState<number | null>(null);
  const [loading, setLoading] = useState(true);

  const fetchBalance = useCallback(async () => {
    try {
      const walletToCheck = user?.wallet || EMPRESA_WALLET;
      if (!walletToCheck) {
        setBalance(null);
        setLoading(false);
        return;
      }

      const pubkey = new PublicKey(walletToCheck);
      const lamports = await connection.getBalance(pubkey);
      setBalance(lamports / LAMPORTS_PER_SOL);
    } catch {
      setBalance(null);
    } finally {
      setLoading(false);
    }
  }, [user?.wallet]);

  useEffect(() => {
    fetchBalance();
    const interval = setInterval(fetchBalance, 10000);
    return () => clearInterval(interval);
  }, [fetchBalance]);

  return { balance, loading, refetch: fetchBalance };
}
