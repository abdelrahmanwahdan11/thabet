export default async function handler(req, res) {
  const { id } = req.query || {};
  const apiKey = (process.env.MESHY_API_KEY || '').trim();
  if (!apiKey) {
    return res.status(503).json({ status: 'provider_unavailable', failureCode: 'MISSING_PROVIDER_KEY' });
  }
  const raw = String(id || '');
  const isMulti = raw.startsWith('m_');
  const taskId = raw.replace(/^[ms]_/, '');
  const route = isMulti ? 'multi-image-to-3d' : 'image-to-3d';

  const upstream = await fetch(`https://api.meshy.ai/openapi/v1/${route}/${encodeURIComponent(taskId)}`, {
    headers: { Authorization: `Bearer ${apiKey}` },
  });
  if (!upstream.ok) {
    return res.status(upstream.status).json({ status: 'failed_retryable', failureMessageSafe: `HTTP ${upstream.status}` });
  }
  const data = await upstream.json();
  const map = { PENDING: 'queued', IN_PROGRESS: 'processing', SUCCEEDED: 'ready', FAILED: 'failed_terminal', EXPIRED: 'expired' };
  return res.status(200).json({
    id: raw,
    status: map[data.status] || 'processing',
    stage: map[data.status] || 'processing',
    measurableProgress: typeof data.progress === 'number' ? data.progress : null,
    modelUrls: data.model_urls || null,
    errorMessage: data.task_error?.message || null,
  });
}
