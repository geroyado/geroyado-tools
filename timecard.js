// 在宅勤務タイムカード 画面（保存とログインは timecard_store.js）
import * as S from './timecard_store.js?v=7';
const $=i=>document.getElementById(i),esc=s=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// 日付と時刻はすべて日本時間で扱う
const p2=n=>String(n).padStart(2,'0'),iso=d=>d.getFullYear()+'-'+p2(d.getMonth()+1)+'-'+p2(d.getDate()),D=s=>{const[a,b,c]=s.split('-').map(Number);return new Date(a,b-1,c)};
const J=9*36e5,utc=s=>{const[a,b,c]=s.split('-').map(Number);return Date.UTC(a,b-1,c)};
const today=()=>new Date(Date.now()+J).toISOString().slice(0,10),minOf=(ms,base)=>Math.floor((ms+J-utc(base))/6e4),nowMin=base=>minOf(Date.now(),base);
const stamp=ms=>ms?new Date(ms+J).toISOString().slice(0,16).replace('T',' '):'';
const hm=m=>m==null?'':(m>=1440?'翌':'')+p2(Math.floor(m%1440/60))+':'+p2(m%60),tv=m=>m==null?'':p2(Math.floor(m%1440/60))+':'+p2(m%60);
const dur=m=>(m<0?'−':'')+Math.floor(Math.abs(m)/60)+':'+p2(Math.abs(m)%60),W='日月火水木金土',mon=(m,k)=>{const d=D(m+'-01');d.setMonth(d.getMonth()+k);return iso(d).slice(0,7)};
const add=(s,k)=>{const d=D(s);d.setDate(d.getDate()+k);return iso(d)},mj=m=>+m.slice(0,4)+'年'+ +m.slice(5)+'月度',dj=s=>+s.slice(5,7)+'/'+ +s.slice(8)+'（'+W[D(s).getDay()]+'）';
const TRIP='視察・出張',CATS=['会計・試算表','按分是正','施設企画','商品・購買','打合せ',TRIP,'その他'],KIND=['文書','表計算','メール','発注・選定','打合せ記録','視察・出張の報告','写真・図面','その他'],TYPE={n:'通常勤務',p:'有給休暇',h:'法定休日労働',t:'出張（所定時間扱い）'};
// 16日始まり・15日締め。締め日の月を「〇月度」と呼ぶ（例：2027年1月度＝12/16〜1/15）
const CLOSE=15,per=d=>+d.slice(8)>CLOSE?mon(d.slice(0,7),1):d.slice(0,7);
const dates=m=>{const a=[],z=m+'-'+p2(CLOSE);for(let d=mon(m,-1)+'-'+p2(CLOSE+1);d<=z;d=add(d,1))a.push(d);return a},dim=m=>dates(m).length,range=m=>{const a=dates(m);return dj(a[0])+'〜'+dj(a[a.length-1])};
const wdays=m=>dates(m).filter(d=>D(d).getDay()%6).length;
// 有給休暇と所定時間扱いの出張は、開始・終了の時刻を持たない
const noTime=y=>y.type==='p'||y.type==='t';
let me=null,st={tab:'punch',m:per(today()),q:'',emp:''},db=null,staff=[],stop=null,from='',draft=null,busy=false,dirty=false;
const txt=v=>!v?'記録なし':v.void?'取消':v.type==='p'?'有給休暇':v.type==='t'?'出張（所定時間扱い '+dur(v.m)+'）':(v.type==='h'?'法定休日 ':'')+hm(v.s)+'〜'+(hm(v.e)||'未終了')+' 休憩'+dur(brk(v));
const brk=y=>(y.b||[]).reduce((a,x)=>a+((x.e??x.s)-x.s),0),work=y=>!y||y.void||y.type==='p'?0:y.type==='t'?y.m||0:y.e==null?0:y.e-y.s-brk(y);
const ov=(a,b)=>[[0,300],[1320,1740],[2760,3180]].reduce((t,[x,z])=>t+Math.max(0,Math.min(b,z)-Math.max(a,x)),0);
const night=y=>!work(y)?0:ov(y.s,y.e)-y.b.reduce((a,x)=>a+ov(x.s,x.e),0);
const short=y=>{if(noTime(y))return false;const w=work(y),b=brk(y);return w>480&&b<60||w>360&&b<45};
const isFlex=m=>!!db.set.flex&&m>=db.set.flex;
function calc(m){
  const r={t:0,h:0,n:0,pd:0,days:0,over:0,flex:isFlex(m)},ds=dates(m),wd=db.set.wd[m]??wdays(m);
  for(const d of ds){const y=db.days[d];if(!y||y.void)continue;if(y.type==='p'){r.pd++;continue}const w=work(y);if(!w)continue;r.days++;r.n+=night(y);y.type==='h'?r.h+=w:r.t+=w}
  r.wd=wd;r.frame=db.set.sp?wd*480:Math.floor(2400*dim(m)/7);r.need=Math.min(wd*db.set.std,r.frame);r.diff=r.t+r.pd*db.set.std-r.need;
  if(r.flex)r.over=Math.max(0,r.t-r.frame);
  else{let d=add(ds[0],-D(ds[0]).getDay()),c=0;for(;d<=ds[ds.length-1];d=add(d,1)){if(!D(d).getDay())c=0;const y=db.days[d],w=y&&(y.type==='n'||y.type==='t')?work(y):0,o=Math.max(0,w-480),a=w-o,x=Math.max(0,c+a-2400);c+=a-x;if(d>=ds[0])r.over+=o+x}}
  return r}
