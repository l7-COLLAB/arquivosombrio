/* Atlas Criminal — globo ortográfico, implementação original sem dependências.
   Distribuição terrestre: Natural Earth, amostragem local; ver docs/atlas-globe-source.md. */
(() => {
  'use strict';
  const RAD = Math.PI / 180;
  const clamp = (n, min, max) => Math.min(max, Math.max(min, n));
  const point = (lat, lon) => {
    const a = lat * RAD, b = lon * RAD, c = Math.cos(a);
    return [c * Math.cos(b), c * Math.sin(b), Math.sin(a)];
  };
  const make = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text !== undefined) e.textContent = text;
    return e;
  };
  const dots = [];
  const land = window.ATLAS_LAND_DOTS || [];
  for (let i = 0; i < land.length; i += 2) dots.push(point(land[i], land[i + 1]));
  function average(items) {
    let x = 0, y = 0, z = 0;
    for (const item of items) {
      const v = point(item.latitude, item.longitude);
      x += v[0]; y += v[1]; z += v[2];
    }
    if (Math.hypot(x,y,z) < .001) return [12,-24];
    return [Math.atan2(z, Math.hypot(x,y))/RAD, Math.atan2(y,x)/RAD];
  }
  class AtlasGlobe {
    constructor(root, onGroup, onChange) {
      if (!dots.length) throw new Error('Cartografia indisponível');
      this.root = root;
      this.onGroup = onGroup;
      this.onChange = onChange;
      this.groups = [];
      this.markers = new Map();
      this.lat = 12; this.lon = -24;
      this.width = this.height = 0;
      this.zoom = 1;
      this.spinning = !window.matchMedia('(prefers-reduced-motion: reduce)').matches;
      this.frame = null; this.last = 0; this.lastDraw = 0; this.inView=true; this.drag = null;
      this.canvas = make('canvas', 'globe-canvas');
      this.canvas.setAttribute('aria-hidden','true');
      this.ctx = this.canvas.getContext('2d', {alpha:true});
      if (!this.ctx) throw new Error('Canvas indisponível');
      this.overlay = make('div', 'globe-markers');
      this.overlay.setAttribute('aria-label','Marcadores geográficos');
      this.popup = make('div', 'globe-popup');
      this.popup.hidden = true;
      this.popup.setAttribute('aria-label','Localidades neste marcador');
      root.replaceChildren(this.canvas, this.overlay, this.popup);
      root.classList.add('globe-ready');
      root.setAttribute('tabindex','0');
      root.setAttribute('aria-label','Globo interativo. Arraste ou use as setas para girar.');
      this.buttons = {
        rotate: document.getElementById('atlas-rotate'),
        reset: document.getElementById('atlas-reset-view'),
        east: document.getElementById('atlas-turn-east'),
        west: document.getElementById('atlas-turn-west'),
      };
      this.buttons.rotate.addEventListener('click', () => this.setSpinning(!this.spinning));
      this.buttons.reset.addEventListener('click', () => this.world(false));
      this.buttons.east.addEventListener('click', () => this.nudge(28,0));
      this.buttons.west.addEventListener('click', () => this.nudge(-28,0));
      this.canvas.addEventListener('pointerdown', e => {
        if (e.button !== 0 && e.pointerType === 'mouse') return;
        this.setSpinning(false); this.closePopup();
        this.canvas.setPointerCapture(e.pointerId);
        this.drag = {id:e.pointerId,x:e.clientX,y:e.clientY};
        root.classList.add('is-dragging');
      });
      this.canvas.addEventListener('pointermove', e => {
        if (!this.drag || e.pointerId !== this.drag.id) return;
        const dx = e.clientX - this.drag.x, dy = e.clientY - this.drag.y;
        this.drag.x = e.clientX; this.drag.y = e.clientY;
        this.lon -= dx * .42; this.lat = clamp(this.lat + dy * .42,-75,75);
        this.draw();
      });
      const end = e => {
        if (!this.drag || e.pointerId !== this.drag.id) return;
        this.drag = null; root.classList.remove('is-dragging');
        this.onChange();
      };
      this.canvas.addEventListener('pointerup',end);
      this.canvas.addEventListener('pointercancel',end);
      this.root.addEventListener('keydown',e => {
        if(e.target !== root) return;
        const actions = {ArrowLeft:[-20,0],ArrowRight:[20,0],ArrowUp:[0,15],ArrowDown:[0,-15]};
        if (actions[e.key]) {e.preventDefault(); this.nudge(...actions[e.key]);}
      });
      this.overlay.addEventListener('focusin',() => this.setSpinning(false));
      this.overlay.addEventListener('pointerenter',() => this.setSpinning(false));
      this.media = window.matchMedia('(prefers-reduced-motion: reduce)');
      this.media.addEventListener?.('change', e => {if (e.matches) this.setSpinning(false);});
      document.addEventListener('visibilitychange', () => {
        if (document.hidden) {if(this.frame !== null) cancelAnimationFrame(this.frame); this.frame=null; this.last=0;}
        else this.schedule();
      });
      this.resizeObserver = new ResizeObserver(() => this.resize());
      this.resizeObserver.observe(root);
      if (window.IntersectionObserver) {
        this.intersectionObserver = new IntersectionObserver(entries => {
          this.inView=entries[0].isIntersecting;
          if (!this.inView && this.frame !== null) {cancelAnimationFrame(this.frame);this.frame=null;this.last=0;}
          else this.schedule();
        });
        this.intersectionObserver.observe(root);
      }
      this.updateButtons();
      this.resize();
      this.schedule();
    }
    resize() {
      const {width,height}=this.root.getBoundingClientRect();
      if (!width || !height) return;
      this.width=width; this.height=height; this.dpr=Math.min(devicePixelRatio||1,2);
      this.canvas.width=Math.round(width*this.dpr); this.canvas.height=Math.round(height*this.dpr);
      this.ctx.setTransform(this.dpr,0,0,this.dpr,0,0);
      this.draw();
    }
    updateButtons() {
      this.buttons.rotate.setAttribute('aria-pressed',String(this.spinning));
      this.buttons.rotate.textContent=this.spinning?'Pausar rotação':'Girar automaticamente';
    }
    setSpinning(yes) {
      this.spinning=Boolean(yes); this.last=0; this.updateButtons();
      if (!yes && this.frame !== null) {cancelAnimationFrame(this.frame); this.frame=null;}
      if (yes) this.schedule();
    }
    schedule() {
      if (!this.spinning || this.frame !== null || document.hidden || !this.inView) return;
      this.frame=requestAnimationFrame(t => {
        this.frame=null;
        if (this.last) this.lon += Math.min(t-this.last,50)*.0055;
        this.last=t;
        if(t-this.lastDraw>=32){this.draw();this.lastDraw=t;}
        this.schedule();
      });
    }
    nudge(dx,dy) {
      this.setSpinning(false);this.closePopup();
      this.lon+=dx;this.lat=clamp(this.lat+dy,-75,75);
      this.draw();this.onChange();
    }
    world(spin=false) {
      this.setSpinning(spin && !this.media.matches);
      this.lat=12;this.lon=-24;this.closePopup();this.draw();this.onChange();
    }
    focus(items) {
      if (!items.length) return;
      this.setSpinning(false); this.closePopup();
      [this.lat,this.lon]=average(items);
      this.lat=clamp(this.lat,-75,75);this.draw();this.onChange();
    }
    setGroups(groups) {
      this.groups=groups.map(g=>({...g, vector:point(g.latitude,g.longitude)}));
      this.closePopup(); this.draw();
    }
    projection(v,basis) {
      const {sl,cl,sa,ca,cx,cy,r}=basis;
      const along=v[0]*cl+v[1]*sl;
      return {x:cx+r*(-v[0]*sl+v[1]*cl),y:cy-r*(v[2]*ca-along*sa),z:along*ca+v[2]*sa};
    }
    basis() {
      const lat=this.lat*RAD, lon=this.lon*RAD;
      return {sl:Math.sin(lon),cl:Math.cos(lon),sa:Math.sin(lat),ca:Math.cos(lat),
        cx:this.width/2,cy:this.height/2,r:Math.max(20,Math.min(this.width,this.height)*.443)};
    }
    isVisible(item) {return this.projection(point(item.latitude,item.longitude),this.basis()).z >= .025;}
    draw() {
      if (!this.width || !this.height) return;
      const c=this.ctx, w=this.width,h=this.height,b=this.basis(),{cx,cy,r}=b;
      c.clearRect(0,0,w,h);
      const shade=c.createRadialGradient(cx-r*.35,cy-r*.45,r*.05,cx,cy,r);
      shade.addColorStop(0,'#16282f');shade.addColorStop(.55,'#101b24');shade.addColorStop(1,'#0a1018');
      c.save();c.beginPath();c.arc(cx,cy,r,0,Math.PI*2);
      c.fillStyle=shade;c.fill();
      c.clip();
      // Cartographic dot field: front hemisphere only, lighting moderated at limb.
      const sizes=[.92,1.12,1.38,1.64].map(n=>n*Math.max(.6,r/240));
      const colors=['#24414b','#37616b','#558896','#8ebec6'];
      const paths=colors.map(()=>new Path2D());
      for(const v of dots){
        const p=this.projection(v,b);
        if(p.z<=0) continue;
        const bin=clamp(Math.floor((p.z*.83+.13)*4),0,3);
        const k=sizes[bin]*(.48+.52*Math.sqrt(p.z));
        paths[bin].moveTo(p.x+k,p.y);paths[bin].arc(p.x,p.y,k,0,Math.PI*2);
      }
      paths.forEach((p,i)=>{c.fillStyle=colors[i];c.fill(p);});
      // Fine equator/meridian guides remain subtle; no political boundaries.
      const grid=new Path2D();
      for (const latitude of [-60,-30,0,30,60]){
        let open=false;
        for(let lon=-180;lon<=180;lon+=3){
          const p=this.projection(point(latitude,lon),b);
          if(p.z<=.01){open=false;continue;}
          if(!open){grid.moveTo(p.x,p.y);open=true;}else grid.lineTo(p.x,p.y);
        }
      }
      for(let lon=-180;lon<180;lon+=30){
        let open=false;
        for(let lat=-90;lat<=90;lat+=3){
          const p=this.projection(point(lat,lon),b);
          if(p.z<=.01){open=false;continue;}
          if(!open){grid.moveTo(p.x,p.y);open=true;}else grid.lineTo(p.x,p.y);
        }
      }
      c.strokeStyle='rgba(140,199,213,.09)';c.lineWidth=.6;c.stroke(grid);
      c.restore();
      c.beginPath();c.arc(cx,cy,r,0,Math.PI*2);
      c.strokeStyle='rgba(145,207,224,.32)';c.lineWidth=1.2;c.stroke();
      c.beginPath();c.arc(cx,cy,r+5,0,Math.PI*2);
      c.strokeStyle='rgba(145,207,224,.075)';c.lineWidth=1;c.stroke();
      this.root.dataset.centerLat=this.lat.toFixed(2);
      this.root.dataset.centerLon=this.lon.toFixed(2);
      this.renderMarkers(b);
    }
    renderMarkers(b) {
      // Screen-space clusters avoid overlapping buttons on small globes.
      const projected = this.groups.map(g=>({g,p:this.projection(g.vector,b)})).filter(p=>p.p.z>.045)
        .sort((a,b)=>b.p.z-a.p.z);
      const clusters=[];
      const separation=this.width<500?43:46;
      for(const {g,p} of projected) {
        const nearest=clusters.find(x=>Math.hypot(x.x-p.x,x.y-p.y)<separation);
        if(nearest){nearest.groups.push(g);continue;}
        clusters.push({groups:[g],x:p.x,y:p.y});
      }
      const keys=new Set();
      for(const cl of clusters) {
        const groups=cl.groups.slice().sort((a,b)=>a.key.localeCompare(b.key));
        const key=groups.map(g=>g.key).join('~');
        keys.add(key);
        let marker=this.markers.get(key);
        if(!marker){
          marker=make('button','globe-marker');
          marker.type='button';
          marker.addEventListener('click',()=>{this.setSpinning(false);this.activate(marker._groups);});
          this.overlay.append(marker);this.markers.set(key,marker);
        }
        const count=new Set(groups.flatMap(g=>g.items.map(i=>i.source_type+':'+i.source_id))).size;
        const types=new Set(groups.flatMap(g=>g.items.map(i=>i.source_type)));
        marker.dataset.kind=types.size===2?'mixed':types.has('dossie')?'dossie':'garimpo';
        marker.dataset.groupCount=String(groups.length);
        marker._groups=groups;
        marker.textContent=String(count);
        const label=groups.length===1?groups[0].label:groups.length+' localidades';
        marker.setAttribute('aria-label',label+' — '+count+' '+(count===1?'caso':'casos'));
        marker.title=label;
        marker.style.left=cl.x+'px';marker.style.top=cl.y+'px';
      }
      for(const [key,node] of this.markers) if(!keys.has(key)){node.remove();this.markers.delete(key);}
    }
    activate(groups) {
      if(groups.length===1){this.closePopup();this.onGroup(groups[0]);return;}
      this.popup.replaceChildren();
      const head=make('div','globe-popup-head');
      head.append(make('strong','','Escolha uma localidade'));
      const close=make('button','globe-popup-close','×');close.type='button';close.setAttribute('aria-label','Fechar localidades');
      close.addEventListener('click',()=>this.closePopup());
      head.append(close);this.popup.append(head);
      for(const g of groups){
        const b=make('button','globe-popup-option',g.label+' · '+new Set(g.items.map(i=>i.source_type+':'+i.source_id)).size);
        b.type='button';b.addEventListener('click',()=>{this.closePopup();this.onGroup(g);});
        this.popup.append(b);
      }
      this.popup.hidden=false;
      this.popup.querySelector('.globe-popup-option')?.focus();
    }
    closePopup(){this.popup.hidden=true;this.popup.replaceChildren();}
  }
  window.AtlasGlobe=AtlasGlobe;
  window.atlasGlobeAverage=average;
})();
