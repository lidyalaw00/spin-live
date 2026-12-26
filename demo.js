(()=>{
function course(b,db,admin,user,now,bank,live){
 const need=(v,msg='Staff sign-in required.')=>{if(!v)throw Error(msg)}
 const roster=db.get('roster')||[],jobs=db.get('jobs')||[],student=roster.find(x=>x.id===user),job=jobs.find(x=>x.id===b.job)
 const key=(j,id)=>'attempt:'+j.id+':'+id, get=(j,id)=>db.get(key(j,id))
 function finalize(j,x){
 if(!x||x.done||now<x.until)return x
 x.done=true;db.put(key(j,x.id),x);return x
 }
 const all=j=>j.ids.map(id=>finalize(j,get(j,id))).filter(Boolean)
 function plain(j){let {qs,ids,...info}=j;return {...info,max:qs.reduce((n,q)=>n+q.points,0)}}
 if(b.op==='mine'||b.op==='begin'||b.op==='submit'){
 need(student,'Sign in again.')
 if(b.op==='mine')return {now,student,jobs:jobs.filter(j=>j.ids.includes(user)).map(j=>{let x=finalize(j,get(j,user));return {...plain(j),until:x?.until,done:x?.done,grades:j.released&&x?x.answers.map((a,i)=>({score:a.score,comment:a.comment,title:j.qs[i].title})):null}})}
 need(job&&job.ids.includes(user)&&!job.released&&now>=job.start&&now<job.end,'This assignment is unavailable.')
 let x=finalize(job,get(job,user));need(!x?.done,'Attempt already closed.')
 if(b.op==='begin'){
 if(!x){x={id:user,until:Math.min(job.end,now+job.minutes*60000),answers:[],done:false};db.put(key(job,user),x)}
 return {now,until:x.until,questions:job.qs.map(({title,type,options,points})=>({title,type,options,points}))}
 }
 need(x&&now<x.until&&Array.isArray(b.values)&&b.values.length===job.qs.length,'Check attempt or deadline.')
 x.answers=job.qs.map((q,i)=>{
 let v=b.values[i],score=null
 if(q.type==='short'){
 need(typeof v==='string'&&v.length<=1500,'Check text length.')
 v=v.trim()
 if(!v)score=0
 else if(q.key.some(k=>k.trim()===v)||q.tensor&&/^(ab|ba)[xX×](cd|dc)$/.test(v.replace(/[\s·*⋅]/g,'')))score=q.points
 }else{
 need(Array.isArray(v)&&v.every(n=>Number.isInteger(n)&&n>=0&&n<q.options.length)&&new Set(v).size===v.length&&(q.type==='multi'||v.length<=1),'Invalid selection.')
 score=v.length===q.key.length&&v.every(n=>q.key.includes(n))?q.points:0
 v=v.map(n=>q.options[n]).join(' | ')
 }
 return {value:v,score,comment:''}
 });x.done=true;x.submitted=now;db.put(key(job,user),x);return {ok:true}
 }
 need(admin)
 if(b.op==='import'){
 need(Array.isArray(b.rows)&&b.rows.length>0&&b.rows.length<=500,'Import 1–500 rows.')
 let seen=new Set()
 for(let row of b.rows){
 need(typeof row.id==='string'&&/^[a-zA-Z0-9_.-]{1,64}$/.test(row.id)&&typeof row.name==='string'&&row.name.trim()&&row.name.length<=120&&typeof row.email==='string'&&/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(row.email)&&row.email.length<=200,'Invalid roster entry.')
 row.email=row.email.toLowerCase()
 let old=roster.find(x=>x.id===row.id)
 need(!seen.has(row.id)&&(!old||old.email===row.email)&&!roster.some(x=>x.email===row.email&&x.id!==row.id),'Duplicate ID or conflicting email. No changes saved.')
 seen.add(row.id)
 if(old)old.name=row.name;else roster.push({id:row.id,name:row.name,email:row.email})
 }
 db.put('roster',roster);db.put('rosterRev',(db.get('rosterRev')||0)+1);return {}
 }
 if(b.op==='desk')return {roster,rosterRev:db.get('rosterRev')||0,jobs:jobs.map(j=>({...j,...plain(j),attempts:all(j)})),bank,live}
 if(b.op==='assign'){
 let {title,ids,start,end,minutes,source,policy}=b
 let parent=live.find(l=>l.code===source)
 need(!source||parent,'Choose an existing assessment.')
 let pool=parent?parent.qs:bank
 need(Array.isArray(b.items)&&b.items.length&&b.items.every(i=>Number.isInteger(i)&&pool[i]),'Select questions.')
 need(Array.isArray(ids)&&ids.length&&ids.every(id=>roster.some(s=>s.id===id))&&new Set(ids).size===ids.length,'Choose eligible students.')
 need(typeof title==='string'&&title.trim()&&title.length<=120&&Number.isInteger(start)&&Number.isInteger(end)&&end>Math.max(start,now)&&Number.isInteger(minutes)&&minutes>0&&minutes<=1440,'Check title, window and duration.')
 need(['missing','higher','separate'].includes(policy),'Invalid grade policy.')
 let qs=b.items.map(i=>pool[i])
 let j={id:String(jobs.length+1),title,ids,qs,start,end,minutes,source,policy,original:ids.map(id=>parent?.scores.find(s=>s.id===id)?.pct??null)}
 jobs.unshift(j);need(JSON.stringify(jobs).length<380000,'Course storage limit reached.');db.put('jobs',jobs);return {id:j.id}
 }
 if(b.op==='mark'||b.op==='publish'){
 need(job&&!job.released,'Grades locked.')
 let xs=all(job)
 if(b.op==='publish'){
 need(now>=job.end||xs.filter(x=>x.done).length===job.ids.length,'Wait for all attempts or the deadline.')
 need(xs.every(x=>x.answers.every(a=>a.score!==null)),'Review remaining answers.')
 job.released=true;db.put('jobs',jobs);return {}
 }
 let q=job.qs[b.i]
 need(q&&Number.isInteger(b.i)&&Array.isArray(b.ids)&&b.ids.length&&Number.isFinite(b.score)&&b.score>=0&&b.score<=q.points&&typeof b.comment==='string'&&b.comment.length<=1000,'Check selection, points and feedback.')
 let rows=b.ids.map(id=>xs.find(x=>x.id===id))
 need(rows.every(x=>x?.answers[b.i]?.value===b.value&&(b.ids.length===1||q.type==='short'&&x.answers[b.i].score===null)),'Answers changed. Refresh before grading.')
 for(let x of rows){Object.assign(x.answers[b.i],{score:b.score,comment:b.comment});db.put(key(job,x.id),x)}
 return {}
 }
 throw Error('Unknown operation.')
}
// All reads and writes below run in one synchronous storage transaction.
function changeStudent(db,b,admin,remove,moveLive,clearAccess){
 if(!admin)throw Error('Staff sign-in required.')
 const revision=db.get('rosterRev')||0
 const roster=db.get('roster')||[],i=roster.findIndex(x=>x.id===b.studentId),old=roster[i]
 if(!old||revision!==b.rosterRev)throw Error('The roster changed. Refresh and try again.')
 const deleting=b.op==='deleteStudent'
 let next=null
 if(deleting){
  if(b.confirm!==old.id)throw Error('Type the exact student ID to confirm.')
 }else{
  const clean=k=>typeof b.student?.[k]==='string'?b.student[k].trim():''
  const id=clean('id'),name=clean('name'),email=clean('email').toLowerCase()
  if(!/^[a-zA-Z0-9_.-]{1,64}$/.test(id))throw Error('Use 1–64 letters, digits, dots, hyphens or underscores for the ID.')
  if(!name||name.length>120||/[\r\n]/.test(name))throw Error('Enter a name of up to 120 characters.')
  if(!/^[^\s@,<>]+@[^\s@,<>]+\.[^\s@,<>]+$/.test(email)||email.length>200)throw Error('Enter a valid university email.')
  if(roster.some(x=>x!==old&&((id!==old.id&&x.id.toLowerCase()===id.toLowerCase())||x.email===email)))throw Error('Another student already uses that ID or email.')
  next={id,name,email}
 }
 const signOut=deleting||old.id!==next.id||old.email!==next.email
 if(deleting||old.id!==next.id){
  const jobs=db.get('jobs')||[]
  for(const job of jobs){
   const n=job.ids.indexOf(old.id)
   if(n<0)continue
   const key='attempt:'+job.id+':',attempt=db.get(key+old.id)
   if(deleting){
    job.ids.splice(n,1)
    job.original?.splice(n,1)
   }else{
    job.ids[n]=next.id
    if(attempt)db.put(key+next.id,{...attempt,id:next.id})
   }
   if(attempt)remove(key+old.id)
  }
  db.put('jobs',jobs)
 }
 if(signOut)clearAccess(old)
 if(deleting||old.id!==next.id||old.name!==next.name)moveLive(old,next)
 if(deleting)roster.splice(i,1)
 else roster[i]=next
 db.put('roster',roster)
 db.put('rosterRev',revision+1)
 return {deleted:deleting,signOut}
}


function check(ok,message='Invalid request'){if(!ok)throw Error(message)}
function normalize(s){return s.normalize('NFKC').trim().replace(/\s+/g,' ')}
function accepted(q,s){
 if(q.key.some(k=>normalize(k)===normalize(s)))return true
 if(!q.tensor)return false
 let v=normalize(s).replace(/\s/g,'').replace(/[·*⋅]/g,'').replace(/\(([ab]{2}|[cd]{2})\)/g,'$1')
 return /^(ab|ba)[x×X](cd|dc)$/.test(v)
}
function validate(q){
 check(['multi','single','short'].includes(q.type)&&typeof q.title==='string'&&q.title.trim()&&Number.isInteger(q.points)&&q.points>0&&q.points<=100&&Array.isArray(q.key)&&Array.isArray(q.options)&&typeof q.why==='string','Check title, points and grading guide')
 if(q.type==='short')check(q.key.every(x=>typeof x==='string'&&x.trim()))
 else check(q.options.length>=2&&q.options.length<=8&&q.options.every(x=>typeof x==='string'&&x.trim())&&new Set(q.key).size===q.key.length&&q.key.length&&(q.type==='multi'||q.key.length===1)&&q.key.every(i=>Number.isInteger(i)&&i>=0&&i<q.options.length),'Check choices and answer letters')
}
function shuffle(a){for(let i=a.length-1;i>0;i--){let j=randomInt(i+1);[a[i],a[j]]=[a[j],a[i]]}}
function expire(r,save){if(r.phase==='open'&&r.until&&Date.now()>=r.until){r.phase='closed';save(r)}}
function summary(r){let {code,phase,i,until,mode,seconds,link}=r;return {code,phase,i,until,mode,seconds,link,n:r.qs.length,now:Date.now(),total:r.qs.reduce((n,q)=>n+q.points,0)}}
function roomTitle(text,optional=false){
 if(optional&&text==null)return ''
 check(typeof text==='string'&&text.trim().length<=100&&(optional||text.trim().length),'Enter a room name of up to 100 characters.')
 return text.trim()
}
function finishedSummary(r,people){
 const pending=r.qs.map(()=>0)
 for(const x of people)for(const [index,answer] of Object.entries(x.answers))if(answer.score===null)pending[index]++
 return {code:r.code,roomName:r.roomName||'Room '+r.code,phase:r.phase,pending,created:r.created||0}
}
function roomInfo(r){
 return {...summary(r),roomName:r.roomName||'Room '+r.code,rev:r.rev||0,created:r.created||0}
}
function roomContent(b){
 check(Array.isArray(b.qs)&&b.qs.length&&b.qs.length<=100&&['phone','projector'].includes(b.mode)&&Number.isInteger(b.seconds)&&b.seconds>=0&&b.seconds<=3600,'Choose 1–100 questions and check the room settings.')
 check(new TextEncoder().encode(JSON.stringify(b.qs)).length<1000000,'Choose fewer questions for this room.')
 b.qs.forEach(validate)
 if(b.random)shuffle(b.qs)
 if(b.shuffle)for(let q of b.qs)if(q.type!=='short'){let a=q.options.map((_,i)=>i);shuffle(a);q.options=a.map(j=>q.options[j]);q.key=q.key.map(j=>a.indexOf(j)).sort((a,b)=>a-b)}
 return {mode:b.mode,seconds:b.seconds,qs:b.qs,guard:!!b.guard,log:!!b.log}
}
function api(b,rooms,secret,urls,save,remove,retired){
 let {op,code,id}=b;check(!id||typeof id==='string');let admin=b.host===secret
 if(op==='setup'){check(admin,'Check your instructor key.');return {urls,rooms:Object.values(rooms).reverse().map(roomInfo).sort((a,b)=>b.created-a.created)}}
 if(op==='create'){
 check(admin&&urls.includes(b.url),'Check the classroom address.')
 const content=roomContent(b),roomName=roomTitle(b.roomName,true)
 do{code=String(randomInt(100000,1000000))}while(rooms[code]||retired.has(code))
 const next={code,...content,roomName:roomName||'Room '+code,created:Date.now(),rev:1,link:b.url.replace(/\/?$/,'/')+'?join='+code,phase:'lobby',i:-1,until:0,students:{},screen:token()}
 save(next);rooms[code]=next;return {code}}
 check(/^\d{6}$/.test(code)&&rooms[code],'Room not found')
 let r=rooms[code];expire(r,save)
 if(['editRoom','renameRoom','deleteRoom'].includes(op)){
  check(admin,'Staff sign-in required.')
  check(b.rev===(r.rev||0),'This room changed. Refresh and try again.')
  if(op==='deleteRoom'){
   check(b.confirm===code&&b.phase===r.phase&&b.i===r.i&&b.count===Object.keys(r.students).length,'Room activity changed. Reopen the delete dialog.')
   remove(code);return {deleted:true}
  }
  const next={...r,roomName:roomTitle(b.roomName),rev:(r.rev||0)+1}
  if(op==='editRoom'){
   check(r.phase==='lobby','The quiz has started. Make a copy to change questions or settings.')
   Object.assign(next,roomContent(b))
  }
  save(next)
  return {updated:next,room:roomInfo(next)}
 }
 let q=r.qs[r.i],s=Object.hasOwn(r.students,id)?r.students[id]:null
 if(op==='join'){check(Object.keys(r.students).length<250,'Room full');
 check(r.phase!=='ended'&&r.phase!=='released','Room closed')
 check(typeof b.name==='string'&&b.name.trim()&&b.name.length<=64,'Enter a nickname')
 check(!Object.values(r.students).some(x=>x.name.toLowerCase()===b.name.trim().toLowerCase()),'Nickname in use. Choose another.')
 id=token();r.students[id]={uid:b.uid,name:b.name.trim(),answers:{},events:[]};save(r,id);return {id}}
 if(op==='state'){
 if(admin)return {...r,...roomInfo(r)}
 let screen=b.screen===r.screen;check(screen||s,'Please rejoin')
 let result={...summary(r),guard:r.guard,log:r.log,name:s?.name,submitted:!!s?.answers[r.i]}
 if(r.phase==='lobby')result.roomName=r.roomName||'Room '+code
 if(q&&['open','closed'].includes(r.phase)){
 result.question={type:q.type,points:q.points,count:q.options.length}
 if(screen||r.mode==='phone')Object.assign(result.question,{title:q.title,options:q.options})
 }
 if(s&&r.phase==='released')result.grades=r.qs.map((x,i)=>({title:x.title,points:x.points,...s.answers[i]}))
 return result}
 if(op==='away'){check(s);if(r.log&&r.phase==='open'&&s.events.length<300){s.events.push({i:r.i,time:Date.now()});save(r,id)}return {}}
 if(op==='answer'){
 check(s&&r.phase==='open'&&b.i===r.i&&!s.answers[r.i],'Question closed or already answered')
 let v=b.value,score=null,match=false
 if(q.type==='short'){check(typeof v==='string'&&v.trim()&&v.length<=1500,'Check your answer');if(accepted(q,v)){score=q.points;match=true}}
 else{check(Array.isArray(v)&&v.length&&new Set(v).size===v.length&&(q.type==='multi'||v.length===1)&&v.every(j=>Number.isInteger(j)&&j>=0&&j<q.options.length),'Choose an answer')
 score=v.length===q.key.length&&v.every(j=>q.key.includes(j))?q.points:0}
 s.answers[r.i]={value:q.type==='short'?v:v.sort().map(j=>'ABCDEFGH'[j]+'. '+q.options[j]).join(' | '),choices:q.type==='short'?[]:v,score,match,comment:''};save(r,id);return {}}
 check(admin,'Staff sign-in required.')
 if(op==='control'){
 check(b.i===r.i&&b.phase===r.phase,'Room has changed. Refresh.')
 if(b.action==='next'){if(r.phase==='lobby'&&b.rev!==undefined)check(b.rev===(r.rev||0),'Room edited. Refresh before starting.');check(['lobby','closed'].includes(r.phase)&&r.i+1<r.qs.length);r.i++;r.phase='open';r.until=r.seconds?Date.now()+1000*r.seconds:0}
 else if(b.action==='close'){check(r.phase==='open');r.phase='closed'}
 else if(b.action==='end'){check(r.phase==='closed'&&r.i===r.qs.length-1);r.phase='ended'}
 else if(b.action==='release'){check(r.phase==='ended'&&Object.values(r.students).every(x=>Object.values(x.answers).every(a=>a.score!==null)),'Grade every pending response first');r.phase='released'}
 else throw Error('Unknown action')
 }else if(op==='batch'){
 check(r.phase==='ended'&&Number.isInteger(b.i)&&r.qs[b.i]?.type==='short'&&Number.isFinite(b.score)&&b.score>=0&&b.score<=r.qs[b.i].points&&typeof b.comment==='string'&&b.comment.length<=1000)
 let group=Object.keys(r.students).filter(k=>{let a=r.students[k].answers[b.i];return a&&a.value===b.value&&a.score===null})
 check(group.length===b.count&&group.length,'Group changed. Refresh.')
 if(b.members!==undefined){
  check(Array.isArray(b.members)&&b.members.length&&new Set(b.members).size===b.members.length&&b.members.every(k=>group.includes(k)),'Check selected responses.')
  group=b.members
 }
 for(let k of group){Object.assign(r.students[k].answers[b.i],{score:b.score,comment:b.comment,reviewed:true});save(r,k)}
 return {}
 }else if(op==='grade'){
 let a=s?.answers[b.i];check(r.phase==='ended'&&a&&Number.isFinite(b.score)&&b.score>=0&&b.score<=r.qs[b.i].points&&typeof b.comment==='string'&&b.comment.length<=1000,'Check score and feedback')
 a.score=b.score;a.comment=b.comment;a.reviewed=true
 }else throw Error('Unknown request')
 save(r,op==='grade'?id:null);return {}
}

const seedBank=[{"type": "multi", "title": "Which properties hold for every pure-state density matrix ρ?", "options": ["ρ is invertible in every dimension", "Tr ρ = 1", "ρ² = ρ", "ρ is Hermitian", "Tr ρ² = 0"], "key": [1, 2, 3], "points": 3, "why": "A pure density operator is a rank-one orthogonal projector.", "qid": "sample0", "section": "Density operators", "rev": 1}, {"type": "short", "title": "A qubit and a spin-1 particle form a composite system. What size is its density matrix?", "options": [], "key": ["6 × 6"], "tensor": false, "points": 2, "why": "Two times three gives six basis states. The operator is square.", "qid": "sample1", "section": "Composite systems", "rev": 1}, {"type": "short", "title": "A spin prepared along +x is measured along z. Explain the outcome probabilities.", "options": [], "key": [], "points": 2, "why": "The two z amplitudes have equal magnitude. Each outcome has probability one half.", "qid": "sample2", "section": "Spin measurements", "rev": 1}, {"title": "What is the probability of measuring spin up along z for a spin prepared along +x?", "options": ["0", "1/2", "1"], "type": "single", "points": 2, "key": [1], "why": "The two z outcomes have equal amplitudes in magnitude.", "qid": "sample3", "section": "Spin measurements", "rev": 1}, {"title": "Can an isolated state with [ρ,H] = 0 change in time under this Hamiltonian?", "options": ["Yes", "No"], "type": "single", "points": 2, "key": [1], "why": "The von Neumann equation gives zero time derivative.", "qid": "sample4", "section": "Time evolution", "rev": 1}, {"title": "How many basis vectors span the state space of two qubits?", "options": [], "type": "short", "points": 2, "key": ["4", "Four", "four"], "why": "The dimensions multiply.", "qid": "sample5", "section": "Composite systems", "rev": 1}]
let store={},sampleStudents=Array.from({length:18},(_,i)=>({id:'QM'+String(i+1).padStart(3,'0'),name:['Iris Wu','Kai Chen','Nina Wang','Leo Huang','Mia Tsai','Jun Hsu','Aria Lin','Rui Pan','Noah Chou','Lily Ho','Hana Liu','Evan Fang','Anna Yang','Jan Lu','Maya Kao','Xin Hu','Ian Su','Sean Fu'][i],email:'qm'+(i+1)+'@campus.example'}))
const demoDB={get:k=>structuredClone(store[k]),put:(k,v)=>store[k]=structuredClone(v)}
function seed(){
 store={roster:structuredClone(sampleStudents)}
 const t=Date.now(),base={op:'assign',start:t-3600000,end:t+86400000,minutes:15,policy:'missing',source:'',items:[0,1,2]}
 const run=(b,user)=>course(b,demoDB,!user,user,t,seedBank,[])
 run({...base,title:'Spin & measurement',ids:sampleStudents.slice(8,10).map(s=>s.id),start:t+7200000})
 run({...base,title:'Density operators & tensor products',ids:sampleStudents.slice(0,8).map(s=>s.id)})
 for(let n=1;n<8;n++){let id=sampleStudents[n].id;run({op:'begin',job:'2'},id);run({op:'submit',job:'2',values:[[1,2,3],n<4?'Six rows and columns':'ab × cd',n<5?'Equal amplitudes in the measurement basis.':'Measure a z-up state along x.']},id)}
}
const cacheKey='spin-demo-6.4'
const secret='demo',url='https://example.invalid/'
const randomInt=(lo,hi)=>hi===undefined?Math.floor(Math.random()*lo):lo+Math.floor(Math.random()*(hi-lo))
const token=()=>Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('')
function persist(){sessionStorage.setItem(cacheKey,JSON.stringify(store))}
// One revision check covers the entire selection, including the destination order.
function organizeBank(questions,version,b,role,token){
 const fail=message=>{throw Error(message)}
 if(b.version!==version)fail('The question bank changed. Close this window, refresh the bank and try again.')
 const groups=new Map(),saved=[],removed=[],now=Date.now()
 for(const q of questions){
  if(!groups.has(q.section))groups.set(q.section,[])
  groups.get(q.section).push(q)
 }
 const destination=()=>{
  const value=typeof b.to==='string'?b.to.trim():''
  if(!value||value.length>70)fail('Enter a section name of up to 70 characters.')
  return value
 }
 function update(q,section,copy=false){
  const item={...q,section,rev:copy?1:q.rev+1,updated:now,editor:role}
  if(copy){item.qid=token();item.duplicate=true}
  if(new TextEncoder().encode(JSON.stringify(item)).length>65000)fail('This question is too large. Shorten the prompt or section name.')
  saved.push(item.qid)
  return item
 }
 if(['renameSection','transferSection','deleteSection'].includes(b.action)){
  const group=groups.get(b.section)
  if(!group||group.length!==b.count)fail('The section changed. Refresh the question bank.')
  if(b.action==='deleteSection'){
   if(b.confirm!==b.section)fail('Confirm the section name before deleting its questions.')
   removed.push(...group.map(q=>q.qid))
   groups.delete(b.section)
  }else{
   const to=destination()
   if(to===b.section)fail('Choose a different section name.')
   const entries=group.map(q=>update(q,to))
   if(b.action==='renameSection'){
    if(groups.has(to))fail('That section already exists. Use Delete section and move its questions to merge them.')
    groups.set(b.section,entries)
   }else{
    groups.delete(b.section)
    groups.set(to,[...(groups.get(to)||[]),...entries])
   }
  }
 }else{
  const q=questions.find(item=>item.qid===b.qid)
  if(!q||q.rev!==b.rev)fail('This question changed. Refresh the bank and try again.')
  const source=groups.get(q.section),index=source.indexOf(q)
  if(b.action==='deleteQuestion'){
   source.splice(index,1)
   removed.push(q.qid)
  }else if(b.action==='moveQuestion'||b.action==='duplicateQuestion'){
   const to=destination(),copy=b.action==='duplicateQuestion'
   if(!copy)source.splice(index,1)
   const target=groups.get(to)||[]
   if(!Number.isInteger(b.position)||b.position<0||b.position>target.length)fail('Choose a valid position.')
   target.splice(b.position,0,update(q,to,copy))
   groups.set(to,target)
  }else fail('Unknown question bank action.')
 }
 return {questions:[...groups.values()].flat(),version:version+1,saved,removed}
}
function liveCall(body){
 const b=structuredClone(body),rooms=store.rooms
 const run=body=>api({...body,host:secret},rooms,secret,[url],()=>{},code=>{delete rooms[code];store.retired.push(code)},new Set(store.retired))
 const bank={questions:store.questions,version:store.version}
 if(b.op==='bankRead')return structuredClone(bank)
 if(b.op==='bankManage'){
  const result=organizeBank(store.questions,store.version,b,'owner',token)
  store.questions=result.questions;store.version=result.version
  persist();return structuredClone(result)
 }
 if(b.op==='bankSave'){
  validate(b.question)
  const old=store.questions.find(q=>q.qid===b.qid)
  const q={...b.question,qid:old?.qid||token(),rev:(old?.rev||0)+1,updated:Date.now(),editor:'owner'}
  if(b.qid&&(!old||old.rev!==b.rev))throw Error('This question changed on another device. Reload the latest version.')
  if(old)store.questions[store.questions.indexOf(old)]=q;else store.questions.push(q)
  store.version++;persist()
  return structuredClone({questions:store.questions,version:store.version,saved:[q.qid]})
 }
 if(b.op==='create'&&b.refs)b.qs=b.refs.map(x=>structuredClone(bank.questions.find(q=>q.qid===x.qid)))
 const val=run(b)
 if(b.op==='setup')return structuredClone({...val,...bank,role:'owner'})
 if(val.updated){rooms[b.code]=val.updated;delete val.updated}
 if(b.op==='create'){
  for(const s of store.roster.slice(0,3))run({op:'join',code:val.code,name:s.id,uid:s.id})
 }
 if(b.op==='control'&&b.action==='next'){
  const room=rooms[b.code],q=room.qs[room.i]
  Object.keys(room.students).forEach((id,i)=>{
   const value=q.type==='short'?(i===0&&q.key.length?q.key[0]:'Sample explanation'):(i===2?[0]:q.key)
   run({op:'answer',id,code:b.code,i:room.i,value})
  })
 }
 if(b.op==='state')val.role='owner'
 persist()
 return structuredClone(val)
}
function reset(){
 seed()
 Object.assign(store,{rooms:{},retired:[],questions:structuredClone(seedBank),version:1})
 liveCall({op:'create',roomName:'Week 2 · Spin measurements',mode:'projector',seconds:60,guard:true,log:true,qs:seedBank.slice(0,3),url})
 const {code}=liveCall({op:'create',roomName:'Week 1 · Pure states',mode:'phone',seconds:0,guard:true,log:true,qs:seedBank.slice(0,1),url})
 for(const action of ['next','close','end','release']){
  const {phase,i}=store.rooms[code]
  liveCall({op:'control',action,phase,i,code})
 }
 persist()
}
store=JSON.parse(sessionStorage.getItem(cacheKey)||'null')
if(!store)reset()
window.demoLive=liveCall
window.demoCall=(b,admin,user)=>{
 if(admin&&['state','grade','batch','control'].includes(b.op))return liveCall(b)
 if(['editStudent','deleteStudent'].includes(b.op)){
  const moveLive=(old,next)=>{
   for(const r of Object.values(store.rooms))for(const [sid,p] of Object.entries(r.students)){
    if(p.uid!==old.id)continue
    if(!next)delete r.students[sid]
    else Object.assign(p,{uid:next.id,name:next.id})
   }
  }
  const val=changeStudent(demoDB,b,admin,k=>delete store[k],moveLive,old=>{
   for(const j of store.jobs||[])sessionStorage.removeItem('draft-sample'+old.id+'-'+j.id)
  })
  persist()
  return val
 }
 if(b.op==='otp')return {}
 if(b.op==='verify'){let x=store.roster.find(s=>s.email===b.email);if(!x||b.pin!=='482316')throw Error('Enter the six-digit sandbox code.');return {session:x.id}}
 if(b.op==='assign'&&b.refs)b.items=b.refs.map(ref=>store.questions.findIndex(q=>q.qid===ref.qid))
 const live=Object.values(store.rooms).filter(r=>r.phase==='released').map(r=>({roomName:r.roomName,code:r.code,qs:r.qs,scores:Object.values(r.students).map(x=>({id:x.uid,pct:Object.values(x.answers).reduce((t,a)=>t+a.score,0)*100/summary(r).total}))}))
 const val=course(b,demoDB,admin,user,Date.now(),store.questions,live)
 if(b.op==='desk')val.finished=Object.values(store.rooms).filter(r=>['ended','released'].includes(r.phase)).map(r=>finishedSummary(r,Object.values(r.students))).sort((a,b)=>b.created-a.created)
 persist()
 return structuredClone(val)
}
window.resetDemo=()=>{
 if(!confirm('Restore sample rooms, questions, roster and grades?'))return
 for(const k of Object.keys(sessionStorage))if(k.startsWith('draft-sample'))sessionStorage.removeItem(k)
 reset();location.replace('demo.html')
}
})()