const bar=y=>{if(!y||y.s==null)return'';const A=360,Z=1740,q=x=>Math.max(0,Math.min(100,(x-A)/(Z-A)*100)),e=y.e??Math.max(y.s,openEnd(y)),i=(a,b,c)=>`<i class="${c}" style="left:${q(a)}%;width:${q(b)-q(a)}%"></i>`;return`<div class="bar" aria-hidden="true">${i(y.s,e,'')}${y.b.map(x=>i(x.s,x.e??e,'b')).join('')}</div>`};
let cur=null;const openEnd=()=>cur?nowMin(cur):0;
function active(){const t=today(),y=add(t,-1),o=db.days[y];if(o&&!o.void&&o.s!=null&&o.e==null&&nowMin(y)<1740+720)return y;return t}
const toast=s=>{$('toast').textContent=s;$('toast').hidden=false;clearTimeout(toast.t);toast.t=setTimeout(()=>$('toast').hidden=true,2600)};
const locked=d=>db.lock[per(d)],isAdmin=()=>me?.role==='admin';
const outs=y=>y?.out?.length?`<ul class="o">${y.out.map(o=>`<li>${esc(o.t)}<span class="s">　${esc(o.k)}${o.w?'・'+esc(o.w):''}・登録 ${stamp(o.firstAt||o.at)}</span></li>`).join('')}</ul>`:'';

// 打刻と修正を時刻順にたどって、その日の状態を組み立てる
function build(raw){
  const c=raw.cfg,o={set:{name:c.name||'',std:c.std||480,flex:c.flex||'',sp:!!c.sp,start:c.start||'',wd:c.wd||{}},days:{},lock:{},req:raw.reqs.filter(r=>r.status==='pending').sort((a,b)=>a.at-b.at),reqAll:raw.reqs,log:(raw.log||[]).sort((a,b)=>b.at-a.at)};
  raw.locks.forEach(l=>{if(l.locked&&l.id[0]==='k')o.lock[l.id.slice(1)]=stamp(l.at)});
  const pick=y=>({type:y.type,m:y.m||0,s:y.s,e:y.e,b:y.b.map(x=>({...x})),void:!!y.void});
  for(const x of [...raw.events.map(x=>({...x,E:1})),...raw.fixes].sort((a,b)=>a.at-b.at)){
    let y=o.days[x.date];
    if(!x.E){const old=y?pick(y):null;y=y||(o.days[x.date]={hist:[],late:true});Object.assign(y,pick(x.v));y.hist.push({at:x.at,why:x.why,by:x.req?'本人の申請を管理者が承認':'管理者',a:old,b:pick(x.v)});continue}
    const n=minOf(x.at,x.date);
    if(x.kind==='start'){if(!y||y.void)o.days[x.date]={type:'n',s:n,e:null,b:[],hist:y?.hist||[],late:false};else if(y.e!=null&&!noTime(y)){if(n>y.e)y.b.push({s:y.e,e:n});y.e=null}continue}
    if(!y||y.void||y.e!=null||noTime(y))continue;
    const l=y.b[y.b.length-1],on=l&&l.e==null;
    if(x.kind==='out'&&!on)y.b.push({s:n,e:null});
    if(x.kind==='back'&&on)l.e=n;
    if(x.kind==='end'){if(on)l.e=n;y.e=n}
  }
  const N={};raw.notes.forEach(n=>N[n.date]=n);
  for(const d in o.days){const n=N[d]||{};Object.assign(o.days[d],{cat:n.cat||[],memo:n.memo||'',trip:n.trip||'',noteAt:n.at,out:raw.outs.filter(x=>x.date===d&&!x.void).sort((a,b)=>a.at-b.at)})}
  return o}
function sub(f){if(stop)stop();stop=null;from=f;db=null;draw();if(st.emp)stop=S.watch(st.emp,f,isAdmin(),r=>{db=build(r);soft()},()=>{$('main').innerHTML='<section class="card"><p class="err">記録を読み込めませんでした。通信を確かめて、開き直してください。</p></section>'})}
const need=m=>mon(m,-1)+'-01',reach=m=>{if(need(m)<from)sub(need(m));else draw()};
// 入力中は画面を描き直さず、入力欄を離れてから反映する
const typing=()=>{const a=document.activeElement;return a&&$('main').contains(a)&&/^(INPUT|TEXTAREA|SELECT)$/.test(a.tagName)&&a.type!=='checkbox'};
const soft=()=>{if(typing()){dirty=true;olist()}else draw()};
async function run(f,ok,msg){if(busy)return false;if(!navigator.onLine){toast('通信がつながっていません。記録されていません');return false}
  busy=true;document.body.style.cursor='progress';
  try{await f();if(ok)toast(ok);return true}
  catch(e){console.error(e);const t=msg?.(e)||'保存できませんでした。もう一度お試しください';if($('dlg').open&&$('er'))$('er').textContent=t;else toast(t);return false}
  finally{busy=false;document.body.style.cursor=''}}

const note=d=>{const y=db.days[d];return draft?.d===d?draft:{d,cat:y?.cat||[],memo:y?.memo||'',trip:y?.trip||''}};
const noteForm=(n,p,dis)=>`<div class="row" style="margin-top:10px">${CATS.map((c,i)=>`<label class="row" style="gap:6px;min-height:36px"><input type="checkbox" id="${p}c${i}" data-n="${p}" ${n.cat.includes(c)?'checked':''} ${dis}>${c}</label>`).join('')}</div>
  <label class="f" id="${p}tl" ${n.cat.includes(TRIP)?'':'hidden'}>行き先・訪問先と目的<input id="${p}trip" data-n="${p}" value="${esc(n.trip)}" ${dis} placeholder="例：東京　ホテル業界の展示会。客室備品の比較"></label>
  <label class="f">業務メモ<textarea id="${p}memo" data-n="${p}" rows="2" ${dis} placeholder="行ったこと、判断したこと">${esc(n.memo)}</textarea></label>`;
const isTrip=p=>$(p+'c'+CATS.indexOf(TRIP)).checked,readNote=p=>({cat:CATS.filter((c,i)=>$(p+'c'+i).checked),memo:$(p+'memo').value.trim(),trip:isTrip(p)?$(p+'trip').value.trim():''});

