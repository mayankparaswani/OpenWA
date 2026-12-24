import { Readable } from 'stream';
import { installProcessStdinGuard } from './guard-stdin';

describe('installProcessStdinGuard', () => {
  it('returns an EOF Readable fallback when the underlying stdin getter throws EEXIST', () => {
    const fakeProcess = {} as NodeJS.Process;
    Object.defineProperty(fakeProcess, 'stdin', {
      configurable: true,
      enumerable: true,
      get() {
        throw Object.assign(new Error('open EEXIST'), { code: 'EEXIST' });
      },
    });

    installProcessStdinGuard(fakeProcess);

    const stdin = fakeProcess.stdin;
    expect(stdin).toBeInstanceOf(Readable);
    expect((stdin as NodeJS.ReadStream).isTTY).toBeUndefined();
    expect(fakeProcess.stdin).toBe(stdin);
  });

  it('preserves the real stdin when the underlying getter succeeds', () => {
    const realStream = new Readable({ read() {} });
    const fakeProcess = {} as NodeJS.Process;
    Object.defineProperty(fakeProcess, 'stdin', {
      configurable: true,
      enumerable: true,
      get: () => realStream,
    });

    installProcessStdinGuard(fakeProcess);

    expect(fakeProcess.stdin).toBe(realStream);
  });
});
