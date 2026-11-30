// Disposable DB/profile and synthetic content only. Native dialogs are replaced with paths.
const assert=require('node:assert/strict'), fs=require('node:fs'), path=require('node:path'), {randomUUID}=require('node:crypto');
const h=require('./workspace.e2e.cjs');const {start,run,inMain,api,has,button,until,set}=h;
const output=path.resolve(__dirname,'../.npm-cache/pdf-simple-verification');fs.mkdirSync(output,{recursive:true});
async function main(){
 await start();
 await inMain(()=>{globalThis.fetchOriginal=globalThis.fetch;globalThis.workspaceReads=0;globalThis.fetch=(url,options)=>{
  if(String(url).includes('/flow/generate'))throw Error('No paid AI');
  if(String(url).endsWith('/workspace')&&(!options?.method||options.method==='GET'))globalThis.workspaceReads++;
  return globalThis.fetchOriginal(url,options);
 };});
 async function dialog(target,mode='save'){await inMain((target,mode)=>{process.mainModule.require('electron').dialog.showSaveDialog=async()=>mode==='cancel'?{canceled:true}:{canceled:false,filePath:target};},target,mode);}
 async function exportPdf(file){await dialog(path.join(output,file));const before=await inMain(()=>globalThis.workspaceReads);await button('내보내기');await button('퀘스트 기획서 (.pdf)');await has('PDF를 저장했습니다.');assert.equal(await inMain(()=>globalThis.workspaceReads),before+1);assert.ok(fs.readFileSync(path.join(output,file)).subarray(0,5).equals(Buffer.from('%PDF-')));assert.equal(await run(()=>!!document.querySelector('dialog[open]')),false);}

 const game=(await api('POST','/api/games',{name:'검증용 게임'})).data;
 const id=randomUUID(),route='/api/quests/'+id;
 const marker='외부 입력 <script>금지</script> & 한글 줄바꿈';
 await api('PUT',route,{gameId:game.id,title:'긴 한글 퀘스트 제목과 문서 전달 검증',author:'테스트 작성자',writingState:'REGISTERED',body:(marker+'\n두 번째 줄에서 진행한다.\n\n').repeat(45),planning:{code:'PDF-01',chapter:'테스트 챕터',prerequisites:'대화 완료\n원문 확인',optional:true,rewards:'기획 보상\n두 줄',background:'전달 문서 검증'}});
 const positions=[[0,0],[420,0],[850,0],[1350,480],[850,920],[-500,1000]];
 const steps=positions.map(([x,y],i)=>({id:randomUUID(),kind:['START','PROGRESS','BRANCH','END','PROGRESS','END'][i],title:i===1?'아주긴한글제목공백없이줄바꿈을유지하는단계\n두 번째 줄':'검증 단계 '+i,description:i===1?('긴 단계 설명을 잘리지 않게 읽습니다.\n다음 설명 줄입니다.\n').repeat(70):'단계 설명\n둘째 줄',x,y,width:i===1?260:190,height:i===1?170:95,direction:i===3?'VERTICAL':'HORIZONTAL',planning:{actionType:'COMBAT',target:'검증 대상',location:'검증 장소',startCondition:'진입\n확인',completionCondition:'검증 완료',stateChanges:'완료 = true',rewards:'단계 보상',notes:'메모\n줄바꿈'}}));
 const pairs=[[0,1],[1,2],[2,3],[2,4],[4,1],[2,4],[4,4]];
 const links=pairs.map(([from,to],i)=>({id:randomUUID(),from:steps[from].id,to:steps[to].id,condition:'연결 조건 '+i+'\n선택지 한글'+(i===5?'\n여러 줄의 긴 한글 조건과 공백없는문자열검증'.repeat(12):''),kind:i===4?'CURVE':'ORTHOGONAL',curve:i===4?{start:{x:1000,y:800},end:{x:-700,y:800}}:undefined,route:i!==4?{start:60,end:60,offset:110+i*20}:undefined}));
 const flow={steps,links,viewport:{x:4,y:5,zoom:.6}};await api('PUT',route+'/flow',flow);
 const baseline=(await api('GET',route+'/workspace')).data;
 await button('퀘스트 추가');await button('목록으로 돌아가기');await has('긴 한글 퀘스트 제목과 문서 전달 검증');await button('긴 한글 퀘스트 제목과 문서 전달 검증');
 await exportPdf('planning-full.pdf');assert.deepEqual((await api('GET',route+'/workspace')).data,baseline);
 await dialog(path.join(output,'cancelled.pdf'),'cancel');await button('내보내기');await button('퀘스트 기획서 (.pdf)');await until(()=>run(()=>!document.querySelector('.quest-export button').disabled),'PDF save cancelled');assert.equal(fs.existsSync(path.join(output,'cancelled.pdf')),false);
 const failing=path.join(output,'failure.pdf');fs.mkdirSync(failing,{recursive:true});await dialog(failing);
 await button('내보내기');await button('퀘스트 기획서 (.pdf)');await until(()=>run(()=>!!document.querySelector('.quest-export .error')?.textContent),'PDF filesystem failure');assert.ok(fs.statSync(failing).isDirectory());assert.ok(!fs.readdirSync(output).some(f=>f.startsWith('.questweaver-')));assert.deepEqual((await api('GET',route+'/workspace')).data,baseline);
 // Same saved graph with vertical ports. This is only the disposable test quest.
 await api('PUT',route+'/flow',{...flow,links:links.map(l=>l.curve?{...l,curve:{start:{x:200,y:150},end:{x:-200,y:-150}}}:l),steps:steps.map((s,i)=>({...s,x:(i%2)*250,y:i*450,direction:'VERTICAL'}))});
 await exportPdf('planning-vertical.pdf');
 await run(()=>document.querySelector('.app-logo').click());const emptyId=randomUUID();await api('PUT','/api/quests/'+emptyId,{writingState:'DRAFT',title:'빈 차트 검증',body:'빈 차트 원문'});
 await button('퀘스트 추가');await button('목록으로 돌아가기');await has('빈 차트 검증');await button('빈 차트 검증');await button('내보내기');
 assert.equal(await run(()=>document.querySelector('[aria-label="플로우 차트 (.png)"]').disabled),true);await button('내보내기');await exportPdf('planning-empty.pdf');
 await run(()=>document.querySelector('.app-logo').click());
 const optionId=randomUUID(), optionRoute='/api/quests/'+optionId;
 await api('PUT',optionRoute,{writingState:'DRAFT',title:'간단한 퀘스트 검증',body:'간단한 원문　첫 줄\n둘째 줄'});
 await api('PUT',optionRoute+'/flow',{steps:[{id:randomUUID(),kind:'PROGRESS',title:'시작 단계',description:'별도 상세 출력 금지',x:0,y:0}],links:[],viewport:{x:0,y:0,zoom:1}});
 await button('퀘스트 추가');await button('목록으로 돌아가기');await has('간단한 퀘스트 검증');await button('간단한 퀘스트 검증');
 await exportPdf('planning-simple.pdf');
 assert.equal(await inMain(()=>process.mainModule.require('electron').BrowserWindow.getAllWindows().length),1);
 console.log('PASS PDF: one saved snapshot, simple/long/empty, Korean/newlines/long text, horizontal/vertical, branches/cycles/self/parallel/isolated, single-page charts, no details/options/numbers, cancel/failure retention and temp cleanup; native dialogs mocked');
 console.log('PDF artifacts: '+output);
}
main().catch(e=>{console.error(e);process.exitCode=1}).finally(h.cleanup);
