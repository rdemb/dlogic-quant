/* Public, dependency-free research primitives. Returns and Sharpe use one period. */
(function (root) {
  'use strict';
  const clamp = x => Math.max(0, Math.min(1, x));
  const sum = a => a.reduce((x,y) => x+y, 0);
  const mean = a => sum(a)/a.length;
  function mulberry32(seed) {
    return function () {
      let x = seed = (seed + 0x6D2B79F5) | 0;
      x = Math.imul(x ^ x >>> 15, x | 1);
      x ^= x + Math.imul(x ^ x >>> 7, x | 61);
      return ((x ^ x >>> 14) >>> 0) / 4294967296;
    };
  }
  function erfcxApprox(x) {
    if (x < 0) return 2*Math.exp(x*x)-erfcxApprox(-x);
    const t = 1/(1+x/2);
    return t*Math.exp(-1.26551223+t*(1.00002368+t*(.37409196+t*(.09678418+
      t*(-.18628806+t*(.27886807+t*(-1.13520398+t*(1.48851587+t*(-.82215223+t*.17087277)))))))));
  }
  function ncdf(x) {
    if (!x) return x===0 ? .5 : NaN;
    const tail = .5*Math.exp(-x*x/2)*erfcxApprox(Math.abs(x)/Math.SQRT2);
    return x>0 ? 1-tail : tail;
  }
  function normPpf(p) {
    if (p<=0 || p>=1) return p===0 ? -Infinity : p===1 ? Infinity : NaN;
    if (p>.97575) return -normPpf(1-p);
    if (p<.02425) {
      const t=Math.sqrt(-2*Math.log(p));
      return (((((-.00778489400243*t-.322396458041)*t-2.40075827716)*t-2.54973253934)*t+4.37466414146)*t+2.93816398270)/
        ((((.00778469570904*t+.32246712907)*t+2.44513413714)*t+3.75440866190)*t+1);
    }
    const q=p-.5, r=q*q;
    return (((((-39.69683028665376*r+220.9460984245205)*r-275.9285104469687)*r+138.357751867269)*r-30.66479806614716)*r+2.506628277459239)*q/
      (((((-54.47609879822406*r+161.5858368580409)*r-155.6989798598866)*r+66.80131188771972)*r-13.28068155288572)*r+1);
  }
  // Bailey polar method; Student innovations have unit variance.
  function sampleStdT(nu, rng=Math.random) {
    if (!(nu>2)) throw RangeError('nu');
    let u,v,w;
    do { u=2*rng()-1; v=2*rng()-1; w=u*u+v*v; } while (w>=1 || !w);
    return u*Math.sqrt((nu-2)*Math.expm1(-2*Math.log(w)/nu)/w);
  }
  function jacobiEigen(A) {
    const n=A.length, a=A.map(r=>r.slice()), v=a.map((r,i)=>r.map((_,j)=>+(i===j)));
    for(let iter=0;iter<60*n*n;iter++){
      let i,j,max=1e-12;
      for(let k=0;k<n;k++) for(let l=0;l<k;l++) if(Math.abs(a[k][l])>max){
        i=k; j=l; max=Math.abs(a[i][j]);
      }
      if(i===undefined) break;
      const t=Math.atan2(2*a[i][j],a[j][j]-a[i][i])/2, c=Math.cos(t), s=Math.sin(t);
      for(const rows of [a,v]) for(const r of rows){
        const x=r[i]; r[i]=c*x-s*r[j]; r[j]=s*x+c*r[j];
      }
      for(let k=0;k<n;k++){
        const x=a[i][k]; a[i][k]=c*x-s*a[j][k]; a[j][k]=s*x+c*a[j][k];
      }
    }
    const idx=a.map((_,i)=>i).sort((i,j)=>a[j][j]-a[i][i]);
    return {eigenvalues:idx.map(i=>a[i][i]),vectors:v.map(r=>idx.map(i=>r[i]))};
  }
  function marchenkoPastur(N,T,evals=[]) {
    const q=Math.sqrt(N/T);
    let variance=1;
    for(let i=0;i<N;i++){
      const bulk=evals.filter(x=>x<=variance*(1+q)**2+1e-12).map(x=>Math.max(0,x));
      if(!bulk.length || Math.abs(mean(bulk)-variance)<1e-12) break;
      variance=mean(bulk);
    }
    return {lambda_minus:variance*(1-q)**2,lambda_plus:variance*(1+q)**2};
  }
  function absorptionAndEntropy(evals) {
    const total=sum(evals), p=evals.filter(x=>x>0).sort((a,b)=>b-a).map(x=>x/total);
    return {AR1:p[0],AR2:sum(p.slice(0,2)),N_eff:Math.exp(-sum(p.map(x=>x*Math.log(x))))};
  }
  function denoiseCorrMatrix(R,N,T) {
    const {eigenvalues:e,vectors:v}=jacobiEigen(R);
    const mp=marchenkoPastur(N,T,e), bulk=e.filter(x=>x<=mp.lambda_plus+1e-12);
    const w=e.map(x=>bulk.includes(x)?Math.max(0,mean(bulk)):x);
    const b=v.map(r=>v.map(t=>sum(r.map((x,i)=>x*t[i]*w[i]))));
    return {R_clean:b.map((r,i)=>r.map((x,j)=>x/Math.sqrt(b[i][i]*b[j][j]))),
      pc1_loadings:v.map(row=>row[0]),pc2_loadings:v.map(row=>row[1]),
      eigenvalues:e,...mp,...absorptionAndEntropy(e)};
  }
  function calcImpliedMove(spot,iv,days=1,annual=252) {
    if(![spot,iv,days,annual].every(Number.isFinite)||spot<=0||iv<0||days<0||annual<=0) throw RangeError('move');
    const pct=iv*Math.sqrt(days/annual);
    return {pct,points:spot*pct/100};
  }
  function calcVrp(iv,rv) {
    if(![iv,rv].every(v=>Number.isFinite(v)&&v>=0)) throw RangeError('spread');
    return iv-rv;
  }
  function classifyVolRegime({vix9d:a,vix:b,vix3m:c,vxn:d},prevState) {
    if(![a,b,c,d].every(x=>Number.isFinite(x)&&x>0&&x<=300)) throw RangeError('vol');
    const score=100*clamp((b-10)/40+.8*(a/c-.75)+.35*(d/b-1.1));
    const edges=[25,55,80];
    let level=edges.filter(x=>score>=x).length;
    if(prevState && Math.abs(prevState.level-level)===1 &&
       Math.abs(edges[Math.min(prevState.level,level)]-score)<3) level=prevState.level;
    return {level,state:['CALM','ELEVATED','STRESS','SL-KILLER'][level],
      StressScore:score,slMultiplier:1+score/100};
  }
  // Survival above -L under arithmetic Brownian motion. Scale the reflected tail analytically.
  function stopSurvivalSingle(L,tau,sigma,mu=0) {
    if(L<=0) return 0;
    if(tau<=0) return 1;
    if(sigma===0) return +(L+mu*tau>0);
    const sd=sigma*Math.sqrt(tau), a=(L+mu*tau)/sd, b=(L-mu*tau)/sd;
    const reflection=b>=0 ? .5*Math.exp(-a*a/2)*erfcxApprox(b/Math.SQRT2)
      : Math.exp(-2*L*mu/(sigma*sigma))*ncdf(-b);
    return clamp(ncdf(a)-reflection);
  }
  function stopSurvivalDouble(L,tau,sigma) {
    if(L<=0) return 0;
    if(tau<=0 || !sigma) return 1;
    const x=sigma*Math.sqrt(tau)/L;
    if(x<.35) return clamp(1-4*ncdf(-1/x));
    let p=0;
    for(let k=1;k<101;k+=2) p+=(k%4===1?1:-1)*Math.exp(-((k*Math.PI*x)**2)/8)/k;
    return clamp(4*p/Math.PI);
  }
  function intradayUShapeVariance(t0Min,durMin,sigmaDay,{length=390,amplitude=.7}={}) {
    const f=t=>t+amplitude*length*Math.sin(2*Math.PI*t/length)/(2*Math.PI);
    return sigmaDay**2*(f(t0Min+durMin)-f(t0Min))/length;
  }
  function pHitTpBeforeSl(tp,sl,costRt=0,mu=0,sigma=1) {
    const x=sl-costRt, w=tp+sl;
    if(x<=0) return 0;
    if(!sigma) return +(mu>0);
    const k=2*mu/(sigma*sigma);
    if(!k) return x/w;
    if(k<0) return Math.exp(k*(w-x))*Math.expm1(k*x)/Math.expm1(k*w);
    return Math.expm1(-k*x)/Math.expm1(-k*w);
  }
  function corr(a,b) {
    const x=mean(a), y=mean(b);
    let u=0,v=0,w=0;
    for(let i=0;i<a.length;i++){
      u+=(a[i]-x)*(b[i]-y); v+=(a[i]-x)**2; w+=(b[i]-y)**2;
    }
    return u/Math.sqrt(v*w);
  }
  function generateFake2({n=1600,seed=42,nu=6,strategy='EMA',cost=.0002}={}) {
    const rng=mulberry32(seed), h0=.0001, bars=[], returns=[], variances=[];
    let h=h0, price=100, fast=price, slow=price, pos=0, gain=0, loss=0;
    const split=Math.floor(.7*n), results=[0,0];
    for(let i=0;i<n;i++){
      const open=price, step=Math.sqrt(h/16);
      let high=open, low=open, r=0, sumSquares=0;
      // Conditional draws of one spherical 16-variate Student vector.
      // The normalized sum still has law t(nu), and each substep has zero conditional mean.
      for(let j=0;j<16;j++){
        const z=sampleStdT(nu+j,rng)*Math.sqrt((nu-2+sumSquares)/(nu+j-2));
        sumSquares+=z*z;
        r+=step*z;
        price=open*(1+r);
        high=Math.max(price,high); low=Math.min(price,low);
      }
      const part=+(i>=split);
      results[part]+=r*pos;
      bars.push({open,high,low,close:price});
      h=.02*h0+.87*h+(.035+(r<0?.15:0))*r*r;
      returns.push(r); variances.push(h);
      fast+=(price-fast)*2/11; slow+=(price-slow)*2/31;
      gain=(13*gain+Math.max(0,r))/14; loss=(13*loss+Math.max(0,-r))/14;
      let next=Math.sign(fast-slow);
      if(strategy==='RSI'){
        const ratio=gain/(gain+loss);
        next=ratio>.7?-1:ratio<.3?1:0;
      } else if(strategy==='Donchian'){
        const past=bars.slice(-21,-1);
        next=pos;
        if(i>=20 && price>Math.max(...past.map(b=>b.high))) next=1;
        if(i>=20 && price<Math.min(...past.map(b=>b.low))) next=-1;
      }
      results[part]-=Math.abs(next-pos)*cost;
      pos=next;
    }
    const m=mean(returns), a=returns.map(Math.abs), z=returns.map(x=>x-m);
    return {bars,split,IS:results[0],OOS:results[1],mean:m,
      acf:corr(a.slice(1),a.slice(0,-1)),leverage:corr(returns,variances),
      kurtosis:mean(z.map(x=>x**4))/mean(z.map(x=>x*x))**2};
  }
  function calcFullDsr({sr,n,trials,gamma_3=0,gamma_4=3,rho_bar=0,V_sr=1/n,confidence=.95}) {
    const g=.5772156649015329, effective=1+(trials-1)*(1-clamp(rho_bar));
    const m=Math.max(2,effective);
    const benchmark=Math.sqrt(V_sr)*((1-g)*normPpf(1-1/m)+g*normPpf(1-1/(m*Math.E)))*Math.min(1,effective-1);
    const variance=1-gamma_3*sr+(gamma_4-1)*sr**2/4;
    if(!(n>1 && variance>0 && V_sr>=0 && trials>=1)) throw RangeError('DSR');
    const DSR=ncdf((sr-benchmark)*Math.sqrt((n-1)/variance));
    const MinTRL=sr<=benchmark?Infinity:Math.ceil(1+variance*(normPpf(confidence)/(sr-benchmark))**2);
    return {DSR,benchmark,MinTRL,effective,V_sr,variance};
  }
  function calcCalibration(pairs) {
    const n=pairs.length, groups=new Map();
    if(!n) throw RangeError('empty');
    let rate=0,Brier=0,LogLoss=0,REL=0,RES=0,ECE=0;
    for(const [p,y] of pairs){
      if(!Number.isFinite(p)||p<0||p>1||![0,1].includes(y)) throw RangeError('p,y');
      rate+=y/n; Brier+=(p-y)**2/n; LogLoss-=Math.log(Math.max(1e-15,y?p:1-p))/n;
      const b=groups.get(p)||{p,n:0,hits:0}; b.n++; b.hits+=y; groups.set(p,b);
    }
    // Exact forecast levels preserve Murphy's identity for unrounded probabilities.
    const bins=Array.from(groups.values()).sort((a,b)=>a.p-b.p);
    for(const b of bins){
      const o=b.hits/b.n, w=b.n/n, z=1.95996398454, d=1+z*z/b.n;
      const c=(o+z*z/(2*b.n))/d, r=z*Math.sqrt((o*(1-o)+z*z/(4*b.n))/b.n)/d;
      Object.assign(b,{o,low:clamp(c-r),high:clamp(c+r)});
      REL+=w*(b.p-o)**2; RES+=w*(o-rate)**2; ECE+=w*Math.abs(o-b.p);
    }
    const UNC=rate*(1-rate);
    return {bins,LogLoss,Brier,Brier_ref:UNC,BSS:UNC?1-Brier/UNC:null,ECE,REL,RES,UNC};
  }
  function runPropMonteCarlo({paths=2000,days=60,seed=19,risk=250,dd=2000,target=3000,
      trades=3,win=.48,rr=1.5,cost=12,dll=750,consistency=.4,pTail=.015,fee=100}={}) {
    let state=(seed|0)||1;
    const tail=pTail*4294967296, boundary=tail+(4294967296-tail)*win;
    const loss=-risk-cost, shock=-3*risk-cost, gain=risk*rr-cost;
    const modes=['Static','EOD Trailing','Intraday Trailing'].map(name=>({
      name,pass:0,ruin:0,timeout:0,histogram:new Uint32Array(days+1),curve:[]}));
    // Common random numbers. Before a breach, all three rules share the same equity.
    for(let path=0;path<paths;path++){
      let equity=0,eod=0,peak=0,best=0,active=3;
      for(let day=1;day<=days && active;day++){
        const start=equity;
        for(let t=0;t<trades;t++){
          // xorshift32, compare unsigned integers against pre-scaled boundaries.
          state^=state<<13; state^=state>>>17; state^=state<<5;
          const u=state>>>0;
          equity+=u<tail?shock:u<boundary?gain:loss;
          if(equity>peak) peak=equity;
          if(active===3 && peak-equity>=dd){modes[2].ruin++; active=2;}
          if(active===2 && eod-equity>=dd){modes[1].ruin++; active=1;}
          if(equity<=-dd){modes[0].ruin++; active=0; break;}
          if(dll>0 && start-equity>=dll) break;
        }
        best=Math.max(best,equity-start); eod=Math.max(eod,equity);
        if(equity>=target && (!consistency || best<=equity*consistency)){
          while(active){const m=modes[--active]; m.pass++; m.histogram[day]++;}
        }
      }
      while(active) modes[--active].timeout++;
    }
    for(const m of modes){
      let total=0;
      for(let d=0;d<=days;d++){
        total+=m.histogram[d]; m.curve.push(total/paths);
        if(m.pass && total>=m.pass/2 && !m.median) m.median=d;
      }
      m.EV_cost=m.pass?fee*(paths-m.pass)/m.pass:Infinity;
      m.pass/=paths; m.ruin/=paths; m.timeout/=paths;
    }
    return modes;
  }
  const formatters=new Map();
  function localParts(date,timeZone) {
    if(!formatters.has(timeZone)) formatters.set(timeZone,new Intl.DateTimeFormat('en-GB',{
      timeZone,hourCycle:'h23',weekday:'short',hour:'2-digit',minute:'2-digit',second:'2-digit'}));
    const parts=Object.fromEntries(formatters.get(timeZone).formatToParts(date).map(p=>[p.type,p.value]));
    return {...parts,minutes:+parts.hour*60 + Number(parts.minute)};
  }
  function sessionStatus(now=new Date()) {
    return [['Asia/Tokyo',540,930],['Europe/London',480,990],['America/New_York',570,960],
      ['Europe/Warsaw',540,1020]].map(([zone,start,end])=>{
      const p=localParts(now,zone);
      return {...p,zone,start,end,open:!['Sat','Sun'].includes(p.weekday)&&p.minutes>=start&&p.minutes<end
        && !(zone==='Asia/Tokyo' && p.minutes>=690 && p.minutes<750)};
    });
  }
  // Descriptive scenarios. No portfolio holdings or dealer exposures are inferred.
  function volControl(rv,target=12){
    if(![rv,target].every(x=>Number.isFinite(x)&&x>0)) return {multiple:null,status:'BRAK DANYCH'};
    return {multiple:target/rv,status:rv<=10?'PRESJA DOKŁADANIA (BUY)':
      rv>=15?'PRESJA REDUKCJI (SELL)':'NEUTRALNA'};
  }
  function trendPivot(q,history){
    const values=history.filter(Number.isFinite);
    const gap=n=>values.length<n?null:100*(q.close/mean(values.slice(-n))-1);
    const ma20=gap(20), ma60=gap(60), z=q.z20d, dd=q.dd60d_pct;
    const up=ma20>0&&ma60>0&&z>=.5&&dd>-5;
    const down=ma20<0&&ma60<0&&z<=-.5&&dd<=-2;
    return {ma20,ma60,z,dd,status:up?'TREND WZROSTOWY':down?'PRESJA SPADKOWA':'STREFA PIVOT'};
  }
  function gammaTension(ratio,vvix,skew,events,now){
    const day=t=>Math.floor(t/86400000);
    function days(key){
      const dates=events.filter(e=>e.category===key).map(e=>Date.parse(e.date_utc)).filter(t=>t>=now);
      return dates.length?day(Math.min(...dates))-day(+now):null;
    }
    const opex=days('OPEX'), quad=days('QUAD');
    const near=[opex,quad].some(d=>d!==null&&d<=3);
    const stress=Number(ratio>1)+Number(vvix>=100)+Number(skew>=150);
    const status=stress>=2||ratio>=1.1?'AKCELERACJA RUCHÓW':
      near&&!stress?'TŁUMIENIE / PINNING':'NEUTRALNA';
    return {opex,quad,ratio,vvix,skew,status};
  }
  function creditSqueeze(hy,z,spread,liquidity){
    const tight=Number(hy>=450||z>=1)+Number(spread>=5)+Number(liquidity<=-1);
    return tight>=2?'ZACISK':hy<400&&z<1&&spread<5&&liquidity>=.5?'OBFITA':'NEUTRALNA';
  }
  function forcedFlow(eq,vol,macro,cross,now=new Date()){
    const c=macro.credit_stress, v=vol.indices;
    const risk=['SPX','NDX'].map(key=>{
      const rv=eq.indices[key].rv20d;
      return {key,rv,...volControl(rv),targets:[10,12,15].map(t=>volControl(rv,t).multiple)};
    });
    const quotes={...eq.indices,...cross.commodities,...cross.fx_pairs,...c.credit_etfs};
    const history={...eq.history,...cross.history,TLT:macro.sources.TLT.history.map(row=>row[1])};
    const pivots=['NDX','SPX','RUT','GOLD','WTI','DXY','TLT'].map(key=>({key,...trendPivot(quotes[key],history[key])}));
    const gamma=gammaTension(v.VIX9D.close/v.VIX.close,v.VVIX.close,v.SKEW.close,vol.opex_dates,now);
    const squeeze=creditSqueeze(c.hy_oas_bp,c.hy_oas_z20d,macro.sofr_iorb,macro.z4w);
    return {risk,pivots,gamma,squeeze};
  }
  function capitalFlow(eq,macro,cross){
    const credit=macro.credit_stress, h=cross.history;
    const ratios=h.GOLD.flatMap((g,i)=>g&&h.COPPER[i]?[g/h.COPPER[i]]:[]).slice(-20);
    const avg=mean(ratios), sd=Math.sqrt(sum(ratios.map(x=>(x-avg)**2))/(ratios.length-1));
    const goldZ=cross.gold_copper_z20d??(sd?(ratios.at(-1)-avg)/sd:0);
    const rates=macro.sources.UST.history.map(row=>row[1]['10Y']);
    const change=q=>q.chg_5d_pct;
    const mag=mean(Object.keys(eq.leaders).filter(k=>k!=='SMH').map(k=>change(eq.leaders[k])));
    const {GOLD,COPPER,WTI}=cross.commodities;
    const scores=[macro.z4w,
      change(credit.credit_etfs.HYG)-5*(rates.at(-1)-rates.at(-6))-credit.hy_oas_z20d,
      mean([change(cross.fx_pairs.DXY),change(cross.fx_pairs.USDPLN)]),
      mean([change(eq.indices.NDX),change(eq.indices.SPX),mag]),
      mean([GOLD,COPPER,WTI,cross.crypto.BTC].map(change))-.5*goldZ];
    const tension=Math.max(credit.hy_oas_z20d,goldZ,-macro.z4w);
    const links=[[0,1],[0,2],[0,3],[0,4],[1,3],[2,4],[1,2],[3,4]].map(([a,b])=>{
      const diff=a===0?scores[a]+scores[b]:scores[b]-scores[a];
      const strength=clamp(Math.abs(diff)/5);
      const warn=tension>=1.25&&(a===1||b===1||b===4);
      return {a,b,reverse:diff<0,count:diff?2+Math.round(11*strength):0,
        speed:.08+.22*strength,color:warn?'warn':diff<0?'dn':'up'};
    });
    return {scores,links,tension,goldZ};
  }
  const api={volControl,trendPivot,gammaTension,creditSqueeze,forcedFlow,capitalFlow,
    mulberry32,ncdf,normPpf,erfcxApprox,sampleStdT,jacobiEigen,marchenkoPastur,
    absorptionAndEntropy,denoiseCorrMatrix,calcImpliedMove,calcVrp,classifyVolRegime,stopSurvivalSingle,stopSurvivalDouble,
    intradayUShapeVariance,pHitTpBeforeSl,generateFake2,calcFullDsr,calcCalibration,runPropMonteCarlo,
    localParts,sessionStatus};
  if(typeof module!=='undefined' && module.exports) module.exports=api;
  else root.DLQ=api;
})(globalThis);
