/* Matematyka Quant Terminal V4. Czyste funkcje bez DOM, te same w przeglądarce i w testach Node. */
(function(root){
  'use strict';
  const DAY=86400000, HOUR=3600000, PI=Math.PI;
  const sum=a=>a.reduce((x,y)=>x+y,0);

  /* ---------- Kalendarz sesji NYSE. Daty jako ISO, bez nieplanowych zamknięć giełdy. ---------- */
  const iso=t=>new Date(t).toISOString().slice(0,10);
  const at=(y,m,d)=>Date.UTC(y,m-1,d);
  const dow=t=>new Date(t).getUTCDay();
  const nth=(y,m,day,n)=>at(y,m,1)+((day-dow(at(y,m,1))+7)%7+7*(n-1))*DAY;
  const shift=(d,n)=>iso(Date.parse(d)+n*DAY);
  function goodFriday(y){
    const a=y%19, b=Math.floor(y/100), c=y%100;
    const h=(19*a+b-Math.floor(b/4)-Math.floor((b-Math.floor((b+8)/25)+1)/3)+15)%30;
    const l=(32+2*(b%4)+2*Math.floor(c/4)-h-c%4)%7;
    const n=h+l-7*Math.floor((a+11*h+22*l)/451)+114;
    return at(y,Math.floor(n/31),n%31+1)-2*DAY;
  }
  const years=new Map();
  function year(y){
    if(!years.has(y)){
      const observed=(m,d)=>{const t=at(y,m,d);return t+({0:1,6:-1}[dow(t)]||0)*DAY;};
      const newYear=at(y,1,1), lastMonday=nth(y,6,1,1)-7*DAY, thanksgiving=nth(y,11,4,4);
      const closed=[nth(y,1,1,3),nth(y,2,1,3),goodFriday(y),lastMonday,observed(6,19),observed(7,4),
        nth(y,9,1,1),thanksgiving,observed(12,25)];
      // Nowy Rok w sobotę nie zamyka giełdy w piątek 31 grudnia.
      if(dow(newYear)!==6) closed.push(newYear+(dow(newYear)===0?DAY:0));
      const early=[thanksgiving+DAY];
      for(const t of [at(y,7,3),at(y,12,24)]) if(dow(t)>=1&&dow(t)<=4) early.push(t);
      years.set(y,{closed:new Set(closed.map(iso)),early:new Set(early.map(iso))});
    }
    return years.get(y);
  }
  const isHoliday=d=>year(+d.slice(0,4)).closed.has(d);
  const isSession=d=>![0,6].includes(dow(Date.parse(d)))&&!isHoliday(d);
  const closeMinute=d=>year(+d.slice(0,4)).early.has(d)?780:960;
  function step(d,dir){
    do d=shift(d,dir); while(!isSession(d));
    return d;
  }
  const nextSession=d=>step(d,1), prevSession=d=>step(d,-1);
  // Liczba sesji od a do b. Zero oznacza ten sam dzień.
  function sessionsBetween(a,b){
    let n=0;
    if(a<=b) for(let d=a;d<b;d=shift(d,1)) n+=+isSession(shift(d,1));
    else return -sessionsBetween(b,a);
    return n;
  }
  function etOffset(d){
    const y=+d.slice(0,4);
    return d>=iso(nth(y,3,0,2))&&d<iso(nth(y,11,0,1))?4:5;
  }
  const etToUtc=(d,minute)=>Date.parse(d)+etOffset(d)*HOUR+minute*60000;
  // Sesja aktywna: dzisiejsza do zamknięcia, potem następna.
  function activeSession(now){
    const today=iso(+now-etOffset(iso(+now-5*HOUR))*HOUR);
    return isSession(today)&&+now<etToUtc(today,closeMinute(today))?today:nextSession(today);
  }

  // Doba kontraktu NQ trwa od 18:00 do 17:00 ET, a w skróconą sesję do 13:00. Po niej wskazujemy następną.
  function globex(now){
    const today=iso(+now-etOffset(iso(+now-5*HOUR))*HOUR+6*HOUR), end=d=>etToUtc(d,closeMinute(d)===780?780:1020);
    const day=isSession(today)&&+now<end(today)?today:nextSession(today);
    return {day,start:etToUtc(shift(day,-1),1080),cash:etToUtc(day,closeMinute(day)),end:end(day)};
  }
  // Udział wariancji doby między minutami a i b liczonymi od 18:00 ET.
  function portion(share,a,b){
    const wide=1380/share.length;
    return sum(share.map((v,i)=>v*Math.max(0,Math.min(b,(i+1)*wide)-Math.max(a,i*wide))/wide));
  }

  /* ---------- Partytura przepływów: dni kotwicy, bez reguł wejścia i wyjścia. ---------- */
  function flowAnchors(from,{fomc=[],nfp=[]}={},months=4){
    const out={L1:[],L2:[],L3:[...fomc,...nfp],N1:[],N2:[],N5:[],B1:[]};
    const start=new Date(from), onOrBefore=t=>isSession(iso(t))?iso(t):prevSession(iso(t));
    for(let i=-1;i<months;i++){
      const y=start.getUTCFullYear(), m=start.getUTCMonth()+1+i, first=at(y,m,1);
      const [yy,mm]=iso(first).split('-').map(Number);
      const last=onOrBefore(at(yy,mm+1,1)-DAY);
      out.L1.push(onOrBefore(nth(yy,mm,5,3)));
      out.L2.push(last,nextSession(last));
      out.N2.push(last);out.B1.push(last);
      out.N5.push(onOrBefore(at(yy,mm,15)));
    }
    for(const y of [start.getUTCFullYear(),start.getUTCFullYear()+1])
      for(const h of year(y).closed) out.N1.push(prevSession(h));
    for(const k of Object.keys(out)) out[k]=[...new Set(out[k])].filter(d=>d>=from).sort();
    return out;
  }

  /* ---------- Black-Scholes i ekspozycja gamma ---------- */
  const phi=x=>Math.exp(-x*x/2)/Math.sqrt(2*PI);
  const sofrContinuous=pct=>365*Math.log(1+pct/36000);
  function bsGamma(S,K,T,r,q,sigma){
    const sd=sigma*Math.sqrt(T), d1=(Math.log(S/K)+(r-q+sigma*sigma/2)*T)/sd;
    return Math.exp(-q*T)*phi(d1)/(S*sd);
  }
  // Seria o czasie zero lub ujemnym na otwarciu D* wygasła i odpada przed progiem jednej godziny.
  function liveSeries(chain,session,maxDte){
    const open=etToUtc(session,570);
    return chain.map(e=>({...e,hours:(Date.parse(e.settle_utc)-open)/HOUR,dte:(Date.parse(e.expiry)-Date.parse(session))/DAY}))
      .filter(e=>e.hours>0&&e.dte<=maxDte).map(e=>({...e,T:Math.max(e.hours,1)/8760}));
  }
  // USD delty na 1% ruchu indeksu. Znak dealerów to założenie: call plus, put minus.
  function netGex(series,x,{r,q,sigma}){
    let total=0;
    for(const e of series){
      const sd=sigma*Math.sqrt(e.T), drift=(r-q+sigma*sigma/2)*e.T, scale=Math.exp(-q*e.T)*x/sd;
      let part=0;
      for(const [K,call,put] of e.rows) if(call!==put) part+=phi((Math.log(x/K)+drift)/sd)*(call-put);
      total+=part*scale;
    }
    return total;
  }
  function gexByStrike(series,S,{r,q,sigma}){
    const map=new Map();
    for(const e of series) for(const [K,call,put] of e.rows){
      const unit=bsGamma(S,K,e.T,r,q,sigma)*100*S*S*.01;
      const row=map.get(K)||{K,call:0,put:0,oiCall:0,oiPut:0};
      row.call+=unit*call;row.put+=unit*put;row.oiCall+=call;row.oiPut+=put;
      map.set(K,row);
    }
    return [...map.values()].sort((a,b)=>a.K-b.K);
  }
  // Najsilniejszy klaster +-25 pkt. Znak ~ gdy przewaga nad drugim rozłącznym klastrem jest mniejsza niż 1,25x.
  function wall(strikes,S,side,{window=.05,half=25}={}){
    const rows=strikes.filter(s=>side==='call'?s.K>=S&&s.K<=S*(1+window):s.K<=S&&s.K>=S*(1-window));
    const clusters=rows.map(c=>({c,total:sum(rows.filter(s=>Math.abs(s.K-c.K)<=half).map(s=>s[side]))}))
      .sort((a,b)=>b.total-a.total||b.c[side]-a.c[side]);
    const best=clusters[0];
    if(!best||!(best.total>0)) return null;
    const peak=rows.filter(s=>Math.abs(s.K-best.c.K)<=half).reduce((a,b)=>b[side]>a[side]?b:a);
    const second=clusters.find(x=>Math.abs(x.c.K-best.c.K)>2*half);
    const ratio=second&&second.total>0?best.total/second.total:Infinity;
    return {level:peak.K,total:best.total,ratio,tentative:ratio<1.25};
  }
  // Zmiana znaku najbliżej ceny. Brak zmiany znaku daje null, nigdy minimum modułu.
  function gammaFlip(series,S,params,{band=.08,steps=160}={}){
    const f=x=>netGex(series,x,params), roots=[], lo=S*(1-band), h=2*S*band/steps;
    let a=lo, fa=f(a);
    for(let i=1;i<=steps;i++){
      const b=lo+i*h, fb=f(b);
      // Samo zero nie ma znaku: okno bez opcji nie ma flipu, więc czekamy na następną niezerową wartość.
      if(!fb) continue;
      // Porównujemy znaki, bo iloczyn dwóch bardzo małych liczb zaokrągla się do zera.
      if(fa&&fa<0!==fb<0){
        let l=a, u=b;
        while(u-l>.01){
          const m=(l+u)/2, fm=f(m);
          if(fm&&fm<0===fa<0) l=m; else u=m;
        }
        roots.push((l+u)/2);
      }
      a=b;fa=fb;
    }
    if(!roots.length) return null;
    return roots.reduce((x,y)=>Math.abs(y-S)<Math.abs(x-S)?y:x);
  }
  function gexDesk(chain,session,S,{r,q=.0075,sigma},maxDte=45){
    const params={r,q,sigma}, series=liveSeries(chain,session,maxDte), strikes=gexByStrike(series,S,params);
    const cases=[['7 dni',7,sigma],['45 dni',45,sigma],['90 dni',90,sigma],['sigma 16%',maxDte,.16],['sigma 25%',maxDte,.25]]
      .map(([name,days,s])=>({name,flip:gammaFlip(liveSeries(chain,session,days),S,{r,q,sigma:s})}));
    return {series,strikes,params,net:netGex(series,S,params),call:wall(strikes,S,'call'),put:wall(strikes,S,'put'),
      flip:gammaFlip(series,S,params),cases};
  }

  /* ---------- Dyfuzja ---------- */
  function erfc(x){
    // Numerical Recipes, błąd względny poniżej 1,2e-7.
    const z=Math.abs(x), t=1/(1+z/2);
    const y=t*Math.exp(-z*z-1.26551223+t*(1.00002368+t*(.37409196+t*(.09678418+t*(-.18628806+t*(.27886807+
      t*(-1.13520398+t*(1.48851587+t*(-.82215223+t*.17087277)))))))));
    return x>=0?y:2-y;
  }
  const cdf=x=>erfc(-x/Math.SQRT2)/2;
  // Wyścig barier: start w odległości a od stopa i 2a od celu, 40 wyrazów szeregu.
  // Dla z < 0,05 ucięty szereg daje ujemne prawdopodobieństwa, a wartość dokładna jest mniejsza niż 1e-10.
  function barrierRace(a,sigmaH){
    const z=sigmaH/(3*a);
    if(!(a>0&&sigmaH>=0)) throw RangeError('bariera');
    if(z<.05) return {z,sl:0,tp:0,none:1};
    let s=0,t=0;
    for(let n=1;n<=40;n++){
      const w=Math.exp(-.5*(n*PI*z)**2)*Math.sin(n*PI/3)/n;
      s+=w;t+=(n%2?-1:1)*w;
    }
    const sl=2/3-2/PI*s, tp=1/3+2/PI*t;
    return {z,sl,tp,none:1-sl-tp};
  }
  // Gęstość cząstki w studni [0,3a]: te same mody co w równaniu Schrodingera w czasie urojonym.
  // Im krócej trwa pozycja, tym więcej modów trzeba, aby szereg nie falował.
  function wellDensity(u,z,modes=Math.min(400,Math.max(12,Math.ceil(5/(PI*z))))){
    let p=0;
    for(let n=1;n<=modes;n++) p+=Math.sin(n*PI/3)*Math.sin(n*PI*u)*Math.exp(-.5*(n*PI*z)**2);
    return Math.max(0,2*p);
  }
  function breakEven(sl,pointValue,cost){
    return (sl*pointValue+cost)/(3*sl*pointValue);
  }
  // Rogers-Satchell na świecach O,H,L,C. Zwraca zmienność całego okna w jednostkach logarytmicznych.
  function rogersSatchell(bars){
    return Math.sqrt(sum(bars.map(([o,h,l,c])=>Math.log(h/c)*Math.log(h/o)+Math.log(l/c)*Math.log(l/o))));
  }
  function forwardVol(t1,v1,t2,v2){
    const x=(v2*v2*t2-v1*v1*t1)/(t2-t1);
    return x>=0?Math.sqrt(x):null;
  }

  /* ---------- Uniwersum: rynek jako stan z macierzą gęstości rho = C/N ---------- */
  // Ostatnia znana cena wypełnia luki po świętach. Wiersze to sesje, kolumny to instrumenty.
  // Dzień, w którym zamknięcie ma mniej niż 70% rynków, jeszcze trwa i odpada.
  function alignedReturns(dates,series){
    const last={}, rows=[], days=[], keys=Object.keys(series);
    let before=null;
    dates.forEach((d,i)=>{
      let fresh=0;
      for(const k of keys) if(series[k][i]>0){last[k]=series[k][i];fresh++;}
      if(!isSession(d)||fresh<.7*keys.length||keys.some(k=>!last[k])) return;
      const now=keys.map(k=>last[k]);
      if(before){rows.push(now.map((v,j)=>Math.log(v/before[j])));days.push(d);}
      before=now;
    });
    return {rows,days};
  }
  function correlation(rows){
    const T=rows.length, N=rows[0].length;
    const z=Array.from({length:N},(_,j)=>{
      const x=rows.map(r=>r[j]), m=sum(x)/T, s=Math.sqrt(sum(x.map(v=>(v-m)**2)));
      return x.map(v=>s?(v-m)/s:0);
    });
    return z.map((a,i)=>z.map((b,j)=>{
      if(i===j) return 1;
      let c=0;
      for(let t=0;t<T;t++) c+=a[t]*b[t];
      return c;
    }));
  }
  const trace2=(A,B)=>{
    let s=0;
    for(let i=0;i<A.length;i++) for(let j=0;j<A.length;j++) s+=A[i][j]*B[i][j];
    return s;
  };
  // Czystość Tr rho^2 mówi, ile stanów naprawdę zajmuje rynek. Szum przy T sesjach daje najwyżej N^2/(N+N(N-1)/(T-1)).
  function effectiveMarkets(C,T){
    const N=C.length;
    return {effective:N*N/trace2(C,C),noise:N*N/(N+N*(N-1)/(T-1)),purity:trace2(C,C)/(N*N)};
  }
  // Podobieństwo dwóch stanów rynku: 1 oznacza tę samą strukturę korelacji.
  const overlap=(A,B)=>trace2(A,B)/Math.sqrt(trace2(A,A)*trace2(B,B));
  // Mapa odległości Mantegny d = sqrt(2(1-rho)). Skalowanie klasyczne sprowadza ją do wektorów własnych JCJ.
  function embed(C,eigen){
    const N=C.length, m=C.map(r=>sum(r)/N), g=sum(m)/N;
    const {eigenvalues:l,vectors:v}=eigen(C.map((r,i)=>r.map((x,j)=>x-m[i]-m[j]+g)));
    const w=l.map(x=>Math.max(x,0));
    return {points:v.map(r=>[0,1,2].map(k=>r[k]*Math.sqrt(w[k]))),share:(w[0]+w[1]+w[2])/sum(w)};
  }
  // Obrót najbliższy poprzedniej mapie: rozkład biegunowy macierzy 3x3 iteracją Newtona.
  function alignMap(points,ref){
    let R=[0,1,2].map(i=>[0,1,2].map(j=>sum(points.map((p,k)=>p[i]*ref[k][j]))));
    for(let n=0;n<40;n++){
      const c=[0,1,2].map(i=>[0,1,2].map(j=>{
        const [a,b]=[(i+1)%3,(i+2)%3], [d,e]=[(j+1)%3,(j+2)%3];
        return R[a][d]*R[b][e]-R[a][e]*R[b][d];
      }));
      const det=R[0][0]*c[0][0]+R[0][1]*c[0][1]+R[0][2]*c[0][2];
      if(Math.abs(det)<1e-12) return points;
      const g=Math.abs(det)**(-1/3);
      R=R.map((r,i)=>r.map((x,j)=>(g*x+c[i][j]/(g*det))/2));
    }
    return points.map(p=>[0,1,2].map(j=>p[0]*R[0][j]+p[1]*R[1][j]+p[2]*R[2][j]));
  }
  // Minimalne drzewo rozpinające (Prim): N-1 najsilniejszych powiązań, które spinają cały rynek.
  function spanningTree(C){
    const near=C.map((_,i)=>({d:i?Infinity:0,from:0})), open=new Set(C.keys()), edges=[];
    while(open.size){
      const k=[...open].reduce((a,b)=>near[b].d<near[a].d?b:a);
      open.delete(k);
      if(k) edges.push({a:near[k].from,b:k,rho:C[k][near[k].from]});
      for(const j of open){
        const d=Math.sqrt(2*Math.max(0,1-C[k][j]));
        if(d<near[j].d) near[j]={d,from:k};
      }
    }
    return edges;
  }
  const percentile=(history,x)=>history.filter(v=>v<x).length/history.length+history.filter(v=>v===x).length/history.length/2;
  // Siła ruchu z ostatnich n sesji w jednostkach własnej zmienności.
  function strength(returns,n=20){
    const x=returns.slice(-n), sd=Math.sqrt(sum(returns.map(v=>v*v))/returns.length);
    return sd?sum(x)/(sd*Math.sqrt(x.length)):0;
  }

  /* ---------- Rozkład prognozy ---------- */
  // Odwrotność dystrybuanty normalnej przez połowienie.
  function probit(u){
    let a=-9, b=9;
    for(let i=0;i<50;i++){const m=(a+b)/2;if(cdf(m)<u) a=m; else b=m;}
    return (a+b)/2;
  }
  // Interpolacja liniowa na rosnącej siatce xs. Poza siatką zostaje wartość brzegowa.
  function interpolate(xs,ys,x){
    let a=0, b=xs.length-1;
    if(x<=xs[a]) return ys[a];
    if(x>=xs[b]) return ys[b];
    while(b-a>1){const m=(a+b)>>1;if(xs[m]<=x) a=m; else b=m;}
    return ys[a]+(ys[b]-ys[a])*(x-xs[a])/(xs[b]-xs[a]);
  }
  // Rozkład ruchu logarytmicznego po t sesjach. Z tabelą silnika to zmierzone kwantyle, bez niej krzywa Gaussa.
  function law(engine,sigma){
    if(!engine){
      const sd=t=>sigma*Math.sqrt(t/252);
      return {measured:false,map:(t,z)=>sd(t)*z,quantile:(t,u)=>sd(t)*probit(u),below:(t,x)=>cdf(x/sd(t)),
        touch:(t,x)=>Math.min(1,2*cdf(-Math.abs(x)/sd(t)))};
    }
    const {u,h}=engine, known=Object.keys(h).map(Number).sort((a,b)=>a-b), cache=new Map();
    // Między horyzontami interpolujemy kwantyle w jednostkach pierwiastka z czasu, dalej skalujemy ostatni znany.
    function at(t,key){
      const id=key+t;
      if(!cache.has(id)){
        const a=known.filter(k=>k<=t).at(-1)??known[0], b=known.find(k=>k>=t)??known.at(-1), w=a===b?0:Math.log(t/a)/Math.log(b/a);
        cache.set(id,h[a][key]&&h[b][key]?u.map((_,i)=>(1-w)*h[a][key][i]*Math.sqrt(t/a)+w*h[b][key][i]*Math.sqrt(t/b)):null);
      }
      return cache.get(id);
    }
    const below=(t,x)=>interpolate(at(t,'q'),u,x);
    return {measured:true,map:(t,z)=>interpolate(u,at(t,'q'),cdf(z)),quantile:(t,p)=>interpolate(u,at(t,'q'),p),below,
      touch:(t,x)=>{
        const q=at(t,x>=0?'hi':'lo'), tail=p=>x>=0?1-p:p;
        return q?Math.max(tail(below(t,x)),tail(interpolate(q,u,x))):null;
      }};
  }

  /* ---------- Symulacje ---------- */
  function gaussian(seed){
    let state=seed|0, spare=null;
    const uniform=()=>{
      let x=state=(state+0x6D2B79F5)|0;
      x=Math.imul(x^x>>>15,x|1);x^=x+Math.imul(x^x>>>7,x|61);
      return ((x^x>>>14)>>>0)/4294967296;
    };
    function normal(){
      if(spare!==null){const v=spare;spare=null;return v;}
      let a,b,w;
      do{a=2*uniform()-1;b=2*uniform()-1;w=a*a+b*b;}while(w>=1||!w);
      const k=Math.sqrt(-2*Math.log(w)/w);
      spare=b*k;
      return a*k;
    }
    return {uniform,normal};
  }
  // Ziarna: jedna ścieżka to jedna możliwa przyszłość. Punkty końcowe dzielą rozkład na n równych części,
  // a drogę do nich wyznacza most Browna, więc każdy przekrój w czasie ma dokładnie rozkład z prognozy.
  function grains({S,law,days,n=1000,steps=8,seed=1}){
    const {uniform,normal}=gaussian(seed), total=days*steps, width=total+1, path=new Float32Array(n*width);
    const order=Array.from({length:n},(_,i)=>i), w=new Float64Array(width);
    for(let i=n-1;i>0;i--){const j=Math.floor(uniform()*(i+1));[order[i],order[j]]=[order[j],order[i]];}
    for(let i=0;i<n;i++){
      for(let j=1;j<width;j++) w[j]=w[j-1]+normal();
      const pull=(Math.sqrt(total)*probit((order[i]+.5)/n)-w[total])/total;
      path[i*width]=S;
      for(let j=1;j<width;j++) path[i*width+j]=S*Math.exp(law.map(j/steps,(w[j]+pull*j)/Math.sqrt(j)));
    }
    return {path,width,n};
  }
  // Powrót do VWAP w czystym ruchu Browna. Jednostką jest sigma dnia, wolumen idzie za wariancją.
  // Wejście o 10:00 w stronę VWAP: bez stopa albo ze stopem w odległości stop * dystans od VWAP.
  function vwapIllusion({first=.15,stop=1,paths=4000,seed=11,cost=0,keep=0}={}){
    const {normal}=gaussian(seed), open=30, length=390, samples=[];
    const v1=first/open, v2=(1-first)/(length-open), s1=Math.sqrt(v1), s2=Math.sqrt(v2);
    let touches=0, wins=0, gross=0, square=0, free=0;
    for(let i=0;i<paths;i++){
      let p=0,pv=0,volume=0,side=0,entry=0,limit=0,done=false,touched=false,pnl=0;
      const path=i<keep?[]:null;
      for(let m=1;m<=length;m++){
        const v=m<=open?v1:v2;
        p+=(m<=open?s1:s2)*normal();
        pv+=p*v;volume+=v;
        const vwap=pv/volume;
        if(path) path.push([p,vwap]);
        if(m===open){side=p>vwap?-1:1;entry=p;limit=stop*Math.abs(p-vwap);continue;}
        if(m<open) continue;
        if(!touched&&side*(p-vwap)>=0){touched=true;touches++;free+=side*(p-entry);}
        if(!done&&(side*(p-vwap)>=0||side*(entry-p)>=limit)){
          done=true;pnl=side*(p-entry);if(side*(p-vwap)>=0) wins++;
        }
        if(touched&&done&&!path) break;
      }
      if(!done) pnl=side*(p-entry);
      if(!touched) free+=side*(p-entry);
      gross+=pnl;square+=pnl*pnl;
      if(path) samples.push(path);
    }
    const mean=gross/paths, touch=touches/paths;
    return {touch,touchSe:Math.sqrt(touch*(1-touch)/paths),win:wins/paths,mean,free:free/paths,
      se:Math.sqrt((square/paths-mean*mean)/paths),net:mean-cost,samples};
  }
  const orb=(x,low,high)=>(x-low)/(high-low);
  // Cont, Kukanov i Stoikov: wkład jednego kroku najlepszych ofert.
  function ofiStep(a,b){
    const dBid=(b.bid>=a.bid?b.bidSize:0)-(b.bid<=a.bid?a.bidSize:0);
    const dAsk=(b.ask<=a.ask?b.askSize:0)-(b.ask>=a.ask?a.askSize:0);
    return {dBid,dAsk,ofi:dBid-dAsk};
  }
  // Prawo liniowe CKS: ruch w tickach = OFI / (2 * głębokość). Logarytm rozdziela presję i kruchość.
  function flowSplit(ofi0,depth0,ofi1,depth1){
    const move0=ofi0/(2*depth0), move1=ofi1/(2*depth1);
    return {move0,move1,pressure:Math.log(ofi1/ofi0),fragility:Math.log(depth0/depth1),total:Math.log(move1/move0)};
  }
  function acf(x,lag){
    const m=sum(x)/x.length;
    let c=0,v=0;
    for(let i=0;i<x.length;i++){
      v+=(x[i]-m)**2;
      if(i+lag<x.length) c+=(x[i]-m)*(x[i+lag]-m);
    }
    return c/v;
  }
  function varianceRatio(price,lag){
    const variance=k=>{
      let s=0;
      for(let i=k;i<price.length;i++) s+=(price[i]-price[i-k])**2;
      return s/(price.length-k);
    };
    return variance(lag)/(lag*variance(1));
  }
  // Predyktor liniowy z autokorelacji: rekurencja Levinsona-Durbina.
  function levinson(r,order){
    let a=[], e=r[0];
    for(let k=1;k<=order;k++){
      let v=r[k];
      for(let j=1;j<k;j++) v-=a[j-1]*r[k-j];
      const c=v/e;
      a=[...a.map((x,j)=>x-c*a[k-2-j]),c];
      e*=1-c*c;
    }
    return a;
  }
  // Metazlecenia o długości Pareto (wykładnik 1 + gamma) dają znaki z pamięcią l^-gamma.
  // Gdy cena rusza się o cały przepływ, powstaje trend. Gdy tylko o zaskoczenie, zostaje dyfuzja.
  function metaorders({n=12000,gamma=.5,active=3,seed=5,order=100}={}){
    const {uniform}=gaussian(seed), signs=new Float64Array(n);
    const draw=()=>({sign:uniform()<.5?-1:1,left:Math.ceil(uniform()**(-1/(1+gamma)))});
    const pool=Array.from({length:active},draw);
    for(let i=0;i<n;i++){
      const k=Math.floor(uniform()*active);
      signs[i]=pool[k].sign;
      if(--pool[k].left<=0) pool[k]=draw();
    }
    const memory=Array.from({length:order+1},(_,l)=>acf(signs,l)), a=levinson(memory,order);
    const permanent=new Float64Array(n), surprise=new Float64Array(n);
    let x=0, y=0;
    for(let i=0;i<n;i++){
      let expected=0;
      for(let j=0;j<order&&j<i;j++) expected+=a[j]*signs[i-1-j];
      permanent[i]=x+=signs[i];
      surprise[i]=y+=signs[i]-expected;
    }
    return {signs,memory,permanent,surprise};
  }
  const squareRootImpact=(share,sigma,Y=1)=>Y*sigma*Math.sqrt(share);
  // k: ile z n poprzednich sesji miało w tej samej minucie wartość co najmniej tak dużą.
  function marketState(rangeRank,volumeRank,n){
    const effect=rangeRank<n/2, effort=volumeRank<n/2;
    return {name:effort?(effect?'Ekspansja':'Wysiłek bez efektu'):(effect?'Próżnia':'Cisza'),
      rarity:(n+1)/(Math.min(rangeRank,volumeRank)+1)};
  }

  // Fala uderzeniowa: co zwykle robi reszta rynków w dniu, w którym jeden rusza o move (logarytm zmiany).
  // Zakres rośnie z siłą wstrząsu jak w rozkładzie t Studenta. Stałe nu i k mierzy pipeline: shock() w build_snapshot.py.
  function shockWave(rows,source,move,{nu,k}){
    const of=(a,b)=>rows.reduce((s,r)=>s+r[a]*r[b],0)/rows.length, own=of(source,source), stretch=Math.sqrt((nu-2+move*move/own)/(nu-1));
    return rows[0].map((_,j)=>{
      const both=of(source,j), all=of(j,j), beta=both/own;
      return {mid:beta*move,wide:j===source?0:k*stretch*Math.sqrt(Math.max(0,all-beta*both)),sigma:Math.sqrt(all)};
    });
  }

  // Rozliczenie zapieczętowanych zapowiedzi. Wyniki pochodzą ze świec zapisanych w tym samym łańcuchu.
  function settle(entries){
    const bars=new Map(entries.flatMap(e=>(e.bars||[]).map(b=>[b[0],b.slice(1)]))), rows=[], walls={days:0,real:[0,0],mirror:[0,0]};
    for(const e of entries){
      if(!e.range) continue;
      for(const h of Object.keys(e.range)){
        let due=e.day;
        for(let i=0;i<h;i++) due=nextSession(due);
        const [lo,hi]=e.range[h], close=bars.get(due)?.[2];
        rows.push({day:e.day,h:+h,due,lo,hi,close,hit:close===undefined?null:close>lo&&close<hi});
      }
      const bar=bars.get(nextSession(e.day));
      if(!e.gex||!bar) continue;
      walls.days++;
      const [high,low,close]=bar;
      for(const wall of [e.gex.call,e.gex.put]) if(wall) for(const [count,v] of [[walls.real,wall],[walls.mirror,e.spot*e.spot/wall]]){
        const above=v>e.spot;
        if(above?high<v:low>v) continue;
        count[0]++;count[1]+=above?close<v:close>v;
      }
    }
    return {rows,walls};
  }

  const api={iso,shift,isSession,closeMinute,nextSession,prevSession,sessionsBetween,etToUtc,activeSession,
    flowAnchors,sofrContinuous,bsGamma,liveSeries,netGex,gexByStrike,wall,gammaFlip,gexDesk,barrierRace,
    wellDensity,breakEven,rogersSatchell,forwardVol,vwapIllusion,orb,ofiStep,flowSplit,varianceRatio,metaorders,
    squareRootImpact,marketState,alignedReturns,correlation,effectiveMarkets,overlap,embed,alignMap,spanningTree,
    percentile,strength,shockWave,settle,globex,portion,probit,law,grains};
  if(typeof module!=='undefined'&&module.exports) module.exports=api;
  else root.DLQT=api;
})(globalThis);
