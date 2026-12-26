'use strict';
/* Unggah CV: file -> baris teks -> kolom form. Semua diproses di browser. */
const TITLES={id:{summary:'Profil',jobs:'Pengalaman Kerja',research:'Penelitian',edu:'Pendidikan & Pelatihan',certs:'Sertifikasi',lang:'Bahasa',skills:'Keahlian'},
 en:{summary:'Profile',jobs:'Work Experience',research:'Research',edu:'Education & Training',certs:'Certifications',lang:'Languages',skills:'Skills'}};
const HEAD={
 summary:/^(ringkasan( profesional| diri)?|profil(e)?( singkat| diri| profesional)?|(professional |career |executive )?summary|professional profile|about( me)?|tentang( saya)?|(career )?objective)$/i,
 jobs:/^((work|professional|working|job|career) )?experiences?$|^(employment|work)( history)?$|^pengalaman( (kerja|profesional|bekerja))?$|^riwayat (pekerjaan|kerja)$/i,
 research:/^(penelitian|research|publikasi|publications?|proyek|projects?|portofolio|portfolio)( [\p{L}&]+){0,3}$|^((personal|selected|key) projects|pengalaman (organisasi|proyek)|organisasi|organi[sz]ation(s|al experience)?)$/iu,
 edu:/^((riwayat )?pendidikan|education(al background)?|academic (experience|background)|latar belakang pendidikan)( (non[- ]?)?formal)?( ?(&|dan|and) ?(pelatihan|training))?$/i,
 certs:/^(sertifikasi|sertifikat|certifications?|certificates?|licen[sc]es? (&|and) certifications?|pelatihan|trainings?|courses?|kursus|penghargaan|awards?|achievements?|prestasi)( ?(&|dan|and) ?[\p{L}]+)?$/iu,
 skills:/^((technical|hard|soft|core|key) )?skills?( (&|and) [\p{L}]+)?$|^(keahlian|keterampilan|kemampuan|kompetensi)( [\p{L}&]+){0,2}$/iu,
 lang:/^((kemampuan )?bahasa|languages?|spoken languages)$/i};
const MON='(?:jan(?:uari|uary)?|feb(?:ruari|ruary)?|mar(?:et|ch)?|apr(?:il)?|mei|may|jun[ie]?|jul[iy]?|agu(?:stus)?|ags|aug(?:ust)?|sep(?:t|tember)?|o[kc]t(?:ober)?|nov(?:ember)?|des(?:ember)?|dec(?:ember)?)\\.?';
const PT=`(?:(?:\\d{1,2} )?${MON},? ?(?:19|20)\\d{2}|\\d{1,2}/(?:19|20)\\d{2}|${MON}|(?:19|20)\\d{2})`,END=`(?:${PT}|sekarang|saat ini|kini|present|now|current)`;
const RANGE=new RegExp(`[|,(]?\\s*((?:(?:19|20)\\d{2}, )?${PT}\\s*(?:-|–|—|s/d|to|hingga|sampai)\\s*${END})\\)?$`,'i');
const SINGLE=new RegExp(`^(?:${PT})$`,'i');
const BUL=/^[•●▪■◦‣∙·○➢➤✓\uF0B7\uF0A7*]\s*|^[-–]\s+/;

const loaded={};
const need=f=>loaded[f]??=new Promise((ok,no)=>{const e=document.createElement('script');e.src=f;e.onload=ok;e.onerror=()=>{delete loaded[f];no(Error('pustaka '+f))};document.head.append(e)});