function vPunch(){
  cur=active();const y=db.days[cur],live=y&&!y.void,b=live&&y.b[y.b.length-1],onB=b&&b.e==null,s=!live||noTime(y)?0:y.e!=null?3:onB?2:1,L=locked(cur),dis=L?'disabled':'';
  const B=(a,t,on,p)=>`<button data-a="punch" data-k="${a}" class="${p&&on?'p':''}" ${on&&!L?'':'disabled'}>${t}</button>`;
  return`<section class="card"><p class="s">${esc(me.name)}さん　${dj(cur)}　${live&&noTime(y)?TYPE[y.type]:['勤務前','勤務中','中抜け中','終了済み'][s]}</p><div class="clock n" id="clock"></div>
  <div class="punch">${B('start',s===3?'勤務を再開':'開始',(s===0&&!live)||s===3,1)}${B('out','中抜け',s===1)}${B('back','戻り',s===2,1)}${B('end','終了',s===1||s===2,s===1)}</div>${L?'<p class="warn">この月は確定済みです。</p>':''}
  ${live&&y.s!=null?`<div style="margin-top:18px">${bar(y)}<p class="n" style="margin-top:8px">開始 ${hm(y.s)}${y.b.map(x=>`　中抜け ${hm(x.s)}〜${hm(x.e)}`).join('')}${y.e!=null?`　終了 ${hm(y.e)}　<b>実働 ${dur(work(y))}</b>`:''}</p></div>`:''}</section>
  <section class="card"><h2>今日の業務</h2>${live?noteForm(note(cur),'n',dis)+`<div class="row" style="margin-top:12px"><button class="p" data-a="savenote" ${dis}>業務を保存</button><span class="s" id="nst">${draft?.d===cur?'未保存の内容があります':y.noteAt?'保存 '+stamp(y.noteAt):''}</span></div>`:'<p class="s" style="margin-top:6px">開始を押すと入力できます。</p>'}</section>
  <section class="card"><div class="row"><h2 class="sp">今日の成果物</h2><button data-a="addout" data-d="${cur}" ${live&&!L?'':'disabled'}>成果物を追加</button></div>${outs(live?y:null)||'<p class="s">作成した資料、送ったメール、選んだ品、出張の報告などを残します。</p>'}</section>
  <section class="card"><div class="row"><div class="sp" style="flex-basis:200px"><h2>打刻を忘れたとき</h2><p class="s">時刻と理由を書いて管理者に申請します。</p></div><button data-a="edit" data-d="${live?cur:''}">打刻の修正を申請</button></div>${[...db.reqAll].sort((a,b)=>b.at-a.at).slice(0,3).map(q=>`<div class="h">${dj(q.date)}　${esc(txt(q.v))}　<span class="tag">${{pending:'確認待ち',ok:'承認',ng:'却下'}[q.status]}</span></div>`).join('')}</section>`}
const mbar=()=>`<div class="row"><button data-a="m" data-k="-1" aria-label="前の月">←</button><h2>${mj(st.m)}</h2><button data-a="m" data-k="1" aria-label="次の月">→</button><span class="sp s" style="flex-basis:170px">${range(st.m)}</span>${db.lock[st.m]?'<span class="tag">確定済み</span>':''}</div>`;
// 日付・時刻・区分が同じか（業務メモと成果物は勤務の事実とは別に扱う）
const key=v=>JSON.stringify([v.type,v.m||0,v.s,v.e,v.b.map(x=>[x.s,x.e]),!!v.void]),same=(a,b)=>key(a)===key(b);
const flags=(d,y)=>[y.type==='t'&&'時刻の記録なし',y.type==='h'&&'法定休日',y.late&&'後日記録',db.set.start&&d<db.set.start&&'運用開始前',!y.late&&y.hist.some(h=>h.a&&!same(h.a,h.b))&&'時刻修正'].filter(Boolean);
// 運用開始日より前を含む月度は、全勤務の記録ではないことを明記する
const part=m=>db.set.start&&dates(m)[0]<db.set.start?`タイムカードの運用開始（${db.set.start.replace(/-/g,'/')}）より前の期間を含みます。開始前は一部の勤務日だけを記録しており、合計はこの月度の全勤務を示すものではありません。`:'';
function vMonth(){
  const r=calc(st.m),K=(t,v,h)=>`<div class="${h?'hot':''}"><span class="s">${t}</span><b class="n">${v}</b></div>`,A=isAdmin();cur=active();
  return`<section class="card">${mbar()}<div class="kpi">${K('実働',dur(r.t))}${K('所定',dur(r.need))}${r.flex?K('過不足',dur(r.diff),r.diff<0):''}${K('法定時間外',dur(r.over),r.over>0)}${K('深夜',dur(r.n),r.n>0)}${r.h?K('法定休日',dur(r.h),1):''}${K('勤務日数',r.days+'日'+(r.pd?'＋有休'+r.pd:''))}</div>
  <p class="s" style="margin-top:12px">${r.flex?`フレックス計算（1か月単位）。法定の総枠は${dur(r.frame)}で、これを超えた分が時間外です。`:'通常計算。1日8時間・週40時間を超えた分が時間外です。'}</p>${part(st.m)?`<p class="warn">${part(st.m)}</p>`:''}</section>
  <section class="card"><div class="row"><h2 class="sp">日ごとの記録</h2><button data-a="print">印刷・PDF</button><button data-a="copy">表をコピー</button><button data-a="edit" data-d="">${A?'過去の日を追加':'抜けた日を申請'}</button></div>
  <p class="s" style="margin:4px 0 10px">帯は6時から翌5時。青が勤務、黄が中抜けです。</p>
  ${live().reverse().map(d=>{const y=db.days[d],off=y.void||noTime(y),x=locked(d)||y.void?'disabled':'';return`<div class="day"><b>${dj(d)}</b><div>${off?`<span class="tag">${y.void?'取消':TYPE[y.type]}</span>`:bar(y)}</div><b class="n">${y.void||y.type==='p'?'':!off&&y.e==null?'終了なし':dur(work(y))}</b>
  <div class="m"><div class="row n">${off?'':`${hm(y.s)}〜${hm(y.e)}　休憩${dur(brk(y))}`}${!y.void&&short(y)?'<span class="tag r">休憩不足</span>':''}${flags(d,y).map(f=>`<span class="tag">${f}</span>`).join('')}</div>${[y.cat.join('、'),y.trip,y.memo].filter(Boolean).map(esc).join('　')}${outs(y)}
  <div class="row" style="margin-top:6px"><button class="mini" data-a="edit" data-d="${d}">${A?'打刻を修正':'修正を申請'}</button><button class="mini" data-a="note" data-d="${d}" ${x}>業務を書く</button><button class="mini" data-a="addout" data-d="${d}" ${x}>成果物を追加</button>${A&&y.hist.length?`<button class="mini" data-a="hist" data-d="${d}">履歴を見る</button>`:''}</div></div></div>`}).join('')||'<p>この月の記録はありません。</p>'}${A&&dates(st.m).some(d=>db.days[d]?.void)?`<details style="margin-top:14px"><summary class="s" style="cursor:pointer">取り消した日（管理者だけに表示）</summary>${dates(st.m).filter(d=>db.days[d]?.void).map(d=>`<div class="h row"><span class="sp">${dj(d)}</span><button class="mini" data-a="hist" data-d="${d}">履歴を見る</button></div>`).join('')}</details>`:''}</section>`}
