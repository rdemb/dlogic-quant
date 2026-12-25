/* Zapieczętowane zapowiedzi: raz na sesję dopisuje prognozę zakresu i poziomy GEX, zanim rynek się otworzy.
   Każdy wpis nosi skrót SHA-256 z poprzedniego skrótu i własnej treści, więc zmiana starego wpisu psuje wszystkie następne.
   Node zamiast Pythona, bo te same wzory liczy przeglądarka i nie przepisujemy ich drugi raz. */
'use strict';
const fs=require('fs'), path=require('path'), {createHash}=require('crypto');
const root=path.resolve(__dirname,'../../..'), T=require(path.join(root,'assets/js/terminal-math.js'));
const FILE=path.join(root,'terminal/data/ledger.json'), LIVE='https://rdemb.github.io/dlogic-quant/terminal/data/ledger.json';
const START='0'.repeat(64), WALLS=250;
const digest=(before,body)=>createHash('sha256').update(before+'\n'+body).digest('hex');
const round=(v,d=1)=>Math.round(v*10**d)/10**d;

// Pierwszy wpis zapisuje reguły oceny, zanim powstanie jakikolwiek wynik.
const RULES={
  range:'Zakres 68% dla zamknięcia NDX za 1, 5 i 21 sesji pochodzi z silnika o regułach zamrożonych 2026-12-24. Wpis powstaje po zamknięciu sesji i przed otwarciem następnej. Gdy się spóźni, nie ma go wcale. Trafienie: zamknięcie leży wewnątrz zakresu.',
  walls:'Test ścian GEX. Ściana zatrzymała cenę, gdy NDX dotknął jej w ciągu następnej sesji, a zamknął się po tej stronie, po której stał przed sesją. Punktem odniesienia jest lustrzane odbicie ściany względem ceny. Ocena jeden raz, po '+WALLS+' sesjach z odczytem OCC: różnica dwóch częstości, próg 5%. Do tego czasu pokazujemy wyłącznie liczniki.'};

function append(chain,entry){
  const body=JSON.stringify(entry);
  return [...chain,{hash:digest(chain.at(-1)?.hash||START,body),body}];
}
// Numer pierwszego wpisu, który nie zgadza się z łańcuchem, albo -1.
const broken=chain=>chain.findIndex((e,i)=>e.hash!==digest(i?chain[i-1].hash:START,e.body));

function compose(snap,now,last){
  const {FORECAST:e,OCC:o,VXN:v,SOFR:s}=snap.data, bar=e?.bars.find(b=>b[0]===e.as_of);
  if(!bar||e.as_of<=last) return null;
  const next=T.nextSession(e.as_of);
  // Zapowiedź po otwarciu sesji nie jest zapowiedzią.
  if(+now>=T.etToUtc(next,570)) return null;
  const S=bar[3], L=T.law(e), fresh=snap.sources.OCC?.status==='ok'&&o.session===next&&v&&s;
  const desk=fresh&&T.gexDesk(o.chain,next,S,{r:T.sofrContinuous(s.value),sigma:v.value/100}), wall=(w,side)=>w&&(w.level-S)*side>0?w.level:null;
  return {day:e.as_of,made:now.toISOString().slice(0,19)+'Z',spot:S,
    range:Object.fromEntries([1,5,21].map(h=>[h,[-1,1].map(z=>round(S*Math.exp(L.map(h,z))))])),
    gex:desk&&desk.series.length?{net:Math.round(desk.net/1e6),flip:desk.flip&&round(desk.flip),call:wall(desk.call,1),put:wall(desk.put,-1)}:null,
    bars:e.bars.filter(b=>last?b[0]>last&&b[0]<=e.as_of:b===bar)};
}

async function published(){
  for(let i=0;;i++){
    try{
      const r=await fetch(LIVE+'?t='+Date.now(),{signal:AbortSignal.timeout(10000)});
      if(r.status===404) return null;
      if(!r.ok) throw Error('HTTP '+r.status);
      return (await r.json()).chain;
    }catch(error){
      if(i===3) throw error;
      await new Promise(done=>setTimeout(done,3000*(i+1)));
    }
  }
}

async function main(){
  // Bez odczytu opublikowanego rejestru przerywamy wydanie. Starsza kopia z repozytorium skasowałaby nowsze wpisy.
  const live=process.argv.includes('--local')?null:await published();
  let chain=live||(fs.existsSync(FILE)?JSON.parse(fs.readFileSync(FILE,'utf8')).chain:[]);
  // Zerwanego łańcucha nie naprawiamy po cichu.
  const at=broken(chain);
  if(at>=0) throw Error('broken at entry '+at);
  const now=new Date(), snap=JSON.parse(fs.readFileSync(path.join(root,'terminal/data/snapshot.json'),'utf8'));
  if(!chain.length) chain=append(chain,{made:now.toISOString().slice(0,19)+'Z',rules:RULES});
  const entry=compose(snap,now,JSON.parse(chain.at(-1).body).day||'');
  if(entry) chain=append(chain,entry);
  console.log('LEDGER',entry?'sealed '+entry.day:'nothing new','entries='+chain.length);
  fs.writeFileSync(FILE,'{"schema":"terminal-ledger/1","chain":[\n'+chain.map(e=>JSON.stringify(e)).join(',\n')+'\n]}\n');
}
module.exports={append,broken,compose,digest,RULES};
if(require.main===module) main().catch(error=>{console.error('LEDGER_FAILED',error.message);process.exit(1);});
