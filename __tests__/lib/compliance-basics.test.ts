import { crc32 } from 'node:zlib';
import { metadataSaysAgeConfirmed, resolveAgeConfirmation } from '@/lib/age-confirmation';
import { clientIpKey } from '@/lib/client-ip';
import {
  pngTextChunk,
  stripImageLocation,
  stripJpegMetadata,
  stripPngMetadata,
} from '@/lib/strip-image-location';

function jpegWithGps(): Uint8Array {
  const exif = Buffer.from('Exif\0\0GPS latitude');
  const length = exif.length + 2;
  return new Uint8Array(
    Buffer.concat([
      Buffer.from([0xff, 0xd8]),
      Buffer.from([0xff, 0xe1, (length >> 8) & 255, length & 255]),
      exif,
      Buffer.from([0xff, 0xda, 0x00, 0x02, 0x12, 0x34, 0xff, 0xd9]),
    ])
  );
}

describe('compliance basics', () => {
  it('hashes an IP for rate limits and does not keep the raw address', () => {
    const req = {
      headers: new Headers({ 'x-forwarded-for': '203.0.113.10, 10.0.0.1' }),
    } as Request;
    const key = clientIpKey(req);
    expect(key).toMatch(/^[0-9a-f]{32}$/);
    expect(key).not.toContain('203.0.113.10');
    expect(clientIpKey(req)).toBe(key);
  });

  it('removes GPS text from a JPEG and a PNG', () => {
    const jpeg = stripJpegMetadata(jpegWithGps());
    expect(Buffer.from(jpeg).toString('latin1')).not.toContain('GPS');
    expect(jpeg[0]).toBe(0xff);
    expect(jpeg[1]).toBe(0xd8);
    expect(jpeg[jpeg.length - 2]).toBe(0xff);
    expect(jpeg[jpeg.length - 1]).toBe(0xd9);

    const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
    const ihdr = Buffer.alloc(13);
    ihdr.writeUInt32BE(1, 0);
    ihdr.writeUInt32BE(1, 4);
    const png = new Uint8Array(
      Buffer.concat([
        signature,
        chunk('IHDR', ihdr),
        pngTextChunk('Comment', 'GPS 49.2'),
        chunk('IEND', Buffer.alloc(0)),
      ])
    );
    const stripped = stripPngMetadata(png);
    expect(Buffer.from(stripped).toString('latin1')).not.toContain('GPS');
    expect(stripImageLocation(jpegWithGps(), 'image/jpeg').contentType).toBe('image/jpeg');
  });

  it('stamps age confirmation from the email signup flag and leaves other accounts for the page', async () => {
    expect(metadataSaysAgeConfirmed({ age_confirmed: true })).toBe(true);
    expect(metadataSaysAgeConfirmed({ age_confirmed: 'true' })).toBe(false);
    expect(metadataSaysAgeConfirmed(null)).toBe(false);

    const writes: string[] = [];
    const client = (row: { age_confirmed_at: string | null } | null) => ({
      from: () => ({
        select: () => ({
          eq: () => ({
            maybeSingle: async () => ({ data: row, error: null }),
          }),
        }),
        update: () => ({
          eq: async () => {
            writes.push('update');
            return { error: null };
          },
        }),
        insert: async () => {
          writes.push('insert');
          return { error: null };
        },
      }),
    });

    writes.length = 0;
    const stamped = await resolveAgeConfirmation(client({ age_confirmed_at: null }), {
      id: 'user-1',
      email: 'person@example.com',
      user_metadata: { age_confirmed: true },
    });
    expect(stamped.status).toBe('confirmed');
    expect(writes).toEqual(['update']);

    writes.length = 0;
    const google = await resolveAgeConfirmation(client({ age_confirmed_at: null }), {
      id: 'user-2',
      user_metadata: { name: 'Google Person' },
    });
    expect(google.status).toBe('needs');
    expect(writes).toEqual([]);

    const already = await resolveAgeConfirmation(
      client({ age_confirmed_at: '2026-01-01T00:00:00.000Z' }),
      { id: 'user-1', user_metadata: {} }
    );
    expect(already.status).toBe('confirmed');
  });
});

function chunk(type: string, data: Buffer): Buffer {
  const body = Buffer.concat([Buffer.from(type), data]);
  const length = Buffer.alloc(4);
  length.writeUInt32BE(data.length);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body) >>> 0);
  return Buffer.concat([length, body, crc]);
}