const vOut=()=>`<section class="card">${mbar()}<label class="f">記録を探す（全期間。行き先、業務メモ、成果物）<input id="q" type="search" value="${esc(st.q)}" placeholder="例：美山荘、試算表、松久"></label><div id="ol"></div></section>`;
function olist(){if(!$('ol'))return;const q=st.q.trim().toLowerCase(),a=Object.keys(db.days).sort().reverse().filter(d=>q||per(d)===st.m).flatMap(d=>db.days[d].void?[]:db.days[d].out.map(o=>({d,o}))).filter(x=>!q||q.split(/[\s　]+/).every(w=>[x.o.t,x.o.k,x.o.w].join(' ').toLowerCase().includes(w)));
  // 検索語があるときは、業務メモなどが一致した日も並べる（空白で区切ると、すべてを含む日に絞る）
  const ws=q.split(/[\s　]+/).filter(Boolean),hit=!ws.length?[]:Object.keys(db.days).sort().reverse().filter(d=>{const y=db.days[d];if(y.void)return false;const t=[d,dj(d),y.cat.join(' '),y.trip,y.memo,...y.out.map(o=>[o.t,o.k,o.w].join(' ')),...(isAdmin()?y.hist.map(h=>h.why):[])].join(' ').toLowerCase();return ws.every(w=>t.includes(w))});
  const found=!ws.length?'':`<h3 style="margin-top:16px">勤務の記録　${hit.length}日</h3>`+hit.map(d=>{const y=db.days[d];return`<div class="h row"><div class="sp"><b>${d.slice(0,4)}年 ${dj(d)}</b><br>${[y.cat.join('、'),y.trip,y.memo].filter(Boolean).map(esc).join('　')||'<span class="s">業務メモなし</span>'}</div><button class="mini" data-a="go" data-d="${d}">この日を開く</button></div>`}).join('')+'<h3 style="margin-top:18px">成果物</h3>';
  $('ol').innerHTML=found+`<p class="s" style="margin:12px 0">${a.length}件</p>`+a.map(({d,o})=>`<div class="h row"><div class="sp"><b>${esc(o.t)}</b><br><span class="s">${dj(d)}の勤務　${esc(o.k)}${o.w?'　'+esc(o.w):''}　登録 ${stamp(o.firstAt||o.at)}</span></div><button class="mini d" data-a="delout" data-i="${esc(o.id)}" ${locked(d)?'disabled':''}>取り消す</button></div>`).join('')}
function vAdmin(){const r=calc(st.m),L=db.lock[st.m];
  return`<section class="card"><h2>修正の申請</h2>${db.req.map(q=>`<div class="h"><b>${dj(q.date)}</b>${q.from?'　（'+dj(q.from)+'からの日付変更）':''}<br>今の記録：${esc(txt(db.days[q.from||q.date]))}<br>申請内容：${esc(txt(q.v))}<br>資料・理由：${esc(q.why||'日付の変更')}　<span class="s">${stamp(q.at)}</span><div class="row" style="margin-top:8px"><button class="p" data-a="ok" data-i="${esc(q.id)}" ${locked(q.date)||q.from&&locked(q.from)?'disabled':''}>承認する</button><button data-a="ng" data-i="${esc(q.id)}">却下する</button>${locked(q.date)?'<span class="s">先に月の確定を解除してください</span>':''}</div></div>`).join('')||'<p class="s">申請はありません。</p>'}</section>
  <section class="card">${mbar()}<p style="margin-top:12px">${L?`${L} に確定しました。修正するには理由を書いて解除します。`:'内容を確かめて確定すると、この月は修正できなくなります。'}</p>
  ${L?'<label class="f">解除の理由<input id="ulwhy"></label>':''}<div class="row" style="margin-top:12px"><button class="${L?'':'p'}" data-a="${L?'unlock':'lock'}">${L?'確定を解除':'この月を確定'}</button></div></section>
  <section class="card"><h2>勤務の設定</h2><div class="g2"><label class="f">フレックスの適用開始（〇月度。規定がなければ空欄）<input type="month" id="sflex" value="${esc(db.set.flex)}"></label><label class="f">タイムカードの運用開始日<input type="date" id="sstart" value="${esc(db.set.start)}"></label>
  <label class="f">標準の1日（時間）<input type="number" id="sstd" min="1" max="8" step="0.5" value="${db.set.std/60}"></label><label class="f">${mj(st.m)}の所定労働日数<input type="number" id="swd" min="0" max="31" value="${r.wd}" ${L?'disabled':''}></label></div>
  <label class="row f" style="display:flex;flex-wrap:nowrap"><input type="checkbox" id="ssp" ${db.set.sp?'checked':''}><span>完全週休2日の特例を使う（労使協定で定めた場合。総枠を「所定日数×8時間」にします）</span></label>
  <p class="warn">勤務表は16日始まり・15日締めです。空欄の間と適用開始より前は、通常の計算（1日8時間・週40時間）です。就業規則と労使協定が整った月度を入れてください。</p></section>
  <section class="card"><h2>操作の記録</h2>${db.log.slice(0,50).map(l=>`<div class="h">${stamp(l.at)}　${esc(l.text)}</div>`).join('')||'<p class="s">確定、解除、設定変更がここに残ります。</p>'}</section>`}
