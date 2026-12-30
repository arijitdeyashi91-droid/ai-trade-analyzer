const $=id=>document.getElementById(id);
function parseCSV(raw){return raw.split(/\\r?\\n/).map(x=>x.trim()).filter(Boolean).map(line=>{const p=line.split(',').map(x=>x.trim());if(p.length<5)throw Error('Each row needs time,open,high,low,close');const n=p.slice(1,5).map(Number);if(n.some(v=>!Number.isFinite(v)))throw Error('Invalid OHLC number in: '+line);return {time:p[0],open:n[0],high:n[1],low:n[2],close:n[3]};});}
function ema(values,period){const k=2/(period+1);let v=values[0];for(let i=1;i<values.length;i++)v=values[i]*k+v*(1-k);return v;}
function pivots(c,kind){const out=[];for(let i=2;i<c.length-2;i++){const v=c[i][kind];let ok=true;for(let j=i-2;j<=i+2;j++){if(j===i)continue;if(kind==='high'&&c[j].high>=v)ok=false;if(kind==='low'&&c[j].low<=v)ok=false;}if(ok)out.push({i,v});}return out;}
function near(a,b,percent=.0018){return Math.abs(a-b)<=Math.max(Math.abs(a)*percent,.25);}
function analyze(c){if(c.length<30)throw Error('Please provide at least 30 candles.');const closes=c.map(x=>x.close),last=c.at(-1),e=ema(closes,200),highs=pivots(c,'high'),lows=pivots(c,'low');const checks=[];
const up=e!==null&&last.close>e,down=last.close<e;checks.push(['EMA 200',up?'Bullish':down?'Bearish':'At EMA',up||down]);
const lastHigh=highs.at(-1),prevHigh=highs.at(-2),lastLow=lows.at(-1),prevLow=lows.at(-2);
const bullStructure=!!(lastHigh&&prevHigh&&lastLow&&prevLow&&lastHigh.v>prevHigh.v&&lastLow.v>prevLow.v);
const bearStructure=!!(lastHigh&&prevHigh&&lastLow&&prevLow&&lastHigh.v<prevHigh.v&&lastLow.v<prevLow.v);
checks.push(['Market structure',bullStructure?'HH + HL':bearStructure?'LH + LL':'Mixed / unclear',bullStructure||bearStructure]);
const trendUp=!!(lows.length>=2&&lows.at(-1).v>lows.at(-2).v),trendDown=!!(highs.length>=2&&highs.at(-1).v<highs.at(-2).v);
checks.push(['Trendline proxy',trendUp?'Rising swing lows':trendDown?'Falling swing highs':'No clear slope',trendUp||trendDown]);
let fibText='Not enough swing points',fibNear=false,fibLevel=null;
if(lastHigh&&lastLow){const lo=Math.min(lastHigh.v,lastLow.v),hi=Math.max(lastHigh.v,lastLow.v),range=hi-lo;const levels=[.382,.5,.618,.786].map(r=>({r,p:bullStructure?hi-range*r:lo+range*r}));const match=levels.find(x=>near(last.close,x.p,.0015));if(match){fibNear=true;fibLevel=match.p;fibText=`Near ${(match.r*100).toFixed(1)}% (${match.p.toFixed(2)})`;}else fibText=levels.map(x=>(x.r*100).toFixed(1)+'% '+x.p.toFixed(2)).join(' • ');}
checks.push(['Fibonacci',fibText,fibNear]);
const recent=c.slice(-12),prior=c.slice(-24,-12);const priorLow=Math.min(...prior.map(x=>x.low)),priorHigh=Math.max(...prior.map(x=>x.high));
const bullSweep=last.low<priorLow&&last.close>priorLow,bearSweep=last.high>priorHigh&&last.close<priorHigh;
checks.push(['Liquidity sweep',bullSweep?'Sell-side swept':bearSweep?'Buy-side swept':'No confirmed sweep',bullSweep||bearSweep]);
const resistance=highs.length?highs.at(-1).v:Math.max(...recent.map(x=>x.high));const support=lows.length?lows.at(-1).v:Math.min(...recent.map(x=>x.low));
const bullBreak=last.close>resistance,bearBreak=last.close<support;
checks.push(['BOS / structure break',bullBreak?'Bullish break':bearBreak?'Bearish break':'No fresh break',bullBreak||bearBreak]);
const srBull=near(last.close,support,.0018),srBear=near(last.close,resistance,.0018);
checks.push(['Support / resistance',srBull?'Near support':srBear?'Near resistance':'Not near latest pivot',srBull||srBear]);
let asian='Unavailable (timestamps must be parseable)';let asianBull=false,asianBear=false;
const rows=c.map(x=>({...x,d:new Date(x.time.replace(' ','T')+'+05:30')}));const valid=rows.filter(x=>!isNaN(x.d));
if(valid.length){const day=valid.at(-1).d.toISOString().slice(0,10);const a=valid.filter(x=>x.d.toISOString().slice(0,10)===day&&x.d.getHours()>=5&&x.d.getHours()<11);if(a.length){const ah=Math.max(...a.map(x=>x.high)),al=Math.min(...a.map(x=>x.low));asian=`High ${ah.toFixed(2)} / Low ${al.toFixed(2)}`;asianBull=last.low<al&&last.close>al;asianBear=last.high>ah&&last.close<ah;}}
checks.push(['Asian high / low',asian,asianBull||asianBear]);
const buy=checks.filter((x,i)=>[0,1,2,3,4,5,6].includes(i)&&((i===0&&up)||(i===1&&bullStructure)||(i===2&&trendUp)||(i===3&&fibNear&&bullStructure)||(i===4&&bullSweep)||(i===5&&bullBreak)||(i===6&&srBull))).length;
const sell=checks.filter((x,i)=>[0,1,2,3,4,5,6].includes(i)&&((i===0&&down)||(i===1&&bearStructure)||(i===2&&trendDown)||(i===3&&fibNear&&bearStructure)||(i===4&&bearSweep)||(i===5&&bearBreak)||(i===6&&srBear))).length;
const side=buy>=3&&buy>sell?'BUY':sell>=3&&sell>buy?'SELL':'WAIT';const score=Math.max(buy,sell);return {checks,side,score,buy,sell,e,support,resistance,fibLevel,last};}
function render(r){$('bias').textContent=r.side;$('bias').className='badge '+(r.side==='BUY'?'buy':r.side==='SELL'?'sell':'neutral');$('headline').textContent=r.side==='WAIT'?'NO CLEAR SETUP':r.side==='BUY'?'HIGHER-PROBABILITY BUY CONDITIONS':'HIGHER-PROBABILITY SELL CONDITIONS';$('score').textContent=`Confluence: ${r.score}/7 • BUY ${r.buy}/7 • SELL ${r.sell}/7`;$('checks').innerHTML=r.checks.map(x=>`<div class="check"><b>${x[0]}</b><span class="${x[2]?'yes':'no'}">${x[1]}</span></div>`).join('');$('entry').textContent=r.side==='WAIT'?'Wait for confirmation':r.last.close.toFixed(2);$('sl').textContent=r.side==='BUY'?r.support.toFixed(2):r.side==='SELL'?r.resistance.toFixed(2):'—';$('tp').textContent=r.side==='BUY'?r.resistance.toFixed(2):r.side==='SELL'?r.support.toFixed(2):'—';$('ema').textContent=r.e.toFixed(2);$('explain').textContent='High Confluence requires at least 4 aligned checks in the same direction. This is a simplified rule-based prototype; validate swing points, session timezone and risk manually.';}
$('analyze').addEventListener('click',()=>{try{const c=parseCSV($('candles').value);render(analyze(c));$('status').textContent=`Analyzed ${c.length} candles.`;}catch(e){$('status').textContent=e.message;}});
$('sample').addEventListener('click',()=>{let p=2610;const lines=[];for(let i=0;i<220;i++){const o=p;p+=Math.sin(i/7)*.7+.09;const h=Math.max(o,p)+.5+(i%4)*.08,l=Math.min(o,p)-.45-(i%3)*.07;lines.push(`2026-12-31 ${String(5+Math.floor(i/12)).padStart(2,'0')}:${String((i%12)*5).padStart(2,'0')},${o.toFixed(2)},${h.toFixed(2)},${l.toFixed(2)},${p.toFixed(2)}`);} $('candles').value=lines.join('\\n');$('status').textContent='Sample data loaded. This is simulated data, not live market data.';});
