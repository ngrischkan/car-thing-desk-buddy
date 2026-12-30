/* Day-as-a-race-track. Appended to the built bundle by patch.py. Uses the bundle's jsx runtime (I).
   sched = {ev:[[startSec,endSec,title]], tz: seconds from GMT on the Mac, skew: ms to add to this device's clock} */
const dbDur=s=>/CFB|NFL/.test(s)?12600:/MLB/.test(s)?10800:9000;
function dbWall(ms,sched){return (ms+sched.skew)/1e3+sched.tz}               // local wall-clock seconds
function dbClock(w){const m=Math.floor(w/60)%1440,h=Math.floor(m/60);return((h+11)%12+1)+":"+String(m%60).padStart(2,"0")}
function dbAmPm(w){return dbClock(w)+(Math.floor(w/3600)%24<12?"AM":"PM")}
function dbEvents(sched,items){
  const L=t=>t+sched.tz,out=[];
  (sched.ev||[]).forEach(e=>out.push({s:L(e[0]),e:Math.max(L(e[1]),L(e[0])+300),t:String(e[2]||"BUSY"),g:!1}));
  const cal=out.slice(),seen={};
  items.forEach(g=>{
    if((g.kind||"game")!=="game"||!g.fav||!(g.start>0))return;
    const s=L(g.start),names=[g.away.abbr,g.home.abbr,g.away.name,g.home.name].filter(n=>n&&n.length>2).map(n=>n.toUpperCase());
    // already on the calendar? keep the calendar's own entry, just paint it as a game
    const dup=cal.find(c=>Math.abs(c.s-s)<=2700&&names.some(n=>c.t.toUpperCase().includes(n)));
    if(dup){dup.g=!0;return}
    const t=g.away.abbr+" @ "+g.home.abbr,k=t+s;
    if(!seen[k]){seen[k]=1;out.push({s,e:s+dbDur(g.sport),t,g:!0,live:g.live})}
  });
  return out.sort((a,b)=>a.s-b.s||b.e-a.e);
}
function dbDay(ms,sched,items){
  const now=dbWall(ms,sched),mid=Math.floor(now/86400)*86400,all=dbEvents(sched,items);
  const on=d=>all.filter(x=>x.s<d+86400&&x.e>d);
  let d=mid,ev=on(mid),tmrw=!1;
  // evening with nothing left: show tomorrow instead
  if(now-mid>=18*3600&&!ev.some(x=>x.e>now)){const n=on(mid+86400);if(n.length){d=mid+86400;ev=n;tmrw=!0}}
  let a=8,b=20;
  ev.forEach(x=>{a=Math.min(a,Math.floor((Math.max(x.s,d)-d)/3600));b=Math.max(b,Math.ceil((Math.min(x.e,d+86400)-d)/3600))});
  // before the first hour the car waits on the start line, after the last it's parked at the flag
  // laptop-side "next up" line, worked out here so it stays right when the laptop is away
  const nx=all.find(x=>!x.g&&x.e>now);
  let line=null;
  if(nx){const isNow=nx.s<=now,mins=Math.floor((nx.s-now)/60);
    line={title:nx.t,now:isNow,when:isNow?"UNTIL "+dbAmPm(nx.e):mins<60?"IN "+Math.max(1,mins)+" MIN":(nx.s>=mid+86400?"TMRW ":"")+dbAmPm(nx.s)};
    if(nx.s>=mid+2*86400)line=null}
  return{now,d,ev,tmrw,a,b,line};
}
// real text width in px: Silkscreen's letters differ a lot (M, W and bold are much wider than I), so never guess per letter
let dbCtx;
function dbTw(t,bold,size){dbCtx=dbCtx||document.createElement("canvas").getContext("2d");dbCtx.font=(bold?"700 ":"400 ")+(size||14)+"px Silkscreen, monospace";
  return Math.ceil(dbCtx.measureText(t).width+t.length*.5)}                  // .5 = letter-spacing of .dt
// longest version of t that fits in w px, or "" when not even two letters would
function dbFit(t,w,bold){if(dbTw(t,bold)<=w)return t;
  for(let n=t.length-1;n>=2;n--){const c=t.slice(0,n).trimEnd()+"…";if(dbTw(c,bold)<=w)return c}return""}
