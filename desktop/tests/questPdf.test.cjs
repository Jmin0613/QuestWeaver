const test=require('node:test'), assert=require('node:assert/strict');
const {reportHtml,chartPages,createPdfExport}=require('../electron/questPdf.cjs');
const report={title:'한글 <script>unsafe</script>',fields:[['작성 상태','등록']],source:'원문\n둘째 줄'};
test('report escapes every user string, retains newlines, omits empty sections and includes offline font',()=>{
 const html=reportHtml(report,'Zm9udA=='); assert.ok(html.includes('&lt;script&gt;'));assert.ok(!html.includes('<script>'));assert.ok(html.includes('원문\n둘째 줄'));assert.ok(html.includes('작성된 플로우 차트 없음'));assert.ok(!html.includes('<h2>단계별 상세'));assert.ok(!html.includes('<h2>연결 조건 목록'));assert.ok(html.includes('font/ttf;base64'));
});
test('one chart page follows aspect ratio, without tiles or numbers; unsafe paths are rejected',()=>{
 const chart={bounds:{left:0,top:0,right:100000,bottom:100000},cards:[],edges:[]};assert.equal((chartPages(chart).match(/<section/g)||[]).length,1);assert.ok(!chartPages(chart).includes('rotate(90)'));assert.ok(chartPages({...chart,bounds:{left:0,top:0,right:200000,bottom:100000}}).includes('rotate(90)'));assert.ok(!chartPages(chart).includes('차트 확대'));assert.ok(!chartPages({...chart,bounds:{left:-30,top:-40,right:70,bottom:360}}).includes('rotate(90)'));const html=reportHtml({...report,chart},'Zm9udA==');assert.equal((html.match(/@page/g)||[]).length,1);assert.ok(html.includes('size:A4 portrait'));assert.ok(!html.includes('A4 landscape'));
 assert.throws(()=>chartPages({...chart,bounds:{left:0,top:0,right:100,bottom:100},edges:[{path:'<script>',end:{x:0,y:0},angle:0}]}),/invalid path/);
});
test('cancel does not open a print window; duplicate PDF IPC is rejected before a second dialog',async()=>{
 let dialogs=0,resolve;const gate=new Promise(r=>resolve=r);
 const save=createPdfExport({BrowserWindow:class {constructor(){throw Error('must not open')}},dialog:{showSaveDialog:async()=>{dialogs++;await gate;return {canceled:true}}},downloads:()=>'.',fontPath:require('node:path').join(__dirname,'../electron/fonts/NotoSansKR.ttf')});
 const first=save(null,report);const second=await save(null,report);assert.equal(second.status,'error');resolve();assert.equal((await first).status,'canceled');assert.equal(dialogs,1);
});
