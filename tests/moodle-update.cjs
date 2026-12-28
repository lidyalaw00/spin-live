const fs=require('fs'),vm=require('vm'),assert=require('node:assert/strict'),c={}
vm.runInNewContext(fs.readFileSync(require('node:path').join(__dirname,'..','moodle.js'),'utf8'),c)
const roster=Array.from({length:12},(_,i)=>({id:String(i).padStart(3,'0'),name:i===0?'李, "梅"':'Student '+i}))
const live=[{code:'455655',roomName:'Midterm',qs:[{points:10}]}]
const desk={roster,live}
const qs=[{points:5}]
const original=[80,80,80,null,0,null,null,null,null,null,null,20]
const attempts=[3,4,5,0,2,null,0,0,0,0,1,0].map((score,i)=>({id:roster[i].id,answers:[{score}],submitted:123,done:true}))
attempts[6].done=false
attempts[7].answers=[]
delete attempts[8].submitted
attempts.splice(9,1)
const j={released:true,ids:roster.map(x=>x.id),policy:'higher',title:'Try again',source:live[0].code,qs,original,attempts}
function parse(data){return JSON.parse(JSON.stringify(data))}
function run(a,max=10,current=null){
 const {rows}=c.gradeUpdates(a,desk,max,current)
 assert(rows.every(row=>Number.isFinite(row[2])))
 if(rows.length){
  const csv=parse(c.sheetRows(c.updateCSV(rows).slice(1),','))
  assert.deepEqual(csv[0],['ID number','Name','Grade'])
  assert(csv.slice(1).every(x=>x.length===3&&x[2]!==''))
 }
 return Object.fromEntries(rows.map(([id,n,score])=>[id,score]))
}
assert.equal(c.updateTarget(j,desk).max,10)
assert.equal(c.makeupResult('higher',80,60),80)
assert.deepEqual(run(j),{'002':10,'003':0,'004':4,'010':2})
assert.deepEqual(run({...j,policy:'missing'}),{'003':0,'010':2})
const separate={...j,policy:'separate'}
assert.equal(c.updateTarget(separate,desk).max,5)
assert.deepEqual(run(separate,5),{'000':3,'001':4,'002':5,'003':0,'004':2,'010':1,'011':0})
assert.equal(c.updateTarget(j,{roster,live:[]}).max,null)
assert.throws(()=>run({...j,released:false}),/Release/)
assert.throws(()=>run(j,0),/maximum/)
assert.throws(()=>run({...j,original:[]}),/original/)
assert.throws(()=>c.updateCSV([]))
assert.throws(()=>c.updateCSV([['001','Lee','']]))
assert.throws(()=>c.updateCSV([['001','Lee',NaN]]))
const quiz={students:{a:{uid:'000',answers:{0:{score:0}}},b:{uid:'001',answers:{}},c:{uid:'002',answers:{1:{score:null}}},d:{uid:'003',answers:{1:{score:1.5}}}},qs:[{points:3},{points:2}],phase:'released'}
assert.deepEqual(run(quiz,5),{'000':0,'003':1.5})
assert.throws(()=>run({...quiz,phase:'ended'}),/Release/)
const backup=c.moodleGradebook('\uFEFFID number,Full name,Quiz (Real)\r\n000,"Chen, Joe",0\r\n002,Huang,10\r\n003,Lin,-\r\n004,Ho,3.50\r\n010,Wu,2')
const current=backup.read(2,10)
assert.deepEqual(run(j,10,current),{'003':0,'004':4})
assert.deepEqual(run({...j,policy:'missing'},10,current),{'003':0})
assert.deepEqual(run(quiz,5,current),{'003':1.5})
assert.throws(()=>c.moodleGradebook('學號,分數\n000,1\n000,2').read(1,10),/Duplicate/)
assert.throws(()=>c.moodleGradebook('學號,分數\n000,100%').read(1,10),/numeric/)
console.log('All policies, changed rows, scale, releases, zero vs absent, pending and expired attempts, real grade comparison and validation passed')
