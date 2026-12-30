"""Usage: python3 patch.py <old bundle.js> <old.css> <out.js> <out.css>. Adds the race-track day view."""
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
# the dial: controls.js. An unknown volume (-1) must not be drawn as the made-up 70 the bars use
rep('r({playing:_.playing,volume:H})','r({playing:_.playing,volume:H,canVol:_.volume>=0})')
rep('I.jsxs("footer",{className:"ticker bl2"','I.jsx(DbControls,{audio:n,song:l,offline:!$n&&y-m>15e3}),I.jsxs("footer",{className:"ticker bl2"')
i=s.rindex('new URLSearchParams(location.search).has("lab")')
s=s[:i]+open(d+'/track.js').read()+open(d+'/controls.js').read()+s[i:]
open(oj,'w').write(s); open(oc,'w').write(open(css).read()+'\n'+open(d+'/track.css').read()+open(d+'/controls.css').read())
