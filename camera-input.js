export function setupCameraInput(button, status, canvas, onInput) {
  const video = document.createElement('video');
  video.muted = true;
  video.playsInline = true;
  let session = 0, generation = 0, running = false, worker, stream, raf, watchdog;
  let lastFrame = -1, lastSample = 0, busy = false, fist = false, openSince = null;

  function reset() {
    generation++;
    clearTimeout(watchdog);
    fist = false;
    openSince = null;
    worker?.postMessage({type:'reset'});
    onInput(false, false);
  }
  function stop(message = '') {
    session++;
    running = false;
    cancelAnimationFrame(raf);
    worker?.terminate();
    worker = null;
    stream?.getTracks().forEach(track => track.stop());
    stream = null;
    video.srcObject = null;
    reset();
    button.textContent = '카메라 조작 켜기';
    button.setAttribute('aria-pressed', 'false');
    status.textContent = message;
  }
  function focused() { return !document.hidden && document.hasFocus() && document.activeElement === canvas; }

  async function start() {
    const id = ++session;
    running = true;
    button.textContent = '카메라 취소';
    status.textContent = '';
    try {
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('camera unavailable');
      const input = await navigator.mediaDevices.getUserMedia({audio:false, video:{facingMode:'user',width:{ideal:640},height:{ideal:480}}});
      if (id !== session) {input.getTracks().forEach(t => t.stop()); return;}
      stream = input;
      input.getVideoTracks()[0].onended = () => { if (id === session) stop('카메라 연결이 끊어졌습니다.'); };
      video.srcObject = stream;
      await video.play();
      if (id !== session) return;
      status.textContent = '눈과 손 인식 준비 중…';
      const workerURL = new URL('./gesture-worker.js', import.meta.url);
      workerURL.search = new URL(import.meta.url).search;
      worker = new Worker(workerURL);
      lastFrame = -1;
      busy = false;
      async function capture(now) {
        if (id !== session) return;
        raf = requestAnimationFrame(capture);
        if (busy || !focused() || video.readyState < 2 || lastFrame === video.currentTime || now-lastSample < 60) return;
        busy = true;
        const epoch = generation;
        lastSample = now;
        lastFrame = video.currentTime;
        try {
          const frame = await createImageBitmap(video);
          if (id !== session) {frame.close(); return;}
          worker.postMessage({type:'frame',frame,time:now,generation:epoch}, [frame]);
        } catch {if (id === session) stop('카메라 영상을 읽지 못했습니다. 다시 켜 주세요.');}
      }
      worker.onmessage = ({data}) => {
        if (id !== session) return;
        if (data.type === 'ready') {
          button.textContent = '카메라 조작 끄기';
          button.setAttribute('aria-pressed','true');
          status.textContent = '';
          raf = requestAnimationFrame(capture);
        } else if (data.type === 'reading') {
          busy = false;
          if (data.generation !== generation || !focused()) return;
          const now = performance.now();
          // Ignore a single missed hand frame during a sustained jump.
          if (data.fist) {fist = true; openSince = null;}
          else if (data.handVisible) {fist = false; openSince = null;}
          else if (fist) {openSince ??= now; if (now-openSince >= 65) fist = false;}
          onInput(data.closed, fist, data.hand);
          clearTimeout(watchdog);
          watchdog = setTimeout(reset, 550);
        } else {
          console.error(data.message);
          stop('인식을 시작할 수 없습니다. 카메라를 다시 켜 주세요.');
        }
      };
      worker.onerror = () => { if (id === session) stop('인식 모듈을 실행할 수 없습니다.'); };
      worker.postMessage({type:'init'});
    } catch (error) {
      if (id !== session) return;
      stop(error.name === 'NotAllowedError' ? '카메라 권한을 허용한 뒤 다시 켜 주세요.' :
        error.name === 'NotFoundError' ? '연결된 카메라를 찾지 못했습니다.' : '카메라를 열 수 없습니다. 연결 상태를 확인해 주세요.');
    }
  }
  button.onclick = () => {canvas.focus(); if (running) stop(); else start();};
  window.addEventListener('pagehide', () => stop());
  return {reset,stop};
}
