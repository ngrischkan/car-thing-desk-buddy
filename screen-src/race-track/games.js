/* Today's games, on the left between the track and the ticker. Appended to the built bundle by patch.py.
   gm = {items: from deskbuddy.games, tz: seconds from GMT on the Mac, skew: ms to add to this device's clock} */
const dbGmPer=5,dbGmHold=9e3;                                               // rows on screen, ms per page when there are more
function dbToday(ms,gm){                                                    // re-checked here so yesterday's games go at midnight
  const day=t=>Math.floor((t+gm.tz)/86400),now=(ms+gm.skew)/1e3,today=day(now);
  return gm.items.filter(g=>g.state!=="post"&&(day(g.at)===today||g.live&&now-g.at<28800));
}
const dbGmStatus=g=>{
  if(g.state==="pre")return null;
  // "4:12 - 2ND" -> "2ND 4:12", like the ticker
  const m=/^([\d:.]+) - (.+)$/.exec(g.status),s=m?m[2]+" "+m[1]:g.status;
  return s.replace("HALFTIME","HALF").replace(/ (QUARTER|PERIOD|QTR)/,"");
};
function dbGames(list,gm,ms,logos,off,asleep){
  const pages=Math.ceil(list.length/dbGmPer),pg=Math.floor(ms/dbGmHold)%pages,
  from=Math.min(pg*dbGmPer,Math.max(0,list.length-dbGmPer)),rows=list.slice(from,from+dbGmPer);  // the last page is filled up from the one before
  // the league is only named when one school plays twice today, like Michigan's men and women
  const plays=a=>list.filter(g=>g.away.abbr===a||g.home.abbr===a).length>1;
  const side=(t,g)=>I.jsxs("span",{className:"gm-t",children:[
      logos[t.logo]?I.jsx("img",{className:"gm-lg",src:logos[t.logo]}):I.jsx("span",{className:"gm-lg"}),
      I.jsx("span",{children:t.abbr}),g.live&&t.score!==""?I.jsx("b",{children:t.score}):null]});
  const row=(g,k)=>I.jsxs("div",{className:"gm-r"+(g.fav?" fav":"")+(g.live&&!off?" live":""),children:[
      side(g.away,g),side(g.home,g),
      I.jsxs("span",{className:"gm-s",children:[dbGmStatus(g)||(g.start>0?dbAmPm(g.start+gm.tz):"TBD"),
        plays(g.away.abbr)||plays(g.home.abbr)?I.jsx("small",{children:g.sport}):null]})]},pg+"-"+k);
  return I.jsx("div",{className:"gm"+(asleep?" dim":""),children:rows.map(row)});
}
/* ?games in the address: made-up games for a preview. ?games=3 shows only the first 3. */
function dbGmDemo(n){
  const at=Math.floor(Date.now()/1e3),T=(abbr,score,rank)=>({abbr,score:score||"",rank:rank||99,logo:"demo"+abbr}),
  G=(sport,away,home,state,status,fav)=>({sport,away,home,state,status,live:state==="in",fav:!!fav,at,start:at+5400});
  return{tz:-new Date().getTimezoneOffset()*60,skew:0,items:[
    G("NCAAM",T("MICH","68"),T("PUR","61"),"in","4:12 - 2ND",1),G("WJC HOCKEY",T("CAN","3"),T("CZE","2"),"in","12:33 3RD",1),G("NBA",T("CLE"),T("BOS"),"pre","",1),
    G("CFB",T("PSU","117"),T("M-OH","124"),"in","4:12 - 2ND"),G("NCAAW",T("MICH"),T("OSU"),"pre","",1),G("CFB",T("MIA"),T("UTAH"),"pre",""),
    G("NHL",T("DET","1"),T("CBJ","4"),"post","FINAL",1)].slice(0,n||99)};
}
