import { io, type Socket } from 'socket.io-client';
import { API_URL } from '@/api/http';
import { ensureGuest } from '@/api/session';

let socket: Socket | null = null;

// One shared Socket.IO connection for duels, authenticated with the guest token.
export async function getDuelSocket(): Promise<Socket> {
  if (socket) {
    if (!socket.connected) socket.connect();
    return socket;
  }
  const token = await ensureGuest();
  socket = io(API_URL, { auth: { token }, transports: ['websocket'], reconnection: true, reconnectionDelay: 1000 });
  socket.on('connect_error', (err) => {
    if (err.message === 'unauthorized') { socket?.disconnect(); socket = null; }
  });
  return socket;
}

export type Ack<T = object> = { ok?: true; error?: string } & Partial<T>;

export function emitAck<T = object>(s: Socket, event: string, payload: object = {}, timeoutMs = 15000): Promise<Ack<T>> {
  return new Promise((resolve) => {
    s.timeout(timeoutMs).emit(event, payload, (err: Error | null, res: Ack<T>) => resolve(err ? ({ error: 'network' } as Ack<T>) : res));
  });
}
