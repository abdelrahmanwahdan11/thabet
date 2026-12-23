import crypto from 'node:crypto';

function detectImageMime(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return 'image/jpeg';
  if (buf[0] === 0x89 && buf[1] === 0x50 && buf[2] === 0x4e && buf[3] === 0x47) return 'image/png';
  if (
    buf.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buf.subarray(8, 12).toString('ascii') === 'WEBP'
  ) return 'image/webp';
  return null;
}

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  }
  const body = req.body || {};
  if (!body.consentAccepted) {
    return res.status(403).json({ error: 'CONSENT_REQUIRED', message: 'Explicit upload consent is required.' });
  }
  if (!body.base64 || typeof body.base64 !== 'string') {
    return res.status(400).json({ error: 'INVALID_INPUT', message: 'Missing base64 image payload.' });
  }
  const buf = Buffer.from(body.base64, 'base64');
  if (buf.length > 4 * 1024 * 1024) {
    return res.status(413).json({ error: 'FILE_TOO_LARGE', message: 'Serverless payload limit is ~4MB.' });
  }
  const mime = detectImageMime(buf);
  if (!mime) {
    return res.status(400).json({ error: 'UNSUPPORTED_SIGNATURE', message: 'Only JPG, PNG, or WebP signatures allowed.' });
  }
  const sha256 = crypto.createHash('sha256').update(buf).digest('hex');
  return res.status(201).json({
    id: `img_${sha256.slice(0, 12)}`,
    mimeType: mime,
    byteSize: buf.length,
    sha256,
    exifStripped: Boolean(body.exifStripped),
    statelessNote: 'Validated on Vercel Serverless without persisting user photos to disk.',
    createdAt: new Date().toISOString(),
  });
}
