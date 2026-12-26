'use strict';
const KEY='cv-generator-v1',$=s=>document.querySelector(s);
const clone=o=>JSON.parse(JSON.stringify(o));
const esc=s=>String(s??'').replace(/[&<>"']/g,c=>'&#'+c.charCodeAt(0)+';');
const lines=s=>String(s||'').split('\n').map(x=>x.replace(/^\s*[•\-*–]\s+/,'').trim()).filter(Boolean);
const url=s=>/^https?:\/\//i.test(s)?s:'https://'+s;

const ORDER={foto:['summary','jobs','research','edu','certs','lang','skills'],ats:['summary','skills','jobs','research','edu','certs','lang']};
const LISTS={jobs:'Pengalaman',research:'Penelitian / proyek',edu:'Pendidikan',skills:'Kelompok keahlian'};
const DEF={summary:'Profil',jobs:'Pengalaman Kerja',research:'Penelitian',edu:'Pendidikan & Pelatihan',certs:'Sertifikasi',lang:'Bahasa',skills:'Keahlian'};
const BLANK={label:'CV baru',lang:'id',template:'foto',scale:{foto:100,ats:100},order:ORDER,hide:{},titles:DEF,name:'',role:'',phone:'',email:'',location:'',linkedin:'',website:'',qr:'',summary:'',jobs:[],research:[],edu:[],certs:'',lang_text:'',raw:'',skills:[]};
const NEW={jobs:{title:'',place:'',date:'',points:''},research:{title:'',place:'',date:'',points:''},edu:{title:'',place:'',date:''},skills:{cat:'',items:''}};
const uid=()=>'cv-'+Date.now().toString(36)+Math.random().toString(36).slice(2,6);

/* ---------- data ---------- */
// Lengkapi data lama/impor supaya bentuknya selalu utuh.
function fix(c){
  const o=clone(BLANK),obj=v=>v&&typeof v==='object'&&!Array.isArray(v)?v:{};c=obj(c);
  for(const k in o){
    if(typeof o[k]==='string'){if(c[k]!=null)o[k]=String(c[k])}
    else if(Array.isArray(o[k])){if(Array.isArray(c[k]))o[k]=c[k].map(x=>({...NEW[k],...obj(x)}))}
    else if(k!=='order')o[k]={...o[k],...obj(c[k])};
  }
  for(const t in ORDER){
    const a=Array.isArray(c.order?.[t])?c.order[t].filter((k,i,l)=>ORDER[t].includes(k)&&l.indexOf(k)===i):[];
    o.order[t]=[...a,...ORDER[t].filter(k=>!a.includes(k))];
    o.scale[t]=Math.min(115,Math.max(80,+o.scale[t]||100));
  }
  if(!ORDER[o.template])o.template='foto';
  o.id=String(c.id||uid());return o;
}
function normalize(d){
  if(!d||!Array.isArray(d.cvs)||!d.cvs.length)throw Error('format');
  const p=d.photo||{},src=/^data:image\//.test(p.src||'')?p.src:'',n=(v,x)=>Number.isFinite(+v)&&v!=null?+v:x;
  const cvs=d.cvs.map(fix),seen=new Set();cvs.forEach(c=>{if(seen.has(c.id))c.id=uid();seen.add(c.id)});
  return{photo:{src,x:n(p.x,50),y:n(p.y,22),zoom:n(p.zoom,100)},cvs,cur:cvs.some(c=>c.id===d.cur)?d.cur:cvs[0].id};
}
let db,undo=[],loadError=false;
try{const raw=localStorage.getItem(KEY);db=normalize(raw?JSON.parse(raw):SEED)}
catch(e){loadError=true;db=normalize(SEED)}
const cur=()=>db.cvs.find(c=>c.id===db.cur);
let timer;
function save(){
  try{localStorage.setItem(KEY,JSON.stringify(db));return true}
  catch(e){toast('Gagal menyimpan di browser. Klik Cadangkan supaya data tidak hilang.');return false}
}
function changed(){save();clearTimeout(timer);timer=setTimeout(render,120)}
function snap(){undo.push(JSON.stringify(db));if(undo.length>20)undo.shift();$('#undo').disabled=false}
let tt;function toast(m,keep){const t=$('#toast');t.textContent=m;t.hidden=false;clearTimeout(tt);if(!keep)tt=setTimeout(()=>t.hidden=true,8000)}

/* ---------- formulir ---------- */
const open=new Set(['id']);
const get=p=>p.split('.').reduce((o,k)=>o?.[k],cur());
function put(p,v){const k=p.split('.'),l=k.pop();k.reduce((o,x)=>o[x],cur())[l]=v}
const field=(l,p,area)=>`<label class="f">${l}${area?`<textarea data-p="${p}" rows="4">${esc(get(p))}</textarea>`:`<input data-p="${p}" value="${esc(get(p))}">`}</label>`;
const btn=(act,arg,txt,label)=>`<button type="button" class="mini" data-act="${act}" data-arg="${arg}" aria-label="${label}" title="${label}">${txt}</button>`;
const box=(key,title,body,ctl='',off,cls='')=>`<details data-key="${key}" class="${cls} ${off?'off':''}" ${open.has(key)?'open':''}><summary><span class="t">${title}</span>${ctl}</summary><div class="body">${body}</div></details>`;
const ITEM={
  jobs:p=>field('Posisi',p+'.title')+`<div class="two">${field('Perusahaan, kota',p+'.place')}${field('Periode',p+'.date')}</div>`+field('Poin (satu baris satu poin)',p+'.points',1),
  edu:p=>field('Jurusan / program',p+'.title')+`<div class="two">${field('Institusi, nilai',p+'.place')}${field('Periode',p+'.date')}</div>`,
  skills:p=>field('Kelompok',p+'.cat')+field('Isi',p+'.items',1)};
ITEM.research=ITEM.jobs;
function form(){
  const c=cur(),y=$('#form').scrollTop,ph=db.photo,ord=c.order[c.template];
  const sec=k=>{
    const t=field('Judul bagian','titles.'+k);
    if(k==='summary')return t+field('Isi','summary',1);
    if(k==='certs')return t+field('Sertifikat (satu baris satu sertifikat)','certs',1);
    if(k==='lang')return t+field('Isi','lang_text',1);
    return t+c[k].map((x,i)=>{const p=k+'.'+i,n=x.title||x.cat||'(belum diisi)';
      return box(p,esc(n+(x.place&&k!=='edu'?' · '+x.place.split(',')[0]:'')),ITEM[k](p),
        btn('up',p,'↑','Naikkan')+btn('down',p,'↓','Turunkan')+btn('toggle',p,x.off?'Tampilkan':'Sembunyikan',x.off?'Tampilkan di CV':'Sembunyikan dari CV')+btn('rm',p,'✕','Hapus'),x.off,'item')}).join('')
      +`<button type="button" data-act="add" data-arg="${k}">+ ${LISTS[k]}</button>`};
  const range=(l,k,a,b)=>`<label class="f">${l}<input type="range" data-photo="${k}" min="${a}" max="${b}" value="${ph[k]}"></label>`;
  $('#form').innerHTML=
    box('id','Data diri',field('Nama CV ini (hanya label di aplikasi)','label')+field('Nama lengkap','name')+field('Posisi yang dituju','role')
      +`<div class="two">${field('Telepon','phone')}${field('Email','email')}${field('Lokasi','location')}${field('LinkedIn','linkedin')}${field('Website','website')}${field('Link QR (kosongkan bila tidak perlu)','qr')}</div>`)
    +box('photo','Foto',`<div class="photo">${ph.src?`<img src="${esc(ph.src)}" alt="Foto saat ini">`:''}<div><div class="row"><button type="button" data-act="photo">${ph.src?'Ganti foto':'Pilih foto'}</button>${ph.src?'<button type="button" data-act="nophoto">Hapus foto</button>':''}</div>${ph.src?range('Perbesar','zoom',100,250)+range('Geser vertikal','y',0,100)+range('Geser horizontal','x',0,100):''}</div></div><p class="f">Foto dipakai bersama oleh semua CV dan hanya tampil di template dengan foto.</p>`)
    +ord.map((k,i)=>box(k,esc(c.titles[k]||DEF[k]),sec(k),
      btn('sup',k,'↑','Naikkan bagian')+btn('sdown',k,'↓','Turunkan bagian')+btn('shide',k,c.hide[k]?'Tampilkan':'Sembunyikan',c.hide[k]?'Tampilkan bagian':'Sembunyikan bagian'),c.hide[k])).join('')
    +(c.raw?box('raw','Teks asli dari file',`<p class="f">Untuk mencocokkan hasil unggahan. Tidak ikut tercetak.</p>`+field('Teks terbaca','raw',1)+'<button type="button" data-act="noraw">Hapus teks asli</button>'):'');
  $('#form').scrollTop=y;
  $('#pick').innerHTML=db.cvs.map(x=>`<option value="${esc(x.id)}" ${x.id===c.id?'selected':''}>${esc(x.label||'(tanpa nama)')}</option>`).join('');
  document.querySelectorAll('[data-tpl]').forEach(b=>b.setAttribute('aria-pressed',b.dataset.tpl===c.template));
  $('#scale').value=c.scale[c.template];$('#undo').disabled=!undo.length;$('#tr').textContent=c.lang==='en'?'Buat versi Indonesia':'Buat versi Inggris';
}
const redraw=()=>{form();render()};

/* ---------- template ---------- */
const I={
 phone:'<path d="M5 3h4l2 5-2.5 1.5a11 11 0 0 0 5 5L15 12l5 2v4a2 2 0 0 1-2 2A15 15 0 0 1 3 5a2 2 0 0 1 2-2z"/>',
 mail:'<rect x="3" y="5" width="18" height="14" rx="1.5"/><path d="M3 7l9 6 9-6"/>',
 home:'<path d="M3 11.5L12 4l9 7.5M5.500 10v10h13V10M10 20v-6h4v6"/>',
 link:'<path d="M10 14a4 4 0 0 0 6 .5l3-3a4 4 0 0 0-6-6l-1 1M14 10a4 4 0 0 0-6-.5l-3 3a4 4 0 0 0 6 6l1-1"/>',
 globe:'<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3c3 3 3 15 0 18M12 3c-3 3-3 15 0 18"/>',
 summary:'<circle cx="12" cy="8" r="4"/><path d="M4 21c0-9 16-9 16 0"/>',
 jobs:'<rect x="3" y="7" width="18" height="13" rx="1.5"/><path d="M9 7V4h6v3M3 13h18"/>',
 research:'<circle cx="10" cy="10" r="6"/><path d="M14.500 14.500L21 21"/>',
 edu:'<path d="M12 4l10 5-10 5L2 9zM6 11.5V17c3 3 9 3 12 0v-5.500"/>',
 certs:'<circle cx="12" cy="9" r="6"/><path d="M8.500 14L7 22l5-3 5 3-1.500-8"/>',
 skills:'<circle cx="12" cy="12" r="3.500"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.800 2.800M16.200 16.200L19 19M19 5l-2.800 2.800M7.800 16.200L5 19"/>',
 lang:'<path d="M3 4h18v13H10l-5 4v-4H3z"/>'};
const ic=n=>`<svg class="i" viewBox="0 0 24 24">${I[n]}</svg>`;
const a=(h,t)=>`<a href="${esc(h)}">${esc(t)}</a>`;
function qr(text){let s='';try{QRCode.toString(text,{type:'svg',margin:0,errorCorrectionLevel:'M'},(e,r)=>{if(!e)s=r})}catch(e){}return s}
function shown(c,k){
  if(c.hide[k])return null;
  if(k==='summary')return c.summary.trim()||null;
  if(k==='lang')return c.lang_text.trim()||null;
  const l=k==='certs'?lines(c.certs):c[k].filter(x=>!x.off&&Object.entries(x).some(([n,v])=>n!=='off'&&String(v).trim()));
  return l.length?l:null;
}
// Tiap blok utuh di satu halaman; k=true berarti tidak boleh terpisah dari blok sesudahnya.
function blocks(c){
  const B=[],F=c.template==='foto',add=(h,k)=>B.push({h,k}),IN=F?'in':'';
  const mail=c.email&&a('mailto:'+c.email,c.email),li=c.linkedin&&a(url(c.linkedin),c.linkedin),web=c.website&&a(url(c.website),c.website);
  if(F){
    const p=db.photo,pos=`${p.x}% ${p.y}%`;
    add(`<div class="top">${p.src?`<div class="ph"><img src="${esc(p.src)}" alt="" style="object-position:${pos};transform-origin:${pos};transform:scale(${p.zoom/100})"></div>`:''}<div><h1>${esc(c.name)}</h1><p class="cv">Curriculum Vitae</p>${c.role?`<p class="role">${esc(c.role)}</p>`:''}</div></div>`);
    const ct=[['phone',esc(c.phone)],['mail',mail],['home',esc(c.location)],['link',li],['globe',web]].filter(x=>x[1]);
    if(ct.length)add(`<div class="ct">${ct.map(([i,t])=>`<span>${ic(i)}${t}</span>`).join('')}</div>`);
  }else add(`<h1>${esc(c.name)}</h1>${c.role?`<p class="role">${esc(c.role)}</p>`:''}<p>${[esc(c.location),esc(c.phone),mail].filter(Boolean).join(' | ')}</p><p>${[li,web].filter(Boolean).join(' | ')}</p>`);
  const pt=(t,last)=>`<div class="li ${IN} ${last?'':'ln'}">${F?'':'<i>•</i>'}${t}</div>`;
  const code=F&&c.qr.trim()&&qr(url(c.qr.trim())),qrBox=code?`<div class="qr"><div>${code}</div>${c.lang==='en'?'Scan for portfolio':'Pindai untuk portofolio'}</div>`:'';
  let qrDone=!qrBox;
  for(const k of c.order[c.template]){
    const v=shown(c,k);if(!v)continue;
    add(`<h2>${F?ic(k):''}<span>${esc(c.titles[k]||DEF[k])}</span></h2>`,true);
    if(k==='summary'||k==='lang')add(`<p class="${IN} pre ${k==='summary'?'just':''}">${esc(v)}</p>`);
    else if(k==='jobs'||k==='research')v.forEach((j,i)=>{const b=lines(j.points);
      add(`<div class="${IN} ${i?'gap':''}"><div class="hd"><h3>${esc(j.title)}</h3><span class="d">${esc(j.date)}</span></div>${j.place?`<p class="co">${esc(j.place)}</p>`:''}</div>`,b.length>0);
      b.forEach((x,n)=>add(pt(esc(x),n===b.length-1)))});
    else if(k==='edu')v.forEach((x,i)=>add(F?pt(`<div class="hd"><b>${esc(x.title)}</b><span class="d">${esc(x.date)}</span></div><p class="co">${esc(x.place)}</p>`,i===v.length-1)
      :`<div class="hd"><p><b>${esc(x.title)}</b>${x.place?', '+esc(x.place):''}</p><span class="d">${esc(x.date)}</span></div>`));
    else if(k==='certs'){if(F)for(let i=0;i<v.length;i+=2)add(`<div class="cols in">${v.slice(i,i+2).map(x=>`<div class="li">${esc(x)}</div>`).join('')}</div>`);else v.forEach(x=>add(pt(esc(x),true)))}
    else if(F){add(`<div class="bot in"><div class="g">${v.map(x=>`<div class="sk"><b>${esc(x.cat)}</b><span>${esc(x.items)}</span></div>`).join('')}</div>${qrBox}</div>`);qrDone=true}
    else v.forEach(x=>add(`<p>${x.cat?`<b>${esc(x.cat)}:</b> `:''}${esc(x.items)}</p>`));
  }
  if(!qrDone)add(`<div class="gap">${qrBox}</div>`);
  return B;
}
function render(){
  const c=cur(),s=c.scale[c.template]/100,cls=`page ${c.template}`,m=$('#measure'),B=blocks(c);
  $('#scaleOut').textContent=c.scale[c.template]+'%';
  document.title=`CV - ${c.name||'Tanpa nama'}${c.role?' - '+c.role.split('|')[0].trim():''} [${c.lang==='en'?'en-US':'id-ID'}]`;
  // Ukur tinggi asli tiap blok (tanpa zoom pratinjau), lalu bagi ke halaman A4.
  m.innerHTML=`<div class="${cls}" style="--s:${s};height:auto">${B.map(b=>`<div style="display:flow-root">${b.h}</div>`).join('')}</div>`;
  const pg=m.firstChild,cs=getComputedStyle(pg),mm=pg.offsetWidth/210,room=297*mm-parseFloat(cs.paddingTop)-parseFloat(cs.paddingBottom)-1;
  const H=[...pg.children].map(e=>e.getBoundingClientRect().height),out=[[]];let used=0,over=false;
  for(let i=0;i<B.length;){
    let j=i,h=H[i];while(B[j].k&&j+1<B.length)h+=H[++j];
    if(h>room)over=true;
    if(used&&used+h>room){out.push([]);used=0}
    for(;i<=j;i++)out.at(-1).push(B[i].h);used+=h;
  }
  m.innerHTML='';
  $('#pages').innerHTML=out.map(p=>`<div class="${cls}" style="--s:${s}">${p.map(h=>`<div style="display:flow-root">${h}</div>`).join('')}</div>`).join('');
  $('#info').textContent=over?'Ada bagian yang lebih panjang dari satu halaman dan terpotong. Kecilkan teks atau pecah isinya.':`${out.length} halaman`;
  fit();
}
function fit(){const v=$('#view'),p=$('#pages'),st=getComputedStyle(v),w=v.clientWidth-parseFloat(st.paddingLeft)-parseFloat(st.paddingRight);p.style.zoom=Math.min(1.25,w/(210*96/25.4))}

/* ---------- aksi ---------- */
const move=(l,i,d)=>{if(i+d<0||i+d>=l.length)return false;[l[i],l[i+d]]=[l[i+d],l[i]];return true};
const ACT={
  new(){snap();const o=cur(),c=fix({label:'CV baru',lang:o.lang,titles:o.titles,template:o.template});db.cvs.push(c);db.cur=c.id;open.add('id')},
  dup(){snap();const c=clone(cur());c.id=uid();c.label+=' (salinan)';db.cvs.push(c);db.cur=c.id},
  del(){if(db.cvs.length<2){toast('Minimal harus ada satu CV.');return false}if(!confirm(`Hapus "${cur().label}"?`))return false;snap();db.cvs=db.cvs.filter(c=>c.id!==db.cur);db.cur=db.cvs[0].id},
  undo(){if(undo.length)db=JSON.parse(undo.pop())},
  print(){render();document.fonts.ready.then(()=>print());return false},
  export(){const u=URL.createObjectURL(new Blob([JSON.stringify(db,null,1)],{type:'application/json'})),l=document.createElement('a');l.href=u;l.download=`cv-cadangan-${new Date().toLocaleDateString('sv')}.json`;l.click();setTimeout(()=>URL.revokeObjectURL(u),1000);return false},
  import(){$('#jsonFile').click();return false},
  upload(){$('#cvFile').click();return false},
  noraw(){snap();cur().raw=''},
  translate(){doTranslate();return false},
  photo(){$('#photoFile').click();return false},
  nophoto(){snap();db.photo.src=''},
  add(k){snap();cur()[k].push({...NEW[k]});open.add(k+'.'+(cur()[k].length-1))},
  rm(p){snap();const[k,i]=p.split('.');cur()[k].splice(i,1);shut(k)},
  toggle(p){snap();const x=get(p);x.off=!x.off},
  up(p){return mv(p,-1)},down(p){return mv(p,1)},
  sup(k){return smv(k,-1)},sdown(k){return smv(k,1)},
  shide(k){snap();cur().hide[k]=!cur().hide[k]}};
const shut=k=>[...open].forEach(o=>o.startsWith(k+'.')&&open.delete(o));
function mv(p,d){const[k,i]=p.split('.'),l=cur()[k];if(!l[+i+d])return false;snap();move(l,+i,d);shut(k)}
function smv(k,d){const l=cur().order[cur().template],i=l.indexOf(k);if(!l[i+d])return false;snap();move(l,i,d)}

document.addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  if(b.dataset.tpl){cur().template=b.dataset.tpl;save();return redraw()}
  const f=ACT[b.dataset.act];if(!f)return;
  e.preventDefault();const id=db.cur;
  if(f(b.dataset.arg)===false)return;
  if(id!==db.cur)[...open].forEach(o=>o.includes('.')&&open.delete(o));
  save();redraw();
});
$('#form').addEventListener('submit',e=>e.preventDefault());
$('#form').addEventListener('toggle',e=>{const k=e.target.dataset?.key;if(k)e.target.open?open.add(k):open.delete(k)},true);
$('#form').addEventListener('input',e=>{
  const t=e.target;
  if(t.dataset.photo)db.photo[t.dataset.photo]=+t.value;
  else if(t.dataset.p){put(t.dataset.p,t.value);if(t.dataset.p==='label')$('#pick').selectedOptions[0].textContent=t.value||'(tanpa nama)'}
  else return;
  changed();
});
$('#pick').addEventListener('change',e=>{db.cur=e.target.value;[...open].forEach(o=>o.includes('.')&&open.delete(o));save();redraw()});
$('#scale').addEventListener('input',e=>{cur().scale[cur().template]=+e.target.value;changed()});
$('#photoFile').addEventListener('change',e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  const u=URL.createObjectURL(f),im=new Image();
  im.onload=()=>{
    const r=Math.min(1,1000/Math.max(im.naturalWidth,im.naturalHeight)),cv=document.createElement('canvas');
    cv.width=Math.round(im.naturalWidth*r);cv.height=Math.round(im.naturalHeight*r);
    const x=cv.getContext('2d');x.fillStyle='#fff';x.fillRect(0,0,cv.width,cv.height);x.drawImage(im,0,0,cv.width,cv.height);
    URL.revokeObjectURL(u);snap();db.photo={src:cv.toDataURL('image/jpeg',.9),x:50,y:22,zoom:100};save();redraw()};
  im.onerror=()=>{URL.revokeObjectURL(u);toast('Foto tidak bisa dibaca. Pakai JPG, PNG, atau WebP.')};
  im.src=u;
});
// Pekerjaan lama (OCR, terjemahan) hanya satu dalam satu waktu; hasilnya selalu CV baru.
let busy=false;
async function job(fn){if(busy)return;busy=true;document.querySelectorAll('[data-act=upload],[data-act=translate]').forEach(b=>b.disabled=true);
  try{await fn(m=>toast(m,true))}finally{busy=false;document.querySelectorAll('[data-act=upload],[data-act=translate]').forEach(b=>b.disabled=false)}}
