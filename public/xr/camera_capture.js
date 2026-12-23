/**
 * THABIT (ثابت) — Real Camera Capture Helper (getUserMedia)
 * Privacy-first: never starts on page load, prefers rear camera (environment),
 * exposes torch capability only if hardware supports it, stops all tracks on exit
 * or when tab is backgrounded (SSOT Sec 3.5 & 20.2).
 */
(function () {
  if (window.ThabitCamera) return;

  let activeStream = null;
  let activeVideo = null;
  let activeFacing = 'environment';
  let torchEnabled = false;
  let onStateChange = null;

  function emitState(state, extra = {}) {
    if (typeof onStateChange === 'function') {
      try {
        onStateChange(JSON.stringify({ state, facing: activeFacing, torchEnabled, ...extra }));
      } catch (_) {}
    }
  }

  function stopStream() {
    if (activeStream) {
      try {
        activeStream.getTracks().forEach((t) => t.stop());
      } catch (_) {}
      activeStream = null;
    }
    if (activeVideo) {
      activeVideo.srcObject = null;
    }
    torchEnabled = false;
    emitState('stopped');
  }

  async function startCamera(videoElementId, facingMode = 'environment') {
    stopStream();
    if (!window.isSecureContext) {
      return JSON.stringify({ ok: false, code: 'INSECURE_ORIGIN', message: 'HTTPS or localhost is required for camera access.' });
    }
    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      return JSON.stringify({ ok: false, code: 'CAMERA_UNAVAILABLE', message: 'getUserMedia API is unavailable in this browser.' });
    }

    activeVideo = document.getElementById(videoElementId);
    if (!activeVideo) {
      return JSON.stringify({ ok: false, code: 'CONTAINER_MISSING', message: 'Video container element not found.' });
    }

    activeFacing = facingMode || 'environment';
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: {
          facingMode: { ideal: activeFacing },
          width: { ideal: 1920 },
          height: { ideal: 1080 },
        },
      });
      activeStream = stream;
      activeVideo.srcObject = stream;
      activeVideo.setAttribute('playsinline', 'true');
      activeVideo.muted = true;
      await activeVideo.play();

      const track = stream.getVideoTracks()[0];
      const settings = track.getSettings ? track.getSettings() : {};
      const caps = track.getCapabilities ? track.getCapabilities() : {};
      const hasTorch = Boolean(caps && caps.torch);

      emitState('active', {
        width: settings.width || activeVideo.videoWidth,
        height: settings.height || activeVideo.videoHeight,
        actualFacing: settings.facingMode || 'unknown',
        hasTorch,
      });

      return JSON.stringify({
        ok: true,
        width: settings.width || activeVideo.videoWidth,
        height: settings.height || activeVideo.videoHeight,
        actualFacing: settings.facingMode || 'unknown',
        hasTorch,
        label: track.label || 'Camera',
      });
    } catch (err) {
      const name = (err && err.name) || '';
      let code = 'CAMERA_ERROR';
      if (name === 'NotAllowedError' || name === 'PermissionDeniedError') code = 'CAMERA_DENIED';
      else if (name === 'NotFoundError' || name === 'DevicesNotFoundError') code = 'CAMERA_NOT_FOUND';
      else if (name === 'NotReadableError' || name === 'TrackStartError') code = 'CAMERA_BUSY';
      emitState('error', { code });
      return JSON.stringify({ ok: false, code, message: String(err && err.message ? err.message : err) });
    }
  }

  async function toggleTorch(enabled) {
    if (!activeStream) return false;
    const track = activeStream.getVideoTracks()[0];
    if (!track || !track.getCapabilities) return false;
    const caps = track.getCapabilities();
    if (!caps.torch) return false;
    try {
      await track.applyConstraints({ advanced: [{ torch: Boolean(enabled) }] });
      torchEnabled = Boolean(enabled);
      return true;
    } catch (_) {
      return false;
    }
  }

  function captureFrame() {
    if (!activeVideo || !activeStream || activeVideo.readyState < 2) {
      return JSON.stringify({ ok: false, code: 'NOT_READY' });
    }
    const w = activeVideo.videoWidth;
    const h = activeVideo.videoHeight;
    const canvas = document.createElement('canvas');
    canvas.width = w;
    canvas.height = h;
    const ctx = canvas.getContext('2d');
    ctx.drawImage(activeVideo, 0, 0, w, h);
    const dataUrl = canvas.toDataURL('image/jpeg', 0.92);
    const base64 = dataUrl.split(',')[1];
    return JSON.stringify({
      ok: true,
      mimeType: 'image/jpeg',
      width: w,
      height: h,
      base64,
      facing: activeFacing,
      capturedAt: new Date().toISOString(),
    });
  }

  // Automatic privacy guard: stop camera if tab goes to background
  document.addEventListener('visibilitychange', () => {
    if (document.hidden && activeStream) {
      stopStream();
    }
  });

  window.addEventListener('beforeunload', stopStream);

  window.ThabitCamera = {
    startCamera,
    stopStream,
    captureFrame,
    toggleTorch,
    setStateListener: (fn) => { onStateChange = fn; },
    isActive: () => Boolean(activeStream),
  };
})();
