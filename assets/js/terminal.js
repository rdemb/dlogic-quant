/* Quant Terminal V4: łączy dane, liczy odpowiedzi i steruje widokami. Brak danych jest pokazany jako brak. */
(() => {
  'use strict';
  const Q=window.DLQ, T=window.DLQT, V=window.DLQVisuals, {fmt}=V, $=id=>document.getElementById('dlq-'+id);
  const all=selector=>Array.from($('app').querySelectorAll(selector));
  const finite=Number.isFinite, sum=a=>a.reduce((x,y)=>x+y,0), mean=a=>sum(a)/a.length;
  const set=(id,value)=>{$(id).textContent=value;};
  const num=id=>Number($(id).value);
  const pct=(n,d=1)=>finite(n)?fmt(n*100,d)+'%':'brak';
  const signed=(x,d=2)=>finite(x)?(Math.abs(x)>=.5*10**-d&&x>0?'+':'')+fmt(x,d):'brak';
  const el=(parent,tag,value='',cls='')=>{
    const node=document.createElement(tag);
    node.textContent=value;
    if(cls) node.className=cls;
    parent.append(node);
    return node;
  };
  function node(parent,tag,attrs,text){
    const n=document.createElementNS('http://www.w3.org/2000/svg',tag);
    for(const [k,v] of Object.entries(attrs)) n.setAttribute(k,v);
    if(text!==undefined) n.textContent=text;
    parent.append(n);
    return n;
  }
  function metrics(id,rows){
    $(id).replaceChildren();
    for(const [name,value,detail] of rows){
      const row=el($(id),'div','','dlq-metric'), label=el(row,'span',name);
      if(detail) el(label,'small',detail);
      el(row,'b',value);
    }
  }
  function kpis(id,rows){
    $(id).replaceChildren();
    for(const [label,value,detail,cert] of rows){
      const cell=el($(id),'div');
      el(cell,'span',label);el(cell,'strong',value).dataset.cert=cert||'est';
      if(detail) el(cell,'small',detail);
    }
  }
  function table(target,labels,rows){
    const box=typeof target==='string'?$(target):target;
    box.replaceChildren();
    const t=el(box,'table'), head=el(t,'tr');
    for(const l of labels) el(head,'th',l).scope='col';
    for(const cells of rows){
      const tr=el(t,'tr');
      for(const c of cells){
        const td=el(tr,'td',typeof c==='object'?c.text:c,c.cls||'');
        if(c.url){td.textContent='';const a=el(td,'a',c.text);a.href=c.url;a.target='_blank';a.rel='noopener noreferrer';}
      }
    }
    return t;
  }
  const move=(v,d=2)=>({text:signed(v,d)+'%',cls:v>0?'dlq-up':v<0?'dlq-dn':''});
  function choices(id,labels,handler,start=0){
    $(id).replaceChildren();
    labels.forEach((v,i)=>{
      const b=el($(id),'button',v);
      b.setAttribute('aria-pressed',String(i===start));
      b.onclick=()=>{
        for(const t of $(id).children) t.setAttribute('aria-pressed',String(t===b));
        handler(i);
      };
    });
  }
  const when=(iso,zone)=>new Date(iso).toLocaleString('pl-PL',{timeZone:zone,day:'2-digit',month:'2-digit',hour:'2-digit',minute:'2-digit'});
  const pl=iso=>when(iso,'Europe/Warsaw'), day=iso=>iso.slice(8,10)+'.'+iso.slice(5,7);

  const query=new URLSearchParams(location.search);
  const tabs=all('[data-view]'), panels=all('section'), names=tabs.map(t=>t.dataset.view);
  // Panel z data-tile zaczyna grupę. Kolejne bez niego otwierają się razem z nim.
  const groups=panels.map(p=>Array.from(p.querySelectorAll('article')).reduce((out,a)=>{if(a.dataset.tile) out.push([a]); else out.at(-1)?.push(a);return out;},[]));
  const chosen=groups.map(()=>0), wide=groups.map(()=>false);
  let mode=0, doc, data, equities, vol, macro, cross, news, health={}, events=[], snap={sources:{},data:{}};
  let H={}, returns={}, geometry=null, desk=null, dte=45, manual=false, marketVol;

  /* ---------- Świeżość i pochodzenie ---------- */
  const lastSession=()=>T.prevSession(T.activeSession(new Date()));
  // Dopuszczalne opóźnienie w sesjach: dane dzienne 1, tygodniowe i miesięczne według rytmu publikacji.
  const SLOW={FED_PRESS:15,ECB_PRESS:15,TGA:2,BAMLH0A0HYM2:2,CURVE:2,CALIBRATION:3,FORECAST:2,CLOCK:4,GEO:3,COMPANIES:95,WALCL:8,WTREGEN:8,STLFSI4:9,NFCI:9,COT:9,Auctions:30,BLS:30,IORB:60,CPIAUCSL:50,CPILFESL:50,PCEPILFE:50,PAYEMS:50,UNRATE:50,FEDFUNDS:50,A191RL1Q225SBEA:130};
  function origin(k){
    const s=snap.sources[k];
    if(s) return {as_of:s.as_of,at:s.fetched_utc,state:s.status==='missing'?'BRAK':s.status==='carried'?'KOPIA':null};
    const h=health[k];
    if(!h||h.seed&&k!=='BLS') return {state:'BRAK'};
    return {as_of:h.as_of,at:doc?.generated_at_utc,state:h.seed||h.carried_forward?'KOPIA':null};
  }
  function freshness(k){
    const o=origin(k);
    if(!o.state&&o.as_of&&T.sessionsBetween(o.as_of.slice(0,10),lastSession())>(SLOW[k]||1)) o.state='STALE';
    return o;
  }
  function stamps(){
    for(const item of all('.dlq-stamp')){
      const list=(item.dataset.sources||'').split(' ').filter(Boolean).map(k=>({k,...freshness(k)}));
      const known=list.filter(o=>o.as_of).sort((a,b)=>a.as_of<b.as_of?-1:1)[0];
      item.textContent=[item.dataset.note,known&&'stan '+day(known.as_of),
        known?.at&&'pobrano '+when(known.at,'UTC')+' UTC'].filter(Boolean).join(' · ');
      for(const state of ['BRAK','STALE','KOPIA']){
        const keys=list.filter(o=>o.state===state).map(o=>o.k);
        if(!keys.length) continue;
        const b=el(item,'b',state==='BRAK'?'BRAK '+keys.join(', '):state);
        b.dataset.state=state;b.title=keys.join(', ');
      }
    }
  }

  /* ---------- Wspólna historia: migawka terminala, a gdy jej brak, prawdziwe odczyty witryny ---------- */
  const KIND={TLT:'rate',HYG:'rate',LQD:'rate',GOLD:'real',SILVER:'real',WTI:'real',BRENT:'real',NATGAS:'real',COPPER:'real',BTC:'real',ETH:'real',
    DXY:'fx',EURUSD:'fx',USDJPY:'fx',GBPUSD:'fx',USDCHF:'fx',AUDUSD:'fx',USDCAD:'fx',USDPLN:'fx',EURPLN:'fx'};
  const VOLS=['VIX9D','VIX','VIX3M','VXN','VVIX','SKEW'];
  const LEADERS=['NVDA','AAPL','MSFT','AMZN','META','GOOGL','TSLA'];
  const LABEL={GOLD:'Złoto',SILVER:'Srebro',WTI:'Ropa WTI',BRENT:'Ropa Brent',NATGAS:'Gaz',COPPER:'Miedź',N225:'Nikkei 225',RUT:'Russell 2000'};
  function history(){
    H={};
    const put=(k,rows)=>{
      rows=rows.filter(r=>finite(r[1]));
      if(rows.length&&!health[k]?.seed) H[k]=rows;
    };
    for(const pack of [equities?.history,cross?.history,vol?.history]) if(pack)
      for(const k in pack) if(k!=='dates') put(k,pack.dates.map((d,i)=>[d,pack[k][i]]));
    for(const k of ['TLT','HYG','LQD']) put(k,macro?.sources[k]?.history||[]);
    for(const k of ['BTC','ETH']) put(k,cross?.sources[k]?.history||[]);
    const u=snap.data.UNIVERSE;
    if(u) for(const k in u.series){
      const rows=u.dates.map((d,i)=>[d,u.series[k][i]]).filter(r=>finite(r[1]));
      // Dłuższa historia z migawki i świeższe dni z witryny składają się w jedną serię.
      if(rows.length) H[k]=[...new Map([...rows,...(H[k]||[]).filter(r=>r[0]>rows.at(-1)[0])])];
    }
    const keys=Object.keys(H).filter(k=>!VOLS.includes(k)&&H[k].length>40);
    const dates=[...new Set(keys.flatMap(k=>H[k].map(r=>r[0])))].sort(), series={};
    for(const k of keys){const m=new Map(H[k]);series[k]=dates.map(d=>m.get(d)??null);}
    returns={keys,rows:[],days:[]};
    if(keys.length>10) Object.assign(returns,T.alignedReturns(dates,series));
    geometry=null;
  }
  const column=k=>{const j=returns.keys?.indexOf(k)??-1;return j<0?null:returns.rows.map(r=>r[j]);};
  const basket=keys=>{const c=keys.map(column);return c.every(Boolean)?c[0].map((_,i)=>mean(c.map(x=>x[i]))):null;};
  const last=k=>H[k]?.at(-1)[1];
  const cal=()=>snap.data.CALIBRATION, since=()=>cal()?'od 2009':'z ostatniego roku';
  // Percentyl wobec kwantyli z długiej historii, a gdy ich brak, wobec tego, co jest w pamięci.
  function place(k,x,fallback){
    const q=cal()?.ranks[k];
    if(!finite(x)) return NaN;
    if(!q) return fallback?.length>20?100*T.percentile(fallback,x):NaN;
    const i=q.findIndex(v=>v>x);
    return i<0?100:i===0?0:100*(i-1+(x-q[i-1])/(q[i]-q[i-1]))/(q.length-1);
  }
  const change=(k,n)=>H[k]?.length>n?100*(last(k)/H[k].at(-1-n)[1]-1):NaN;
  const spot=()=>{
    const s=snap.data.SPOT, h=H.NDX?.at(-1);
    return s&&(!h||s.as_of>=h[0])?{day:s.as_of,value:s.value}:h?{day:h[0],value:h[1]}:null;
  };
  const vxn=()=>snap.data.VXN&&(!H.VXN||snap.data.VXN.as_of>=H.VXN.at(-1)[0])?snap.data.VXN.value:last('VXN');
  // Rozkład przyszłej ceny: zmierzony przez silnik, a bez niego wzór Gaussa ze zmiennością VXN.
  const engine=()=>snap.data.FORECAST;
  let prior=null;
  const gauss=()=>vxn()?T.law(null,vxn()/100):null;
  const law=()=>prior??=engine()?T.law(engine()):gauss();
  // Typowy ruch następnej sesji jako ułamek ceny.
  const daily=()=>engine()?.h[1].size??vxn()/100/Math.sqrt(252);
  function realized(x,n=20){
    return x.slice(n-1).map((_,i)=>100*Math.sqrt(252*mean(x.slice(i,i+n).map(v=>v*v))));
  }

  /* ---------- Pięć odpowiedzi ---------- */
  function paired(a,b,f){
    const m=new Map(H[b]||[]);
    return (H[a]||[]).filter(r=>m.has(r[0])).map(r=>f(r[1],m.get(r[0])));
  }
  const rank=x=>x?.length>20?100*T.percentile(x,x.at(-1)):NaN;
  const known=a=>a.filter(finite);
  function gauge(parent,marks){
    parent.replaceChildren();
    const s=node(parent,'svg',{viewBox:'0 0 200 26',role:'img','aria-label':marks.map(m=>m.name+' percentyl '+fmt(m.p,0)).join(', ')});
    node(s,'rect',{x:4+192*.33,y:8,width:192*.34,height:10,fill:'var(--recessed)'});
    node(s,'line',{x1:4,x2:196,y1:13,y2:13,stroke:'var(--line-strong)'});
    for(const m of marks) if(finite(m.p)){
      const c=node(s,'circle',{cx:4+1.92*m.p,cy:13,r:5,fill:m.p>=90?'var(--warn)':'var(--ink)',stroke:'var(--surface)','stroke-width':2});
      node(c,'title',{},m.name+': percentyl '+fmt(m.p,0));
    }
  }
  function answers(){
    const ndx=column('NDX'), out={};
    // Kondycja: napięcie, szerokość i liczba niezależnych rynków.
    const rv=ndx?realized(ndx):[], ratio=paired('VIX','VIX3M',(a,b)=>a/b);
    const stress=[['VIX',place('VIX',last('VIX'),H.VIX?.map(r=>r[1]))],['VIX/VIX3M',place('TERM',ratio.at(-1),ratio)],['zmienność NDX',place('RV20',rv.at(-1),rv)]];
    const s=mean(known(stress.map(x=>x[1]))), sectors=returns.keys?.filter(k=>/^XL/.test(k))||[];
    const above=sectors.filter(k=>last(k)>mean(H[k].slice(-20).map(r=>r[1]))).length, wide=above/sectors.length;
    const state=geometry?.at(-1);
    out.health={word:finite(s)?(s<33?'Spokój':s<67?'Norma':'Napięcie')+(sectors.length?', '+(wide>=.6?'szeroki':wide<=.4?'wąski':'mieszany')+' rynek':''):'Brak danych',
      note:'Percentyle '+since()+': '+stress.filter(x=>finite(x[1])).map(([n,p])=>n+' '+fmt(p,0)).join(', ')+'. Sektory nad średnią 20 sesji: '+above+' z '+sectors.length+'.',
      draw:n=>gauge(n,stress.map(([name,p])=>({name,p}))),stress:s,above,count:sectors.length};
    // Pieniądz: rotacja cykliczne kontra defensywne oraz dwa skrajne koszyki.
    const spread=basket(['XLY','XLI','XLF','XLB']), safe=basket(['XLP','XLU','XLV']), flow=money();
    const z=spread&&safe?T.strength(spread.map((v,i)=>v-safe[i])):NaN;
    const board=funds();
    out.money={word:!finite(z)?'Brak danych':z>=1?'Do cyklicznych':z<=-1?'Do defensywnych':'Bez wyraźnej rotacji',
      note:(flow.length?'W cenach najmocniej '+flow[0].name+' ('+signed(flow[0].now,1)+'σ), najsłabiej '+flow.at(-1).name+' ('+signed(flow.at(-1).now,1)+'σ). ':'')+
        (board.length?'Fundusze dokupiły: '+board[0].name+', oddały: '+board.at(-1).name+'.':''),
      z,draw:n=>scale(n,z,'cykliczne minus defensywne')};
    // Przymus: znak modelowej gammy i kalendarz wymuszonych przepływów.
    const from=T.activeSession(new Date()), days=[from];
    while(days.length<25) days.push(T.nextSession(days.at(-1)));
    const plan=anchors(from), due=days.slice(0,5).map(d=>Object.values(plan).filter(l=>l.includes(d)).length), total=sum(due);
    const busy=due.indexOf(Math.max(...due)), who=Object.entries(plan).filter(([,l])=>l.includes(days[busy])).map(x=>x[0]);
    out.force={word:desk?(desk.net>=0?'Gamma tłumi ruch':'Gamma wzmacnia ruch'):forced(total),
      note:(desk?'NetGEX '+usd(desk.net)+' na 1%, w modelu. ':'Gamma: brak danych OCC. ')+
        (total?(desk?forced(total)+' w 5 sesji, najwięcej ':'Najwięcej ')+day(days[busy])+' ('+who.join(', ')+').':'Kalendarz przepływów milczy przez 5 sesji.'),
      draw:n=>bars(n,due,days),days,plan,est:!!desk};
    // Prawdopodobieństwo: gdzie za 5 sesji leży środkowe 68 na 100 przyszłości.
    const p=spot(), L=law(), e=engine()?.h[5];
    if(p&&L){
      const [lo,hi]=[-1,1].map(z=>p.value*Math.exp(L.map(5,z))), big=L.below(1,Math.log(.98))+1-L.below(1,Math.log(1.02));
      out.odds={word:fmt(lo,0)+' do '+fmt(hi,0),lo,hi,est:true,draw:n=>bell(n,L),
        note:'Tu za 5 sesji leży 68 na 100 przyszłości. '+(e?'Od '+e.since.slice(0,4)+' roku takie zakresy trafiały w '+pct(e.one,0)+', a z samego VXN w '+pct(e.plain,0)+'. ':'To sam wzór z VXN, bez sprawdzenia. ')+
          'Dzień z ruchem ponad 2%: 1 na '+fmt(1/big,0)+'.'};
    }else out.odds={word:'Brak danych',note:'',draw:()=>{}};
    // Sentyment: ile kosztuje ochrona.
    const now=vxn(), premium=rv.length&&now?now-rv.at(-1):NaN;
    const fear=[['VVIX',place('VVIX',last('VVIX'),H.VVIX?.map(r=>r[1]))],['SKEW',place('SKEW',last('SKEW'),H.SKEW?.map(r=>r[1]))],['premia VXN',place('PREMIUM',premium)]];
    const f=mean(known(fear.map(x=>x[1])));
    const tail=fear[1][1], calm=mean(known([fear[0][1],fear[2][1]]));
    out.mood={word:tail>=80&&calm<40?'Zmienność tania, krach drogi':finite(f)?(f<33?'Ochrona tania':f<67?'Ochrona w normie':'Ochrona droga'):'Brak danych',
      note:(finite(premium)?'VXN '+fmt(now,1)+' wobec zrealizowanej '+fmt(rv.at(-1),1)+', premia '+signed(premium,1)+' pp. ':'')+'Percentyle '+since()+': '+fear.filter(x=>finite(x[1])).map(([n,p])=>n+' '+fmt(p,0)).join(', ')+'. SKEW to cena ochrony przed krachem.',
      draw:n=>gauge(n,fear.map(([name,p])=>({name,p})))};
    return out;
  }
  const forced=n=>n===1?'1 wymuszony przepływ':n+(n%10>1&&n%10<5&&(n<10||n>20)?' wymuszone przepływy':' wymuszonych przepływów');
  function scale(parent,z,label){
    parent.replaceChildren();
    const s=node(parent,'svg',{viewBox:'0 0 200 26',role:'img','aria-label':label+' '+signed(z,1)+' sigma'}), x=100+32*Math.max(-3,Math.min(3,z||0));
    node(s,'rect',{x:68,y:8,width:64,height:10,fill:'var(--recessed)'});
    node(s,'line',{x1:4,x2:196,y1:13,y2:13,stroke:'var(--line-strong)'});
    node(s,'line',{x1:100,x2:100,y1:5,y2:21,stroke:'var(--mut)'});
    if(finite(z)){node(s,'line',{x1:100,x2:x,y1:13,y2:13,stroke:'var(--ink)','stroke-width':3});node(s,'circle',{cx:x,cy:13,r:5,fill:'var(--ink)'});}
  }
  function bars(parent,counts,days){
    parent.replaceChildren();
    const s=node(parent,'svg',{viewBox:'0 0 200 26',role:'img','aria-label':counts.map((n,i)=>day(days[i])+': '+n).join(', ')});
    counts.forEach((n,i)=>{
      node(s,'line',{x1:4+i*39,x2:36+i*39,y1:23,y2:23,stroke:'var(--line-strong)'});
      for(let k=0;k<n;k++) node(s,'rect',{x:4+i*39,y:18-6*k,width:32,height:4,fill:'var(--ink)'});
    });
  }
  // Kształt prognozy na 5 sesji, a nie symboliczny dzwon.
  function bell(parent,L){
    parent.replaceChildren();
    const s=node(parent,'svg',{viewBox:'0 0 200 26','aria-hidden':'true'}), [lo,hi]=[-1,1].map(z=>L.map(5,z)), unit=(hi-lo)/2;
    const mass=z=>L.below(5,(z+.4)*unit)-L.below(5,(z-.4)*unit), top=mass(0);
    const run=(a,b)=>Array.from({length:41},(_,i)=>{const z=a+(b-a)*i/40;return (100+31*z).toFixed(1)+','+(25-22*mass(z)/top).toFixed(1);}).join(' ');
    node(s,'polygon',{points:(100+31*lo/unit)+',25 '+run(lo/unit,hi/unit)+' '+(100+31*hi/unit)+',25',fill:'var(--est)',opacity:.45});
    node(s,'polyline',{points:run(-3.1,3.1),fill:'none',stroke:'var(--est)','stroke-width':1.5,'stroke-dasharray':'3 2'});
  }
  let A=null;
  function command(){
    if(!doc) return;
    A=answers();
    for(const b of all('[data-answer]')){
      const a=A[b.dataset.answer];
      b.children[1].textContent=a.word;b.children[1].dataset.cert=a.word==='Brak danych'?'none':a.est?'est':'fact';
      a.draw(b.children[2]);b.children[3].textContent=a.note;
    }
    say();sinceLast();clock();field();universe();score();upcoming();wire(true);
  }
  // Zdanie stanu: pomiar pisany pełnym pismem, model podkreślony kropkami.
  function say(){
    const target=$('say'), p=spot();
    target.replaceChildren();
    if(!p){target.textContent='Brak odczytu NDX. Pozostałe widoki działają na tym, co udało się pobrać.';return;}
    const next=events.find(e=>['FOMC','CPI','NFP','PCE'].includes(e.category)&&Date.parse(e.date_utc)>Date.now());
    const f=(text,cert='fact',go,focus)=>({text,cert,go,focus}), storm=snap.data.TURBULENCE, odd=storm?.as_of===p.day?storm.rows.at(-1)[1]:NaN, one=change('NDX',1);
    const parts=['NDX zamknął sesję '+day(p.day)+' na poziomie ',f(fmt(p.value,0),'fact','command','field'),
      ...(finite(one)?[' (',f(signed(one,2)+'%'),')']:[]),'. ',
      ...(finite(odd)?['To był ',f(odd<.67?'zwykły dzień':odd<.9?'niespokojny dzień':'nietypowy dzień','est','command','universe'),': '+fmt(100*odd,0)+' na 100 sesji miało spokojniejszy układ rynków'+
        (odd>=.9?', a najbardziej odstawały '+storm.top.map(k=>LABEL[k]||k).join(', '):'')+'. ']:[]),
      ...(finite(A.health.stress)?['Napięcie jest ',f(A.health.stress<33?'niskie':A.health.stress<67?'w normie':'wysokie','fact','markets','vol'),
        ', a nad swoją średnią trzyma się ',f(A.health.above+' z '+A.health.count+' sektorów','fact','markets','sectors'),'. ']:[]),
      ...(A.odds.lo?['Za 5 sesji 68 na 100 przyszłości leży między ',f(fmt(A.odds.lo,0),'est','command','field'),' a ',f(fmt(A.odds.hi,0),'est','command','field'),'. ']:[]),
      ...(desk?['Gamma w modelu ',f(desk.net>=0?'tłumi ruch':'wzmacnia ruch','est','markets','gex'),'. ']:['Gammy dealerów nie znamy: ',f('brak danych OCC','none','markets','gex'),'. ']),
      ...(next?['Najbliższa duża publikacja: ',f(next.category+' '+day(next.date_utc),'fact','macro','windows'),', '+away(next.date_utc)+'.']:[])];
    for(const x of parts){
      if(typeof x==='string'){
        // Interpunkcja zostaje przy słowie: przycisk pozwoliłby przenieść kropkę do nowej linii.
        const word=target.lastChild, mark=word?.nodeType===1?x.match(/^[.,)]*/)[0]:'';
        if(mark){const pair=el(target,'span');pair.style.whiteSpace='nowrap';pair.append(word,mark);}
        target.append(x.slice(mark.length));continue;
      }
      const b=el(target,x.go?'button':'span',x.text);
      b.dataset.cert=x.cert;
      if(x.go) b.onclick=()=>jump(x.go,x.focus);
    }
  }

  // Od ostatniej wizyty: porównanie z zapisem w tej przeglądarce. Zostaje na ekranie do następnej sesji.
  function sinceLast(){
    const p=spot(), L=law(), KEY='dlq-visit', topics=['health','money','force','mood'];
    let box=null;
    if(p&&L) try{
      const now={day:p.day,ndx:p.value,vxn:vxn(),words:topics.map(k=>A[k].word)};
      box=JSON.parse(localStorage.getItem(KEY));
      if(!box||now.day>box.now.day) box={then:box?.now,now};
      else if(now.day===box.now.day) box.now=now;
      localStorage.setItem(KEY,JSON.stringify(box));
    }catch{box=null;}
    const old=box?.then;
    $('since').hidden=!old;
    if(!old) return;
    const move=Math.log(p.value/old.ndx), n=T.sessionsBetween(old.day,p.day);
    // Liczba wymuszonych przepływów zmienia się codziennie, więc w tym polu liczy się tylko znak gammy.
    const moved=topics.flatMap((k,i)=>{
      const was=old.words[i], is=A[k].word;
      return was===is||k==='force'&&!(was.startsWith('Gamma')&&is.startsWith('Gamma'))?[]:[document.querySelector('[data-answer='+k+'] span').textContent+': było „'+was+'”, jest „'+is+'”'];
    });
    set('since','Od Twojej ostatniej wizyty (dane z '+day(old.day)+'): NDX '+signed(100*(Math.exp(move)-1),1)+'%, czyli '+fmt(Math.abs(move)/L.map(n,1),1)+' typowego ruchu z '+(n===1?'1 sesji':n+' sesji')+
      ', VXN z '+fmt(old.vxn,1)+' na '+fmt(vxn(),1)+'. '+(moved.length?moved.join('. ')+'.':'Pozostałe odpowiedzi bez zmian.'));
  }

  /* ---------- Doba NQ ---------- */
  // Godzina lokalna w UTC. Przesunięcie strefy odczytujemy w południe UTC tego samego dnia, więc nic nie zawija się przez północ.
  const local=(d,minute,zone)=>Date.parse(d+'T12:00:00Z')+(minute-Q.localParts(new Date(d+'T12:00:00Z'),zone).minutes)*60000;
  const clockTime=t=>new Date(t).toLocaleTimeString('pl-PL',{timeZone:'Europe/Warsaw',hour:'2-digit',minute:'2-digit'});
  function clock(){
    const c=snap.data.CLOCK, p=spot(), move=p&&p.value*daily();
    if(!c||!move){V.blank('clock','BRAK DANYCH');for(const id of ['clock-read','clock-check']) set(id,'');return;}
    const now=Date.now(), g=T.globex(new Date(now)), slot=t=>(t-g.start)/1800000, stop=num('well-sl');
    // W skróconą sesję doba kończy się wcześniej.
    const bars=c.share.slice(0,slot(g.end)).map((v,i)=>move*c.hour[i>>1]*Math.sqrt(v));
    const quiet=bars.indexOf(Math.min(...bars.slice(0,31))), loud=bars.indexOf(Math.max(...bars)), hour=k=>clockTime(g.start+k*1800000);
    V.clock('clock',{bars,start:g.start,at:slot(now),
      sessions:[['Azja',local(g.day,540,'Asia/Tokyo'),local(g.day,930,'Asia/Tokyo'),0],['Londyn',local(g.day,480,'Europe/London'),local(g.day,990,'Europe/London'),0],['Nowy Jork',T.etToUtc(g.day,570),g.cash,1]]
        .map(([name,a,b,lane])=>[name,slot(a),Math.min(bars.length,slot(b)),lane]),
      marks:events.filter(e=>MAJOR.includes(e.category)&&Date.parse(e.date_utc)>=g.start&&Date.parse(e.date_utc)<g.end).map(e=>({name:e.category,at:slot(Date.parse(e.date_utc))})),
      read:k=>'68 na 100 ruchów mieści się w ±'+fmt(bars[k],0)+' pkt\nstop '+fmt(stop)+' pkt to '+fmt(stop/bars[k],1)+' takiego ruchu'});
    const at=(now-g.start)/60000, close=(g.cash-g.start)/60000;
    const rest=at>=0&&at<close-5?move*c.rest[Math.min(c.rest.length-1,Math.floor(at/60))]*Math.sqrt(T.portion(c.share,at,close)):NaN;
    set('clock-read',(finite(rest)?'Do końca sesji w Nowym Jorku o '+clockTime(g.cash)+' zostaje zwykle do ±'+fmt(rest,0)+' pkt. ':at<0?'Następna doba zaczyna się '+pl(new Date(g.start).toISOString())+'. ':'')+
      'Najmocniejsze pół godziny to '+hour(loud)+'-'+hour(loud+1)+', do ±'+fmt(bars[loud],0)+' pkt. Ten sam stop '+fmt(stop)+' pkt to wtedy '+fmt(stop/bars[loud],1)+' typowego ruchu, a o '+hour(quiet)+' aż '+fmt(stop/bars[quiet],1)+'.');
    set('clock-check','Słupek mówi, ile punktów mieści 68 na 100 ruchów w danej półgodzinie. Rozkład zmienności w dobie pochodzi z '+c.sessions+' pełnych sesji NQ, podział godziny na połowy z '+c.fine+' sesji ze świec 5 minut, a poziom z prognozy silnika na następną sesję. '+
      'Szerokość każdej godziny ustala '+c.recent+' ostatnich sesji. Sprawdzian na kolejnych, nieznanych wtedy dniach: zakres miał łapać 68%, a złapał '+pct(c.check[0])+' ruchów godzinnych i '+pct(c.check[1])+' ruchów do zamknięcia. Zakres nie wskazuje kierunku.');
  }

  /* ---------- Pole ---------- */
  const horizons=[1,5,21];
  let horizon=1, plain=false, throwSeed=7, pin=null, seenThrow='';
  choices('horizon-pick',['1 sesja','5 sesji','21 sesji'],i=>{horizon=i;field();},1);
  choices('physics-pick',['Zmierzony','Wzór Gaussa'],i=>{plain=i===1;field();});
  $('again').onclick=()=>{throwSeed++;field();};
  function field(){
    const p=spot(), old=gauss(), e=engine(), formula=plain||!e, L=formula?old:law(), days=horizons[horizon];
    [...$('physics-pick').children].forEach((b,i)=>b.setAttribute('aria-pressed',String(formula===(i===1))));
    $('physics-pick').children[0].disabled=!e;
    if(!p||!L||!H.NDX){V.blank('field','BRAK DANYCH NDX LUB VXN');return;}
    const sim=T.grains({S:p.value,law:L,days,n:1000,seed:throwSeed});
    let until=p.day;
    for(let i=0;i<days;i++) until=T.nextSession(until);
    // Lewa strona: zakres 68%, który dana metoda podała na ten dzień z wyprzedzeniem.
    const iv=new Map(H.VXN||[]), issued=H.NDX.slice(days).map((r,i)=>{
      const [d,v]=H.NDX[i], sd=iv.get(d)/100*Math.sqrt(days/252);
      return [r[0],v*Math.exp(-sd),v*Math.exp(sd)];
    }).filter(r=>finite(r[1]));
    const marks=events.filter(x=>['FOMC','CPI','NFP','OPEX','ECB','PCE'].includes(x.category)&&x.date_utc.slice(0,10)>p.day&&x.date_utc.slice(0,10)<=until)
      .map(x=>({name:x.category,at:T.sessionsBetween(p.day,x.date_utc.slice(0,10))}));
    const key=[throwSeed,horizon,formula].join(), idle='Wskaż poziom ceny, aby zapytać o jego prawdopodobieństwo. Kliknięcie przypina, strzałki przesuwają.';
    V.field('field',{S:p.value,law:L,days,sim,trail:formula?issued:e.h[days].trail,desk,marks,until,pin,still:key===seenThrow,history:H.NDX.filter(x=>x[0]<=p.day),
      read:(K,held)=>{
        pin=held?K:null;
        if(K===null) return set('field-read',idle);
        const now=odds(L,p.value,K,days), other=e&&odds(formula?law():old,p.value,K,days);
        set('field-read',fmt(K,0)+' ('+signed(100*(K/p.value-1),2)+'%): '+fmt(1000*now.end,0)+' z 1000 przyszłości kończy '+(K>=p.value?'wyżej':'niżej')+', '+fmt(1000*now.touch,0)+' dotyka po drodze.'+
          (other?(formula?' Pomiar: ':' Wzór z VXN: ')+pct(other.end)+' i '+pct(other.touch)+'.':''));
      }});
    if(pin===null) set('field-read',idle);
    seenThrow=key;record(days);
  }
  // Szansa, że cena skończy za poziomem K (licząc od strony ceny) i że dotknie go po drodze.
  function odds(L,S,K,days){
    const x=Math.log(K/S), below=L.below(days,x);
    return {end:x>=0?1-below:below,touch:L.touch(days,x)};
  }
  function record(days){
    const e=engine()?.h[days];
    if(!e) return set('coverage','Brak historii prognoz w migawce, dlatego widzisz sam wzór bez sprawdzenia na danych.');
    const own=chain?.rows.filter(r=>r.h===days), done=own?.filter(r=>r.hit!==null)||[];
    set('coverage','Rozliczenie: od '+e.since.slice(0,4)+' roku zakres 68% trafił w '+pct(e.one)+' z '+fmt(e.n,0)+' prognoz, a w ostatnich '+e.last[1]+' trafił '+e.last[0]+' razy. Zakres z samego VXN trafiał w '+pct(e.plain)+', więc obiecywał za dużo ruchu. '+
      (done.length?'Zapieczętowane wcześniej trafiły '+done.filter(r=>r.hit).length+' z '+done.length+'. ':own?.length?'Pierwszą zapieczętowaną zapowiedź rozliczymy '+day(own[0].due)+'. ':'')+'Bursztyn po lewej to dni poza zapowiedzianym zakresem.');
  }

  /* ---------- Uniwersum i macierz gęstości ---------- */
  const WINDOW=20;
  function shape(){
    if(geometry||!(returns.rows?.length>WINDOW+5)) return geometry;
    const total=returns.rows.length, first=Math.max(WINDOW,total-120);
    geometry=[];
    for(let i=first;i<=total;i++){
      const C=T.correlation(returns.rows.slice(i-WINDOW,i));
      geometry.push({day:returns.days[i-1],at:i,C,...T.effectiveMarkets(C,WINDOW)});
    }
    return geometry;
  }
  let frames=null, sky=null;
  // Wstrząs: źródło i siła w jego własnych sigmach. Zero oznacza zwykłą mapę, a wave to policzona reakcja reszty.
  const jolt={source:'NDX',z:0}, call=k=>LABEL[k]||k, grow=x=>signed(100*(Math.exp(x)-1),1)+'%';
  const unit=k=>Math.sqrt(mean(column(k).map(v=>v*v)));
  let wave=null;
  function strike(){
    const s=snap.data.SHOCK, source=returns.keys.indexOf(jolt.source), move=s&&source>=0?jolt.z*unit(jolt.source):0;
    $('shock').disabled=!s;$('shock').value=jolt.z;
    $('shock').previousElementSibling.textContent=call(jolt.source)+' '+grow(move);
    set('shock-check',s?'Wstrząs: kliknij rynek albo przesuń suwak, a mapa pokaże, co w takim dniu zwykle robi reszta. Liczymy to z '+returns.rows.length+' ostatnich sesji. Pełny znak ma pewny kierunek, pusty nie. Sprawdzian na '+s.sessions+
      ' sesjach, których model nie znał: przy ruchach ponad 2σ zakres miał łapać 68%, a złapał '+pct(s.check.at(-1).hit,0)+'. Zwykła regresja złapała '+pct(s.check.at(-1).plain,0)+'. Kierunek uznany za pewny zgadzał się w '+pct(s.sign,0)+' przypadków. To ruchy z tego samego dnia: nie wskazują przyczyny ani nie zapowiadają jutra.':'');
    wave=null;
    if(!move) return;
    const to=T.shockWave(returns.rows,source,move,s), own=returns.keys.indexOf('NDX');
    wave={source,z:jolt.z,to,tell:i=>grow(to[i].mid)};
    const range=i=>grow(to[i].mid)+' (od '+grow(to[i].mid-to[i].wide)+' do '+grow(to[i].mid+to[i].wide)+')';
    const sure=returns.keys.map((_,i)=>i).filter(i=>i!==source&&Math.abs(to[i].mid)>to[i].wide).sort((a,b)=>Math.abs(to[b].mid)-Math.abs(to[a].mid));
    const most=sure.find(i=>i!==own), against=sure.filter(i=>to[i].mid*move<0).slice(0,3).map(i=>call(returns.keys[i]));
    set('uni-read','Gdy '+call(jolt.source)+' rusza o '+grow(move)+', '+(own!==source?'NDX robi zwykle '+range(own)+'. ':'')+(most>=0?(own!==source?'N':'n')+'ajmocniej reaguje '+call(returns.keys[most])+' '+range(most)+'. ':'')+
      'Pewny kierunek ma '+sure.length+' z '+(returns.keys.length-1)+' rynków'+(against.length?', w tym przeciwny: '+against.join(', '):'')+'.');
  }
  function shake(source,z){
    if(!sky) return;
    Object.assign(jolt,{source,z});
    // Reakcję liczymy z całego roku, więc mapa wraca do ostatniej sesji.
    sky.go(z?frames.length-1:+$('uni-at').value);
    strike();
    if(z) sky.strike();
  }
  function universe(){
    if(!geometry){V.blank('universe','BRAK DANYCH');return;}
    if(!frames){
      let ref=null;
      frames=geometry.slice(-40).map(g=>{
        const map=T.embed(g.C,Q.jacobiEigen), points=ref?T.alignMap(map.points,ref):map.points;
        ref=points;
        const slice=returns.rows.slice(g.at-WINDOW,g.at), moves=returns.keys.map((_,j)=>{
          const sd=Math.sqrt(mean(slice.map(r=>r[j]*r[j])));
          return sd?slice.at(-1)[j]/sd:0;
        });
        return {...g,points,share:map.share,moves,edges:T.spanningTree(g.C)};
      });
      $('uni-at').max=frames.length-1;
      sky=null;
    }
    sky=V.universe('universe',{names:returns.keys.map(k=>LABEL[k]||k),kinds:returns.keys.map(k=>KIND[k]||'eq'),key:['NDX','SPX','NVDA','Złoto','BTC','DXY','TLT','HYG'],
      frames,start:sky?+$('uni-at').value:frames.length-1,wave:()=>wave,onPick:i=>{const k=returns.keys[i];shake(k,k===jolt.source&&jolt.z?0:jolt.z||-2);},
      onFrame:i=>{
        const f=frames[i];
        $('uni-at').value=i;$('uni-at').previousElementSibling.textContent=day(f.day);
        const strongest=f.moves.map((z,j)=>[Math.abs(z),j]).sort((a,b)=>b[0]-a[0])[0][1];
        const calm=snap.data.TURBULENCE?.rows.find(r=>r[0]===f.day);
        set('uni-read',returns.keys.length+' rynki działają jak '+fmt(f.effective,1)+' niezależnych. Największy ruch dnia wobec własnej normy: '+
          (LABEL[returns.keys[strongest]]||returns.keys[strongest])+' '+signed(f.moves[strongest],1)+'σ. '+(calm?'Turbulencja dnia: percentyl '+fmt(100*calm[1],0)+'. ':'')+'Trzy osie mapy oddają '+pct(f.share,0)+' zróżnicowania.');
      },
      read:(j,i)=>{
        const f=frames[i], k=returns.keys[j], r=returns.rows[f.at-1][j], e=wave?.to[j];
        if(e&&j!==wave.source) return [call(k),'zwykle '+grow(e.mid),'68 na 100 dni: od '+grow(e.mid-e.wide)+' do '+grow(e.mid+e.wide)].join('\n');
        const near=f.C[j].map((v,q)=>[v,q]).filter(x=>x[1]!==j).sort((a,b)=>Math.abs(b[0])-Math.abs(a[0])).slice(0,3);
        return [LABEL[k]||k,'dzień: '+signed(100*(Math.exp(r)-1),2)+'% ('+signed(f.moves[j],1)+'σ)',
          'najbliżej: '+near.map(([v,q])=>(LABEL[returns.keys[q]]||returns.keys[q])+' '+signed(v,2)).join(', ')].join('\n');
      }});
    strike();
  }
  $('uni-play').onclick=()=>{shake(jolt.source,0);sky?.play();};
  $('uni-at').oninput=()=>{const at=+$('uni-at').value;if(jolt.z) shake(jolt.source,0);sky?.go(at);};
  $('shock').oninput=()=>shake(jolt.source,num('shock'));
  let spectrum=null;
  function density(){
    if(!geometry){for(const id of ['effective','levels','siatka']) V.blank(id,'BRAK DANYCH');return;}
    const now=geometry.at(-1), list=geometry.map(g=>g.effective);
    V.line('effective',{labels:geometry.map(g=>g.day),series:[{name:'',values:list,tone:'est',width:2}],
      refs:[{value:now.noise,name:'sufit szumu dla 20 sesji'}],zero:true,format:v=>fmt(v,1)});
    set('effective-read',returns.keys.length+' rynki, a niezależnych tylko '+fmt(now.effective,1)+'. To percentyl '+fmt(100*T.percentile(list,now.effective),0)+
      ' z '+list.length+' okien. Czysty szum dałby '+fmt(now.noise,1)+'.');
    if(spectrum?.of!==now) spectrum={of:now,p:Q.jacobiEigen(now.C).eigenvalues.map(x=>Math.max(0,x)/now.C.length)};
    const p=spectrum.p.slice(0,16);
    V.columns('levels',{values:p,labels:p.map((_,i)=>String(i+1)),format:v=>fmt(100*v,0)+'%',read:i=>'stan '+(i+1)+'\nobsadzenie: '+fmt(100*p[i],1)+'%'});
    const size=geometry.length, grid=geometry.map(a=>geometry.map(b=>T.overlap(a.C,b.C))), low=Math.min(...grid.flat());
    V.lattice('siatka',{rows:size,cols:size,value:(i,j)=>[.03+.97*((grid[i][j]-low)/(1-low))**1.6,'est'],
      read:(i,j)=>day(geometry[i].day)+' i '+day(geometry[j].day)+'\npodobieństwo stanów: '+fmt(grid[i][j],2)});
    const far=grid.at(-1).slice(0,-WINDOW), best=far.indexOf(Math.max(...far));
    set('siatka-read',far.length?'Dzisiejsza struktura najbardziej przypomina '+day(geometry[best].day)+' (podobieństwo '+fmt(far[best],2)+', okna bez wspólnych sesji).':'');
  }

  /* ---------- Partytura ---------- */
  function anchors(from){
    const pick=k=>events.filter(e=>e.category===k).map(e=>new Date(Date.parse(e.date_utc)-5*3600000).toISOString().slice(0,10));
    return T.flowAnchors(from,{fomc:pick('FOMC'),nfp:pick('NFP')});
  }
  function spike(){
    const x=H.VIX?.slice(-21).map(r=>r[1]);
    return x?.length===21?x.at(-1)/mean(x.slice(0,-1)):NaN;
  }
  const MAJOR=['FOMC','CPI','NFP','ECB','PCE','GDP','PPI','JOLTS','OPEX','QUAD'];
  function score(){
    const {days,plan}=A.force, head=$('score-head'), ratio=spike();
    while(head.children.length>2) head.lastChild.remove();
    for(const d of days){
      const th=el(head,'th',day(d));th.scope='col';
      el(th,'small',['Nd','Pn','Wt','Śr','Cz','Pt','So'][new Date(d).getUTCDay()]);
    }
    const byDay=d=>events.filter(e=>MAJOR.includes(e.category)&&new Date(Date.parse(e.date_utc)-5*3600000).toISOString().slice(0,10)===d);
    for(const tr of $('score').tBodies[0].rows){
      while(tr.children.length>2) tr.lastChild.remove();
      for(const d of days){
        const td=el(tr,'td'), id=tr.dataset.flow;
        if('events' in tr.dataset) for(const e of byDay(d)){const s=el(td,'span',e.category);s.title=title(e)+' · '+pl(e.date_utc)+' PL';}
        else if(id&&(plan[id]?.includes(d)||id==='L4'&&ratio>=1.25&&d===days[0])){
          const mark=el(td,'i');mark.dataset.side=tr.dataset.side;
          mark.title=id+' · '+tr.dataset.side+' · kotwica '+d;mark.setAttribute('aria-label',mark.title);mark.setAttribute('role','img');
        }
      }
    }
    const month=returns.days?.at(-1)?.slice(0,7), start=returns.days?.findIndex(d=>d.startsWith(month)), gain=k=>100*(Math.exp(sum(column(k).slice(start)))-1);
    set('spike',[finite(ratio)?'L4: VIX to '+fmt(ratio,2)+'x średniej 20 sesji, próg 1,25x '+(ratio>=1.25?'przekroczony.':'nieprzekroczony.'):'L4: brak danych VIX.',
      column('SPX')&&column('TLT')?'N2: od początku miesiąca SPX '+signed(gain('SPX'),1)+'%, NDX '+signed(gain('NDX'),1)+'%, TLT '+signed(gain('TLT'),1)+'%.':''].join(' '));
  }

  /* ---------- Kalendarz i siła wydarzeń ---------- */
  const power=category=>snap.data.CALENDAR?.power[category];
  const away=iso=>{
    // Poniżej doby liczymy godziny, dalej dni kalendarza w Warszawie.
    const h=(Date.parse(iso)-Date.now())/3600000, date=t=>Date.parse(new Date(t).toLocaleDateString('sv-SE',{timeZone:'Europe/Warsaw'})), n=Math.round((date(iso)-date(Date.now()))/86400000);
    return h<1?'teraz':h<24?'za '+Math.floor(h)+' h':n===1?'jutro':'za '+n+' dni';
  };
  const NAMES={OPEX:'Wygasanie opcji, trzeci piątek',QUAD:'Kwartalne wygasanie opcji i kontraktów',VIX_EXP:'Wygasanie opcji i kontraktów VIX'};
  const title=e=>NAMES[e.category]||e.title.replace(/^(\w+) \| /,'$1 · ');
  // Ostatnia znana wartość z urzędu daje skalę dla nadchodzącej publikacji.
  function reading(category){
    const [k,unit]={CPI:['cpi_yoy_pct','% r/r'],NFP:['nfp_change_k',' tys.'],PCE:['core_pce_yoy_pct','% r/r, bazowy'],GDP:['real_gdp_qoq_saar_pct','%, tempo roczne'],FOMC:['fedfunds_pct','%, średnia miesiąca']}[category]||[];
    const p=k&&macro?.macro_pulse[k];
    return p&&finite(p.value)&&!health[p.source]?.seed?fmt(p.value)+unit:'';
  }
  const ahead=()=>events.filter(e=>Date.parse(e.date_utc)>Date.now()-3600000);
  function upcoming(){
    const rows=ahead().filter(e=>MAJOR.includes(e.category)).slice(0,6);
    metrics('next',rows.map(e=>{const p=power(e.category);return [title(e),away(e.date_utc),pl(e.date_utc)+' PL'+(reading(e.category)?' · ostatnio '+reading(e.category):'')+(p?' · ruch NDX zwykle '+fmt(p.x,1)+'x przeciętnego dnia (n = '+p.n+')':'')];}));
    if(!rows.length) set('next','Brak terminów w kalendarzu.');
  }
  let kind=0;
  const KINDS=[['Wszystkie',()=>true],['Inflacja i praca',e=>['CPI','PPI','PCE','NFP','JOLTS','ECI'].includes(e.category)],['Banki centralne',e=>['FOMC','ECB'].includes(e.category)],
    ['Wygasania',e=>['OPEX','QUAD','VIX_EXP'].includes(e.category)],['Aukcje',e=>e.category.startsWith('UST')],['Wyniki spółek',e=>e.category==='EPS']];
  choices('event-filter',KINDS.map(k=>k[0]),i=>{kind=i;calendar();});
  function calendar(){
    table('windows',['Wydarzenie','Do terminu','Warszawa','UTC','Ostatni odczyt','Ruch NDX wobec zwykłego dnia','Strefa wyłączenia PL'],ahead().filter(KINDS[kind][1]).slice(0,16).map(e=>{
      const p=power(e.category), t=Date.parse(e.date_utc), closed=['FOMC','CPI','NFP'].includes(e.category);
      return [/^https:/.test(e.source_url)?{text:title(e),url:e.source_url}:title(e),away(e.date_utc),pl(e.date_utc),when(e.date_utc,'UTC'),reading(e.category),
        p?{text:fmt(p.x,2)+'x (n = '+p.n+')',cls:p.x>=1.4?'dlq-hot':''}:'',closed?clockTime(t-300000)+' do '+clockTime(t+900000):''];
    }));
    set('horizon',data?.horizon_warning?'Krótki horyzont. Sprawdź najbliższe terminy u źródła.':'Godziny decyzji banków są orientacyjne.');
  }

  /* ---------- Pieniądz, spółki, rynki ---------- */
  const BASKETS=[['Nasdaq 100',['NDX']],['S&P 500',['SPX']],['Małe spółki',['RUT']],['Półprzewodniki',['SMH']],['Cykliczne',['XLY','XLI','XLF','XLB']],['Defensywne',['XLP','XLU','XLV']],
    ['Energia',['XLE']],['Europa DAX',['DAX']],['Japonia',['N225']],['Obligacje 20+',['TLT']],['Kredyt HY',['HYG']],['Złoto',['GOLD']],['Miedź',['COPPER']],['Ropa WTI',['WTI']],['Dolar DXY',['DXY']],['Bitcoin',['BTC']]];
  function money(){
    return BASKETS.flatMap(([name,keys])=>{
      const x=basket(keys);
      return x?[{name,now:T.strength(x),was:T.strength(x.slice(0,-5)),note:'20 sesji: '+signed(100*(Math.exp(sum(x.slice(-20)))-1),1)+'%'}]:[];
    }).sort((a,b)=>b.now-a.now);
  }
  // Fundusze według tygodniowej zmiany pozycji. Odczyty zaburzone wygasaniem odpadają.
  const funds=()=>(snap.data.COT?.board||[]).filter(b=>Math.abs(b.turn)<=.15).sort((a,b)=>b.z-a.z);
  function flows(){
    const rows=money();
    if(rows.length) V.dumbbell('money',{rows,format:v=>signed(v,1)+'σ'}); else V.blank('money','BRAK DANYCH');
    const board=snap.data.COT?.board;
    if(board){
      const odd=b=>Math.abs(b.turn)>.15;
      V.dumbbell('funds',{rows:[...board].sort((a,b)=>odd(a)-odd(b)||b.z-a.z).map(b=>({name:b.name,now:b.z,void:odd(b),
        note:'netto z '+fmt(b.was,1)+'% na '+fmt(b.now,1)+'% typowej wielkości rynku'+(odd(b)?'\notwarte pozycje zmieniły się o '+signed(100*b.turn,0)+'%, odczyt zaburzony':'')})),format:v=>signed(v,1)+'σ'});
    }else V.blank('funds','BRAK RAPORTU CFTC');
    const h=['WALCL','WTREGEN'].some(k=>health[k]?.seed)?[]:macro?.liquidity_history||[];
    if(h.length>3) V.line('liquidity',{labels:h.map(r=>r[0]),series:[{name:'',values:h.map(r=>r[1]),tone:'ink'}],format:v=>fmt(v,0)}); else V.blank('liquidity','BRAK DANYCH FRED');
  }
  let cotPick=0;
  function positions(){
    const c=snap.data.COT;
    if(!c){V.blank('cot','BRAK RAPORTU CFTC');set('cot-read','');$('cot-pick').replaceChildren();return;}
    const keys=Object.keys(c.markets);
    if($('cot-pick').children.length!==keys.length) choices('cot-pick',keys.map(k=>c.markets[k].name),i=>{cotPick=i;positions();});
    const m=c.markets[keys[cotPick]], groups=[['Zarządzający aktywami','am','ink'],['Fundusze lewarowane','lev','ink2'],['Dealerzy','dealer','mut']];
    V.line('cot',{labels:m.dates,series:groups.map(([name,k,tone],i)=>({name:name.split(' ')[0],values:m[k],tone,dash:[[],[7,3],[2,3]][i],width:2})),
      refs:[{value:0}],format:v=>signed(v,0)+'%'});
    const end=Date.parse(m.dates.at(-1)), week=m.dates.findLastIndex(d=>end-Date.parse(d)>=6*86400000);
    metrics('cot-read',groups.map(([name,k])=>[name,signed(m[k].at(-1),1)+'% OI','przez tydzień '+signed(m[k].at(-1)-m[k][week],1)+' pp · percentyl '+
      fmt(100*T.percentile(m[k],m[k].at(-1)),0)+' z 3 lat']));
  }
  function companies(){
    const info=Object.fromEntries((snap.data.COMPANIES?.rows||[]).map(r=>[r.sym,r])), ndx=column('NDX');
    const keys=[...new Set([...LEADERS,...Object.keys(info)])].filter(k=>H[k]);
    if(!keys.length) return set('companies','Brak danych.');
    const strong=k=>{const x=column(k);return x?T.strength(x):NaN;};
    const link=k=>{const x=column(k);return x&&ndx?T.correlation(x.slice(-20).map((v,i)=>[v,ndx.slice(-20)[i]]))[0][1]:NaN;};
    table('companies',['Spółka','Kurs','1D','5D','20D','Siła','Korelacja z NDX',...(snap.data.COMPANIES?['Ostatnie wyniki','Przychody r/r','Zysk netto r/r','Następne (szac.)']:[])],
      keys.map(k=>[{text:k,cls:'dlq-key'},fmt(last(k)),move(change(k,1)),move(change(k,5)),move(change(k,20),1),signed(strong(k),1)+'σ',fmt(link(k),2),
        ...(snap.data.COMPANIES?[info[k]?.filing?{text:day(info[k].filing.date),url:info[k].filing.url}:'brak',finite(info[k]?.revenue_yoy)?move(info[k].revenue_yoy,1):'brak',
          finite(info[k]?.income_yoy)?move(info[k].income_yoy,1):'brak',info[k]?.next_est?'ok. '+day(info[k].next_est):'brak']:[])]));
    const up=keys.filter(k=>change(k,1)>0).length;
    set('breadth','Na plusie w ostatniej sesji: '+up+' z '+keys.length+'. Siła to ruch z 20 sesji we własnych sigmach.'+(snap.data.COMPANIES?' Wyniki i dynamika z raportów SEC, następny termin szacujemy z rytmu poprzednich publikacji.':''));
  }
  let period=0, group=0;
  const SPAN=[1,5,20];
  choices('periods',['1D','5D','20D'],i=>{period=i;sectors();});
  function sectors(){
    $('sectors').replaceChildren();
    const label={XLK:'Technologia',XLF:'Finanse',XLE:'Energia',XLV:'Zdrowie',XLY:'Dobra trwałe',XLI:'Przemysł',XLU:'Komunalne',XLP:'Dobra codzienne',XLC:'Komunikacja',XLB:'Materiały',XLRE:'Nieruchomości'};
    for(const k of Object.keys(label).filter(k=>H[k]).sort((a,b)=>change(b,SPAN[period])-change(a,SPAN[period]))){
      const v=change(k,SPAN[period]), x=column(k), sd=Math.sqrt(mean(x.map(r=>r*r))*SPAN[period])*100, cell=el($('sectors'),'div',label[k]);
      cell.style.background='color-mix(in srgb, var(--'+(v>=0?'up':'dn')+') '+Math.round(Math.min(62,8+24*Math.abs(v)/sd))+'%, var(--recessed))';
      el(cell,'b',signed(v)+'%');cell.title=k+' · '+signed(v/sd,1)+' sigma';
    }
  }
  const GROUPS=[['Indeksy',['NDX','SPX','RUT','DAX','N225']],['Waluty',['EURUSD','USDPLN','EURPLN','DXY','USDJPY','GBPUSD','USDCHF','AUDUSD','USDCAD']],
    ['Obligacje',['TLT','LQD','HYG']],['Surowce',['GOLD','SILVER','WTI','BRENT','NATGAS','COPPER']],['Krypto',['BTC','ETH']],['Zmienność',VOLS]];
  choices('groups',GROUPS.map(g=>g[0]),i=>{group=i;matrix();});
  function spark(parent,values){
    const lo=Math.min(...values), wide=Math.max(...values)-lo||1, s=node(parent,'svg',{viewBox:'0 0 84 23','aria-hidden':'true'});
    node(s,'polyline',{points:values.map((p,i)=>[i*82/(values.length-1)+1,21-19*(p-lo)/wide].join(',')).join(' '),fill:'none',stroke:'var(--ink2)','stroke-width':1.5});
  }
  function matrix(){
    const keys=GROUPS[group][1].filter(k=>H[k]);
    if(!keys.length) return set('matrix','Brak danych.');
    const t=table('matrix',['Rynek','Kurs','1D','5D','20D','Percentyl','20 sesji','Dzień'],keys.map(k=>{
      const v=H[k].map(r=>r[1]);
      return [{text:LABEL[k]||k,cls:'dlq-key'},fmt(v.at(-1),v.at(-1)<10?4:2),move(change(k,1)),move(change(k,5)),move(change(k,20),1),fmt(rank(v),0)+' z '+v.length,'',day(H[k].at(-1)[0])];
    }));
    keys.forEach((k,i)=>spark(t.rows[i+1].cells[6],H[k].slice(-20).map(r=>r[1])));
  }

  /* ---------- GEX Desk ---------- */
  const usd=v=>signed(v/1e9,2)+' mld USD';
  const DTE=[7,14,45,90];
  choices('gex-dte',DTE.map(d=>'0-'+d+' dni'),i=>{dte=DTE[i];gamma();drawGex();},2);
  function gamma(){
    const o=snap.data.OCC, p=spot(), iv=vxn(), s=snap.data.SOFR;
    desk=o&&p&&iv&&s?{...T.gexDesk(o.chain,T.activeSession(new Date()),p.value,{r:T.sofrContinuous(s.value),sigma:iv/100},dte),S:p.value,iv,sofr:s.value}:null;
    if(desk&&!desk.series.length) desk=null;
  }
  function drawGex(){
    if(!desk){
      const lack=['OCC','SPOT','VXN','SOFR'].filter(k=>!snap.data[k]);
      kpis('gex-kpi',[['NetGEX','brak','potrzebne: '+lack.join(', '),'none'],['Call Wall','brak','','none'],['Put Wall','brak','','none'],['Gamma Flip','brak','','none']]);
      for(const id of ['gex-profile','gex-net','gex-map']) V.blank(id,'BRAK DANYCH OCC');
      set('gex-cases','Bez liczby otwartych pozycji nie liczymy ekspozycji i nie wpisujemy wartości zastępczych.');set('gex-note','');
      return;
    }
    const {S,net,call,put,flip,strikes,series,cases}=desk, wall=w=>w?(w.tentative?'~ ':'')+fmt(w.level,0):'brak';
    const dist=v=>signed(100*(v/S-1),1)+'% od ceny';
    kpis('gex-kpi',[['NetGEX na 1%',usd(net),net>=0?'model: hedging tłumi ruch':'model: hedging wzmacnia ruch'],
      ['Call Wall',wall(call),call&&dist(call.level)+(call.tentative?' · słaba przewaga '+fmt(call.ratio,2)+'x':'')],
      ['Put Wall',wall(put),put&&dist(put.level)+(put.tentative?' · słaba przewaga '+fmt(put.ratio,2)+'x':'')],
      ['Gamma Flip',flip?fmt(flip,0):'FLIP: brak w ±8%',flip?dist(flip):'znak NetGEX nie zmienia się w zakresie',flip?'est':'none']]);
    const short=v=>signed(v/1e6,0)+' mln';
    V.profile('gex-profile',{strikes,S,lo:S*.93,hi:S*1.07,format:v=>fmt(v/1e6,1)+' mln USD',levels:[[call?.level,'Call Wall'],[put?.level,'Put Wall'],[flip,'Flip']]});
    const xs=Array.from({length:65},(_,i)=>S*(.92+.16*i/64));
    V.line('gex-net',{labels:xs.map(x=>fmt(x,0)),series:[{name:'',values:xs.map(x=>T.netGex(series,x,desk.params)/1e9),tone:'est',width:2}],refs:[{value:0,name:'zmiana znaku'}],format:v=>signed(v,1)});
    table('gex-cases',['Wariant','Flip','Od ceny'],cases.map(c=>[c.name,c.flip?fmt(c.flip,0):'brak w ±8%',c.flip?dist(c.flip).replace(' od ceny',''):'']));
    const flips=known(cases.map(c=>c.flip)), expiries=series.slice(0,24), step=100, high=Math.ceil(S*1.06/step)*step, rows=Math.round((high-S*.94)/step);
    const cells=expiries.map(e=>{
      const line=new Float64Array(rows);
      for(const s of T.gexByStrike([e],S,desk.params)){const k=Math.floor((high-s.K)/step);if(k>=0&&k<rows) line[k]+=s.call-s.put;}
      return line;
    }), peak=Math.max(...cells.flatMap(l=>[...l].map(Math.abs)));
    V.lattice('gex-map',{rows,cols:expiries.length,left:62,top:22,value:(i,j)=>[Math.min(1,Math.sqrt(Math.abs(cells[j][i])/peak)*1.1),cells[j][i]>=0?'est':'warn'],
      rowLabel:i=>(high-i*step)%500===0?fmt(high-i*step,0):'',colLabel:j=>j%Math.ceil(expiries.length/12)===0?day(expiries[j].expiry):'',
      read:(i,j)=>expiries[j].root+' '+expiries[j].expiry+'\n'+fmt(high-(i+1)*step,0)+' do '+fmt(high-i*step,0)+'\nnetto '+short(cells[j][i])+' USD'});
    const st=snap.data.OCC.stats;
    set('gex-note','Lawenda: przewaga call, bursztyn: przewaga put. '+(flips.length>1?'Flip waha się między wariantami od '+fmt(Math.min(...flips),0)+' do '+fmt(Math.max(...flips),0)+'. ':'')+
      'Wierszy użytych: '+fmt(st.rows,0)+', odrzuconych spoza NDX i NDXP: '+fmt(st.foreign||0,0)+', duplikatów: '+fmt(st.duplicates||0,0)+
      '. Sigma '+fmt(desk.iv,1)+'%, SOFR '+fmt(desk.sofr,2)+'%.');
  }

  /* ---------- Zmienność ---------- */
  const volIds=['vix9d','vix','vix3m','vxn'];
  function options(){
    const v=volIds.map(num);
    if(!v.every(x=>x>0&&x<=300)){set('regime','Wpisz cztery liczby od 0,01 do 300.');$('transfer').disabled=true;return;}
    const [a,b,c,n]=v, f1=T.forwardVol(9,a,30,b), f2=T.forwardVol(30,b,93,c), stress=Q.classifyVolRegime({vix9d:a,vix:b,vix3m:c,vxn:n});
    V.line('vol',{labels:['9 dni','30 dni','93 dni'],series:[{name:'węzły',values:[a,b,c],tone:'ink',width:2},{name:'terminowa',values:[a,f1,f2],tone:'est',dash:[5,4]}],format:x=>fmt(x,1)});
    set('regime',(manual?'Scenariusz: ':'')+(b/c<1?'contango':'backwardation')+', VIX / VIX3M = '+fmt(b/c,3));
    metrics('structure',[['Zmienność między 9. a 30. dniem',f1?fmt(f1,1)+'%':'arbitraż kalendarzowy','wynika z VIX9D i VIX'],['Zmienność między 30. a 93. dniem',f2?fmt(f2,1)+'%':'arbitraż kalendarzowy','wynika z VIX i VIX3M'],
      ['VXN minus VIX',signed(n-b,1)+' pkt'],['StressScore',fmt(stress.StressScore,0)+' / 100','heurystyka witryny, nie prawdopodobieństwo']]);
    $('transfer').disabled=!data;
    if(!H.NDX||!H.SPX) return;
    const cell=(s,iv,d)=>s>0?'±'+fmt(s*iv/100*Math.sqrt(d/252),s>1000?0:2)+' ('+fmt(iv*Math.sqrt(d/252),1)+'%)':'wpisz kurs';
    table('moves',['Rynek','1 sesja','5 sesji','21 sesji'],[['NDX',last('NDX'),n],['SPX',last('SPX'),b],['QQQ',num('qqq'),n],['SPY',num('spy'),b]].map(([k,s,iv])=>[{text:k,cls:'dlq-key'},...[1,5,21].map(d=>cell(s,iv,d))]));
    metrics('vrp',[['NDX',n],['SPX',b]].flatMap(([k,iv])=>{const x=column(k);if(!x) return [];const r=realized(x).at(-1);return [['Premia '+k,signed(iv-r,1)+' pp','implikowana '+fmt(iv,1)+' minus zrealizowana 20 sesji '+fmt(r,1)]];}));
  }

  /* ---------- Makro i geopolityka ---------- */
  // Prosty filtr słów rynkowych. Nagłówek bez żadnego z nich trafia pod wyłączony przełącznik.
  const MARKET=/stock|equit|nasdaq|s&p|market|yield|treasur|bond|\bfed\b|federal reserve|fomc|ecb|central bank|rate|inflation|cpi|jobs|payroll|tariff|sanction|oil|opec|hormuz|gold|dollar|\bai\b|chip|nvidia|apple|microsoft|amazon|meta\b|alphabet|google|tesla|earnings|recession|china|taiwan|iran|russia|ukrain|israel|truce|strike|missile|bitcoin|crypto/i;
  const matters=i=>Number(MARKET.test(i.title+' '+i.summary));
  function wire(top=false){
    const target=$(top?'top':'wire'), term=$('search').value.toLowerCase().trim();
    target.replaceChildren();
    const rows=(news?.items||[]).filter(i=>/^https:\/\//.test(i.url)&&(top||(!$('topic').value||$('topic').value===i.topic)&&
      (!$('source').value||$('source').value===i.source)&&(!$('relevant').checked||matters(i))&&(i.title+' '+i.summary).toLowerCase().includes(term)));
    if(top) rows.sort((a,b)=>matters(b)-matters(a)||b.risk-a.risk||(a.published_utc<b.published_utc?1:-1));
    for(const item of rows.slice(0,top?7:35)){
      const link=el(target,'a');
      link.href=item.url;link.rel='noopener noreferrer';link.target='_blank';
      el(link,'b',item.topic.replace('_',' / ')).dataset.risk=item.risk;
      // Źródło ucina tytuły na 140. znaku, więc niepełne ostatnie słowo odpada.
      const text=el(link,'span',item.title.length<140?item.title:item.title.replace(/\s+\S*$/,'...'));
      if(!top) el(text,'small',[item.source.replace('_',' '),item.summary].filter(Boolean).join(' · '));
      el(link,'time',pl(item.published_utc));
    }
    if(!rows.length) el(target,'p',news?'Brak nagłówków dla tego filtra.':'Brak danych.');
  }
  for(const id of ['topic','source','search','relevant']) $(id).oninput=()=>wire();
  function curves(){
    const c=snap.data.CURVE, ust=health.UST?.seed?[]:(macro?.sources.UST?.history||[]);
    const own=c?{days:c.dates,a:c.series.DGS2,b:c.series.DGS10}:{days:ust.map(r=>r[0]),a:ust.map(r=>r[1]['2Y']),b:ust.map(r=>r[1]['10Y'])};
    if(own.days.length>3){
      const ok=own.days.map((_,i)=>i).filter(i=>finite(own.a[i])&&finite(own.b[i])), pick=x=>ok.map(i=>x[i]);
      V.line('curve',{labels:pick(own.days),series:[{name:'10Y',values:pick(own.b),tone:'ink',width:2},{name:'2Y',values:pick(own.a),tone:'ink2',dash:[6,3]}],format:v=>fmt(v,2)+'%'});
      V.line('spread',{labels:pick(own.days),series:[{name:'',values:ok.map(i=>100*(own.b[i]-own.a[i])),tone:'ink'}],refs:[{value:0,name:'inwersja poniżej zera'}],format:v=>fmt(v,0)+' pb'});
    }else for(const id of ['curve','spread']) V.blank(id,'BRAK DANYCH');
    const ratio=new Map(H.VIX3M||[]), both=(H.VIX||[]).filter(r=>ratio.has(r[0]));
    const long=c?c.dates.map((d,i)=>[d,c.series.VIXCLS[i],c.series.VXVCLS[i],c.series.VXNCLS[i]]).filter(r=>r.slice(1).every(finite)):[];
    const rows=long.length>both.length?long:both.map(([d,v])=>[d,v,ratio.get(d),new Map(H.VXN||[]).get(d)]);
    if(rows.length>3){
      V.line('ratio',{labels:rows.map(r=>r[0]),series:[{name:'',values:rows.map(r=>r[1]/r[2]),tone:'ink',width:2}],refs:[{value:1,name:'próg backwardation',tone:'warn'}],format:v=>fmt(v,2)});
      V.line('vxn-line',{labels:rows.map(r=>r[0]),series:[{name:'VXN',values:rows.map(r=>r[3]),tone:'ink'},{name:'VIX',values:rows.map(r=>r[1]),tone:'ink2',dash:[6,3]}],format:v=>fmt(v,0)});
    }else for(const id of ['ratio','vxn-line']) V.blank(id,'BRAK DANYCH');
  }
  function geo(){
    const g=snap.data.GEO;
    if(g){
      const themes=Object.entries(g.themes).map(([name,rows])=>({name,rows,p:100*T.percentile(rows.map(r=>r[1]),rows.at(-1)[1])}));
      V.line('geo',{labels:themes[0].rows.map(r=>r[0]),series:themes.map((t,i)=>({name:t.name,values:t.rows.map(r=>r[1]),tone:t.p>=90?'warn':['ink','ink2','mut','line-strong'][i%4],dash:[[],[7,3],[2,3],[9,2,2,2]][i%4],width:t.p>=90?2.5:1.75})),format:v=>fmt(v,2)+'%',zero:true});
      set('geo-read',themes.map(t=>t.name+': percentyl '+fmt(t.p,0)).join(' · ')+'. Bursztyn oznacza uwagę większą niż w 90% dni z ostatnich miesięcy. To miara rozgłosu, a skutków nie mierzy.');
    }else{V.blank('geo','BRAK DANYCH GDELT');set('geo-read','');}
    const u=snap.data.CURVE, epu=(u?.series.USEPUINDXD||[]).map((v,i)=>[u.dates[i],v]).filter(r=>finite(r[1]));
    if(epu.length>60){
      const smooth=epu.slice(6).map((r,i)=>[r[0],mean(epu.slice(i,i+7).map(x=>x[1]))]), x=smooth.map(r=>r[1]);
      V.line('epu',{labels:smooth.map(r=>r[0]),series:[{name:'',values:x,tone:'ink'}],format:v=>fmt(v,0)});
      set('epu-read','Teraz '+fmt(x.at(-1),0)+' punktów, percentyl '+fmt(rank(x),0)+' z ostatniego roku. Średnia z lat 1985-2009 to 100.');
    }else{V.blank('epu','BRAK DANYCH FRED');set('epu-read','');}
  }
  function economy(){
    if(!macro||!data) return;
    const l=data.levels, ok=k=>!health[k]?.seed, given=(k,v)=>ok(k)?v:'brak', c=macro.credit_stress;
    metrics('liquid',[['SOFR',given('SOFR',fmt(l.SOFR)+'%'),'koszt finansowania pod zastaw obligacji'],['EFFR',given('EFFR',fmt(l.EFFR)+'%')],
      ['SOFR minus IORB',given('IORB',fmt(data.sofr_iorb)+' pb'),'dodatni oznacza napięcie w repo'],['Konto Skarbu TGA',given('TGA',fmt(l.TGA/1000,0)+' mld USD')],
      ['ON RRP',given('RRP',fmt(l.RRP)+' mld USD')],['Krzywa 10Y minus 3M',given('UST',fmt(data['3m10y'],0)+' pb')],
      ['Realna stopa 10Y',given('TIPS',fmt(l.TIPS['10Y'])+'%'),'TIPS'],['HY OAS',given('BAMLH0A0HYM2',fmt(c.hy_oas_bp,0)+' pb'),'premia kredytowa'],
      ['Indeks stresu STLFSI4',given('STLFSI4',fmt(c.stlfsi4,2)),'powyżej zera stres większy niż przeciętnie']]);
    table('auctions',['Termin','Data','Rentowność','Popyt / podaż','Przyjęto, mld USD'],(ok('Auctions')?data.auctions:[]).slice().sort((a,b)=>a.auction_date<b.auction_date?1:-1).slice(0,9)
      .map(a=>[{text:a.term,cls:'dlq-key'},a.auction_date,finite(a.high_yield)?fmt(a.high_yield,3)+'%':'plan',finite(a.bid_to_cover_ratio)?fmt(a.bid_to_cover_ratio)+'x':'',finite(a.total_accepted)?fmt(a.total_accepted/1e9,0):'']));
    const rows=[['CPI r/r','cpi_yoy_pct','%','Zmiana cen koszyka konsumenta przez rok.'],['Core CPI r/r','core_cpi_yoy_pct','%','Bez żywności i energii.'],['Core PCE r/r','core_pce_yoy_pct','%','Miara inflacji używana przez Fed.'],
      ['NFP','nfp_change_k',' tys.','Zmiana liczby etatów poza rolnictwem.'],['Bezrobocie','unrate_pct','%','Udział osób bez pracy wśród aktywnych.'],['PKB','real_gdp_qoq_saar_pct','%','Kwartał w tempie rocznym, realnie.'],['Fed Funds','fedfunds_pct','%','Średnia stopa miesiąca.']];
    $('scorecard').replaceChildren();
    for(const [label,k,unit,detail] of rows){
      const p=macro.macro_pulse[k], there=p&&ok(p.source), cell=el($('scorecard'),'div');
      el(cell,'span',label);el(cell,'strong',there?fmt(p.value)+unit:'brak').dataset.cert=there?'fact':'none';
      el(cell,'small',detail);el(cell,'small',there?'okres '+p.as_of.slice(5,7)+'.'+p.as_of.slice(0,4):'seria niedostępna w tej migawce','dlq-date');
    }
  }

  /* ---------- Studnia ---------- */
  const CRS={MNQ:{30:.88,60:.82,point:2,index:'NDX'},ES:{30:.9,60:.86,point:50,index:'SPX'}};
  let rsManual=false, rsSource='';
  function rs60(){
    if(rsManual) return;
    const m=$('well-market').value, share=snap.data.CLOCK?.share, s=m==='ES'?last('SPX'):spot()?.value, iv=m==='ES'?last('VIX'):vxn();
    if(!s||!iv) return;
    if(m==='MNQ'&&share){
      // W trakcie sesji bierzemy najbliższą godzinę, a poza nią pierwszą godzinę po otwarciu.
      const g=T.globex(new Date()), now=(Date.now()-g.start)/60000, from=now>930&&now<1260?now:930, at=x=>clockTime(g.start+x*60000);
      $('well-rs').value=(s*daily()*Math.sqrt(T.portion(share,from,from+60))).toFixed(1);
      rsSource='RS60 z Doby NQ dla godziny '+at(from)+'-'+at(from+60)+' PL. Wklej świece M1, aby policzyć je z rynku.';
      return;
    }
    $('well-rs').value=(s*iv/100*Math.sqrt(60/390/252)).toFixed(1);
    rsSource='RS60 przybliżone z '+(m==='ES'?'VIX':'VXN')+' '+fmt(iv,1)+'% dla przeciętnej godziny sesji. Wklej świece M1, aby policzyć je z rynku.';
  }
  function wellPanel(){
    rs60();
    const market=CRS[$('well-market').value], minutes=num('well-h'), a=num('well-sl'), rs=num('well-rs'), cost=num('well-cost');
    if(!(a>0&&rs>0&&cost>=0)) return set('well-out','Sprawdź zakresy parametrów.');
    const c=market[minutes], sigma=c*rs*Math.sqrt(minutes/60), end=T.barrierRace(a,sigma), z=t=>sigma*Math.sqrt(t)/(3*a), be=s=>T.breakEven(s,market.point,cost);
    set('well-basis',(rsSource||'RS60 wpisane ręcznie.')+' c_rs = '+fmt(c)+', sigma okna = '+fmt(sigma,1)+' pkt.');
    metrics('well-out',[['P(stop pierwszy)',pct(end.sl)],['P(cel pierwszy)',pct(end.tp)],['P(żadna bariera)',pct(end.none)],['Próg rentowności BE',pct(be(a)),'dla TP = 2 x SL i kosztu '+fmt(cost)+' USD']]);
    table(el($('well-out'),'div','','dlq-scroll'),['Stop','P(stop)','P(cel)','P(w grze)','BE'],[15,25,53].map(s=>{const r=T.barrierRace(s,sigma);return [s+' pkt',pct(r.sl),pct(r.tp),pct(r.none),pct(be(s))];}));
    V.well('well',{a,minutes,race:t=>t?T.barrierRace(a,sigma*Math.sqrt(t)):{sl:0,tp:0,none:1},density:(u,t)=>T.wellDensity(u,Math.max(.02,z(t))),
      labels:{tp:'+'+fmt(2*a,1)+' pkt',sl:'-'+fmt(a,1)+' pkt',entry:'wejście'}});
    const share=[end.tp,end.none,end.sl].map(p=>100*p), whole=share.map(Math.floor);
    while(sum(whole)<100) whole[share.map((s,i)=>s-whole[i]).reduce((b,v,i,l)=>v>l[b]?i:b,0)]++;
    const box=$('well-dots');box.replaceChildren();
    ['tp','none','sl'].forEach((k,i)=>{for(let j=0;j<whole[i];j++) el(box,'i').dataset.end=k;});
    const text='Na 100 takich wejść bez przewagi: '+whole[0]+' dotyka celu, '+whole[2]+' stopa, a '+whole[1]+' po '+minutes+' minutach wciąż jest w grze.';
    let lo=0, hi=1;
    if(end.none<.5){for(let i=0;i<30;i++){const mid=(lo+hi)/2;if(T.barrierRace(a,sigma*Math.sqrt(mid)).none>.5) lo=mid; else hi=mid;}}
    set('well-freq',text+(end.none<.5?' Połowa rozstrzyga się w pierwsze '+fmt(hi*minutes,1)+' min.':''));box.setAttribute('aria-label',text);
  }
  for(const id of ['well-h','well-sl','well-cost']) $(id).oninput=wellPanel;
  $('well-market').oninput=()=>{rsManual=false;$('well-cost').value=$('well-market').value==='ES'?'4.50':'3.88';wellPanel();};
  $('well-rs').oninput=()=>{rsManual=true;rsSource='';wellPanel();};
  $('well-read').onclick=()=>{
    const bars=$('well-csv').value.trim().split(/\r?\n/).map(r=>r.split(/[,;\t ]+/).map(Number));
    const good=bars.length===60&&bars.every(b=>b.length===4&&b.every(x=>x>0)&&b[1]>=Math.max(b[0],b[3])&&b[2]<=Math.min(b[0],b[3]));
    if(!good) return set('well-basis','Potrzebne 60 wierszy open, high, low, close z poprawnymi ekstremami.');
    rsManual=true;$('well-rs').value=(T.rogersSatchell(bars)*bars.at(-1)[3]).toFixed(2);rsSource='RS60 policzone z wklejonych 60 świec M1.';wellPanel();
  };

  /* ---------- Konto prop ---------- */
  const valid=ids=>ids.every(k=>$(k).value&&$(k).checkValidity());
  let mcSeed=19;
  const PROP=['risk','size','wr','rr','limit','dll','target','trades','days','cons','tail','fee'];
  function monte(){
    if(!valid(PROP)) return set('results','Sprawdź zakresy parametrów.');
    const lots=num('size'), base={seed:mcSeed,risk:num('risk')*2*lots,cost:3.88*lots,win:num('wr')/100,rr:num('rr'),dd:num('limit'),dll:num('dll'),target:num('target'),trades:num('trades'),days:num('days'),
      consistency:num('cons')/100,fee:num('fee')}, runs=[['SL zawsze dotrzymany',0],['SL złamany w '+fmt(num('tail'),1)+'% transakcji',num('tail')/100]].map(([name,pTail])=>({name,...Q.runPropMonteCarlo({...base,pTail})[1],label:name}));
    evidence(base);
    V.line('curves',{labels:runs[0].curve.map((_,i)=>'dzień '+i),series:runs.map((r,i)=>({name:i?'złamany':'dotrzymany',values:r.curve.map(v=>100*v),tone:i?'warn':'ink',dash:i?[6,3]:[],width:2})),min:0,format:v=>fmt(v,0)+'%'});
    table('results',['Dyscyplina','Zaliczenie','Ruina','Czas minął','Podejść na zaliczenie','Opłaty na zaliczenie'],runs.map(r=>[r.label,pct(r.pass),pct(r.ruin),pct(r.timeout),r.pass?fmt(1/r.pass,1):'poza zasięgiem',r.pass?fmt(base.fee/r.pass,0)+' USD':'']));
  }
  // Ile transakcji odróżnia zadeklarowaną trafność od progu rentowności: test jednostronny 5%, moc 80%.
  function evidence(b){
    const p=b.win, zero=(b.risk+b.cost)/(b.risk*(1+b.rr)), edge=p-zero, net=(b.rr*b.risk-b.cost)/(b.risk+b.cost), kelly=p-(1-p)/net;
    const n=edge>0?((1.645*Math.sqrt(zero*(1-zero))+.842*Math.sqrt(p*(1-p)))/edge)**2:Infinity, mean=p*b.rr*b.risk-(1-p)*b.risk-b.cost;
    metrics('evidence',[['Próg rentowności po kosztach',pct(zero),'przy TP = '+fmt(b.rr,1)+' x SL'],['Średni wynik transakcji',signed(mean,2)+' USD'],
      ['Transakcji, by odróżnić przewagę od szczęścia',finite(n)?fmt(Math.ceil(n),0):'brak przewagi',finite(n)?'około '+fmt(n/b.trades/21,1)+' miesiąca przy '+b.trades+' transakcjach dziennie':'trafność leży poniżej progu'],
      ['Kelly liczony od bufora DD',kelly>0?fmt(kelly*b.dd,0)+' USD':'0 USD','Twoje ryzyko: '+fmt(b.risk+b.cost,0)+' USD na transakcję. Pełny Kelly zakłada, że trafność znasz dokładnie.']]);
  }
  for(const id of PROP) $(id).oninput=monte;
  $('mc-run').onclick=()=>{mcSeed++;monte();};

  /* ---------- Korelacje po odszumieniu ---------- */
  function heat(){
    if(!cross||health.UST?.seed){for(const id of ['heat','spectrum']) V.blank(id,'BRAK DANYCH');return;}
    const m=cross[$('window').value], a=m[$('clean').value], n=cross.labels.length;
    V.lattice('heat',{rows:n,cols:n,left:58,top:22,value:(i,j)=>[.06+.94*Math.abs(a[i][j]),a[i][j]>=0?'est':'warn'],rowLabel:i=>cross.labels[i],colLabel:j=>cross.labels[j].slice(0,4),
      read:(i,j)=>cross.labels[i]+' i '+cross.labels[j]+'\nkorelacja '+fmt(a[i][j],3)});
    V.line('spectrum',{labels:m.eigenvalues.map((_,i)=>'stan '+(i+1)),series:[{name:'',values:m.eigenvalues,tone:'est',width:2}],refs:[{value:m.lambda_plus,name:'granica szumu',tone:'warn'}],zero:true,format:v=>fmt(v,1)});
    metrics('spectrum-info',[['Stany powyżej szumu',String(m.eigenvalues.filter(x=>x>m.lambda_plus).length),'reszta mieści się w granicy Marchenki-Pastura'],['Pierwszy stan zbiera',pct(m.AR1),'lawenda: korelacja dodatnia, bursztyn: ujemna']]);
    table('table',['Para','Korelacja'],a.flatMap((r,i)=>r.slice(0,i).map((v,j)=>[cross.labels[i]+' / '+cross.labels[j],fmt(v,3)])));
  }
  $('window').onchange=$('clean').onchange=heat;

  /* ---------- Physics Lab ---------- */
  function known17(){
    const c=cal();
    if(!c){for(const id of ['echo','pit']) V.blank(id,'BRAK HISTORII');for(const id of ['echo-read','pit-read','race']) set(id,'');return;}
    const {ret,size,noise}=c.memory, fade=size.findIndex(v=>v<noise);
    V.line('echo',{labels:ret.map((_,i)=>i+1),series:[{name:'wielkość',values:size,tone:'est',width:2},{name:'kierunek',values:ret,tone:'ink',width:1.75}],
      refs:[{value:noise,name:'granica szumu'},{value:-noise}],zero:true,format:v=>fmt(v,2)});
    set('echo-read','Kierunek: '+signed(ret[0],2)+' nazajutrz, a potem szum. Wielkość ruchu: '+signed(size[0],2)+' nazajutrz i ślad przez '+(fade<0?'ponad 60':fade)+
      ' sesji. Rynek pamięta, jak mocno się ruszał, a prawie nie pamięta, w którą stronę. Skok VXN wygasa o połowę w '+fmt(c.halflife,0)+' sesji.');
    const h=horizons[horizon], plainPit=c.cover[h].pit, e=engine(), own=e?.h[h], pit=own?.pit||plainPit, q=c.cover[1].q, sharp=x=>Math.max(...x.map(v=>Math.abs(v-1)));
    V.columns('pit',{values:pit,ghost:own?plainPit:[],labels:pit.map((_,i)=>i===0?'krach':i===10?'bez zmian':i===19?'rajd':''),format:v=>fmt(v,1),ref:{value:1,name:'idealna prognoza'},
      read:i=>'przedział '+5*i+'-'+5*(i+1)+'% prognozy\n'+(own?'silnik: wpada '+fmt(5*pit[i],1)+'%\n':'')+'wzór: wpada '+fmt(5*plainPit[i],1)+'%\npowinno 5%'});
    set('pit-read',(own?'Słupki to silnik, białe kreski to wzór z VXN. ':'')+'Horyzont '+(h===1?'1 sesji':h+' sesji')+'. Najgorszy przedział odbiega od ideału o '+(own?pct(sharp(pit),0)+' w silniku i ':'')+pct(sharp(plainPit),0)+' we wzorze. Najgorszy 1% dni to spadek ponad '+fmt(-q[1],1)+' sigmy, najlepszy 1% to wzrost ponad '+fmt(q[99],1)+'.');
    if(!e){set('race','Brak historii prognoz w migawce.');set('race-read','');return;}
    const NAME={own:'Silnik terminala',twin:'100 najbardziej podobnych dni',vxn:'Wzór Gaussa z VXN',rv:'Wzór Gaussa ze zmiennością 20 sesji'}, rows=e.race.rows.slice().sort((a,b)=>a.crps-b.crps);
    table('race',['Prognoza','Błąd CRPS, pb','Lepiej od wzoru z VXN','Statystyka t','Trafia zakresem 68%','Trafia zakresem 95%'],rows.map(r=>[{text:NAME[r.id],cls:'dlq-key'},fmt(r.crps,1),
      r.t===null?'':signed(100*r.gain,1)+'%',r.t===null?'':fmt(r.t,1),pct(r.one),pct(r.two)]));
    set('race-read',e.race.n+' okien po 5 sesji od '+e.h[5].since.slice(0,4)+' roku, bez wspólnych dni. Każda metoda znała tylko przeszłość. Mniejszy błąd jest lepszy, a t poniżej 2 nie dowodzi niczego. Zysk jest mały, bo większości ruchu nie da się przewidzieć. Liczy się to, że zakres 68% naprawdę łapie około 68%.');
  }
  let vwapTimer;
  function vwap(){
    for(const id of ['vwap-first','vwap-stop']) $(id).previousElementSibling.textContent=$(id).value;
    clearTimeout(vwapTimer);
    vwapTimer=setTimeout(()=>{
      const r=T.vwapIllusion({first:num('vwap-first')/100,stop:num('vwap-stop'),paths:6000,keep:26,cost:.02});
      const step=r.samples.map(p=>p.filter((_,i)=>i%6===0).map(([x,v])=>x-v));
      V.line('vwap',{labels:step[0].map((_,i)=>{const m=570+i*6;return Math.floor(m/60)+':'+String(m%60).padStart(2,'0');}),
        series:step.map(values=>({name:'',values,tone:'mut',alpha:.4,width:1})),refs:[{value:0,name:'VWAP',tone:'est'}],format:v=>fmt(v,1)+'σ'});
      kpis('vwap-kpi',[['Powrót do VWAP po 10:00',pct(r.touch),'błąd standardowy '+fmt(100*r.touchSe,2)+' pp'],['Trafność ze stopem',pct(r.win),'ta sama reguła, twardy stop'],
        ['Wynik brutto',signed(r.mean,3)+'σ','plus minus '+fmt(1.96*r.se,3)],['Wynik po koszcie 0,02σ',signed(r.net,3)+'σ','na jedno wejście']]);
      set('vwap-text','Bez stopa trafność wynosi '+pct(r.touch)+', a średni wynik '+signed(r.free,3)+'σ, czyli zero w granicy błędu. Rzadkie dni bez powrotu oddają cały zysk z częstych małych wygranych.');
    },60);
  }
  $('vwap-first').oninput=$('vwap-stop').oninput=vwap;
  function orb(){
    const x=num('orb-x'), p=T.orb(x,0,100), box=$('orb-bar');
    $('orb-x').previousElementSibling.textContent=x;
    box.replaceChildren();
    for(const [v,k] of [[1-p,'low'],[p,'high']]){const i=el(box,'i',v>.12?pct(v,0):'');i.dataset.side=k;i.style.flexGrow=v;}
    set('orb-text','Cena leży w '+x+'% zakresu. Wybicie górą nastąpi pierwsze z szansą '+pct(p,0)+', dołem '+pct(1-p,0)+'. Bez żadnej wiedzy o rynku.');
    box.setAttribute('aria-label',$('orb-text').textContent);
  }
  $('orb-x').oninput=orb;
  function impact(){
    const q=num('impact-q'), iv=vxn(), s=spot()?.value, daily=iv?iv/Math.sqrt(252):1, xs=Array.from({length:81},(_,i)=>i/4);
    $('impact-q').previousElementSibling.textContent=fmt(q,1);
    V.line('impact',{labels:xs.map(x=>fmt(x,2)+'%'),series:[{name:'pierwiastek',values:xs.map(x=>T.squareRootImpact(x/100,daily)),tone:'est',width:2},{name:'liniowe',values:xs.map(x=>daily*x/100),tone:'mut',dash:[6,3]}],format:v=>fmt(v,2)+(iv?'%':'σ')});
    const m=T.squareRootImpact(q/100,daily), half=T.squareRootImpact(q/200,daily);
    set('impact-text','Zlecenie '+fmt(q,1)+'% wolumenu przesuwa cenę o około '+fmt(m,2)+(iv?'%':'σ')+(s&&iv?' ('+fmt(s*m/100,0)+' pkt NDX)':'')+'. Pierwsza połowa robi '+pct(half/m,0)+' tego ruchu. Stała Y = 1 to założenie rzędu wielkości.');
  }
  $('impact-q').oninput=impact;
  const BOOK=['b0','bs0','a0','as0','b1','bs1','a1','as1'];
  function ofi(){
    const v=BOOK.map(num), a={bid:v[0],bidSize:v[1],ask:v[2],askSize:v[3]}, b={bid:v[4],bidSize:v[5],ask:v[6],askSize:v[7]};
    if(!v.every(finite)||a.bid>=a.ask||b.bid>=b.ask) return set('ofi-out','Bid musi leżeć poniżej ask w obu stanach.');
    const r=T.ofiStep(a,b), depth=(a.bidSize+a.askSize+b.bidSize+b.askSize)/4;
    metrics('ofi-out',[['dBid',signed(r.dBid,0)],['dAsk',signed(r.dAsk,0)],['OFI kroku',signed(r.ofi,0),'dBid - dAsk'],['Ruch w modelu liniowym',signed(r.ofi/(2*depth),2)+' ticka','OFI / (2 x średnia głębokość '+fmt(depth,1)+')']]);
  }
  for(const id of BOOK) $(id).oninput=ofi;
  function split(){
    const o=num('fs-ofi'), d=num('fs-depth'), r=T.flowSplit(100,100,o,d);
    $('fs-ofi').previousElementSibling.textContent=o;$('fs-depth').previousElementSibling.textContent=d;
    metrics('fs-out',[['Presja, ln(OFI)',signed(r.pressure,2)],['Kruchość, ln(1 / głębokość)',signed(r.fragility,2)],['Razem, ln(ruch)',signed(r.total,2),'suma obu składników']]);
    set('fs-text','Ruch jest '+fmt(Math.exp(r.total),2)+'x większy niż w oknie odniesienia. '+(Math.abs(r.pressure)>Math.abs(r.fragility)?'Więcej wnosi presja zleceń.':'Więcej wnosi głębokość arkusza.'));
  }
  $('fs-ofi').oninput=$('fs-depth').oninput=split;
  let orderSeed=5, orders=null;
  function paradox(){
    orders??=T.metaorders({seed:orderSeed});
    const lags=[1,2,4,8,16,32,64,128,256], vr=k=>lags.map(l=>T.varianceRatio(orders[k],l));
    V.line('memory',{labels:orders.memory.slice(1).map((_,i)=>i+1),series:[{name:'',values:orders.memory.slice(1),tone:'est',width:2}],refs:[{value:1.96/Math.sqrt(orders.signs.length),name:'granica szumu'}],zero:true,format:v=>fmt(v,2)});
    const a=vr('permanent'), b=vr('surprise');
    V.line('vr',{labels:lags,series:[{name:'cały przepływ',values:a,tone:'warn',width:2},{name:'zaskoczenie',values:b,tone:'est',width:2}],refs:[{value:1,name:'czysta dyfuzja'}],format:v=>fmt(v,1)});
    set('paradox-text','Po 64 zleceniach iloraz wynosi '+fmt(a[6],1)+' dla całego przepływu i '+fmt(b[6],2)+' dla zaskoczenia.');
  }
  $('paradox-run').onclick=()=>{orderSeed++;orders=null;paradox();};
  function tapeState(){
    const t=snap.data.TAPE;
    if(!t){V.blank('state-map','BRAK SESJI NQ');set('state-count','Brak odczytu świec NQ.');$('state-rare').replaceChildren();return;}
    const rows=t.bins.map(([at,kr,kv,range,volume])=>({at,kr,kv,range,volume,...T.marketState(kr,kv,t.sessions)}));
    V.quadrant('state-map',{names:['Wysiłek bez efektu','Ekspansja','Próżnia','Cisza'],points:rows.map(r=>({x:1-r.kv/t.sessions,y:1-r.kr/t.sessions,rare:r.rarity>t.sessions})),
      read:i=>{const r=rows[i];return r.at+' ET · '+r.name+'\nzasięg '+fmt(r.range)+' pkt, wolumen '+fmt(r.volume,0)+'\nrzadkość: 1 na '+fmt(r.rarity,0);}});
    const count={};
    for(const r of rows) count[r.name]=(count[r.name]||0)+1;
    metrics('state-count',Object.entries(count).sort((a,b)=>b[1]-a[1]).map(([k,n])=>[k,n+' z '+rows.length]));
    table('state-rare',['Minuta ET','Stan','Zasięg','Wolumen','Rzadkość'],rows.slice().sort((a,b)=>b.rarity-a.rarity).slice(0,6).map(r=>[r.at,r.name,fmt(r.range),fmt(r.volume,0),'1 na '+fmt(r.rarity,0)]));
  }
  function instrument(transfer=false){
    if(!data) return;
    const name=$('instrument').value, [index,source,multiple]={MNQ:['NDX','VXN',2],NQ:['NDX','VXN',20],MES:['SPX','VIX',5],ES:['SPX','VIX',50],BTC:['BTC','RV30D',1]}[name];
    const btc=name==='BTC', level=btc?data.crypto.BTC.close:last(index), iv=btc?data.crypto.BTC.RV30D:transfer?num(source.toLowerCase()):last(source);
    if(!level||!iv) return set('basis','Brak danych bazowych. Ustaw sigmę ręcznie.');
    const sigma=Q.calcImpliedMove(level,iv,1,btc?365:252).points*multiple;
    $('sigma').max=Math.max(20000,Math.ceil(sigma));$('sigma').value=Math.round(sigma);
    set('basis',index+' '+fmt(level)+' · '+source+' '+fmt(iv)+'% · '+multiple+' USD/pkt · sigma dnia '+fmt(sigma,0)+' USD'+(transfer?' · ze scenariusza':''));
  }
  const SURV=['sl','duration','sigma','start','cost','drift','dd'];
  // Wariancja od wejścia do minuty m: dla indeksów z Doby NQ, dla BTC równo przez całą dobę, bez pomiaru profil U.
  function spread(start,m,sigma){
    const share=snap.data.CLOCK?.share;
    return $('instrument').value==='BTC'?sigma**2*m/1440:share?sigma**2*T.portion(share,930+start,930+start+m):Q.intradayUShapeVariance(start,m,sigma);
  }
  const alive=m=>Q.stopSurvivalSingle(num('sl')-num('cost'),1,Math.sqrt(spread(num('start'),m,num('sigma'))),num('drift')*m/390);
  function physics(){
    const L=num('sl')-num('cost'), sigma=num('sigma'), drift=num('drift'), start=num('start');
    $('duration').max=390-start;
    const duration=num('duration'), one=[], two=[], minutes=[];
    for(const id of SURV) $(id).previousElementSibling.textContent=$(id).value;
    for(let i=0;i<=60;i++){
      const m=duration*i/60, sd=Math.sqrt(spread(start,m,sigma));
      minutes.push(fmt(m,0)+' min');one.push(100*alive(m));two.push(100*Q.stopSurvivalDouble(L,1,sd));
    }
    set('survival',fmt(one[60],1)+'% po '+duration+' min');
    V.line('surv',{labels:minutes,series:[{name:'stop',values:one,tone:'est',width:2},{name:'dwie bariery',values:two,tone:'mut',dash:[6,3]}],min:0,max:100,format:v=>fmt(v,0)+'%'});
    const now=new Date(), ny=Q.localParts(now,'America/New_York'), at=new Date(+now+(570+start-ny.minutes)*60000), et=Q.localParts(at,'America/New_York');
    set('profile','Start '+et.hour+':'+et.minute+' ET, '+pl(at)+' PL. Sigma '+fmt(sigma,0)+' USD.');
    set('hit','TP 1,5R przed SL bez limitu czasu: '+pct(Q.pHitTpBeforeSl(1.5*num('sl'),num('sl'),num('cost'),drift,sigma))+'.');
    metrics('buffer',[['Udział SL w buforze',pct(num('sl')/num('dd'))],['Pełne stopy w buforze',String(Math.floor(num('dd')/num('sl')))],['Bufor / sigma dnia',fmt(num('dd')/sigma)+'x']]);
    $('prop').search=new URLSearchParams({risk:num('sl'),sl:num('sl'),dd:num('dd')});
  }
  let fakeSeed=42, fake;
  function generate(){
    fake=Q.generateFake2({seed:fakeSeed,strategy:$('strategy').value});
    const count=Math.floor($('candles').clientWidth/11);
    V.candles('candles',fake.bars.slice(fake.split-count,fake.split+count),count);
    metrics('proof',[[$('strategy').value+' na próbie uczącej i testowej',pct(fake.IS)+' / '+pct(fake.OOS)],['Kurtoza',fmt(fake.kurtosis)],['Autokorelacja |r|',fmt(fake.acf,3)],['Dźwignia corr(r, h)',fmt(fake.leverage,3)]]);
  }
  $('fake-run').onclick=()=>{fakeSeed++;generate();};
  $('strategy').onchange=generate;

  /* ---------- Audyt ---------- */
  let calibration, origins='';
  function reliability(){
    try{
      const pairs=$('pairs').value.trim().split(/\r?\n/).map(row=>{
        const parts=row.split(/[,; \t]/).map(s=>s.trim());
        if(parts.length!==2||parts.includes('')) throw Error();
        return parts.map(Number);
      });
      calibration=Q.calcCalibration(pairs);
      const s=$('reliability'), w=Math.max(260,Math.round(s.getBoundingClientRect().width)), x=p=>32+(w-48)*p, y=p=>216-202*p;
      s.replaceChildren();s.setAttribute('viewBox','0 0 '+w+' 245');
      const line=(x1,y1,x2,y2,stroke,width=1)=>node(s,'line',{x1,y1,x2,y2,stroke,'stroke-width':width});
      for(let i=0;i<=4;i++){
        const p=i/4;line(x(0),y(p),x(1),y(p),'var(--line)');
        node(s,'text',{x:0,y:y(p)+4},fmt(p));node(s,'text',{x:x(p),y:239,'text-anchor':'middle'},fmt(p));
      }
      line(x(0),y(0),x(1),y(1),'var(--mut)');
      for(const b of calibration.bins){line(x(b.p),y(b.low),x(b.p),y(b.high),'var(--est)',2);node(s,'circle',{cx:x(b.p),cy:y(b.o),r:4.5,fill:'var(--ink)'});}
      const c=calibration;
      metrics('cal',[['Dane na wykresie',origins],['Błąd Briera',fmt(c.Brier,3),'rozrzut wyników '+fmt(c.UNC,3)+' + błąd kalibracji '+fmt(c.REL,3)+' - rozdzielczość '+fmt(c.RES,3)],
        ['Lepiej od stałej prognozy o',pct(c.BSS),'0% znaczy, że prognozy nic nie wnoszą'],['Średni błąd kalibracji',pct(c.ECE),'LogLoss '+fmt(c.LogLoss,3)]]);
    }catch{$('reliability').replaceChildren();set('cal','W każdym wierszu wpisz np. 0.7,1');}
  }
  function plot(name,pairs){origins=name;$('pairs').value=pairs.map(p=>p.join(',')).join('\n');reliability();}
  const example=good=>plot('przykład, nie wynik',[1,3,5,7,9].flatMap(k=>Array.from({length:20},(_,i)=>[k/10,Number(i<(good?2*k:5+k))])));
  $('good').onclick=()=>example(true);$('bad').onclick=()=>example(false);
  $('cal-run').onclick=()=>{origins='wklejone pary';reliability();};

  /* ---------- Dziennik prognoz: zapis tylko w tej przeglądarce ---------- */
  const STORE='dlq-journal';
  function entries(){
    try{return JSON.parse(localStorage.getItem(STORE)||'[]').filter(e=>[e.K,e.n,e.p,e.model,e.S].every(finite)&&e.made&&e.due);}catch{return [];}
  }
  function keep(list){
    try{localStorage.setItem(STORE,JSON.stringify(list));}catch{throw Error('Przeglądarka nie pozwala zapisać dziennika.');}
  }
  const hit=e=>Number(e.close>e.K), brier=(list,k)=>mean(list.map(e=>(e[k]-hit(e))**2));
  // Wynik wpisujemy z zamknięcia NDX w dniu terminu i zostawiamy na stałe, bo migawka sięga tylko rok wstecz.
  function settle(){
    const close=new Map(H.NDX||[]), list=entries(), ready=list.filter(e=>!finite(e.close)&&close.has(e.due));
    if(!ready.length) return;
    for(const e of ready) e.close=close.get(e.due);
    try{keep(list);}catch{/* Bez prawa zapisu wynik policzymy ponownie przy następnym otwarciu. */}
  }
  function bet(K,n,p){
    const now=spot(), L=law();
    need(now&&L,'Brak NDX albo VXN.');
    need(K>0&&Number.isInteger(n)&&n>0&&n<=63&&p>=1&&p<=99,'Podaj poziom, liczbę sesji od 1 do 63 i szansę od 1 do 99, np. BET 28500 5 30.');
    const entry={made:now.day,due:now.day,S:now.value,K,n,p:p/100,model:1-L.below(n,Math.log(K/now.value))};
    for(let i=0;i<n;i++) entry.due=T.nextSession(entry.due);
    keep([...entries().filter(e=>!(e.made===entry.made&&e.due===entry.due&&e.K===K)),entry]);journal();
    return 'Zapisane. NDX powyżej '+fmt(K,0)+' na zamknięciu '+day(entry.due)+': Ty '+pct(entry.p,0)+', terminal '+pct(entry.model,0)+'.';
  }
  function journal(){
    const list=entries(), done=list.filter(e=>finite(e.close));
    if(!$('bet-level').value&&spot()) $('bet-level').value=Math.round(spot().value/100)*100;
    $('journal-save').disabled=!list.length;$('mine').disabled=!done.length;
    set('journal-read',!list.length?'Dziennik jest pusty. Możesz też wpisać w linii poleceń BET 28500 5 30.':!done.length?'Czeka na rozliczenie: '+list.length+'. Najbliższy termin: '+day(list.map(e=>e.due).sort()[0])+'.':
      'Rozliczone: '+done.length+' z '+list.length+'. Błąd Briera: Ty '+fmt(brier(done,'p'),3)+', terminal '+fmt(brier(done,'model'),3)+'. Mniej to lepiej.'+(done.length<30?' Przy mniej niż 30 rozliczeniach różnica może być przypadkiem.':''));
    if(!list.length) return $('journal').replaceChildren();
    const rows=list.slice().sort((a,b)=>a.due<b.due?1:-1);
    const t=table('journal',['Zapis','Pytanie','Ty','Terminal','Wynik',''],rows.map(e=>[day(e.made),'powyżej '+fmt(e.K,0)+' dnia '+day(e.due),pct(e.p,0),pct(e.model,0),finite(e.close)?(hit(e)?'tak':'nie')+', '+fmt(e.close,0):'czeka','']));
    rows.forEach((e,i)=>{
      const b=el(t.rows[i+1].cells[5],'button','Usuń');
      b.setAttribute('aria-label','Usuń prognozę powyżej '+fmt(e.K,0)+' na '+day(e.due));
      b.onclick=()=>{keep(entries().filter(x=>!(x.made===e.made&&x.due===e.due&&x.K===e.K)));journal();};
    });
  }
  function calibrate(){
    journal();
    const done=entries().filter(e=>finite(e.close));
    if($('pairs').value) reliability(); else if(done.length>4) $('mine').onclick(); else example(true);
  }
  $('mine').onclick=()=>plot('Twój dziennik',entries().filter(e=>finite(e.close)).map(e=>[e.p,hit(e)]));
  $('bet').onsubmit=e=>{
    e.preventDefault();
    try{set('journal-read',bet(num('bet-level'),num('bet-days'),num('bet-chance')));}catch(error){set('journal-read',error.message);}
  };
  $('journal-save').onclick=()=>{
    const rows=entries().map(e=>[e.made,e.due,e.K,e.S,e.p,e.model.toFixed(4),e.close??''].join(',')), a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob(['zapis,termin,poziom,ndx,ty,terminal,zamkniecie\n'+rows.join('\n')+'\n'],{type:'text/csv'}));
    a.download='dziennik-prognoz.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000);
  };
  const DSR=['sr','n','trials','skew','kurt','rho','vsr'];
  const fullDsr=()=>Q.calcFullDsr({sr:num('sr'),n:num('n'),trials:num('trials'),gamma_3:num('skew'),gamma_4:num('kurt'),rho_bar:num('rho'),V_sr:num('vsr')});
  function dsr(){
    if(!valid(DSR)||num('kurt')<num('skew')**2+1) return set('dsr','Sprawdź zakresy i warunek kurtoza ≥ 1 + skośność².');
    const v=fullDsr();
    metrics('dsr',[['DSR',pct(v.DSR)],['Próg Sharpe’a',fmt(v.benchmark,4),'tyle da najlepsza z losowych prób'],['Próby efektywne',fmt(v.effective,1)],['MinTRL',v.MinTRL===Infinity?'poza zasięgiem':fmt(v.MinTRL,0)]]);
  }
  for(const id of DSR) $(id).oninput=dsr;
  /* ---------- Zapieczętowane zapowiedzi ---------- */
  let chain=null;
  const SEEN='dlq-seal';
  async function verify(links){
    const text=new TextEncoder();
    let before='0'.repeat(64), bad=-1;
    for(let i=0;i<links.length&&bad<0;i++){
      const bytes=await crypto.subtle.digest('SHA-256',text.encode(before+'\n'+links[i].body));
      before=[...new Uint8Array(bytes)].map(b=>b.toString(16).padStart(2,'0')).join('');
      if(before!==links[i].hash) bad=i;
    }
    const entries=links.map(l=>JSON.parse(l.body));
    let seen=null;
    try{
      seen=JSON.parse(localStorage.getItem(SEEN));
      // Świadka aktualizujemy tylko wtedy, gdy nowy łańcuch przedłuża ten, który już znamy.
      if(bad<0&&(!seen||links[seen.n]?.hash===seen.hash)) localStorage.setItem(SEEN,JSON.stringify({n:links.length-1,hash:links.at(-1).hash,at:new Date().toISOString()}));
    }catch{seen=null;}
    return {links,entries,bad,seen,...T.settle(entries)};
  }
  const whole=()=>chain&&chain.bad<0&&(!chain.seen||chain.links[chain.seen.n]?.hash===chain.seen.hash);
  function seal(){
    if(!chain){
      kpis('seal-kpi',[['Łańcuch','brak','nie udało się odczytać albo sprawdzić rejestru','none']]);
      for(const id of ['seal-read','seal-table','seal-range','seal-walls']) set(id,'');
      return;
    }
    const {links,entries,bad,seen,rows,walls}=chain, told=entries.filter(e=>e.range);
    const score=h=>{
      const all=rows.filter(r=>r.h===h), done=all.filter(r=>r.hit!==null);
      return ['Trafienia, '+h+(h===1?' sesja':' sesji'),...(done.length?[done.filter(r=>r.hit).length+' z '+done.length,'cel: 68 na 100','fact']:['czeka',all.length?'pierwsze rozliczenie '+day(all[0].due):'','none'])];
    };
    kpis('seal-kpi',[['Łańcuch',whole()?'zgodny':'ZERWANY',whole()?'każda pieczęć się zgadza':bad>=0?'od wpisu '+bad:'nie zawiera pieczęci, którą znała ta przeglądarka','fact'],
      ['Zapowiedzi',fmt(told.length,0),told.length?'od '+day(told[0].day)+'.'+told[0].day.slice(0,4):'','fact'],
      ...[1,5,21].map(score),
      ['Test ścian GEX',walls.days+' z 250 sesji',walls.real[0]+walls.mirror[0]?'zatrzymane '+walls.real[1]+' z '+walls.real[0]+', odbicie '+walls.mirror[1]+' z '+walls.mirror[0]:'wynik dopiero po 250','fact']]);
    set('seal-read',!whole()?'Uwaga: rejestr został zmieniony po publikacji. Wyników poniżej nie należy traktować jako zapowiedzi.':
      seen?'Ta przeglądarka widziała wpis '+seen.n+' dnia '+pl(seen.at)+' i nadal znajduje go w łańcuchu bez zmian.':'Ta przeglądarka zapamiętała dziś pieczęć ostatniego wpisu. Przy następnej wizycie sprawdzi, czy nikt go nie zmienił.');
    const cell=(e,h)=>{
      const r=rows.find(r=>r.day===e.day&&r.h===h), band=fmt(r.lo,0)+' do '+fmt(r.hi,0);
      return {text:band+(r.hit===null?' · do '+day(r.due):r.hit?' · trafienie':' · pudło '+fmt(r.close,0)),cls:r.hit===false?'dlq-hot':''};
    };
    table('seal-table',['Wpis','Zapieczętowano UTC','Zamknięcie NDX','1 sesja','5 sesji','21 sesji','Put Wall','Call Wall','Pieczęć'],entries.map((e,i)=>[e,i]).filter(([e])=>e.range).slice(-12).reverse().map(([e,i])=>
      [{text:String(i),cls:'dlq-key'},when(e.made,'UTC'),day(e.day)+' · '+fmt(e.spot,0),cell(e,1),cell(e,5),cell(e,21),e.gex?.put?fmt(e.gex.put,0):'brak',e.gex?.call?fmt(e.gex.call,0):'brak',links[i].hash.slice(0,12)]));
    set('seal-range',entries[0].rules?.range||'');set('seal-walls',entries[0].rules?.walls||'');
  }
  let statusPick='';
  function ledger(){
    const term=$('ledger-search').value.toLowerCase().trim(), rows=[...$('ledger').children];
    for(const r of rows) r.hidden=!!(statusPick&&r.dataset.status!==statusPick)||!r.textContent.toLowerCase().includes(term);
    set('ledger-count',rows.filter(r=>!r.hidden).length+' z '+rows.length);
  }
  for(const b of $('ledger-filter').querySelectorAll('button')) b.onclick=()=>{
    statusPick=b.dataset.status;
    for(const t of $('ledger-filter').querySelectorAll('button')) t.setAttribute('aria-pressed',String(t===b));
    ledger();
  };
  $('ledger-search').oninput=ledger;
  function graves(){
    const box=$('graves'), rows=[...$('ledger').children];
    for(let i=0;i<+box.dataset.trials;i++){
      const n=el(box,'i'), r=rows[i];
      if(r){n.dataset.status=r.dataset.status;n.title=r.querySelector('b').textContent+': '+r.querySelector('h3').textContent;}
      else n.title='próba bez publicznego opisu';
    }
  }
  function luck(){
    const trials=+$('graves').dataset.trials, a=num('luck-a')/100, p=num('luck-p')/100, chance=p**23;
    $('luck-a').previousElementSibling.textContent=fmt(100*a,1);$('luck-p').previousElementSibling.textContent=fmt(100*p,0);
    metrics('luck',[['Fałszywe odkrycia na '+trials+' prób',fmt(trials*a,1),'gdyby żadna hipoteza nie była prawdziwa'],['Szansa co najmniej jednego',pct(1-(1-a)**trials,1)],['Próg Bonferroniego dla rodziny 5%',fmt(100*.05/trials,3)+'%']]);
    metrics('luck-years',[['23 z 23 lat przypadkiem','1 na '+fmt(1/chance,0)],['Po uwzględnieniu '+trials+' prób','1 na '+fmt(1/(1-(1-chance)**trials),0),'szansa, że któraś z prób trafi taką serię']]);
  }
  $('luck-a').oninput=$('luck-p').oninput=luck;
  function sources(){
    const about={OCC:'Otwarte pozycje NDX i NDXP',VXN:'Zmienność implikowana NDX',SOFR:'Stopa finansowania',SPOT:'Zamknięcie NDX',CURVE:'Krzywa i zmienność, FRED',TAPE:'Świece NQ, 5 minut',UNIVERSE:'Zamknięcia całego uniwersum, rok',
      CALIBRATION:'Audyt wzoru od 2009 roku',FORECAST:'Silnik prognozy i jego rozliczenie',CLOCK:'Rozkład zmienności w dobie NQ',TURBULENCE:'Nietypowość układu rynków',SHOCK:'Reakcja rynków na wstrząs',COT:'Pozycje w kontraktach, CFTC',COMPANIES:'Raporty spółek, SEC',GEO:'Uwaga mediów, GDELT',CALENDAR:'Terminy i siła publikacji'};
    table('snapshot-health',['Źródło','Co mierzy','Stan','Dane z dnia','Pobrano UTC'],Object.entries(snap.sources).map(([k,s])=>{
      const f=freshness(k);
      return [{text:k,url:s.url},about[k]||'',{text:f.state||'OK',cls:f.state?'dlq-hot':''},s.as_of||'brak',s.fetched_utc?when(s.fetched_utc,'UTC'):'brak'];
    }));
    table('health',['Źródło','Stan','Dane z dnia','Dostawca'],Object.entries(health).map(([k,v])=>[k,v.seed&&k!=='BLS'?'ukryte: wartość zastępcza':freshness(k).state||'OK',v.seed&&k!=='BLS'?'brak':v.as_of,v.venue]));
  }

  /* ---------- Linia poleceń ---------- */
  const answer=text=>{$('answer').hidden=!text;set('answer',text||'');};
  // Otwiera panel w jego zakładce, a potem przewija do niego.
  function pick(tab,id){
    const g=groups[tab]?.findIndex(list=>list.some(a=>a.id==='dlq-p-'+id))??-1;
    if(g>=0) chosen[tab]=g;
  }
  function jump(view,focus){
    const tab=names.indexOf(view), panel=document.getElementById('dlq-p-'+focus);
    pick(tab,focus);show(tab);
    if(!panel) return;
    panel.scrollIntoView({block:'start',behavior:'smooth'});panel.classList.add('dlq-found');setTimeout(()=>panel.classList.remove('dlq-found'),1400);
  }
  const need=(x,text)=>{if(!x) throw Error(text);};
  const COMMANDS=[
    ['P','P 28500 5','Szansa zamknięcia powyżej i dotknięcia poziomu w n sesji',(K,n=5)=>{
      const p=spot(), L=law();need(p&&L,'Brak NDX albo VXN.');need(K>0&&n>0&&n<=63,'Podaj poziom i liczbę sesji do 63, np. P 28500 5.');
      pin=K;jump('command','field');
      const a=odds(L,p.value,K,n), b=odds(gauss(),p.value,K,n), side=K>=p.value?'powyżej':'poniżej';
      return 'Poziom '+fmt(K,0)+' w '+(n===1?'1 sesję':n+' sesji')+': zamknięcie '+side+' '+pct(a.end)+', dotknięcie po drodze '+pct(a.touch)+'.'+(engine()?' Wzór z VXN: '+pct(b.end)+' i '+pct(b.touch)+'.'+(n>21?' Dalej niż 21 sesji silnik nie był sprawdzany.':''):'')+' Bez dryfu.';}],
    ['BET','BET 28500 5 30','Zapisz własną szansę i rozlicz ją z terminalem',(K,n,p)=>{const text=bet(K,n,p);jump('audit','calibration');return text;}],
    ['SL','SL 25','Wyścig stopa z celem dla stopa w punktach',s=>{
      need(s>0,'Podaj stop w punktach, np. SL 25.');$('well-sl').value=s;jump('algebra','well');return $('well-freq').textContent;}],
    ['BE','BE 25','Próg rentowności przy TP = 2 x SL',s=>{need(s>0,'Podaj stop w punktach, np. BE 25.');return 'Stop '+fmt(s)+' pkt MNQ, koszt 3,88 USD: próg rentowności '+pct(T.breakEven(s,2,3.88))+'.';}],
    ['IV','IV 22 5','Zamienia zmienność roczną na ruch w n sesji',(v,n=1)=>{need(v>0&&n>0,'Podaj zmienność i sesje, np. IV 22 5.');const m=v*Math.sqrt(n/252), p=spot();return fmt(v,1)+'% rocznie to ±'+fmt(m,2)+'% w '+n+' sesji'+(p?', czyli ±'+fmt(p.value*m/100,0)+' pkt NDX':'')+'.';}],
    ['GEX','GEX 28000','GEX Desk albo NetGEX na podanym poziomie',K=>{jump('markets','gex');if(!K) return '';need(desk,'Brak danych OCC.');return 'NetGEX przy NDX '+fmt(K,0)+': '+usd(T.netGex(desk.series,K,desk.params))+' na 1%.';}],
    ['FLOW','FLOW','Partytura wymuszonych przepływów',()=>{jump('command','score');}],
    ['MONEY','MONEY','Gdzie płynie pieniądz',()=>{jump('markets','money');}],
    ['COT','COT','Kto jak stoi: pozycje z CFTC',()=>{jump('markets','cot');}],
    ['DAY','DAY','Doba NQ: kiedy rynek naprawdę się rusza',()=>{jump('command','clock');}],
    ['UNI','UNI','Uniwersum: odtwórz ostatnie sesje',()=>{jump('command','universe');sky?.play();}],
    ['FP','FP','Studnia Fokkera-Plancka',()=>{jump('algebra','well');}],
    ['KNOW','KNOW','Co w rynku da się przewidzieć',()=>{jump('physics','known');}],
    ['STATE','STATE','Macierz gęstości i siatka stanów',()=>{jump('algebra','state');}],
    ['RISK','RISK','Przeżycie konta prop',()=>{jump('algebra','prop');}],
    ['IMPACT','IMPACT','Prawo pierwiastka',()=>{jump('physics','impact');}],
    ['OFI','OFI','Nierównowaga ofert i FLOW-SPLIT',()=>{jump('physics','ofi');}],
    ['VWAP','VWAP','Iluzja 95% skuteczności',()=>{jump('physics','vwap');}],
    ['MACRO','MACRO','Kalendarz, krzywa i gospodarka',()=>{jump('macro');}],
    ['CAL','CAL','Kalendarz ekonomiczny',()=>{jump('macro','windows');}],
    ['GEO','GEO','Uwaga świata: geopolityka',()=>{jump('macro','geo');}],
    ['SHOCK','SHOCK NDX -2','Co robi reszta rynków, gdy jeden rusza o tyle procent',(name='NDX',v='-2')=>{
      const key=Object.keys(H).find(k=>k===name.toUpperCase()||call(k).toUpperCase()===name.toUpperCase()), move=Math.log(1+parseFloat(v.replace(',','.'))/100);
      need(snap.data.SHOCK&&returns.keys.includes(key),'Podaj rynek z mapy, np. SHOCK NDX -2.');need(move,'Podaj ruch w procentach, np. SHOCK NDX -2.');
      const z=move/unit(key);need(Math.abs(z)<=5,'To '+fmt(Math.abs(z),1)+' typowych dni. Takich ruchów jest za mało, żeby coś o nich zmierzyć.');
      jump('command','universe');shake(key,z);return $('uni-read').textContent;}],
    ['NEWS','NEWS fed','Szukaj w nagłówkach',(...w)=>{jump('macro','news');$('search').value=w.join(' ');wire();}],
    ['STOP','STOP','Przeżycie stopa minuta po minucie',()=>{jump('physics','survival');}],
    ['SEAL','SEAL','Zapieczętowane zapowiedzi i ich rozliczenie',()=>{jump('audit','seal');}],
    ['AUDIT','AUDIT','Rejestr falsyfikacji',()=>{jump('audit','ledger');}],
    ['CITE','CITE','Metodologia i cytowania',()=>{jump('audit','cites');}]];
  const input=$('cmd'), list=$('cmd-list');
  let picked=0, shown=[];
  function suggest(){
    const word=input.value.trim().toUpperCase().split(/\s+/)[0];
    const markets=word.length>1?Object.keys(H).filter(k=>(k+' '+(LABEL[k]||'')).toUpperCase().includes(word)).map(k=>[k,k,(LABEL[k]||k)+': kurs, zmiany i percentyl']):[];
    shown=[...COMMANDS.filter(c=>!word||c[0].startsWith(word)||word.length>2&&c[2].toUpperCase().includes(word)),...markets].slice(0,9);
    list.replaceChildren();picked=Math.min(picked,Math.max(0,shown.length-1));
    shown.forEach((c,i)=>{
      const li=el(list,'li');li.id='dlq-cmd-'+i;li.setAttribute('role','option');li.setAttribute('aria-selected',String(i===picked));
      el(li,'b',c[1]);el(li,'span',c[2]);
      li.onpointerdown=e=>{e.preventDefault();execute(/ \S/.test(c[1])?c[1]:c[0]);};
    });
    const open=document.activeElement===input&&shown.length>0;
    list.hidden=!open;input.setAttribute('aria-expanded',String(open));
    if(open) input.setAttribute('aria-activedescendant','dlq-cmd-'+picked); else input.removeAttribute('aria-activedescendant');
  }
  function execute(text){
    const [word,...rest]=text.trim().split(/\s+/), key=(word||'').toUpperCase();
    if(!key) return;
    const c=COMMANDS.find(c=>c[0]===key), market=Object.keys(H).find(k=>k===key||(LABEL[k]||'').toUpperCase()===key);
    input.value='';input.blur();list.hidden=true;
    try{
      if(c) answer(c[3](...(key==='NEWS'||key==='SHOCK'?rest:rest.map(x=>Number(x.replace(',','.')))))||'');
      else if(market){const v=H[market].map(r=>r[1]);answer((LABEL[market]||market)+' '+fmt(last(market),last(market)<10?4:2)+' ('+day(H[market].at(-1)[0])+'): 1D '+signed(change(market,1))+'%, 5D '+signed(change(market,5))+'%, 20D '+signed(change(market,20),1)+'%, percentyl '+fmt(rank(v),0)+' z '+v.length+' sesji.');}
      else answer('Nie znam polecenia '+key+'. Naciśnij Ctrl+K, aby zobaczyć listę.');
    }catch(error){answer(error.message);}
  }
  input.onfocus=()=>{picked=0;suggest();};
  input.onblur=()=>{list.hidden=true;input.setAttribute('aria-expanded','false');};
  input.oninput=()=>{picked=0;suggest();};
  input.onkeydown=e=>{
    if(e.key==='Escape'){e.stopPropagation();input.blur();}
    if(!['ArrowDown','ArrowUp'].includes(e.key)||!shown.length) return;
    e.preventDefault();picked=(picked+(e.key==='ArrowDown'?1:shown.length-1))%shown.length;suggest();
  };
  $('cmd-form').onsubmit=e=>{
    e.preventDefault();
    const typed=input.value.trim(), c=shown[picked], exact=COMMANDS.some(c=>c[0]===typed.split(/\s+/)[0].toUpperCase());
    execute(!c||exact&&typed||H[typed.toUpperCase()]?typed:/ \S/.test(c[1])?c[1]:c[0]);
  };
  // Skróty łapiemy przed wyszukiwarką bloga, która słucha tych samych klawiszy na całej witrynie.
  window.addEventListener('keydown',e=>{
    if(document.getElementById('cmd-palette')?.hidden===false) return;
    const typing=e.target?.matches?.('input,textarea,select,[contenteditable]');
    if((e.ctrlKey||e.metaKey)&&e.key.toLowerCase()==='k'||e.key==='/'&&!typing&&!e.ctrlKey&&!e.metaKey&&!e.altKey){
      e.preventDefault();e.stopImmediatePropagation();input.focus();input.select();
    }else if(!typing&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&(/^[0-5]$/.test(e.key)||e.key==='Escape')) show(e.key==='Escape'?0:+e.key);
  },true);

  /* ---------- Widoki ---------- */
  const SCENES={money:flows,gex:drawGex,cot:positions,vol:options,companies,sectors,matrix,windows:calendar,curve:curves,funding:economy,scorecard:economy,geo,news:()=>wire(),
    well:wellPanel,state:density,prop:monte,corr:heat,known:known17,survival:physics,tape:tapeState,ofi:split,impact,paradox,vwap,orb,fake:generate,
    ledger:()=>{ledger();luck();},seal,calibration:calibrate,dsr,sources};
  const real=k=>!health[k]?.seed, pulse=k=>{const p=macro?.macro_pulse[k];return p&&real(p.source)?p.value:NaN;};
  // Główna liczba każdego panelu. Kafelek odpowiada, a panel pod nim pokazuje dowód.
  const HEAD={
    money(){const r=money();return r.length&&r[0].name+' '+signed(r[0].now,1)+'σ, '+r.at(-1).name+' '+signed(r.at(-1).now,1)+'σ';},
    gex:()=>desk&&['NetGEX '+usd(desk.net),'est'],
    cot(){const b=funds();return b.length&&b[0].name+' '+signed(b[0].z,1)+'σ, '+b.at(-1).name+' '+signed(b.at(-1).z,1)+'σ';},
    vol:()=>finite(last('VIX')/last('VIX3M'))&&'VIX '+fmt(last('VIX'),1)+', '+(last('VIX')<last('VIX3M')?'contango':'backwardation'),
    companies(){const l=LEADERS.filter(k=>H[k]);return l.length&&l.filter(k=>change(k,1)>0).length+' z '+l.length+' liderów na plusie';},
    matrix(){
      const now=returns.rows?.at(-1), z=now?.map((v,j)=>v/Math.sqrt(mean(returns.rows.slice(-20).map(r=>r[j]**2)))||0), j=z?.reduce((b,v,i)=>Math.abs(v)>Math.abs(z[b])?i:b,0);
      return z&&(LABEL[returns.keys[j]]||returns.keys[j])+' '+signed(z[j],1)+'σ w jeden dzień';
    },
    windows(){const e=ahead().find(e=>MAJOR.includes(e.category));return e&&e.category+' '+away(e.date_utc);},
    curve(){const c=snap.data.CURVE?.series, a=c?.DGS10.findLast(finite), b=c?.DGS2.findLast(finite);return finite(a-b)&&'10Y '+fmt(a,2)+'%, krzywa '+signed(100*(a-b),0)+' pb';},
    funding:()=>macro&&real('BAMLH0A0HYM2')&&real('SOFR')&&'SOFR '+fmt(data.levels.SOFR,2)+'%, HY '+fmt(macro.credit_stress.hy_oas_bp,0)+' pb',
    scorecard:()=>finite(pulse('cpi_yoy_pct')+pulse('unrate_pct'))&&'CPI '+fmt(pulse('cpi_yoy_pct'),1)+'%, bezrobocie '+fmt(pulse('unrate_pct'),1)+'%',
    geo(){const t=Object.entries(snap.data.GEO?.themes||{}).map(([name,r])=>[name,rank(r.map(x=>x[1]))]).sort((a,b)=>b[1]-a[1])[0];return t&&t[0]+': percentyl '+fmt(t[1],0);},
    news:()=>news&&news.items.filter(matters).length+' istotnych z '+news.items.length,
    well(){rs60();const m=num('well-h'), r=T.barrierRace(num('well-sl'),CRS[$('well-market').value][m]*num('well-rs')*Math.sqrt(m/60));return ['Stop '+fmt(num('well-sl'))+' pkt: cel '+fmt(100*r.tp,0)+' na 100','est'];},
    state:()=>geometry&&[fmt(geometry.at(-1).effective,1)+' niezależnych z '+returns.keys.length,'est'],
    prop:()=>['Próg '+pct((num('risk')*2+3.88)/(num('risk')*2*(1+num('rr'))))+' trafności','est'],
    corr(){const m=cross?.[$('window').value], n=m?.eigenvalues.filter(x=>x>m.lambda_plus).length;return m&&real('UST')&&[n+(n===1?' stan':n<5?' stany':' stanów')+' powyżej szumu','est'];},
    known(){const r=engine()?.race.rows.find(r=>r.id==='own');return r&&'Silnik '+(r.t>2?'lepszy od wzoru o '+pct(r.gain):'nie bije wzoru');},
    survival:()=>['Przetrwa '+pct(alive(num('duration')),0)+' po '+num('duration')+' min','est'],
    tape(){
      const t=snap.data.TAPE, n={};
      for(const [,kr,kv] of t?.bins||[]){const k=T.marketState(kr,kv,t.sessions).name;n[k]=(n[k]||0)+1;}
      const top=Object.entries(n).sort((a,b)=>b[1]-a[1])[0];return top&&top[0]+' przez '+pct(top[1]/t.bins.length,0)+' sesji';
    },
    ofi:()=>['Hipoteza przed testem','est'],
    impact:()=>['Zlecenie '+fmt(num('impact-q'),1)+'% obrotu: '+fmt(T.squareRootImpact(num('impact-q')/100,(vxn()||0)/Math.sqrt(252)),2)+'% ceny','est'],
    vwap:()=>['Częsty powrót, zysk zero','est'],
    orb:()=>['Bliższa krawędź '+pct(Math.max(T.orb(num('orb-x'),0,100),1-T.orb(num('orb-x'),0,100)),0),'est'],
    ledger:()=>$('graves').dataset.trials+' prób, '+$('ledger').querySelectorAll('[data-status=confirmed]').length+' potwierdzona przez autora',
    seal:()=>chain&&(whole()?'Łańcuch zgodny, wpisów: '+chain.links.length:'Łańcuch ZERWANY'),
    calibration(){const l=entries(), d=l.filter(e=>finite(e.close));return d.length?'Brier: Ty '+fmt(brier(d,'p'),2)+', terminal '+fmt(brier(d,'model'),2):l.length?'Czeka na rozliczenie: '+l.length:'Zapisz pierwszą prognozę';},
    dsr:()=>valid(DSR)&&num('kurt')>=num('skew')**2+1&&['Przykład: DSR '+pct(fullDsr().DSR,0),'est'],
    sources(){const all=Object.keys(snap.sources), odd=all.filter(k=>freshness(k).state).length;return all.length&&(odd?odd+' z '+all.length+' z uwagą':'Wszystkie '+all.length+' aktualne');},
    cites:()=>$('p-cites').querySelectorAll('li').length+' prac i dokumentów'};
  const indexes=panels.map(p=>p.querySelector('.dlq-index'));
  indexes.forEach((box,tab)=>{
    if(!box) return;
    groups[tab].forEach((list,i)=>{
      const b=el(box,'button');
      el(b,'span',list[0].dataset.tile);el(b,'strong');
      b.onclick=()=>{chosen[tab]=i;wide[tab]=false;show(tab);};
    });
    const b=el(box,'button');
    el(b,'span','Cała zakładka');el(b,'strong');b.onclick=()=>{wide[tab]=!wide[tab];show(tab);};
  });
  function layout(){
    const list=groups[mode];
    if(!list.length) return;
    list.forEach((g,i)=>{for(const a of g) a.hidden=!wide[mode]&&i!==chosen[mode];});
    [...indexes[mode].children].forEach((b,i)=>{
      b.setAttribute('aria-current',String(i===list.length?wide[mode]:!wide[mode]&&i===chosen[mode]));
      if(i===list.length){b.children[1].textContent=wide[mode]?'Pokaż jeden panel':'Pokaż wszystko';return;}
      const [text,cert]=[HEAD[list[i][0].id.slice(6)]()||['brak danych','none']].flat();
      b.children[1].textContent=text;b.children[1].dataset.cert=cert||'fact';
    });
  }
  function render(){
    stamps();layout();
    if(mode===0) return command();
    if((mode===1||mode===2)&&!doc) return;
    const open=groups[mode].flat().filter(a=>!a.hidden).map(a=>SCENES[a.id.slice(6)]);
    for(const draw of new Set(open)) draw?.();
  }
  function show(index,move=true){
    mode=Math.max(0,index);
    panels.forEach((p,i)=>{p.hidden=i!==mode;tabs[i].setAttribute('aria-current',String(i===mode));tabs[i].classList.toggle('on',i===mode);});
    if(move){
      const url=new URL(location.href), first=groups[mode][chosen[mode]]?.[0];
      url.searchParams.set('view',names[mode]);
      if(first) url.searchParams.set('panel',wide[mode]?'all':first.id.slice(6)); else url.searchParams.delete('panel');
      window.history.replaceState(null,'',url);
    }
    // Pasek zakładek przewijamy tylko w poziomie, żeby strona nie skakała.
    const bar=tabs[mode].parentElement;
    bar._syncFluid?.();
    bar.scrollLeft=tabs[mode].offsetLeft-(bar.clientWidth-tabs[mode].offsetWidth)/2;
    render();
  }
  for(const n of all('[data-view],[data-go]')) n.onclick=()=>{
    if(n.dataset.view){show(names.indexOf(n.dataset.view));answer('');} else jump(n.dataset.go,n.dataset.focus);
  };
  const put=(values,custom=true)=>{manual=custom;volIds.forEach((k,i)=>{$(k).value=values[i];});if(mode===1) options();};
  if(volIds.every(k=>query.has(k))) put(volIds.map(k=>Number(query.get(k))));
  for(const n of all('[data-preset]')) n.onclick=()=>put(n.dataset.preset.split(','));
  for(const k of volIds) $(k).oninput=()=>{manual=true;options();};
  $('qqq').oninput=$('spy').oninput=options;
  $('reset').onclick=()=>{if(marketVol) put(marketVol,false);};
  $('instrument').onchange=()=>{instrument();physics();};
  $('transfer').onclick=()=>{$('instrument').value='MNQ';instrument(true);jump('physics','survival');};
  for(const k of SURV){
    const n=$(k), v=Number(query.get(k));
    if(query.has(k)&&finite(v)&&v>=+n.min&&v<=+n.max) n.value=v;
    n.oninput=physics;
  }
  let frame, width;
  new ResizeObserver(entries=>{
    const w=entries[0].contentRect.width;
    if(w!==width){width=w;cancelAnimationFrame(frame);frame=requestAnimationFrame(render);}
  }).observe($('app'));
  // Przełącznik motywu należy do strony. Płótna nie znają zmiennych CSS, więc malujemy je od nowa.
  new MutationObserver(()=>{V.retone();render();}).observe(document.documentElement,{attributeFilter:['data-theme']});

  /* ---------- BTC na żywo: Kraken, Coinbase, REST ---------- */
  // Numer pokolenia unieważnia odpowiedzi, które wracają po wyłączeniu albo zmianie karty.
  let live=true, socket, generation=0, timer, watchdog, quotes={}, feed='Migawka', lastMinute;
  const coins=['BTC','ETH'];
  function ticker(){
    if($('BTC')) set('BTC',fmt(quotes.BTC?.price??last('BTC'),0));
    const lag=Math.max(...coins.map(k=>Date.now()-(quotes[k]?.at||0)));
    set('feed','BTC: '+feed+(feed!=='Migawka'&&lag>45000?' · opóźnienie':''));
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
    quotes={};feed='Migawka';ticker();
  }
  async function connect(step=0){
    // Ostatnie kursy REST zostają na ekranie, dopóki nie przyjdzie kolejna para.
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
        coins.forEach((k,i)=>quote(k,prices[i],'REST Coinbase'));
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
          if(kraken) for(const t of obj.data) quote(t.symbol.split('/')[0],t.last,'LIVE Kraken');
          else for(const event of obj.events) for(const t of event.tickers) quote(t.product_id.split('-')[0],t.price,'LIVE Coinbase');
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
  window.addEventListener('pagehide',stop);
  window.addEventListener('pageshow',e=>{if(e.persisted) connect();});
  function tape(){
    $('tape').replaceChildren();
    for(const [k,label,view,focus] of [['NDX','NDX','command','field'],['SPX','SPX','markets','matrix'],['RUT','RUT','markets','matrix'],['VIX','VIX','markets','vol'],['VXN','VXN','markets','vol'],['TLT','TLT','macro','curve'],
      ['DXY','DXY','markets','matrix'],['EURUSD','EUR/USD','markets','matrix'],['USDPLN','USD/PLN','markets','matrix'],['GOLD','Złoto','markets','matrix'],['WTI','WTI','markets','matrix'],['BTC','BTC','command','universe']]){
      const b=el($('tape'),'button',label), v=last(k), price=el(b,'b',fmt(v,v<10?4:v>10000?0:2)), c=change(k,1);
      if(k==='BTC') price.id='dlq-BTC';
      if(finite(c)) el(b,'small',signed(c,1)+'%',VOLS.includes(k)||Math.abs(c)<.05?'':c>0?'dlq-up':'dlq-dn');
      b.title=H[k]?'zamknięcie '+H[k].at(-1)[0]:'brak danych';
      b.onclick=()=>jump(view,focus);
    }
  }
  function tick(){
    if(document.hidden) return;
    const now=new Date(), w=Q.localParts(now,'Europe/Warsaw');
    set('time',now.toISOString().slice(11,19)+' UTC · '+w.hour+':'+w.minute+' PL');
    if(lastMinute!==now.getUTCMinutes()){
      lastMinute=now.getUTCMinutes();stamps();
      if(doc&&mode===0){upcoming();clock();}
      const day=T.iso(+now), open={ASIA:0,LDN:0,NY:T.isSession(day)};
      $('active').replaceChildren();
      Q.sessionStatus(now).slice(0,3).forEach((p,i)=>{
        const name=Object.keys(open)[i], on=p.open&&(i<2||open.NY&&+now<T.etToUtc(day,T.closeMinute(day)));
        const b=el($('active'),'b',name);b.dataset.open=on;b.title=name+(on?': sesja trwa':': zamknięte');
      });
    }
    ticker();
  }

  /* ---------- Odczyt danych ---------- */
  async function load(url,check){
    const response=await fetch(url,{cache:'no-cache',signal:AbortSignal.timeout(12000)});
    if(!response.ok) throw Error();
    const json=await response.json();
    if(!check(json)) throw Error();
    return json;
  }
  const shared=j=>j.schema_version===2&&j.data, own=j=>/^terminal-v3\//.test(j.schema)&&j.data&&j.sources, sealed=j=>/^terminal-ledger\//.test(j.schema)&&j.chain?.length;
  const keys=['equities','vol','macro','cross','news','calendar','health'];
  let loading=false, checked=0;
  async function refresh(){
    if(loading||document.hidden) return;
    loading=true;checked=Date.now();
    const files=$('app').dataset;
    try{
      const [main,mine,book,...rest]=await Promise.allSettled([load(files.src,shared),load(files.snapshot,own),load(files.ledger,sealed).then(j=>verify(j.chain)),...keys.map(k=>load(files[k],shared))]);
      if(mine.value) snap=mine.value;
      if(book.value) chain=book.value;
      if(!main.value) throw Error();
      const first=!doc, [eq,vo,ma,cr,ne,cal,he]=rest.map(r=>r.value);
      doc=main.value;data=doc.data;equities=eq?.data;vol=vo?.data;macro=ma?.data;cross=cr?.data;news=ne?.data;
      health=he?.source_status||doc.source_status;
      const extra=[...snap.data.CALENDAR?.events||[],...(snap.data.COMPANIES?.rows||[]).filter(r=>r.next_est).map(r=>({category:'EPS',
        title:r.sym+' | wyniki, termin szacowany',date_utc:r.next_est+'T21:00:00Z',source_url:'https://www.sec.gov/edgar/browse/?CIK='+r.sym}))], base=cal?.data.events||data.events, seen=new Set(base.map(e=>e.category+e.date_utc.slice(0,10)));
      events=[...base,...extra.filter(e=>!seen.has(e.category+e.date_utc.slice(0,10)))].sort((a,b)=>a.date_utc<b.date_utc?-1:1);
      history();frames=null;spectrum=null;prior=null;shape();gamma();settle();
      marketVol=['VIX9D','VIX','VIX3M','VXN'].map(last);
      if(first){
        if(H.NDX) $('qqq').value=(last('NDX')/41).toFixed(2);
        if(H.SPX) $('spy').value=(last('SPX')/10).toFixed(2);
        if(['MNQ','NQ','MES','ES','BTC'].includes(query.get('instrument'))) $('instrument').value=query.get('instrument');
        if(!(num('sigma')>=1&&query.has('sigma'))) instrument(); else set('basis','Sigma z parametrów odprawy, USD.');
        if(news){
          for(const k of Object.keys(news.risk_summary.topic_counts)) el($('topic'),'option',k.replace('_',' / ')).value=k;
          for(const k of Object.keys(ne.source_status)) el($('source'),'option',k.replace('_',' ')).value=k;
        }
      }
      if(!manual&&marketVol.every(finite)) put(marketVol,false);
      set('credits',doc.attribution.join(' '));
      const lack=Object.entries(snap.sources).filter(([,s])=>s.status==='missing').map(([k])=>k), stale=['NDX','VIX','VXN'].some(k=>freshness(k).state);
      set('quality',(mine.value?'Migawka ':'Brak migawki terminala. Dane witryny ')+when(snap.generated_utc||doc.generated_at_utc,'UTC')+' UTC'+(stale?' · STALE':'')+(lack.length?' · brak: '+lack.join(', '):''));
      tape();ticker();render();
    }catch(error){
      set('quality',doc?'Nie udało się odświeżyć. Widzisz poprzedni odczyt.':'Dane niedostępne. Symulacje działają lokalnie.');
      if(!doc) set('say','Dane rynku są niedostępne. Algebra, Physics Lab i Audit działają bez nich.');
      if(error.message) console.warn(error);
    }finally{loading=false;}
  }
  graves();
  // Canvas nie czeka na czcionkę, więc rysujemy jeszcze raz, gdy się wczyta.
  document.fonts.load('11px "JetBrains Mono"').then(()=>document.fonts.ready).then(()=>show(mode,false),()=>{});
  const view=query.get('view');
  const start=Math.max(0,names.indexOf(view==='radar'?'markets':view));
  // Starsze linki, na przykład z odpraw, nie znają kafelków. Panel poznajemy po ich parametrach.
  for(const [key,id] of [['sl','survival'],['vix','vol']]) if(query.has(key)) pick(start,id);
  pick(start,query.get('panel'));wide[start]=query.get('panel')==='all';show(start,false);
  tick();setInterval(tick,1000);setInterval(refresh,900000);
  document.addEventListener('visibilitychange',()=>{connect();if(Date.now()-checked>=900000) refresh();});
  refresh();connect();
})();
