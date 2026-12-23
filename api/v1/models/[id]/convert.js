export default function handler(req, res) {
  res.status(501).json({
    error: 'CONVERTER_NOT_CONFIGURED',
    message: 'Serverless deployment does not include a USDZ converter binary. Use provider USDZ output when MESHY_API_KEY is configured.',
  });
}
