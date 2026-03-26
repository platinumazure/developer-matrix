import type { Logger } from './types';

export function createLogger(name: string): Logger {
  const prefix = () => `[${new Date().toISOString()}] [${name}]`;

  return {
    info(msg: string, ...args: unknown[]): void {
      console.log(`${prefix()} INFO  ${msg}`, ...args);
    },
    warn(msg: string, ...args: unknown[]): void {
      console.warn(`${prefix()} WARN  ${msg}`, ...args);
    },
    error(msg: string, ...args: unknown[]): void {
      console.error(`${prefix()} ERROR ${msg}`, ...args);
    },
    debug(msg: string, ...args: unknown[]): void {
      console.log(`${prefix()} DEBUG ${msg}`, ...args);
    },
  };
}
