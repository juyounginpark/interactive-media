// Offline tools. The game does not create a WebGL context.
let app, gl, program, heightTexture;
async function initBaker(){
  app=new PIXI.Application();
  await app.init({preference:'webgl',width:16,height:16,autoStart:false,backgroundAlpha:0});
  gl=document.createElement('canvas').getContext('webgl',{premultipliedAlpha:false,preserveDrawingBuffer:true});
  function compile(type,source){
    const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
    if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));return s;
  }
  program=gl.createProgram();
  gl.attachShader(program,compile(gl.VERTEX_SHADER,
    'attribute vec2 p; uniform vec3 dimensions; varying mediump vec2 vUv; varying mediump vec2 step; void main(){gl_Position=vec4(p,0.,1.);vUv=p*.5+.5;step=-1./dimensions.xy;}'));
  gl.attachShader(program,compile(gl.FRAGMENT_SHADER,THREE.NormalMapShader.fragmentShader));
  gl.linkProgram(program);if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
  gl.useProgram(program);gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,1,-1,-1,1,1,1]),gl.STATIC_DRAW);
  const pos=gl.getAttribLocation(program,'p');gl.enableVertexAttribArray(pos);gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
  heightTexture=gl.createTexture();gl.bindTexture(gl.TEXTURE_2D,heightTexture);
  for(const dir of [gl.TEXTURE_WRAP_S,gl.TEXTURE_WRAP_T])gl.texParameteri(gl.TEXTURE_2D,dir,gl.CLAMP_TO_EDGE);
  for(const dir of [gl.TEXTURE_MAG_FILTER,gl.TEXTURE_MIN_FILTER])gl.texParameteri(gl.TEXTURE_2D,dir,gl.NEAREST);
}
async function bitmap(src){const im=new Image();im.src=src;await im.decode();return im}
async function normalFromHeight(src){
  const im=await bitmap(src),w=im.width,h=im.height;
  gl.canvas.width=w;gl.canvas.height=h;gl.viewport(0,0,w,h);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL,true);
  gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,im);
  const u=n=>gl.getUniformLocation(program,n);
  gl.uniform3f(u('dimensions'),w,h,0);
  for(const [name,value] of Object.entries({dz:16,invertR:-1,invertG:-1,invertH:1}))gl.uniform1f(u(name),value);
  gl.drawArrays(gl.TRIANGLE_STRIP,0,4);return gl.canvas.toDataURL();
}
async function filterPlate([mode,src,map,angle]){
  const tex=PIXI.Texture.from(await bitmap(src)),s=new PIXI.Sprite(tex),f=PIXI.filters;
  const lm=map?PIXI.Texture.from(await bitmap(map)):null;
  const filter=mode==='rays'?new f.GodrayFilter({angle,parallel:true,time:2.1,gain:.55,lacunarity:2.1,alpha:.95}):
    mode==='light'?new f.SimpleLightmapFilter({lightMap:lm,color:0,alpha:0}):
    new f.AdvancedBloomFilter({threshold:.25,bloomScale:.8,brightness:1,blur:5,quality:3});
  s.filters=[filter];app.renderer.resize(tex.width,tex.height);
  const out=app.renderer.extract.canvas({target:s,frame:new PIXI.Rectangle(0,0,tex.width,tex.height)}).toDataURL();
  s.destroy();filter.destroy();tex.destroy(true);lm?.destroy(true);return out;
}
