(() => {
  'use strict';
  const Q=window.DLQ, $=id=>document.getElementById('dlq-'+id);
  const all=selector=>Array.from($('app').querySelectorAll(selector));
  const set=(id,value)=>{$(id).textContent=value;};
  const finite=Number.isFinite;
  const fmt=(n,d=2)=>finite(n)?n.toLocaleString('pl-PL',{maximumFractionDigits:d}):'brak';
  const pct=n=>finite(n)?fmt(n*100,1)+'%':'brak';
  const num=id=>Number($(id).value);
  const css=k=>getComputedStyle($('app')).getPropertyValue('--'+k).trim();
  const el=(parent,tag,value)=>{
    const node=document.createElement(tag);
    node.textContent=value;
    parent.append(node);
    return node;
  };
  function metrics(id,rows){
    $(id).replaceChildren();
    for(const [name,value,detail] of rows){
      const row=el($(id),'div','');
      row.className='dlq-metric';
      const label=el(row,'span',name);
      if(detail) el(label,'small',detail);
      el(row,'b',value);
    }
  }
  const query=new URLSearchParams(location.search);
  const tabs=all('[data-view]'), panels=all('section'), names=tabs.map(t=>t.dataset.view);
  let mode=0, doc, data, cross, events=[], prev, multiplier=1, fake, calibration, paths, hover;
  const clockNames=['Tokio','Londyn','Nowy Jork','Warszawa'];
  const dateText=(iso,zone)=>new Date(iso).toLocaleString('pl-PL',{
    timeZone:zone,day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  const pl=iso=>dateText(iso,'Europe/Warsaw');
  function age(stamp,hours){
    const t=(Date.now()-Date.parse(stamp))/3600000;
    return !finite(t)||t<0||t>hours*2?'STALE':t>hours?'AGING':'FRESH';
  }
  function stamps(){
    for(const item of all('.dlq-stamp')){
      const keys=item.dataset.sources.split(' ').filter(Boolean);
      const sources=keys.map(k=>doc?.source_status[k]).filter(Boolean);
      const dt=sources.map(s=>s.as_of).sort()[0];
      const seed=sources.some(s=>s.seed);
      const state=!keys.length?'FRESH':sources.length!==keys.length||sources.some(s=>s.stale||s.carried_forward)
        ?'STALE':age(dt,keys.includes('WALCL')?168:48);
      item.textContent=[item.dataset.frequency,dt,seed?'BAZA':''].filter(Boolean).join(' · ');
      el(item,'b',state).dataset.age=state;
    }
  }
  function node(parent,tag,attrs,text){
    const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs)) n.setAttribute(k,v);
    if(text!==undefined) n.textContent=text;
    parent.append(n);
    return n;
  }
  function svg(id,h){
    const s=$(id), w=Math.max(260,Math.round(s.getBoundingClientRect().width));
    s.replaceChildren();
    s.setAttribute('viewBox','0 0 '+w+' '+h);
    return {w,line:(x1,y1,x2,y2,stroke='var(--line-strong)',width=1)=>
      node(s,'line',{x1,y1,x2,y2,stroke,'stroke-width':width}),
      dot:(cx,cy,r=4,fill='var(--teal)')=>node(s,'circle',{cx,cy,r,fill}),
      label:(x,y,text,anchor='middle',fill='currentColor')=>node(s,'text',{x,y,fill,'text-anchor':anchor},text),
      rect:(x,y,width,height,fill)=>node(s,'rect',{x,y,width,height,fill,rx:2}),s};
  }
  function curve(id,labels,values,unit='%',bars=false,limit){
    if(!values.every(finite)) return;
    const g=svg(id,158), step=g.w/values.length;
    const top=Math.max(...values,limit||0), bottom=bars?0:Math.min(...values);
    const y=v=>112-80*(v-bottom)/(top-bottom||1), x=i=>(i+.5)*step;
    for(let i=0;i<5;i++) g.line(0,32+20*i,g.w,32+20*i);
    if(!bars){
      const points=values.map((v,i)=>x(i)+','+y(v)).join(' ');
      node(g.s,'polygon',{points:x(0)+',122 '+points+' '+x(values.length-1)+',122',fill:'var(--acc-soft)'});
      node(g.s,'polyline',{points,stroke:'var(--acc)',fill:'none','stroke-width':2.5});
    }
    values.forEach((v,i)=>{
      if(bars) g.rect(x(i)-step*.29,y(v),step*.58,Math.max(1,113-y(v)),v>limit?'var(--teal)':'var(--acc)');
      else g.dot(x(i),y(v));
      if(!bars||step>44) g.label(x(i),y(v)-12,fmt(v,2)+unit);
      g.label(x(i),146,labels[i]);
    });
    if(finite(limit)) g.line(0,y(limit),g.w,y(limit),'var(--warn)',2).setAttribute('stroke-dasharray','5 4');
  }
  function sessions(now){
    const g=svg('sessions',158), left=78, width=g.w-left-12;
    const utc=now.getUTCHours()*60+now.getUTCMinutes();
    const x=m=>left+m/1440*width;
    Q.sessionStatus(now).forEach((p,i)=>{
      const y=26+i*32;
      g.label(0,y+4,clockNames[i],'start',p.open?'var(--teal)':'currentColor');
      g.line(left,y,x(1440),y);
      for(const [a,b] of (i===0?[[540,690],[750,930]]:[[p.start,p.end]])){
        const start=(utc-p.minutes+a+1440)%1440, end=start+b-a;
        const color=p.open?'var(--teal)':'var(--line-strong)';
        g.rect(x(start),y-6,x(Math.min(end,1440))-x(start),12,color);
        if(end>1440) g.rect(left,y-6,x(end-1440)-left,12,color);
      }
    });
    [0,6,12,18,24].forEach(t=>g.label(x(t*60),151,String(t).padStart(2,'0')));
    g.line(x(utc),5,x(utc),133,'var(--warn)',2);
  }
  function canvas(id){
    const c=$(id), w=c.clientWidth,h=c.clientHeight,d=Math.min(2,window.devicePixelRatio||1);
    c.width=Math.round(w*d); c.height=Math.round(h*d);
    const ctx=c.getContext('2d');
    ctx.scale(d,d); ctx.font='12px '+css('font-mono');
    const line=(a,b,x,y,col=css('line-strong'),size=1)=>{
      ctx.strokeStyle=col; ctx.lineWidth=size; ctx.beginPath(); ctx.moveTo(a,b); ctx.lineTo(x,y); ctx.stroke();
    };
    const label=(x,y,text,align='left')=>{
      ctx.fillStyle=css('ink2'); ctx.textAlign=align; ctx.fillText(text,x,y);
    };
    return {ctx,w,h,line,label};
  }
  function graph(id,series,left,right,max=1,bars=false){
    const {ctx,w,h,line,label}=canvas(id);
    const y=v=>h-22-(h-34)*Math.max(0,Math.min(v/max,1));
    for(let k=0;k<=4;k++) line(0,y(max*k/4),w,y(max*k/4));
    series.forEach((values,j)=>{
      const color=css(['acc','teal','warn'][j]), step=w/(bars?values.length:values.length-1);
      ctx.beginPath(); ctx.fillStyle=ctx.strokeStyle=color; ctx.lineWidth=2;
      values.forEach((v,i)=>{
        if(bars) ctx.fillRect(i*step,y(v),step*.9,y(0)-y(v));
        else ctx.lineTo(i*step,y(v));
      });
      if(!bars) ctx.stroke();
    });
    label(0,h-4,left); label(w,h-4,right,'right');
  }
  function command(){
    physics(true);
    sessions(new Date());
    if(!data) return;
    const btc=data.crypto.BTC;
    set('term',fmt(btc.RV7D,1)+'% · '+(btc.RV7D>btc.RV30D?'krótki termin wyżej':'krótki termin niżej'));
    curve('rv',['7 dni','30 dni','90 dni'],[btc.RV7D,btc.RV30D,btc.RV90D]);
    set('slope','2s10s '+fmt(data['2s10s'],1)+' pb');
    const tenors=['3M','2Y','5Y','10Y','30Y'];
    curve('yields',tenors,tenors.map(k=>data.levels.UST[k]));
  }
  const volIds=['vix9d','vix','vix3m','vxn'];
  function radar(){
    try{
      const values=volIds.map(num);
      prev=Q.classifyVolRegime(Object.fromEntries(volIds.map(k=>[k,num(k)])),prev);
      curve('vol',['9D','VIX','3M','VXN'],values,'');
      set('regime',prev.state+' · '+fmt(prev.StressScore,0)+'/100 · ×'+fmt(prev.slMultiplier));
      $('transfer').disabled=false;
    } catch {
      set('regime','Wpisz cztery liczby od 0,01 do 300.');
      $('transfer').disabled=true; $('vol').replaceChildren();
    }
    if(!data) return;
    metrics('realized',['BTC','ETH'].map(k=>[k,[7,30,90].map(t=>fmt(data.crypto[k]['RV'+t+'D'],1)+'%').join(' / '),'7 / 30 / 90 dni'])
      .concat(Object.entries(data.rate_rv_bp).map(([k,v])=>[k,fmt(v)+' pb'])));
    metrics('auctions',data.auctions.slice(0,6).map(a=>[a.term+' · '+a.auction_date,
      finite(a.high_yield)?fmt(a.high_yield)+'% · '+fmt(a.bid_to_cover_ratio)+'× · '+fmt(a.total_accepted/1e9)+' mld':'plan',
      'Rentowność, popyt / podaż, przyjęte USD']));
  }
  function economic(){
    const upcoming=events.filter(e=>Date.parse(e.date_utc)>Date.now());
    const next=upcoming[0];
    set('next',next?next.category+' · '+pl(next.date_utc)+' PL':'Brak przyszłych terminów');
    metrics('events',upcoming.slice(0,8).map(e=>[e.title,pl(e.date_utc)+' PL',dateText(e.date_utc,'UTC')+' UTC']));
    set('horizon',data?.horizon_warning?'Krótki horyzont. Sprawdź najbliższe terminy u źródła.':'Godziny decyzji są orientacyjne. Sprawdź zmiany u źródła.');
  }
  function heat(matrix){
    const a=matrix[$('clean').value], {ctx,w,h,label}=canvas('heat');
    const side=(w-48)/9;
    ctx.font=(side<34?10:12)+'px '+css('font-mono');
    cross.labels.forEach((s,i)=>{
      const center=44+(i+.5)*side;
      label(center,27,s,'center'); label(0,center+4,s);
      a[i].forEach((v,j)=>{
        if(!finite(v)) return;
        ctx.fillStyle=css(v>=0?'acc':'acc-out');
        ctx.globalAlpha=.09+Math.abs(v)*.84;
        ctx.fillRect(44+j*side,44+i*side,side-1,side-1);
        ctx.globalAlpha=1;
      });
    });
    if(hover){
      const [x,y]=hover.map(v=>Math.max(0,Math.min(8,Math.floor((v*w-44)/side))));
      ctx.strokeStyle=css('ink');
      ctx.strokeRect(44+x*side,44,side,h-48);ctx.strokeRect(44,44+y*side,w-48,side);
      set('pair',cross.labels[x]+' / '+cross.labels[y]+' · '+fmt(a[y][x],3));
    }
  }
  function algebra(){
    if(!cross) return;
    const m=cross[$('window').value], a=m[$('clean').value];
    heat(m);
    const table=el($('table'),'table','');
    $('table').replaceChildren(table);
    const header=el(table,'tr','');
    for(const k of ['Para','Korelacja']) el(header,'th',k);
    a.forEach((r,i)=>r.slice(0,i).forEach((v,j)=>{
      const row=el(table,'tr','');
      el(row,'td',cross.labels[i]+' / '+cross.labels[j]); el(row,'td',fmt(v,3));
    }));
    curve('spectrum',m.eigenvalues.map((_,i)=>i+1),m.eigenvalues,'',true,m.lambda_plus);
    metrics('spectrum-info',[['Wspólne zamknięcie',m.as_of+(m.seed?' BAZA':'')+(m.carried_forward?' STALE':'')],
      ['Próg λ+ (linia przerywana)',fmt(m.lambda_plus)],['AR1 / AR2',pct(m.AR1)+' / '+pct(m.AR2)],['N_eff',fmt(m.N_eff)]]);
    const g=svg('fx',236), scale=(g.w-110)/2/Math.max(1,...Object.values(cross.strength).map(Math.abs)), mid=g.w/2;
    g.line(mid,0,mid,230);
    Object.entries(cross.strength).sort((a,b)=>b[1]-a[1]).forEach(([k,v],i)=>{
      const y=10+i*28;
      g.label(0,y+11,k,'start'); g.label(g.w,y+11,fmt(v),'end');
      g.rect(mid+Math.min(0,v*scale),y,Math.abs(v*scale),12,v>=0?'var(--acc)':'var(--acc-out)');
    });
    const l=data.levels;
    metrics('liquid',[['Net Fed Liquidity',fmt(data.net_liquidity)+' mld USD','H.4.1 minus WTREGEN i ostatnie ON RRP'],
      ['Z-score '+data.z_basis+' 4 / 13 tyg.',fmt(data.z4w)+' / '+fmt(data.z13w),'Środowe poziomy'],
      ['2s10s / 3m10y',fmt(data['2s10s'])+' / '+fmt(data['3m10y'])+' pb','T+0'],
      ['Breakeven 10Y',fmt(data.breakeven10)+'%','T+0'],
      ['SOFR / EFFR',fmt(l.SOFR)+' / '+fmt(l.EFFR)+'%','T+1'],
      ['SOFR minus IORB',fmt(data.sofr_iorb)+' pb','IORB z '+doc.source_status.IORB.as_of],
      ['TGA / ON RRP',fmt(l.TGA/1000)+' / '+fmt(l.RRP)+' mld USD','Dzienne T+1 / T+0'],
      ['STLFSI4',fmt(l.STLFSI4,4),'Tygodniowe · '+doc.source_status.STLFSI4.as_of]]);
  }
  function physics(preview=false){
    const L=num('sl')-num('cost'), sigma=num('sigma')*multiplier, drift=num('drift');
    const start=num('start');
    $('duration').max=390-start;
    const duration=num('duration');
    all('input[type=range]').forEach(n=>{n.previousElementSibling.textContent=n.value;});
    const single=[],double=[],shape=[];
    for(let i=0;i<=100;i++){
      const minutes=duration*i/100;
      const sd=Math.sqrt(Q.intradayUShapeVariance(start,minutes,sigma));
      single.push(Q.stopSurvivalSingle(L,1,sd,drift*minutes/390));
      double.push(Q.stopSurvivalDouble(L,1,sd));
      shape.push(Q.intradayUShapeVariance(3.89*i,1,1)*390);
    }
    const result=pct(single[100])+' · '+duration+' min';
    if(preview){
      set('quick',result);
      set('assumption','SL '+num('sl')+' USD · koszt '+num('cost')+' USD · sigma dnia '+fmt(sigma,0)+' USD');
      graph('preview',[single],'0 min',duration+' min');
      return;
    }
    set('survival',result+' · dwie bariery '+pct(double[100]));
    graph('surv',[single,double],'0 min',duration+' min');
    graph('ushape',[shape],'9:30 ET','16:00 ET',1.8);
    const now=new Date(), ny=Q.localParts(now,'America/New_York');
    const when=new Date(+now+(570+start-ny.minutes)*60000);
    set('profile','Start '+Q.localParts(when,'America/New_York').hour+':'+Q.localParts(when,'America/New_York').minute+
      ' ET · '+pl(when)+' PL · wariancja U · mnożnik ×'+fmt(multiplier)+' · sigma '+fmt(sigma)+' USD');
    const hit=Q.pHitTpBeforeSl(1.5*num('sl'),num('sl'),num('cost'),drift,sigma);
    set('hit','TP 1,5R przed SL bez limitu czasu przy stałej zmienności: '+pct(hit));
    $('prop').search=new URLSearchParams({risk:num('sl'),sl:num('sl'),dd:num('dd')});
  }
  function candles(progress=1){
    if(!fake) return;
    const {ctx,w,h,line,label}=canvas('candles');
    const count=Math.floor(w/11), bars=fake.bars.slice(fake.split-count,fake.split+count);
    const low=Math.min(...bars.map(b=>b.low)), high=Math.max(...bars.map(b=>b.high));
    const y=v=>h-12-(h-48)*(v-low)/(high-low), step=w/bars.length;
    const up=css('teal'), down=css('dn');
    ctx.fillStyle=css('acc-soft');ctx.fillRect(w/2,0,w/2,h);
    bars.slice(0,Math.ceil(bars.length*progress)).forEach((b,i)=>{
      const x=(i+.5)*step, col=b.close>=b.open?up:down;
      line(x,y(b.low),x,y(b.high),col);
      line(x,y(b.open),x,y(b.close)+.1,col,step*.68);
    });
    line(w/2,0,w/2,h,css('warn')); label(6,18,'IS');label(w/2+8,18,'OOS');
    if(progress<1) return;
    metrics('proof',[['Średnia r',fmt(fake.mean,6)],['ACF1(|r|)',fmt(fake.acf,3)],
      ['Corr(r, h następne)',fmt(fake.leverage,3)],['Kurtoza',fmt(fake.kurtosis)],
      [$('strategy').value+' IS / OOS',pct(fake.IS)+' / '+pct(fake.OOS)]]);
  }
  let seed=42, animation;
  function generate(){
    cancelAnimationFrame(animation);
    fake=Q.generateFake2({seed,strategy:$('strategy').value});
    candles();
  }
  function animateFake(){
    seed++;
    generate();
    if(matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const start=performance.now();
    function reveal(t){
      if(mode!==3) return;
      const progress=Math.max(0,Math.min(1,(t-start)/640));
      candles(progress);
      if(progress<1) animation=requestAnimationFrame(reveal);
    }
    animation=requestAnimationFrame(reveal);
  }
  function reliability(){
    try{
      const pairs=$('pairs').value.trim().split(/\r?\n/).map(row=>{
        const parts=row.split(/[,; \t]/).map(s=>s.trim());
        if(parts.length!==2||parts.includes('')) throw Error();
        return parts.map(Number);
      });
      calibration=Q.calcCalibration(pairs);
      const g=svg('reliability',245), w=g.w-48;
      const x=p=>32+w*p, y=p=>216-202*p;
      for(let i=0;i<=4;i++){
        const p=i/4; g.line(x(0),y(p),x(1),y(p));
        g.label(0,y(p)+4,fmt(p),'start');g.label(x(p),239,fmt(p));
      }
      g.line(x(0),y(0),x(1),y(1),'var(--mut)');
      for(const b of calibration.bins){
        g.line(x(b.p),y(b.low),x(b.p),y(b.high),'var(--acc)',2);
        g.dot(x(b.p),y(b.o));
      }
      metrics('cal',Object.entries(calibration).slice(1).map(([k,v])=>[k,fmt(v,4)]));
    }catch{
      $('reliability').replaceChildren();set('cal','W każdym wierszu wpisz np. 0.7,1');
    }
  }
  function example(good){
    const lines=[];
    for(const k of [1,3,5,7,9]) for(let i=0;i<20;i++) lines.push(k/10+','+Number(i<(good?2*k:5+k)));
    $('pairs').value=lines.join('\n');
    reliability();
  }
  function valid(ids){return ids.every(k=>$(k).value && $(k).checkValidity());}
  function dsr(){
    try{
      if(!valid(['sr','n','trials','skew','kurt','rho','vsr'])||num('kurt')<num('skew')**2+1) throw Error();
      const v=Q.calcFullDsr({sr:num('sr'),n:num('n'),trials:num('trials'),gamma_3:num('skew'),gamma_4:num('kurt'),rho_bar:num('rho'),V_sr:num('vsr')});
      metrics('dsr',[['DSR',pct(v.DSR)],['Próg Sharpe’a',fmt(v.benchmark,4)],['Próby efektywne',fmt(v.effective)],['MinTRL',v.MinTRL===Infinity?'poza zasięgiem':fmt(v.MinTRL)]]);
    }catch{set('dsr','Sprawdź zakresy i warunek kurtoza ≥ 1 + skośność².');}
  }
  let mcSeed=19;
  function monte(){
    if(!valid(['risk','limit','target','wr','rr','dll','cons','tail','fee'])){
      set('results','Sprawdź zakresy parametrów.');
      return;
    }
    paths=Q.runPropMonteCarlo({seed:mcSeed,risk:num('risk'),dd:num('limit'),target:num('target'),win:num('wr')/100,
      rr:num('rr'),dll:num('dll'),consistency:num('cons')/100,pTail:num('tail')/100,fee:num('fee')});
    const hist=paths[1].histogram;
    graph('hist',[hist],'Zaliczenia EOD','Dzień 60',Math.max(1,...hist),true);
    graph('curves',paths.map(m=>m.curve),'0%','60 dni · skala 0 do 100%');
    metrics('results',paths.map((m,i)=>[m.name+' · '+['niebieska','turkusowa','bursztynowa'][i],
      [m.pass,m.ruin,m.timeout].map(pct).join(' / ')+' · '+(m.median||'brak')+' dni · '+(finite(m.EV_cost)?fmt(m.EV_cost)+' USD':'bez granicy'),
      'Zaliczenie / ruina / timeout · mediana · koszt resetów']));
  }
  function render(){
    stamps();
    if(mode===0) command();
    if(mode===1) radar();
    if(mode===2) algebra();
    if(mode===3){ physics(); if(!fake) generate(); else candles(); }
    if(mode===4){ if(!$('pairs').value && !calibration) example(true); else reliability(); dsr(); monte(); }
  }
  function show(index,move=true){
    mode=Math.max(0,index);
    panels.forEach((p,i)=>{p.hidden=i!==mode; tabs[i].setAttribute('aria-current',String(i===mode));});
    if(move){
      const url=new URL(location.href);
      url.searchParams.set('view',names[mode]);
      history.replaceState(null,'',url);
      window.scrollTo(0,0);
      tabs[mode].focus({preventScroll:true});
    }
    render();
  }
  for(const n of all('[data-view],[data-go]')) n.onclick=()=>show(names.indexOf(n.dataset.view||n.dataset.go));
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||
       (e.target && typeof e.target.matches === 'function' && e.target.matches('input,textarea,select,[contenteditable]'))||
       !document.getElementById('cmd-palette')?.hidden) return;
    if(/^[0-4]$/.test(e.key)||e.key==='Escape') show(e.key==='Escape'?0:+e.key);
  });
  const put=values=>{
    volIds.forEach((k,i)=>{$(k).value=values[i];});
    radar();
  };
  if(volIds.every(k=>query.has(k))) put(volIds.map(k=>Number(query.get(k))));
  for(const n of all('[data-preset]')) n.onclick=()=>put(n.dataset.preset.split(','));
  for(const k of volIds) $(k).oninput=radar;
  $('csv').onchange=async e=>{
    const f=e.target.files[0];
    if(!f) return;
    try{
      if(f.size>1000000) throw Error();
      const row=(await f.text()).trim().split(/\r?\n/).at(-1).split(/[,;\t]/).map(Number);
      if(row.length!==4||!row.every(finite)) throw Error();
      put(row);
    }catch{set('regime','CSV do 1 MB z czterema kolumnami.');$('transfer').disabled=true;}
    e.target.value='';
  };
  $('transfer').onclick=()=>{multiplier=prev.slMultiplier;show(3);};
  $('heat').onpointermove=e=>{
    const b=$('heat').getBoundingClientRect();
    hover=[(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height];
    if(cross) heat(cross[$('window').value]);
  };
  $('window').onchange=$('clean').onchange=algebra;
  for(const n of all('input[type=range]')){
    const k=n.id.slice(4), v=Number(query.get(k));
    if(finite(v)&&query.has(k)&&v>=+n.min&&v<=+n.max) n.value=v;
    n.oninput=()=>physics();
  }
  $('fake-run').onclick=animateFake;
  $('strategy').onchange=generate;
  $('good').onclick=()=>example(true);$('bad').onclick=()=>example(false);$('cal-run').onclick=reliability;
  $('mc-run').onclick=()=>{mcSeed++;monte();};
  for(const n of panels[4].querySelectorAll('input')) n.oninput=()=>{dsr();monte();};
  let frame;
  function redraw(){cancelAnimationFrame(frame);frame=requestAnimationFrame(render);}
  new MutationObserver(redraw).observe(document.documentElement,{attributes:true,attributeFilter:['data-theme']});
  let width;
  new ResizeObserver(entries=>{
    const w=entries[0].contentRect.width;
    if(w!==width){width=w;redraw();}
  }).observe($('app'));
  // A generation token invalidates pending requests after tab switches and manual pauses.
  let live=true, socket, generation=0, timer, watchdog, quotes={}, feed='Snapshot', lastMinute;
  const coins=['BTC','ETH'];
  function ticker(){
    for(const k of coins){
      const v=quotes[k]?.price??data?.crypto[k]?.close;
      set(k,k+' $'+fmt(v));
    }
    const lag=Math.max(...coins.map(k=>Date.now()-(quotes[k]?.at||0)));
    const state=feed==='Snapshot'?(!doc||coins.some(k=>doc.source_status[k].stale)?'STALE':age(data.crypto.BTC.as_of,36)):
      lag>90000?'STALE':lag>45000?'AGING':'FRESH';
    set('feed',feed+' · '+state);
    set('toggle',live?'Wyłącz LIVE':'Włącz LIVE');
    $('toggle').setAttribute('aria-pressed',String(live));
  }
  function quote(k,value,source){
    const price=Number(value);
    if(!coins.includes(k)||!finite(price)||price<=0||price>1e7) return;
    quotes[k]={price,at:Date.now()};
    if(coins.every(c=>quotes[c])) feed=source;
  }
  function stop(){
    generation++;
    clearTimeout(watchdog);clearTimeout(timer);
    if(socket){socket.onclose=null;socket.close();socket=null;}
    quotes={};feed='Snapshot';ticker();
  }
  async function connect(step=0){
    // Keep the last REST quotes visible while the next pair is in flight.
    if(step<2) stop();
    if(!live||document.hidden) return;
    const token=generation;
    function retry(){
      if(token!==generation) return;
      stop();
      if(step<4) timer=setTimeout(()=>connect(step+1),1000*2**step);
    }
    try{
      if(step>=2){
        const prices=await Promise.all(coins.map(async k=>{
          const response=await fetch('https://api.coinbase.com/v2/prices/'+k+'-USD/spot',{signal:AbortSignal.timeout(8000)});
          if(!response.ok) throw Error();
          return (await response.json()).data.amount;
        }));
        if(token!==generation) return;
        quotes={};
        coins.forEach((k,i)=>quote(k,prices[i],'REST'));
        if(!coins.every(k=>quotes[k])) throw Error();
        ticker();timer=setTimeout(()=>connect(step),30000);return;
      }
      const kraken=step===0;
      const ws=socket=new WebSocket(kraken?'wss://ws.kraken.com/v2':'wss://advanced-trade-ws.coinbase.com');
      ws.onopen=()=>ws.send(JSON.stringify(kraken?
        {method:'subscribe',params:{channel:'ticker',symbol:['BTC/USD','ETH/USD']}}:
        {type:'subscribe',product_ids:['BTC-USD','ETH-USD'],channel:'ticker'}));
      ws.onmessage=e=>{
        if(generation!==token||typeof e.data!=='string'||e.data.length>1000000) return;
        try{
          const obj=JSON.parse(e.data);
          if(obj.channel!=='ticker') return;
          if(kraken) for(const t of obj.data) quote(t.symbol.split('/')[0],t.last,'LIVE WS Kraken');
          else for(const event of obj.events) for(const t of event.tickers) quote(t.product_id.split('-')[0],t.price,'LIVE WS Coinbase');
        }catch{return;}
      };
      ws.onclose=ws.onerror=retry;
      function check(){
        if(token!==generation) return;
        if(coins.some(k=>!quotes[k]||Date.now()-quotes[k].at>90000)) retry();
        else watchdog=setTimeout(check,15000);
      }
      watchdog=setTimeout(check,12000);
    }catch{retry();}
  }
  $('toggle').onclick=()=>{live=!live;connect();};
  document.addEventListener('visibilitychange',()=>connect());
  window.addEventListener('pagehide',stop);
  window.addEventListener('pageshow',e=>{if(e.persisted) connect();});
  function tick(){
    if(document.hidden) return;
    const now=new Date();
    set('time',now.toISOString().slice(11,19)+' UTC');
    set('active',Q.sessionStatus(now).map((p,i)=>p.open?clockNames[i]:'').filter(Boolean).join(' · ')||'Po sesjach');
    ticker();
    if(lastMinute!==now.getUTCMinutes()){
      lastMinute=now.getUTCMinutes();economic();stamps();
      if(!mode) sessions(now);
    }
  }
  async function load(url){
    const response=await fetch(url,{cache:'no-cache'});
    if(!response.ok) throw Error();
    const json=await response.json();
    if(json.schema_version!==1||!json.data) throw Error();
    return json;
  }
  async function init(){
    show(names.indexOf(query.get('view')),false);
    tick();setInterval(tick,1000);
    const files=$('app').dataset;
    try{
      doc=await load(files.src);data=doc.data;events=data.events;
      const q=doc.data_quality;
      set('quality',(doc.is_seed_fallback?'Baza · symulacje: '+(q.simulated_sources.join(', ')||'brak'):'Odczyty publiczne')+
        ' · zapis '+pl(doc.generated_at_utc)+' PL · nieświeże źródła: '+q.stale_sources.length);
      set('credits',doc.attribution.join(' '));
      metrics('health',Object.entries(doc.source_status).map(([k,v])=>[k,v.as_of+' · '+(v.stale?'STALE':v.status),v.seed?'Baza':v.carried_forward?'Poprzedni odczyt':v.status]));
      economic();render();ticker();
      const [mat,cal]=await Promise.allSettled([load(files.cross),load(files.calendar)]);
      if(mat.value) cross=mat.value.data;
      else set('pair','Macierz niedostępna. Odśwież stronę.');
      if(cal.value) events=cal.value.data.events;
      economic();render();
    }catch{
      set('quality','Dane niedostępne. Odśwież stronę. Symulacje działają lokalnie.');
    }
  }
  init();connect();
})();
