// A classic worker lets MediaPipe load its WASM glue with importScripts.
const assets = new URL('./vendor/eye-tracker/', self.location.href);
const eyeHoldMs = 1000;
let face, hands, closedSince = null;

function isFist(joints) {
  const distance = (a, b) => Math.hypot(a.x-b.x, a.y-b.y, a.z-b.z);
  let extended = 0;
  const curled = [5, 9, 13, 17].every(base => {
    const knuckle = joints[base], middle = joints[base+1], tip = joints[base+3];
    const a = distance(knuckle, middle), b = distance(middle, tip);
    if (a*b === 0) return false;
    const c = distance(knuckle, tip);
    const cosine = (a*a+b*b-c*c)/(2*a*b);
    if (cosine < -.72) extended++;
    return cosine > -.22 || distance(tip, joints[0]) < distance(middle, joints[0]);
  });
  return curled && extended < 4;
}

self.onmessage = async ({data}) => {
  try {
    if (data.type === 'init') {
      const {FaceLandmarker, HandLandmarker, FilesetResolver} = await import(new URL('vision.js', assets));
      const files = await FilesetResolver.forVisionTasks(new URL('wasm', assets).href);
      const options = name => ({baseOptions:{modelAssetPath:new URL(name+'.task', assets).href}, runningMode:'VIDEO'});
      face = await FaceLandmarker.createFromOptions(files, {...options('face'), numFaces:1, outputFaceBlendshapes:true});
      hands = await HandLandmarker.createFromOptions(files, {...options('hand'), numHands:2});
      self.postMessage({type:'ready'});
      return;
    }
    if (data.type === 'reset') { closedSince = null; return; }
    const result = face.detectForVideo(data.frame, data.time);
    const blinks = result.faceBlendshapes[0]?.categories.filter(s => ['eyeBlinkLeft','eyeBlinkRight'].includes(s.categoryName));
    if (blinks?.length !== 2 || blinks.some(s => s.score < .28)) closedSince = null;
    else if (blinks.every(s => s.score > .48)) closedSince ??= data.time;
    const closed = closedSince !== null && data.time - closedSince >= eyeHoldMs;
    const detected = hands.detectForVideo(data.frame, data.time).worldLandmarks;
    self.postMessage({type:'reading', closed, fist:detected.some(isFist), handVisible:detected.length>0, generation:data.generation});
  } catch (error) {
    self.postMessage({type:'failed', message:String(error)});
  } finally { data.frame?.close(); }
};