const vStaff=()=>`<section class="card"><h2>登録済みの職員</h2>${staff.map(s=>`<div class="h row"><div class="sp"><b>${esc(s.name)}</b><br><span class="s">社員番号 ${esc(s.emp)}${s.active?'':'　利用停止中'}</span></div><button class="mini ${s.active?'d':''}" data-a="active" data-i="${esc(s.emp)}" data-v="${s.active?'':1}">${s.active?'利用を停止':'利用を再開'}</button></div>`).join('')||'<p class="s">まだ登録がありません。</p>'}</section>
  <section class="card"><h2>職員を登録</h2><form id="newstaff" autocomplete="off"><div class="g2"><label class="f">社員番号（半角英数字）<input id="ne" required pattern="[A-Za-z0-9]+" maxlength="20"></label><label class="f">氏名<input id="nn" required></label><label class="f">初期パスワード（8文字以上）<input id="np" type="password" minlength="8" required autocomplete="new-password"></label><label class="f">運用開始日<input id="ns" type="date" required value="${today()}"></label></div>
  <p class="s" style="margin-top:12px">初期パスワードは本人に伝え、最初のログイン後に本人が変更してください。</p><p class="err" id="ner" role="alert"></p><div class="row"><button class="p">登録する</button></div></form></section>`;
const vLogin=t=>`<section class="card" style="max-width:420px;margin-inline:auto"><h2>ログイン</h2><form id="login"><label class="f">社員番号<input id="lid" name="username" autocomplete="username" autocapitalize="none" required></label><label class="f">パスワード<input id="lpw" name="password" type="password" autocomplete="current-password" required></label><p class="err" id="ler" role="alert">${t}</p><div class="row"><button class="p">ログイン</button></div></form><p class="s" style="margin-top:14px">管理者は、社員番号の欄に資料庫のメールアドレスを入れてください。</p></section><section class="card" style="max-width:420px;margin-inline:auto;text-align:center"><h2>スマートフォンで開く</h2><img src="timecard_qr.svg" alt="在宅勤務タイムカードを開くQRコード" width="200" height="200" style="display:block;margin:14px auto;border-radius:8px"><p class="s">カメラで読み取ると、このログイン画面が開きます。ホーム画面に追加しておくと、次から早く開けます。</p></section>`;
const TABS={punch:['打刻',vPunch,'staff'],month:['勤務表',vMonth],out:['成果物・検索',vOut],admin:['確認・設定',vAdmin,'admin'],staff:['職員',vStaff,'admin']};
function draw(){dirty=false;const on=me?.role==='staff'||isAdmin();$('acct').hidden=!me;$('nv').hidden=!on;$('pick').hidden=!isAdmin()||!staff.length;$('chpw').hidden=isAdmin();if(!on)return;
  $('who').innerHTML=staff.map(s=>`<option value="${esc(s.emp)}" ${s.emp===st.emp?'selected':''}>${esc(s.name)}</option>`).join('');
  const ks=Object.keys(TABS).filter(k=>!TABS[k][2]||TABS[k][2]===me.role);if(!ks.includes(st.tab))st.tab=ks[0];
  $('nav').innerHTML=ks.map(k=>`<button data-a="tab" data-k="${k}" ${st.tab===k?'aria-current="page"':''}>${TABS[k][0]}${k==='admin'&&db?.req.length?`（${db.req.length}）`:''}</button>`).join('');
  $('main').innerHTML=st.tab==='staff'||db?TABS[st.tab][1]():`<section class="card"><p>${st.emp?'読み込んでいます…':'「職員」の画面で、最初の職員を登録してください。'}</p></section>`;if(db)olist();tick()}
const tick=()=>{const c=$('clock');if(c)c.textContent=new Date(Date.now()+J).toISOString().slice(11,16)};

const dlg=h=>{$('dlg').innerHTML=h;$('dlg').showModal()};
function edit(d){const A=isAdmin();if(d&&locked(d))return toast('確定済みの月です。'+(A?'確認・設定の画面で解除してください':'管理者に連絡してください'));
  const has=d&&db.days[d],y=has||{type:'n',s:null,e:null,b:[]};
  dlg(`<h2 id="dt">${A?'打刻を修正・追加':'打刻の修正を申請'}</h2><div class="g2"><label class="f">日付${has&&!has.void?'（日付だけの変更は理由不要）':''}<input type="date" id="ed" value="${d}" max="${today()}" ${has&&has.void?'disabled':''}></label><label class="f">区分<select id="et">${Object.keys(TYPE).map(k=>`<option value="${k}" ${y.type===k?'selected':''}>${TYPE[k]}</option>`).join('')}</select></label>
  <label class="f" id="emw">1日あたりの扱い時間<input type="number" id="em" min="0.5" max="24" step="0.25" value="${(y.m||db.set.std)/60}"></label>${has?'':`<label class="f" id="elw">最終日（続けて入れる場合）<input type="date" id="el" max="${today()}"></label>`}</div>
  <div id="etm"><div class="g2"><label class="f">開始<input type="time" id="es" value="${tv(y.s)}"></label><label class="f">終了（開始より前の時刻は翌日扱い）<input type="time" id="ee" value="${tv(y.e)}"></label></div>
  <p style="margin-top:12px;font-size:14px">中抜け・休憩</p>${Array.from({length:Math.max(4,y.b.length+1)},(_,i)=>y.b[i]||{}).map((b,i)=>`<div class="row br" style="flex-wrap:nowrap;margin-top:6px"><input type="time" aria-label="休憩${i+1}の開始" value="${tv(b.s)}">〜<input type="time" aria-label="休憩${i+1}の終了" value="${tv(b.e)}"></div>`).join('')}
</div><p class="s" id="etn" style="margin-top:10px">時刻を記録せず、1日ごとに上の時間を働いたものとして数えます。実際の時刻が分かる日は「通常勤務」で時刻を入れてください。管理者が同行した出張や、随時指示を受けていた出張では使えない場合があります。仕事をしなかった日は含めないでください。</p>
  <label class="f"><span id="ewl">照合できる資料・理由（必須）</span><textarea id="ew" rows="2" placeholder="例：〇〇様の名刺、ETCの明細、20:45の送信メール"></textarea></label><p class="err" id="er" role="alert"></p>
  <div class="row"><button class="p" data-a="saveedit" data-d="${has?d:''}">${A?'修正を保存':'申請する'}</button><button data-a="close">やめる</button><span class="sp"></span>${A&&has&&!has.void?`<button class="d" data-a="void" data-d="${d}">この日を取り消す</button>`:''}</div>`);etype()}
