/* Płótna Quant Terminal V4: osie, siatki, ziarna. Liczby przychodzą gotowe z terminal-math.js i terminal.js. */
(() => {
  'use strict';
  const reduce=matchMedia('(prefers-reduced-motion: reduce)');
  const get=id=>document.getElementById('dlq-'+id), app=get('app'), box=get('tip');
  const tau=2*Math.PI, clamp=(x,a,b)=>Math.max(a,Math.min(b,x)), mix=(a,b,t)=>a+(b-a)*t;
  // Zero po zaokrągleniu nie ma znaku.
  const fmt=(n,d=2)=>Number.isFinite(n)?(Math.abs(n)<.5*10**-d?0:n).toLocaleString('pl-PL',{maximumFractionDigits:d}):'brak';
  const tones={};
  // Barwy czytamy z CSS przy starcie i po każdej zmianie motywu strony.
  function retone(){
    const css=getComputedStyle(app);
    for(const k of ['bg','surface','recessed','line','line-strong','ink','ink2','mut','est','est-dim','warn','up','dn']) tones[k]=css.getPropertyValue('--'+k).trim();
  }
  retone();
  const FONT='11px '+getComputedStyle(app).getPropertyValue('--font-mono');

  // Rozdzielczość do 2x wystarcza i oszczędza baterię telefonu.
  function open(id,empty=false){
    const node=typeof id==='string'?get(id):id, d=Math.min(2,window.devicePixelRatio||1);
    node.toggleAttribute('data-empty',empty);
    const w=node.clientWidth, h=node.clientHeight;
    if(node.width!==Math.round(w*d)||node.height!==Math.round(h*d)){
      node.width=Math.round(w*d);node.height=Math.round(h*d);
    }
    const c=node.getContext('2d');
    c.setTransform(d,0,0,d,0,0);c.clearRect(0,0,w,h);c.font=FONT;c.globalAlpha=1;c.setLineDash([]);
    return {node,c,w,h,narrow:w<620};
  }
  function text(c,value,x,y,tone='ink2',align='left',base='alphabetic'){
    c.fillStyle=tones[tone]||tone;c.textAlign=align;c.textBaseline=base;c.fillText(value,x,y);
  }
  // Podpis na tle danych dostaje obwódkę w kolorze powierzchni.
  function label(c,value,x,y,tone,align){
    c.textAlign=align||'left';c.textBaseline='alphabetic';c.lineWidth=4;c.lineJoin='round';
    c.strokeStyle=tones.surface;c.strokeText(value,x,y);text(c,value,x,y,tone,align);
  }
  function rule(c,x1,y1,x2,y2,tone='line',width=1,dash=[]){
    c.strokeStyle=tones[tone]||tone;c.lineWidth=width;c.setLineDash(dash);
    c.beginPath();c.moveTo(x1,y1);c.lineTo(x2,y2);c.stroke();c.setLineDash([]);
  }
  function trace(c,points,tone,width=2,dash=[]){
    c.strokeStyle=tones[tone]||tone;c.lineWidth=width;c.lineJoin='round';c.setLineDash(dash);c.beginPath();
    let pen=false;
    for(const [x,y] of points){
      if(!Number.isFinite(y)){pen=false;continue;}
      if(pen) c.lineTo(x,y); else c.moveTo(x,y);
      pen=true;
    }
    c.stroke();c.setLineDash([]);
  }
  // Kreskowanie oznacza brak danych w całym terminalu.
  function hatch(c,x,y,w,h,label){
    c.save();c.beginPath();c.rect(x,y,w,h);c.clip();
    for(let k=-h;k<w;k+=9) rule(c,x+k,y+h,x+k+h,y,'line');
    c.restore();
    const wide=c.measureText(label).width+12;
    if(wide<w+40){
      c.fillStyle=tones.surface;c.fillRect(x+w/2-wide/2,y+h/2-10,wide,20);
      text(c,label,x+w/2,y+h/2,'mut','center','middle');
    }
  }
  function blank(id,label){
    const {node,c,w,h}=open(id,true);
    running.delete(node);node.dlqRead=null;hatch(c,0,0,w,h,label);
  }
  function nice(span,n){
    const raw=span/n, p=10**Math.floor(Math.log10(raw)), k=raw/p;
    return (k<1.5?1:k<3.5?2:k<7.5?5:10)*p;
  }
  function ticks(lo,hi,n){
    const step=nice(hi-lo,n), out=[];
    for(let v=Math.ceil(lo/step)*step;v<=hi+1e-9;v+=step) out.push(+v.toPrecision(12));
    return out;
  }

  /* ---------- Dymek odczytu, wspólny dla wszystkich płócien ---------- */
  function place(e,message){
    box.hidden=!message;
    if(!message) return;
    box.textContent=message;
    const w=box.offsetWidth, h=box.offsetHeight;
    box.style.left=clamp(e.clientX+16,6,innerWidth-w-6)+'px';
    box.style.top=(e.clientY-h-14<6?e.clientY+18:e.clientY-h-14)+'px';
  }
  function hover(node,read){
    if(!node.dlqHover){
      node.dlqHover=true;
      const move=e=>{
        const r=node.getBoundingClientRect();
        place(e,node.dlqRead?.(e.clientX-r.left,e.clientY-r.top,e));
      };
      node.addEventListener('pointermove',move);node.addEventListener('pointerdown',move);
      node.addEventListener('pointerleave',()=>{box.hidden=true;node.dlqRead?.(null,null);});
    }
    node.dlqRead=read;
  }
  // Animacja działa tylko wtedy, gdy płótno widać na ekranie.
  const running=new Map();
  const watcher=new IntersectionObserver(list=>{
    for(const x of list){
      const job=running.get(x.target);
      if(!job) continue;
      job.seen=x.isIntersecting;
      if(job.seen) wake(x.target);
    }
  });
  function wake(node){
    const job=running.get(node);
    if(!job||job.raf||!job.seen||document.hidden) return;
    job.raf=requestAnimationFrame(t=>{
      job.raf=0;
      if(running.get(node)===job&&job.paint(t)) wake(node);
    });
  }
  function animate(node,paint){
    const old=running.get(node);
    if(old) cancelAnimationFrame(old.raf);
    running.set(node,{paint,raf:0,seen:old?old.seen:true});
    watcher.observe(node);wake(node);
  }
  document.addEventListener('visibilitychange',()=>{for(const n of running.keys()) wake(n);});

  /* ---------- Wykres liniowy z krzyżem odczytu ---------- */
  function line(id,{labels,series,refs=[],format=v=>fmt(v),min,max,zero=false}){
    const pts=series.flatMap(s=>s.values).concat(refs.map(r=>r.value)).filter(Number.isFinite);
    if(!pts.length) return blank(id,'BRAK DANYCH');
    let lo=min??Math.min(...pts), hi=max??Math.max(...pts);
    if(zero){lo=Math.min(lo,0);hi=Math.max(hi,0);}
    const pad=(hi-lo||Math.abs(hi)||1)*.08;
    if(min===undefined) lo-=pad;
    if(max===undefined) hi+=pad;
    function paint(mark){
      const {node,c,w,h}=open(id), n=labels.length;
      const marks=ticks(lo,hi,Math.max(2,Math.round(h/48)));
      const left=Math.max(...marks.map(v=>c.measureText(format(v)).width))+10;
      const names=series.filter(s=>s.name), right=names.length?Math.max(...names.map(s=>c.measureText(s.name).width))+14:8;
      const x=i=>left+(w-left-right)*i/Math.max(1,n-1), y=v=>h-22-(h-34)*(v-lo)/(hi-lo);
      for(const v of marks){rule(c,left,y(v),w-right,y(v));text(c,format(v),left-8,y(v),'mut','right','middle');}
      text(c,String(labels[0]),left,h-5,'mut');text(c,String(labels.at(-1)),w-right,h-5,'mut','right');
      for(const r of refs){
        rule(c,left,y(r.value),w-right,y(r.value),r.tone||'mut',1,[4,4]);
      }
      const ends=[];
      for(const s of series){
        c.globalAlpha=s.alpha||1;
        trace(c,s.values.map((v,i)=>[x(i),y(v)]),s.tone||'ink',s.width||1.75,s.dash);
        c.globalAlpha=1;
        const last=s.values.findLastIndex(Number.isFinite);
        if(s.name&&last>=0) ends.push({s,x:x(last),y:y(s.values[last])});
      }
      for(const r of refs) if(r.name) label(c,r.name,left+4,y(r.value)-5,'ink2');
      // Podpisy końców rozsuwamy, gdy linie kończą się obok siebie.
      ends.sort((a,b)=>a.y-b.y).forEach((e,i)=>{
        c.fillStyle=tones[e.s.tone||'ink']||e.s.tone;c.beginPath();c.arc(e.x,e.y,3,0,tau);c.fill();
        e.at=i?Math.max(e.y,ends[i-1].at+13):e.y;
        text(c,e.s.name,w-right+8,e.at,'ink2','left','middle');
      });
      if(mark!==undefined){
        rule(c,x(mark),10,x(mark),h-22,'line-strong');
        for(const s of series) if(Number.isFinite(s.values[mark])){
          c.fillStyle=tones.surface;c.strokeStyle=tones[s.tone||'ink'];c.lineWidth=2;
          c.beginPath();c.arc(x(mark),y(s.values[mark]),4,0,tau);c.fill();c.stroke();
        }
      }
      hover(node,px=>{
        if(px===null){paint();return null;}
        const i=clamp(Math.round((px-left)/(w-left-right)*(n-1)),0,n-1);
        paint(i);
        return [labels[i],...series.map(s=>(s.name?s.name+': ':'')+format(s.values[i]))].join('\n');
      });
    }
    paint();
  }

  /* ---------- Krata: macierz komórek z odczytem ---------- */
  function lattice(id,{rows,cols,value,read,left=0,top=0,rowLabel,colLabel,gap=1,cell}){
    const {node,c,w,h}=open(id), sx=cell||(w-left)/cols, sy=cell||(h-top)/rows, g=sx>4&&sy>4?gap:0;
    for(let i=0;i<rows;i++){
      for(let j=0;j<cols;j++){
        const [v,tone]=value(i,j);
        if(!Number.isFinite(v)) continue;
        c.globalAlpha=clamp(v,0,1);c.fillStyle=tones[tone];
        c.fillRect(left+j*sx,top+i*sy,sx-g,sy-g);
      }
    }
    c.globalAlpha=1;
    if(rowLabel) for(let i=0;i<rows;i++){const t=rowLabel(i);if(t) text(c,t,left-6,top+(i+.5)*sy,'ink2','right','middle');}
    if(colLabel) for(let j=0;j<cols;j++){const t=colLabel(j);if(t) text(c,t,left+(j+.5)*sx,top-6,'ink2','center');}
    hover(node,(px,py)=>{
      if(px===null) return null;
      const j=Math.floor((px-left)/sx), i=Math.floor((py-top)/sy);
      return i>=0&&j>=0&&i<rows&&j<cols?read(i,j):null;
    });
  }

  /* ---------- Pole: pomiar, siatka prawdopodobieństwa, ziarna i gamma na jednej osi ceny ---------- */
  function field(id,m){
    const node=get(id), base=document.createElement('canvas'), begun=performance.now();
    const still=reduce.matches||m.still, {path,width,n}=m.sim, reach=[-2.6,2.6].map(z=>m.S*Math.exp(m.law.map(m.days,z)));
    const w=node.clientWidth, h=node.clientHeight, narrow=w<620, top=30, foot=h-24, left=narrow?50:62;
    const span=w-left, x1=left+span*(narrow?.24:.3), x2=x1+span*(narrow?.44:.36), x3=narrow?w-4:x2+span*.17;
    const past=m.history.slice(-(narrow?20:40)), told=new Map(m.trail.map(r=>[r[0],r.slice(1)])), prices=past.flatMap(p=>[p[1],...told.get(p[0])||[]]);
    let lo=Math.min(...prices,...reach), hi=Math.max(...prices,...reach);
    const pad=(hi-lo)*.03;lo-=pad;hi+=pad;
    const y=v=>foot-(foot-top)*(v-lo)/(hi-lo), price=py=>lo+(hi-lo)*(foot-py)/(foot-top);
    const ends=Float32Array.from({length:n},(_,i)=>path[(i+1)*width-1]);
    // Stos ziaren: każdy wiersz to przedział ceny, każda kropka to jedna przyszłość.
    let dot=5, rows, seats;
    do{
      dot-=.25;rows=new Map();
      seats=Array.from(ends,e=>{
        const r=Math.round(y(e)/dot), k=rows.get(r)||0;
        rows.set(r,k+1);
        return [k,r*dot];
      });
    }while(Math.max(...rows.values())*dot>x3-x2-14&&dot>1.5);
    let level=m.pin??null, held=level!==null;

    function backdrop(){
      const ratio=Math.min(2,window.devicePixelRatio||1);
      base.width=w*ratio;base.height=h*ratio;
      const c=base.getContext('2d');c.scale(ratio,ratio);c.font=FONT;
      for(const v of ticks(lo,hi,Math.round((foot-top)/52))){
        rule(c,left,y(v),w,y(v));text(c,fmt(v,0),left-8,y(v),'mut','right','middle');
      }
      // Siatka prawdopodobieństwa: masa w komórce czas x cena.
      const cols=narrow?14:26, size=Math.max(7,(foot-top)/46), sx=(x2-x1)/cols;
      c.fillStyle=tones.est;
      for(let k=0;k<cols;k++){
        const t=(k+.6)/cols*m.days;
        for(let py=top;py+size<=foot+1;py+=size){
          const p=m.law.below(t,Math.log(price(py)/m.S))-m.law.below(t,Math.log(price(py+size)/m.S));
          if(p<.0015) continue;
          c.globalAlpha=Math.min(.62,.07+.95*p**.62);
          c.fillRect(x1+k*sx+1,py,sx-1.5,size-1.5);
        }
      }
      c.globalAlpha=1;
      for(const z of [-2,-1,1,2]){
        const points=[];
        for(let k=0;k<=40;k++) points.push([mix(x1,x2,k/40),y(k?m.S*Math.exp(m.law.map(k/40*m.days,z)):m.S)]);
        trace(c,points,'est',1,Math.abs(z)===2?[2,4]:[6,4]);
      }
      const px=i=>left+(x1-left)*i/(past.length-1), bands=past.map((p,i)=>[px(i),told.get(p[0])]).filter(b=>b[1]);
      if(bands.length>1){
        // Zakres zapowiedziany wcześniej na dany dzień. Cena poza nim to pudło.
        c.beginPath();
        for(const [x,b] of bands) c.lineTo(x,y(b[1]));
        for(const [x,b] of bands.toReversed()) c.lineTo(x,y(b[0]));
        c.globalAlpha=.2;c.fillStyle=tones.est;c.fill();c.globalAlpha=1;
        for(const k of [0,1]) trace(c,bands.map(([x,b])=>[x,y(b[k])]),'est',1,[6,4]);
      }
      trace(c,past.map((p,i)=>[px(i),y(p[1])]),'ink',1.75);
      past.forEach((p,i)=>{
        const b=told.get(p[0]);
        if(!b||p[1]>b[0]&&p[1]<b[1]) return;
        c.fillStyle=tones.warn;c.strokeStyle=tones.surface;c.lineWidth=2;
        c.beginPath();c.arc(px(i),y(p[1]),4.5,0,tau);c.stroke();c.fill();
      });
      rule(c,x1,top-6,x1,foot,'line-strong');rule(c,x2,top-6,x2,foot,'line-strong');
      const lanes=[];
      for(const e of m.marks){
        // Podpis zajmuje pierwszy rząd, w którym nie dotyka wcześniejszego.
        const ex=mix(x1,x2,e.at/m.days), start=ex-3-c.measureText(e.name).width;
        let k=0;
        while(lanes[k]>start-6) k++;
        lanes[k]=ex;
        rule(c,ex,top,ex,foot,'mut',1,[1,4]);
        text(c,e.name,ex-3,foot-6-13*k,'ink','right');
      }
      text(c,narrow?'zapowiedzi':'cena i wcześniejsze zapowiedzi',left,14,'mut');
      text(c,m.days===1?'następna sesja':'następne '+m.days+' sesji',x1+6,14,'mut');
      text(c,x3-x2<190?n+' ziaren':'1 ziarno = 1 z '+n+' przyszłości',x2+6,14,'mut');
      text(c,past[0][0].slice(5),left,h-6,'mut');text(c,past.at(-1)[0].slice(5),x1,h-6,'ink2','center');
      text(c,m.until.slice(5),x2,h-6,'ink2','center');
      if(!narrow) gamma(c);
    }
    function gamma(c){
      const g0=x3+12, g1=w-6, mid=(g0+g1)/2;
      text(c,'GEX na 1%',g0,14,'mut');
      if(!m.desk) return hatch(c,g0,top,g1-g0,foot-top,'OCC: brak');
      const bins=new Map();
      for(const s of m.desk.strikes){
        if(s.K<lo||s.K>hi) continue;
        const k=Math.round(y(s.K)/5), b=bins.get(k)||[0,0];
        b[0]+=s.call;b[1]+=s.put;bins.set(k,b);
      }
      const peak=Math.max(1,...[...bins.values()].flat());
      for(const [k,[call,put]] of bins){
        const len=v=>(g1-mid)*v/peak;
        c.fillStyle=tones.est;c.fillRect(mid+1,k*5-2,len(call),4);
        c.fillStyle=tones['est-dim'];c.fillRect(mid-1-len(put),k*5-2,len(put),4);
      }
      rule(c,mid,top,mid,foot,'line-strong');
      text(c,'put',mid-6,foot+16,'mut','right');text(c,'call',mid+6,foot+16,'mut');
      const {call,put,flip}=m.desk, taken=[];
      for(const [v,name] of [[call?.level,'Call Wall'+(call?.tentative?' ~':'')],[put?.level,'Put Wall'+(put?.tentative?' ~':'')],[flip,'Flip']]){
        if(!(v>lo&&v<hi)) continue;
        rule(c,x1,y(v),g1,y(v),name==='Flip'?'warn':'est',1,[3,3]);
        // Gdy dwa poziomy leżą blisko siebie, drugi podpis schodzi pod linię.
        const near=taken.some(q=>Math.abs(q-y(v))<14);
        taken.push(y(v));label(c,name+' '+fmt(v,0),g1,y(v)+(near?13:-5),'ink','right');
      }
    }
    function paint(now){
      const {c}=open(node), p=still?1:(now-begun)/3400;
      c.drawImage(base,0,0,w,h);
      if(p<1){
        // Kilka pełnych trajektorii daje ziarnom kontekst ruchu.
        c.globalAlpha=.2*(1-p);
        for(let i=0;i<14;i++) trace(c,Array.from({length:width},(_,j)=>[mix(x1,x2,j/(width-1)),y(path[i*width+j])]),'ink',1);
      }
      for(let i=0;i<n;i++){
        const q=clamp((p-i/n*.5)/.5,0,1);
        if(q<=0) continue;
        c.fillStyle=level===null?tones.ink2:ends[i]>level?tones.ink:tones['line-strong'];
        if(q<1){
          const f=q*(width-1), j=Math.floor(f), v=mix(path[i*width+j],path[i*width+Math.min(j+1,width-1)],f-j);
          c.globalAlpha=.85;c.fillRect(mix(x1,x2,q)-1,y(v)-1,2,2);
        }else{
          c.globalAlpha=1;c.beginPath();c.arc(x2+7+seats[i][0]*dot,seats[i][1],dot*.41,0,tau);c.fill();
        }
      }
      c.globalAlpha=1;
      const pulse=reduce.matches?0:Math.sin(now/420)*1.5;
      c.fillStyle=tones.ink;c.beginPath();c.arc(x1,y(m.S),3.5,0,tau);c.fill();
      c.strokeStyle=tones.ink;c.globalAlpha=.5;c.lineWidth=1;c.beginPath();c.arc(x1,y(m.S),7+pulse,0,tau);c.stroke();c.globalAlpha=1;
      if(level!==null){
        rule(c,left,y(level),w,y(level),'ink',1);
        const label=fmt(level,0), wide=c.measureText(label).width+10;
        c.fillStyle=tones.ink;c.fillRect(left-wide,y(level)-9,wide,18);
        text(c,label,left-5,y(level),'bg','right','middle');
      }
      return p<1;
    }
    function aim(v,keep){
      level=v===null?null:clamp(v,lo,hi);
      if(keep!==undefined) held=keep;
      m.read(level,held);animate(node,paint);
    }
    backdrop();animate(node,paint);
    node.onpointermove=e=>{
      const r=node.getBoundingClientRect(), py=e.clientY-r.top;
      if(!held&&py>top&&py<foot) aim(price(py));
    };
    node.onpointerleave=()=>{if(!held) aim(null);};
    node.onclick=e=>{
      const py=e.clientY-node.getBoundingClientRect().top;
      if(held) aim(null,false); else aim(price(py),true);
    };
    node.onkeydown=e=>{
      const step={ArrowUp:1,ArrowDown:-1,PageUp:5,PageDown:-5}[e.key];
      if(!step) return;
      e.preventDefault();e.stopPropagation();
      aim((level??m.S)+step*25,true);
    };
    if(level!==null) m.read(level,true);
  }

  /* ---------- Uniwersum: mapa korelacji w 3D i drzewo najsilniejszych powiązań ---------- */
  function universe(id,m){
    const node=get(id);
    let yaw=node.dlqYaw??.5, pitch=node.dlqPitch??.42, at=m.start, from=at, moved=0, focus=-1, drag=null, seats=[], before=0, view=null, struck=-1e9;
    const names=m.names, N=names.length, radius=Math.max(...m.frames.flatMap(f=>f.points.map(p=>Math.hypot(...p))));
    const shape=(c,x,y,r,kind)=>{
      c.beginPath();
      if(kind==='rate') c.rect(x-r*.86,y-r*.86,r*1.72,r*1.72);
      else if(kind==='real'){c.moveTo(x,y-r*1.25);c.lineTo(x+r*1.25,y);c.lineTo(x,y+r*1.25);c.lineTo(x-r*1.25,y);c.closePath();}
      else if(kind==='fx'){c.moveTo(x,y-r*1.2);c.lineTo(x+r*1.15,y+r*.85);c.lineTo(x-r*1.15,y+r*.85);c.closePath();}
      else c.arc(x,y,r,0,tau);
    };
    function project(p,w,h,scale){
      const cy=Math.cos(yaw), sy=Math.sin(yaw), cp=Math.cos(pitch), sp=Math.sin(pitch);
      const x=p[0]*cy+p[2]*sy, z=-p[0]*sy+p[2]*cy, y=p[1]*cp-z*sp, depth=p[1]*sp+z*cp;
      const k=3.2/(3.2+depth/radius);
      return {x:w/2+x*scale*k,y:h/2+y*scale*k,k,depth};
    }
    function paint(now){
      const {c,w,h}=open(node), t=reduce.matches?1:clamp((now-moved)/420,0,1), ease=t*t*(3-2*t);
      const A=m.frames[from], B=m.frames[at];
      // Kamera płynnie dopasowuje kadr do chmury punktów, więc żaden rynek nie wypada za brzeg.
      const flat=B.points.map(p=>project(p,0,0,1)), xs=flat.map(q=>q.x), ys=flat.map(q=>q.y);
      const box=[Math.min(...xs),Math.max(...xs),Math.min(...ys),Math.max(...ys)];
      const want={s:Math.min((w-110)/(box[1]-box[0]),(h-90)/(box[3]-box[2])),x:(box[0]+box[1])/2,y:(box[2]+box[3])/2};
      if(!view||reduce.matches) view=want; else for(const k of ['s','x','y']) view[k]=mix(view[k],want[k],.07);
      const scale=view.s, cx=w-2*view.x*scale-40, cy=h-2*view.y*scale+10;
      if(!drag&&!reduce.matches&&focus<0&&before) yaw+=Math.min(60,now-before)*.00007;
      before=now;node.dlqYaw=yaw;node.dlqPitch=pitch;
      // Płaszczyzna odniesienia: okręgi co 0,25 odległości.
      for(let r=.25;r<=radius+.1;r+=.25){
        const ring=[];
        for(let a=0;a<=48;a++){const q=project([r*Math.cos(a/48*tau),0,r*Math.sin(a/48*tau)],cx,cy,scale);ring.push([q.x,q.y]);}
        trace(c,ring,'line',1);
      }
      for(let a=0;a<6;a++){
        const u=[radius*Math.cos(a*tau/12),0,radius*Math.sin(a*tau/12)], q=project(u,cx,cy,scale), v=project(u.map(x=>-x),cx,cy,scale);
        rule(c,q.x,q.y,v.x,v.y);
      }
      seats=B.points.map((p,i)=>project(p.map((v,k)=>mix(A.points[i][k],v,ease)),cx,cy,scale));
      // Fala rozchodzi się od wybranego rynku i dociera najpierw do tych, które leżą na mapie najbliżej.
      const W=m.wave(), age=reduce.matches?9:(now-struck)/1100, away=W&&B.points.map(p=>Math.hypot(...p.map((v,k)=>v-B.points[W.source][k]))), rim=W&&Math.max(...away);
      const sure=i=>!W||i===W.source||Math.abs(W.to[i].mid)>W.to[i].wide;
      const near=W||focus<0?null:B.C[focus].map((r,i)=>[Math.abs(r),i]).filter(x=>x[1]!==focus).sort((a,b)=>b[0]-a[0]).slice(0,5).map(x=>x[1]);
      for(const e of B.edges){
        const a=seats[e.a], b=seats[e.b];
        c.globalAlpha=(near||W?.12:.18+.55*Math.max(0,e.rho))*(a.k+b.k)/2;
        rule(c,a.x,a.y,b.x,b.y,'ink2',1);
      }
      if(W){
        const o=seats[W.source];
        for(const i of names.keys()) if(i!==W.source&&sure(i)){
          c.globalAlpha=.55*clamp(9*(age-away[i]/rim),0,1);
          rule(c,o.x,o.y,seats[i].x,seats[i].y,'est',1.25);
        }
        if(age<1.3) for(const lag of [0,.14]){
          const reach=Math.max(...seats.map(s=>Math.hypot(s.x-o.x,s.y-o.y)))*(age-lag);
          if(reach<=0) continue;
          c.globalAlpha=.8*clamp(1.3-age,0,1);c.strokeStyle=tones.est;c.lineWidth=1.5;c.beginPath();c.arc(o.x,o.y,reach,0,tau);c.stroke();
        }
      }
      if(near) for(const i of near){
        c.globalAlpha=.9;
        rule(c,seats[focus].x,seats[focus].y,seats[i].x,seats[i].y,B.C[focus][i]>0?'ink':'warn',1+2*Math.abs(B.C[focus][i]));
      }
      const order=[...names.keys()].sort((a,b)=>seats[b].depth-seats[a].depth);
      for(const i of order){
        const s=seats[i], z=!W?B.moves[i]:i===W.source?W.z:W.to[i].mid/W.to[i].sigma*clamp(9*(age-away[i]/rim),0,1);
        const r=(3+3.2*Math.min(3,Math.abs(z)))*s.k, dim=near&&i!==focus&&!near.includes(i);
        const tone=Math.abs(z)<.25?'mut':z>0?'up':'dn';
        if(!sure(i)){
          // Pusty znak: zakres obejmuje zero, więc kierunku nie znamy.
          c.globalAlpha=.8;shape(c,s.x,s.y,3.5*s.k,m.kinds[i]);
          c.fillStyle=tones.surface;c.fill();c.lineWidth=1.25;c.strokeStyle=tones.mut;c.stroke();continue;
        }
        if(Math.abs(z)>=1&&!dim){
          // Poświata rośnie z ruchem mierzonym we własnej sigmie.
          const glow=c.createRadialGradient(s.x,s.y,r*.6,s.x,s.y,r*3);
          glow.addColorStop(0,tones[tone]+'55');glow.addColorStop(1,tones[tone]+'00');
          c.globalAlpha=1;c.fillStyle=glow;c.beginPath();c.arc(s.x,s.y,r*3,0,tau);c.fill();
        }
        c.globalAlpha=dim?.25:clamp(.35+.65*(s.k-.75)/.5,.45,1);
        shape(c,s.x,s.y,r,m.kinds[i]);
        c.fillStyle=tones[tone];c.fill();c.lineWidth=1.5;c.strokeStyle=tones.surface;c.stroke();
        if(i===W?.source){c.strokeStyle=tones.ink;c.beginPath();c.arc(s.x,s.y,r+5,0,tau);c.stroke();}
      }
      c.globalAlpha=1;
      const taken=[];
      const first=i=>i===focus||i===W?.source, strong=i=>W?sure(i)*Math.abs(W.to[i].mid/W.to[i].sigma):Math.abs(B.moves[i]);
      for(const i of [...order].sort((a,b)=>first(b)-first(a)||(W?sure(b)-sure(a):0)||(m.key.includes(names[b])-m.key.includes(names[a]))||strong(b)-strong(a))){
        if(near&&i!==focus&&!near.includes(i)) continue;
        const s=seats[i], told=W&&sure(i)?names[i]+' '+W.tell(i):names[i], wide=c.measureText(told).width, r=[s.x+9,s.y-6,wide,12];
        if(taken.some(q=>r[0]<q[0]+q[2]+3&&r[0]+wide+3>q[0]&&r[1]<q[1]+12&&r[1]+12>q[1])||r[0]+wide>w) continue;
        taken.push(r);text(c,told,r[0],s.y,W?sure(i)?'ink':'mut':i===focus||m.key.includes(names[i])?'ink':'ink2','left','middle');
      }
      text(c,B.day,8,16,'ink');
      return !reduce.matches||t<1;
    }
    function go(i){
      from=at;at=clamp(i,0,m.frames.length-1);moved=performance.now();
      m.onFrame(at);animate(node,paint);
    }
    clearInterval(node.dlqTimer);
    function play(){
      clearInterval(node.dlqTimer);
      let i=0;
      go(0);
      node.dlqTimer=setInterval(()=>{if(++i>=m.frames.length||document.hidden) clearInterval(node.dlqTimer); else go(i);},260);
    }
    node.onpointerdown=e=>{drag=[e.clientX,e.clientY,yaw,pitch];node.setPointerCapture(e.pointerId);};
    node.onpointercancel=()=>{drag=null;};
    // Kliknięcie bez przeciągania wybiera rynek, od którego rusza fala.
    node.onpointerup=e=>{
      const still=drag&&Math.hypot(e.clientX-drag[0],e.clientY-drag[1])<5;
      drag=null;
      if(still&&focus>=0) m.onPick(focus);
    };
    hover(node,(px,py,e)=>{
      if(px===null){focus=-1;animate(node,paint);return null;}
      // Samo dotknięcie też wskazuje rynek: palec nie przesuwa się wcześniej nad mapą.
      if(drag&&e.type==='pointermove'){
        yaw=drag[2]+(e.clientX-drag[0])*.007;pitch=clamp(drag[3]+(e.clientY-drag[1])*.006,-1.3,1.3);
        animate(node,paint);return null;
      }
      focus=-1;let best=20;
      seats.forEach((s,i)=>{const d=Math.hypot(s.x-px,s.y-py);if(d<best){best=d;focus=i;}});
      animate(node,paint);
      return focus<0?null:m.read(focus,at);
    });
    go(at);
    return {go,play,strike(){struck=performance.now();animate(node,paint);}};
  }

  /* ---------- Studnia: gęstość ceny między stopem a celem ---------- */
  function well(id,{a,density,race,minutes,labels}){
    const {node,c,w,h}=open(id), left=74, right=w-70, top=26, foot=h-26, cols=Math.round((right-left)/9), rows=45;
    const sx=(right-left)/cols, sy=(foot-top)/rows, y=u=>foot-(foot-top)*u;
    c.fillStyle=tones.est;
    // Oś czasu jest pierwiastkowa, bo dyfuzja rozlewa się jak pierwiastek z czasu.
    for(let k=0;k<cols;k++){
      const t=((k+.5)/cols)**2;
      for(let j=0;j<rows;j++){
        const p=density((j+.5)/rows,t)/rows;
        if(p<.0008) continue;
        c.globalAlpha=Math.min(.95,.05+1.9*p**.72);
        c.fillRect(left+k*sx,y((j+1)/rows),sx-1,sy-1);
      }
    }
    c.globalAlpha=1;
    // Ściany pochłaniające: grubość pasa to prawdopodobieństwo zebrane do danej minuty.
    const area=(key,edge,dir,tone)=>{
      c.fillStyle=tones[tone];c.beginPath();c.moveTo(left,edge);
      for(let k=0;k<=60;k++) c.lineTo(mix(left,right,k/60),edge+dir*22*race((k/60)**2)[key]);
      c.lineTo(right,edge);c.fill();
    };
    area('tp',top,-1,'up');area('sl',foot,1,'dn');
    rule(c,left,top,right,top,'up',2);rule(c,left,foot,right,foot,'dn',2);
    rule(c,left,y(1/3),right,y(1/3),'mut',1,[3,4]);
    const end=race(1), tag=(name,p,yy)=>{text(c,name,right+8,yy-7,'ink2','left','middle');text(c,fmt(100*p,1)+'%',right+8,yy+8,'ink','left','middle');};
    text(c,labels.tp,left-8,top,'ink','right','middle');text(c,labels.sl,left-8,foot,'ink','right','middle');
    text(c,labels.entry,left-8,y(1/3),'ink2','right','middle');
    tag('cel',end.tp,top+4);tag('w grze',end.none,(top+foot)/2);tag('stop',end.sl,foot-6);
    let free=-1;
    for(const m of [0,1,5,15,30,60]) if(m<=minutes){
      const x=mix(left,right,Math.sqrt(m/minutes));
      if(m&&x-30<free&&m<minutes) continue;
      free=x+(m?22:42);
      if(m&&m<minutes) rule(c,x,top,x,foot,'line');
      text(c,m+' min',x,h-4,'mut',m?m===minutes?'right':'center':'left');
    }
    hover(node,px=>{
      if(px===null) return null;
      const t=clamp((px-left)/(right-left),0,1)**2, r=race(t);
      return ['po '+fmt(t*minutes,1)+' min','cel: '+fmt(100*r.tp,1)+'%','stop: '+fmt(100*r.sl,1)+'%','w grze: '+fmt(100*r.none,1)+'%'].join('\n');
    });
  }

  /* ---------- Profil GEX według ceny wykonania ---------- */
  function profile(id,{strikes,S,lo,hi,levels,format}){
    const {node,c,w,h}=open(id), left=62, mid=left+(w-left)/2, top=20, foot=h-8;
    const y=v=>foot-(foot-top)*(v-lo)/(hi-lo), rows=strikes.filter(s=>s.K>=lo&&s.K<=hi);
    const peak=Math.max(1,...rows.flatMap(s=>[s.call,s.put])), size=clamp((foot-top)/((hi-lo)/25)-1,1,7);
    for(const v of ticks(lo,hi,Math.round(h/56))){rule(c,left,y(v),w,y(v));text(c,fmt(v,0),left-8,y(v),'mut','right','middle');}
    for(const s of rows){
      const len=v=>(w-mid-4)*v/peak;
      c.fillStyle=tones.est;c.fillRect(mid+1,y(s.K)-size/2,len(s.call),size);
      c.fillStyle=tones['est-dim'];c.fillRect(mid-1-len(s.put),y(s.K)-size/2,len(s.put),size);
    }
    rule(c,mid,top,mid,foot,'line-strong');
    text(c,'put (znak ujemny)',mid-8,12,'ink2','right');text(c,'call (znak dodatni)',mid+8,12,'ink2');
    rule(c,left,y(S),w,y(S),'ink',1);label(c,'NDX '+fmt(S,0),left+4,y(S)-5,'ink');
    for(const [v,name] of levels){
      if(!(v>lo&&v<hi)) continue;
      rule(c,left,y(v),w,y(v),name==='Flip'?'warn':'est',1,[4,3]);
      label(c,name+' '+fmt(v,0),w-4,y(v)-5,'ink','right');
    }
    hover(node,(px,py)=>{
      if(px===null||!rows.length) return null;
      const s=rows.reduce((p,q)=>Math.abs(y(q.K)-py)<Math.abs(y(p.K)-py)?q:p);
      return [fmt(s.K),'call: '+format(s.call)+' · OI '+fmt(s.oiCall,0),'put: '+format(s.put)+' · OI '+fmt(s.oiPut,0)].join('\n');
    });
  }

  /* ---------- Punkty: hantle, chmury i świece ---------- */
  // Hantla pokazuje wartość teraz (pełna) i wcześniej (pusta), więc widać, skąd przyszła zmiana.
  function dumbbell(id,{rows,format,limit}){
    const {node,c,w,h}=open(id), wide=Math.max(...rows.map(r=>c.measureText(r.name).width))+12, step=(h-20)/rows.length;
    const top=limit||Math.max(1,...rows.flatMap(r=>[Math.abs(r.now),Math.abs(r.was||0)]))*1.12;
    const x=v=>wide+(w-wide-54)*(clamp(v,-top,top)/top+1)/2, y=i=>10+(i+.5)*step;
    for(const v of ticks(-top,top,4)){rule(c,x(v),4,x(v),h-16,v?'line':'line-strong');text(c,format(v),x(v),h-3,'mut','center');}
    rows.forEach((r,i)=>{
      const tone=r.void?'line-strong':r.now>=0?'up':'dn';
      text(c,r.name,wide-10,y(i),r.void?'mut':'ink2','right','middle');
      rule(c,x(r.was||0),y(i),x(r.now),y(i),tone,2,r.void?[3,3]:[]);
      if(r.was!==undefined){
        c.lineWidth=1.5;c.strokeStyle=tones.mut;c.fillStyle=tones.surface;c.beginPath();c.arc(x(r.was),y(i),3.5,0,tau);c.fill();c.stroke();
      }
      c.fillStyle=tones[tone];c.beginPath();c.arc(x(r.now),y(i),5.5,0,tau);c.fill();
      text(c,r.void?'wygasanie':format(r.now),w-2,y(i),r.void?'mut':'ink','right','middle');
    });
    hover(node,(px,py)=>{
      if(px===null) return null;
      const r=rows[clamp(Math.floor((py-10)/step),0,rows.length-1)];
      return [r.name,'teraz: '+format(r.now),r.was!==undefined&&'5 sesji temu: '+format(r.was),r.note].filter(Boolean).join('\n');
    });
  }
  // Mapa 2x2: wysiłek (wolumen) i efekt (zasięg) kolejnych przedziałów sesji.
  function quadrant(id,{points,names,read}){
    const {node,c,w,h}=open(id), pad=22, x=v=>pad+(w-2*pad)*v, y=v=>h-pad-(h-2*pad)*v;
    rule(c,x(.5),pad,x(.5),h-pad,'line-strong');rule(c,pad,y(.5),w-pad,y(.5),'line-strong');
    c.strokeStyle=tones.line;c.strokeRect(pad,pad,w-2*pad,h-2*pad);
    for(const [t,a,b,align] of [[names[0],1,0,'right'],[names[1],1,1,'right'],[names[2],0,1,'left'],[names[3],0,0,'left']])
      text(c,t,x(a)+(a?-8:8),y(b)+(b?18:-10),'ink2',align);
    text(c,'wysiłek: wolumen',w/2,h-5,'mut','center');
    c.save();c.translate(12,h/2);c.rotate(-tau/4);text(c,'efekt: zasięg',0,0,'mut','center');c.restore();
    points.forEach((p,i)=>{
      c.globalAlpha=.3+.7*i/points.length;c.fillStyle=tones[p.rare?'warn':'ink2'];
      c.strokeStyle=tones.surface;c.lineWidth=2;c.beginPath();c.arc(x(p.x),y(p.y),p.rare?6:4,0,tau);c.stroke();c.fill();
    });
    c.globalAlpha=1;
    hover(node,(px,py)=>{
      if(px===null) return null;
      const near=points.map((p,i)=>[Math.hypot(x(p.x)-px,y(p.y)-py),i]).sort((a,b)=>a[0]-b[0])[0];
      return near&&near[0]<16?read(near[1]):null;
    });
  }
  // Słupki z linią odniesienia: obsadzenie stanów i test kalibracji.
  function columns(id,{values,labels,format,ref,read,ghost=[],hot=()=>false}){
    const {node,c,w,h}=open(id), step=(w-10)/values.length, peak=Math.max(...values,...ghost,ref?.value||0), y=v=>h-22-(h-46)*v/peak;
    values.forEach((v,i)=>{
      const x=5+(i+.5)*step;
      c.fillStyle=tones[hot(i)?'warn':'est'];c.fillRect(x-step*.34,y(v),step*.68,h-22-y(v));
      if(ghost.length) rule(c,x-step*.44,y(ghost[i]),x+step*.44,y(ghost[i]),'ink2',2);
      else if(step>27) text(c,format(v),x,y(v)-5,'ink2','center');
      if(labels[i]){
        // Skrajny podpis nie może wyjść poza wykres.
        const half=c.measureText(labels[i]).width/2;
        text(c,labels[i],clamp(x,half,w-half),h-7,'mut','center');
      }
    });
    if(ref){rule(c,5,y(ref.value),w-5,y(ref.value),'ink',1,[4,4]);label(c,ref.name,7,y(ref.value)-6,'ink');}
    hover(node,px=>px===null?null:read(clamp(Math.floor((px-5)/step),0,values.length-1)));
  }
  // Doba: słupek to typowy zasięg półgodziny w punktach. Przeszłość gaśnie, pionowa linia to teraz.
  function clock(id,{bars,sessions,marks,at,start,read}){
    const {node,c,w,h,narrow}=open(id), left=narrow?34:44, top=43, foot=h-22, step=(w-left)/bars.length, peak=Math.max(...bars)*1.06;
    const x=k=>left+k*step, y=v=>foot-(foot-top)*v/peak, hour=k=>new Date(start+k*1800000).toLocaleTimeString('pl-PL',{timeZone:'Europe/Warsaw',hour:'2-digit',minute:'2-digit'});
    for(const v of ticks(0,peak,3)){rule(c,left,y(v),w,y(v));text(c,fmt(v,0),left-8,y(v),'mut','right','middle');}
    for(const [name,a,b,lane] of sessions){
      const yy=12+16*lane;
      rule(c,x(a),yy+5,x(b)-3,yy+5,'line-strong',2);label(c,name,x(a),yy,'ink2');
    }
    bars.forEach((v,k)=>{
      const done=clamp(at-k,0,1), wide=step-Math.min(3,step*.2);
      c.fillStyle=tones.est;c.fillRect(x(k),y(v),wide,foot-y(v));
      if(done){c.fillStyle=tones['est-dim'];c.fillRect(x(k),y(v),wide*done,foot-y(v));}
    });
    for(let k=0;k<bars.length;k+=narrow?8:4) text(c,hour(k),x(k),h-5,'mut',k?'center':'left');
    for(const e of marks){rule(c,x(e.at),top-8,x(e.at),foot,'ink',1,[2,3]);label(c,e.name,x(e.at)-4,top+4,'ink','right');}
    if(at>0&&at<bars.length){rule(c,x(at),top-10,x(at),foot,'ink',2);label(c,'teraz',x(at)+5,top+4,'ink');}
    hover(node,px=>{
      if(px===null) return null;
      const k=clamp(Math.floor((px-left)/step),0,bars.length-1);
      return hour(k)+'-'+hour(k+1)+' PL\n'+read(k);
    });
  }
  function candles(id,bars,split){
    const {c,w,h}=open(id), low=Math.min(...bars.map(b=>b.low)), high=Math.max(...bars.map(b=>b.high));
    const y=v=>h-12-(h-40)*(v-low)/(high-low), step=w/bars.length;
    c.fillStyle=tones.recessed;c.fillRect(split*step,0,w,h);
    bars.forEach((b,i)=>{
      const x=(i+.5)*step, tone=b.close>=b.open?'up':'dn';
      rule(c,x,y(b.low),x,y(b.high),tone);rule(c,x,y(b.open),x,y(b.close)+.5,tone,step*.66);
    });
    rule(c,split*step,0,split*step,h,'line-strong');
    text(c,'próba ucząca',6,14,'mut');text(c,'próba testowa',split*step+6,14,'mut');
  }

  // Zwinięty panel ma płótno bez szerokości, więc nie ma czego rysować.
  const seen=draw=>(id,...rest)=>get(id).clientWidth?draw(id,...rest):undefined;
  const scenes=Object.fromEntries(Object.entries({blank,line,lattice,field,universe,well,profile,dumbbell,columns,quadrant,clock,candles}).map(([k,draw])=>[k,seen(draw)]));
  window.DLQVisuals={fmt,retone,...scenes};
})();