/* ---- file -> potongan teks berposisi {t,x,r,y,h,f,p} ---- */
async function readPdf(buf,say){
  await need('vendor/pdf.js');
  const doc=await PDF.getDocument({data:buf,isEvalSupported:false}).promise,out=[];
  for(let p=1;p<=doc.numPages;p++){
    const pg=await doc.getPage(p),vp=pg.getViewport({scale:1}),tc=await pg.getTextContent();
    for(const i of tc.items)if(i.str?.trim())out.push({t:i.str,x:i.transform[4],r:i.transform[4]+i.width,y:vp.height-i.transform[5],h:Math.hypot(i.transform[2],i.transform[3])||i.height,f:i.fontName,p});
  }
  if(out.reduce((n,i)=>n+i.t.length,0)>=80)return toLines(out);
  const imgs=[];
  for(let p=1;p<=Math.min(doc.numPages,8);p++){
    say(`Menyiapkan halaman ${p} dari ${doc.numPages}…`);
    const pg=await doc.getPage(p),vp=pg.getViewport({scale:2.5}),c=document.createElement('canvas');c.width=vp.width;c.height=vp.height;
    await pg.render({canvas:c,canvasContext:c.getContext('2d'),viewport:vp}).promise;imgs.push(c);
  }
  return ocr(imgs,say);
}
async function ocr(imgs,say){
  say('Menyiapkan OCR (perlu internet saat pertama kali)…');
  await need('vendor/ocr.js');
  let page=1,failed;const w=await Promise.race([Tesseract.createWorker('ind+eng',1,{logger:m=>m.status==='recognizing text'&&say(`Membaca halaman ${page} dari ${imgs.length}: ${Math.round(m.progress*100)}%`),errorHandler:e=>failed?.(Error('ocr'))}),new Promise((_,no)=>{failed=no;setTimeout(()=>no(Error('ocr')),90000)})]);
  const out=[];
  try{for(const im of imgs){
    const{data}=await w.recognize(im,{},{blocks:true});
    for(const b of data.blocks||[])for(const q of b.paragraphs)for(const l of q.lines){
      const h=l.words.map(k=>k.bbox.y1-k.bbox.y0).sort((m,n)=>m-n)[l.words.length>>1];
      l.words.forEach((k,i)=>{let t=k.text;if(!i&&l.words.length>2&&/^[e©«°¢*+»®]$/.test(t))t='•';if(k.confidence>25)out.push({t,x:k.bbox.x0,r:k.bbox.x1,y:l.bbox.y1,h,p:page})})}
    page++}
  }finally{await w.terminate()}
  return toLines(out,true);
}
async function readDocx(buf){
  // docx = zip; ambil word/document.xml lewat central directory.
  const v=new DataView(buf),td=new TextDecoder();let e=buf.byteLength-22;while(e>=0&&v.getUint32(e,true)!==0x06054b50)e--;
  if(e<0)throw Error('docx');
  let o=v.getUint32(e+16,true),xml;
  for(let n=v.getUint16(e+10,true);n--;){
    const nl=v.getUint16(o+28,true),name=td.decode(new Uint8Array(buf,o+46,nl));
    if(name==='word/document.xml'){
      const h=v.getUint32(o+42,true),s=h+30+v.getUint16(h+26,true)+v.getUint16(h+28,true),raw=new Uint8Array(buf,s,v.getUint32(o+20,true));
      xml=v.getUint16(o+10,true)?await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).text():td.decode(raw);
    }
    o+=46+nl+v.getUint16(o+30,true)+v.getUint16(o+32,true);
  }
  if(!xml)throw Error('docx');
  const d=new DOMParser().parseFromString(xml,'application/xml'),L=[];
  for(const p of d.getElementsByTagName('w:p')){
    if([...p.getElementsByTagName('w:p')].length)continue;
    let t='';for(const r of p.getElementsByTagName('*')){if(r.closest('mc\\:Fallback'))continue;
      if(r.nodeName==='w:t')t+=r.textContent;else if(r.nodeName==='w:tab'&&r.parentNode.nodeName==='w:r')t+='\t';else if(r.nodeName==='w:br')t+='\n'}
    const list=p.getElementsByTagName('w:numPr').length>0;
    for(const s of t.split('\n'))if(s.trim())L.push(textLine(s,list));
  }
  return L;
}
function textLine(s,bul){
  const cells=s.split(/\t+|\s{3,}/).map(t=>t.trim()).filter(Boolean).map(t=>({t}));
  if(BUL.test(cells[0].t)){bul=true;cells[0].t=cells[0].t.replace(BUL,'');if(!cells[0].t)cells.shift()}
  return{cells,bul:!!bul,para:true};
}
/* ---- potongan -> baris berisi sel ---- */
function toLines(items,isOcr){
  const L=[];
  for(const p of new Set(items.map(i=>i.p))){
    const rows=[];
    for(const i of items.filter(i=>i.p===p).sort((a,b)=>a.y-b.y||a.x-b.x)){
      const r=rows.findLast(r=>Math.abs(r.y-i.y)<Math.max(2,Math.min(r.h,i.h)*.45));
      if(r)r.i.push(i);else rows.push({y:i.y,h:i.h,i:[i]});
    }
    for(const r of rows){
      const cells=[];let c;
      for(const i of r.i.sort((a,b)=>a.x-b.x)){
        const g=c?i.x-c.r:0;
        if(!c||g>i.h*(isOcr?2.2:1.3)||(BUL.test(c.t+' ')&&c.t.trim().length<2)){c={t:i.t,x:i.x,r:i.r,h:i.h,f:i.f};cells.push(c)}
        else{c.t+=(isOcr||g>i.h*.14)&&!/\s$/.test(c.t)&&!/^\s/.test(i.t)?' '+i.t:i.t;c.r=i.r;c.h=Math.max(c.h,i.h)}
      }
      // Tanda bullet yang berdiri sendiri melekat ke sel sesudahnya.
      for(let k=0;k<cells.length;k++){const q=cells[k];q.t=q.t.replace(/\s+/g,' ').trim();
        if(BUL.test(q.t+' ')){q.t=(q.t+' ').replace(BUL,'').trim();if(q.t)q.bul=true;else{if(cells[k+1])cells[k+1].bul=true;cells.splice(k--,1)}}
        else if(!q.t)cells.splice(k--,1)}
      if(cells.length)L.push({cells,p,y:r.y,h:Math.max(...cells.map(q=>q.h)),bul:!!cells[0].bul,ocr:isOcr});
    }
  }
  // Tata letak dua kolom penuh: ada judul bagian di sisi kanan.
  const res=[];
  for(const p of new Set(L.map(l=>l.p))){
    const P=L.filter(l=>l.p===p),W=Math.max(...P.flatMap(l=>l.cells.map(c=>c.r)));
    const hx=P.flatMap(l=>l.cells.filter((c,i)=>c.x>W*.28&&c.x<W*.75&&![undefined,'lang'].includes(headOf(c.t))));
    const lefts=P.flatMap(l=>l.cells.filter(c=>headOf(c.t)&&c.x<=W*.28));
    if(hx.length&&lefts.length){const x=Math.min(...hx.map(c=>c.x))-6;res.push(...splitAt(P,x))}else res.push(...P);
  }
  return res;
}
const mk=(l,cells)=>({...l,cells,h:Math.max(...cells.map(c=>c.h)),bul:!!cells[0].bul});
function splitAt(P,x){
  const a=[],b=[];
  for(const l of P){const L1=l.cells.filter(c=>c.x<x),R=l.cells.filter(c=>c.x>=x);if(L1.length)a.push(mk(l,L1));if(R.length)b.push(mk(l,R))}
  return[...a,...b];
}
const headOf=t=>{const s=t.replace(/[:\s]+$/,'').replace(/^\W+/,'').trim();return s.length<48?Object.keys(HEAD).find(k=>HEAD[k].test(s)||HEAD[k].test(s.replace(/\b(\p{L}) (?=\p{L}\b)/gu,'$1'))):undefined};
const txt=l=>l.cells.map(c=>c.t).join(' ');
const glue=a=>a.reduce((s,t)=>!s?t:/\p{L}-$/u.test(s)?s+t:s+' '+t,'').trim();

