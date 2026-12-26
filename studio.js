const $=k=>document.getElementById(k),root=$('root'),demo=!!window.demoCall,query=new URLSearchParams(location.search)
let admin=demo||query.has('instructor'),host=demo?'demo':sessionStorage.spinInstructor,session=demo?'':sessionStorage.spinSession,tab='Overview',data,selected='',qi=0,rows=[],draft,student,attempt,delay=0,notice,seq=0,quizId,loginMail='',busy=false
const E=v=>String(v??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'),B=(t,fn,c='')=>'<button class="'+c+'" onclick="'+fn+'">'+t+'</button>',F=(t,id,v='',type='text')=>'<label class=field>'+t+'<input required type="'+type+'" id="'+id+'" value="'+E(v)+'"></label>',option=(v,t,s)=>'<option value="'+E(v)+'" '+(s?'selected':'')+'>'+E(t)+'</option>',tag=(t,c='')=>'<span class="tag '+c+'">'+E(t)+'</span>',date=t=>new Date(t).toLocaleString('en-GB',{month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false}),dt=t=>new Date(t-new Date(t).getTimezoneOffset()*60000).toISOString().slice(0,16),now=()=>Date.now()+delay,brand='<div class=brand><strong>ψ</strong>Spin</div>'
function say(t){$('msg').textContent=t;clearTimeout(notice);notice=setTimeout(()=>$('msg').textContent='',5500)}
window.onunhandledrejection=e=>say(e.reason.message||e.reason)
async function call(op,body={}){
 if(demo)return window.demoCall({op,...body},admin,session)
 if(!API_BASE)throw Error('Configure the Worker URL in config.js.')
 let res=await fetch(API_BASE+'/api',{method:'POST',body:JSON.stringify({op,host:admin?host:undefined,session:admin?undefined:session,bind:admin?undefined:sessionStorage.spinBind,...body})})
 if(!res.headers.get('content-type')?.includes('application/json'))throw Error('Classroom unavailable. Please try again shortly.');let v=await res.json();if(v.error){if(!admin&&v.error==='Sign in again.'&&tab!=='Login'){wipeStudent();location.replace('./')}throw Error(v.error)}return v
}
const portal=!demo&&window.API_BASE===location.origin
const courseHome='https://lidyalaw00.github.io/spin-live/'
let semester=null
function wipeStudent(){
 for(let k of Object.keys(sessionStorage))if(k.startsWith('draft-')||k==='spinSession'||k==='spinBind')sessionStorage.removeItem(k)
 session=undefined
}
async function signout(){
 if(demo){admin=true;session='';go('Overview');return}
 if(admin){await call('staffOut');sessionStorage.removeItem('spinInstructor');location.replace('./?instructor');return}
 try{await call('studentOut')}catch{say('Sign-out failed. Check your connection and try again.');return}
 wipeStudent();location.replace('./')
}
async function startStudent(){
 admin=false
 root.innerHTML='<div class=login>'+brand+'<section role=status>Checking your sign-in…</section></div>'
 try{
 const status=await call('resume')
 if(status.signedIn){
 if(status.bind)sessionStorage.spinBind=status.bind
 await mine()
 }else{
 wipeStudent();semester=status.term;login()
 }
 }catch(e){
 root.innerHTML='<div class=login>'+brand+'<section><p>'+E(e.message)+'</p>'+B('Try again','startStudent()','primary')+'</section></div>'
 }
}
function termBox(){
 if(!data.term)return ''
 return '<section><h2>Student sign-in</h2><p>Students can choose to stay signed in on a personal device. Access expires at the end of this date in Taiwan. Extending the date only affects future sign-ins.</p><form onsubmit="setTerm(event)">'+F('Semester end','termEnd',data.term.date,'date')+'<p class=row><button class=primary>Save date</button><button type=button onclick="setTerm(event,true)">Turn off</button></p></form></section>'
}
async function setTerm(event,off=false){
 event.preventDefault()
 const date=off?'':$('termEnd').value
 if(!confirm(off?'Sign out all remembered devices now and disable semester sign-in?':'Set the end date to '+date+' in Taiwan? Earlier dates shorten existing remembered sessions.'))return
 await call('setSemester',{date});await go('Roster');say('Student sign-in updated')
}
async function revokeStudent(i){
 const row=data.roster[i]
 if(!confirm('Sign '+row.name+' out of all devices? This also revokes any unused activation code. They will need a new code. Their grades and submissions will be kept.'))return
 await call('revokeStudent',{studentId:row.id});await go('Roster');say('Student signed out on all devices')
}
function staffLogin(mode='email'){
 admin=true;tab='Login';host='';sessionStorage.removeItem('spinInstructor')
 const key=mode==='key',invite=mode==='ta',verify=mode==='verify'
 root.innerHTML='<div class=login>'+brand+'<section><h1>'+(key?'Instructor setup':invite?'TA access':verify?'Check your email':'Staff sign in')+'</h1><p class=muted>'+
 (key?'Use the instructor key for setup or recovery. Keep it private.':invite?'Enter the email and one-use code your instructor gave you.':verify?'If '+E(loginMail)+' is on the teaching team, a code will arrive shortly. It expires in 10 minutes.':'Instructors and teaching assistants can use their registered email.')+'</p><form id=auth>'+
 (key?F('Instructor key','key','','password'):verify?F('Six-digit code','pin'):F('Staff email','email',loginMail,'email')+(invite?F('One-use TA code','access','','password'):''))+
 '<p></p><button class=primary>'+(key||invite?'Sign in':verify?'Verify code':'Send sign-in code')+'</button></form><p id=check class=muted></p>'+
 (mode==='email'?'<div class=alt>'+B('First time? Use instructor key', "staffLogin(\'key\')",'link')+B('Use a TA code',"staffLogin(\'ta\')",'link')+'</div>':B('Back to email sign-in','staffLogin()','link'))+
 '<p><a href="./">Student sign in</a></p></section></div>'
 if(verify)Object.assign($('pin'),{inputMode:'numeric',autoComplete:'one-time-code',maxLength:6,pattern:'[0-9]{6}'})
 if($('email'))$('email').autocomplete='email'
 const hint=$('check')
 if(mode==='email')fetch(API_BASE+'/health',{cache:'no-store'}).then(r=>r.json()).then(s=>hint.textContent=s.ready?'Classroom connected · Email configured':'Email setup pending').catch(()=>hint.textContent='Cannot reach the classroom.')
 $('auth').onsubmit=async e=>{
 e.preventDefault();if(busy)return;busy=true
 let submit=e.target.querySelector('button');submit.disabled=true
 try{
 if($('email'))loginMail=$('email').value.trim().toLowerCase()
 if(mode==='email'){await call('staffOtp',{email:loginMail});return staffLogin('verify')}
 let v=key?await call('staffKey',{host:$('key').value.trim()}):await call(invite?'staffInvite':'staffVerify',{email:loginMail,pin:$(invite?'access':'pin').value.trim()})
 host=v.session;sessionStorage.spinInstructor=host
 await enterStaff()
 }finally{busy=false;submit.disabled=false}
 }
}
async function enterStaff(){
 await go(initialTab())
 if(!query.has('roster')&&data.recovery&&!data.team?.some(x=>x.role==='owner')){tab='Team';render();return}
 if(query.has('live'))location.replace('live.html?instructor'+(/^\d{6}$/.test(query.get('room'))?'&room='+query.get('room'):''))
}
function teamView(){
 const owner=data.team.find(t=>t.role==='owner'),tas=data.team.filter(t=>t.role==='ta')
 if(data.role!=='owner')return title('Teaching team','Only the instructor can change staff access.')+
 '<section><h2>Instructor</h2><p>'+E(owner?.email||'Instructor email not set')+'</p></section>'+
 '<section><h2>Teaching assistants</h2><p>You have full access to course tools, including student sign-in, make-ups and grade release.</p>'+tas.map(t=>'<div class=line>'+E(t.email)+'</div>').join('')+'</section>'
 return title('Teaching team','Each staff member signs in separately.')+
 '<section><h2>Instructor email</h2>'+(data.recovery?'<p>Save your email once. Next time, choose Send sign-in code. If you use the Resend test sender, use your Resend account email.</p><form onsubmit="saveMember(event,true)">'+F('Your sign-in email','ownerEmail',owner?.email,'email')+'<p></p><button class=primary>Save instructor email</button></form>':E(owner?.email)+'<p class=muted>Sign in with the instructor key to change this address.</p>')+
 '</section><section><h2>Teaching assistants</h2><p>TAs have full access to course tools, including the roster, student sign-in, make-ups and grade release. Only you can change staff access.</p><form onsubmit="saveMember(event,false)">'+F('TA email','taEmail','','email')+'<p></p><button class=primary>Add TA</button></form><p>Share the staff sign-in page with your TAs. If email delivery is limited, generate a one-use code and share it privately.</p><a href="./?instructor">'+E(location.origin+location.pathname+'?instructor')+'</a><div id=issued></div>'+
 tas.map((t,i)=>'<div class="between line"><b>'+E(t.email)+'</b><div class=row>'+B('Get one-use code','manageTA('+i+',false)')+B('Remove','manageTA('+i+',true)')+'</div></div>').join('')+'</section>'
}
async function saveMember(e,owner){
 e.preventDefault()
 let email=$(owner?'ownerEmail':'taEmail').value.trim().toLowerCase()
 if(!confirm((owner?'Allow full instructor access for ':'Give full course access as a TA to ')+email+'?'))return
 await call(owner?'ownerEmail':'addTA',{email});await go('Team');say(owner?'Email saved. Use email sign-in next time.':'TA added. No email invitation was sent.')
}
async function manageTA(i,remove){
 let email=data.team.filter(t=>t.role==='ta')[i].email
 if(remove&&!confirm('Revoke access and active sessions for '+email+'?'))return
 const result=await call(remove?'removeTA':'issueTA',{email})
 if(remove)return go('Team')
 $('issued').innerHTML='<p class=box>Private code for '+E(email)+' · Valid once for 1 hour. Replaces any previous unused code.<br><input readonly aria-label="One-use code" onclick="this.select()" value="'+E(result.pin)+'"></p>'
}
function login(teacher=false,code=false,method='moodle'){
 if(teacher)return staffLogin()
 admin=false;tab='Login'
 const activate=portal&&!code&&method==='moodle'
 const choose=portal&&!code?'<div class=methods><button id=useMoodle aria-pressed="'+activate+'">Moodle code</button><button id=useEmail aria-pressed="'+!activate+'">Email code</button></div>':''
 const note=activate?'Find your private code in the feedback for Spin access on Moodle.':code?'If '+E(loginMail)+' is on the roster, a code will arrive shortly. Valid for 10 minutes.':'Use the university email listed in Moodle.'
 const fields=activate?'<label class=field>Student ID or university email<input id=identity required maxlength=200 autocomplete=username autocapitalize=none spellcheck=false></label><label class=field>Moodle activation code<input id=activation required maxlength=64 autocomplete=one-time-code autocapitalize=characters spellcheck=false placeholder="Paste your code"></label>':
 code?F('Six-digit code','pin'):demo?'<select class=grade id=email>'+data.roster.map(x=>option(x.email,x.name+' · '+x.email,data.jobs[0]?.ids[0]===x.id)).join('')+'</select>':F('University email','email',loginMail,'email')
 const remember=portal&&(activate||code)&&semester?.until>Date.now()?'<label class=remember><input type=checkbox id=remember><span>Stay signed in until '+E(semester.date)+'<small>Only on your personal device. Use the same browser for future quizzes.</small></span></label>':''
 const info=activate?'<p class=muted>Each code works once. If you change browsers or sign out, ask a TA for a new code or use email sign-in.</p>':''
 root.innerHTML='<div class=login>'+brand+'<section><h1>'+(code?'Check your email':'Student sign in')+'</h1>'+choose+'<p class=muted>'+note+'</p>'+(demo?'<div class=box>Sandbox only · No email is sent.'+(code?' Your test code is <b>482316</b>.':' Choose a sample student below.')+'</div>':'')+'<form id=auth>'+fields+remember+'<p id=loginError role=alert></p><button class=primary>'+(activate?'Sign in with Moodle code':code?'Verify code':'Send sign-in code')+'</button></form>'+info+'<br>'+(demo?B('Back to instructor','signout()'):code?'<button id=resend>Change email or resend</button>':'<a href="'+(portal?courseHome:'')+'?instructor">Staff sign in</a>')+'</section></div>'
 if(choose){
  $('useEmail').onclick=()=>{if(activate&&!busy)login(false,false,'email')}
  $('useMoodle').onclick=()=>{if(!activate&&!busy)login()}
 }
 if($('resend'))$('resend').onclick=()=>login(false,false,'email')
 if(code)Object.assign($('pin'),{inputMode:'numeric',autoComplete:'one-time-code',maxLength:6,pattern:'[0-9]{6}'})
 if($('email')&&!demo)$('email').autocomplete='email'
 $('auth').onsubmit=async e=>{
  e.preventDefault();if(busy)return;busy=true
  const submit=e.target.querySelector('button'),error=$('loginError')
  error.textContent='';submit.disabled=true
  try{
   if(!activate&&!code){loginMail=$('email').value.trim().toLowerCase();await call('otp',{email:loginMail});login(false,true);return}
   const remember=!!$('remember')?.checked
   const auth=activate?await call('activate',{identity:$('identity').value.trim(),pin:$('activation').value,remember}):await call('verify',{email:loginMail,pin:$('pin').value,remember})
   session=auth.session
   if(!demo){
    if(auth.remembered){sessionStorage.removeItem('spinSession');sessionStorage.spinBind=auth.bind}
    else{sessionStorage.removeItem('spinBind');sessionStorage.spinSession=session}
   }
   if(activate)$('activation').value=''
   await mine()
  }catch(err){error.textContent=err.message}finally{busy=false;submit.disabled=false}
 }
}
const pending=j=>j.attempts.reduce((n,x)=>n+x.answers.filter(a=>a.score===null).length,0),job=()=>data.active?.id===selected?data.active:data.jobs.find(j=>j.id===selected),person=id=>data.roster.find(s=>s.id===id),status=j=>j.released?tag('Released','green'):now()<j.start?tag('Scheduled'):now()>j.end||j.attempts.filter(x=>x.done).length===j.ids.length?tag('Grading','yellow'):tag('Open','green')
function liveAssessment(r){
 const attempts=Object.entries(r.students).map(([sid,x])=>({
  sid,id:x.uid||x.name,done:true,submitted:true,answers:Object.values(x.answers),byIndex:x.answers
 }))
 return {id:'live-'+r.code,code:r.code,title:r.roomName,phase:r.phase,i:r.i,max:r.total,qs:r.qs,attempts,released:r.phase==='released'}
}
function roomPending(r){return r.pending.reduce((n,v)=>n+v,0)}
function panelSelection(d,id,t){
 const all=d.finished,live=all.find(r=>'live-'+r.code===id)
 if(live||d.jobs.some(j=>j.id===id))return id
 const first=all.find(r=>roomPending(r))||all.find(r=>r.phase==='ended')
 if(first)return 'live-'+first.code
 if(t==='Grading'&&d.jobs.some(j=>pending(j)))return d.jobs.find(j=>pending(j)).id
 return all.length?'live-'+all[0].code:d.jobs[0]?.id||''
}
async function go(t,id=selected,question=0){
 const n=++seq,d=await call('desk')
 if(n!==seq)return
 const grades=t==='Gradebook'||t==='Grading'
 if(!d.finished&&grades){
  const result=await call('setup')
  if(n!==seq)return
  d.finished=(result.rooms||[]).filter(x=>x.phase==='ended'||x.phase==='released').map(x=>({...x,pending:[]}))
  d.legacyGrading=true
 }
 d.finished=d.finished||[]
 const next=grades?panelSelection(d,id,t):id
 if(grades&&next.startsWith('live-')){
  const state=await call('state',{code:next.slice(5)})
  if(n!==seq)return
  d.active=liveAssessment(state)
 }
 data=d;tab=t;selected=next;qi=question;render()
}
function selector(){
 const rooms=data.finished.map(r=>option('live-'+r.code,(r.roomName||'Room')+' #'+r.code+(r.phase==='released'?' · Released':' · '+roomPending(r)+' pending'),'live-'+r.code===selected)).join('')
 const makeups=data.jobs.map(j=>option(j.id,j.title,j.id===selected)).join('')
 return '<label class=field>Assessment<select id=assessment onchange="go(tab,this.value)">'+(rooms?'<optgroup label="Live quizzes">'+rooms+'</optgroup>':'')+(makeups?'<optgroup label="Make-ups">'+makeups+'</optgroup>':'')+'</select></label>'
}
function liveQueue(){
 return data.finished.map(r=>r.pending.map((count,i)=>count?'<div class="between line"><div class=grow><small>Live · '+E(r.roomName)+' #'+r.code+' · '+count+' pending</small><div>Question '+(i+1)+'</div></div>'+B('Grade groups',"go('Grading','live-"+r.code+"',"+i+")")+'</div>':'').join('')).join('')
}
function liveSheet(j){
 const headers=['ID number','Name',...j.qs.map((q,i)=>'Q'+(i+1)+' / '+q.points),'Total / '+j.max,'Score %','Status']
 const rows=j.attempts.map(x=>{
  const ready=x.answers.every(a=>a.score!==null)
  const total=x.answers.reduce((sum,a)=>sum+(a.score??0),0)
  return [x.id,person(x.id)?.name||x.id,...j.qs.map((_,i)=>x.byIndex[i]?.score===null?'Pending':x.byIndex[i]?.score??0),ready?total:'',ready?Math.round(total*10000/j.max)/100:'',!ready?'Pending':j.released?'Released':'Graded']
 })
 return [headers,...rows]
}
function liveBook(j){
 const [h,...rows]=liveSheet(j)
 return title('Gradebook','Live quiz · '+j.attempts.length+' participants',B('Export CSV','exportFile()','primary'))+
 '<section>'+selector()+'<div class=between>'+tag(j.released?'Released':'Provisional',j.released?'green':'yellow')+B(j.released?'Review responses':'Grade answers',"go('Grading')")+'</div>'+
 (rows.length?table(h,rows.map(row=>row.map(v=>E(v===''?'—':v)))):'<p>No participants joined this room.</p>')+
 '<p class=muted>Missing answers count as zero. Totals appear once all submitted responses have been graded.</p></section>'
}
function initialTab(){
 const t=query.get('tab')
 return query.has('roster')?'Roster':['Roster','Grading','Gradebook','Make-ups',...(demo?[]:['Team'])].includes(t)?t:'Overview'
}
function render(){
 let names=['Overview','Roster','Make-ups','Grading','Gradebook']
 if(!demo)names.push('Team')
 root.innerHTML='<aside>'+brand+'<small>QUANTUM MECHANICS</small>'+names.map((t,i)=>B('<i>'+['▦','♙','◷','✓','▤','⚙'][i]+'</i>'+t,"go('"+t+"')",t===tab?'active':'')).join('')+'<a href="'+(demo?'demo-live.html':'live.html')+'?instructor"><i>◉</i>Live &amp; question bank</a>'+'<div class=bottom></div>'+(demo?B('Reset sample data','resetDemo()'):B('Sign out','signout()'))+'</aside><div class=shell><header><b>Quantum Mechanics</b><div class=row>'+(demo?tag('Sandbox · fictional data','yellow')+(data.roster.length?B('Try student login','login()'):''):tag(data.role==='ta'?'Teaching assistant':'Instructor')+B('Refresh',"go(tab)"))+'</div></header><main id=page></main></div>'
 const active=document.querySelector('aside button.active')
 if(active){active.setAttribute('aria-current','page');if(active.scrollIntoView)active.scrollIntoView({block:'nearest',inline:'nearest'})}
 $('page').innerHTML=({Overview:overview,Roster:roster,'Make-ups':makeups,Grading:grading,Gradebook:book,Team:teamView})[tab]()
}
function title(t,sub,action=''){return '<div class=between><div><h1>'+t+'</h1><div class=muted>'+sub+'</div></div>'+action+'</div>'}
function table(h,rs){return '<div class=scroll><table><thead><tr>'+h.map(s=>'<th>'+s+'</th>').join('')+'</tr></thead><tbody>'+rs.map(a=>'<tr>'+a.map(s=>'<td>'+s+'</td>').join('')+'</tr>').join('')+'</tbody></table></div>'}
function makeupList(){return '<section class=assessmentList><h2>Make-up quizzes</h2>'+(data.jobs.length?table(['Assessment','Status','Finished','Due',''],data.jobs.map(j=>[E(j.title),status(j),j.attempts.filter(x=>x.done).length+' / '+j.ids.length,date(j.end),B('Review',"go('Grading','"+j.id+"')")])):'No make-ups assigned yet.')+'</section>'}
function overview(){
 let n=data.jobs.reduce((s,j)=>s+pending(j),0)+data.finished.reduce((s,r)=>s+roomPending(r),0)
 const setup=data.roster.length?'':'<section><h2>Set up your class</h2><p>Import your Moodle student list to let students join quizzes.</p>'+B('Import Moodle roster',"go('Roster')")+'</section>'
 return title('Class dashboard','Quantum Mechanics · '+data.roster.length+' students','<div class=row>'+B('Assign make-up',"go('Make-ups')",demo?'primary':'')+'<a class="primary startclass" href="'+(demo?'demo-live.html':'live.html')+'?instructor">Start live quiz</a>'+'</div>')+'<div class=grid>'+[['Students',data.roster.length,'♙','Roster'],['Make-ups',data.jobs.length,'◷','Make-ups'],['To grade',n,'✓','Grading']].map(([s,num,i,t])=>'<div class=card><span class=tile>'+i+'</span><small>'+s+'</small><div class=stat>'+num+'</div>'+B(t==='Grading'?'Review':'View',"go('"+t+"')",'link')+'</div>').join('')+'</div>'+setup+makeupList()+'<section><h2>Short answers awaiting review</h2>'+(n?liveQueue()+data.jobs.map(j=>j.qs.map((q,i)=>{let a=j.attempts.filter(x=>x.answers[i]?.score===null);return a.length?'<div class="between line"><div class=grow><small>'+E(j.title)+' · '+a.length+(a.length===1?' response':' responses')+'</small><div>'+E(q.title)+'</div></div>'+B('Grade groups',"selected='"+j.id+"';qi="+i+";tab='Grading';render()")+'</div>':''}).join('')).join(''):'No pending answers.')+'</section>'
}
function parse(text){
 let sep=[',',';','\t'].sort((a,b)=>text.split('\n')[0].split(b).length-text.split('\n')[0].split(a).length)[0],out=[],line=[],s='',quoted=false
 for(let i=0;i<=text.length;i++){let c=text[i]??'\n';if(c==='"'){if(quoted&&text[i+1]==='"'){s+='"';i++}else quoted=!quoted}else if(!quoted&&(c===sep||c==='\n')){line.push(s.trim());s='';if(c==='\n'){if(line.some(Boolean))out.push(line);line=[]}}else s+=c}
 if(quoted||out.length<2)throw Error('Check the CSV header, rows and quotes.')
 let h=out.shift().map(x=>x.toLowerCase().replace(/[ _-]/g,'')),col=(...a)=>h.findIndex(x=>a.includes(x))
 let id=col('idnumber','studentid','studentnumber','學號','編號','識別號','id號碼','username','帳號','使用者名稱'),mail=col('emailaddress','email','電子郵件','電子郵件信箱','電子郵件地址'),name=col('fullname','name','完整名稱','姓名','全名'),first=col('firstname','名','名字'),last=col('lastname','姓','姓氏')
 if(id<0||mail<0||name<0&&first<0&&last<0)throw Error('Include ID number, Email address and Full name or First name / Last name.')
 return out.map(a=>({id:a[id],email:a[mail]?.toLowerCase(),name:a[name]||[a[first],a[last]].filter(Boolean).join(' ')}))
}
const sample='ID number,First name,Last name,Email address\nQM019,Mei,Lin,mei@campus.example\nQM020,Andre,Chen,andre@campus.example'
function studentDialog(i,deleting=false){
 const old=data.roster[i],rosterRev=data.rosterRev
 const dialog=document.createElement('dialog')
 dialog.className='codeDialog studentDialog'
 dialog.setAttribute('aria-labelledby','studentTitle')
 dialog.innerHTML='<form><h2 id=studentTitle>'+(deleting?'Delete student?':'Edit student')+'</h2>'+
 (deleting?'<p><strong>'+E(old.name)+'</strong><br>'+E(old.email)+'</p><p>This permanently removes this student from Spin, including all live quiz responses, activity logs, make-up attempts and grades. It also ends their access. Moodle stays unchanged.</p>'+F('Type '+E(old.id)+' to confirm','confirmStudent'):
 F('Student ID','studentId',old.id)+F('Full name','studentName',old.name)+F('University email','studentMail',old.email,'email')+
 '<p class=muted>Answers and grades stay with this student.'+(demo?'':' Changing the ID or email signs them out on all devices and cancels their activation code.')+'</p>')+
 '<p role=alert id=studentError></p><div class=row><button type=button>Cancel</button><button type=submit class="'+(deleting?'removeStudent':'primary')+'">'+(deleting?'Delete student':'Save changes')+'</button></div></form>'
 document.body.append(dialog)
 const form=dialog.querySelector('form'),submit=form.querySelector('[type=submit]'),cancel=form.querySelector('[type=button]')
 let pending=false
 dialog.onclose=()=>dialog.remove()
 dialog.oncancel=e=>{if(pending)e.preventDefault()}
 cancel.onclick=()=>dialog.close()
 if(deleting){
  submit.disabled=true
  $('confirmStudent').setAttribute('autocapitalize','off')
  $('confirmStudent').oninput=()=>submit.disabled=pending||$('confirmStudent').value!==old.id
 }
 form.onsubmit=async e=>{
  e.preventDefault()
  if(pending||submit.disabled)return
  const payload={studentId:old.id,rosterRev}
  if(deleting)payload.confirm=$('confirmStudent').value
  else payload.student={id:$('studentId').value,name:$('studentName').value,email:$('studentMail').value}
  const search=$('rosterSearch').value,scroll=window.scrollY
  pending=submit.disabled=cancel.disabled=true
  $('studentError').textContent=''
  let result
  try{
   result=await call(deleting?'deleteStudent':'editStudent',payload)
  }catch(err){
   $('studentError').textContent=err.message
   pending=submit.disabled=cancel.disabled=false
   return
  }
  dialog.close()
  await go('Roster')
  if($('rosterSearch')){
   $('rosterSearch').value=search
   searchRoster(search)
   if(!deleting&&!$('noMatches').hidden){$('rosterSearch').value='';searchRoster('')}
   window.scrollTo(0,scroll)
  }
  say(deleting?old.id+' deleted.':result.signOut&&!demo?'Student updated. Issue a new code if needed.':'Student updated.')
 }
 dialog.showModal()
}
function roster(){
 const controls='<section><h2>Import students</h2><p class=muted>UTF-8 CSV with ID number, Email address and Full name or First name / Last name. Import only enrolled students. Existing rows are retained.</p><div class=row><input type=file accept=".csv,.txt,.tsv" onchange="readFile(this)">'+B('Load example',"$('csv').value=sample;previewRows()")+'</div><textarea id=csv placeholder="Paste CSV here" oninput="rows=[];$(\'preview\').innerHTML=\'\'"></textarea>'+B('Preview import','previewRows()','primary')+'<div id=preview></div></section>'+termBox()
 const editable=Number.isInteger(data.rosterRev)
 const headers=['ID','Name',...(editable?['Actions']:[]),'University email',...(!demo?['Activation','','Devices']:[])]
 const entries=data.roster.map((x,i)=>[E(x.id),E(x.name),...(editable?['<div class=studentActions>'+B('Edit','studentDialog('+i+')')+B('Delete','studentDialog('+i+',true)','deleteLink')+'</div>']:[]),E(x.email),...(!demo?[codeTag(x.id),B('Manage code','showStudentCode('+i+')'),B('Sign out all','revokeStudent('+i+')')]:[])])
 return title('Course roster',data.roster.length+' students',data.roster.length?B('Import students',"$('csv').focus()"):'')+(!demo?codePanel():'')+
 '<section id=enrolled><div class=between><h2>Enrolled students</h2><input id=rosterSearch type=search aria-label="Search students" placeholder="Search name or ID" oninput="searchRoster(this.value)"></div>'+
 (entries.length?table(headers,entries):'<p class=muted>No students enrolled yet.</p>')+
 '<p id=noMatches class=muted hidden>No matching students.</p></section>'+controls
}
function searchRoster(v){
 const list=[...document.querySelectorAll('#enrolled tbody tr')]
 list.forEach(row=>row.hidden=![row.cells[0],row.cells[1]].some(cell=>cell.textContent.toLowerCase().includes(v.trim().toLowerCase())))
 $('noMatches').hidden=!list.length||list.some(row=>!row.hidden)
}
async function readFile(el){if(el.files[0]){$('csv').value=await el.files[0].text();previewRows()}}
function previewRows(){rows=[];$('preview').innerHTML='';try{rows=parse($('csv').value);$('preview').innerHTML='<p>'+rows.length+' rows · Check IDs and university email addresses.</p>'+table(['ID','Name','Email'],rows.map(x=>[E(x.id),E(x.name),E(x.email)]))+B('Confirm import','commitRows()','primary')}catch(e){say(e.message)}}
async function commitRows(){if(!rows.length)return;await call('import',{rows});await go('Roster');say('Roster updated')}
function makeups(){
 const heading=title('Make-ups','Review assignments and student progress.')
 return heading+makeupList()+'<form onsubmit="event.preventDefault();assign()"><section><h2>Assign make-up</h2><p class=muted>One timed attempt per selected student. Times use your browser’s time zone.</p>'+F('Quiz title','title','QM · Make-up '+(data.jobs.length+1))+'<div class="grid fields">'+F('Opens','start',dt(now()),'datetime-local')+F('Closes','end',dt(now()+86400000),'datetime-local')+F('Minutes','minutes',15,'number')+'</div><label class=field>Source<select id=source onchange="pool()">'+option('','Shared question bank')+data.live.map(l=>option(l.code,(l.roomName||'Released live quiz')+' #'+l.code)).join('')+'</select></label><label class=field>Grade policy<select id=policy><option value=missing>Replace missing score only</option><option value=higher>Keep higher percentage</option><option value=separate>Separate make-up score</option></select></label><p class=muted>Original scores come from a selected live quiz. Standalone make-ups have no original score.</p></section><section><h2>Eligible students</h2><input placeholder="Search name or ID" oninput="filterPeople(this.value)"><div style="max-height:250px;overflow:auto">'+data.roster.map((x,i)=>'<label class="row line person"><input type=checkbox name=people value="'+i+'">'+E(x.name)+' <small>'+E(x.id)+'</small></label>').join('')+'</div></section><section><h2>Questions</h2><p class=muted>Selected questions are copied when you assign this make-up.</p><div id=pool>'+items(data.bank)+'</div></section><button class=primary>Assign selected students</button></form>'
}
function filterPeople(v){document.querySelectorAll('.person').forEach(l=>l.style.display=l.textContent.toLowerCase().includes(v.toLowerCase())?'flex':'none')}
function items(qs){
 const groups=new Map()
 qs.forEach((q,i)=>{let name=q.section||'Other questions';if(!groups.has(name))groups.set(name,[]);groups.get(name).push(i)})
 return [...groups].map(([name,ids],n)=>'<details class=topic onchange="countItems(this)" '+(!n?'open':'')+'><summary>'+E(name)+' <small>'+ids.filter(i=>i<3).length+' / '+ids.length+'</small></summary><button type=button onclick="pickTopic(this)">'+(ids.every(i=>i<3)?'Clear section':'Select section')+'</button>'+ids.map(i=>'<label class="row line"><input name=item type=checkbox value='+i+' '+(i<3?'checked':'')+'><span class=grow>'+E(qs[i].title)+'</span><small>'+qs[i].points+' pts</small></label>').join('')+'</details>').join('')
}
function pickTopic(el){let nodes=[...el.parentElement.querySelectorAll('input')],on=nodes.some(x=>!x.checked);nodes.forEach(x=>x.checked=on);countItems(el.parentElement)}
function countItems(topic){
 const all=topic.querySelectorAll('input').length,used=topic.querySelectorAll('input:checked').length
 topic.querySelector('small').textContent=used+' / '+all
 topic.querySelector('button').textContent=all===used?'Clear section':'Select section'
}
function pool(){$('pool').innerHTML=items(data.live.find(x=>x.code===$('source').value)?.qs||data.bank)}
async function assign(){if(busy)return;busy=true;try{let vals=n=>[...document.querySelectorAll('input[name='+n+']:checked')].map(x=>+x.value)
 let {id}=await call('assign',{title:$('title').value,source:$('source').value,policy:$('policy').value,start:+new Date($('start').value),end:+new Date($('end').value),minutes:+$('minutes').value,ids:vals('people').map(i=>data.roster[i].id),items:vals('item').sort((a,b)=>a-b),refs:$('source').value?undefined:vals('item').sort((a,b)=>a-b).map(i=>({qid:data.bank[i].qid,rev:data.bank[i].rev}))})
 await go('Overview',id);say('Assigned. Students can sign in to view the quiz.')}finally{busy=false}}
let groups=[]
function grading(){
 let j=job();if(!j)return title('Grade answers','End a live quiz or assign a make-up to review responses here.')
 let q=j.qs[qi],map=new Map();groups=[]
 for(let x of j.attempts){let a=(x.byIndex||x.answers)[qi];if(!a)continue
 if(a.score===null&&q.type==='short'){if(!map.has(a.value))map.set(a.value,[]);map.get(a.value).push(x)}
 else groups.push([x])}
 groups=[...map.values(),...groups]
 return title('Grade answers',(j.code?'Live quiz · ':'Make-up · ')+pending(j)+' awaiting review across all questions',j.released?tag('Released','green'):B('Release grades','release()','primary'))+'<section>'+selector()+'<label class=field>Question<select onchange="qi=+this.value;render()">'+j.qs.map((x,i)=>option(i,'Q'+(i+1)+' · '+x.title,i===qi)).join('')+'</select></label><h2>'+E(q.title)+'</h2><div class=box><b>Grading guide · '+q.points+' pts</b><br>'+E(q.why)+'</div><p class=muted>Matching pending text is grouped exactly. Uncheck anyone who needs separate feedback.</p></section>'+groups.map((g,i)=>{
 let a=(g[0].byIndex||g[0].answers)[qi];return '<section><div class=between><b>'+g.length+' response'+(g.length===1?'':'s')+'</b>'+tag(a.score===null?'Pending':a.score+' / '+q.points,a.score===null?'yellow':'green')+'</div><div class=answer>'+E(a.value||'Blank')+'</div><div class=row>'+g.map((x,n)=>'<label class=pill>'+(!j.released?'<input type=checkbox checked name=g'+i+' value='+n+'> ':'')+E(person(x.id)?.name||x.id)+' · '+E(x.id)+'</label>').join('')+'</div><p></p>'+(j.released?E(a.comment):'<div class=row><input type=number aria-label="Points" min=0 max='+q.points+' step=any id=score'+i+' value="'+E(a.score)+'" placeholder="Pts"> / '+q.points+'<input class=grow id=comment'+i+' placeholder="Feedback" value="'+E(a.comment)+'">'+B(g.length>1?'Apply to selected':'Save grade','mark('+i+')','primary')+'</div>')+'</section>'}).join('')+(!groups.length?'<p>No answers submitted yet.</p>':'')
}
async function mark(i){
 let ids=[...document.querySelectorAll('input[name=g'+i+']:checked')].map(el=>groups[i][+el.value].id)
 if(!ids.length||!$('score'+i).value)return say('Select students and enter points.')
 let score=+$('score'+i).value,comment=$('comment'+i).value
 if(ids.length>1&&!confirm('Apply '+score+' points and this feedback to '+ids.length+' students?'))return
 const j=job(),group=groups[i],qIndex=qi
 const picks=group.filter(x=>ids.includes(x.id))
 if(j.code){
  if(group.length===1)await call('grade',{code:j.code,id:picks[0].sid,i:qIndex,score,comment})
  else if(data.legacyGrading&&picks.length<group.length){
   for(const x of picks)await call('grade',{code:j.code,id:x.sid,i:qIndex,score,comment})
  }
  else await call('batch',{code:j.code,i:qIndex,value:group[0].byIndex[qIndex].value,count:group.length,members:picks.map(x=>x.sid),score,comment})
 }else await call('mark',{job:selected,i:qIndex,ids,value:group[0].answers[qIndex].value,score,comment})
 if(tab!=='Grading'||job()!==j||qi!==qIndex)return
 let unsaved=groups.map((g,n)=>({id:g[0].id,v:$('score'+n).value,c:$('comment'+n).value,changed:$('score'+n).value!==$('score'+n).defaultValue||$('comment'+n).value!==$('comment'+n).defaultValue})).filter((a,n)=>n!==i&&a.changed);await go('Grading',selected,qIndex);if(tab!=='Grading'||job()?.released)return;for(let a of unsaved){let n=groups.findIndex(g=>g[0].id===a.id);if(n>=0){$('score'+n).value=a.v;$('comment'+n).value=a.c}}say('Saved '+ids.length+' grades.')
}
async function release(){
 const j=job()
 if(!confirm('Release and lock all grades for this '+(j.code?'live quiz':'make-up')+'?'))return
 if(j.code)await call('control',{code:j.code,phase:j.phase,i:j.i,action:'release'})
 else await call('publish',{job:selected})
 await go('Gradebook')
}
function scores(j){return j.ids.map((id,i)=>{let x=j.attempts.find(y=>y.id===id),a=j.original[i],done=x?.done&&x.answers.every(v=>v.score!==null),b=done?Math.round(x.answers.reduce((s,v)=>s+v.score,0)*10000/j.max)/100:null
 let final=j.policy==='separate'?b:j.policy==='higher'&&a!=null&&b!=null?Math.max(a,b):a??b
 return [id,person(id).name,a==null?'':+a.toFixed(2),b??'',final==null?'':+final.toFixed(2),done?(x.submitted?'Graded':'Expired'):x?.done?'Pending':now()>j.end?'Missed':x?'In progress':'Assigned']})}
const headings=['ID number','Name','Original %','Make-up %','Final %','Status']
function book(){let j=job();if(j?.code)return liveBook(j);if(!j)return title('Gradebook','Completed live quizzes and assigned make-ups will appear here.');return title('Gradebook','Original grades are preserved.',B('Export CSV','exportFile()','primary'))+'<section>'+selector()+'<div class=between>'+tag(({missing:'Replace missing only',higher:'Highest score',separate:'Separate score'})[j.policy])+status(j)+'</div>'+table(headings,scores(j).map(row=>row.map(v=>E(v===''?'—':v))))+'<p class=muted>Scores are percentages. Unreleased scores are provisional. In separate mode, Final refers to the separate make-up column.</p></section>'}
function exportFile(){let a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF'+(job().code?liveSheet(job()):[headings,...scores(job())]).map(row=>row.map(x=>'"'+String(x).replace(/^([\s]*[=+@-])/,"'$1").replaceAll('"','""')+'"').join(',')).join('\r\n')],{type:'text/csv'}));a.download=(job().code?'QM-':'QM-makeup-')+selected+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000)}
async function mine(){
 admin=false;let m=await call('mine');student=m.student;delay=m.now-Date.now();tab='Student'
 if(!demo&&query.get('join')){location.replace('live.html?join='+encodeURIComponent(query.get('join')));return}
 root.innerHTML='<header>'+brand+B(demo?'Back to instructor':'Sign out','signout()')+'</header><main class=compact>'+title('My assessments',E(student.name)+' · '+E(student.id),B('Refresh','mine()'))+(m.remembered?'<p class=box>This browser is signed in through '+new Date(m.until-1).toLocaleDateString('en-GB',{timeZone:'Asia/Taipei'})+' (Taiwan).</p>':'')+(!demo?'<section><h2>Live classroom</h2><form action=live.html><input name=join pattern="[0-9]{6}" required placeholder="Room code" inputmode=numeric> <button class=primary>Join</button></form></section>':'')+'<h2>Make-ups</h2>'+(m.jobs.map(j=>'<section><h2>'+E(j.title)+'</h2><p>'+date(j.start)+' – '+date(j.end)+' · '+j.minutes+' min · '+j.max+' pts</p>'+(j.grades?'<h2>'+j.grades.reduce((s,a)=>s+a.score,0)+' / '+j.max+'</h2>'+j.grades.map(a=>'<div class=line>'+E(a.title)+'<br><b>'+a.score+' pts</b> '+E(a.comment)+'</div>').join(''):j.done?'Attempt closed · awaiting grades':now()<j.start?'Upcoming':now()>=j.end?'Closed':B(j.until?'Resume':'Start make-up',"begin('"+j.id+"')",'primary'))+'</section>').join('')||'<section>No make-ups assigned.</section>')+'</main>'
}
async function begin(id){
 if(!confirm('Start or resume your single attempt? The timer continues if you leave. Submit before time expires.'))return
 attempt=await call('begin',{job:id});delay=attempt.now-Date.now();quizId=id;tab='Attempt';draft='draft-'+(demo?'sample':'real')+student.id+'-'+id
 let values=JSON.parse(sessionStorage.getItem(draft)||'[]')
 root.innerHTML='<main class="compact safe"><div id=timer></div><h1>Make-up quiz</h1><p class=muted>Drafts are saved in this tab only. Submit before the deadline. Unsubmitted work receives zero.</p><form id=attempt>'+attempt.questions.map((q,i)=>'<section><small>Q'+(i+1)+' · '+q.points+' pts · '+({multi:'Select all that apply',single:'Select one',short:'Short answer'})[q.type]+'</small><h2>'+E(q.title)+'</h2>'+(q.type==='short'?'<textarea id=t'+i+' maxlength=1500>'+E(values[i])+'</textarea>':q.options.map((v,n)=>'<label class="row line"><input type='+(q.type==='multi'?'checkbox':'radio')+' name=a'+i+' value='+n+' '+(values[i]?.includes(n)?'checked':'')+'><span class=grow>'+E(v)+'</span></label>').join(''))+'</section>').join('')+'<button class=primary>Submit quiz</button></form></main>'
 function read(){return attempt.questions.map((q,i)=>q.type==='short'?$('t'+i).value:[...document.querySelectorAll('input[name=a'+i+']:checked')].map(x=>+x.value))}
 $('attempt').oninput=()=>sessionStorage.setItem(draft,JSON.stringify(read()))
 $('attempt').onsubmit=async e=>{e.preventDefault();if(!confirm('Submit final answers?'))return;await call('submit',{job:id,values:read()});sessionStorage.removeItem(draft);await mine();say('Quiz submitted')}
}
setInterval(()=>{if(tab==='Attempt'&&$('timer')){let s=Math.ceil((attempt.until-now())/1000);$('timer').textContent='Time left · '+Math.max(0,s)+' seconds';if(s<=0){tab='Expired';mine()}}},500)
document.addEventListener('visibilitychange',()=>document.body.classList.toggle('off',document.hidden))
for(let k of ['contextmenu','copy','dragstart'])document.addEventListener(k,e=>{if(tab==='Attempt'&&e.target.tagName!=='TEXTAREA')e.preventDefault()})
if(!demo&&!window.API_BASE)root.innerHTML='<div class=login>'+brand+'<section><h1>Quantum Mechanics</h1><p>Class sign-in is still being set up.</p><a class="primary startclass" href="demo.html">Explore the demo</a><p class=muted>Fictional students only. Changes reset on reload.</p></section></div>';else if(demo)go(initialTab());else if(portal&&admin)location.replace(courseHome+'?instructor');else if(!admin&&!portal&&!session)location.replace(API_BASE+'/student/'+(/^\d{6}$/.test(query.get('join'))?'?join='+query.get('join'):''));else if(portal&&!admin)startStudent();else if(admin&&host)enterStaff().catch(()=>login(true));else if(!admin&&session)mine().catch(()=>login());else login(admin)

if(portal)window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})