function etype(){const t=$('et').value;$('etm').hidden=noTime({type:t});$('emw').hidden=$('etn').hidden=t!=='t';if($('elw'))$('elw').hidden=t!=='t'}
async function saveEdit(orig){const E=t=>{$('er').textContent=t},A=isAdmin(),d=$('ed').value,mv=orig&&d!==orig,why=$('ew').value.trim(),T=v=>v?+v.slice(0,2)*60+ +v.slice(3):null;
  if(!d)return E('日付を入れてください。');if(d>today())return E('未来の日は記録できません。');if(locked(d))return E('この月は確定済みです。先に解除が必要です。');
  if((!orig||mv)&&d<from)return E('先に勤務表でその月を開いてから入力してください。');
  if((!orig||mv)&&db.days[d]&&!db.days[d].void)return E(dj(d)+'にはすでに記録があります。'+(mv?'先にその日の記録を取り消すか、別の日を選んでください。':'勤務表から修正してください。'));  const v={type:$('et').value,m:0,s:null,e:null,b:[],void:false},ds=[d];
  if(v.type==='t'){v.m=Math.round(+$('em').value*60);if(!(v.m>0&&v.m<=1440))return E('1日あたりの扱い時間を入れてください。');
    const l=!orig&&$('el').value;if(l){if(l<d)return E('最終日が最初の日より前になっています。');if(l>today())return E('未来の日は記録できません。');for(let x=add(d,1);x<=l;x=add(x,1))ds.push(x);if(ds.length>31)return E('一度に入れられるのは31日分までです。');
      const h=ds.find(x=>db.days[x]&&!db.days[x].void);if(h)return E(dj(h)+'にはすでに記録があります。その日を除いて入れてください。');const k=ds.find(locked);if(k)return E(mj(per(k))+'は確定済みです。')}}
  if(!noTime(v)){v.s=T($('es').value);v.e=T($('ee').value);if(v.s==null||v.e==null)return E('開始と終了を入れてください。');if(v.e===v.s)return E('開始と終了が同じ時刻です。');if(v.e<v.s)v.e+=1440;
    if(v.e>nowMin(d))return E('終了がまだ来ていない時刻です。');
    for(const r of document.querySelectorAll('#dlg .br')){let[a,b]=[...r.querySelectorAll('input')].map(i=>T(i.value));if(a==null&&b==null)continue;if(a==null||b==null)return E('休憩は開始と終了の両方を入れてください。');if(a<v.s)a+=1440;while(b<a)b+=1440;if(b>v.e)return E('休憩が勤務時間の外に出ています。');v.b.push({s:a,e:b})}
    v.b.sort((a,b)=>a.s-b.s);if(v.b.some((x,i)=>i&&x.s<v.b[i-1].e))return E('休憩の時間が重なっています。')}
  const only=mv&&same(v,{...db.days[orig],void:false});
  if(!why&&!only)return E('照合できる資料か理由を書いてください。');
  if(mv){if(await run(()=>A?move(orig,d,v,why):S.request(st.emp,d,v,why,orig),A?dj(orig)+'から'+dj(d)+'へ移しました':'日付の変更を管理者に申請しました')){$('dlg').close();if(A)st.m=per(d);reach(st.m)}return}
  if(await run(()=>A?S.fixDays(st.emp,ds,v,why):S.requestDays(st.emp,ds,v,why),A?(ds.length>1?ds.length+'日分を保存しました':'修正を保存しました'):'管理者に申請しました')){$('dlg').close();if(A)st.m=per(d);reach(st.m)}}

