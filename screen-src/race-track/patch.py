"""Usage: python3 patch.py <old bundle.js> <old.css> <out.js> <out.css>. Adds the race-track day view and today's games."""
import sys,os
d=os.path.dirname(os.path.abspath(__file__));js,css,oj,oc=sys.argv[1:]
s=open(js).read()
def rep(a,b):
    global s
    assert s.count(a)==1,(s.count(a),a); s=s.replace(a,b)
# schedule state, filled from deskbuddy.calendar
rep('[p,h]=q.useState({}),','[p,h]=q.useState({}),[dbSc,setDbSc]=q.useState(null),')
rep('An("deskbuddy.calendar",_=>{','An("deskbuddy.calendar",_=>{_&&Array.isArray(_.day)&&_.ts>0&&setDbSc({ev:_.day,tz:_.tz||0,skew:_.ts*1e3-Date.now()});')
rep('return I.jsxs("div",{className:"root"','const dbD=dbSc?dbDay(y,dbSc,i):null,dbT=dbD?dbClock(dbD.now):"",dbHasNp=!!(l&&l.title),dbCal=dbD&&dbOff?dbD.line:s;return I.jsxs("div",{className:"root"')
rep('children:"BUDDY"}),!$n','children:"BUDDY"}),dbD&&dbHasNp?I.jsx("span",{className:"dt-small",children:dbT}):null,!$n')
a=s.index('s?I.jsxs("div",{className:"cal"'); b=s.index(']}),l&&l.title?',a)
s=s[:a]+s[a:b].replace('s?','dbCal?',1).replace('s.','dbCal.').replace('I.jsxdbCal.','I.jsxs.')+s[b:]
rep('className:"screen"}),','className:"screen"}),dbD?dbTrack(dbD,z==="sleep"):null,dbD&&!dbHasNp?dbBigClock(dbT):null,')
# keep the driver's props clear of the track
rep('nh(e){e.ellipse(140,20,5,5,"#3a3a40"),e.ellipse(142,18,4,4,U.bg)}','nh(e){e.ellipse(140,32,5,5,"#3a3a40"),e.ellipse(142,30,4,4,U.bg)}')
rep('R-52','R-46'); rep('sin(k*Math.PI)*42','sin(k*Math.PI)*30')
rep('u[p%u.length],76,30,','u[p%u.length],76,37,'); rep('"TEAM",70,14','"TEAM",70,22')
# today's games: a list on the left. While it shows, the driver's world moves right and he stays out of the list
rep('[dbSc,setDbSc]=q.useState(null),','[dbSc,setDbSc]=q.useState(null),[dbGm,setDbGm]=q.useState(()=>Ae.has("games")?dbGmDemo(Number(Ae.get("games"))):null),')
rep('O.push(An("deskbuddy.calendar",','O.push(An("deskbuddy.games",_=>{_&&Array.isArray(_.items)&&_.ts>0&&setDbGm({items:_.items.filter(H=>H&&H.away&&H.home&&H.at>0),tz:_.tz||0,skew:_.ts*1e3-Date.now()})})),O.push(An("deskbuddy.calendar",')
rep('const dbD=dbSc?','const dbGl=dbGm?dbToday(y,dbGm):[];c.current.side=dbGl.length>0;const dbD=dbSc?')
rep('className:"screen"}),','className:"screen"}),dbGl.length?dbGames(dbGl,dbGm,y,p,dbOff,z==="sleep"):null,')
rep('h.translate(Qp,0)','h.translate(this.side?40:Qp,0)')
rep('u=we(i.x,10,150)','u=we(i.x,this.side?62:10,150)')
rep('return{act:l,c:r,seg:n}}','return{act:t.side&&(l==="paint"||l==="plant")?"polish":l,c:r,seg:n}}')   # their props are under the list
rep('oh(n,ki,t.plantGrowth),ih(n,nf,t.paint),','t.side||(oh(n,ki,t.plantGrowth),ih(n,nf,t.paint)),')
# the dial: controls.js. An unknown volume (-1) must not be drawn as the made-up 70 the bars use
rep('r({playing:_.playing,volume:H})','r({playing:_.playing,volume:H,canVol:_.volume>=0})')
rep('I.jsxs("footer",{className:"ticker bl2"','I.jsx(DbControls,{audio:n,song:l,offline:!$n&&y-m>15e3}),I.jsxs("footer",{className:"ticker bl2"')
i=s.rindex('new URLSearchParams(location.search).has("lab")')
s=s[:i]+''.join(open(d+'/'+f+'.js').read() for f in ('track','games','controls'))+s[i:]
open(oj,'w').write(s); open(oc,'w').write(open(css).read()+'\n'+''.join(open(d+'/'+f+'.css').read() for f in ('track','games','controls')))