function dbTrack(m,asleep){
  const X0=24,W=752,x=s=>X0+W*Math.max(0,Math.min(1,((s-m.d)/3600-m.a)/(m.b-m.a))),r=Math.round;
  // overlapping events share the track in up to 3 lanes
  const lanesEnd=[],cl=[];let group=[],gEnd=-1;
  const flush=()=>{const n=Math.min(3,Math.max(1,...group.map(g=>g.lane+1)));group.forEach(g=>{g.n=n;g.lane=Math.min(g.lane,2)});group=[]};
  m.ev.forEach(e=>{const o=Object.assign({},e);if(o.s>=gEnd){flush();lanesEnd.length=0;gEnd=-1}
    let l=lanesEnd.findIndex(t=>t<=o.s);if(l<0)l=lanesEnd.length;lanesEnd[l]=o.e;o.lane=l;gEnd=Math.max(gEnd,o.e);group.push(o);cl.push(o)});flush();
  const past=o=>!m.tmrw&&o.e<=m.now,cur=o=>!m.tmrw&&o.s<=m.now&&o.e>m.now,H=16,T=91;
  // labels: first lane above the track, the rest below it. Each may run until the next label in its row.
  const kids=[],below=[];
  const rowOf=o=>o.lane>0?1:0;
  [0,1].forEach(row=>{const list=cl.filter(o=>rowOf(o)===row);let used=0;
    list.forEach((o,k)=>{let l=x(o.s);const bold=cur(o),want=dbTw(o.t,bold);
      if(l<used)l=used;                                  // squeezed by the label before it
      const nxt=list[k+1],lim=nxt?Math.max(x(nxt.s)-10,l):X0+W;
      if(!nxt||lim-l<want){const back=lim-want;if(!nxt&&back<l)l=Math.max(used,back)}
      const t=nxt&&want<=lim+5-l?o.t:dbFit(o.t,lim-l,bold);if(!t)return;   // a whole name may use half the gap
      const w=dbTw(t,bold);used=l+w+5;
      if(row)below.push([l-6,l+w+6]);
      kids.push(I.jsx("div",{className:"dt-l"+(past(o)?" past":cur(o)?" cur":"")+(o.g?" game":""),style:{left:r(l),top:row?111:72},children:t},"l"+row+k))})});
  const step=m.b-m.a>12?3:m.b-m.a>8?2:1;
  for(let h=m.a;h<m.b;h+=step){const l=X0+W*(h-m.a)/(m.b-m.a),t=((h+11)%12+1)+(h%24<12?"A":"P");if(below.some(b=>l+dbTw(t,!1,13)>b[0]&&l<b[1]))continue;
    kids.push(I.jsx("div",{className:"dt-h",style:{left:r(l)},children:t},"h"+h))}
  cl.forEach((o,k)=>{const l=r(x(o.s)),w=Math.max(4,r(x(o.e))-l-2),h=Math.floor(H/o.n);
    kids.push(I.jsx("div",{className:"dt-b"+(past(o)?" past":cur(o)?" cur":"")+(o.g?" game":""),style:{left:l,width:w,top:T+o.lane*h,height:o.n>1?h-1:H}},"b"+k))});
  if(!cl.length)kids.push(I.jsx("div",{className:"dt-l past",style:{left:X0,top:72},children:"OPEN TRACK TODAY"},"none"));
  if(m.tmrw)kids.push(I.jsx("div",{className:"dt-tm",children:"TOMORROW"},"tm"));
  return I.jsxs("div",{className:"dt"+(asleep?" dim":""),children:[I.jsx("div",{className:"dt-road",style:{left:X0,width:W,top:T,height:H}},"road"),...kids,
    I.jsx("div",{className:"dt-flag",style:{left:X0+W-8,top:T,height:H}},"flag"),
    m.tmrw?null:dbCar(r(x(m.now)),T)]});
}
// little white car, nose at "now"
const dbCarRows=["..kkkk....","kkwwwwkkk.","wwwwowwwwk","kwwwwwwwww",".kkk..kkk."];
function dbCar(nx,T){const k=3,out=[];dbCarRows.forEach((row,j)=>[...row].forEach((c,i)=>{if(c!==".")out.push(I.jsx("rect",{x:i,y:j,width:1.03,height:1.03,fill:c==="k"?"#0b0b0c":c==="o"?"#ff6a13":"#fff"},i+"-"+j))}));
  return I.jsxs("div",{className:"dt-now",style:{left:nx,top:T-5},children:[I.jsx("i",{},"line"),I.jsx("svg",{width:30,height:15,viewBox:"0 0 10 5",shapeRendering:"crispEdges",children:out},"car")]},"now")}
const dbDig={0:"01110100011001110101110011000101110",1:"00100011000010000100001000010001110",2:"01110100010000100010001000100011111",3:"11111000100010000010000011000101110",4:"00010001100101010010111110001000010",5:"11111100001111000001000011000101110",6:"00110010001000011110100011000101110",7:"11111000010001000100010000100001000",8:"01110100011000101110100011000101110",9:"01110100011000101111000010001001100"};
function dbBigClock(t){const k=6,out=[];let x=0;for(const c of t){if(c===":"){[2,4].forEach(y=>out.push([x,y]));x+=2;continue}
    [...dbDig[c]].forEach((b,i)=>{b==="1"&&out.push([x+i%5,Math.floor(i/5)])});x+=6}
  x--;return I.jsx("svg",{className:"dt-clock",width:x*k,height:7*k,viewBox:"0 0 "+x+" 7",shapeRendering:"crispEdges",children:out.map((p,i)=>I.jsx("rect",{x:p[0],y:p[1],width:1.02,height:1.02},i))})}
