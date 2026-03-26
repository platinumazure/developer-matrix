import type { Request, Response } from 'express';
import type { SSEEmitter } from './types';

interface SSEClient {
  id: string;
  res: Response;
}

export class SSEHub {
  private clients: Map<string, SSEClient> = new Map();
  private pingInterval: NodeJS.Timeout;

  constructor() {
    // Send a keep-alive ping every 30 seconds to all connected clients
    this.pingInterval = setInterval(() => {
      for (const client of this.clients.values()) {
        try {
          client.res.write(': ping\n\n');
        } catch {
          // Client likely disconnected; it will be cleaned up on the close event
        }
      }
    }, 30_000);

    // Don't keep the process alive just for pings
    if (this.pingInterval.unref) {
      this.pingInterval.unref();
    }
  }

  addClient(req: Request, res: Response): void {
    const id = crypto.randomUUID();

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders();

    const client: SSEClient = { id, res };
    this.clients.set(id, client);

    // Send initial ping so the client knows the connection is open
    res.write(': ping\n\n');

    req.on('close', () => {
      this.clients.delete(id);
    });

    req.on('error', () => {
      this.clients.delete(id);
    });
  }

  broadcast(module: string, type: string, data: unknown): void {
    const payload = JSON.stringify({ module, type, data });
    const message = `data: ${payload}\n\n`;

    for (const client of this.clients.values()) {
      try {
        client.res.write(message);
      } catch {
        // Remove dead clients
        this.clients.delete(client.id);
      }
    }
  }

  createEmitter(moduleName: string): SSEEmitter {
    return {
      emit: (type: string, data: unknown) => {
        this.broadcast(moduleName, type, data);
      },
    };
  }

  stopPing(): void {
    clearInterval(this.pingInterval);
  }
}