function addCv(o){snap();const c=fix({...o,id:uid()});db.cvs.push(c);db.cur=c.id;[...open].forEach(k=>k.includes('.')&&open.delete(k));open.add('id');const ok=save();redraw();return ok}
const doTranslate=()=>job(async say=>{
  const c=clone(cur()),to=c.lang==='en'?'id':'en';say('Menyiapkan terjemahan…');
  try{const r=await translateCv(c,to,say);r.cv.label=c.label.replace(/\s*\((ID|EN)\)$/i,'')+` (${to.toUpperCase()})`;
    if(addCv(r.cv))toast(r.auto?'Terjemahan jadi sebagai CV baru. Periksa lagi istilah teknis dan nama jabatannya.':'Browser ini belum punya penerjemah bawaan. CV baru dibuat dengan judul bagian dan tanggal yang sudah diganti; isinya perlu diterjemahkan sendiri. Coba Chrome versi terbaru di laptop.')}
  catch(e){console.warn(e);toast('Terjemahan gagal. CV asal tidak berubah.')}});
$('#cvFile').addEventListener('change',e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  job(async say=>{say('Membaca CV…');
    try{const o=await readCv(f,say);o.label=f.name.replace(/\.[^.]+$/,'');o.template=cur().template;
      if(addCv(o))toast(`Terbaca: ${o.jobs.length} pengalaman, ${o.edu.length} pendidikan, ${lines(o.certs).length} sertifikat, ${o.skills.length} kelompok keahlian. Periksa lagi isinya.`)}
    catch(err){console.warn(err);toast({jenis:'Pakai file PDF, DOCX, TXT, JPG, atau PNG.',kosong:'Tidak ada teks yang terbaca di file ini.',ocr:'OCR gagal dimuat. Cek koneksi internet lalu coba lagi.',gambar:'Gambar tidak bisa dibaca. Pakai JPG atau PNG.'}[err.message]||'File tidak bisa dibaca. Pastikan tidak rusak atau dikunci kata sandi.')}});
});
$('#jsonFile').addEventListener('change',async e=>{
  const f=e.target.files[0];e.target.value='';if(!f)return;
  try{const d=normalize(JSON.parse(await f.text()));if(!confirm(`Ganti semua data sekarang dengan ${d.cvs.length} CV dari cadangan?`))return;snap();db=d;if(save())toast('Data dipulihkan.');redraw()}
  catch(err){toast('File ini bukan cadangan CV yang valid.')}
});
addEventListener('resize',fit);
redraw();document.fonts.ready.then(render);document.fonts.addEventListener?.('loadingdone',render);
if(loadError)toast('Data tersimpan tidak terbaca, jadi yang tampil data awal.');
