const $=x=>document.getElementById(x),app=$('app'),modal=$('modal'),E=x=>String(x??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;'), L='ABCDEFGH'
const query=new URLSearchParams(location.search),hash=new URLSearchParams(location.hash.slice(1))
let host=query.has('instructor')&&!query.has('join')?(sessionStorage.spinInstructor||''):'',screen=hash.get('screen')||'',code=query.get('join')||query.get('room')||'',id='',r,cache='',questions=[],config,chosen=[],gi=0,offset=0,polling=false,busy=false
const btn=(label,fn,c='')=>'<button class="'+c+'" onclick="'+fn+'">'+label+'</button>',field=(label,key,val='',type='text')=>'<label class=field>'+label+'<input id="'+key+'" type="'+type+'" value="'+E(val)+'"></label>',toggle=(k,t,v=true)=>'<label class="spread line">'+t+'<input type=checkbox class=switch id="'+k+'" '+(v?'checked':'')+'></label>'
const isDemo=!!window.demoLive
const page=isDemo?'demo-live.html':'live.html'
const dashboard=isDemo?'demo.html?':'./?instructor&'
const roomModal=document.createElement('dialog')
roomModal.id='roomDialog';document.body.append(roomModal)
const phaseLabel={lobby:'Lobby',open:'Live',closed:'Paused',ended:'Grading',released:'Released'}
function mountStaff(){
 const css=document.createElement('link')
 css.onload=()=>document.querySelector('aside .active')?.scrollIntoView?.({block:'nearest',inline:'nearest'})
 css.rel='stylesheet';css.href='staff.css?v=6.5';document.head.append(css)
 document.body.classList.add('staff')
 const items=['Overview','Roster','Make-ups','Grading','Gradebook',...isDemo?[]:['Team']]
 const shell=document.createElement('div')
 shell.className='shell'
 const top=document.querySelector('header')
 top.innerHTML='<b>Quantum Mechanics</b><div class=row><span id=staffRole class=tag></span>'+btn('Refresh','location.reload()')+'</div>'
 shell.append(top,$('error'),app)
 document.body.prepend(shell)
 document.body.insertAdjacentHTML('afterbegin','<aside><div class=brand><strong>ψ</strong>Spin</div><small>QUANTUM MECHANICS</small>'+
 items.map((t,i)=>'<a href="'+dashboard+'tab='+t+'"><i>'+['▦','♙','◷','✓','▤','⚙'][i]+'</i>'+t+'</a>').join('')+
 '<a class=active aria-current=page href="'+page+'?instructor"><i>◉</i>Live &amp; question bank</a><div class=bottom></div>'+
 (isDemo?'<button onclick="resetDemo()">Reset sample data</button>':btn('Sign out','exitStaff()'))+'</aside>')
 document.querySelector('aside .active').scrollIntoView?.({block:'nearest',inline:'nearest'})
 setRole()
}
function setRole(role){
 $('staffRole').textContent=isDemo?'Sandbox · fictional data':role==='ta'?'Teaching assistant':role==='owner'?'Instructor':'Staff'
 if(isDemo)$('staffRole').classList.add('yellow')
}
function settingsFields(x={},prefix=''){
 const seconds=x.seconds||0
 const times=[...new Set([0,30,60,90,120,180,300,seconds])].sort((a,b)=>a-b)
 return '<label class=field>Room name<input maxlength=100 id="'+prefix+'roomName" placeholder="e.g. Week 3 · Spin" value="'+E(x.roomName)+'" '+(prefix?'required':'')+'></label>'+
 '<label class="spread line">Display<select id="'+prefix+'mode"><option value=phone>Phone</option><option value=projector '+(x.mode==='projector'?'selected':'')+'>Projector</option></select></label>'+
 '<p class=muted>In projector mode, phones show only the answer controls.</p>'+
 '<label class="spread line">Time per question<select id="'+prefix+'seconds">'+times.map(t=>'<option value='+t+' '+(t===seconds?'selected':'')+'>'+(t?t+' seconds':'Instructor paced')+'</option>').join('')+'</select></label>'+
 toggle(prefix+'random','Shuffle questions',false)+toggle(prefix+'shuffle','Shuffle answer choices',false)+toggle(prefix+'guard','Restrict copying and hide inactive quiz',x.guard??true)+toggle(prefix+'log','Record page interruptions',x.log??true)
}
function readSettings(p=''){
 const options={roomName:$(p+'roomName').value.trim(),mode:$(p+'mode').value,seconds:+$(p+'seconds').value}
 for(const k of ['random','shuffle','log','guard'])options[k]=$(p+k).checked
 return options
}
function roomActions(x,open=true){
 const action=(t,op,style='link')=>btn(t,"manageRoom('"+x.code+"','"+op+"')",style)
 return '<div class="row roomActions">'+(open?btn(['released','ended'].includes(x.phase)?'Gradebook':'Open',"room('"+x.code+"')"):'')+
 (x.phase==='lobby'?action('Edit','edit'):'')+action('Rename','rename')+action('Copy','copy')+action('Delete','delete','link danger')+'</div>'
}
function listRooms(){
 const term=$('roomSearch').value.toLowerCase().trim()
 const rooms=config.rooms.filter(x=>(x.roomName+' '+x.code).toLowerCase().includes(term))
 $('rooms').innerHTML=rooms.map(x=>'<div class="roomRow between"><div class=roomInfo><div class=row><b>'+E(x.roomName)+'</b><span class="tag '+(x.phase==='open'||x.phase==='released'?'green':x.phase==='ended'?'yellow':'')+'">'+phaseLabel[x.phase]+'</span></div>'+
 '<small>#'+x.code+' · '+(x.mode==='phone'?'Phone':'Projector')+' · '+x.n+' question'+(x.n===1?'':'s')+' · '+x.total+' pts</small></div>'+roomActions(x)+'</div>').join('')||
 '<p class=muted>'+(term?'No rooms match this search.':'No rooms yet. Select questions below and create your first room.')+'</p>'
}
function liveDashboard(){
 app.classList.toggle("legacyBank",!isDemo&&!config.bankManagement)
 setRole(config.role)
 app.innerHTML='<div class=between><div><h1>Live &amp; question bank</h1><div class=muted>'+(isDemo?'Practice with sample students. Changes stay in this tab.':'Manage rooms and prepare your next quiz.')+'</div></div>'+
 btn('New room',"$('roomName').focus()",'primary')+'</div>'+
 '<section><div class=between><h2>Rooms &amp; gradebooks</h2><input type=search id=roomSearch aria-label="Find room" placeholder="Search name or code" oninput="listRooms()"></div><div id=rooms></div></section>'+
 '<div class=builder><section><div class=between><h2>'+(isDemo?'Sample':'Shared')+' question bank</h2>'+btn('+ Add question','edit(-1)','link')+'</div>'+
 '<div class=between><small id=sync role=status>'+(isDemo?'Demo · Saved in this tab':'Shared · Up to date')+'</small>'+btn('Refresh','refreshBank(true)','link')+'</div><div id=legacy></div><div id=review role=status></div><div class=between><small id=summary></small><div class=row>'+btn('Select all / none','selectAll()','link')+'</div></div><div id=list></div></section>'+
 '<section class=settings><h2>New room</h2>'+settingsFields()+'<p id=selection class=muted></p>'+btn('Create live room','createRoom()','primary')+'</section></div>'
 listRooms()
}
let draftRoom,bankChoices=[]
function renderDraft(){
 $('roomQs').innerHTML=draftRoom.map((q,i)=>'<div class="roomRow between"><span class=grow><b>Q'+(i+1)+' · '+q.points+' pts</b><br>'+E(q.title)+'</span><div class="row mini">'+
 (i?btn('↑','moveQ('+i+',-1)'):'')+(i+1<draftRoom.length?btn('↓','moveQ('+i+',1)'):'')+
 btn('Edit','edit('+i+',true)','link')+btn('Remove','draftRoom.splice('+i+',1);renderDraft()','link danger')+'</div></div>').join('')||'<p>Select a question from the bank.</p>'
}
function moveQ(i,d){draftRoom.splice(i+d,0,draftRoom.splice(i,1)[0]);renderDraft()}
function addRoomQ(){if(!bankChoices.length)return;draftRoom.push(structuredClone(bankChoices[+$('moreQ').value]));renderDraft()}
async function manageRoom(c,op){
 if(busy||roomModal.open)return
 busy=true
 try{
 const x=await api('state',{code:c})
 const remove=op==='delete',copy=op==='copy',modify=op==='edit'||copy
 if(op==='edit'&&x.phase!=='lobby')throw Error('This quiz has started. Copy it to edit the questions.')
 const count=Object.keys(x.students).length
 const label=remove?'Delete room':copy?'Create copy':modify?'Save changes':'Rename room'
 const h=remove?'Delete room?':copy?'Copy room':modify?'Edit room':'Rename room'
 let body=''
 if(modify){
  draftRoom=structuredClone(x.qs)
  bankChoices=(await api('bankRead')).questions
  body='<p class=muted>'+(copy?'Start a new lobby without the participants or grades.':'The room code and QR link stay the same. Changes affect this room only.')+'</p>'+
   settingsFields({...x,roomName:copy?(x.roomName.slice(0,93)+' · Copy'):x.roomName},'e')+
   '<h2>Room questions</h2><div id=roomQs></div><div class="row addRoomQ"><select class=grow aria-label="Question from bank" id=moreQ>'+bankChoices.map((q,i)=>'<option value='+i+'>'+E(q.title)+'</option>').join('')+'</select><button type=button onclick="addRoomQ()">Add from bank</button></div>'
 }else if(remove){
  body='<p>This permanently deletes <b>'+E(x.roomName)+'</b>, its QR link and all room responses, grades and interruption logs for '+count+' participant'+(count===1?'':'s')+'. The question bank and existing make-ups stay intact.</p>'+
   (count||x.phase!=='lobby'?'<label class=field>Type '+c+' to confirm<input id=confirmRoom required inputmode=numeric autocomplete=off pattern="'+c+'"></label>':'')
 }else body=field('Room name','eroomName',x.roomName)
 roomModal.innerHTML='<div class=between><h2>'+h+'</h2><span class=tag>#'+c+'</span></div>'+body+'<p id=roomIssue role=alert></p><div class="between dialogActions"><button onclick="roomModal.close()">Cancel</button><button id=roomSave class="'+(remove?'destructive':'primary')+'">'+label+'</button></div>'
 if($('eroomName')){$('eroomName').maxLength=100;$('eroomName').required=true}
 if(modify){
  if(!bankChoices.length)roomModal.querySelector('.addRoomQ').innerHTML='<p class=muted>No questions in the bank. Existing room questions can still be edited.</p>'
  renderDraft()
 }
 roomModal.showModal()
 if(!remove)$('eroomName').select()
 $('roomSave').onclick=async()=>{
  if(busy)return
  if(!remove&&!$('eroomName').value.trim())return $('roomIssue').textContent='Enter a room name.'
  if($('confirmRoom')&&!$('confirmRoom').reportValidity())return
  if(modify&&!draftRoom.length)return $('roomIssue').textContent='Add at least one question.'
  busy=true;$('roomSave').disabled=true
  try{
   const payload={code:c,rev:x.rev}
   if(remove)Object.assign(payload,{confirm:c,phase:x.phase,i:x.i,count})
   else if(modify)Object.assign(payload,readSettings('e'),{qs:draftRoom,url:x.link.split('?')[0]})
   else payload.roomName=$('eroomName').value.trim()
   const out=await api(remove?'deleteRoom':copy?'create':modify?'editRoom':'renameRoom',payload)
   roomModal.close()
   if(copy)return room(out.code)
   if(code){if(remove)return home();cache='';await refresh()}
   else{
    config.rooms=config.rooms.filter(v=>v.code!==c||!remove).map(v=>v.code===c?out.room:v)
    $('roomSearch').value='';listRooms()
   }
  }catch(e){$('roomIssue').textContent=e.message}finally{busy=false;$('roomSave').disabled=false}
 }
 }catch(e){error(e)}finally{busy=false}
}

const types={single:'Single choice',multi:'Select all',short:'Short answer'}
function error(e){$('error').textContent=e.message||e}
window.onunhandledrejection=e=>error(e.reason)
async function api(op,data={}){
 if(isDemo)return window.demoLive({op,code,id,...data})
 if(!API_BASE)throw Error('Set the Worker address in config.js before using live rooms.');let resp=await fetch(API_BASE+'/api',{method:'POST',body:JSON.stringify({op,code,id,host,screen,session:host||screen?undefined:sessionStorage.spinSession,bind:host||screen?undefined:sessionStorage.spinBind,...data})})
 if(!resp.headers.get('content-type')?.includes('json')&&resp.ok)throw Error('Connect the classroom server in config.js.')
 let v;try{v=await resp.json()}catch{throw Error('Classroom server unavailable. Start server.mjs or check config.js.')}
 if(v.error)throw Error(v.error)
 return v
}
function qr(link){const q=qrcode(0,'M');q.addData(link);q.make();return '<div id=qr>'+q.createSvgTag(6,24)+'</div>'}
function landing(){
 app.innerHTML='<section class=quiz id=join><h1>Join a quiz</h1><p>Enter the room code on the classroom screen.</p><form id=enter><input required aria-label="Room code" placeholder="6-digit code" inputmode=numeric pattern="[0-9]{6}"><button class=primary>Join room</button></form><footer><a href="?instructor">Instructor sign in</a></footer><a href="practice.html">Try the offline practice quiz</a></section>'
 $('enter').onsubmit=e=>{e.preventDefault();location.search='?join='+e.target.elements[0].value}
}
async function join(){
 try{let a=await api('join');id=a.id;refresh()}catch(e){error(e);app.innerHTML='<a href="./?join='+encodeURIComponent(code)+'">Return to sign in</a>';if(e.message.includes('Sign in again'))sessionStorage.removeItem('spinSession')}
}
let bankVersion=0,legacy=[],templates=[],syncing=false
const refOf=q=>({qid:q.qid,rev:q.rev})
function legacyRows(){
 try{let rows=JSON.parse(localStorage.getItem('spinLiveQuestions')||'[]');return Array.isArray(rows)?rows.filter(q=>q&&typeof q.title==='string'):[]}catch{return []}
}
function fingerprint(q){
 return JSON.stringify([q.type,q.title.trim(),q.section?.trim()||'Other questions',q.points,q.options,q.key,q.why,!!q.tensor])
}
function candidates(){
 const seen=new Set([...templates,...questions].map(fingerprint))
 return legacy.filter(q=>{const k=fingerprint(q);if(seen.has(k))return false;seen.add(k);return true})
}
function showLegacy(){
 const count=candidates().length
 $('legacy').innerHTML=count?'<div class=notice>'+count+' different question'+(count===1?'':'s')+' on this device. '+btn('Review import','reviewImport()','link')+'</div>':''
}
function reviewImport(){
 const rows=candidates()
 modal.innerHTML='<form id=importForm><h2>Import from this browser</h2><p>Selected questions will be added as new shared copies. Existing questions will stay unchanged.</p>'+rows.map((q,i)=>'<label class="row line"><input type=checkbox name=legacy value='+i+'><span class=question><small>'+E(q.section)+' · '+E(q.points)+' pts</small><br>'+E(q.title)+'</span></label>').join('')+'<p role=alert id=issue></p><div class=spread><button type=button onclick="modal.close()">Cancel</button><button class=primary>Import selected</button></div></form>'
 modal.showModal()
 $('importForm').onsubmit=async e=>{
 e.preventDefault();if(busy)return
 const items=[...modal.querySelectorAll('input:checked')].map(x=>rows[+x.value])
 if(!items.length){$('issue').textContent='Choose at least one question.';return}
 busy=true
 try{const v=await api('bankImport',{items});applyBank(v);modal.close();$('sync').textContent=v.saved.length+' added to the shared bank'}
 catch(e){$('issue').textContent=e.message}finally{busy=false}
 }
}
function applyBank(v,expand){
 if(v.version<bankVersion)return
 if(v.questions){
 const old=new Map(questions.map(q=>[q.qid,q]))
 const changed=v.questions.filter(q=>old.has(q.qid)&&q.rev!==old.get(q.qid).rev&&!old.get(q.qid).off&&!v.saved?.includes(q.qid))
 questions=v.questions.map(q=>({...q,off:old.has(q.qid)?!!old.get(q.qid).off:!!q.duplicate||!v.saved?.includes(q.qid)}))
 const remaining=new Set(questions.map(q=>q.qid))
 const removed=[...old.values()].filter(q=>!q.off&&!remaining.has(q.qid)&&!v.removed?.includes(q.qid))
 if(removed.length)$('review').textContent='Removed by another staff member. Check your selection before starting.'
 bankVersion=v.version;renderBank(expand);showLegacy()
 if(changed.length)$('review').textContent='Updated by another staff member. Review before starting: '+changed.map(q=>q.title).join(' · ')
 }
 $('sync').textContent=isDemo?'Demo · Saved in this tab':'Shared · Up to date'
}
async function refreshBank(manual=false){
 if(!bankVersion||syncing||busy||(!manual&&(document.hidden||modal.open)))return
 syncing=true
 try{let v=await api('bankRead',{version:bankVersion})
 if(!modal.open&&!busy)applyBank(v)
 }catch(e){$('sync').textContent='Sync paused · '+e.message}
 finally{syncing=false}
}
async function openLatest(qid){
 if(!confirm('Discard your unsaved changes and load the shared version?'))return
 try{applyBank(await api('bankRead'));modal.close();const index=questions.findIndex(x=>x.qid===qid);if(index<0){$('review').textContent='That question was deleted.';return}edit(index)}
 catch(e){$('issue').textContent=e.message}
}
async function setup(){
 legacy=isDemo?[]:legacyRows()
 config=await api('setup',{legacy:!!legacy.length});questions=config.questions;bankVersion=config.version
 if(!bankVersion)throw Error('Shared bank unavailable. Reload the page.')
 templates=config.templates||[]
 legacy=legacy.map(q=>({...q,section:q.section||templates.find(t=>t.title===q.title)?.section||'Other questions'}))
 liveDashboard()
 renderBank();showLegacy()
 setInterval(()=>refreshBank(),30000)
 window.addEventListener('focus',()=>refreshBank())
 document.addEventListener('visibilitychange',()=>refreshBank())
}
function selectAll(){let clear=questions.every(q=>!q.off);questions.forEach(q=>q.off=clear);renderBank()}
function topicMap(){
 let groups=new Map()
 questions.forEach((q,i)=>{const name=q.section||'Other questions';if(!groups.has(name))groups.set(name,[]);groups.get(name).push(i)})
 return [...groups]
}
function chooseSection(n){
 const ids=topicMap()[n][1],clear=ids.every(i=>!questions[i].off)
 ids.forEach(i=>questions[i].off=clear);renderBank()
}
function renderBank(expand){

 const a=questions.filter(q=>!q.off)
 const create=document.querySelector('.settings button.primary');if(create)create.disabled=!a.length
 if($('selection'))$('selection').textContent=a.length+' selected · '+a.reduce((n,q)=>n+q.points,0)+' pts'
 $('summary').textContent=a.length+' of '+questions.length+' selected · '+a.reduce((s,q)=>s+q.points,0)+' pts'
 let before=[...$('list').querySelectorAll('details')],open=new Set(before.filter(d=>d.open).map(d=>d.dataset.name))
 if(expand)open.add(expand)
 $('list').innerHTML=topicMap().map(([name,ids],n)=>{
 const count=ids.filter(i=>!questions[i].off).length
 return '<details class=topic data-name="'+E(name)+'" '+(open.has(name)||!before.length&&!n?'open':'')+'><summary>'+E(name)+' <small>'+count+' / '+ids.length+'</small></summary>'+
 '<div class="between sectionTools"><small>'+ids.reduce((s,i)=>s+(questions[i].off?0:questions[i].points),0)+' pts selected</small><div class="row bankTools">'+btn(count===ids.length?'Clear section':'Select section','chooseSection('+n+')','link')+
 btn('Rename',"bankDialog('renameSection',"+n+")",'link')+btn('Delete section',"bankDialog('deleteSection',"+n+")",'link danger')+'</div></div>'+
 ids.map(questionRow).join('')+'</details>'
 }).join('')||'<p class=box>Your bank is empty. Choose <b>+ Add question</b> and enter a section name to get started.</p>'
}
function bankDialog(action,index){
 if(busy||modal.open)return
 const isSection=action.endsWith('Section'),duplicate=action==='duplicateQuestion'
 const [section,ids]=isSection?topicMap()[index]:[questions[index].section,[index]]
 const q=questions[ids[0]],count=ids.length,version=bankVersion
 const amount=count+' question'+(count===1?'':'s')
 const title={renameSection:'Rename section',deleteSection:'Delete section',moveQuestion:'Move question',duplicateQuestion:'Duplicate question',deleteQuestion:'Delete question'}[action]
 const names=topicMap().map(([name])=>name).filter(name=>!isSection||name!==section)
 const options=names.map((name,i)=>'<option value="'+i+'" '+(name===section?'selected':'')+'>'+E(name)+'</option>').join('')
 const destination='<label class=field>Destination section<select id=bankDestination>'+options+'<option value=new>+ New section</option></select></label>'+
  '<label class=field id=newSectionLabel>New section name<input id=newSection maxlength=70 placeholder="Section name"></label>'
 const unaffected='<p class=muted>Existing live rooms, make-ups and grades stay unchanged.</p>'
 let body=''
 if(action==='renameSection')body='<label class=field>Section name<input id=sectionName maxlength=70 required value="'+E(section)+'"></label><p>'+amount+' will move under this name.</p>'
 if(action==='deleteSection')body='<label class=field>What happens to the questions?<select id=sectionPolicy><option value=keep>Keep and move all questions</option><option value=remove>Delete all questions in this section</option></select></label>'+
  '<div id=keepQuestions>'+destination+'</div><div id=dropQuestions hidden><p class=warning>This will permanently delete '+amount+' from the bank.</p><label class=field>Type <b>'+E(section)+'</b> to confirm<input autocomplete=off id=confirmSection></label></div>'+unaffected
 if(action==='deleteQuestion')body='<p class=warning>This permanently removes this question from the bank.</p>'+unaffected
 if(duplicate||action==='moveQuestion')body=destination+'<label class=field>Position<select id=bankPosition></select></label><p class=muted id=bankNote></p>'
 modal.innerHTML='<form id=bankChange><h2>'+title+'</h2><div class=bankSubject><b>'+E(section)+'</b><div>'+(isSection?amount:E(q.title))+'</div></div>'+body+'<p id=issue role=alert></p><div class=between><button type=button onclick="modal.close()">Cancel</button><button id=confirmChange class=primary>'+title+'</button></div></form>'
 const form=$('bankChange'),save=$('confirmChange')
 const deleting=()=>action==='deleteSection'&&$('sectionPolicy').value==='remove'
 const target=()=>$('bankDestination').value==='new'?$('newSection').value.trim():names[+$('bankDestination').value]
 function update(){
  const drop=deleting()
  if(action==='deleteSection'){
   $('keepQuestions').hidden=drop;$('dropQuestions').hidden=!drop
   save.textContent=drop?'Delete section and questions':'Move and delete section'
  }
  save.className=drop||action==='deleteQuestion'?'destructive':'primary'
  if(!$('bankDestination'))return
  const create=$('bankDestination').value==='new'
  $('newSectionLabel').hidden=!create
  $('newSection').required=create&&!drop
  if(!$('bankPosition'))return
  const group=questions.filter(x=>x.section===target()&&(duplicate||x.qid!==q.qid))
  const original=questions.filter(x=>x.section===section)
  const position=target()===section?original.indexOf(q)+(duplicate?1:0):group.length
  $('bankPosition').innerHTML=[...group,null].map((x,i)=>'<option value='+i+' '+(i===position?'selected':'')+'>'+(i+1)+' · '+(x?'Before '+E(x.title.slice(0,55)):'End of section')+'</option>').join('')
  $('bankNote').textContent=duplicate?'The new copy is independent and starts unchecked. Edit it to change the prompt, points or answers.':original.length===1?'Moving the only question to another section also removes the empty section.':'Choose a position within this section or move to a different section.'
 }
 if($('bankDestination'))$('bankDestination').onchange=update
 if($('sectionPolicy'))$('sectionPolicy').onchange=update
 update();modal.showModal()
 if(action==='renameSection')$('sectionName').select()
 form.onsubmit=async e=>{
  e.preventDefault();if(busy)return
  const args={version,action,...(isSection?{section,count}:refOf(q))}
  if(action==='renameSection')args.to=$('sectionName').value.trim()
  if(deleting())args.confirm=$('confirmSection').value
  else if($('bankDestination')){
   args.to=target()
   if($('bankDestination').value==='new'&&[...names,section].includes(args.to)){
    $('issue').textContent='This section already exists. Select it from the list instead.';return
   }
   if(action==='deleteSection')args.action='transferSection'
   else args.position=+$('bankPosition').value
  }
  busy=true;save.disabled=true
  try{
   const v=await api('bankManage',args)
   modal.close()
   applyBank(v,args.to)
   $('review').textContent=''
   const note={renameSection:'Section renamed',transferSection:'Section removed · Questions moved',deleteSection:'Section and questions deleted',deleteQuestion:'Question deleted',duplicateQuestion:'Question duplicated · Copy unchecked',moveQuestion:'Question moved'}
   $('sync').textContent=note[args.action]
   const row=v.saved.length&&document.querySelector('[data-qid="'+v.saved[0]+'"]')
   if(row){
    row.classList.add('justSaved')
    row.scrollIntoView?.({block:'nearest'})
    setTimeout(()=>row.classList.remove('justSaved'),2400)
   }
  }catch(e){$('issue').textContent=e.message}finally{busy=false;save.disabled=false}
 }
}
function questionRow(i){
 const q=questions[i]
 return '<div class="bankRow" data-qid="'+E(q.qid)+'"><input type=checkbox aria-label="Include question '+(i+1)+'" '+(q.off?'':'checked')+' onchange="questions['+i+'].off=!this.checked;renderBank()"><div class=question><b>'+types[q.type]+' · '+q.points+' pts</b>'+(q.duplicate?' <span class=tag>Copy</span>':'')+'<div>'+E(q.title)+'</div>'+
 (q.updated?'<small>Edited by '+(q.editor==='ta'?'TA':'instructor')+' · '+E(new Date(q.updated).toLocaleString())+'</small>':'')+
 '<div class="bankTools row">'+btn('Edit','edit('+i+')','link')+btn('Move',"bankDialog('moveQuestion',"+i+")",'link')+btn('Duplicate',"bankDialog('duplicateQuestion',"+i+")",'link')+btn('Delete',"bankDialog('deleteQuestion',"+i+")",'link danger')+'</div></div></div>'
}
function edit(i,local=false){
 let q=(local?draftRoom:questions)[i]||{title:'',points:2,type:'short',options:[],key:[],why:''}
 modal.innerHTML='<form id=edit><h2>Question editor</h2><label class=field>Section<input id=topicName list=topics maxlength=70 placeholder="Choose a section or type a new one" value="'+E(q.section)+'"><datalist id=topics>'+topicMap().map(([t])=>'<option value="'+E(t)+'"></option>').join('')+'</datalist></label><select id=type>'+Object.entries(types).map(([k,v])=>'<option value='+k+' '+(q.type==k?'selected':'')+'>'+v+'</option>').join('')+'</select><label class=field>Prompt<textarea id=title required>'+E(q.title)+'</textarea></label>'+field('Points','points',q.points,'number')+'<div id=choices><label class=field>Choices in A–H order, one per line<textarea id=options>'+E(q.options.join('\n'))+'</textarea></label>'+field('Correct letters, e.g. BCD','letters',q.type==='short'?'':q.key.map(j=>L[j]).join(''))+'</div><div id=written><label class=field>Accepted answers, one per line. Leave blank for manual grading.<textarea id=keys>'+E(q.type==='short'?q.key.join('\n'):'')+'</textarea></label>'+toggle('tensor','Accept ab × cd and equivalent factor order',q.tensor||false)+'</div><label class=field>Staff grading guide<textarea id=why>'+E(q.why)+'</textarea></label><p id=issue role=alert></p><div class=spread><button type=button onclick="modal.close()">Cancel</button><button class=primary id=saveShared>Save to shared bank</button></div></form>'
 if(local){
  modal.querySelector('h2').textContent='Edit room question'
  $('saveShared').textContent='Apply to this room'
 }else if(isDemo)$('saveShared').textContent='Save to sample bank'
 function change(){$('choices').hidden=$('type').value==='short';$('written').hidden=!$('choices').hidden}
 $('type').onchange=change;change();modal.showModal()
 let copy=false
 $('edit').onsubmit=async e=>{e.preventDefault();if(busy)return;const lines=k=>$(k).value.split('\n').map(x=>x.trim()).filter(Boolean),type=$('type').value,short=type==='short',options=short?[]:lines('options'),key=short?lines('keys'):[...new Set($('letters').value.toUpperCase().replace(/[ ,]/g,''))].map(x=>L.indexOf(x)).sort(),points=+$('points').value
 if(!Number.isInteger(points)||points<1||points>100||!$('title').value.trim()||!short&&(options.length<2||options.length>8||!key.length||key.some(x=>x<0||x>=options.length)||type==='single'&&key.length!==1))return alert('Check prompt, points (1–100), choices and correct letters.')
 const section=$('topicName').value.trim()||'Other questions'
 const question={section,title:$('title').value,type,options,key,points,tensor:short&&$('tensor').checked,why:$('why').value}
 if(local){draftRoom[i]=question;modal.close();renderDraft();return}
 busy=true;$('saveShared').disabled=true
 try{
 const v=await api('bankSave',{question,...(copy?{}:refOf(q))})
 applyBank(v,section);modal.close();$('sync').textContent=isDemo?'Saved in this tab':'Saved to the shared bank'
 }catch(e){
 $('issue').textContent=e.message
 if(e.message.includes('changed on another device')){
 const latest=document.createElement('button');latest.type='button';latest.textContent='Load latest';latest.onclick=()=>openLatest(q.qid)
 $('issue').append(' ',latest);copy=true;$('saveShared').textContent='Save as new question'
 }
 }finally{busy=false;$('saveShared').disabled=false}
 }
}
async function createRoom(){
 if(questions.every(q=>q.off))return error('Select at least one question.')
 if(busy)return
 busy=true
 try{const a=await api('create',{refs:questions.filter(q=>!q.off).map(refOf),url:config.urls[0],...readSettings()});room(a.code)}finally{busy=false}
}
function room(c){location.href=page+'?instructor&room='+c}
function home(){location.href=page+'?instructor'}
function lobby(){
 if(isDemo)return '<section id=join><span class="tag yellow">Demo lobby</span><h2>'+E(r.roomName)+'</h2><div class=big>'+r.code+'</div><p>Start the quiz to simulate three student responses. No real students can join this room.</p></section>'
 return '<section id=join><h2>'+E(r.roomName||'Scan to join')+'</h2><p>Scan to join</p>'+qr(r.link)+'<div class=big>'+r.code+'</div><a target=_blank href="'+E(r.link)+'">'+E(r.link)+'</a></section>'
}
function question(q){return '<h2 class=prompt>'+E(q.title)+'</h2>'+q.options.map((v,i)=>'<div class=choice><span class=letter>'+L[i]+'</span>'+E(v)+'</div>').join('')}
function meta(){return '<div class=spread><b>Question '+(r.i+1)+' / '+r.n+'</b><b id=clock></b></div>'}
function tick(){if(!$('clock'))return;let t=Math.max(0,Math.ceil((r.until-Date.now()-offset)/1000));$('clock').textContent=r.phase!=='open'?'Closed':!r.until?'Open':Math.floor(t/60)+':'+String(t%60).padStart(2,'0')}
function display(){
 app.innerHTML=r.phase==='lobby'?lobby():r.question?'<section class=stage>'+meta()+'<p>'+types[r.question.type]+' · '+r.question.points+' pts</p>'+question(r.question)+'</section>':'<section id=join><h1>Quiz complete</h1>Thank you for participating.</section>'
}
function students(){return Object.entries(r.students)}
function pending(){return students().reduce((s,[,x])=>s+Object.values(x.answers).filter(a=>a.score===null).length,0)}
function points(x){return Object.values(x.answers).reduce((n,a)=>n+(a.score||0),0)}
function stats(i){let q=r.qs[i],a=students().map(([,x])=>x.answers[i]).filter(Boolean)
 if(!q.options.length)return '<p id=writtenStats>'+a.length+' written responses · '+a.filter(x=>x.score===null).length+' pending</p>'
 let groups={};for(let x of a){let k=x.choices.map(j=>L[j]).join('');groups[k]=(groups[k]||0)+1}
 return q.options.map((v,j)=>{let n=a.filter(x=>x.choices.includes(j)).length,p=a.length?Math.round(100*n/a.length):0;return '<div class=spread><b>'+L[j]+(q.key.includes(j)?' ✓':'')+'</b><span class=question>'+E(v)+'</span><b>'+n+' ('+p+'%)</b></div><div class=bars><div style="width:'+p+'%"></div></div>'}).join('')+'<small>Share of submitted responses · Combinations: '+Object.entries(groups).map(([k,n])=>k+' × '+n).join(', ')+'</small>'}
function hostView(){
 let end=['ended','released'].includes(r.phase),a=students(),open=r.phase==='open',l=r.phase==='lobby',q=r.qs[r.i]
 setRole(r.role)
 const projector=isDemo?btn('Preview projector','previewProjector()'):'<a target=_blank rel=noopener href="?room='+code+'#screen='+r.screen+'">Open projector</a>'
 app.innerHTML='<div class="between roomHeading"><div><h1>'+E(r.roomName)+'</h1><small>#'+code+' · '+(r.mode==='phone'?'Phone':'Projector')+' · '+phaseLabel[r.phase]+' · '+r.n+' question'+(r.n===1?'':'s')+'</small></div>'+btn('All rooms','home()')+'</div><div class="between hostTools">'+roomActions(r,false)+(end?btn('Export CSV','csv(this)'):projector)+'</div>'+(end?grading():'<div class=columns><div>'+(l?lobby():'<section>'+meta()+question(q)+'</section>')+'</div><div><section><h2>'+a.length+' joined</h2>'+(!l?'<p>'+a.filter(([,x])=>x.answers[r.i]).length+' submitted</p>':'')+btn(l?'Start quiz':open?'Close responses':r.i===r.n-1?'End & grade':'Next question',"control('"+(open?'close':!l&&r.i===r.n-1?'end':'next')+"')",'primary')+'<div>'+a.map(([,x])=>'<div class="spread line">'+E(x.name)+'<small>'+(x.answers[r.i]?'Submitted':l?'Joined':'—')+'</small></div>').join('')+'</div></section>'+(!l&&!open?'<section><h2>Response breakdown</h2>'+stats(r.i)+'</section>':'')+'</div></div>')
}
function previewProjector(){
 modal.innerHTML='<div class=between><h2>Projector preview</h2><button onclick="modal.close()">Close</button></div>'+(r.phase==='lobby'?lobby():'<section class=stage>'+question(r.qs[r.i])+'</section>')
 modal.showModal()
}
async function control(action){if(busy)return;if(action==='release'&&!confirm('Release scores, prompts and comments to the participants? Grades will be locked.'))return;busy=true;try{await api('control',{action,phase:r.phase,i:r.i,rev:r.rev});cache='';await refresh()}finally{busy=false}}
function grading(){
 let q=r.qs[gi],released=r.phase==='released'
 return '<section><div class=spread><h1>Gradebook</h1>'+(released?'<b>Grades released</b>':pending()?'<span class=pill>'+pending()+' pending</span>':btn('Release grades',"control('release')",'primary'))+'</div><p>'+students().length+' participants · '+r.total+' points · Missing submissions count as zero.</p><select style="width:100%" onchange="gi=+this.value;hostView()">'+r.qs.map((v,i)=>'<option value='+i+' '+(i===gi?'selected':'')+'>Q'+(i+1)+' · '+E(v.title)+'</option>').join('')+'</select><h2 class=prompt>'+E(q.title)+'</h2><p>'+E(q.why)+'</p>'+stats(gi)+(released?'':batchPanel())+'</section>'+students().sort(([,a],[,b])=>Number(b.answers[gi]?.score===null)-Number(a.answers[gi]?.score===null)).map(([k,x])=>{let a=x.answers[gi];return '<section><div class=spread><h2>'+E(x.name)+'</h2><small>Current total '+points(x)+' / '+r.total+' · '+x.events.length+' page interruptions</small></div>'+(x.events.length?'<details><summary>Interruption log</summary>'+x.events.map(e=>'Q'+(e.i+1)+' · '+new Date(e.time).toLocaleTimeString()).join('<br>')+'</details>':'')+(!a?'No response': '<div class=response>'+E(a.value)+'</div><b>'+(a.score===null?'Pending review':a.reviewed?'Reviewed':a.match?'Accepted match':'Auto-graded')+'</b>'+(released?' · '+a.score+' / '+q.points+' '+E(a.comment):'<div class=row><input style="width:90px" aria-label="Score" id=s'+k+' type=number min=0 max='+q.points+' step=any value="'+E(a.score)+'"> / '+q.points+'<input style="flex:1" id=c'+k+' placeholder="Feedback" maxlength=1000 value="'+E(a.comment)+'">'+btn('Save grade',"grade('"+k+"')",'primary')+'</div>'))+'</section>'}).join('')
}
async function grade(k){let v=$('s'+k).value;if(!v)return error('Enter a score');let a={id:k,i:gi,score:+v,comment:$('c'+k).value};await api('grade',a);$('error').textContent='';Object.assign(r.students[k].answers[gi],{score:a.score,comment:a.comment,reviewed:true});let box=$('s'+k).closest('section');box.querySelector('b').textContent='Saved';box.querySelector('small').textContent='Current total '+points(r.students[k])+' / '+r.total+' · '+r.students[k].events.length+' page interruptions';if($('writtenStats'))$('writtenStats').outerHTML=stats(gi);let badge=app.querySelector('section .pill');if(badge){if(!pending())badge.outerHTML=btn('Release grades',"control('release')",'primary');else badge.textContent=pending()+' pending'}}
async function csv(button){
 if(button.disabled)return
 button.disabled=true
 button.textContent='Preparing CSV…'
 error('')
 try{
  // Refresh both snapshots because staff can correct an ID after a quiz ends.
  const [room,{roster}]=await Promise.all([api('state'),isDemo?window.demoCall({op:'desk'},true):api('desk')])
  const names=new Map(roster.map(s=>[s.id,s.name]))
  const rows=[['Student ID','Name','Question','Response','Score','Max','Feedback','Total','Pending','Interruptions']]
  for(const x of Object.values(room.students)){
   const studentId=x.uid||x.name
   const name=names.get(studentId)
   if(!name)throw Error('Could not match student '+studentId+' to the roster. Refresh the room and check the student ID before exporting.')
   const total=points(x),remaining=Object.values(x.answers).filter(a=>a.score===null).length
   room.qs.forEach((q,i)=>{
    const a=x.answers[i]
    rows.push([studentId,name,q.title,a?.value||'',a?a.score??'Pending':0,q.points,a?.comment||'',total,remaining,x.events.length])
   })
  }
  const cell=x=>'"'+String(x).replace(/^(\s*[=+@-])/,"'$1").replaceAll('"','""')+'"'
  const text=rows.map(row=>row.map(cell).join(',')).join('\r\n')
  const el=document.createElement('a')
  el.download='Spin-'+code+'.csv'
  el.href=URL.createObjectURL(new Blob(['\uFEFF'+text],{type:'text/csv;charset=utf-8'}))
  el.click()
  setTimeout(()=>URL.revokeObjectURL(el.href),2000)
 }catch(e){error(e)}
 finally{button.disabled=false;button.textContent='Export CSV'}
}
function student(){
 let q=r.question;chosen=[];app.className=r.guard?'guard':''
 $('role').innerHTML=E(r.name)+' · #'+E(code)+' <a href="./">My quizzes</a> '+btn('Sign out','studentExit()','link')
 app.innerHTML='<section class=quiz>'+(r.grades?'<h1>'+r.grades.reduce((n,a)=>n+(a.score||0),0)+' / '+r.total+'</h1>'+r.grades.map(a=>'<div class=line><b>'+E(a.title)+'</b><p>'+E(a.value||'No response')+'</p><strong>'+Number(a.score||0)+' / '+a.points+'</strong> '+E(a.comment)+'</div>').join(''):!q?'<h2>'+(r.phase==='lobby'?'You’re in!':'Quiz submitted')+'</h2>'+(r.phase==='lobby'?E(r.roomName)+' · Waiting for your instructor to start.':'Your grades will appear here when released.') :meta()+(r.submitted||r.phase==='closed'?'<h2>'+(r.submitted?'Answer saved':'Responses closed')+'</h2>Wait for the instructor to continue.':'<p>'+types[q.type]+' · '+q.points+' pts</p><h2 class=prompt>'+E(q.title||'Look at the classroom screen')+'</h2>'+(q.type==='short'?'<textarea aria-label="Your answer" id=written placeholder="Type your answer" maxlength=1500></textarea>':'<div class="'+(q.options?'':'row')+'">'+Array.from({length:q.count},(_,i)=>'<button id=o'+i+' onclick="choose('+i+')" aria-pressed=false class="'+(q.options?'choice':'key')+'"><span class=letter>'+L[i]+'</span>'+E(q.options?.[i])+'</button>').join('')+'</div>')+'<p class=muted>Once submitted, your answer is final.</p>'+btn('Submit answer','send()','primary')))+'</section>'
}
function choose(i){let q=r.question;chosen=q.type==='single'?[i]:chosen.includes(i)?chosen.filter(j=>i!==j):[...chosen,i];for(let k=0;k<q.count;k++){let b=$('o'+k);b.classList.toggle('on',chosen.includes(k));b.setAttribute('aria-pressed',chosen.includes(k))}}
async function send(){if(busy)return;let value=$('written')?$('written').value.trim():chosen;if(!value.length)return error('Enter or choose an answer.');busy=true;try{await api('answer',{value,i:r.i});await refresh()}finally{busy=false}}
let missing=false
async function refresh(){
 if(polling||missing)return;polling=true
 try{let state=await api('state');offset=state.now-Date.now();delete state.now;let key=JSON.stringify(state);if(key!==cache){cache=key;r=state;$('error').textContent='';if(host)hostView();else if(screen)display();else student();tick()}else if($('error').textContent.startsWith('Reconnecting'))error('')}
 catch(e){if(e.message==='Room not found'){missing=true;app.innerHTML='<section><h2>Room unavailable</h2><p>This room was removed or the code is incorrect.</p>'+(host?btn('All rooms','home()'):'<a href="./">Back to sign-in</a>')+'</section>'}else if(!host&&!screen&&e.message==='Sign in again.'){sessionStorage.removeItem('spinSession');sessionStorage.removeItem('spinBind');location.replace('./?join='+encodeURIComponent(code))}else if(host&&e.message==='Sign in again.'){sessionStorage.removeItem('spinInstructor');login()}else error('Reconnecting · '+e.message)}finally{polling=false}
}
async function studentExit(){
 if(!confirm('Sign out of this browser? You will need a new code to sign in again.'))return
 await api('studentOut')
 for(const k of Object.keys(sessionStorage))if(k.startsWith('draft-')||k==='spinSession'||k==='spinBind')sessionStorage.removeItem(k)
 location.replace('./')
}
function login(){location.replace('./?instructor&live'+(code?'&room='+encodeURIComponent(code):''))}
async function exitStaff(){try{await api('staffOut')}finally{sessionStorage.removeItem('spinInstructor');location.replace('./')}}
if(isDemo)host='demo'
if(host)mountStaff()
if(!host&&!screen&&query.has('join')&&location.origin!==API_BASE&&!sessionStorage.spinSession)location.replace(API_BASE+'/student/?join='+encodeURIComponent(code));else if(query.has('instructor')&&!host)login();else if(!code){if(host)setup().catch(e=>{if(!isDemo&&/sign-in required|instructor key/i.test(e.message)){sessionStorage.removeItem('spinInstructor');host='';login()}else error(e)});else landing()}else{
 if(!host&&!screen&&!id)join();else refresh()
 const pollStart=Date.now()
 function pollRoom(){
 if(missing||r?.phase==='released'||(host&&r?.phase==='ended'))return
 const delay=r?.phase==='ended'?60000:host||screen?4000:r?.seconds&&r.seconds<=60&&Date.now()-pollStart<1800000?4000:8000
 setTimeout(()=>{if(!document.hidden&&(host||screen||id))refresh();pollRoom()},delay)
 }
 document.addEventListener('visibilitychange',()=>{if(!document.hidden&&(host||screen)&&r?.phase!=='released'&&!(host&&r?.phase==='ended'))refresh()})
 pollRoom()
 setInterval(tick,300)
}
for(let k of ['copy','contextmenu','dragstart'])app.addEventListener(k,e=>{if(r?.guard&&!host&&!screen&&e.target.tagName!=='TEXTAREA')e.preventDefault()})
document.addEventListener('visibilitychange',()=>{if(host||screen||!id)return;document.body.classList.toggle('hidden',!!(document.hidden&&r?.guard));if(document.hidden&&r?.log&&r.phase==='open')api('away').catch(()=>{});if(!document.hidden)refresh()})

let matches=[]
function batchPanel(){
 if(r.qs[gi].type!=='short')return ''
 const map=new Map()
 for(let [,x] of students()){let a=x.answers[gi];if(a?.score===null)map.set(a.value,(map.get(a.value)||0)+1)}
 matches=[...map].filter(([,n])=>n>1)
 return matches.map(([v,n],i)=>'<div class=notice><b>'+n+' identical pending answers</b><p class=response>'+E(v)+'</p><div class=row><input type=number placeholder=Points id=pts'+i+' style="width:100px"><input placeholder=Feedback id=note'+i+'>'+btn('Grade group','batch('+i+')','primary')+'</div></div>').join('')
}
async function batch(i){
 let [value,count]=matches[i],score=$('pts'+i).value
 if(!score||!confirm('Apply '+score+' points to '+count+' submissions?'))return
 await api('batch',{i:gi,value,count,score:+score,comment:$('note'+i).value});cache='';await refresh()
}

if(!isDemo&&location.origin===API_BASE)window.addEventListener('pageshow',e=>{if(e.persisted)location.reload()})