import crypto from 'node:crypto';

export default async function handler(req, res) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'METHOD_NOT_ALLOWED' });
  }
  const body = req.body || {};
  const idempotencyKey = String(body.idempotencyKey || crypto.randomUUID()).trim();
  if (!body.consentAccepted) {
    return res.status(403).json({ error: 'CONSENT_REQUIRED', message: 'Explicit external processing consent required.' });
  }

  const apiKey = (process.env.MESHY_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(503).json({
      id: `job_${crypto.randomUUID().slice(0, 8)}`,
      idempotencyKey,
      mode: body.mode || 'single_image',
      providerId: 'meshy_v2',
      status: 'provider_unavailable',
      stage: 'provider_unavailable',
      measurableProgress: null,
      failureCode: 'MISSING_PROVIDER_KEY',
      failureMessageSafe: 'MESHY_API_KEY is not configured in Vercel Environment Variables. Add it in Project Settings to enable real AI 3D generation.',
    });
  }

  // Forward real Meshy API v2 request when data URIs are provided
  const dataUris = Array.isArray(body.imageDataUris) ? body.imageDataUris.slice(0, 4) : [];
  if (dataUris.length === 0) {
    return res.status(400).json({
      error: 'IMAGE_URI_REQUIRED',
      message: 'Stateless Vercel endpoint requires imageDataUris array or external blob storage.',
    });
  }

  const isMulti = body.mode === 'multi_image' && dataUris.length > 1;
  const endpoint = isMulti
    ? 'https://api.meshy.ai/openapi/v1/multi-image-to-3d'
    : 'https://api.meshy.ai/openapi/v1/image-to-3d';

  const payload = isMulti
    ? { image_urls: dataUris, enable_pbr: true, should_remesh: true, should_texture: true }
    : { image_url: dataUris[0], enable_pbr: true, should_remesh: true, should_texture: true };

  try {
    const upstream = await fetch(endpoint, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = await upstream.json().catch(() => ({}));
    if (!upstream.ok) {
      return res.status(upstream.status).json({
        status: 'failed_retryable',
        failureCode: upstream.status === 429 ? 'QUOTA_EXCEEDED' : 'PROVIDER_REJECTED',
        failureMessageSafe: data?.message || `Meshy HTTP ${upstream.status}`,
      });
    }
    return res.status(202).json({
      id: `${isMulti ? 'm' : 's'}_${data.result}`,
      providerTaskId: data.result,
      idempotencyKey,
      mode: isMulti ? 'multi_image' : 'single_image',
      providerId: 'meshy_v2',
      status: 'queued',
      stage: 'queued',
      measurableProgress: null,
    });
  } catch (err) {
    return res.status(502).json({
      status: 'failed_retryable',
      failureCode: 'NETWORK_ERROR',
      failureMessageSafe: String(err?.message || err),
    });
  }
}