// 記録を別の日へ移す。元の日は取消として残し、業務メモと成果物も移す
const move=(a,b,v,why,req)=>{const y=db.days[a];return S.move(st.emp,{from:a,to:b,v,old:{type:y.type,m:y.m||0,s:y.s,e:y.e,b:y.b,void:true},note:{cat:y.cat,memo:y.memo,trip:y.trip},outs:y.out,why,whyFrom:dj(b)+'へ日付を変更'+(why?'：'+why:''),whyTo:dj(a)+'から日付を変更'+(why?'：'+why:''),req})};
const HEAD=['日付','区分','開始','終了','休憩','実働','深夜','業務','内容','成果物','備考'],live=()=>dates(st.m).filter(d=>db.days[d]&&!db.days[d].void);
const row=d=>{const y=db.days[d],p=noTime(y);return[dj(d),TYPE[y.type],p?'':hm(y.s),p?'':hm(y.e),dur(brk(y)),dur(work(y)),dur(night(y)),y.cat.join('、'),[y.trip,y.memo].filter(Boolean).join('　'),y.out.map(o=>o.t).join('、'),flags(d,y).join('、')]};
const act={
  async tab(b){st.tab=b.dataset.k;if(st.tab==='staff')staff=await S.staffList().catch(()=>staff);draw();scrollTo(0,0)},
  m(b){st.m=mon(st.m,+b.dataset.k);reach(st.m)},close(){$('dlg').close()},
  async punch(b){const d=active(),k=b.dataset.k;if(k==='end'&&draft?.d===d&&!await act.savenote())return;
    if(!await run(()=>S.punch(st.emp,d,k),{start:'開始',out:'中抜け',back:'戻り',end:'終了'}[k]+'を記録しました'))return;
    const y=db?.days[d];if(k==='end'&&y&&!y.memo&&!y.out.length)toast('終了を記録しました。業務メモも残してください')},
  async savenote(){const n=readNote('n'),d=cur;if(!await run(()=>S.saveNote(st.emp,d,n),'業務を保存しました'))return false;draft=null;draw();return true},
  note(b){const d=b.dataset.d;dlg(`<h2 id="dt">${dj(d)}の業務</h2>${noteForm(note(d),'x','')}<p class="err" id="er" role="alert"></p><div class="row"><button class="p" data-a="savenote2" data-d="${d}">保存する</button><button data-a="close">やめる</button></div>`)},
  async savenote2(b){const n=readNote('x'),d=b.dataset.d;if(await run(()=>S.saveNote(st.emp,d,n),'業務を保存しました')){if(draft?.d===d)draft=null;$('dlg').close()}},
  edit(b){edit(b.dataset.d)},saveedit(b){saveEdit(b.dataset.d)},
  async void(b){const w=$('ew').value.trim(),y=db.days[b.dataset.d];if(!w){$('er').textContent='取り消す理由を書いてください。';return}if(await run(()=>S.fix(st.emp,b.dataset.d,{type:y.type,m:y.m||0,s:y.s,e:y.e,b:y.b,void:true},w),'取り消しました'))$('dlg').close()},
  addout(b){const d=b.dataset.d;dlg(`<h2 id="dt">${dj(d)}の成果物</h2><label class="f">名前<input id="on" placeholder="例：11月試算表 解説資料"></label><label class="f">種類<select id="ok">${KIND.map(k=>`<option>${k}</option>`).join('')}</select></label><label class="f">保管場所またはリンク<input id="ow" placeholder="例：共有フォルダ／会計、メールの件名"></label><p class="err" id="er" role="alert"></p><div class="row"><button class="p" data-a="saveout" data-d="${d}">追加する</button><button data-a="close">やめる</button></div>`)},
  async saveout(b){const o={t:$('on').value.trim(),k:$('ok').value,w:$('ow').value.trim()};if(!o.t){$('er').textContent='名前を入れてください。';return}if(await run(()=>S.addOut(st.emp,b.dataset.d,o),'成果物を追加しました'))$('dlg').close()},
  go(b){const d=b.dataset.d;st.tab='month';st.m=per(d);reach(st.m);const n=document.querySelector(`.day [data-d="${d}"]`)?.closest('.day');n?n.scrollIntoView({block:'center'}):scrollTo(0,0)},
  delout(b){run(()=>S.voidOut(st.emp,b.dataset.i),'取り消しました')},
  hist(b){const d=b.dataset.d;dlg(`<h2 id="dt">${dj(d)}の修正履歴</h2>${db.days[d].hist.map(h=>`<div class="h"><b>${stamp(h.at)}　${esc(h.by)}</b><br>修正前：${esc(txt(h.a))}<br>修正後：${esc(txt(h.b))}<br>資料・理由：${esc(h.why)}</div>`).join('')}<button data-a="close">閉じる</button>`)},
  ok(b){const q=db.req.find(x=>x.id===b.dataset.i);const o=q.from&&db.days[q.from],h=db.days[q.date];if(o&&!o.void&&h&&!h.void)return toast(dj(q.date)+'にはすでに記録があります');run(()=>o&&!o.void?move(q.from,q.date,q.v,q.why,q.id):S.fix(st.emp,q.date,q.v,q.why,q.id),'承認しました')},
  ng(b){run(()=>S.reject(st.emp,b.dataset.i),'却下しました')},
  lock(){if(st.m>=per(today()))return toast('月が終わってから確定できます');if(db.req.some(q=>per(q.date)===st.m))return toast('この月の申請を先に処理してください');if(live().some(d=>!noTime(db.days[d])&&db.days[d].e==null))return toast('終了の打刻がない日があります');run(()=>S.setLock(st.emp,st.m,true,mj(st.m)+'を確定'),'確定しました')},
  unlock(){const w=$('ulwhy').value.trim();if(!w)return toast('解除の理由を書いてください');run(()=>S.setLock(st.emp,st.m,false,mj(st.m)+'の確定を解除：'+w),'解除しました')},
  copy(){const r=calc(st.m),t=[HEAD,...live().map(row),['合計','','','','',dur(r.t),dur(r.n),'法定時間外 '+dur(r.over)]].map(x=>x.map(v=>String(v).replace(/[\t\n]/g,' ')).join('\t')).join('\n');navigator.clipboard.writeText(t).then(()=>toast('コピーしました。Excelに貼り付けられます'),()=>toast('コピーできませんでした'))},
  print(){const r=calc(st.m);$('ps').innerHTML=`<h1>勤務表　${mj(st.m)}（${range(st.m)}）</h1><p>株式会社下呂観光ホテル　社員番号 ${esc(st.emp)}　${esc(db.set.name)}　${db.lock[st.m]?'確定 '+db.lock[st.m]:'未確定'}</p><table><tr>${HEAD.map(h=>`<th>${h}</th>`).join('')}</tr>${live().map(d=>`<tr>${row(d).map(v=>`<td>${esc(v)}</td>`).join('')}</tr>`).join('')}</table><p>実働 ${dur(r.t)}　所定 ${dur(r.need)}　${r.flex?'過不足 '+dur(r.diff)+'　':''}法定時間外 ${dur(r.over)}　深夜 ${dur(r.n)}　法定休日 ${dur(r.h)}　勤務 ${r.days}日　有給休暇 ${r.pd}日（${r.flex?'フレックス計算':'通常計算'}）</p>${part(st.m)?`<p>※ ${part(st.m)}</p>`:''}<table class="sig"><tr><td>本人</td><td>確認者</td><td>備考</td></tr></table>`;window.print()},
  async active(b){if(await run(()=>S.setActive(b.dataset.i,!!b.dataset.v),'変更しました')){staff=await S.staffList().catch(()=>staff);draw()}},
  logout(){draft=null;if(stop)stop();stop=null;S.logout()},
  pw(){dlg(`<h2 id="dt">パスワードの変更</h2><form id="pwf"><label class="f">今のパスワード<input id="pc" type="password" autocomplete="current-password" required></label><label class="f">新しいパスワード（8文字以上）<input id="p1" type="password" minlength="8" autocomplete="new-password" required></label><label class="f">新しいパスワード（もう一度）<input id="p2" type="password" autocomplete="new-password" required></label><p class="err" id="er" role="alert"></p><div class="row"><button class="p">変更する</button><button type="button" data-a="close">やめる</button></div></form>`)}
};
document.addEventListener('click',e=>{const b=e.target.closest('[data-a]');if(b&&!b.disabled)act[b.dataset.a](b)});
document.addEventListener('submit',async e=>{e.preventDefault();const id=e.target.id;
  if(id==='login'){$('ler').textContent='確認しています…';try{await S.login($('lid').value.normalize('NFKC').trim(),$('lpw').value)}catch(x){if($('ler'))$('ler').textContent=x.code==='auth/network-request-failed'?'通信がつながっていません。':x.code==='auth/too-many-requests'?'失敗が続いたため、しばらく待ってからお試しください。':'社員番号またはパスワードが違います。'}}
  if(id==='pwf'){if($('p1').value!==$('p2').value){$('er').textContent='新しいパスワードが一致しません。';return}if(await run(()=>S.changePassword($('pc').value,$('p1').value),'パスワードを変更しました',x=>/wrong|invalid/.test(x.code)?'今のパスワードが違います。':''))$('dlg').close()}
  if(id==='newstaff'){const n={emp:$('ne').value.trim().toUpperCase(),name:$('nn').value.trim(),pw:$('np').value,start:$('ns').value};let t='';
    if(await run(()=>S.addStaff(n),n.name+'さんを登録しました',x=>t=x.code==='auth/email-already-in-use'?'この社員番号のアカウントはすでにあります。':({'permission-denied':'権限のルールで止められました。','auth/admin-restricted-operation':'Firebaseの設定で、画面からのアカウント作成が止められています。','auth/operation-not-allowed':'Firebaseの設定で、画面からのアカウント作成が止められています。','auth/password-does-not-meet-requirements':'パスワードがFirebaseの決まりに合っていません。文字の種類を増やしてください。','auth/network-request-failed':'通信に失敗しました。もう一度お試しください。','auth/too-many-requests':'失敗が続いたため、しばらく待ってからお試しください。'}[x.code]||'登録できませんでした。')+'（コード：'+(x.code||x.message||'不明')+'）')){staff=await S.staffList().catch(()=>staff);st.emp=n.emp;sub(need(st.m))}else if($('ner'))$('ner').textContent=t}});
