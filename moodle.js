// Keep the assignment's own participant identifiers and localized headings.
function sheetRows(text,sep){
 const rows=[]
 let row=[],cell='',quoted=false,closed=false
 for(let i=0;i<=text.length;i++){
  const c=text[i]??'\n'
  if(quoted){
   if(c!=='"')cell+=c
   else if(text[i+1]==='"'){cell+='"';i++}
   else{quoted=false;closed=true}
  }else if(c===sep||c==='\n'||c==='\r'){
   row.push(cell);cell='';closed=false
   if(c!==sep){
    if(row.some(s=>s.trim()))rows.push(row)
    if(c==='\r'&&text[i+1]==='\n')i++
    row=[]
   }
  }else if(c==='"'&&!cell&&!closed)quoted=true
  else if(closed||c==='"')throw Error('Invalid quoting in the worksheet.')
  else cell+=c
 }
 if(quoted||rows.length<2||rows.some(r=>r.length!==rows[0].length))throw Error('Incomplete worksheet.')
 return rows
}
function readWorksheet(input,roster){
 const text=input.replace(/^\uFEFF/,'')
 if(text.includes('\uFFFD')||text.includes('\0'))throw Error('Download the original UTF-8 worksheet from Moodle.')
 let rows
 for(const sep of [',',';','\t']){
  try{const result=sheetRows(text,sep);if(result[0].length>=5){rows=result;break}}catch{}
 }
 if(!rows)throw Error('Choose an unedited Moodle grading worksheet CSV with student rows.')
 const header=rows.shift()
 const names=header.map(v=>v.toLowerCase().replace(/[\s_()（）-]/g,''))
 function col(...labels){
  const cols=names.map((name,i)=>labels.includes(name)?i:-1).filter(i=>i>=0)
  if(cols.length>1)throw Error('Duplicate columns. Download a fresh worksheet.')
  return cols[0]??-1
 }
 const participant=col('identifier','識別碼','識別號','标识符','标识码')
 const feedback=col('feedbackcomments','評語回饋','回饋評語','回饋評論','回饋意見','反馈评语','反馈评论')
 const grade=col('grade','成績','得分','成绩','分數')
 const modified=col('lastmodifiedgrade','最後修改的得分','最後修改成績','最後修改的成績','最后修改成绩','最后修改时间成绩')
 const mail=col('email','emailaddress','電子郵件信箱','電子郵件地址','電子郵件','邮箱','电子邮件地址')
 let sid=col('idnumber','studentid','studentnumber','學號','編號','id號碼','学号')
 if(sid<0)sid=col('username','帳號','使用者名稱','用户名')
 if([participant,feedback,grade,modified].some(i=>i<0))throw Error('Use Download grading worksheet in a Moodle assignment with Feedback comments enabled. Use English or Traditional Chinese for download and upload.')
 if(mail<0&&sid<0)throw Error('This worksheet needs email addresses or student IDs. Turn off anonymous marking and check Moodle’s visible user fields.')
 const byEmail=new Map(roster.map(s=>[s.email.toLowerCase(),s])),byId=new Map(roster.map(s=>[s.id,s]))
 const seen=new Set(),ids=new Set(),matches=[],skips=[]
 for(const [i,row] of rows.entries()){
  const label=row[participant],num=label.match(/^(?:Participant |參與者\s*|参与者\s*)([1-9]\d*)$/)?.[1]
  if(!num||seen.has(num))throw Error('Missing or duplicate Moodle participant identifier at row '+(i+2)+'. Use the original assignment export.')
  seen.add(num)
  if(row[grade].trim())throw Error('This worksheet contains grades. Create a separate, ungraded assignment for activation.')
  const email=row[mail]?.trim().toLowerCase(),id=row[sid]?.trim()
  const student=email?byEmail.get(email):byId.get(id)
  if(!student){skips.push(label+' · No roster match');continue}
  if(id&&id!==student.id){skips.push(label+' · ID and email disagree');continue}
  if(ids.has(student.id))throw Error('Duplicate match for '+student.id+'. Check your roster before continuing.')
  ids.add(student.id)
  const prior=row[feedback].trim()
  if(prior&&!prior.startsWith('Spin activation code ')){skips.push(label+' · Existing feedback');continue}
  matches.push({row,student,label,prior:!!prior})
 }
 return {header,feedback,matches,skips,absent:roster.filter(s=>!ids.has(s.id))}
}
function expiry(until){
 return new Date(until).toLocaleString('en-GB',{timeZone:'Asia/Taipei',year:'numeric',month:'short',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false})+' Taiwan time'
}
function worksheetCSV(sheet,selected,result,url){
 const codes=new Map(result.codes.map(x=>[x.id,x.code]))
 const rows=selected.map(({student,row})=>{
  const code=codes.get(student.id)
  if(!code)throw Error('Missing code. Refresh and replace the pending codes.')
  const out=row.slice()
  out[sheet.feedback]='Spin activation code '+code+' | Open '+url+' and select Moodle code. Enter your university email or student ID and this private code. Use it once by '+expiry(result.until)+'. Choose Stay signed in only on your own device. Do not share this code.'
  return out
 })
 const escape=s=>'"'+(s==='-'?s:s.replace(/^(?=\s*[=+@-])/,"'")).replaceAll('"','""')+'"'
 return '\uFEFF'+[sheet.header,...rows].map(row=>row.map(escape).join(',')).join('\r\n')+'\r\n'
}
function activationStatus(id){
 const v=Object.hasOwn(data.activations||{},id)?data.activations[id]:null
 return v?.state==='pending'&&v.until<=Date.now()?{...v,state:'expired'}:v||{state:'new',rev:null}
}
function codeTag(id){
 const {state,until}=activationStatus(id)
 return tag(({pending:'Pending',used:'Used',new:'Not issued',expired:'Expired',revoked:'Revoked'})[state],state==='used'?'green':state==='pending'?'yellow':'')+(state==='pending'?'<br><small>Until '+E(date(until))+'</small>':'')
}
function codePanel(){
 if(demo)return ''
 const states=data.roster.map(s=>activationStatus(s.id).state)
 return '<section id=codes><div class=between><div><h2>Moodle activation codes</h2><div class=muted>'+states.filter(s=>s==='used').length+' used · '+states.filter(s=>s==='pending').length+' pending · No email required</div></div>'+(data.roster.length?B('Prepare worksheet','openWorksheet()','primary'):B('Import roster first',"$('csv').focus()",'primary'))+'</div>'+
 (!data.roster.length?'<p class=muted>Import a Moodle roster with student IDs, names and email addresses. A grading worksheet with all three fields also works.</p>':'')+
 '<details class=steps><summary>How to distribute codes in Moodle</summary><ol>'+
 '<li>Create a separate, individual assignment called <b>Spin access</b>. Disable submissions, group submissions and anonymous marking. Set the grade type to None.</li>'+
 '<li>Enable <b>Feedback comments</b> and <b>Offline grading worksheet</b>. Open the assignment’s grading menu and choose <b>Download grading worksheet</b>.</li>'+
 '<li>Choose <b>Prepare worksheet</b> here. Check the matches, then generate and download the private CSV.</li>'+
 '<li>In the same assignment, choose <b>Upload grading worksheet</b> with UTF-8 and comma. Check the feedback preview before confirming. Leave overwrite off.</li>'+
 '<li>Ask students to open their own assignment feedback. Never post the CSV to the class. Delete your local copy after checking delivery.</li></ol></details>'+
 '<div id=worksheet hidden><p class=muted>Choose the original grading worksheet from your Spin access assignment. Matching runs in this browser.</p><label class=field>Moodle worksheet (.csv)<input id=worksheetFile type=file accept=".csv,.txt,.tsv" onchange="loadWorksheet(this)"></label><div id=matches aria-live=polite></div></div>'+
 '<div id=codeResult></div></section>'
}
function openWorksheet(){
 $('worksheet').hidden=false
 $('worksheetFile').focus()
}
function lifetime(id){
 return '<label>Valid for <select id="'+id+'">'+[1,7,14,30].map(n=>option(n,n+(n===1?' day':' days'),n===14)).join('')+'</select></label>'
}
function codeTarget(s){
 return {id:s.id,email:s.email,rev:activationStatus(s.id).rev}
}
async function loadWorksheet(input){
 const output=$('matches'),file=input.files[0]
 output.replaceChildren()
 if(!file)return
 try{
  if(file.size>5000000)throw Error('Choose a worksheet under 5 MB.')
  const sheet=readWorksheet(await file.text(),data.roster)
  if(input.files[0]!==file||!output.isConnected)return
  const summary=sheet.matches.map(({label,student:s,prior},i)=>{
   const state=activationStatus(s.id).state
   const checked=!prior&&!['used','pending'].includes(state)
   return ['<input class=recipient type=checkbox aria-label="Select '+E(s.id)+'" value="'+i+'" '+(checked?'checked':'')+'>',E(label),E(s.id),E(s.email),codeTag(s.id)+(prior?' · Existing code':'')]
  })
  const issues=sheet.skips.concat(sheet.absent.map(s=>s.id+' · No matching worksheet row'))
  output.innerHTML='<p><b>'+sheet.matches.length+' matched</b> · '+sheet.skips.length+' worksheet rows skipped · '+sheet.absent.length+' roster entries unmatched</p>'+
   (issues.length?'<details class=steps open><summary>Check unmatched records</summary><div class=matchList>'+issues.map(t=>'<div>'+E(t)+'</div>').join('')+'</div></details>':'')+
   (summary.length?'<p class=muted>Check the student IDs against Moodle. New, expired and revoked codes are preselected when feedback is blank. Select an existing code only to replace it.</p>'+
   '<div class=row>'+B('Select all','selectCodes(true)','link')+B('Clear','selectCodes(false)','link')+'</div><div class=matchList>'+table(['Issue','Moodle','Student ID','Email','Code'],summary)+'</div>'+
   '<p class=muted>Codes expire no later than the current semester end, if set.</p><div class=row>'+lifetime('days')+'<button id=generate class=primary></button></div>':'')
  if(!summary.length)return
  output.onchange=updateSelection
  updateSelection()
  $('generate').onclick=async()=>{
   const selected=[...output.querySelectorAll('.recipient:checked')].map(el=>sheet.matches[+el.value])
   const replace=selected.filter(x=>x.prior||['used','pending'].includes(activationStatus(x.student.id).state)).length
   if(!confirm('Issue '+selected.length+' private codes? '+(replace?'This replaces '+replace+' existing codes or feedback entries. ':'')+'Save the CSV before leaving this page.'))return
   const button=$('generate');button.disabled=true
   input.disabled=true;output.inert=true
   try{
    const result=await call('issueCodes',{students:selected.map(x=>codeTarget(x.student)),days:+$('days').value,replace:!!replace})
    const csv=worksheetCSV(sheet,selected,result,API_BASE+'/student/')
    if(!button.isConnected){say('Codes issued. Refresh Roster to check pending codes.');return}
    data.activations=result.activations;render()
    const box=$('codeResult')
    box.innerHTML='<div class=box><b>'+selected.length+' private codes ready</b><p>Valid until '+E(expiry(result.until))+'. Save the file now. Leaving this page clears the download.</p><button id=downloadCodes class=primary>Download Moodle CSV</button> <button id=clearCodes>Clear download</button><p>Upload only via <b>Upload grading worksheet</b> in the same assignment. Check the preview. Never post this file as a course resource.</p></div>'
    $('downloadCodes').onclick=()=>{
     const a=document.createElement('a')
     a.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
     a.download='Spin-private-feedback-'+new Date().toISOString().slice(0,10)+'.csv'
     a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
    }
    $('clearCodes').onclick=()=>box.replaceChildren()
    box.scrollIntoView({block:'nearest'})
   }finally{button.disabled=false;input.disabled=false;output.inert=false}
  }
 }catch(e){output.textContent=e.message}
}
function selectCodes(on){
 for(const el of document.querySelectorAll('.recipient'))el.checked=on
 updateSelection()
}
function updateSelection(){
 const count=document.querySelectorAll('.recipient:checked').length
 $('generate').textContent=count>500?'Choose up to 500':'Generate '+count+' code'+(count===1?'':'s')
 $('generate').disabled=!count||count>500
}
function showStudentCode(i){
 const s=data.roster[i],st=activationStatus(s.id)
 const modal=document.createElement('dialog')
 modal.className='codeDialog'
 modal.innerHTML='<div class=between><h2>Student access</h2><button id=closeCode>Close</button></div><p>'+E(s.name)+' · '+E(s.id)+'<br>'+E(s.email)+'</p><div id=privateCode>'+codeTag(s.id)+'<p>Only give this code to the selected student. Existing sessions stay signed in.</p><div class=row>'+lifetime('singleDays')+'<button id=issueOne class=primary>'+(st.state==='new'?'Issue code':'Issue new code')+'</button>'+(st.state==='pending'?'<button id=cancelOne>Revoke code</button>':'')+'</div></div>'
 document.body.append(modal)
 modal.onclose=()=>modal.remove()
 $('closeCode').onclick=()=>modal.close()
 modal.showModal()
 const change=async cancel=>{
  if(!confirm((cancel?'Revoke the unused code for ':'Issue a one-use code and cancel any previous unused code for ')+s.id+'?'))return
  const area=$('privateCode')
  for(const b of area.querySelectorAll('button'))b.disabled=true
  try{
   const v=await call(cancel?'cancelCodes':'issueCodes',{students:[codeTarget(s)],days:+$('singleDays').value,replace:true})
   data.activations=v.activations
   const pos=window.scrollY;render();window.scrollTo(0,pos)
   area.innerHTML=cancel?'<p>Code revoked.</p>':'<label class=field>Private code<input readonly onclick="this.select()" value="'+E(v.codes[0].code)+'"></label><p>Copy now. This code is shown once and expires by '+E(expiry(v.until))+'.</p>'
  }catch(e){area.textContent=e.message}
 }
 $('issueOne').onclick=()=>change(false)
 if($('cancelOne'))$('cancelOne').onclick=()=>change(true)
}

