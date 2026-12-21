(function startCinema() {
  'use strict';
  const subdued = () => document.documentElement.matches('[data-as-lite],[data-as-contrast]');
  if (subdued()) {
    document.addEventListener('as:display', startCinema, {once:true});
    return;
  }
  const catalog = document.querySelector('[data-as-catalog]')?.dataset.asCatalog;
  const scenes = {
    'index.html':['#inicio','archive'],
    'dossies.html':['.cases-section','print'],
    'pericia.html':['.forensic-section','grid'],
    'atlas.html':['#atlas-main .intro','grid'],
    'garimpo.html':['#daily-archive-list','press'],
    'atualizacoes.html':['.garimpo-intro','press'],
    'lendas.html':['#literary-list-section','mist'],
    'creepypastas.html':['#literary-list-section','rain'],
    'especiais/index.html':['.season-page','aurora'],
    'edicoes/index.html':['.miani-collage','aurora'],
    'novels.html':['.novel-banner','books'],
    'forum.html':['#forum','press'],
    'sugerir.html':['#sugestoes','press'],
    'indices.html':['main.wrap','press'],
    'pesquisa.html':['.as-search-hero','grid'],
    'meu-arquivo.html':['.arquivo-hero','archive']
  };
  if (!scenes[catalog]) return;
  const [selector,scene] = scenes[catalog];
  if (['pericia.html','garimpo.html','lendas.html','creepypastas.html'].includes(catalog) &&
      new URLSearchParams(location.search).get('id')) return;
  const host = document.querySelector(selector);
  if (!host) return;
  if (getComputedStyle(host).position === 'static') host.classList.add('as-local-frame');
  host.classList.add('as-cinema-host');
  const layer = document.createElement('div');
  layer.className = 'as-cinema';
  layer.dataset.scene = scene;
  layer.setAttribute('aria-hidden','true');
  layer.inert = true;
  const reduce = matchMedia('(prefers-reduced-motion:reduce)');
  const contrast = matchMedia('(prefers-contrast:more),(forced-colors:active)');
  const fine = matchMedia('(hover:hover) and (pointer:fine)');
  const weather = scene === 'mist' || scene === 'rain';
  if (!weather) layer.innerHTML = '<i class="as-screen"></i>';
  if (scene === 'grid' || scene === 'print') {
    layer.insertAdjacentHTML('beforeend','<i class="as-grid"></i>');
    let frame, x, y;
    host.addEventListener('pointermove', e => {
      if (subdued() || !fine.matches || reduce.matches || contrast.matches || e.pointerType !== 'mouse') return;
      x=e.clientX; y=e.clientY;
      if (!frame) frame=requestAnimationFrame(() => {
        frame=0;
        const rect=layer.getBoundingClientRect();
        if (y > rect.bottom) return;
        layer.style.setProperty('--cx',x-rect.left+'px');
        layer.style.setProperty('--cy',y-rect.top+'px');
      });
    },{passive:true});
    host.addEventListener('pointerleave', () => {
      cancelAnimationFrame(frame); frame=0;
      layer.style.removeProperty('--cx');layer.style.removeProperty('--cy');
    });
  }

  // Original silhouettes and engraving. Keep a complete illustration without GPU effects.
  const series = (n,draw) => Array.from({length:n},(_,i)=>draw(i)).join('');
  const noise = i => (Math.sin(i*456.12)*3212.98 % 1 + 1) % 1;
  function ridge(row) {
    const base=190+row*48;
    const trees=series(82,i=>{
      const h=17+noise(i+row*103)*68;
      const y=base+Math.sin(i*.13+row)*23+Math.cos(i*.041)*16;
      return '<use href="#as-pine" transform="translate('+i*8+' '+y+') scale('+h/90+' '+h/75+')"/>';
    });
    return '<g fill="'+['#263c45','#12262d','#081215'][row]+'">'+trees+'<rect y="'+(base+33)+'" width="640" height="165"/></g>';
  }
  function draw() {
    if (scene==='mist') return `
      <defs><path id="as-pine" d="M0 -75L-7 -49L-3 -51L-12 -32L-6 -34L-16 -12L-10 -14L-20 4H20L10 -14L16 -12L6 -34L12 -32L3 -51L7 -49Z M-20 2H20V240H-20Z"/>
      <radialGradient id="as-moon"><stop stop-color="#dcefee" stop-opacity=".54"/><stop offset="1" stop-color="#bcecff" stop-opacity="0"/></radialGradient></defs>
      <circle cx="431" cy="89" r="116" fill="url(#as-moon)"/><circle cx="431" cy="89" r="32" fill="#cddbd5"/>
      <path d="M405 99Q420 102 427 81T448 73L452 84L443 90L439 109Z" fill="#77989a" opacity=".28"/>
      <path d="M316 96q7 -2 11 4q1 -7 9 -9M286 78q5 -1 8 4q1 -5 7 -6M343 64q6 0 9 4q3 -6 9 -6" stroke="#081618" stroke-width="2" fill="none"/>
      ${series(3,ridge)}`;
    if (scene==='rain') return `
      <defs><linearGradient id="as-light" x2="0" y2="1"><stop stop-color="#ffca84" stop-opacity=".63"/><stop offset="1" stop-color="#ed2939" stop-opacity="0"/></linearGradient></defs>
      <g fill="#0b090d">${series(15,i=>'<rect x="'+i*46+'" y="'+(174+noise(i)*85)+'" width="48" height="200"/>')}</g>
      <path d="M0 14Q296 117 640 13M0 4Q372 136 640 32" stroke="#110b0e" stroke-width="3" fill="none"/>
      <path d="M394 97L220 350H558L422 97Z" fill="url(#as-light)"/>
      <g class="as-fringe"><path d="M512 380L509 80Q507 43 463 48Q409 52 408 83" stroke="#100b0f" stroke-width="8" fill="none"/>
      <path d="M379 97L395 78H421L437 97Z" fill="#100b0f"/><ellipse cx="408" cy="98" rx="24" ry="4" fill="#ffe6ac"/></g>
      <path d="M0 360L390 248L640 301V360Z" fill="#080609" opacity=".76"/>
      <g stroke="#fda17d" opacity=".35">${series(30,i=>'<path d="M'+(350+noise(i)*79)+' '+(255+i*3)+'h'+(noise(i*3)*47)+'"/>')}</g>
      <g stroke="#9fcfdf" opacity=".23">${series(110,i=>'<path d="M'+noise(i)*640+' '+noise(i+321)*358+'l-2 8"/>')}</g>`;
    if (scene==='print') return `<g transform="rotate(24 404 157)" fill="none" stroke="#c4d6cf" stroke-linecap="round" opacity=".28">
      ${series(24,i=>'<path d="M'+(406-4*i)+' '+(151+i*4)+'q-27 -'+(31+i*3)+' 1 -'+(38+i*6)+'c'+(37+i*5)+' -'+(4+i*3)+' '+(9+i*9)+' '+(42+i*5)+' '+(34+i*8)+' '+(83+i*9)+'" stroke-width="1.65"/>')}
      <path d="M264 86V38H312M510 38H558V86M264 236V284H312M510 284H558V236" stroke="#f5cd55" stroke-width="3"/></g>`;
    if (scene==='grid') return '<g fill="none" stroke="#94d7e9" opacity=".26">'+
      series(5,i=>'<circle cx="395" cy="161" r="'+(i*31+12)+'"/>')+
      '<path d="M395 4V316M211 161H590M255 95L395 161L464 74L548 148" stroke-dasharray="4 6"/><circle cx="464" cy="74" r="5" fill="#ed4752"/></g>';
    return '';
  }
  const art=draw();
  if (art) layer.insertAdjacentHTML('beforeend',`<svg viewBox="0 0 640 360" preserveAspectRatio="xMidYMid slice" focusable="false">
    <defs><mask id="as-exposure" maskUnits="userSpaceOnUse" x="0" y="0" width="640" height="360"><path class="as-iris" fill="white" d="M0 0H690L640 360H0Z"/></mask></defs>
    <g mask="url(#as-exposure)">${art}</g></svg>`);
  host.append(layer);
  if (!weather) return;

  // One brief exposure on the two fiction/folklore covers only. Retain SVG
  // where WebGL is unavailable, for reduced motion and data-saving sessions.
  if (reduce.matches || contrast.matches || navigator.connection?.saveData) return;
  const canvas=document.createElement('canvas');
  canvas.width=512;canvas.height=288;
  const gl=canvas.getContext('webgl',{alpha:true,premultipliedAlpha:false,antialias:false,
    depth:false,stencil:false,powerPreference:'low-power',failIfMajorPerformanceCaveat:true});
  if (!gl) return;
  const program=gl.createProgram();
  function shader(type,source) {
    const part=gl.createShader(type);
    gl.shaderSource(part,source);
    gl.compileShader(part);
    const compiled=gl.getShaderParameter(part,gl.COMPILE_STATUS);
    if (compiled) gl.attachShader(program,part);
    gl.deleteShader(part);
    return compiled;
  }
  const vertex='attribute vec2 pos; varying vec2 uv; void main(){uv=pos*.5+.5;gl_Position=vec4(pos,0.,1.);}';
  const fragment=`
    #ifdef GL_FRAGMENT_PRECISION_HIGH
      precision highp float;
    #else
      precision mediump float;
    #endif
    varying vec2 uv;
    uniform float time;
    float rand(vec2 p){
      vec3 q=fract(p.xyx*vec3(.1031,.103,.0973));
      q+=dot(q,q.yzx+19.19);
      return fract((q.x+q.y)*q.z);
    }
    float noise(vec2 p){
      vec2 i=floor(p), f=fract(p); f=f*f*(3.-2.*f);
      return mix(mix(rand(i),rand(i+vec2(1.,0.)),f.x),
                 mix(rand(i+vec2(0.,1.)),rand(i+vec2(1.)),f.x),f.y);
    }
    float mist(vec2 p) {
      float n=0.;
      float a=.52;
      for(int i=0;i<4;i++){
        n+=a*noise(p);p=mat2(1.75,1.,-1.,1.75)*p+vec2(2.1,.7);a*=.49;
      }
      return n;
    }
    float rain(vec2 p,float speed){
      p.x-=p.y*.11;
      float seed=rand(vec2(floor(p.x),1.));
      p.y+=time*speed*(.45+seed)+seed*7.;
      vec2 cell=floor(p);
      vec2 d=fract(p)-vec2(.18+.64*rand(cell),.5);
      if(rand(cell+5.)<.58) return 0.;
      float bulb=length(d*vec2(1.,3.6));
      float rim=1.-smoothstep(.015,.05,abs(bulb-.116));
      float trail=(1.-smoothstep(.01,.036,abs(d.x)))*smoothstep(.02,.05,d.y)*(1.-smoothstep(.05,.43,d.y));
      return rim*(.41+max(0.,d.y*15.))+.42*trail;
    }
    void main(){
      vec2 p=uv*vec2(4.,7.)-vec2(time*.19,0.);
      float cloud=mist(p+vec2(0.,noise(p*.7+time*.11)));
      float low=1.-smoothstep(.04,.44,abs(uv.y-.38));
      ${scene==='rain' ? `
      float drops=rain(uv*vec2(39.,5.),2.2)+.6*rain(uv*vec2(68.,9.),4.);
      gl_FragColor=vec4(.78,.87,.94,drops*.54+cloud*.09*low);` : `
      gl_FragColor=vec4(.69,.84,.87,smoothstep(.18,.85,cloud)*low*.54);`}
    }`;
  if (!shader(gl.VERTEX_SHADER,vertex) || !shader(gl.FRAGMENT_SHADER,fragment)) return;
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program,gl.LINK_STATUS)) return;
  gl.useProgram(program);
  const pos=gl.getAttribLocation(program,'pos');
  const time=gl.getUniformLocation(program,'time');
  gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
  gl.enableVertexAttribArray(pos);
  gl.vertexAttribPointer(pos,2,gl.FLOAT,false,0,0);
  layer.append(canvas);
  const start=performance.now();
  let last=-100, frame;
  function stop() {
    cancelAnimationFrame(frame);
    canvas.remove();
    gl.getExtension('WEBGL_lose_context')?.loseContext();
    document.removeEventListener('as:display',stop);
    document.removeEventListener('visibilitychange',stop);
    reduce.removeEventListener('change',stop);
    contrast.removeEventListener('change',stop);
    window.removeEventListener('pagehide',stop);
  }
  function render(now) {
    const elapsed=now-start;
    if (elapsed>=4400 || document.hidden || gl.isContextLost() ||
        !canvas.getClientRects().length || canvas.getBoundingClientRect().bottom<0) return stop();
    if (elapsed-last>=55) {
      last=elapsed;
      gl.uniform1f(time,elapsed/1000);
      gl.drawArrays(gl.TRIANGLES,0,3);
      canvas.style.opacity=Math.min(1,elapsed/600,(4400-elapsed)/850);
    }
    frame=requestAnimationFrame(render);
  }
  document.addEventListener('as:display',stop);
  document.addEventListener('visibilitychange',stop);
  reduce.addEventListener('change',stop);
  contrast.addEventListener('change',stop);
  window.addEventListener('pagehide',stop);
  frame=requestAnimationFrame(render);
})();
