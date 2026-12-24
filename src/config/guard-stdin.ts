import { Readable } from 'stream';

/**
 * Guard `process.stdin` against closed/unusable fd 0 in PaaS/container environments (e.g. Hostinger).
 *
 * When any ESM dependency is loaded via `require(esm)` and imports `node:process`, Node's
 * `BuiltinModule.syncExports` enumerates every own property on `process`, which invokes the
 * `process.stdin` getter (`process.getStdin`). If fd 0 cannot be wrapped in a Socket, Node throws
 * `Error: open EEXIST` before application code ever reads `process.stdin`.
 */
export function installProcessStdinGuard(target: NodeJS.Process = process): void {
  const desc = Object.getOwnPropertyDescriptor(target, 'stdin');
  if (!desc?.get) return;

  const originalGet = desc.get.bind(target) as () => NodeJS.ReadStream;
  Object.defineProperty(target, 'stdin', {
    configurable: true,
    enumerable: desc.enumerable ?? true,
    get() {
      try {
        return originalGet();
      } catch {
        const fallback = new Readable({
          read() {
            this.push(null);
          },
        });
        Object.defineProperty(this, 'stdin', {
          value: fallback,
          configurable: true,
          enumerable: desc.enumerable ?? true,
          writable: true,
        });
        return fallback;
      }
    },
  });
}

installProcessStdinGuard();
