/**
 * THABIT (ثابت) v2.0 — Lazy Runtime Loader, Element Waiter & Drag-and-Drop Helper
 */
(function () {
  if (window.ThabitXRLoader) return;

  let loadPromise = null;
  let loaded = false;

  function loadBundle() {
    if (loaded && window.ThabitXR) return Promise.resolve(window.ThabitXR);
    if (loadPromise) return loadPromise;

    loadPromise = new Promise((resolve, reject) => {
      const start = performance.now();
      const script = document.createElement('script');
      script.src = 'xr/dist/thabit_xr.bundle.js?v=4.0.0';
      script.async = true;
      script.onload = () => {
        loaded = true;
        const ms = Math.round(performance.now() - start);
        if (window.ThabitXR) {
          window.ThabitXR.__bundleLoadMs = ms;
          resolve(window.ThabitXR);
        } else {
          loadPromise = null;
          reject(new Error('ThabitXR bundle loaded but API missing'));
        }
      };
      script.onerror = () => {
        loadPromise = null;
        reject(new Error('Failed to load xr/dist/thabit_xr.bundle.js'));
      };
      document.head.appendChild(script);
    });
    return loadPromise;
  }

  /** Reliable element mount waiter replacing brittle hardcoded setTimeout delays */
  function waitForElement(id, timeoutMs = 2000) {
    return new Promise((resolve) => {
      const existing = document.getElementById(id);
      if (existing) return resolve(true);
      const t0 = performance.now();
      const tick = () => {
        if (document.getElementById(id)) return resolve(true);
        if (performance.now() - t0 >= timeoutMs) return resolve(false);
        requestAnimationFrame(tick);
      };
      requestAnimationFrame(tick);
    });
  }

  async function probeCapabilitiesFast() {
    const isSecure = Boolean(window.isSecureContext);
    const ua = navigator.userAgent || '';
    const isIOS = /iPad|iPhone|iPod/.test(ua) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    const isAndroid = /Android/i.test(ua);
    const isChrome = /Chrome|CriOS/i.test(ua) && !/Edg/i.test(ua);
    const isEdge = /Edg/i.test(ua);
    const isSafari = /Safari/i.test(ua) && !isChrome && !isEdge;
    const isWebView = /; wv\)|FBAN|FBAV|Instagram|Line\/|Twitter|Snapchat/i.test(ua);

    let webgl = false, webgl2 = false, gpuRenderer = '';
    try {
      const canvas = document.createElement('canvas');
      const gl2 = canvas.getContext('webgl2');
      if (gl2) {
        webgl = true; webgl2 = true;
        const dbg = gl2.getExtension('WEBGL_debug_renderer_info');
        if (dbg) gpuRenderer = String(gl2.getParameter(dbg.UNMASKED_RENDERER_WEBGL) || '');
      } else if (canvas.getContext('webgl') || canvas.getContext('experimental-webgl')) {
        webgl = true;
      }
    } catch (_) {}

    const webxrAvailable = Boolean(navigator.xr && typeof navigator.xr.isSessionSupported === 'function');
    let immersiveArSupported = false, immersiveVrSupported = false, arCheckError = null;
    if (webxrAvailable && isSecure) {
      try { immersiveArSupported = await navigator.xr.isSessionSupported('immersive-ar'); }
      catch (e) { arCheckError = String(e && e.message ? e.message : e); }
      try { immersiveVrSupported = await navigator.xr.isSessionSupported('immersive-vr'); } catch (_) {}
    }

    let quickLookSupported = false;
    try {
      const a = document.createElement('a');
      quickLookSupported = Boolean(a.relList && a.relList.supports && a.relList.supports('ar'));
    } catch (_) {}

    let browserName = 'Unknown';
    if (isEdge) browserName = 'Edge';
    else if (isChrome) browserName = 'Chrome';
    else if (isSafari) browserName = 'Safari';
    else if (/Firefox/i.test(ua)) browserName = 'Firefox';

    const match = ua.match(/(?:Chrome|CriOS|Edg|Version|Firefox)\/([\d.]+)/);
    const browserVersion = match ? match[1] : 'unknown';

    let osName = 'Unknown';
    if (isAndroid) osName = 'Android';
    else if (isIOS) osName = 'iOS';
    else if (/Windows/i.test(ua)) osName = 'Windows';
    else if (/Mac OS X/i.test(ua)) osName = 'macOS';
    else if (/Linux/i.test(ua)) osName = 'Linux';

    const deviceClass = isAndroid || isIOS ? 'mobile' : 'desktop';
    let tier = 'D';
    if (immersiveArSupported && webgl2 && isSecure) {
      tier = /Adreno\s*(6|7|8)|Mali-G(7|6|9)|Immortalis|Apple/i.test(gpuRenderer) ? 'A' : 'B';
    } else if (webgl) {
      tier = 'C';
    }

    return JSON.stringify({
      schemaVersion: 2,
      testedAt: new Date().toISOString(),
      isSecureContext: isSecure,
      browserName,
      browserVersion,
      operatingSystem: osName,
      deviceClass,
      isWebView,
      gpuRenderer,
      webglAvailable: webgl,
      webgl2Available: webgl2,
      webxrAvailable,
      immersiveArAvailable: immersiveArSupported,
      immersiveVrAvailable: immersiveVrSupported,
      hitTestAvailable: immersiveArSupported,
      anchorsAvailable: immersiveArSupported,
      depthAvailable: false,
      lightEstimationAvailable: false,
      planeDetectionAvailable: false,
      quickLookAvailable: quickLookSupported || isIOS,
      cameraApiAvailable: Boolean(navigator.mediaDevices && navigator.mediaDevices.getUserMedia) && isSecure,
      indexedDbAvailable: Boolean(window.indexedDB),
      offscreenCanvasAvailable: typeof OffscreenCanvas !== 'undefined',
      arCheckError,
      tier,
      deviceMemoryGb: navigator.deviceMemory || null,
      hardwareConcurrency: navigator.hardwareConcurrency || null,
    });
  }

  function downloadBlob(base64, filename, mimeType) {
    const bin = atob(base64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
    const blob = new Blob([bytes], { type: mimeType || 'application/octet-stream' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1200);
  }

  function pickFile(accept, maxBytes) {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept || '*/*';
      input.style.position = 'fixed';
      input.style.left = '-9999px';
      document.body.appendChild(input);

      let settled = false;
      const done = (val) => {
        if (settled) return;
        settled = true;
        input.remove();
        resolve(val);
      };

      input.addEventListener('change', async () => {
        const file = input.files && input.files[0];
        if (!file) return done(null);
        if (maxBytes && file.size > maxBytes) {
          return done(JSON.stringify({ error: 'FILE_TOO_LARGE', name: file.name, size: file.size, maxBytes }));
        }
        try {
          const buf = await file.arrayBuffer();
          const bytes = new Uint8Array(buf);
          let binary = '';
          const chunk = 0x8000;
          for (let i = 0; i < bytes.length; i += chunk) {
            binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
          }
          done(JSON.stringify({
            name: file.name,
            mimeType: file.type || 'application/octet-stream',
            size: file.size,
            base64: btoa(binary),
          }));
        } catch (err) {
          done(JSON.stringify({ error: 'READ_FAILED', message: String(err) }));
        }
      });

      input.addEventListener('cancel', () => done(null));
      input.click();
    });
  }

  /** Global Drag & Drop listener for instant GLB/glTF & image drops onto Chrome window */
  function registerGlobalDropListener(callback) {
    window.addEventListener('dragover', (e) => { e.preventDefault(); });
    window.addEventListener('drop', async (e) => {
      e.preventDefault();
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!file || typeof callback !== 'function') return;
      if (file.size > 50 * 1024 * 1024) return;
      try {
        const buf = await file.arrayBuffer();
        const bytes = new Uint8Array(buf);
        let binary = '';
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
          binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunk));
        }
        callback(JSON.stringify({
          name: file.name,
          mimeType: file.type || 'application/octet-stream',
          size: file.size,
          base64: btoa(binary),
        }));
      } catch (_) {}
    });
  }

  window.ThabitXRLoader = {
    loadBundle,
    isLoaded: () => loaded,
    waitForElement,
    probeCapabilitiesFast,
    downloadBlob,
    pickFile,
    registerGlobalDropListener,
  };
})();
