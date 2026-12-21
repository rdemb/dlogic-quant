/* Canvas scenes share one clock. Static views redraw only on interaction or resize. */
(() => {
  'use strict';
  const get=id=>document.getElementById('dlq-'+id);
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const scenes=new Map();
  const bound=(x,min,max)=>Math.max(min,Math.min(max,x));
  const fmt=x=>x.toFixed(1).replace('.',',');
  const tau=Math.PI*2;
  let frame=0, last=0, elapsed=0, palette;
  function paint(now){
    frame=0;
    if(document.hidden) return;
    const dt=Math.min(.04,(now-last)/1000);
    last=now;
    if(!reduce.matches) elapsed+=dt;
    let active=false;
    for(const s of scenes.values()){
      if((!s.visible&&!s.dirty)||!s.w||!s.draw) continue;
      if(s.dirty||s.moving){
        s.ctx.clearRect(0,0,s.w,s.h);
        s.dirty=false;
        s.moving=s.draw(s,elapsed,dt)&&s.visible&&!reduce.matches;
      }
      active||=s.moving;
    }
    if(active) request();
  }
  function request(){
    if(!frame&&!document.hidden) frame=requestAnimationFrame(paint);
  }
  function style(){
    const css=getComputedStyle(get('app'));
    palette={};
    for(const k of ['ink','ink2','surface','line-strong','up','dn','warn','teal','dlq-pos','dlq-neg',
      'dlq-sky','dlq-blue','dlq-amber','dlq-crimson']) palette[k]=css.getPropertyValue('--'+k).trim();
    for(const s of scenes.values()) s.dirty=true;
    request();
  }
  function size(s){
    const {canvas:c}=s, dpr=Math.min(2,window.devicePixelRatio||1);
    if(c.clientWidth===s.w&&c.clientHeight===s.h&&s.dpr===dpr) return;
    s.w=c.clientWidth;s.h=c.clientHeight;s.dpr=dpr;
    c.width=Math.round(s.w*dpr);c.height=Math.round(s.h*dpr);
    s.ctx.setTransform(dpr,0,0,dpr,0,0);
    s.dirty=true;request();
  }
  const resize=new ResizeObserver(rows=>rows.forEach(r=>size(scenes.get(r.target))));
  const intersection=new IntersectionObserver(rows=>{
    for(const r of rows){
      const s=scenes.get(r.target);
      s.visible=r.isIntersecting;s.dirty=true;
    }
    request();
  });
  function scene(id,draw){
    const canvas=get(id);
    let s=scenes.get(canvas);
    if(!s){
      s={canvas,ctx:canvas.getContext('2d'),visible:canvas.clientWidth>0};
      scenes.set(canvas,s);
      resize.observe(canvas);intersection.observe(canvas);
      size(s);
    }
    s.draw=draw;s.dirty=true;request();
    return s;
  }
  style();
  new MutationObserver(style).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  reduce.addEventListener('change',style);
  window.addEventListener('resize',()=>scenes.forEach(size));
  document.addEventListener('visibilitychange',()=>{
    cancelAnimationFrame(frame);frame=0;last=performance.now();
    if(!document.hidden) style();
  });
  function drag(s,start,move,release){
    const c=s.canvas;
    let id,x,y;
    c.onpointerdown=e=>{
      if(id!==undefined||e.button!==0||!start(e.offsetX,e.offsetY)) return;
      id=e.pointerId;x=e.offsetX;y=e.offsetY;
      c.setPointerCapture(id);s.dirty=true;request();
    };
    c.onpointermove=e=>{
      if(e.pointerId!==id) return;
      move(e.offsetX,e.offsetY,e.offsetX-x,e.offsetY-y);
      x=e.offsetX;y=e.offsetY;s.dirty=true;request();
    };
    c.onlostpointercapture=c.onpointerup=c.onpointercancel=e=>{
      if(e.pointerId!==id) return;
      id=undefined;release();s.dirty=true;request();
    };
  }
  function label(c,text,x,y,color,size=12,max=999){
    c.fillStyle=color;c.font='600 '+size+'px system-ui, sans-serif';
    c.textAlign='center';c.textBaseline='middle';c.fillText(text,x,y,max);
  }
  function dot(c,x,y,r,color){
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,tau);c.fill();
  }
  function line(c,a,b,color,width=1){
    c.strokeStyle=color;c.lineWidth=width;c.beginPath();c.moveTo(a.x,a.y);c.lineTo(b.x,b.y);c.stroke();
  }
  const strikes=[80,90,95,100,105,110], days=[9,30,60,90,180];
  function surface(indices){
    const [front,atm,long,tech,vvix,skew]=['VIX9D','VIX','VIX3M','VXN','VVIX','SKEW'].map(k=>indices[k].close);
    const curve=[front,atm,(atm+long)/2,long,long+.35*(long-atm)];
    const grid=curve.map((v,i)=>strikes.map(strike=>{
      const x=(100-strike)/20;
      const tail=Math.max(0,x)*(skew-100)*.13;
      const smile=x*x*(vvix*.045+Math.abs(tech-atm)*.45);
      return Math.max(.1,v+(tail+smile)/Math.sqrt(1+i*.36));
    }));
    return {grid,days,strikes,inverted:front>atm};
  }
  function shade(t){
    const colors=['dlq-sky','dlq-blue','dlq-amber','dlq-crimson'];
    const k=bound(t*3,0,2.9999), i=Math.floor(k);
    const hex=idx=>parseInt(palette[colors[idx]].slice(1),16);
    const a=hex(i),b=hex(i+1);
    return 'rgb('+[16,8,0].map(n=>Math.round((a>>n&255)*(1-k+i)+(b>>n&255)*(k-i))).join(',')+')';
  }
  function terrain(model,mini){
    const {grid,inverted}=model, suffix=mini?'-mini':'';
    const low=Math.floor(Math.min(...grid.flat())-1), high=Math.ceil(Math.max(...grid.flat())+1);
    let yaw,tilt;
    const s=scene('terrain'+suffix,({ctx:c,w,h})=>{
      const sin=Math.sin(yaw),cos=Math.cos(yaw),cy=Math.cos(tilt),sy=Math.sin(tilt);
      const short=w<440;
      const scale=Math.min((w-(short?62:106))/3.35,(h-53)/(3.35*sy+1.15*cy));
      function project(x,z,v=low){
        const depth=z*cos-x*sin, height=(v-low)/(high-low)*1.15;
        return {x:w/2+scale*(x*cos+z*sin),y:h/2-6+scale*(depth*sy+(.575-height)*cy),
          depth:depth*cy+height*sy};
      }
      const X=i=>(i/5-.5)*2.65, Z=j=>1-j/2, rule=palette['line-strong'];
      const nearZ=cos>=0?1:-1, nearX=sin<=0?X(5):X(0);
      for(let j=0;j<=4;j++) line(c,project(X(0),Z(j)),project(X(5),Z(j)),rule);
      for(let i=0;i<6;i++) line(c,project(X(i),1),project(X(i),-1),rule);
      const pole=project(-nearX,-nearZ,high);
      line(c,project(-nearX,-nearZ),pole,rule);
      label(c,'IV '+high+'%',pole.x,pole.y-10,palette.ink2,11);
      const faces=[], divisions=mini?2:4;
      function vertex(i,j){
        const a=Math.min(4,Math.floor(i)), b=Math.min(3,Math.floor(j));
        const value=row=>row[a]+(row[a+1]-row[a])*(i-a);
        const v=value(grid[b])*(1-j+b)+value(grid[b+1])*(j-b);
        return {...project(X(i),Z(j),v),v};
      }
      const points=Array.from({length:4*divisions+1},(_,j)=>
        Array.from({length:5*divisions+1},(_,i)=>vertex(i/divisions,j/divisions)));
      for(let j=0;j<4*divisions;j++) for(let i=0;i<5*divisions;i++){
        const p=[points[j][i],points[j+1][i],points[j+1][i+1],points[j][i+1]];
        const avg=k=>p.reduce((sum,v)=>sum+v[k],0)/4;
        faces.push({p,depth:avg('depth'),color:inverted&&j<divisions?palette['dlq-crimson']:shade((avg('v')-low)/(high-low))});
      }
      for(const {p,color} of faces.sort((a,b)=>a.depth-b.depth)){
        c.beginPath();for(const point of p) c.lineTo(point.x,point.y);
        c.closePath();c.fillStyle=color;c.fill();
        c.strokeStyle=palette.surface;c.globalAlpha=.44;c.lineWidth=.85;c.stroke();c.globalAlpha=1;
      }
      for(let i=0;i<6;i++){
        const p=project(X(i),nearZ);
        if((short||Math.abs(cos)<.6)&&![0,3,5].includes(i)) continue;
        label(c,['80% Put','90%','95%','ATM','105%','110% Call'][i],p.x,p.y+16,palette.ink,short?10:11);
      }
      days.forEach((day,j)=>{
        if(Math.abs(sin)<.32&&j%2) return;
        const p=project(nearX,Z(j));
        label(c,day+'D',p.x+Math.sign(nearX*cos||1)*20,p.y-4,inverted&&!j?palette.dn:palette.ink2,11);
      });
      return false;
    });
    function rotate(dx,dy){
      yaw+=dx*.009;tilt=bound(tilt+dy*.007,.23,1.08);s.dirty=true;request();
    }
    function reset(){yaw=-.56;tilt=.56;rotate(0,0);}
    reset();get('angle'+suffix).onclick=reset;
    drag(s,()=>true,(_x,_y,dx,dy)=>rotate(dx,dy),()=>{});
    s.canvas.onkeydown=e=>{
      const step={ArrowLeft:[-10,0],ArrowRight:[10,0],ArrowUp:[0,10],ArrowDown:[0,-10]}[e.key];
      if(step){e.preventDefault();rotate(...step);}
    };
  }
  function flow(model,mini){
    const names=['Płynność Fed','Obligacje & Kredyt','Dolar & FX','Akcje & Tech','Surowce & Krypto'];
    const detail=['WALCL - TGA - RRP','US10Y / HYG','DXY / USDPLN','NDX / SPX / Mag7','Złoto / Miedź / WTI / BTC'];
    const order=[1,2,3,4].sort((a,b)=>model.scores[b]-model.scores[a]);
    const lead=order[0], lag=order.at(-1);
    const summary='Gdzie dziś płynie pieniądz: '+(model.scores[lead]===model.scores[lag]?
      'model nie wyróżnia żadnego rynku':'najsilniejsza grupa to '+names[lead]+', a najsłabsza to '+names[lag])+'.';
    get(mini?'flow-lead':'flow-summary').textContent=summary;
    const s=scene(mini?'flow-mini':'flow',({ctx:c,w,h},time)=>{
      const narrow=w<460, pad=Math.min(w*.22,mini?86:135), y=h*.19;
      const points=[[w/2,h/2],[pad,y],[w-pad,y],[pad,h-y],[w-pad,h-y]];
      for(const {a,b,reverse,count,speed,color} of model.links){
        const [x0,y0]=points[a],[x3,y3]=points[b];
        const bend=a===0?.19:.115, dx=bound((x3-x0)*bend,-y,y),dy=(y3-y0)*bend;
        const x1=x0+dx+dy,y1=y0+dy-dx,x2=x3-dx+dy,y2=y3-dy-dx;
        c.strokeStyle=palette[color];c.globalAlpha=.29;c.lineWidth=1+count*.1;
        c.beginPath();c.moveTo(x0,y0);c.bezierCurveTo(x1,y1,x2,y2,x3,y3);c.stroke();c.globalAlpha=1;
        if(count){
          const x=(x0+3*x1+3*x2+x3)/8,y=(y0+3*y1+3*y2+y3)/8;
          c.save();c.translate(x,y);c.rotate(Math.atan2(y3-y0,x3-x0)+(reverse?Math.PI:0));
          c.fillStyle=palette[color];c.beginPath();c.moveTo(6,0);c.lineTo(-4,-4);c.lineTo(-4,4);c.fill();c.restore();
        }
        for(let i=0;i<count;i++){
          const phase=(time*speed+i/count+.17*b)%1;
          const t=reverse?1-phase:phase,u=1-t;
          const at=(a,b,c,d)=>u*u*u*a+3*u*u*t*b+3*u*t*t*c+t*t*t*d;
          dot(c,at(x0,x1,x2,x3),at(y0,y1,y2,y3),1.6+count*.09,palette[color]);
        }
      }
      points.forEach(([x,y],i)=>{
        const score=model.scores[i],color=palette[score>=0?'up':'dn'];
        const width=Math.min(i?pad*1.93:w*.56,mini?163:212);
        c.fillStyle=palette.surface;c.strokeStyle=palette['line-strong'];c.lineWidth=1;
        c.beginPath();c.roundRect(x-width/2,y-31,width,62,9);c.fill();c.stroke();
        label(c,names[i],x,y-15,palette.ink,narrow?11:mini?13:15,width-8);
        label(c,detail[i],x,y+1,palette.ink2,narrow?10:11,width-7);
        label(c,(score>0?'+':'')+fmt(score),x,y+18,color,13);
        c.globalAlpha=.2;dot(c,x,y-31,8+Math.min(5,Math.abs(score)),color);c.globalAlpha=1;
        dot(c,x,y-31,4,color);
      });
      return true;
    });
    s.canvas.setAttribute('aria-label',summary+' '+names.map((n,i)=>n+' '+fmt(model.scores[i])).join(', '));
  }
  let lastMatrix;
  function clusters(labels,matrix){
    if(matrix===lastMatrix) return;
    lastMatrix=matrix;
    const nodes=labels.map((key,i)=>({key,i,vx:0,vy:0})), edges=[];
    matrix.R_clean.forEach((row,i)=>row.slice(0,i).forEach((r,j)=>{
      if(Math.abs(r)>=.35) edges.push({a:nodes[i],b:nodes[j],r});
    }));
    get('edge-info').textContent=edges.length+' powiązań · '+matrix.as_of+(matrix.seed?' · BAZA':'');
    let held, width,height, rest;
    function impulse(a,b,k){
      const x=(b.x-a.x)*k,y=(b.y-a.y)*k;
      a.vx+=x;a.vy+=y;b.vx-=x;b.vy-=y;
    }
    function step(){
      for(const a of nodes){
        a.vx+=(width/2-a.x)*.003;a.vy+=(height/2-a.y)*.003;
        for(let i=0;i<a.i;i++){
          const b=nodes[i], d=Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
          impulse(a,b,-Math.min(8,rest*rest*.54/(d*d)+Math.max(0,74-d)*.21)/d);
        }
      }
      for(const {a,b,r} of edges){
        const d=Math.max(1,Math.hypot(a.x-b.x,a.y-b.y));
        impulse(a,b,.022*Math.abs(r)*(1-rest*(1.55-Math.abs(r))/d));
      }
      for(const n of nodes){
        n.vx*=.79;n.vy*=.79;
        if(n===held){n.vx=n.vy=0;continue;}
        n.x=bound(n.x+n.vx,34,width-34);n.y=bound(n.y+n.vy,24,height-24);
      }
    }
    let frames;
    const s=scene('clusters',({ctx:c,w,h})=>{
      if(w!==width||h!==height){
        width=w;height=h;rest=bound(Math.sqrt(w*h/27),61,148);
        for(const n of nodes){
          const angle=tau*n.i/nodes.length;
          n.x=w*(.5+.37*Math.cos(angle));n.y=h*(.5+.39*Math.sin(angle));
          n.vx=n.vy=0;
        }
        for(let i=0;i<32;i++) step();
        frames=218;
      }
      if(reduce.matches&&!held){
        while(frames>0){step();frames--;}
      }else if(!reduce.matches){step();frames--;}
      for(const {a,b,r} of edges){
        c.globalAlpha=held?(a===held||b===held?1:.1):.76;
        line(c,a,b,palette[r>0?'dlq-pos':'dlq-neg'],Math.abs(r)*4);
      }
      c.globalAlpha=1;
      for(const n of nodes){
        const color=held===n?palette.teal:palette['line-strong'];
        c.fillStyle=palette.surface;c.strokeStyle=color;c.lineWidth=2;
        c.beginPath();c.roundRect(n.x-30,n.y-16,60,32,16);c.fill();c.stroke();
        label(c,n.key,n.x,n.y,palette.ink,12);
      }
      return frames>0||!!held;
    });
    drag(s,(x,y)=>{
      held=nodes.find(n=>Math.abs(n.x-x)<31&&Math.abs(n.y-y)<20);
      return !!held;
    },(x,y)=>{
      held.x=bound(x,34,width-34);held.y=bound(y,24,height-24);
    },()=>{held=null;frames=180;});
  }
  window.DLQVisuals={surface,terrain,flow,clusters};
})();