/* ---- baris -> data CV ---- */
function parseCv(L){
  L=L.map(l=>({...l,cells:l.cells.filter(c=>!/^(scan for portfolio|pindai untuk portofolio)$/i.test(c.t))})).filter(l=>l.cells.length);
  const hs=L.map(l=>l.h).filter(Boolean).sort((a,b)=>a-b),body=hs[hs.length>>1]||0;
  const S={},top=[],titles={};let k=null;
  for(const l of L){
    const t=txt(l);let h=!l.bul&&l.cells.length===1&&headOf(t);
    const big=!l.h||l.ocr||l.h>=body*1.08||(/\p{L}/u.test(t)&&t===t.toUpperCase());
    if(!h&&!l.bul&&l.cells.length===1&&l.h>=body*1.08&&/^([\p{L}&]+ ){1,3}(research|projects?|publications?)$/iu.test(t))h='research';
    if(h&&!(k==='skills'&&h==='skills')&&(big||(k!=='skills'&&l.cells[0].f))){k=h;(S[k]??=[]);titles[k]??=t.replace(/:$/,'');continue}
    (k?S[k]:top).push(l);
  }
  // Nama, posisi, dan kontak ada di atas judul bagian pertama.
  const o={},bits=top.flatMap(l=>l.cells.flatMap(c=>c.t.split(/\s*[|•·]\s*/))).map(s=>s.trim()).filter(Boolean),all=bits.join('\n'),full=L.map(txt).join('\n');
  const EM=/[\w.+-]+@[\w-]+(?:\.[\w-]+)+/,LI=/(?:https?:\/\/)?(?:[a-z]+\.)?linkedin\.com\/[^\s|,]+/i,TEL=/(?:\+\d{1,3}|\b0)[\d\s().-]{7,16}\d/,WEB=/\b(?:https?:\/\/)?(?:[a-z0-9-]+\.)+(?:com|id|dev|app|io|net|org|me|site|tech|xyz|my\.id|co)\b(?:\/[^\s|,]*)?/i;
  o.email=(all.match(EM)||full.match(EM)||[''])[0];
  o.linkedin=(all.match(LI)||full.match(LI)||[''])[0].replace(/^https?:\/\/(www\.)?/i,'').replace(/\/$/,'');
  o.phone=(all.match(TEL)||full.match(TEL)||[''])[0].trim();
  const rest=bits.filter(b=>!EM.test(b)&&!LI.test(b)&&!TEL.test(b));
  o.website=(rest.map(b=>b.match(WEB)?.[0]).find(Boolean)||'').replace(/^https?:\/\//i,'').replace(/\/$/,'');
  const contact=l=>EM.test(l)||LI.test(l)||TEL.test(l)||(o.website&&l.includes(o.website));
  const cand=top.map(l=>({t:txt(l),h:l.h||0})).filter(l=>!contact(l.t)&&!/^(curriculumvitae|resume|cv|daftarriwayathidup)$/i.test(l.t.replace(/\s/g,''))&&(l.t.match(/\p{L}/gu)||[]).length>2);
  const nm=cand.reduce((a,b)=>!a||(b.h>a.h*1.15&&!/\d/.test(b.t))?b:a,null);
  o.name=nm?(nm.t===nm.t.toUpperCase()?nm.t.toLowerCase().replace(/(^|[\s'-])\p{L}/gu,m=>m.toUpperCase()):nm.t):'';
  const isLoc=b=>/^[\p{L} .]+,\s*[\p{L} .]+(,\s*[\p{L} .]+)?$/u.test(b)&&b.length<60;
  o.role=cand.slice(cand.indexOf(nm)+1).map(l=>l.t).find(t=>t.length<110&&!isLoc(t))||'';
  o.location=(rest.find(b=>isLoc(b)&&/indonesia|jawa|jakarta|kota|kab/i.test(b)&&!o.role.includes(b))||rest.find(b=>isLoc(b)&&!o.role.includes(b)&&b!==o.name)||'').replace(/^(alamat|address)\s*:?\s*/i,'');
  const lang=(full.match(/\b(dan|dengan|untuk|yang|pada)\b/gi)||[]).length>=(full.match(/\b(and|with|for|the|of)\b/gi)||[]).length?'id':'en';
  o.lang=lang;o.titles={...TITLES[lang]};
  for(const x in titles)if(titles[x]!==titles[x].toUpperCase())o.titles[x]=titles[x];
  o.summary=paras(S.summary||[]).join('\n');
  o.jobs=entries(S.jobs||[]);o.research=entries(S.research||[]);o.edu=eduItems(S.edu||[]);
  o.certs=points(columns(S.certs||[]),true).join('\n');o.lang_text=points(S.lang||[]).join(', ');o.skills=skillItems(columns(S.skills||[]));
  if(k&&!S.summary){const m=cand.slice(cand.indexOf(nm)+1).map(l=>l.t).filter(t=>t!==o.role&&!isLoc(t));if(m.join(' ').length>100)o.summary=glue(m)}
  if(!k)o.summary=paras(top.slice(top.findIndex(l=>txt(l)===nm?.t)+1)).join('\n');
  o.raw=L.map(l=>(l.bul?'• ':'')+l.cells.map(c=>c.t).join('   ')).join('\n');
  return o;
}
function paras(L){return L.some(l=>l.para)?L.map(txt):[glue(L.map(txt))].filter(Boolean)}
// Kolom di dalam bagian (mis. sertifikat dua kolom): baca kiri dulu, baru kanan.
function columns(L){
  const out=[];
  for(const p of new Set(L.map(l=>l.p))){
    const P=L.filter(l=>l.p===p),two=P.filter(l=>l.cells.length>1&&l.cells[1].x!=null&&!SINGLE.test(l.cells[1].t)&&!RANGE.test(l.cells[1].t));
    out.push(...(two.length?splitAt(P,Math.min(...two.map(l=>l.cells[1].x))-6):P));
  }
  return out;
}
function points(L,cert){
  const marks=L.some(l=>l.bul),W=Math.max(0,...L.map(l=>l.cells.at(-1).r||0)),years=cert&&L.filter(l=>/\b(19|20)\d{2}\)?\.?$/.test(txt(l))).length>=2;
  const out=[];let prev;
  for(const l of L){
    const t=txt(l),pt=prev&&txt(prev);
    const fresh=!prev||l.bul||(l.para&&!marks)||(!marks&&(years?/\b(19|20)\d{2}\)?\.?$/.test(pt):/[.;]$/.test(pt)||(prev.cells.at(-1).r<W*.72)));
    if(fresh)out.push([t]);else out.at(-1).push(t);prev=l;
  }
  return out.map(glue);
}
function anchor(l){
  if(l.bul)return null;
  const last=l.cells.at(-1).t,multi=l.cells.length>1;
  if(multi&&(SINGLE.test(last)||(last.match(RANGE)||[])[0]===last))return{rest:l.cells.slice(0,-1).map(c=>c.t).join(' '),date:last.replace(/^[(|]\s*|\)$/g,'').replace(/—/g,'–'),cell:true};
  const t=txt(l),pipe=t.match(/^(.*?)\s*\|\s*([^|]+)$/);
  if(pipe&&(SINGLE.test(pipe[2])||(pipe[2].match(RANGE)||[])[0]===pipe[2]))return{rest:pipe[1],date:pipe[2],pipe:true};
  const m=t.match(RANGE);if(m&&t.length<130)return{rest:t.slice(0,m.index).replace(/[\s|,(–-]+$/,''),date:m[1]};
  return SINGLE.test(t)?{rest:'',date:t}:null;
}
const headish=l=>l&&!l.bul&&txt(l).length<110&&!/[.;:]$/.test(txt(l));
function entries(L){
  const A=L.map(anchor),used=new Set(),E=[];
  // Gaya "perusahaan dulu, baru posisi + tanggal".
  const f=A.findIndex(Boolean),orgFirst=f>0&&A[f].cell&&headish(L[f-1]);
  A.forEach((a,i)=>{
    if(!a)return;const e={at:i,date:a.date,title:a.rest,place:'',points:[]};used.add(i);
    const back=j=>{if(j>=0&&!A[j]&&!used.has(j)&&headish(L[j])){used.add(j);e.at=Math.min(e.at,j);return L[j].cells.map(c=>c.t).join(', ')}return''};
    if(a.pipe||!a.rest){const b=back(i-1);
      if(a.rest){e.place=b?a.rest:'';e.title=b||a.rest}
      else{const c=back(i-2);e.title=c||b;e.place=c?b:''}}
    if(orgFirst&&a.cell)e.place=back(i-1);
    else if(!e.place&&headish(L[i+1])&&!A[i+1]&&!(A[i+2]&&(A[i+2].pipe||!A[i+2].rest))){used.add(i+1);e.place=txt(L[i+1])}
    if(!e.place){const m=e.title.match(/^(.+?)(?:\s+[-–|@]\s+|, )(.+)$/);if(m){e.title=m[1];e.place=m[2]}}
    E.push(e);
  });
  E.sort((a,b)=>a.at-b.at);
  const own=E.map(()=>[]),pre=[];
  L.forEach((l,i)=>{if(used.has(i))return;const n=E.findLastIndex(e=>e.at<i);(n<0?pre:own[n]).push(l)});
  const r=E.map((e,n)=>({title:e.title,place:e.place,date:e.date,points:points(own[n]).join('\n')}));
  if(pre.length)r.unshift({title:'',place:'',date:'',points:points(pre).join('\n')});
  return r;
}
function eduItems(L){
  const split=t=>{const i=t.indexOf(', ');return i<0?{title:t,place:''}:{title:t.slice(0,i),place:t.slice(i+2)}};
  const out=[];let pre=[];
  if(L.length>1&&!anchor(L[0])&&anchor(L.at(-1))?.cell){
    for(const l of L){const a=anchor(l);if(a){out.push({title:a.rest,place:pre.join(', '),date:a.date});pre=[]}else pre.push(...l.cells.map(c=>c.t))}
    return out;
  }
  for(const l of L){
    const a=anchor(l);
    if(a){if(pre.length){out.push({...split(glue(pre)),date:''});pre=[]}out.push({title:a.rest,place:'',date:a.date})}
    else if(!out.length)pre.push(txt(l));
    else{const e=out.at(-1);if(!e.title)e.title=txt(l);else e.place=glue([e.place,txt(l)].filter(Boolean))}
  }
  if(pre.length)out.push({...split(glue(pre)),date:''});
  return out.map(e=>e.place?e:{...e,...split(e.title)});
}
function skillItems(L){
  const n={};L.forEach(l=>{const f=l.cells[0].f;if(f)n[f]=(n[f]||0)+txt(l).length});
  const main=Object.keys(n).sort((a,b)=>n[b]-n[a])[0],out=[],colon=L.filter(l=>/^[^:,]{2,40}:\s/.test(txt(l))).length>1;
  for(const l of L){
    const t=txt(l),m=t.match(/^([^:,]{2,40}):\s*(.*)$/),f=l.cells[0].f;
    if(m)out.push({cat:m[1].trim(),items:[m[2]]});
    else if(!colon&&f&&main&&f!==main&&t.length<45)out.push({cat:t,items:[]});
    else if(out.length&&!l.bul&&!(l.para&&!out.at(-1).cat))out.at(-1).items.push(t);
    else out.push({cat:'',items:[t]});
  }
  const r=out.map(x=>({cat:x.cat,items:glue(x.items.filter(Boolean))}));
  return r.length>3&&r.every(x=>!x.cat)?[{cat:'',items:r.map(x=>x.items).join(', ')}]:r;
}
async function readCv(file,say){
  const n=file.name.toLowerCase();let L;
  if(/\.pdf$/.test(n)||file.type==='application/pdf')L=await readPdf(await file.arrayBuffer(),say);
  else if(/\.docx$/.test(n))L=await readDocx(await file.arrayBuffer());
  else if(/\.txt$/.test(n))L=(await file.text()).split(/\r?\n/).filter(s=>s.trim()).map(s=>textLine(s));
  else if(/^image\//.test(file.type)){const b=await createImageBitmap(file).catch(()=>{throw Error('gambar')}),k=Math.min(3,Math.max(1,1800/b.width)),c=document.createElement('canvas');c.width=b.width*k;c.height=b.height*k;c.getContext('2d').drawImage(b,0,0,c.width,c.height);L=await ocr([c],say)}
  else throw Error('jenis');
  if(!L.length)throw Error('kosong');
  return parseCv(L);
}

/* ---- terjemahan ID <-> EN ---- */
const PAIR=[['Jan','Jan'],['Feb','Feb'],['Mar','Mar'],['Apr','Apr'],['Mei','May'],['Jun','Jun'],['Jul','Jul'],['Agu','Aug'],['Sep','Sep'],['Okt','Oct'],['Nov','Nov'],['Des','Dec'],['Januari','January'],['Februari','February'],['Maret','March'],['Juni','June'],['Juli','July'],['Agustus','August'],['Oktober','October'],['Desember','December'],['Sekarang','Present']];
function dateTo(s,to){const f=to==='en'?0:1;return s.replace(/\p{L}+/gu,w=>PAIR.find(p=>p[f].toLowerCase()===w.toLowerCase())?.[1-f]??w)}
async function translateCv(c,to,say){
  const from=c.lang==='en'?'en':'id';let tr=null;
  if('Translator' in self){
    try{const o={sourceLanguage:from,targetLanguage:to};
      if(await Translator.availability(o)!=='unavailable')tr=await Translator.create({...o,monitor(m){m.addEventListener('downloadprogress',e=>say(`Mengunduh penerjemah Chrome: ${Math.round(e.loaded*100)}%`))}});
    }catch(e){tr=null}
  }
  const o=clone(c);let n=0;
  const T=async s=>{if(!tr||!s.trim())return s;const r=[];for(const l of s.split('\n')){say(`Menerjemahkan… ${++n}`);r.push(l.trim()?await tr.translate(l):l)}return r.join('\n')};
  try{
    o.lang=to;o.raw='';
    for(const k in o.titles){const std=[TITLES[from][k],DEF[k]].includes(o.titles[k]);o.titles[k]=std||!tr?TITLES[to][k]:await T(o.titles[k])}
    o.role=await T(o.role);o.summary=await T(o.summary);o.lang_text=await T(o.lang_text);
    for(const x of [...o.jobs,...o.research]){x.title=await T(x.title);x.points=await T(x.points);x.date=dateTo(x.date,to)}
    for(const x of o.edu){x.title=await T(x.title);x.place=await T(x.place);x.date=dateTo(x.date,to)}
    // Daftar nama teknologi dibiarkan; hanya yang berisi kalimat diterjemahkan.
    for(const x of o.skills){x.cat=await T(x.cat);if(/\b(dan|dengan|untuk|dari|dasar|and|with|for|from|basic)\b/i.test(x.items))x.items=await T(x.items)}
  }finally{tr?.destroy?.()}
  return{cv:o,auto:!!tr};
}