// The room and both gradebooks use the same column order and scoring rules.
function gradeCSV(assessment,roster){
 const names=new Map(roster.map(s=>[s.id,s.name]))
 const questions=assessment.qs
 const rows=[['Student ID','Name',...questions.map((q,i)=>'Q'+(i+1)),'Total']]
 const seen=new Set()
 function add(id,answers){
  const name=names.get(id)
  if(!name||seen.has(id))throw Error('Check the roster for missing or duplicate student ID '+id+' and refresh before exporting.')
  seen.add(id)
  const points=questions.map((q,i)=>{
   if(!answers)return ''
   const answer=answers[i]
   if(!answer)return 0
   return answer.score??''
  })
  // Avoid partial totals and floating-point artifacts on fractional grades.
  const total=points.includes('')?'':Number(points.reduce((sum,n)=>sum+n,0).toFixed(10))
  rows.push([id,name,...points,total])
 }
 if(assessment.students){
  for(const x of Object.values(assessment.students))add(x.uid||x.name,x.answers)
 }else{
  const attempts=new Map(assessment.attempts.map(x=>[x.id,x]))
  for(const id of assessment.ids){
   const attempt=attempts.get(id)
   add(id,attempt?.done?attempt.answers:null)
  }
 }
 const cell=x=>'"'+String(x).replace(/^(\s*[=+@-])/,"'$1").replaceAll('"','""')+'"'
 return '\uFEFF'+rows.map(row=>row.map(cell).join(',')).join('\r\n')
}

async function downloadGrades(button,loadDesk,loadRoom,jobId,filename){
 if(button.disabled)return
 button.disabled=true
 button.textContent='Preparing CSV…'
 try{
  // Refresh roster, IDs and scores together in case another staff member graded or edited a student.
  const [desk,room]=await Promise.all([loadDesk(),loadRoom?.()])
  const assessment=room||desk.jobs.find(j=>j.id===jobId)
  if(!assessment)throw Error('Assessment unavailable. Refresh the gradebook.')
  const csv=gradeCSV(assessment,desk.roster)
  const el=document.createElement('a')
  el.download=filename
  el.href=URL.createObjectURL(new Blob([csv],{type:'text/csv;charset=utf-8'}))
  el.click()
  setTimeout(()=>URL.revokeObjectURL(el.href),2000)
 }finally{
  button.disabled=false
  button.textContent='Export CSV'
 }
}
