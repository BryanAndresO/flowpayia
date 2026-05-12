import { useState, useCallback } from 'react';
import { useWallet } from '@solana/wallet-adapter-react';

const SUPABASE_URL = (import.meta.env.VITE_SUPABASE_URL || '').replace(/\/rest\/v1\/?$/, '');
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';
const FLOWPAY_SECRET = import.meta.env.VITE_FLOWPAY_SECRET || '';
const SIWS_VERIFY_URL = `${SUPABASE_URL}/functions/v1/siws-verify`;
const SIWS_NONCE_URL = `${SUPABASE_URL}/functions/v1/siws-nonce`;

export interface SIWSSession {
  userId: string;
  publicKey: string;
  role: 'admin' | 'employee';
  nombre: string;
  token: string;
}

function buildSIWSMessage(publicKey: string, nonce: string): string {
  return [
    'FlowPay-AI quiere que inicies sesión con tu cuenta de Solana:',
    publicKey,
    '',
    'Al firmar, aceptas autenticarte en FlowPay-AI.',
    'Esta firma no genera ninguna transacción.',
    '',
    `Nonce: ${nonce}`,
    `Emitido en: ${new Date().toISOString()}`,
    `Dominio: ${window.location.host}`,
  ].join('\n');
}

export function useSIWS() {
  const { publicKey, signMessage, connected } = useWallet();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const signIn = useCallback(async (): Promise<SIWSSession | null> => {
    if (!connected || !publicKey || !signMessage) {
      setError('Conecta tu wallet Phantom primero.');
      return null;
    }

    setLoading(true);
    setError(null);

    try {
      const nonceRes = await fetch(SIWS_NONCE_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
          'X-FlowPay-Secret': FLOWPAY_SECRET,
        },
        body: JSON.stringify({ publicKey: publicKey.toBase58() }),
      });

      if (!nonceRes.ok) throw new Error('No se pudo obtener el nonce del servidor.');
      const { nonce } = await nonceRes.json();

      const message = buildSIWSMessage(publicKey.toBase58(), nonce);
      const encodedMessage = new TextEncoder().encode(message);
      const signatureBytes = await signMessage(encodedMessage);

      const signatureB64 = btoa(String.fromCharCode(...signatureBytes));

      const verifyRes = await fetch(SIWS_VERIFY_URL, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
          'X-FlowPay-Secret': FLOWPAY_SECRET,
        },
        body: JSON.stringify({
          publicKey: publicKey.toBase58(),
          signature: signatureB64,
          message,
        }),
      });

      if (!verifyRes.ok) {
        const errBody = await verifyRes.json().catch(() => ({}));
        throw new Error(errBody.error ?? `Verificación fallida (${verifyRes.status})`);
      }

      const session: SIWSSession = await verifyRes.json();

      // Remover el guardado en localStorage aquí, se hará en AuthContext
      // localStorage.setItem('flowpay_user', JSON.stringify({
      //   id: session.userId,
      //   nombre: session.nombre,
      //   wallet: session.publicKey,
      //   role: session.role,
      //   token: session.token,
      // }));

      return session;
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error al firmar con la wallet.');
      return null;
    } finally {
      setLoading(false);
    }
  }, [connected, publicKey, signMessage]);

  const clearError = useCallback(() => setError(null), []);

  return { signIn, loading, error, clearError, connected, publicKey };
}
