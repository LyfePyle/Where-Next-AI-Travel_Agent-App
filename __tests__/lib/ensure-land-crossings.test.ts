import { ensureLandCrossings } from '@/lib/ensure-land-crossings';

const POINTS = [
  { lat: 45.4408, lng: 12.3155 },
  { lat: 44.4949, lng: 11.3426 },
];

describe('ensureLandCrossings', () => {
  const originalFetch = global.fetch;

  afterEach(() => {
    global.fetch = originalFetch;
    jest.useRealTimers();
  });

  it('returns quietly when the call never answers', async () => {
    jest.useFakeTimers();
    const rejections: unknown[] = [];
    const onReject = (reason: unknown) => {
      rejections.push(reason);
    };
    process.on('unhandledRejection', onReject);
    global.fetch = jest.fn((_input, init) => {
      return new Promise((_resolve, reject) => {
        const signal = (init as RequestInit | undefined)?.signal;
        signal?.addEventListener('abort', () => {
          const error = new Error('Aborted');
          error.name = 'AbortError';
          reject(error);
        });
      });
    }) as typeof fetch;

    const pending = ensureLandCrossings(POINTS);
    await jest.advanceTimersByTimeAsync(3000);
    await expect(pending).resolves.toBeUndefined();
    await Promise.resolve();
    process.off('unhandledRejection', onReject);
    expect(rejections).toEqual([]);
    expect(global.fetch).toHaveBeenCalledWith(
      '/api/geo/land-crossings',
      expect.objectContaining({ signal: expect.any(AbortSignal) })
    );
  });

  it('returns quietly when the call fails', async () => {
    const rejections: unknown[] = [];
    const onReject = (reason: unknown) => {
      rejections.push(reason);
    };
    process.on('unhandledRejection', onReject);
    global.fetch = jest.fn(() => Promise.reject(new Error('network down'))) as typeof fetch;

    await expect(ensureLandCrossings(POINTS)).resolves.toBeUndefined();
    await Promise.resolve();
    process.off('unhandledRejection', onReject);
    expect(rejections).toEqual([]);
  });
});
