/* The Car Thing's dial. Appended to the built bundle by patch.py. Turn = volume, press = next song, press twice = previous.
   The dial arrives as wheel events (deltaX) and Enter; the other buttons are the keys 1, 2, 3, 4, m and Escape (unused so far).
   Requests use the method names of Nocturne's own screen, because Nocturne passes those on to the Mac helper (main.swift). */
const dbStep=4,dbTwice=350,dbEvery=200;                                      // % per click of the dial; ms to wait for a second press; ms between volume sends
let dbReq=0;
function dbAsk(method,params,done){
  if(!at||at.readyState!==1)return done("NO LINK TO YOUR MAC");
  const id="db-"+Date.now()+"-"+ ++dbReq,t=setTimeout(()=>{ko.delete(id);done("NO ANSWER FROM YOUR MAC")},8e3);
  // An error starting with "deskbuddy: " is written for this screen. Any other comes from Nocturne, when the helper isn't there.
  ko.set(id,r=>{clearTimeout(t);const e=r.type==="error"?String(r.error||""):"";done(!e?"":e.startsWith("deskbuddy: ")?e.slice(11):"NO LINK TO YOUR MAC")});
  at.send(JSON.stringify({type:"request",id,method,params}));
}
function DbControls(props){
  const[show,setShow]=q.useState(null),now=q.useRef(props);now.current=props;
  q.useEffect(()=>{
    let hide=0,press=0,vol=null,volUntil=0,sendT=0,lastSend=0,sent=null,dead=!1;
    const say=(s,ms)=>{if(dead)return;setShow(s);clearTimeout(hide);hide=setTimeout(()=>setShow(null),ms||1600)};
    const fail=e=>say({err:e},3200);
    const ready=()=>{const p=now.current;if(p.offline)fail("NO LINK TO YOUR MAC");else if(!p.song)fail("NOTHING IS PLAYING");else return!0;return!1};
    const flush=()=>{sendT=0;if(vol===null||vol===sent)return;lastSend=Date.now();sent=vol;
      dbAsk("spotify.player.volume",{volume_percent:vol},e=>{if(e){vol=sent=null;fail(e)}})};
    const wheel=e=>{e.preventDefault();const d=Math.abs(e.deltaX)>Math.abs(e.deltaY)?e.deltaX:e.deltaY;if(!d||!ready())return;
      const a=now.current.audio;if(a.canVol===!1)return fail("CAN'T CHANGE VOLUME HERE");
      const t=Date.now();if(vol===null||t>volUntil){vol=a.volume;sent=null}       // start from what Spotify last said
      volUntil=t+3e3;vol=Math.max(0,Math.min(100,Math.round(vol)+(d>0?dbStep:-dbStep)));say({vol});
      if(!sendT)sendT=setTimeout(flush,Math.max(0,dbEvery-(t-lastSend)))};
    const skip=next=>{say({skip:next?"NEXT SONG":"PREVIOUS SONG",next});dbAsk(next?"spotify.player.next":"spotify.player.previous",{},e=>{e&&fail(e)})};
    const key=e=>{if(e.key!=="Enter")return;e.preventDefault();if(e.repeat)return;
      if(press){clearTimeout(press);press=0;if(ready())skip(!1);return}
      press=setTimeout(()=>{press=0;if(ready())skip(!0)},dbTwice)};
    document.addEventListener("wheel",wheel,{passive:!1});window.addEventListener("keydown",key,!0);
    return()=>{dead=!0;[hide,press,sendT].forEach(clearTimeout);document.removeEventListener("wheel",wheel);window.removeEventListener("keydown",key,!0)};
  },[]);
  if(!show)return null;
  if(show.err)return I.jsx("div",{className:"dc",children:I.jsx("div",{className:"dc-t",children:show.err})});
  if(show.skip)return I.jsxs("div",{className:"dc",children:[dbSkipIcon(show.next),I.jsx("div",{className:"dc-t",children:show.skip})]});
  const on=Math.round(show.vol/5);
  return I.jsxs("div",{className:"dc",children:[I.jsx("div",{className:"dc-t",children:"VOLUME"}),
    I.jsx("div",{className:"dc-bar",children:Array.from({length:20},(_,i)=>I.jsx("i",{className:i<on?"on":""},i))}),I.jsx("div",{className:"dc-n",children:show.vol})]});
}
const dbSkipRows=["x...x..xx","xx..xx.xx","xxx.xxxxx","xxxxxxxxx","xxx.xxxxx","xx..xx.xx","x...x..xx"];
function dbSkipIcon(next){const out=[];dbSkipRows.forEach((row,y)=>[...row].forEach((c,x)=>{c==="x"&&out.push(I.jsx("rect",{x:next?x:8-x,y,width:1.02,height:1.02},x+"-"+y))}));
  return I.jsx("svg",{className:"dc-i",width:27,height:21,viewBox:"0 0 9 7",shapeRendering:"crispEdges",children:out})}
