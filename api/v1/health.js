export default function handler(req, res) {
  const configured = Boolean((process.env.MESHY_API_KEY || '').trim());
  res.setHeader('Cache-Control', 'no-store');
  res.status(200).json({
    status: 'ok',
    version: '4.0.0',
    service: 'THABIT Vercel Serverless Gateway',
    timestamp: new Date().toISOString(),
    lanUrls: [],
    provider: {
      id: 'meshy_v2',
      configured,
      capabilities: {
        singleImage: configured,
        multiView: configured,
        maxViews: 4,
        cancelSupported: false,
        usdzOutput: true,
        glbOutput: true,
        requiresApiKey: true,
        configured,
      },
      supportedFormats: ['glb', 'usdz'],
      circuitOpen: false,
    },
    compatibilityReferenceDate: '2026-12-23',
    truthTable: [
      { environment: 'Android + Chrome + ARCore', viewer3D: true, webxrAr: true, anchors: 'session_local', crossSessionRestore: false },
      { environment: 'iPhone / iPad Safari', viewer3D: true, webxrAr: false, anchors: 'apple_quick_look_usdz', crossSessionRestore: false },
      { environment: 'Desktop Chrome / Edge', viewer3D: true, webxrAr: false, anchors: 'viewer_only_handoff_qr', crossSessionRestore: false },
    ],
  });
}
