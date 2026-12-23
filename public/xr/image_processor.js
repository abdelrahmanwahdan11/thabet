/**
 * THABIT (ثابت) v2.0 — Real Client-Side Image Preprocessing & Interactive Mask Brush Engine
 */
(function () {
  if (window.ThabitImageProc) return;

  function detectMagicBytes(bytes) {
    if (bytes.length < 12) return 'unknown';
    if (bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'image/jpeg';
    if (bytes[0] === 0x89 && bytes[1] === 0x50 && bytes[2] === 0x4e && bytes[3] === 0x47) return 'image/png';
    if (
      bytes[0] === 0x52 && bytes[1] === 0x49 && bytes[2] === 0x46 && bytes[3] === 0x46 &&
      bytes[8] === 0x57 && bytes[9] === 0x45 && bytes[10] === 0x42 && bytes[11] === 0x50
    ) return 'image/webp';
    return 'unknown';
  }

  function base64ToBytes(b64) {
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    return bytes;
  }

  async function inspectAndNormalize(base64, declaredMime, optionsJson) {
    let options = {};
    try { options = typeof optionsJson === 'string' ? JSON.parse(optionsJson) : (optionsJson || {}); } catch (_) {}
    const t0 = performance.now();
    const bytes = base64ToBytes(base64);
    const detectedMime = detectMagicBytes(bytes);

    if (detectedMime === 'unknown') {
      return JSON.stringify({ valid: false, errorCode: 'UNSUPPORTED_SIGNATURE', errorMessage: 'Signature is not JPG/PNG/WebP.' });
    }

    const blob = new Blob([bytes], { type: detectedMime });
    let bitmap;
    try {
      bitmap = await createImageBitmap(blob, { imageOrientation: 'from-image' });
    } catch (e) {
      return JSON.stringify({ valid: false, errorCode: 'DECODE_FAILED', errorMessage: String(e && e.message ? e.message : e) });
    }

    const origW = bitmap.width, origH = bitmap.height;
    const rotateDeg = Number(options.rotateDeg || 0);
    const cropZoom = Math.min(2.5, Math.max(1.0, Number(options.cropZoom || 1.0)));

    // Normalized derivative first (EXIF GPS stripped automatically by canvas re-encode)
    const maxOut = Number(options.maxDimension || 1400);
    const isRightAngle = Math.abs(rotateDeg % 180) === 90;
    const baseW = isRightAngle ? origH : origW;
    const baseH = isRightAngle ? origW : origH;
    const outScale = Math.min(1, maxOut / Math.max(baseW, baseH));
    const outW = Math.max(1, Math.round(baseW * outScale));
    const outH = Math.max(1, Math.round(baseH * outScale));

    const oCanvas = document.createElement('canvas');
    oCanvas.width = outW; oCanvas.height = outH;
    const octx = oCanvas.getContext('2d');
    octx.translate(outW / 2, outH / 2);
    octx.rotate((rotateDeg * Math.PI) / 180);
    const drawW = (isRightAngle ? outH : outW) * cropZoom;
    const drawH = (isRightAngle ? outW : outH) * cropZoom;
    octx.drawImage(bitmap, -drawW / 2, -drawH / 2, drawW, drawH);
    bitmap.close();

    // Fast analysis canvas
    const maxA = 320;
    const scaleA = Math.min(1, maxA / Math.max(outW, outH));
    const aw = Math.max(16, Math.round(outW * scaleA));
    const ah = Math.max(16, Math.round(outH * scaleA));
    const aCanvas = document.createElement('canvas');
    aCanvas.width = aw; aCanvas.height = ah;
    const actx = aCanvas.getContext('2d', { willReadFrequently: true });
    actx.drawImage(oCanvas, 0, 0, aw, ah);
    const px = actx.getImageData(0, 0, aw, ah).data;

    const gray = new Float32Array(aw * ah);
    let sumLum = 0, darkCount = 0, brightCount = 0, glareCount = 0;
    const hist = new Float32Array(24);
    for (let i = 0, p = 0; i < px.length; i += 4, p++) {
      const r = px[i], g = px[i + 1], b = px[i + 2];
      const y = 0.299 * r + 0.587 * g + 0.114 * b;
      gray[p] = y; sumLum += y;
      if (y < 28) darkCount++;
      if (y > 235) brightCount++;
      if (r > 246 && g > 246 && b > 246) glareCount++;
      hist[Math.min(7, r >> 5)]++;
      hist[8 + Math.min(7, g >> 5)]++;
      hist[16 + Math.min(7, b >> 5)]++;
    }
    const nPx = aw * ah;
    const meanLum = sumLum / nPx;
    let histNorm = 0;
    for (let i = 0; i < 24; i++) histNorm += hist[i] * hist[i];
    histNorm = Math.sqrt(histNorm) || 1;
    const normHist = Array.from(hist, (v) => Number((v / histNorm).toFixed(4)));

    let lapSum = 0, lapSqSum = 0, lapCount = 0;
    for (let y = 1; y < ah - 1; y++) {
      for (let x = 1; x < aw - 1; x++) {
        const idx = y * aw + x;
        const lap = -4 * gray[idx] + gray[idx - 1] + gray[idx + 1] + gray[idx - aw] + gray[idx + aw];
        lapSum += lap; lapSqSum += lap * lap; lapCount++;
      }
    }
    const lapMean = lapSum / Math.max(1, lapCount);
    const lapVar = Math.max(0, (lapSqSum / Math.max(1, lapCount)) - lapMean * lapMean);

    let centerEnergy = 0, centerN = 0, borderEnergy = 0, borderN = 0;
    for (let y = 1; y < ah - 1; y++) {
      for (let x = 1; x < aw - 1; x++) {
        const idx = y * aw + x;
        const e = Math.abs(gray[idx + 1] - gray[idx - 1]) + Math.abs(gray[idx + aw] - gray[idx - aw]);
        const isBorder = x < aw * 0.1 || x > aw * 0.9 || y < ah * 0.1 || y > ah * 0.9;
        if (isBorder) { borderEnergy += e; borderN++; } else { centerEnergy += e; centerN++; }
      }
    }
    const edgeTouchRisk = (borderEnergy / Math.max(1, borderN)) > (centerEnergy / Math.max(1, centerN)) * 1.15;

    const tScale = Math.min(1, 360 / Math.max(outW, outH));
    const tCanvas = document.createElement('canvas');
    tCanvas.width = Math.max(1, Math.round(outW * tScale));
    tCanvas.height = Math.max(1, Math.round(outH * tScale));
    tCanvas.getContext('2d').drawImage(oCanvas, 0, 0, tCanvas.width, tCanvas.height);

    const warnings = [];
    if (origW < 400 || origH < 400) warnings.push('LOW_RESOLUTION');
    if (lapVar < 90) warnings.push('BLUR_DETECTED');
    if (meanLum < 55 || darkCount / nPx > 0.45) warnings.push('UNDEREXPOSED');
    if (meanLum > 205 || brightCount / nPx > 0.35) warnings.push('OVEREXPOSED');
    if (glareCount / nPx > 0.08) warnings.push('HIGH_GLARE');
    if (edgeTouchRisk) warnings.push('POSSIBLE_CROP_OR_CLUTTERED_BG');

    return JSON.stringify({
      valid: true,
      detectedMime,
      declaredMime: declaredMime || detectedMime,
      originalWidth: origW,
      originalHeight: origH,
      normalizedWidth: outW,
      normalizedHeight: outH,
      exifStripped: true,
      advisoryOnly: true,
      processingMs: Math.round(performance.now() - t0),
      metrics: {
        sharpnessLaplacian: Number(lapVar.toFixed(1)),
        meanLuminance: Number(meanLum.toFixed(1)),
        darkRatio: Number((darkCount / nPx).toFixed(3)),
        brightRatio: Number((brightCount / nPx).toFixed(3)),
        glareRatio: Number((glareCount / nPx).toFixed(3)),
      },
      warnings,
      colorHistogram: normHist,
      normalizedBase64: oCanvas.toDataURL('image/jpeg', 0.91).split(',')[1],
      thumbnailBase64: tCanvas.toDataURL('image/jpeg', 0.82).split(',')[1],
    });
  }

  /** Fast local border-color flood-tolerance background suppression (outputs transparent PNG) */
  async function removeUniformBackground(base64, tolerance = 38) {
    const bytes = base64ToBytes(base64);
    const blob = new Blob([bytes], { type: 'image/jpeg' });
    const bmp = await createImageBitmap(blob);
    const w = bmp.width, h = bmp.height;
    const c = document.createElement('canvas');
    c.width = w; c.height = h;
    const ctx = c.getContext('2d', { willReadFrequently: true });
    ctx.drawImage(bmp, 0, 0);
    bmp.close();

    const img = ctx.getImageData(0, 0, w, h);
    const d = img.data;
    // Sample 4 corner colors as background reference
    const corners = [0, (w - 1) * 4, (h - 1) * w * 4, ((h - 1) * w + (w - 1)) * 4];
    const br = corners.reduce((s, i) => s + d[i], 0) / 4;
    const bg = corners.reduce((s, i) => s + d[i + 1], 0) / 4;
    const bb = corners.reduce((s, i) => s + d[i + 2], 0) / 4;

    const tol = Math.max(8, Math.min(120, Number(tolerance) || 38));
    let removed = 0;
    for (let i = 0; i < d.length; i += 4) {
      const dist = Math.hypot(d[i] - br, d[i + 1] - bg, d[i + 2] - bb);
      if (dist < tol) {
        d[i + 3] = 0;
        removed++;
      } else if (dist < tol * 1.35) {
        d[i + 3] = Math.round(((dist - tol) / (tol * 0.35)) * 255);
      }
    }
    ctx.putImageData(img, 0, 0);

    const tScale = Math.min(1, 360 / Math.max(w, h));
    const tc = document.createElement('canvas');
    tc.width = Math.max(1, Math.round(w * tScale));
    tc.height = Math.max(1, Math.round(h * tScale));
    tc.getContext('2d').drawImage(c, 0, 0, tc.width, tc.height);

    return JSON.stringify({
      ok: true,
      removedRatio: Number((removed / (w * h)).toFixed(3)),
      normalizedBase64: c.toDataURL('image/png').split(',')[1],
      thumbnailBase64: tc.toDataURL('image/png').split(',')[1],
    });
  }

  function compareHistograms(histAJson, histBJson) {
    try {
      const a = JSON.parse(histAJson), b = JSON.parse(histBJson);
      if (!Array.isArray(a) || !Array.isArray(b) || a.length !== b.length) return 0;
      let dot = 0;
      for (let i = 0; i < a.length; i++) dot += Number(a[i]) * Number(b[i]);
      return Number(Math.max(0, Math.min(1, dot)).toFixed(3));
    } catch (_) { return 0; }
  }

  window.ThabitImageProc = { inspectAndNormalize, removeUniformBackground, compareHistograms };
})();