$('who').addEventListener('change',e=>{st.emp=e.target.value;sub(need(st.m))});
// 成果物の検索では、過去の分もすべて読み込む
document.addEventListener('focusin',e=>{if(e.target.id==='q'&&from>'2000-01-01'){if(stop)stop();from='2000-01-01';stop=S.watch(st.emp,from,isAdmin(),r=>{db=build(r);soft()},()=>toast('読み込めませんでした'))}});
document.addEventListener('focusout',()=>setTimeout(()=>{if(dirty&&!typing()&&db)draw()},200));
document.addEventListener('input',e=>{const t=e.target,p=t.dataset.n;if(t.id==='q'){st.q=t.value;olist()}
  if(p){$(p+'tl').hidden=!isTrip(p);if(p==='n'){draft={d:cur,...readNote('n')};$('nst').textContent='未保存の内容があります'}}});
document.addEventListener('change',e=>{const t=e.target;if(t.id==='et')etype();const C={sflex:()=>[{flex:t.value},'フレックスの適用開始（月度）'],sstart:()=>[{start:t.value},'運用開始日'],sstd:()=>[{std:Math.min(8,Math.max(1,+t.value||8))*60},'標準の1日'],swd:()=>[{wd:{[st.m]:Math.min(31,Math.max(0,+t.value||0))}},mj(st.m)+'の所定労働日数'],ssp:()=>[{sp:t.checked},'完全週休2日の特例']}[t.id];
  if(C){const[v,n]=C();run(()=>S.saveConfig(st.emp,v,`${n}を「${t.type==='checkbox'?(t.checked?'使う':'使わない'):t.value||'なし'}」に変更`),'設定を変更しました')}});
addEventListener('beforeunload',e=>{if(draft)e.preventDefault()});
S.onUser(async u=>{me=u;draft=null;db=null;if(stop)stop();stop=null;if($('dlg').open)$('dlg').close();
  if(u?.role!=='staff'&&u?.role!=='admin'){draw();$('main').innerHTML=vLogin(!u?'':u.role==='none'?'このアカウントは、タイムカードの利用者として登録されていません。':'利用者の確認ができませんでした。開き直してください。');return}
  st.m=per(today());
  if(isAdmin()){staff=await S.staffList().catch(()=>[]);st.emp=(staff.find(s=>s.active)||staff[0])?.emp||'';st.tab=staff.length?'month':'staff'}else{st.tab='punch';staff=[];st.emp=u.emp}
  sub(need(st.m))});
setInterval(()=>{tick();if(db&&st.tab==='punch'&&cur!==active())soft()},5000);
