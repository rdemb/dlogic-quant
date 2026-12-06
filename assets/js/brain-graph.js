/* D-LOGIC Second Brain: interactive knowledge graph.
   Vanilla Canvas2D force layout, zero dependencies. Frames are requested only while
   the layout settles, a camera tween runs or the user interacts; afterwards no
   animation frame is scheduled, so an idle graph costs nothing. */
(function(){
  'use strict';
  var doc=document, root=doc.documentElement;
  var app=doc.getElementById('brain-app');
  var canvas=doc.getElementById('brain-canvas');
  if(!app||!canvas||!canvas.getContext) return;
  var ctx=canvas.getContext('2d');
  var wrap=canvas.parentNode;
  var inspector=doc.getElementById('brain-inspector');
  var searchIn=doc.getElementById('brain-search');
  var resultsEl=doc.getElementById('brain-results');
  var statusEl=doc.getElementById('brain-status');
  var filtersEl=doc.getElementById('brain-filters');
  var indexEl=doc.getElementById('brain-index');
  var pulse=doc.getElementById('brain-pulse');
  var reduced=!!(window.matchMedia&&window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  var SRC=app.getAttribute('data-src');
  var CACHE_KEY='dlogic-brain:'+(app.getAttribute('data-build')||'0');

  var CAT_LABEL={algo:'CHRONICLE',research:'RESEARCH',edukacja:'EDUKACJA',rozkminy:'ESEJ RYNKOWY',luzne:'POZA WYKRESEM',analizy:'ARCHIWUM ANALIZ'};
  var REL_LABEL={proves:'POTWIERDZA',falsifies:'FALSYFIKUJE',blocks:'BLOKUJE',context:'KONTEKST'};
  var EPOCH_LABEL={current:'BIEŻĄCA EPOKA',historical:'HISTORICAL FACT',reference:'MATERIAŁ METODY'};
  var STATE_BADGE={done:'badge-ok',active:'badge-lock',blocked:'badge-mut'};
  var TONE_BADGE={ok:'badge-ok',warn:'badge-warn',lock:'badge-lock'};
  var PROV={proves:1,falsifies:1,blocks:1,context:1};
  var REST={branch:44,cites:72,bridge:120,proves:96,falsifies:96,blocks:110,context:110};
  var STIFF={branch:0.09,cites:0.05,bridge:0.03,proves:0.04,falsifies:0.05,blocks:0.03,context:0.025};
  var LAB_X=-70, OUT_X=360, MID_Y=40, ALPHA_MIN=0.006, K_MIN=0.2, K_MAX=4;

  var nodes=[], links=[], byId={}, flagByKey={}, activeGate=null;
  var W=0, H=0, dpr=1, P={};
  var cam={x:0,y:0,k:1}, tween=null, raf=0;
  var alpha=0, simOn=false, follow=false, userMoved=false, ready=false;
  var hover=null, selected=null, matchSet=null, matchList=[], filter='all';
  var drag=null, pan=null, pinch=null, pointers={};
  var emptyInspector=inspector?inspector.innerHTML:'';

  /* ---------- helpers ---------- */
  var PL={'ą':'a','ć':'c','ę':'e','ł':'l','ń':'n','ó':'o','ś':'s','ź':'z','ż':'z'};
  function norm(s){return String(s||'').toLowerCase().replace(/[ąćęłńóśźż]/g,function(c){return PL[c]||c;});}
  function esc(s){return String(s==null?'':s).replace(/[&<>"']/g,function(c){return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];});}
  function clamp(v,a,b){return v<a?a:v>b?b:v;}
  function hash(s){var h=2166136261;for(var i=0;i<s.length;i++){h^=s.charCodeAt(i);h=Math.imul(h,16777619);}return h>>>0;}
  function rng(seed){return function(){seed=(seed+0x6D2B79F5)|0;var t=Math.imul(seed^(seed>>>15),1|seed);t=(t+Math.imul(t^(t>>>7),61|t))^t;return((t^(t>>>14))>>>0)/4294967296;};}
  function trunc(s,n){s=String(s||'');if(s.length<=n) return s;var cut=s.slice(0,n);var sp=cut.lastIndexOf(' ');return (sp>n*0.6?cut.slice(0,sp):cut).replace(/[\s,.:;]+$/,'')+'...';}
  function cssVar(name){return getComputedStyle(root).getPropertyValue(name).trim();}
  function parseColor(c){
    c=c||'';
    if(c.charAt(0)==='#'){
      if(c.length===4) c='#'+c[1]+c[1]+c[2]+c[2]+c[3]+c[3];
      var v=parseInt(c.slice(1,7),16);
      return [(v>>16)&255,(v>>8)&255,v&255];
    }
    var m=c.match(/[\d.]+/g);
    return m&&m.length>=3?[+m[0],+m[1],+m[2]]:[128,128,128];
  }
  function rgba(c,a){return 'rgba('+c[0]+','+c[1]+','+c[2]+','+a+')';}
  function readPalette(){
    P={
      dark:root.getAttribute('data-theme')!=='light',
      lab:parseColor(cssVar('--acc-lab')), out:parseColor(cssVar('--acc-out')),
      teal:parseColor(cssVar('--teal')), up:parseColor(cssVar('--up')), dn:parseColor(cssVar('--dn')),
      mut:parseColor(cssVar('--mut')), ink:parseColor(cssVar('--ink')), ink2:parseColor(cssVar('--ink2')),
      bg:parseColor(cssVar('--bg')), surface:parseColor(cssVar('--surface'))
    };
    P.sans=cssVar('--font-sans')||'sans-serif';
    P.mono=cssVar('--font-mono')||'monospace';
  }

  /* ---------- data ---------- */
  function loadBrain(){
    if(window.__dlogicBrain) return window.__dlogicBrain;
    var cached=null;
    try{cached=sessionStorage.getItem(CACHE_KEY);}catch(e){}
    if(cached){try{return (window.__dlogicBrain=Promise.resolve(JSON.parse(cached)));}catch(e){}}
    window.__dlogicBrain=fetch(SRC,{credentials:'same-origin'}).then(function(r){
      if(!r.ok) throw new Error('HTTP '+r.status);
      return r.text();
    }).then(function(t){
      var d=JSON.parse(t);
      try{sessionStorage.setItem(CACHE_KEY,t);}catch(e){}
      return d;
    });
    return window.__dlogicBrain;
  }

  function kindOf(n){
    if(n.type==='truth') return 'truth';
    if(n.type==='branch') return 'branch';
    return n.world==='outside'?'outside':'lab';
  }

  function build(data){
    ((data.meta&&data.meta.flags)||[]).forEach(function(f){flagByKey[f.key]=f;});
    (data.nodes||[]).forEach(function(n){
      if(!n||!n.id||byId[n.id]) return;
      n.links=[]; byId[n.id]=n; nodes.push(n);
    });
    var seen={};
    (data.links||[]).forEach(function(l){
      var s=byId[l.source], t=byId[l.target];
      if(!s||!t||s===t) return;
      var key=l.source+'|'+l.target+'|'+l.rel;
      if(seen[key]) return;
      seen[key]=1;
      var e={s:s,t:t,rel:l.rel,note:l.note||'',epoch:l.epoch||'',flags:l.flags||[]};
      links.push(e); s.links.push(e); t.links.push(e);
    });
    nodes.forEach(function(n){
      n.kind=kindOf(n);
      n.deg=n.links.length;
      n.hasBridge=n.links.some(function(e){return e.rel==='bridge';});
      n.hasProv=n.kind==='truth'||n.links.some(function(e){return !!PROV[e.rel];});
      n.nearOut=n.kind==='outside'||n.links.some(function(e){return e.rel==='bridge'&&e.s.world==='outside';});
      n.r=n.kind==='truth'?10.5:n.kind==='branch'?7.5+Math.min(4,n.deg*0.22):3.2+Math.min(5.5,Math.sqrt(n.deg)*1.3);
      n.q=n.kind==='truth'?2.4:n.kind==='branch'?2:1;
      n.hay=norm([n.title,n.eyebrow,n.desc,(n.tags||[]).join(' '),n.cat,n.id,n.badge].join(' '));
      n.vis=true;
      if(n.kind==='truth'&&n.state==='active'&&!activeGate) activeGate=n;
    });
    seedLayout();
  }

  function seedLayout(){
    var gates=nodes.filter(function(n){return n.kind==='truth';}).sort(function(a,b){return a.step-b.step;});
    gates.forEach(function(g,i){
      var t=i-(gates.length-1)/2;
      g.ax=LAB_X+40+t*92; g.ay=-290+Math.abs(t)*16;
      g.x=g.ax; g.y=g.ay; g.vx=g.vy=0;
    });
    var hubs=nodes.filter(function(n){return n.kind==='branch';});
    hubs.forEach(function(b,i){
      var a=-Math.PI/2+i/hubs.length*Math.PI*2;
      b.x=LAB_X+Math.cos(a)*200; b.y=MID_Y+Math.sin(a)*170; b.vx=b.vy=0;
    });
    nodes.forEach(function(n){
      if(n.kind==='truth'||n.kind==='branch') return;
      var rnd=rng(hash(n.id)), anchor=null, i, e;
      for(i=0;i<n.links.length;i++){e=n.links[i];if(e.rel==='branch'){anchor=e.t;break;}}
      if(!anchor) for(i=0;i<n.links.length;i++){e=n.links[i];if(PROV[e.rel]){anchor=e.t;break;}}
      var cx,cy,spread;
      if(anchor){cx=anchor.x;cy=anchor.y+(anchor.kind==='truth'?90:0);spread=46;}
      else if(n.kind==='outside'){cx=OUT_X;cy=MID_Y;spread=120;}
      else{cx=LAB_X;cy=MID_Y;spread=n.deg?220:330;}
      var a=rnd()*Math.PI*2, d=Math.sqrt(rnd())*spread;
      n.x=cx+Math.cos(a)*d; n.y=cy+Math.sin(a)*d; n.vx=n.vy=0;
    });
  }

  /* ---------- simulation ---------- */
  function tick(){
    var n=nodes.length, i, j, a, b, dx, dy, d2, d, f, min, e, L, K, wa;
    for(i=0;i<n;i++){
      a=nodes[i];
      for(j=i+1;j<n;j++){
        b=nodes[j];
        dx=b.x-a.x; dy=b.y-a.y; d2=dx*dx+dy*dy;
        if(d2>176400) continue;
        if(d2<0.01){dx=(j-i)*0.01;dy=0.01;d2=dx*dx+dy*dy;}
        f=620*a.q*b.q*alpha/d2;
        min=a.r+b.r+6;
        if(d2<min*min){d=Math.sqrt(d2);f+=(min-d)/d*0.35;}
        a.vx-=dx*f; a.vy-=dy*f; b.vx+=dx*f; b.vy+=dy*f;
      }
    }
    for(i=0;i<links.length;i++){
      e=links[i]; a=e.s; b=e.t;
      L=REST[e.rel]||80; K=STIFF[e.rel]||0.04;
      dx=b.x-a.x; dy=b.y-a.y; d=Math.sqrt(dx*dx+dy*dy)||0.01;
      f=(d-L)/d*K*alpha;
      wa=b.deg/(a.deg+b.deg);
      a.vx+=dx*f*wa; a.vy+=dy*f*wa; b.vx-=dx*f*(1-wa); b.vy-=dy*f*(1-wa);
    }
    for(i=0;i<n;i++){
      a=nodes[i];
      if(a.kind==='truth'){
        a.vx+=(a.ax-a.x)*0.12*alpha; a.vy+=(a.ay-a.y)*0.12*alpha;
      }else{
        f=a.deg?0.012:0.004;
        a.vx+=((a.kind==='outside'?OUT_X:LAB_X)-a.x)*f*alpha;
        a.vy+=(MID_Y-a.y)*f*alpha;
      }
      if(a.fx!=null){a.x=a.fx;a.y=a.fy;a.vx=a.vy=0;continue;}
      a.vx*=0.58; a.vy*=0.58;
      a.x+=a.vx; a.y+=a.vy;
    }
    alpha+=(0-alpha)*0.022;
  }

  function reheat(v){
    if(reduced) return;
    alpha=Math.max(alpha,v);
    simOn=true;
    schedule();
  }

  /* ---------- camera ---------- */
  function toScreen(n){return {x:(n.x-cam.x)*cam.k+W/2,y:(n.y-cam.y)*cam.k+H/2};}
  function toWorld(px,py){return {x:(px-W/2)/cam.k+cam.x,y:(py-H/2)/cam.k+cam.y};}
  function visibleNodes(){return nodes.filter(function(n){return n.vis;});}
  function fitTarget(list){
    if(!list.length||!W||!H) return null;
    var x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;
    list.forEach(function(n){
      if(n.x-n.r<x0) x0=n.x-n.r; if(n.x+n.r>x1) x1=n.x+n.r;
      if(n.y-n.r<y0) y0=n.y-n.r; if(n.y+n.r>y1) y1=n.y+n.r;
    });
    var pad=W<560?22:48;
    var k=Math.min((W-pad*2)/Math.max(x1-x0,80),(H-pad*2-18)/Math.max(y1-y0,80));
    return {x:(x0+x1)/2,y:(y0+y1)/2+9/Math.max(k,0.1),k:clamp(k,K_MIN,1.7)};
  }
  function animateTo(t,instant){
    if(!t) return;
    if(reduced||instant){cam.x=t.x;cam.y=t.y;cam.k=t.k;tween=null;schedule();return;}
    tween={fx:cam.x,fy:cam.y,fk:cam.k,tx:t.x,ty:t.y,tk:t.k,t0:0,dur:560};
    schedule();
  }
  function stepTween(now){
    if(!tween.t0) tween.t0=now;
    var t=Math.min(1,(now-tween.t0)/tween.dur), e=1-Math.pow(1-t,3);
    cam.k=tween.fk*Math.pow(tween.tk/tween.fk,e);
    cam.x=tween.fx+(tween.tx-tween.fx)*e;
    cam.y=tween.fy+(tween.ty-tween.fy)*e;
    if(t>=1) tween=null;
  }
  function zoomAt(px,py,factor){
    var w=toWorld(px,py), k=clamp(cam.k*factor,K_MIN,K_MAX);
    cam.k=k; cam.x=w.x-(px-W/2)/k; cam.y=w.y-(py-H/2)/k;
    tween=null; userMoved=true; follow=false;
    schedule();
  }
  function zoomBy(f){
    if(reduced){zoomAt(W/2,H/2,f);return;}
    userMoved=true; follow=false;
    animateTo({x:cam.x,y:cam.y,k:clamp(cam.k*f,K_MIN,K_MAX)});
  }
  function fitView(instant){userMoved=false;animateTo(fitTarget(visibleNodes()),instant);}

  /* ---------- render loop ---------- */
  function schedule(){if(!raf) raf=requestAnimationFrame(frame);}
  function frame(now){
    raf=0;
    if(simOn){
      tick(); tick();
      if(follow&&selected){cam.x+=(selected.x-cam.x)*0.16;cam.y+=(selected.y-cam.y)*0.16;}
      else if(!userMoved&&!selected&&!tween){
        var ft=fitTarget(visibleNodes());
        if(ft){cam.x+=(ft.x-cam.x)*0.12;cam.y+=(ft.y-cam.y)*0.12;cam.k+=(ft.k-cam.k)*0.12;}
      }
      if(alpha<ALPHA_MIN&&!drag){
        simOn=false;
        if(follow&&selected) animateTo({x:selected.x,y:selected.y,k:cam.k});
        else if(!userMoved&&!selected) animateTo(fitTarget(visibleNodes()));
        follow=false;
      }
    }
    if(tween) stepTween(now);
    draw();
    if(simOn||tween) schedule();
  }

  function neighborsOf(n){
    var m={}; m[n.id]=1;
    n.links.forEach(function(e){m[e.s.id]=1;m[e.t.id]=1;});
    return m;
  }

  function curve(e,bend){
    var sx=e.s.x, sy=e.s.y, tx=e.t.x, ty=e.t.y;
    ctx.moveTo(sx,sy);
    ctx.quadraticCurveTo((sx+tx)/2-(ty-sy)*bend,(sy+ty)/2+(tx-sx)*bend,tx,ty);
  }

  function drawEdge(e,hi,dim,lw){
    var a=dim?0.07:1, rel=e.rel, col;
    ctx.beginPath();
    if(rel==='branch'){
      ctx.setLineDash([]);
      ctx.strokeStyle=rgba(P.teal,(hi?0.62:(P.dark?0.12:0.16))*a);
      ctx.lineWidth=(hi?1.3:0.7)*lw;
      ctx.moveTo(e.s.x,e.s.y); ctx.lineTo(e.t.x,e.t.y);
    }else if(rel==='cites'){
      ctx.setLineDash([]);
      ctx.strokeStyle=rgba(P.lab,(hi?0.95:0.4)*a);
      ctx.lineWidth=(hi?1.9:1.05)*lw;
      if(hi&&P.dark){ctx.shadowColor=rgba(P.lab,0.85);ctx.shadowBlur=10;}
      curve(e,0.14);
    }else if(rel==='bridge'){
      var g=ctx.createLinearGradient(e.s.x,e.s.y,e.t.x,e.t.y);
      g.addColorStop(0,rgba(P.out,(hi?1:0.78)*a));
      g.addColorStop(1,rgba(P.lab,(hi?1:0.78)*a));
      ctx.setLineDash([]);
      ctx.strokeStyle=g;
      ctx.lineWidth=(hi?2.6:1.7)*lw;
      if(hi&&P.dark){ctx.shadowColor=rgba(P.out,0.6);ctx.shadowBlur=8;}
      curve(e,0.24);
    }else{
      col=rel==='falsifies'?P.dn:rel==='proves'?P.up:P.mut;
      ctx.strokeStyle=rgba(col,(hi?1:rel==='context'?0.42:0.72)*a);
      ctx.lineWidth=(rel==='falsifies'?1.8:1.2)*(hi?1.4:1)*lw;
      ctx.setLineDash(rel==='context'?[1.5*lw,4.5*lw]:rel==='blocks'?[2*lw,4*lw]:[6*lw,4*lw]);
      ctx.moveTo(e.s.x,e.s.y); ctx.lineTo(e.t.x,e.t.y);
    }
    ctx.stroke();
    ctx.shadowBlur=0;
  }

  function roundRect(x,y,w,h,r){
    ctx.moveTo(x+r,y); ctx.lineTo(x+w-r,y); ctx.quadraticCurveTo(x+w,y,x+w,y+r);
    ctx.lineTo(x+w,y+h-r); ctx.quadraticCurveTo(x+w,y+h,x+w-r,y+h);
    ctx.lineTo(x+r,y+h); ctx.quadraticCurveTo(x,y+h,x,y+h-r);
    ctx.lineTo(x,y+r); ctx.quadraticCurveTo(x,y,x+r,y);
  }

  function drawNode(n,dim,lw){
    var r=n.r, x=n.x, y=n.y, col, s;
    ctx.globalAlpha=dim?0.16:1;
    ctx.setLineDash([]);
    ctx.beginPath();
    if(n.kind==='truth'){
      s=r*1.22;
      ctx.moveTo(x,y-s); ctx.lineTo(x+s,y); ctx.lineTo(x,y+s); ctx.lineTo(x-s,y); ctx.closePath();
      if(n.state==='blocked'){
        ctx.fillStyle=rgba(P.surface,1); ctx.fill();
        ctx.setLineDash([3*lw,3*lw]); ctx.strokeStyle=rgba(P.mut,0.95); ctx.lineWidth=1.5*lw; ctx.stroke();
        ctx.setLineDash([]);
      }else{
        col=n.state==='active'?P.dn:P.up;
        if(n.state==='active'&&P.dark){ctx.shadowColor=rgba(P.dn,0.9);ctx.shadowBlur=18;}
        ctx.fillStyle=rgba(col,0.95); ctx.fill(); ctx.shadowBlur=0;
        ctx.strokeStyle=rgba(P.bg,1); ctx.lineWidth=2*lw; ctx.stroke();
      }
    }else if(n.kind==='branch'){
      roundRect(x-r,y-r,r*2,r*2,r*0.42);
      ctx.fillStyle=rgba(P.teal,P.dark?0.18:0.14); ctx.fill();
      ctx.strokeStyle=rgba(P.teal,0.95); ctx.lineWidth=1.6*lw; ctx.stroke();
      ctx.beginPath(); ctx.arc(x,y,r*0.34,0,Math.PI*2); ctx.fillStyle=rgba(P.teal,1); ctx.fill();
    }else{
      col=n.kind==='outside'?P.out:P.lab;
      ctx.arc(x,y,r,0,Math.PI*2);
      ctx.fillStyle=rgba(col,n.cat==='analizy'?0.5:0.92); ctx.fill();
      ctx.strokeStyle=rgba(P.bg,0.9); ctx.lineWidth=1.2*lw; ctx.stroke();
      if(n.cat==='algo'||n.cat==='research'){
        ctx.beginPath(); ctx.arc(x,y,r+3*lw+1,0,Math.PI*2);
        ctx.strokeStyle=rgba(col,0.6); ctx.lineWidth=1*lw; ctx.stroke();
      }
    }
    if(n===selected||n===hover){
      ctx.beginPath(); ctx.arc(x,y,(n.kind==='truth'?r*1.22:r)+5*lw+2,0,Math.PI*2);
      ctx.strokeStyle=rgba(P.ink,n===selected?0.95:0.55); ctx.lineWidth=1.6*lw; ctx.stroke();
    }
    ctx.globalAlpha=1;
  }

  function labelOf(n){
    if(n.kind==='truth') return '0'+n.step+' '+n.title;
    if(n.kind==='branch') return n.title;
    return trunc(n.title,40);
  }

  function drawLabels(f,nb){
    var k=cam.k, list=[], placed=[], i;
    for(i=0;i<nodes.length;i++){
      var n=nodes[i], pri=0;
      if(!n.vis) continue;
      if(n===selected||n===hover) pri=6;
      else if(nb&&nb[n.id]) pri=5;
      else if(matchSet&&matchSet[n.id]) pri=4;
      else if(n.kind==='truth') pri=3;
      else if(nb||matchSet) pri=0;
      else if(n.kind==='branch'&&k>0.42) pri=2;
      else if(k>=1.45) pri=1;
      if(pri) list.push({n:n,p:pri});
    }
    list.sort(function(a,b){return b.p-a.p||b.n.deg-a.n.deg;});
    ctx.textAlign='center'; ctx.textBaseline='top'; ctx.lineJoin='round';
    var shown=0;
    for(i=0;i<list.length&&shown<70;i++){
      var it=list[i], nd=it.n, p=toScreen(nd);
      if(p.x<-80||p.x>W+80||p.y<-30||p.y>H+30) continue;
      var big=nd.kind==='truth'||nd.kind==='branch'||it.p>=5;
      ctx.font=(nd.kind==='truth'?'700 10.5px '+P.mono:(big?'600 11.5px ':'500 11px ')+P.sans);
      var txt=labelOf(nd), w=ctx.measureText(txt).width;
      var ty=p.y+(nd.kind==='truth'?nd.r*1.22:nd.r)*k+5;
      var rect=[p.x-w/2-3,ty-1,w+6,15], clash=false;
      if(it.p<6){
        for(var j=0;j<placed.length;j++){
          var q=placed[j];
          if(rect[0]<q[0]+q[2]&&rect[0]+rect[2]>q[0]&&rect[1]<q[1]+q[3]&&rect[1]+rect[3]>q[1]){clash=true;break;}
        }
      }
      if(clash) continue;
      placed.push(rect); shown++;
      var col=nd.kind==='truth'?(nd.state==='active'?P.dn:nd.state==='done'?P.up:P.mut):nd.kind==='branch'?P.teal:(it.p>=4?P.ink:P.ink2);
      ctx.lineWidth=3.5; ctx.strokeStyle=rgba(P.bg,0.92); ctx.strokeText(txt,p.x,ty);
      ctx.fillStyle=rgba(col,1); ctx.fillText(txt,p.x,ty);
    }
  }

  function placePulse(){
    if(!pulse) return;
    if(!activeGate||!activeGate.vis||!ready){pulse.hidden=true;return;}
    var p=toScreen(activeGate);
    if(p.x<0||p.x>W||p.y<0||p.y>H){pulse.hidden=true;return;}
    pulse.hidden=false;
    pulse.style.transform='translate('+p.x.toFixed(1)+'px,'+p.y.toFixed(1)+'px)';
    pulse.style.setProperty('--ps',Math.max(10,activeGate.r*1.3*cam.k).toFixed(1)+'px');
  }

  function draw(){
    if(!W||!H) return;
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.clearRect(0,0,W,H);
    if(!ready) return;
    var f=hover||selected, nb=f?neighborsOf(f):null, lw=1/cam.k, i;
    ctx.save();
    ctx.translate(W/2,H/2); ctx.scale(cam.k,cam.k); ctx.translate(-cam.x,-cam.y);
    ctx.lineCap='round';
    for(i=0;i<links.length;i++){
      var e=links[i];
      if(!e.s.vis||!e.t.vis) continue;
      var hi=!!f&&(e.s===f||e.t===f);
      var dim=(f&&!hi)||(matchSet&&!(matchSet[e.s.id]&&matchSet[e.t.id]));
      drawEdge(e,hi,!!dim,lw);
    }
    ctx.setLineDash([]);
    for(i=0;i<nodes.length;i++){
      var n=nodes[i];
      if(!n.vis) continue;
      drawNode(n,!!((nb&&!nb[n.id])||(matchSet&&!matchSet[n.id])),lw);
    }
    ctx.restore();
    drawLabels(f,nb);
    placePulse();
  }

  function resize(){
    var w=canvas.clientWidth, h=canvas.clientHeight;
    if(!w||!h) return;
    dpr=Math.min(window.devicePixelRatio||1,2);
    W=w; H=h;
    canvas.width=Math.round(w*dpr); canvas.height=Math.round(h*dpr);
    if(ready&&!userMoved&&!selected&&!simOn) animateTo(fitTarget(visibleNodes()),true);
    draw();
  }

  /* ---------- interaction ---------- */
  function hit(px,py){
    var w=toWorld(px,py), best=null, bd=Infinity;
    for(var i=nodes.length-1;i>=0;i--){
      var n=nodes[i];
      if(!n.vis) continue;
      var dx=n.x-w.x, dy=n.y-w.y, d=dx*dx+dy*dy, rr=n.r*(n.kind==='truth'?1.25:1)+6/cam.k;
      if(d<rr*rr&&d<bd){bd=d;best=n;}
    }
    return best;
  }
  function localPt(e){var r=canvas.getBoundingClientRect();return {x:e.clientX-r.left,y:e.clientY-r.top};}
  function dist(a,b){return Math.sqrt((a.x-b.x)*(a.x-b.x)+(a.y-b.y)*(a.y-b.y))||1;}
  function pointerIds(){return Object.keys(pointers);}

  canvas.addEventListener('pointerdown',function(e){
    if(!ready||e.button>0) return;
    var p=localPt(e);
    pointers[e.pointerId]=p;
    try{canvas.setPointerCapture(e.pointerId);}catch(err){}
    var ids=pointerIds();
    if(ids.length===2){
      if(drag&&drag.n){drag.n.fx=drag.n.fy=null;}
      drag=null; pan=null;
      pinch={d:dist(pointers[ids[0]],pointers[ids[1]]),k:cam.k};
      return;
    }
    var n=hit(p.x,p.y);
    if(n) drag={n:n,x0:p.x,y0:p.y,moved:false};
    else pan={x0:p.x,y0:p.y,cx:cam.x,cy:cam.y,moved:false};
  });
  canvas.addEventListener('pointermove',function(e){
    if(!ready) return;
    var p=localPt(e);
    if(pointers[e.pointerId]) pointers[e.pointerId]=p;
    if(pinch){
      var ids=pointerIds();
      if(ids.length>=2){
        var a=pointers[ids[0]], b=pointers[ids[1]];
        zoomAt((a.x+b.x)/2,(a.y+b.y)/2,(pinch.k*dist(a,b)/pinch.d)/cam.k);
      }
      return;
    }
    if(drag){
      if(!drag.moved&&Math.abs(p.x-drag.x0)+Math.abs(p.y-drag.y0)<5) return;
      drag.moved=true;
      var w=toWorld(p.x,p.y);
      drag.n.fx=drag.n.x=w.x; drag.n.fy=drag.n.y=w.y;
      userMoved=true; follow=false;
      reheat(0.16);
      schedule();
      return;
    }
    if(pan){
      if(!pan.moved&&Math.abs(p.x-pan.x0)+Math.abs(p.y-pan.y0)<5) return;
      pan.moved=true;
      cam.x=pan.cx-(p.x-pan.x0)/cam.k; cam.y=pan.cy-(p.y-pan.y0)/cam.k;
      tween=null; userMoved=true; follow=false;
      canvas.classList.add('is-panning');
      schedule();
      return;
    }
    if(e.pointerType==='mouse'){
      var h=hit(p.x,p.y);
      if(h!==hover){hover=h;canvas.classList.toggle('is-over',!!h);schedule();}
    }
  });
  function endPointer(e){
    delete pointers[e.pointerId];
    if(pinch){if(pointerIds().length<2) pinch=null;return;}
    if(drag){
      var n=drag.n;
      n.fx=n.fy=null;
      if(!drag.moved&&e.type==='pointerup') select(n,{center:false});
      drag=null;
    }else if(pan){
      if(!pan.moved&&e.type==='pointerup') select(null);
      pan=null;
      canvas.classList.remove('is-panning');
    }
  }
  canvas.addEventListener('pointerup',endPointer);
  canvas.addEventListener('pointercancel',endPointer);
  canvas.addEventListener('pointerleave',function(e){
    if(e.pointerType==='mouse'&&hover&&!drag){hover=null;canvas.classList.remove('is-over');schedule();}
  });
  canvas.addEventListener('wheel',function(e){
    if(!ready) return;
    e.preventDefault();
    var p=localPt(e), dy=e.deltaMode===1?e.deltaY*16:e.deltaY;
    zoomAt(p.x,p.y,Math.exp(-clamp(dy,-240,240)*0.0016));
  },{passive:false});
  canvas.addEventListener('dblclick',function(e){
    var p=localPt(e), n=hit(p.x,p.y);
    if(n&&n.url) window.location.href=n.url;
  });
  canvas.addEventListener('keydown',function(e){
    if(!ready) return;
    var step=70/cam.k;
    switch(e.key){
      case '+': case '=': zoomBy(1.3); break;
      case '-': case '_': zoomBy(1/1.3); break;
      case '0': fitView(); break;
      case 'ArrowLeft': cam.x-=step; userMoved=true; break;
      case 'ArrowRight': cam.x+=step; userMoved=true; break;
      case 'ArrowUp': cam.y-=step; userMoved=true; break;
      case 'ArrowDown': cam.y+=step; userMoved=true; break;
      case 'Enter': if(selected&&selected.url){window.location.href=selected.url;} break;
      case 'Escape': select(null); break;
      default: return;
    }
    e.preventDefault();
    schedule();
  });

  var zoomBox=app.querySelector('.brain-zoom');
  if(zoomBox) zoomBox.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('[data-zoom]');
    if(!b||!ready) return;
    var z=b.getAttribute('data-zoom');
    if(z==='in') zoomBy(1.3);
    else if(z==='out') zoomBy(1/1.3);
    else fitView();
  });

  /* ---------- selection & inspector ---------- */
  function select(n,opts){
    opts=opts||{};
    if(n&&!n.vis) setFilter('all',true);
    selected=n||null;
    renderInspector();
    syncUrl();
    if(n&&opts.center!==false){
      follow=simOn;
      userMoved=true;
      animateTo({x:n.x,y:n.y,k:clamp(Math.max(cam.k,1.15),K_MIN,K_MAX)},opts.instant);
    }
    schedule();
  }
  function syncUrl(){
    if(!window.history||!history.replaceState) return;
    var u=location.pathname+(selected?'?node='+encodeURIComponent(selected.id):'')+location.hash;
    try{history.replaceState(history.state,'',u);}catch(e){}
  }
  function typeLabel(n){
    if(n.kind==='truth') return 'BRAMKA TRUTH MAP';
    if(n.kind==='branch') return 'ŚCIEŻKA WIEDZY';
    return CAT_LABEL[n.cat]||'PUBLIKACJA';
  }
  function dot(n){return '<i class="bi-dot k-'+n.kind+(n.kind==='truth'?' s-'+esc(n.state):'')+'" aria-hidden="true"></i>';}
  function nodeBtn(n,sub){
    var t=n.kind==='truth'?'Bramka 0'+n.step+': '+n.title:n.title;
    return '<button type="button" class="bi-link" data-node="'+esc(n.id)+'">'+dot(n)+'<span class="bi-link-t">'+esc(t)+(sub?'<small>'+esc(sub)+'</small>':'')+'</span></button>';
  }
  function list(items,render){return '<ul class="bi-list">'+items.map(function(x){return '<li>'+render(x)+'</li>';}).join('')+'</ul>';}
  function section(title,items,render,empty){
    return '<section class="bi-sec"><h3 class="bi-h">'+esc(title)+'<span class="bi-n">'+items.length+'</span></h3>'
      +(items.length?list(items,render):'<p class="bi-empty">'+esc(empty)+'</p>')+'</section>';
  }
  function byDate(a,b){return String(b.date||'').localeCompare(String(a.date||''))||String(a.title).localeCompare(String(b.title));}
  function flagBadges(keys){
    return (keys||[]).map(function(k){
      var f=flagByKey[k];
      return f?'<span class="badge '+(TONE_BADGE[f.tone]||'badge-mut')+'" title="'+esc(f.note)+'">'+esc(f.key)+': '+esc(f.value)+'</span>':'';
    }).join('');
  }

  function renderInspector(){
    if(!inspector) return;
    var n=selected;
    if(!n){inspector.innerHTML=emptyInspector;inspector.classList.remove('has-node');return;}
    var inc=[], out=[], bridges=[], prov=[], members=[], hubs=[];
    n.links.forEach(function(e){
      var other=e.s===n?e.t:e.s, outgoing=e.s===n;
      if(e.rel==='cites') (outgoing?out:inc).push(other);
      else if(e.rel==='bridge') bridges.push({n:other,note:e.note});
      else if(e.rel==='branch') (n.kind==='branch'?members:hubs).push(other);
      else if(PROV[e.rel]) prov.push({n:other,e:e});
    });
    inc.sort(byDate); out.sort(byDate); members.sort(byDate);
    prov.sort(function(a,b){return (a.n.step||0)-(b.n.step||0)||byDate(a.n,b.n);});
    var h='<div class="bi-top"><span class="bi-type k-'+n.kind+'">'+typeLabel(n)+'</span>';
    if(n.kind==='truth') h+='<span class="badge '+(STATE_BADGE[n.state]||'badge-mut')+'">'+esc(n.badge)+'</span>';
    else if(n.date) h+='<span class="bi-meta">'+esc(n.date)+' · ~'+esc(n.rt)+' min</span>';
    else if(n.kind==='branch') h+='<span class="bi-meta">'+members.length+' publikacji</span>';
    h+='</div>';
    h+='<h2 class="bi-title">'+(n.kind==='truth'?'Bramka 0'+esc(n.step)+': ':'')+esc(n.title)+'</h2>';
    if(n.eyebrow) h+='<p class="bi-eyebrow">'+esc(n.eyebrow)+'</p>';
    var d=n.kind==='truth'?n.detail:n.desc;
    if(d) h+='<p class="bi-desc">'+esc(d)+'</p>';

    if(prov.length){
      h+='<section class="bi-sec bi-prov"><h3 class="bi-h">'+(n.kind==='truth'?'Dowody i proweniencja':'Status w Truth Map')+'<span class="bi-n">'+prov.length+'</span></h3><ul class="bi-list">';
      prov.forEach(function(p){
        var e=p.e, gate=n.kind==='truth'?n:p.n;
        h+='<li class="bi-prov-item rel-'+esc(e.rel)+'">'+nodeBtn(p.n);
        h+='<div class="bi-badges"><span class="badge '+(e.rel==='falsifies'?'badge-lock':e.rel==='proves'?'badge-ok':'badge-mut')+'">'+esc(REL_LABEL[e.rel]||e.rel)+'</span>';
        if(n.kind!=='truth') h+='<span class="badge '+(STATE_BADGE[gate.state]||'badge-mut')+'">'+esc(gate.badge)+'</span>';
        if(e.epoch) h+='<span class="badge badge-mut">'+esc(EPOCH_LABEL[e.epoch]||e.epoch)+'</span>';
        h+='</div>';
        if(e.note) h+='<p class="bi-note">'+esc(e.note)+'</p>';
        var fb=flagBadges(e.flags);
        if(fb) h+='<div class="bi-badges bi-flags">'+fb+'</div>';
        h+='</li>';
      });
      h+='</ul></section>';
    }

    if(n.kind==='branch'){
      h+=section('Publikacje w ścieżce',members,function(x){return nodeBtn(x,x.date);},'Ścieżka nie ma jeszcze publikacji w grafie.');
    }else if(n.kind!=='truth'){
      h+=section('Wzmiankowane w (Backlinks)',inc,function(x){return nodeBtn(x,x.date);},'Żaden wpis jeszcze tu nie linkuje.');
      var rel=out.map(function(x){return {n:x,sub:x.date};}).concat(hubs.map(function(x){return {n:x,sub:'ścieżka wiedzy'};}));
      h+=section('Cytuje / Powiązane',rel,function(x){return nodeBtn(x.n,x.sub);},'Brak cytowań innych wpisów.');
      h+=section('Mosty pojęciowe',bridges,function(x){return nodeBtn(x.n)+'<p class="bi-note">'+esc(x.note)+'</p>';},'Brak mostów do drugiego świata.');
    }

    var act=n.kind==='truth'?'Otwórz Truth Map':n.kind==='branch'?'Otwórz ścieżkę w Edukacji':'Otwórz artykuł';
    h+='<div class="bi-actions">';
    if(n.url) h+='<a class="lab-button" href="'+esc(n.url)+'">'+act+'</a>';
    h+='<button type="button" class="lab-button secondary" data-act="center">Wyśrodkuj</button></div>';
    inspector.innerHTML=h;
    inspector.classList.add('has-node');
  }

  if(inspector) inspector.addEventListener('click',function(e){
    var t=e.target.closest&&e.target.closest('[data-node],[data-act]');
    if(!t||!ready) return;
    if(t.hasAttribute('data-node')){var n=byId[t.getAttribute('data-node')];if(n) select(n);}
    else if(selected){userMoved=true;animateTo({x:selected.x,y:selected.y,k:clamp(Math.max(cam.k,1.3),K_MIN,K_MAX)});}
  });

  if(indexEl) indexEl.addEventListener('click',function(e){
    var a=e.target.closest&&e.target.closest('a[data-node]');
    if(!a||!ready||e.ctrlKey||e.metaKey||e.shiftKey||e.altKey||e.button>0) return;
    var n=byId[a.getAttribute('data-node')];
    if(!n) return;
    e.preventDefault();
    select(n);
    wrap.scrollIntoView({block:'center',behavior:reduced?'auto':'smooth'});
  });

  /* ---------- search & filters ---------- */
  function runSearch(){
    var q=norm(searchIn?searchIn.value:'').trim();
    if(!q){
      matchSet=null; matchList=[];
      if(resultsEl){resultsEl.hidden=true;resultsEl.innerHTML='';}
      if(statusEl) statusEl.textContent='';
      schedule();
      return;
    }
    var terms=q.split(/\s+/).map(function(t){return t.length>5?t.slice(0,-1):t;});
    matchList=nodes.filter(function(n){
      return n.vis&&terms.every(function(t){return n.hay.indexOf(t)>=0;});
    }).sort(function(a,b){
      var at=norm(a.title).indexOf(terms[0])>=0?1:0, bt=norm(b.title).indexOf(terms[0])>=0?1:0;
      return bt-at||b.deg-a.deg;
    });
    matchSet={};
    matchList.forEach(function(n){matchSet[n.id]=1;});
    if(statusEl) statusEl.textContent=matchList.length?('Dopasowania w grafie: '+matchList.length+'. Enter wybiera pierwszy węzeł.'):'Brak węzłów pasujących do zapytania.';
    if(resultsEl){
      resultsEl.innerHTML=matchList.slice(0,7).map(function(n){return '<li>'+nodeBtn(n,typeLabel(n))+'</li>';}).join('');
      resultsEl.hidden=!matchList.length;
    }
    schedule();
  }
  if(searchIn){
    var st=0;
    searchIn.addEventListener('input',function(){
      clearTimeout(st);
      if(!norm(searchIn.value).trim()){runSearch();return;}
      st=setTimeout(runSearch,90);
    });
    searchIn.addEventListener('search',function(){clearTimeout(st);runSearch();});
    searchIn.addEventListener('keydown',function(e){
      if(e.key==='Enter'){
        e.preventDefault();
        clearTimeout(st); runSearch();
        if(matchList[0]){select(matchList[0]);if(resultsEl) resultsEl.hidden=true;}
      }else if(e.key==='Escape'&&searchIn.value){
        searchIn.value=''; runSearch();
      }else if(e.key==='ArrowDown'&&resultsEl&&!resultsEl.hidden){
        var first=resultsEl.querySelector('button');
        if(first){e.preventDefault();first.focus();}
      }
    });
  }
  if(resultsEl){
    resultsEl.addEventListener('click',function(e){
      var b=e.target.closest&&e.target.closest('[data-node]');
      if(!b||!ready) return;
      var n=byId[b.getAttribute('data-node')];
      if(n){select(n);resultsEl.hidden=true;}
    });
    resultsEl.addEventListener('keydown',function(e){
      var btns=Array.prototype.slice.call(resultsEl.querySelectorAll('button'));
      var i=btns.indexOf(doc.activeElement);
      if(i<0) return;
      if(e.key==='ArrowDown'){e.preventDefault();(btns[i+1]||btns[0]).focus();}
      else if(e.key==='ArrowUp'){e.preventDefault();if(i===0&&searchIn) searchIn.focus();else btns[i-1].focus();}
      else if(e.key==='Escape'){e.preventDefault();resultsEl.hidden=true;if(searchIn) searchIn.focus();}
    });
  }

  function passes(n){
    switch(filter){
      case 'lab': return n.kind!=='outside';
      case 'outside': return n.nearOut;
      case 'truth': return n.hasProv;
      case 'bridge': return n.hasBridge;
    }
    return true;
  }
  function setFilter(f,silent){
    filter=f;
    nodes.forEach(function(n){n.vis=passes(n);});
    if(hover&&!hover.vis) hover=null;
    if(filtersEl){
      var btns=filtersEl.querySelectorAll('[data-filter]');
      for(var i=0;i<btns.length;i++){
        var on=btns[i].getAttribute('data-filter')===f;
        btns[i].classList.toggle('on',on);
        btns[i].setAttribute('aria-pressed',on?'true':'false');
      }
      if(filtersEl._syncFluid) filtersEl._syncFluid();
    }
    if(silent) return;
    if(selected&&!selected.vis){selected=null;renderInspector();syncUrl();}
    if(resultsEl){resultsEl.hidden=true;}
    if(searchIn&&norm(searchIn.value).trim()){runSearch();if(resultsEl)resultsEl.hidden=true;}
    fitView();
  }
  doc.addEventListener('click',function(e){
    if(resultsEl&&!resultsEl.hidden&&searchIn&&!e.target.closest('.brain-search-box')) resultsEl.hidden=true;
  });
  if(filtersEl) filtersEl.addEventListener('click',function(e){
    var b=e.target.closest&&e.target.closest('[data-filter]');
    if(b&&ready) setFilter(b.getAttribute('data-filter'));
  });

  /* ---------- boot ---------- */
  readPalette();
  resize();
  if('ResizeObserver' in window) new ResizeObserver(resize).observe(canvas);
  else window.addEventListener('resize',resize);
  if('MutationObserver' in window) new MutationObserver(function(){readPalette();schedule();}).observe(root,{attributes:true,attributeFilter:['data-theme']});
  if(doc.fonts&&doc.fonts.ready) doc.fonts.ready.then(function(){schedule();});
  if('IntersectionObserver' in window){
    new IntersectionObserver(function(entries){
      entries.forEach(function(en){wrap.classList.toggle('is-live',en.isIntersecting);});
    }).observe(wrap);
  }else{
    wrap.classList.add('is-live');
  }

  app.classList.add('is-loading');
  loadBrain().then(function(data){
    build(data);
    var stats={links:links.length,backlinks:links.filter(function(e){return e.rel==='cites';}).length};
    var cells=app.querySelectorAll('[data-stat]');
    for(var i=0;i<cells.length;i++){
      var k=cells[i].getAttribute('data-stat');
      if(stats[k]!=null) cells[i].textContent=stats[k];
    }
    alpha=1;
    var warm=reduced?900:70;
    for(i=0;i<warm&&alpha>=ALPHA_MIN;i++) tick();
    simOn=!reduced&&alpha>=ALPHA_MIN;
    ready=true;
    app.classList.remove('is-loading');
    app.classList.add('is-ready');
    resize();
    animateTo(fitTarget(visibleNodes()),true);
    var m=/[?&]node=([^&#]+)/.exec(location.search), want=null;
    if(m){try{want=byId[decodeURIComponent(m[1])];}catch(e){want=null;}}
    if(want) select(want,{instant:true});
    if(searchIn&&searchIn.value) runSearch();
    schedule();
  }).catch(function(){
    app.classList.remove('is-loading');
    app.classList.add('is-error');
    if(statusEl) statusEl.textContent='Nie udało się wczytać grafu. Indeks połączeń poniżej działa także bez JavaScriptu.';
  });
})();
