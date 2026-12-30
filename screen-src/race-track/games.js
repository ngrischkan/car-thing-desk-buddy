/* Today's games, on the left between the track and the ticker. Appended to the built bundle by patch.py.
   gm = {items: from deskbuddy.games, tz: seconds from GMT on the Mac, skew: ms to add to this device's clock} */
const dbGmPer=6,dbGmHold=9e3;                                               // rows on screen, ms per page when there are more
function dbToday(ms,gm){                                                    // re-checked here so yesterday's games go at midnight
  const day=t=>Math.floor((t+gm.tz)/86400),now=(ms+gm.skew)/1e3,today=day(now);
  return gm.items.filter(g=>day(g.at)===today||g.live&&now-g.at<28800);
}
const dbGmStatus=g=>{
  if(g.state==="pre")return null;
  if(g.state==="post")return g.status;
  // "4:12 - 2ND" -> "2ND 4:12", like the ticker
  const m=/^([\d:.]+) - (.+)$/.exec(g.status),s=m?m[2]+" "+m[1]:g.status;
  return s.replace("HALFTIME","HALF").replace(/ (QUARTER|PERIOD|QTR)/,"");
};
function dbGames(list,gm,ms,logos,off,asleep){
  const pages=Math.ceil(list.length/dbGmPer),pg=Math.floor(ms/dbGmHold)%pages,from=Math.min(pg*dbGmPer,Math.max(0,list.length-dbGmPer)),rows=list.slice(from,from+dbGmPer);  // the last page is filled up from the one before
  const side=(t,g,win)=>{const sc=g.state==="pre"?"":t.score;
    return I.jsxs("span",{className:"gm-t"+(win?" win":""),children:[
      logos[t.logo]?I.jsx("img",{className:"gm-lg",src:logos[t.logo]}):I.jsx("span",{className:"gm-lg"}),
      t.rank>=1&&t.rank<=25?I.jsx("span",{className:"gm-rk",children:t.rank}):null,
      I.jsx("span",{className:"gm-nm",children:t.abbr}),sc!==""?I.jsx("b",{children:sc}):null]})};
  const row=(g,k)=>{const a=parseFloat(g.away.score),h=parseFloat(g.home.score),post=g.state==="post";
    return I.jsxs("div",{className:"gm-r "+g.state+(g.fav?" fav":"")+(g.live&&off?" old":""),children:[
      side(g.away,g,post&&a>h),side(g.home,g,post&&h>a),
      I.jsxs("span",{className:"gm-s",children:[
        I.jsxs("span",{className:"gm-st",children:[g.live&&!off?I.jsx("i",{}):null,dbGmStatus(g)||(g.start>0?dbAmPm(g.start+gm.tz):"TIME TBD")]}),
        I.jsx("span",{className:"gm-sp",children:g.sport.replace("WJC HOCKEY","WORLD JRS")})]})]},pg+"-"+k)};
  return I.jsxs("div",{className:"gm"+(asleep?" dim":""),children:[
    I.jsxs("div",{className:"gm-h",children:[I.jsx("span",{children:off&&list.some(g=>g.live)?"TODAY (LAST SEEN)":"TODAY'S GAMES"}),
      pages>1?I.jsx("span",{children:(pg+1)+"/"+pages}):null]}),...rows.map(row)]});
}
/* ?games in the address: made-up games for a preview. ?games=3 shows only the first 3. */
function dbGmDemo(n){
  const at=Math.floor(Date.now()/1e3),T=(abbr,score,rank)=>({abbr,score:score||"",rank:rank||99,logo:"demo"+abbr}),
  G=(sport,away,home,state,status,fav)=>({sport,away,home,state,status,live:state==="in",fav:!!fav,at,start:at+5400});
  return{tz:-new Date().getTimezoneOffset()*60,skew:0,items:[
    G("NCAAM",T("MICH","68",12),T("PUR","61",5),"in","4:12 - 2ND",1),G("NHL",T("DET"),T("CBJ"),"pre","",1),G("NBA",T("CLE","112"),T("BOS","104"),"post","FINAL/OT",1),
    G("WJC HOCKEY",T("USA","3"),T("SWE","2"),"in","12:33 3RD"),G("CFB",T("UGA","",3),T("ALA","",11),"pre",""),G("NCAAM",T("CONN","",25),T("DUKE","",14),"pre",""),
    G("CFB",T("VT","111",22),T("M-OH","124",13),"post","FINAL/2OT")].slice(0,n||99)};
}
