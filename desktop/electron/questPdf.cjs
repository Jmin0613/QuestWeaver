const fs = require('node:fs/promises');
const path = require('node:path');
const os = require('node:os');
const { randomUUID } = require('node:crypto');
const { filename: jsonFilename } = require('./questFiles.cjs');
const text = value => {
  if (typeof value !== 'string' || value.length > 2_000_000) throw Error('invalid text');
  return value.replace(/[&<>"']/g, c => ({ '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;' })[c]);
};
const n = value => { if (!Number.isFinite(value) || Math.abs(value) > 1e9) throw Error('invalid geometry'); return value; };
const fields = rows => {
  if (!Array.isArray(rows) || rows.length > 30) throw Error('invalid fields');
  return rows.map(([label,value]) => `<div class="field"><div class="label">${text(label)}</div><div class="value">${text(value)}</div></div>`).join('');
};
function chartSvg(chart, view, rotated) {
  const cards = chart.cards.map(c => `<rect x="${n(c.x)}" y="${n(c.y)}" width="${n(c.width)}" height="${n(c.height)}" rx="5" fill="#f3f6fc" stroke="#576d95"/>
    <text x="${n(c.x+15)}" y="${n(c.y+19)}" font-size="12" fill="#465a7b">${text(c.kind)}</text>
    ${c.lines.map((line,i) => `<text x="${n(c.x+15)}" y="${n(c.y+39+i*20)}" font-size="14" textLength="${n(Math.min(c.width-27, Math.max(1, Array.from(line).length*14)))}" lengthAdjust="spacingAndGlyphs">${text(line)}</text>`).join('')}`).join('');
  const edges = chart.edges.map(e => {
    if (typeof e.path !== 'string' || !/^[MLC0-9eE.,+\s-]+$/.test(e.path) || e.path.length > 2000) throw Error('invalid path');
    const x=n(e.end.x),y=n(e.end.y),a=n(e.angle);
    return `<path d="${e.path}" fill="none" stroke="#53658c" stroke-width="1.8"/>
      <path d="M ${x},${y} L ${x-9*Math.cos(a-.45)},${y-9*Math.sin(a-.45)} L ${x-9*Math.cos(a+.45)},${y-9*Math.sin(a+.45)} Z" fill="#53658c"/>`;
  }).join('');
  const labels = chart.edges.filter(e=>e.label).map(({label:l}) => `<rect x="${n(l.x)}" y="${n(l.y)}" width="${n(l.width)}" height="${n(l.height)}" fill="white" stroke="#bdc9db"/>
    ${l.text.map((t,i)=>`<text x="${n(l.x+8)}" y="${n(l.y+18+i*17)}" font-size="13">${text(t)}</text>`).join('')}`).join('');
  const [x,y,w,h]=view;
  const transform=rotated?` transform="translate(${n(h)} 0) rotate(90) translate(${n(-x)} ${n(-y)})"`:'';
  const box=rotated?[0,0,h,w]:view;
  return `<svg xmlns="http://www.w3.org/2000/svg" role="img" viewBox="${box.map(n).join(' ')}" preserveAspectRatio="xMidYMid meet"><g${transform}>${edges}${cards}${labels}</g></svg>`;
}
function chartPages(chart) {
  if (!chart) return '<section><h2>전체 플로우 차트</h2><p>작성된 플로우 차트 없음</p></section>';
  if (!Array.isArray(chart.cards) || chart.cards.length > 2000 || !Array.isArray(chart.edges) || chart.edges.length > 5000) throw Error('invalid chart');
  const b=chart.bounds,w=n(b.right-b.left),h=n(b.bottom-b.top);
  if(w<=0||h<=0)throw Error('invalid bounds');
  // Compare uniform scales in the actual 178 x 230 mm chart slot.
  const rotated=Math.min(178/h,230/w)>Math.min(178/w,230/h);
  return `<section class="chart"><h2>전체 플로우 차트</h2>${chartSvg(chart,[b.left,b.top,w,h],rotated)}<p class="caption">큰 차트는 한 페이지에 맞추면 글자가 작아질 수 있습니다. React Flow · xyflow.com</p></section>`;

}
function reportHtml(report, font) {
  if (!report || typeof report !== 'object')throw Error('invalid report');
  const content=`<h1>${text(report.title)}</h1><h2>퀘스트 개요</h2>${fields(report.fields)}
    ${report.source ? `<section><h2>퀘스트 원문</h2><div class="prose">${text(report.source)}</div></section>`:''}
    ${chartPages(report.chart)}`;
  if(Buffer.byteLength(content)>16_000_000)throw Error('PDF 문서가 너무 큽니다.');
  return `<!doctype html><html lang="ko"><head><meta charset="utf-8"><title>퀘스트 기획서</title>
    <meta http-equiv="Content-Security-Policy" content="default-src 'none'; font-src data:; style-src 'unsafe-inline'; img-src data:">
    <style>@font-face{font-family:QWReport;src:url(data:font/ttf;base64,${font}) format('truetype');font-weight:100 900}
    @page{size:A4 portrait;margin:18mm 16mm 20mm}
    *{box-sizing:border-box}body{font-family:QWReport,sans-serif;color:#23314b;font-size:10pt;line-height:1.65;margin:0}
    h1{font-size:25pt;line-height:1.35;margin:0 0 8mm;overflow-wrap:anywhere}h2{font-size:16pt;border-bottom:1px solid #cbd4e3;padding-bottom:3mm;margin:8mm 0 5mm;break-after:avoid}
    .caption{color:#61708b}
    .field{margin:0 0 4mm}.label{font-size:9pt;font-weight:700;color:#526584;break-after:avoid}.value,.prose{white-space:pre-wrap;overflow-wrap:anywhere;widows:3;orphans:3}
    .chart{break-before:page}.chart h2{margin-top:0}
    svg{width:100%;display:block;font-family:QWReport,sans-serif;overflow:hidden}svg{height:230mm}.caption{font-size:8pt;margin:2mm 0 0}
    </style></head><body>${content}</body></html>`;
}
function timed(promise) {
  let timer; return Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('PDF timeout')),60000)})]).finally(()=>clearTimeout(timer));
}
function createPdfExport({BrowserWindow,dialog,downloads,fontPath}) {
  let busy=false;
  return async (owner,report) => {
    if(busy)return {status:'error',message:'이미 PDF 내보내기를 진행하고 있습니다.'};
    busy=true;let tempDir,temporary,window;
    try{
      if(Buffer.byteLength(JSON.stringify(report))>12_000_000)throw Error('too large');
      const html=reportHtml(report,(await fs.readFile(fontPath)).toString('base64'));
      const choice=await dialog.showSaveDialog(owner,{title:'퀘스트 기획서 PDF 저장',defaultPath:path.join(downloads(),jsonFilename(report.title).replace(/-quest\.json$/,'-quest.pdf')),filters:[{name:'퀘스트 기획서 PDF',extensions:['pdf']}]});
      if(choice.canceled||!choice.filePath)return {status:'canceled'};
      if(path.extname(choice.filePath).toLowerCase()!=='.pdf')return {status:'error',message:'확장자를 .pdf로 지정하세요.'};
      tempDir=await fs.mkdtemp(path.join(os.tmpdir(),'qw-pdf-'));
      await fs.writeFile(path.join(tempDir,'report.html'),html,{mode:0o600});
      window=new BrowserWindow({show:false,webPreferences:{sandbox:true,nodeIntegration:false,contextIsolation:true,partition:'qw-pdf-'+randomUUID()}});
      window.webContents.setWindowOpenHandler(()=>({action:'deny'}));
      window.webContents.on('will-navigate',event=>event.preventDefault());
      window.webContents.session.webRequest.onBeforeRequest((details,done)=>done({cancel:!details.url.startsWith('data:')&&details.url!==require('node:url').pathToFileURL(path.join(tempDir,'report.html')).href}));
      await timed(window.loadFile(path.join(tempDir,'report.html')));
      await timed(window.webContents.executeJavaScript('document.fonts.ready.then(() => document.fonts.check("14px QWReport"))').then(ready=>{if(!ready)throw Error('font failed')}));
      const bytes=await timed(window.webContents.printToPDF({printBackground:true,preferCSSPageSize:true,displayHeaderFooter:true,headerTemplate:'<div></div>',footerTemplate:'<div style="font-size:9px;width:100%;text-align:center"><span class="pageNumber"></span> / <span class="totalPages"></span></div>',generateTaggedPDF:true}));
      if(bytes.length>100_000_000)throw Error('too large');
      temporary=path.join(path.dirname(choice.filePath),'.questweaver-'+randomUUID()+'.tmp');
      const file=await fs.open(temporary,'wx',0o600);try{await file.writeFile(bytes);await file.sync()}finally{await file.close()}
      await fs.rename(temporary,choice.filePath);temporary=undefined;return {status:'saved'};
    }catch(error){
      return {status:'error',message:/문서가 너무/.test(error.message)?error.message:({ENOSPC:'저장 공간이 부족합니다.',EACCES:'저장 위치에 쓰기 권한이 없습니다.',EPERM:'파일이 사용 중이거나 저장 권한이 없습니다.'}[error.code]||'PDF를 만들거나 저장하지 못했습니다. 저장 위치를 확인하고 다시 시도하세요.')};
    }finally{window?.destroy();if(temporary)await fs.unlink(temporary).catch(()=>{});if(tempDir)await fs.rm(tempDir,{recursive:true,force:true}).catch(()=>{});busy=false}
  };
}
module.exports={createPdfExport,reportHtml,chartPages};
