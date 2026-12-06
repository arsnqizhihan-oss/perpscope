// Solana on-chain reads — public RPC, no keys, no signing.
// Wallet is read-only: connect Phantom to see your real SOL balance and
// recent transactions. Nothing is ever signed or sent.

import { Connection, PublicKey, LAMPORTS_PER_SOL } from '@solana/web3.js';

export const RPC_URL = 'https://api.mainnet-beta.solana.com';

let connection: Connection | null = null;

export function getConnection(): Connection {
  if (!connection) connection = new Connection(RPC_URL, 'confirmed');
  return connection;
}

export async function getSlot(): Promise<number> {
  return Number(await getConnection().getSlot());
}

export async function getBalanceSol(address: string): Promise<number> {
  const lamports = await getConnection().getBalance(new PublicKey(address));
  return Number(lamports) / LAMPORTS_PER_SOL;
}

export interface TxSummary {
  signature: string;
  slot: number;
  err: boolean;
}

export async function getRecentTxs(address: string, limit = 5): Promise<TxSummary[]> {
  const sigs = await getConnection().getSignaturesForAddress(new PublicKey(address), { limit });
  return sigs.map((s) => ({ signature: s.signature, slot: Number(s.slot), err: !!s.err }));
}

export interface PhantomProvider {
  isPhantom?: boolean;
  connect: (opts?: { onlyIfTrusted?: boolean }) => Promise<{ publicKey: { toString: () => string } }>;
  disconnect: () => Promise<void>;
  publicKey?: { toString: () => string } | null;
  on: (event: string, cb: () => void) => void;
}

export function getPhantom(): PhantomProvider | null {
  const w = window as unknown as { solana?: PhantomProvider };
  if (w.solana && w.solana.isPhantom) return w.solana;
  return null;
}

export function shortAddr(addr: string): string {
  return addr.length > 12 ? `${addr.slice(0, 4)}…${addr.slice(-4)}` : addr;
}
