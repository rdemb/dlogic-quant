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
  let mode=0, doc, data, cross, events=[], fake, calibration, paths, hover;
  const clockNames=['ASIA','LDN','NY'];
  const dateText=(iso,zone)=>new Date(iso).toLocaleString('pl-PL',{
    timeZone:zone,day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  const pl=iso=>dateText(iso,'Europe/Warsaw');
  function age(stamp,hours){
    const t=(Date.now()-Date.parse(stamp))/3600000;
    return !finite(t)||t<0||t>hours?'STALE':t>hours*.8?'AGING':'FRESH';
  }
  function stamps(){
    for(const item of all('.dlq-stamp')){
      const keys=item.dataset.sources.split(' ').filter(Boolean);
      const sources=keys.map(k=>health?.[k]).filter(Boolean);
      const dt=sources.map(s=>s.as_of).sort()[0];
      const seed=sources.some(s=>s.seed);
      const state=!keys.length?'FRESH':sources.length!==keys.length||sources.some(s=>s.stale||s.carried_forward)
        ?'STALE':age(dt,keys.includes('WALCL')?240:96);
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
    g.s.setAttribute('aria-label',labels.map((l,i)=>l+' '+fmt(values[i])+unit).join(', '));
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
  const groupLabels=['Indeksy','Mag7 & Semis','FX & PLN','Obligacje & Kredyt','Surowce','Krypto'];
  const topicGroups=[[],['MAKRO','FED_ECB'],['RYNKI','TECH_AI'],['GEOPOLITYKA','ENERGIA','CLA_HANDEL']];
  const aliases={GOLD:'Złoto',SILVER:'Srebro',WTI:'WTI',BRENT:'Brent',NATGAS:'Gaz',COPPER:'Miedź'};
  let group=0, period=0, topic=0, equities, vol, macro, news, health, marketVol, manual=false;
  function choices(id,labels,handler){
    labels.forEach((v,i)=>{
      const b=el($(id),'button',v);
      b.setAttribute('aria-pressed',String(i===0));
      b.onclick=()=>{
        for(const t of $(id).children) t.setAttribute('aria-pressed',String(t===b));
        handler(i);
      };
    });
  }
  choices('groups',groupLabels,i=>{group=i;matrix();});
  choices('periods',['1D','5D','1M'],i=>{period=i;blocks();});
  choices('topics',['Wszystkie','Makro & Banki','Rynki','Geopolityka & Energia'],i=>{topic=i;wire(true);});
  function table(id,labels){
    $(id).replaceChildren();
    const t=el($(id),'table',''), head=el(t,'tr','');
    for(const l of labels) el(head,'th',l);
    return t;
  }
  function spark(parent,values){
    const lo=Math.min(...values), span=Math.max(...values)-lo||1;
    const s=node(parent,'svg',{viewBox:'0 0 84 23','aria-hidden':'true'});
    node(s,'polyline',{points:values.map((p,i)=>[i*82/(values.length-1)+1,21-19*(p-lo)/span].join(',')).join(' '),
      fill:'none',stroke:values.at(-1)>=values[0]?'var(--up)':'var(--dn)','stroke-width':1.6});
  }
  const signed=x=>(x>0?'+':'')+fmt(x);
  const periods=['chg_1d_pct','chg_5d_pct','chg_20d_pct'];
  function prices(id,rows){
    if(!rows){set(id,'Oczekiwanie na dane rynku.');return;}
    const t=table(id,['Rynek','Kurs','1D','5D','1M','20D']);
    for(const [k,q] of Object.entries(rows)){
      const tr=el(t,'tr','');
      tr.title=q.as_of+' · RV20 '+fmt(q.rv20d)+'%';
      el(tr,'td',aliases[k]||k);
      el(tr,'td',fmt(q.close,q.close<10?4:2));
      for(const field of periods){
        el(tr,'td',signed(q[field])+'%').className=q[field]>=0?'dlq-up':'dlq-dn';
      }
      spark(el(tr,'td',''),q.spark20);
    }
  }
  function matrix(){
    const fallback=Object.fromEntries(['NDX','SPX','RUT','DAX','N225'].map(k=>[k,data?.benchmarks[k]]));
    if(!equities&&group===0&&data){
      const t=table('matrix',['Rynek','Kurs','1D','Data']);
      for(const [k,q] of Object.entries(fallback)){
        const row=el(t,'tr','');
        for(const v of [k,fmt(q.close),signed(q.chg_1d_pct)+'%',q.as_of]) el(row,'td',v);
      }
      return;
    }
    prices('matrix',[equities?.indices,equities?.leaders,cross?.fx_pairs,macro?.credit_stress.credit_etfs,
      cross?.commodities,cross?.crypto][group]);
  }
  function cells(id,rows){
    $(id).replaceChildren();
    for(const [label,value,detail,stamp] of rows){
      const cell=el($(id),'div','');
      el(cell,'span',label);
      el(cell,'strong',value);
      if(detail) el(cell,'small',detail);
      if(stamp) el(cell,'small',stamp).className='dlq-date';
    }
  }
  function blocks(){
    if(!equities) return;
    for(const id of ['leaders','sectors']){
      $(id).replaceChildren();
      for(const [key,q] of Object.entries(equities[id])){
        const v=q[periods[period]], cell=el($(id),'div',key);
        const raw=Math.abs(v)*[19,10,5][period];
        const intensity=raw>51?Math.min(96,82+(raw-51)/3):10+raw/2;
        cell.style.background='color-mix(in srgb, var(--'+(v>=0?'up':'dn')+') '+intensity+'%, var(--surface))';
        if(intensity>55) cell.className='dlq-hot';
        el(cell,'b',signed(v)+'%');
        cell.title=q.as_of+' · '+fmt(q.close)+' · vs SPX 1M '+signed(q.rel20d_pct)+' pp';
      }
    }
    const b=equities.breadth;
    set('breadth','Na plusie 1D: Mag7 '+b.mag7_pos_1d+'/7, sektory '+b.sectors_pos_1d+'/11. Powyżej MA20: '+b.sectors_above_ma20+
      '/11. Defensywne vs cykliczne 1M: '+signed(b.def_vs_cyc_20d_pct)+' pp. Dyspersja: '+fmt(b.dispersion_20d)+' pp.');
  }
  function wire(top=false){
    const target=$(top?'top':'wire'), term=$('search').value.toLowerCase().trim();
    target.replaceChildren();
    const list=news?.items||data?.top_headlines||[];
    const rows=list.filter(i=>top?(!topic||topicGroups[topic].includes(i.topic)):
      (!$('topic').value||$('topic').value===i.topic)&&(!$('source').value||$('source').value===i.source)&&
      (i.title+' '+i.summary).toLowerCase().includes(term));
    for(const item of rows.slice(0,top?6:35)){
      if(!/^https:\/\//.test(item.url)) continue;
      const link=el(target,'a','');
      link.href=item.url; link.rel='noopener noreferrer'; link.target='_blank';
      link.title=item.source+' · '+item.title;
      el(link,'b',item.topic.replace('_',' / ')).dataset.risk=item.risk;
      const text=el(link,'span',item.title);
      if(!top) el(text,'small',item.source+' · '+item.summary);
      el(link,'time',pl(item.published_utc));
    }
    if(!target.children.length) el(target,'p','Brak nagłówków dla tego filtra.');
  }
  for(const id of ['topic','source','search']) $(id).oninput=()=>wire();
  function tape(){
    const b=data.benchmarks, v=data.vol_strip;
    $('tape').replaceChildren();
    for(const [label,value,view] of [
      ['NDX',b.NDX.close,1],['SPX',b.SPX.close,1],['VIX',v.VIX,1],['VXN',v.VXN,4],
      ['US10Y',data.levels.UST['10Y'],2],['2s10s',data['2s10s'],2],['DXY',b.DXY.close,1],
      ['EUR/USD',b.EURUSD.close,1],['USD/PLN',b.USDPLN.close,1],['XAU',b.GOLD.close,1],
      ['WTI',b.WTI.close,1],['BTC',data.crypto.BTC.close,0]]){
      const button=el($('tape'),'button',label);
      const price=el(button,'b',fmt(value,value<10?4:2)+(label==='2s10s'?' pb':label==='US10Y'?'%':''));
      if(label==='BTC') price.id='dlq-BTC';
      button.onclick=()=>{
        if(label==='BTC') $('groups').children[5].click();
        if(label==='VXN'){$('instrument').value='MNQ';instrument();}
        show(view);
        const dest=['VIX'].includes(label)?'vol':label.includes('/')||label==='DXY'?'fx-table':
          ['WTI','XAU'].includes(label)?'commodities':view===2?'liquidity':null;
        if(dest) $(dest).closest('article').scrollIntoView({block:'start'});
      };
    }
    const state=Q.classifyVolRegime(marketVol);
    set('state',state.state+' '+fmt(state.StressScore,0)+'/100');
    $('state').dataset.risk=Math.max(1,state.level);
  }
  function economic(){
    const upcoming=events.filter(e=>Date.parse(e.date_utc)>Date.now());
    $('countdown').replaceChildren();
    for(const name of ['OPEX','FOMC','CPI','NFP']){
      const item=upcoming.find(e=>e.category===name);
      const hours=item?(Date.parse(item.date_utc)-Date.now())/3600000:0;
      const t=el($('countdown'),'span',name+' '+(item?(hours>=24?Math.floor(hours/24)+'d ': '')+Math.floor(hours%24)+'h':'brak'));
      if(item) t.title=pl(item.date_utc)+' PL';
    }
    metrics('events',upcoming.slice(0,18).map(e=>[e.title,pl(e.date_utc)+' PL',dateText(e.date_utc,'UTC')+' UTC']));
    set('horizon',data?.horizon_warning?'Krótki horyzont. Sprawdź najbliższe terminy u źródła.':'Godziny decyzji są orientacyjne. Sprawdź zmiany u źródła.');
  }
  function move(price,iv,days){
    const im=Q.calcImpliedMove(price,iv,days);
    return '±'+fmt(im.points)+' ('+fmt(im.pct)+'%)';
  }
  const visuals=window.DLQVisuals;
  function pressure(){
    if(!equities||!vol||!macro||!cross){
      for(const id of ['press-strip','press']) set(id,'Niepełne dane o presji przepływów.');
      return;
    }
    const {risk,pivots,gamma:g,squeeze}=Q.forcedFlow(equities,vol,macro,cross);
    const count=status=>pivots.filter(p=>p.status===status).length;
    const bias=risk[0].status===risk[1].status?risk[0].status:'RÓŻNE REŻIMY';
    const tone=status=>/BUY|WZROST|OBFITA/.test(status)?'dlq-up':/SELL|SPADK|ZACISK/.test(status)?
      'dlq-dn':/AKCELERACJA/.test(status)?'dlq-tension':'';
    for(const id of ['press-strip','press']){
      $(id).replaceChildren();
      for(const [name,status] of [['Vol-Control',bias],
        ['CTA · wzrost / pivot / spadek',['TREND WZROSTOWY','STREFA PIVOT','PRESJA SPADKOWA'].map(count).join(' / ')],
        ['OPEX / Gamma-Feel',g.status],['Kredyt i płynność',squeeze]]){
        el(el($(id),'div',name),'b',status).className=tone(status);
      }
    }
    const t=table('vol-targets',['Rynek','RV20','10%','12%','15%','Presja']);
    for(const r of risk){
      const row=el(t,'tr','');
      for(const v of [r.key,fmt(r.rv)+'%',...r.targets.map(x=>finite(x)?fmt(x)+'x':'brak')]) el(row,'td',v);
      el(row,'td',r.status).className=tone(r.status);
    }
    $('pivots').replaceChildren();
    for(const p of pivots){
      const row=el($('pivots'),'div','');row.className='dlq-pivot';
      el(el(row,'b',p.key+' · z '+signed(p.z)),'span',p.status).className=tone(p.status);
      const bar=el(el(row,'div',''),'i',''), width=Math.min(50,Math.abs(p.z)*50/3);
      bar.style.left=(p.z<0?50-width:50)+'%';bar.style.width=width+'%';
      bar.className=p.z>=0?'dlq-up':'dlq-dn';
      el(row,'small','MA20 '+signed(p.ma20)+'% · MA60 '+signed(p.ma60)+'% · DD60 '+signed(p.dd)+'%');
    }
    const days=x=>x===null?'brak terminu':x+' dni';
    metrics('gamma',[['VIX9D / VIX',fmt(g.ratio,3)],['VVIX / SKEW',fmt(g.vvix)+' / '+fmt(g.skew)],
      ['Monthly OPEX / Quad Witching',days(g.opex)+' / '+days(g.quad)]]);
    metrics('squeeze',[['HY OAS',fmt(macro.credit_stress.hy_oas_bp)+' pb · z '+signed(macro.credit_stress.hy_oas_z20d)],
      ['SOFR - IORB',signed(macro.sofr_iorb)+' pb'],['Net Fed Liquidity 4W','z '+signed(macro.z4w)]]);
  }
  function visualData(){
    pressure();
    if(vol){
      const model=visuals.surface(vol.indices);
      const t=table('grid-iv',['IV %',...model.days.map(n=>n+'D')]);
      model.strikes.forEach((v,i)=>{
        const row=el(t,'tr','');
        el(row,'td',v===100?'ATM 100%':v+'%'+(i===0?' Put':i===5?' Call':''));
        for(const strip of model.grid) el(row,'td',fmt(strip[i],1));
      });
      for(const mini of [true,false]){
        visuals.terrain(model,mini);
        set(mini?'iv-mini':'iv',(model.inverted?'Inwersja · ':'')+'ATM 9D '+fmt(model.grid[0][3])+
          '% · 30D '+fmt(model.grid[1][3])+'% · SKEW '+fmt(vol.indices.SKEW.close));
      }
    }else for(const id of ['iv','iv-mini']) set(id,'Brak danych opcyjnych.');
    if(equities&&macro&&cross){
      const model=Q.capitalFlow(equities,macro,cross);
      for(const mini of [true,false]) visuals.flow(model,mini);
      set('flow-z','Złoto / miedź z '+signed(model.goldZ)+' · HY z '+signed(macro.credit_stress.hy_oas_z20d));
    }else for(const id of ['flow-summary','flow-lead']) set(id,'Niepełne dane do mapy przepływów.');
  }
  function command(){
    if(!data) return;
    matrix();wire(true);
    const v=data.vol_strip, p=data.macro_pulse;
    curve('strip',['VIX9D','VIX','VIX3M'],[v.VIX9D,v.VIX,v.VIX3M],'');
    metrics('vol-extra',['VXN','VVIX','SKEW'].map(k=>[k,fmt(v[k])]));
    metrics('daily',['NDX','SPX'].map(k=>[k+' · Implied Move 1D (pkt)',move(data.benchmarks[k].close,k==='NDX'?v.VXN:v.VIX,1)]));
    const tenors=['3M','2Y','5Y','10Y','30Y'];
    curve('yields',tenors,tenors.map(k=>data.levels.UST[k]));
    cells('pulse',[['CPI r/r',fmt(p.cpi_yoy_pct.value)+'%'],['Core PCE',fmt(p.core_pce_yoy_pct.value)+'%'],
      ['Bezrobocie',fmt(p.unrate_pct.value)+'%'],['HY OAS',fmt(data.hy_oas_bp,0)+' pb','Net Fed '+fmt(data.net_liquidity,0)+' mld']]);
  }
  const volIds=['vix9d','vix','vix3m','vxn'];
  function options(){
    try{
      const values=volIds.map(num);
      const prev=Q.classifyVolRegime(Object.fromEntries(volIds.map(k=>[k,num(k)])));
      curve('vol',['VIX9D','VIX','VIX3M'],values.slice(0,3),'');
      set('regime',(manual?'Scenariusz':'Rynek')+' · '+prev.state+' · '+fmt(prev.StressScore,0)+'/100 · VXN '+fmt(values[3]));
      $('transfer').disabled=!data;
      if(!data) return;
      const [short,spot,long,nasdaq]=values;
      metrics('structure',[['VIX9D / VIX',fmt(short/spot,3)],['VIX / VIX3M',fmt(spot/long,3)],
        ['Contango 3M',signed(100*(long/spot-1))+'%'],['VXN minus VIX',signed(nasdaq-spot)+' pkt'],
        ['VVIX / SKEW',fmt(data.vol_strip.VVIX)+' / '+fmt(data.vol_strip.SKEW),'Odczyt rynkowy']]);
      const t=table('moves',['Rynek','1D','1W','1M']);
      for(const [i,name] of ['NDX','SPX','QQQ','SPY'].entries()){
        const row=el(t,'tr',''), spot=i<2?data.benchmarks[name].close:num(name.toLowerCase());
        el(row,'td',name);
        for(const days of [1,5,21]) el(row,'td',spot>0?move(spot,values[i%2?1:3],days):'Sprawdź kurs');
      }
      if(equities) metrics('vrp',['NDX','SPX'].map((k,i)=>['VRP '+k,signed(Q.calcVrp(values[i?1:3],equities.indices[k].rv20d))+' pp','IV minus RV20']));
    }catch{
      set('regime','Wpisz cztery liczby od 0,01 do 300.');
      $('transfer').disabled=true;
      for(const id of ['vol','moves','vrp','structure']) $(id).replaceChildren();
    }
  }
  function markets(){
    options();blocks();
    if(!data) return;
    metrics('realized',['BTC','ETH'].map(k=>[k,[7,30,90].map(t=>fmt(data.crypto[k]['RV'+t+'D'],1)+'%').join(' / '),'7 / 30 / 90 dni'])
      .concat(Object.entries(data.rate_rv_bp).map(([k,v])=>[k,fmt(v)+' pb'])));
    metrics('auctions',data.auctions.map(a=>[a.term+' · '+a.auction_date,
      finite(a.high_yield)?fmt(a.high_yield)+'% · '+fmt(a.bid_to_cover_ratio)+'× · '+fmt(a.total_accepted/1e9)+' mld':'plan',
      'Rentowność, popyt / podaż, przyjęte USD']));
    if(!cross) return;
    prices('fx-table',cross.fx_pairs);prices('commodities',cross.commodities);
    metrics('ratios',[['Gold / Copper',fmt(cross.gold_copper_ratio)],['Gold / Silver',fmt(cross.gold_silver_ratio)],
      ['Copper / Gold · Z20',fmt(cross.copper_gold_z20d)]]);
    const g=svg('fx',266), scale=(g.w-110)/2/Math.max(1,...Object.values(cross.strength).map(Math.abs)), mid=g.w/2;
    g.line(mid,0,mid,258);
    Object.entries(cross.strength).sort((a,b)=>b[1]-a[1]).forEach(([k,v],i)=>{
      const y=10+i*28;
      g.label(0,y+11,k,'start'); g.label(g.w,y+11,fmt(v),'end');
      g.rect(mid+Math.min(0,v*scale),y,Math.abs(v*scale),12,v>=0?'var(--acc)':'var(--acc-out)');
    });
  }
  function geo(){
    wire();
    if(news){
      const r=news.risk_summary;
      set('risk-score',fmt(r.headline_risk_score,1)+'/100 · '+r.risk_band+' · RSS '+r.feeds_ok+'/7');
      $('temperature').value=r.headline_risk_score;
      metrics('zones',Object.entries(r.geo_zones));
      metrics('counts',Object.entries(r.topic_counts));
    }
    if(!macro) return;
    const c=macro.credit_stress;
    const rows=[
      ['CPI r/r','cpi_yoy_pct','Zmiana cen koszyka konsumenta przez rok.'],
      ['Core CPI','core_cpi_yoy_pct','CPI bez cen żywności i energii, rok do roku.'],
      ['Core PCE','core_pce_yoy_pct','Roczna zmiana bazowego indeksu cen wydatków gospodarstw.'],
      ['NFP','nfp_change_k','Miesięczna zmiana liczby etatów poza rolnictwem.'],
      ['Bezrobocie','unrate_pct','Udział osób bez pracy wśród aktywnych zawodowo.'],
      ['PKB','real_gdp_qoq_saar_pct','Realna zmiana kwartalna w tempie rocznym po korekcie sezonowej.'],
      ['Fed Funds','fedfunds_pct','Średnia efektywna stopa funduszy federalnych w miesiącu.'],
      ['HY OAS','BAMLH0A0HYM2','Premia kredytowa obligacji wysokodochodowych po korekcie o opcje.'],
      ['STLFSI4','STLFSI4','Dodatni indeks oznacza stres powyżej historycznej średniej.']
    ];
    cells('scorecard',rows.map(([label,k,detail],i)=>{
      const p=macro.macro_pulse[k], f=health[p?.source||k];
      const stamp=p?.as_of||f?.as_of, frequency=p?.frequency||(i===7?'DAILY':'WEEKLY');
      const status=f?.seed?'BAZA':f?.stale||age(stamp,24*(p?.ttl_days|| (i===7?4:10)))==='STALE'?'STALE':f?.carried_forward?'KOPIA':'OK';
      return [label,fmt(p?.value??(i===7?c.hy_oas_bp:c.stlfsi4))+(i===3?' tys.':i===7?' pb':i===8?'':'%'),
        detail,[frequency,stamp,status].join(' · ')];
    }));
    const history=macro.liquidity_history;
    if(history.length){
      const g=svg('liquidity',156), vals=history.map(row=>row[1]), lo=Math.min(...vals), hi=Math.max(...vals);
      const points=vals.map((v,i)=>[4+(g.w-8)*i/Math.max(1,vals.length-1),119-87*(v-lo)/(hi-lo||1)]);
      for(const y of [32,75,119]) g.line(0,y,g.w,y);
      node(g.s,'polyline',{points:points.join(' '),fill:'none',stroke:'var(--teal)','stroke-width':2});
      g.label(0,15,fmt(lo,0)+' do '+fmt(hi,0)+' mld USD','start');
      g.label(0,148,history[0][0],'start');g.label(g.w,148,history.at(-1)[0],'end');
    }
    const l=data.levels;
    metrics('liquid',[['Net Fed Liquidity',fmt(data.net_liquidity)+' mld USD','H.4.1 minus WTREGEN i ostatnie ON RRP'],
      ['Z-score '+data.z_basis+' 4 / 13 tyg.',fmt(data.z4w)+' / '+fmt(data.z13w),'Środowe poziomy'],
      ['2s10s / 3m10y',fmt(data['2s10s'])+' / '+fmt(data['3m10y'])+' pb','T+0'],
      ['TIPS 10Y',fmt(l.TIPS['10Y'])+'%'],['Breakeven 10Y',fmt(data.breakeven10)+'%','T+0'],
      ['SOFR / EFFR',fmt(l.SOFR)+' / '+fmt(l.EFFR)+'%','T+1'],
      ['SOFR minus IORB',fmt(data.sofr_iorb)+' pb','IORB z '+health.IORB?.as_of],
      ['TGA / ON RRP',fmt(l.TGA/1000)+' / '+fmt(l.RRP)+' mld USD','Dzienne T+1 / T+0'],
      ['STLFSI4',fmt(l.STLFSI4,4),'Tygodniowe · '+health.STLFSI4?.as_of]]);
  }
  function heat(matrix){
    const a=matrix[$('clean').value], {ctx,w,h,label}=canvas('heat');
    const side=(w-64)/a.length;
    ctx.font=(side<34?10:12)+'px '+css('font-mono');
    cross.labels.forEach((s,i)=>{
      const center=60+(i+.5)*side;
      ctx.save();ctx.translate(center,53);ctx.rotate(-Math.PI/2);label(0,4,s);ctx.restore(); label(0,center+4,s);
      a[i].forEach((v,j)=>{
        if(!finite(v)) return;
        ctx.fillStyle=css(v>=0?'acc':'acc-out');
        ctx.globalAlpha=.09+Math.abs(v)*.84;
        ctx.fillRect(60+j*side,60+i*side,side-1,side-1);
        ctx.globalAlpha=1;
      });
    });
    if(hover){
      const [x,y]=hover.map(v=>Math.max(0,Math.min(a.length-1,Math.floor((v*w-60)/side))));
      ctx.strokeStyle=css('ink');
      ctx.strokeRect(60+x*side,60,side,h-64);ctx.strokeRect(60,60+y*side,w-64,side);
      set('pair',cross.labels[x]+' / '+cross.labels[y]+' · '+fmt(a[y][x],3));
    }
  }
  function algebra(){
    if(!cross) return;
    const m=cross[$('window').value], a=m[$('clean').value];
    visuals.clusters(cross.labels,m);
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
      ['Próg λ-',fmt(m.lambda_minus)],['Próg λ+ (linia przerywana)',fmt(m.lambda_plus)],['AR1 / AR2',pct(m.AR1)+' / '+pct(m.AR2)],['N_eff',fmt(m.N_eff)]]);
    metrics('loadings',cross.labels.map((k,i)=>[k,'PC1 '+signed(m.pc1_loadings[i])+'   /   PC2 '+signed(m.pc2_loadings[i])]));
  }
  function instrument(transfer=false){
    if(!data) return;
    const name=$('instrument').value;
    const [benchmark,source,multiple]={MNQ:['NDX','VXN',2],NQ:['NDX','VXN',20],MES:['SPX','VIX',5],
      ES:['SPX','VIX',50],BTC:['BTC','RV30D',1]}[name];
    const btc=name==='BTC', spot=btc?data.crypto.BTC.close:data.benchmarks[benchmark].close;
    const iv=btc?data.crypto.BTC.RV30D:transfer?num(source.toLowerCase()):data.vol_strip[source];
    const sigma=Q.calcImpliedMove(spot,iv,1,btc?365:252).points*multiple;
    $('sigma').max=Math.max(20000,Math.ceil(sigma));
    $('sigma').value=Math.round(sigma);
    set('basis',benchmark+' '+fmt(spot)+' · '+source+' '+fmt(iv)+'% · '+multiple+' USD/pkt · sigma bazowa '+fmt(sigma,0)+' USD'+
      (transfer?' · z Options Desk':'')+(btc?' · dzień BTC przeskalowany na sesję USA':''));
  }
  function physics(){
    const L=num('sl')-num('cost'), sigma=num('sigma'), drift=num('drift');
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
    set('survival',result+' · dwie bariery '+pct(double[100]));
    graph('surv',[single,double],'0 min',duration+' min');
    graph('ushape',[shape],'9:30 ET','16:00 ET',1.8);
    const now=new Date(), ny=Q.localParts(now,'America/New_York');
    const when=new Date(+now+(570+start-ny.minutes)*60000);
    set('profile','Start '+Q.localParts(when,'America/New_York').hour+':'+Q.localParts(when,'America/New_York').minute+
      ' ET · '+pl(when)+' PL · wariancja U · sigma '+fmt(sigma)+' USD');
    const hit=Q.pHitTpBeforeSl(1.5*num('sl'),num('sl'),num('cost'),drift,sigma);
    set('hit','TP 1,5R przed SL bez limitu czasu przy stałej zmienności: '+pct(hit));
    metrics('buffer',[['Udział SL w buforze',pct(num('sl')/num('dd'))],['Pełne bariery w buforze',Math.floor(num('dd')/num('sl'))],
      ['Bufor / sigma dnia',fmt(num('dd')/sigma)+'×']]);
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
      if(mode!==4) return;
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
    if(mode===1) markets();
    if(mode===2) geo();
    if(mode===3) algebra();
    if(mode===4){ physics(); if(!fake) generate(); else candles(); }
    if(mode===5){ if(!$('pairs').value && !calibration) example(true); else reliability(); dsr(); monte(); }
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
      tabs[mode].parentElement.scrollLeft=tabs[mode].offsetLeft-tabs[mode].parentElement.offsetLeft;
    }
    render();
  }
  for(const n of all('[data-view],[data-go]')) n.onclick=()=>{
    show(names.indexOf(n.dataset.view||n.dataset.go));
    if(n.dataset.focus) document.getElementById(n.dataset.focus).scrollIntoView({block:'start'});
  };
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||
       (e.key!=='Escape' && e.target && typeof e.target.matches === 'function' && e.target.matches('input,textarea,select,[contenteditable]'))||
       document.getElementById('cmd-palette')?.hidden===false) return;
    if(/^[0-5]$/.test(e.key)||e.key==='Escape') show(e.key==='Escape'?0:+e.key);
  });
  const put=(values,custom=true)=>{
    manual=custom;
    volIds.forEach((k,i)=>{$(k).value=values[i];});
    options();
  };
  if(volIds.every(k=>query.has(k))) put(volIds.map(k=>Number(query.get(k))));
  for(const n of all('[data-preset]')) n.onclick=()=>put(n.dataset.preset.split(','));
  for(const k of volIds) $(k).oninput=()=>{manual=true;options();};
  $('qqq').oninput=$('spy').oninput=options;
  $('reset').onclick=()=>{if(marketVol) put(volIds.map(k=>marketVol[k]),false);};
  $('instrument').onchange=()=>{instrument();physics();};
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
  $('transfer').onclick=()=>{$('instrument').value='MNQ';instrument(true);show(4);};
  $('heat').onpointermove=e=>{
    const b=$('heat').getBoundingClientRect();
    hover=[(e.clientX-b.left)/b.width,(e.clientY-b.top)/b.height];
    if(cross) heat(cross[$('window').value]);
  };
  $('clean').onchange=algebra;
  $('window').onchange=$('cluster-window').onchange=e=>{
    $('window').value=$('cluster-window').value=e.target.value;
    algebra();
  };
  for(const n of all('input[type=range]')){
    const k=n.id.slice(4), v=Number(query.get(k));
    if(finite(v)&&query.has(k)&&v>=+n.min&&v<=+n.max) n.value=v;
    n.oninput=()=>physics();
  }
  $('fake-run').onclick=animateFake;
  $('strategy').onchange=generate;
  $('good').onclick=()=>example(true);$('bad').onclick=()=>example(false);$('cal-run').onclick=reliability;
  $('mc-run').onclick=()=>{mcSeed++;monte();};
  for(const n of panels[5].querySelectorAll('input')) n.oninput=()=>{dsr();monte();};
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
    if($('BTC')) set('BTC',fmt(quotes.BTC?.price??data?.crypto.BTC.close));
    const lag=Math.max(...coins.map(k=>Date.now()-(quotes[k]?.at||0)));
    const state=feed==='Snapshot'?(!doc||coins.some(k=>doc.source_status[k].stale)?'STALE':age(data.crypto.BTC.as_of,36)):
      lag>90000?'STALE':lag>45000?'AGING':'FRESH';
    set('feed','BTC · '+feed+(state==='FRESH'?'':' · '+state));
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
      else timer=setTimeout(()=>connect(),300000);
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
    const warsaw=Q.localParts(now,'Europe/Warsaw');
    set('time',now.toISOString().slice(11,19)+' UTC / '+warsaw.hour+':'+warsaw.minute+' PL');
    if(lastMinute!==now.getUTCMinutes()){
      lastMinute=now.getUTCMinutes();economic();stamps();
      if(vol) pressure();
      $('active').replaceChildren();
      Q.sessionStatus(now).slice(0,3).forEach((p,i)=>{
        el($('active'),'b',clockNames[i]).className=p.open?'dlq-up':'';
      });
    }
    ticker();
  }
  async function load(url){
    const response=await fetch(url,{cache:'no-cache',signal:AbortSignal.timeout(10000)});
    if(!response.ok) throw Error();
    const json=await response.json();
    if(json.schema_version!==2||!json.data) throw Error();
    return json;
  }
  const keys=['equities','vol','macro','cross','news','calendar','health'];
  let loading=false, checked=0, complete=false;
  async function refresh(){
    if(loading||document.hidden) return;
    loading=true;checked=Date.now();
    const files=$('app').dataset;
    try{
      const next=await load(files.src);
      if(complete&&doc.generated_at_utc===next.generated_at_utc) return;
      const results=await Promise.allSettled(keys.map(k=>load(files[k])));
      if(results.some(r=>r.value&&r.value.generated_at_utc!==next.generated_at_utc))
        throw Error('Niespójne daty danych');
      if(doc&&results.some(r=>!r.value)) throw Error('Niepełny zestaw');
      const first=!doc;
      doc=next;data=doc.data;events=data.events;
      health=doc.source_status;
      marketVol=Object.fromEntries(volIds.map(k=>[k,data.vol_strip[k.toUpperCase()]]));
      if(first){
        $('qqq').value=(data.benchmarks.NDX.close/41).toFixed(2);
        $('spy').value=(data.benchmarks.SPX.close/10).toFixed(2);
        if(!manual) put(volIds.map(k=>marketVol[k]),false);
        if(['MNQ','NQ','MES','ES','BTC'].includes(query.get('instrument'))) $('instrument').value=query.get('instrument');
        if(!(Number(query.get('sigma'))>=1&&Number(query.get('sigma'))<=Number($('sigma').max))) instrument();
        else set('basis','Sigma z parametrów odprawy · USD');
      }
      set('credits',doc.attribution.join(' '));
      tape();ticker();
      const [eq,vo,ma,cr,ne,cal,h]=results.map(r=>r.value);
      equities=eq?.data;vol=vo?.data;macro=ma?.data;cross=cr?.data;news=ne?.data;
      if(vol&&!manual){
        marketVol=Object.fromEntries(volIds.map(k=>[k,vol.indices[k.toUpperCase()].close]));
        put(volIds.map(k=>marketVol[k]),false);
      }
      if(!cross) set('pair','Macierz niedostępna. Odśwież stronę.');
      if(cal) events=cal.data.events;
      health=h?.source_status||Object.assign({},health,...results.map(r=>r.value?.source_status));
      const q=(h||doc).data_quality, missing=keys.filter((k,i)=>!results[i].value);
      set('quality',(q.seed_sources.length?'Dane przykładowe '+q.seed_sources.length:'Źródła publiczne')+' · STALE '+q.stale_sources.length+
        ' · '+pl(doc.generated_at_utc)+' PL'+(missing.length?' · Brak: '+missing.join(', '):''));
      metrics('health',Object.entries(health).map(([k,v])=>[k,v.as_of+' · '+v.venue+' · '+v.status,
        v.seed?'Dane przykładowe':v.carried_forward?'Poprzedni odczyt':v.stale?'STALE':'OK']));
      if(news&&$('topic').options.length===1){
        for(const k of Object.keys(news.risk_summary.topic_counts)) el($('topic'),'option',k).value=k;
        for(const k of Object.keys(ne.source_status)) el($('source'),'option',k).value=k;
      }
      economic();render();visualData();
      complete=!missing.length;
    }catch{
      complete=false;
      set('quality',doc?'Nie udało się odświeżyć · dane z '+pl(doc.generated_at_utc):
        'Dane niedostępne. Odśwież stronę. Symulacje działają lokalnie.');
    }finally{
      loading=false;
    }
  }
  const view=query.get('view');
  show(names.indexOf(view==='radar'?'markets':view),false);
  tick();setInterval(tick,1000);
  setInterval(refresh,900000);
  document.addEventListener('visibilitychange',()=>{if(Date.now()-checked>=900000) refresh();});
  refresh();connect();
})();
