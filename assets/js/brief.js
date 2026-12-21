(() => {
  'use strict';
  const get=id=>document.getElementById('dlqb-'+id);
  const field=get('copy'), button=get('copy-btn');
  button.onclick=async()=>{
    try{
      await navigator.clipboard.writeText(field.value);
      button.textContent='Skopiowano';
    }catch{
      field.hidden=false;field.select();
      button.textContent='Zaznaczono tekst. Użyj Ctrl+C';
    }
  };
  if(!get('live')) return;
  const tabs=get('filter').querySelectorAll('button'), rows=Array.from(document.querySelectorAll('[data-brief]'));
  function filter(tab){
    tabs.forEach(b=>b.setAttribute('aria-pressed',String(b===tab)));
    rows.forEach(a=>{a.hidden=Boolean(tab.dataset.mode && a.dataset.brief!==tab.dataset.mode);});
    get('empty').hidden=rows.some(a=>!a.hidden);
  }
  tabs.forEach(b=>b.onclick=()=>filter(b));
  filter(tabs[0]);
  const fmt=(n,d=2)=>n.toLocaleString('pl-PL',{maximumFractionDigits:d});
  const add=(parent,tag,text)=>{
    const node=document.createElement(tag);
    node.textContent=text;
    parent.append(node);
    return node;
  };
  async function load(key){
    const res=await fetch(get('live').dataset[key],{cache:'no-cache',signal:AbortSignal.timeout(10000)});
    if(!res.ok) throw Error();
    const doc=await res.json();
    if(doc.schema_version!==2) throw Error();
    return doc;
  }
  async function refresh(){
    try{
      const docs=await Promise.all(['src','vol','news'].map(load));
      const [d,o,n]=docs.map(doc=>doc.data);
      const b=d.benchmarks, v=o.indices, risk=n.risk_summary;
      if(docs.some(x=>x.generated_at_utc!==docs[0].generated_at_utc)) throw Error();
      const title='Rynek na żywo';
      const status=[docs.some(doc=>doc.is_seed_fallback)?'Dane przykładowe lub mieszane':'Odczyty publiczne',
        docs.some(doc=>doc.data_quality.stale_sources.length)?'STALE':'',
        new Date(docs[0].generated_at_utc).toLocaleString('pl-PL',{timeZone:'Europe/Warsaw'})+' PL',
        d.regime_summary.vol_state+' '+fmt(d.regime_summary.score,0)+'/100'].filter(Boolean).join(' · ');
      const copy=[title,status];
      get('status').textContent=status;
      get('kpis').replaceChildren();get('news').replaceChildren();
      for(const [name,value,detail] of [
        ['VXN / VIX',fmt(v.VXN.close)+' / '+fmt(v.VIX.close),'IM NDX ±'+fmt(b.NDX.close*v.VXN.close/100/Math.sqrt(252),1)+' pkt'],
        ['NDX / SPX',fmt(b.NDX.close,0)+' / '+fmt(b.SPX.close,0),'NDX 1D '+fmt(b.NDX.chg_1d_pct)+'%'],
        ['2s10s / HY OAS',fmt(d['2s10s'])+' / '+fmt(d.hy_oas_bp)+' pb','US10Y '+fmt(d.levels.UST['10Y'])+'%'],
        ['Net Liquidity',fmt(d.net_liquidity,0)+' mld USD','Fed po odjęciu TGA i ON RRP'],
        ['USD/PLN & DXY',fmt(b.USDPLN.close,4)+' / '+fmt(b.DXY.close),'EUR/USD '+fmt(b.EURUSD.close,4)],
        ['Ryzyko RSS',fmt(risk.headline_risk_score,1)+'/100',risk.risk_band+' · '+risk.feeds_ok+'/7 kanałów']
      ]){
        const cell=add(get('kpis'),'div',name);
        add(cell,'strong',value);add(cell,'small',detail);
        copy.push(name+' '+value+' · '+detail);
      }
      for(const item of n.items.slice(0,4)){
        if(!/^https:\/\//.test(item.url)) continue;
        const a=add(get('news'),'a','');
        a.href=item.url;a.rel='noopener noreferrer';
        add(a,'small',item.source+' · '+item.topic);
        add(a,'span',item.title);
        copy.push(item.title+' '+item.url);
      }
      const stamp=docs[0].generated_at_utc;
      const version=stamp.slice(0,10).replaceAll('-','')+'-'+stamp.slice(11,13);
      field.value=copy.concat(['OBSERVE_ONLY',location.origin+location.pathname+'?v='+version]).join('\n');
      button.disabled=false;
    }catch{
      get('status').textContent='Brak aktualnego zestawu danych. Zobacz odprawy w archiwum.';
      button.disabled=true;
    }
  }
  refresh();
  setInterval(()=>{if(!document.hidden) refresh();},900000);
})();
