/* D-LOGIC Quant Canvas: synthetic path shapes; annotated numbers come from the Public Truth Map. */
(function(){
var D=document,S=D.querySelector('[data-cinema]');if(!S)return;
var cv=S.querySelector('.cinema-canvas'),pl=S.querySelector('[data-plot]'),x=cv&&cv.getContext&&cv.getContext('2d');
if(!x||!pl)return;
var still=!!(window.matchMedia&&matchMedia('(prefers-reduced-motion: reduce)').matches);
var N=28,M=132,TAIL=.62,BND=.4,BE=36.99/50,H1=23.26/50,EV=.84,tb=(TAIL+BND)/(TAIL+1),kb=Math.round(tb*(M-1));
var W=1,H=1,dpr=1,P={x:0,y:0,w:1,h:1},mode=S.getAttribute('data-mode')||'falsify';
var FONT='600 11px "JetBrains Mono",monospace';
var seed=20261206;
function rnd(){seed=(seed*1664525+1013904223)>>>0;return seed/4294967296;}
function gauss(){return Math.sqrt(-2*Math.log(rnd()||1e-9))*Math.cos(6.2832*rnd());}
var walk=[],cur=[],tgt=[],ph=[],col=[],tcol=[],p,k,i;
for(p=0;p<N;p++){
 var w=new Float32Array(M),s=0;
 for(k=0;k<M;k++){s+=gauss();w[k]=s/Math.sqrt(M);}
 walk.push(w);cur.push(new Float32Array(M));tgt.push(new Float32Array(M));ph.push(rnd());col.push([]);tcol.push([]);
}
/* bar-vs-tick divergence runs, near the published 9.82% share */
var dm=new Uint8Array(M),dv=new Float32Array(M);
[[30,5],[71,4],[104,4]].forEach(function(r){for(i=0;i<r[1];i++)dm[r[0]+i]=1;});
for(k=0;k<M;k++){var a=0;for(i=-3;i<=3;i++)if(dm[k+i])a+=1-Math.abs(i)/4;dv[k]=Math.min(.07,a*.032);}

var C={};
function readColors(){
 var cs=getComputedStyle(S);
 ['lab','cyan','dn','ink','mut','grid','bg'].forEach(function(n){
  var v=cs.getPropertyValue('--cv-'+n).trim();
  C[n]=/^#[0-9a-f]{6}$/i.test(v)?[1,3,5].map(function(o){return parseInt(v.substr(o,2),16);}):[128,140,160];
 });
}
function rgba(c,a){return'rgba('+(c[0]|0)+','+(c[1]|0)+','+(c[2]|0)+','+(a==null?c[3]:a).toFixed(3)+')';}

function build(m){
 for(p=0;p<N;p++){
  var w=walk[p],T=tgt[p],zb=w[kb],odd=p%2,yb=.6+zb*.22,ci,co;
  for(k=0;k<M;k++){
   var t=k/(M-1),z=w[k],e;
   if(m==='falsify'){e=Math.exp(-4*(t-tb)/(1-tb));T[k]=k<=kb?.6+z*.22:H1+(yb-H1)*e+(z-zb)*.05*(.3+e);}
   else if(m==='placebo')T[k]=k<=kb?.3+(z-zb)*.05:.3+.32*Math.tanh((z-zb)*.55);
   else T[k]=.52+walk[0][k]*.25+(k?(z-w[k-1])*.006:0)+(odd?dv[k]*(.6+.4*p/N):0);
  }
  if(m==='falsify'){ci=C.lab.concat(.3);co=C.dn.concat(.55);}
  else if(m==='placebo'){ci=C.mut.concat(.2);co=odd?C.mut.concat(.42):C.lab.concat(.62);}
  else{ci=(odd?C.lab:C.cyan).concat(.42);co=(odd?C.lab:C.cyan).concat(.5);}
  tcol[p]=ci.concat(co);
 }
}
var an={falsify:0,placebo:0,ticks:0};
function ease(f){
 for(p=0;p<N;p++){
  var c=cur[p],t=tgt[p];for(k=0;k<M;k++)c[k]+=(t[k]-c[k])*f;
  for(i=0;i<8;i++)col[p][i]+=(tcol[p][i]-col[p][i])*f;
 }
 for(var n in an)an[n]+=((n===mode?1:0)-an[n])*f;
}
function snapColors(){for(p=0;p<N;p++)col[p]=tcol[p].slice();}

function measure(){
 var r=S.getBoundingClientRect(),q=pl.getBoundingClientRect();
 W=Math.max(1,Math.round(r.width));H=Math.max(1,Math.round(r.height));dpr=Math.min(2,window.devicePixelRatio||1);
 cv.width=Math.round(W*dpr);cv.height=Math.round(H*dpr);
 P={x:q.left-r.left,y:q.top-r.top,w:Math.max(40,q.width),h:Math.max(40,q.height)};
}
function X(t){return P.x+(t*(1+TAIL)-TAIL)*P.w;}
function Y(v){return P.y+(1-v)*P.h;}
function label(s,lx,ly,c,al,bg){
 x.font=FONT;x.textAlign=al||'left';x.textBaseline='middle';
 if(bg){var tw=x.measureText(s).width,x0=al==='right'?lx-tw:lx;x.fillStyle=bg;x.fillRect(x0-6,ly-9,tw+12,18);}
 x.fillStyle=rgba(c,1);x.fillText(s,lx,ly);
}
function line(pts,c,lw,dash){x.beginPath();x.setLineDash(dash||[]);x.strokeStyle=c;x.lineWidth=lw||1;for(var j=0;j<pts.length;j+=2)j?x.lineTo(pts[j],pts[j+1]):x.moveTo(pts[0],pts[1]);x.stroke();x.setLineDash([]);}

var ptr={x:0,y:0,nx:0,ny:0,sx:0,sy:0,on:0};
function draw(time){
 x.setTransform(dpr,0,0,dpr,0,0);x.clearRect(0,0,W,H);
 var xb=P.x+BND*P.w,xr=P.x+P.w,yb=P.y+P.h,g,a;
 /* grid, hatched OOS */
 x.beginPath();
 for(i=0;i<=10;i++){g=Math.round(P.y+P.h*i/10)+.5;x.moveTo(P.x,g);x.lineTo(xr,g);}
 for(i=0;i<=16;i++){g=Math.round(P.x+P.w*i/16)+.5;x.moveTo(g,P.y);x.lineTo(g,yb);}
 x.strokeStyle=rgba(C.grid,1);x.lineWidth=1;x.stroke();
 x.save();x.beginPath();x.rect(xb,P.y,xr-xb,P.h);x.clip();x.beginPath();
 for(i=-P.h;i<xr-xb;i+=9){x.moveTo(xb+i,yb);x.lineTo(xb+i+P.h,P.y);}
 x.strokeStyle=rgba(C.lab,.07);x.stroke();x.restore();
 x.save();x.beginPath();x.rect(P.x>60?0:P.x,P.y,xr-(P.x>60?0:P.x),P.h);x.clip();
 x.translate(ptr.sx*7,ptr.sy*4);x.lineJoin=x.lineCap='round';
 var wob=still?0:time*.0006;
 for(p=0;p<N;p++){
  var c=cur[p],amp=.0035*Math.sin(wob+ph[p]*6.28);
  x.lineWidth=p%7?1:1.6;
  x.beginPath();for(k=0;k<=kb;k++){var px=X(k/(M-1)),py=Y(c[k]+amp*Math.sin(k*.11+ph[p]*9));k?x.lineTo(px,py):x.moveTo(px,py);}x.strokeStyle=rgba(col[p].slice(0,4));x.stroke();
  x.beginPath();for(k=kb;k<M;k++){var qx=X(k/(M-1)),qy=Y(c[k]+amp*Math.sin(k*.11+ph[p]*9));k>kb?x.lineTo(qx,qy):x.moveTo(qx,qy);}x.strokeStyle=rgba(col[p].slice(4,8));x.stroke();
 }
 if(!still)for(p=0;p<N;p+=3){
  var kk=Math.floor(((time*.00005*(1+p%4*.15)+ph[p])%1)*(M-1)),cx=X(kk/(M-1)),cy=Y(cur[p][kk]),cc=col[p].slice(kk>kb?4:0,kk>kb?8:4);
  g=x.createRadialGradient(cx,cy,0,cx,cy,9);g.addColorStop(0,rgba(cc,.9));g.addColorStop(1,rgba(cc,0));x.fillStyle=g;x.fillRect(cx-9,cy-9,18,18);
 }
 x.restore();
 /* fade tails behind copy */
 if(P.x>60){
  x.save();x.globalCompositeOperation='destination-out';g=x.createLinearGradient(0,0,P.x,0);
  g.addColorStop(0,'rgba(0,0,0,.94)');g.addColorStop(.55,'rgba(0,0,0,.72)');g.addColorStop(1,'rgba(0,0,0,0)');
  x.fillStyle=g;x.fillRect(0,P.y-2,P.x,P.h+4);x.restore();
 }
 /* frozen OOS boundary */
 a=still?.5:.5+.5*Math.sin(time*.002);
 x.fillStyle=rgba(C.cyan,.05+.05*a);x.fillRect(xb-8,P.y,16,P.h);
 g=x.createLinearGradient(0,P.y,0,yb);g.addColorStop(0,rgba(C.cyan,.25));g.addColorStop(.5,rgba(C.cyan,.9));g.addColorStop(1,rgba(C.cyan,.25));
 x.fillStyle=g;x.fillRect(xb-.75,P.y,1.5,P.h);
 label('IS',xb-10,P.y+12,C.mut,'right');label('FROZEN OOS',xb+10,P.y+12,C.cyan);
 var bg=rgba(C.bg,.78);
 if((a=an.falsify)>.01){
  x.globalAlpha=a;
  x.fillStyle=rgba(C.dn,.07);x.fillRect(xb,Y(BE),xr-xb,Y(H1)-Y(BE));
  line([P.x,Y(BE),xr,Y(BE)],rgba(C.ink,.85),1.2,[5,5]);
  line([xb,Y(H1),xr,Y(H1)],rgba(C.dn,1),1.8);
  label('BE 36.99%',xr-4,Y(BE)-12,C.ink,'right',bg);label('H1 23.26% TP',xr-4,Y(H1)+13,C.dn,'right',bg);
  g=xr-112;line([g-4,Y(BE),g,Y(BE),g,Y(H1),g-4,Y(H1)],rgba(C.dn,1),1.2);
  label('-13.73 p.p.',g-8,(Y(BE)+Y(H1))/2,C.dn,'right');
  for(i=0;i<=5;i++)label(i*10+'%',P.x+4,Y(i/5),C.mut);
 }
 if((a=an.placebo)>.01){
  x.globalAlpha=a;
  line([xb,Y(EV),xr,Y(EV)],rgba(C.ink,.7),1.2,[2,5]);
  label('próg dowodu e-process',xr-4,Y(EV)-12,C.ink,'right');
  label('100% CAUSAL',xb+10,P.y+30,C.cyan);
  line([xb-30,P.y+46,xb+30,P.y+46],rgba(C.cyan,.9),1.2);line([xb+24,P.y+42,xb+30,P.y+46,xb+24,P.y+50],rgba(C.cyan,.9),1.2);
  x.fillStyle=rgba(C.lab,1);x.fillRect(xb+10,yb-15,14,2);label('kandydat',xb+30,yb-14,C.ink);
  x.fillStyle=rgba(C.mut,1);x.fillRect(xb+108,yb-15,14,2);label('Matched 4D Placebo',xb+128,yb-14,C.ink);
 }
 if((a=an.ticks)>.01){
  x.globalAlpha=a;x.beginPath();
  for(k=0;k<M;k++){g=-1;for(p=0;p<N;p++)g=Math.max(g,cur[p][k]);k?x.lineTo(X(k/(M-1)),Y(g+.02)):x.moveTo(X(0),Y(g+.02));}
  for(k=M-1;k>=0;k--){g=2;for(p=0;p<N;p++)g=Math.min(g,cur[p][k]);x.lineTo(X(k/(M-1)),Y(g-.02));}
  x.closePath();x.fillStyle=rgba(C.cyan,.08);x.fill();
  x.fillStyle=rgba(C.dn,.9);
  for(k=0;k<M;k++)if(dm[k]&&X(k/(M-1))>P.x)x.fillRect(X(k/(M-1))-1,yb-16,2,10);
  label('zgodność 90.18%',xr-4,P.y+34,C.cyan,'right');label('rozbieżność 9.82%',xr-4,yb-28,C.dn,'right');
 }
 x.globalAlpha=1;
 if(ptr.on){
  line([ptr.x+.5,P.y,ptr.x+.5,yb],rgba(C.ink,.35),1,[3,4]);line([P.x,ptr.y+.5,xr,ptr.y+.5],rgba(C.ink,.35),1,[3,4]);
  a=ptr.x>=xb;label(a?'OOS: odczyt jednorazowy':'IS: reguły zamrożone',ptr.x+(a?-8:8),ptr.y-12,a?C.cyan:C.mut,a?'right':'left');
 }
}

var vis=true,raf=0,last=0;
function frame(now){
 raf=0;var dt=last?Math.min(64,now-last):16.7;last=now;
 ease(1-Math.pow(.91,dt/16.7));ptr.sx+=(ptr.nx-ptr.sx)*.06;ptr.sy+=(ptr.ny-ptr.sy)*.06;
 draw(now);loop();
}
function loop(){if(!still&&vis&&!D.hidden&&!raf)raf=requestAnimationFrame(frame);}
function paint(){if(still){ease(1);draw(0);}else loop();}

var rail=S.querySelector('[data-cinema-rail]'),pills=S.querySelectorAll('[data-cinema-mode]');
function md(e){return e.getAttribute('data-cinema-mode');}
function setMode(m,focus){
 if(!(m in an))return;
 mode=m;S.setAttribute('data-mode',m);
 for(i=0;i<pills.length;i++){var on=md(pills[i])===m;pills[i].classList.toggle('on',on);pills[i].setAttribute('aria-pressed',on?'true':'false');if(on&&focus)pills[i].focus();}
 if(rail&&rail._syncFluid)rail._syncFluid();
 build(m);paint();
}
for(i=0;i<pills.length;i++)pills[i].addEventListener('click',function(){setMode(md(this));});
if(rail)rail.addEventListener('keydown',function(e){
 var j=[].indexOf.call(pills,D.activeElement),d=e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0;
 if(j<0||!d)return;e.preventDefault();setMode(md(pills[(j+d+pills.length)%pills.length]),true);
});
S.addEventListener('pointermove',function(e){
 var r=S.getBoundingClientRect(),px=e.clientX-r.left,py=e.clientY-r.top;
 ptr.nx=(px/W-.5)*2;ptr.ny=(py/H-.5)*2;ptr.x=px;ptr.y=py;
 ptr.on=e.pointerType==='mouse'&&px>=P.x&&px<=P.x+P.w&&py>=P.y&&py<=P.y+P.h;
 if(still)draw(0);
},{passive:true});
S.addEventListener('pointerleave',function(){ptr.on=false;ptr.nx=ptr.ny=0;if(still)draw(0);});

function resize(){measure();if(still)draw(0);else loop();}
if(window.ResizeObserver){var ro=new ResizeObserver(resize);ro.observe(S);ro.observe(pl);}else addEventListener('resize',resize);
if(window.IntersectionObserver)new IntersectionObserver(function(en){vis=en[0].isIntersecting;loop();}).observe(S);
D.addEventListener('visibilitychange',function(){last=0;loop();});
new MutationObserver(function(){readColors();build(mode);snapColors();if(still)draw(0);}).observe(D.documentElement,{attributes:true,attributeFilter:['data-theme']});

readColors();measure();build(mode);snapColors();an[mode]=1;
for(p=0;p<N;p++)(still?cur[p].set(tgt[p]):cur[p].fill(.5));
S.classList.add('cinema-live');
paint();
})();
