(function(root){
  // ---------- ZIP (sin compresión) y DOCX ----------
  var T=null;
  function crc32(b){
    if(!T){T=[];for(var n=0;n<256;n++){var c=n;for(var k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;T[n]=c>>>0}}
    var c=0xFFFFFFFF;for(var i=0;i<b.length;i++)c=T[(c^b[i])&255]^(c>>>8);return (c^0xFFFFFFFF)>>>0;
  }
  function utf8(s){return new TextEncoder().encode(s)}
  function zip(files){
    var parts=[],central=[],offset=0;
    files.forEach(function(f){
      var nb=utf8(f.name),crc=crc32(f.data),sz=f.data.length;
      var lh=new Uint8Array(30+nb.length),dv=new DataView(lh.buffer);
      dv.setUint32(0,0x04034b50,true);dv.setUint16(4,20,true);dv.setUint16(6,0x0800,true);dv.setUint16(8,0,true);
      dv.setUint16(10,0,true);dv.setUint16(12,0x21,true);dv.setUint32(14,crc,true);dv.setUint32(18,sz,true);
      dv.setUint32(22,sz,true);dv.setUint16(26,nb.length,true);dv.setUint16(28,0,true);lh.set(nb,30);
      parts.push(lh,f.data);
      var ch=new Uint8Array(46+nb.length),cv=new DataView(ch.buffer);
      cv.setUint32(0,0x02014b50,true);cv.setUint16(4,20,true);cv.setUint16(6,20,true);cv.setUint16(8,0x0800,true);
      cv.setUint16(10,0,true);cv.setUint16(12,0,true);cv.setUint16(14,0x21,true);cv.setUint32(16,crc,true);
      cv.setUint32(20,sz,true);cv.setUint32(24,sz,true);cv.setUint16(28,nb.length,true);cv.setUint32(42,offset,true);
      ch.set(nb,46);central.push(ch);offset+=lh.length+sz;
    });
    var cs=0;central.forEach(function(c){cs+=c.length});
    var end=new Uint8Array(22),ev=new DataView(end.buffer);
    ev.setUint32(0,0x06054b50,true);ev.setUint16(8,files.length,true);ev.setUint16(10,files.length,true);
    ev.setUint32(12,cs,true);ev.setUint32(16,offset,true);
    var all=parts.concat(central,[end]),len=0;all.forEach(function(a){len+=a.length});
    var out=new Uint8Array(len),o=0;all.forEach(function(a){out.set(a,o);o+=a.length});return out;
  }
  function x(s){return String(s).replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'')}
  function run(t,o){
    o=o||{};var rp='';
    if(o.font)rp+='<w:rFonts w:ascii="'+o.font+'" w:hAnsi="'+o.font+'" w:cs="'+o.font+'"/>';
    if(o.b)rp+='<w:b/>';if(o.i)rp+='<w:i/>';
    if(o.color)rp+='<w:color w:val="'+o.color+'"/>';
    if(o.sz)rp+='<w:sz w:val="'+o.sz+'"/><w:szCs w:val="'+o.sz+'"/>';
    return '<w:r>'+(rp?'<w:rPr>'+rp+'</w:rPr>':'')+'<w:t xml:space="preserve">'+x(t)+'</w:t></w:r>';
  }
  function para(runs,o){
    o=o||{};var pp='';
    if(o.keep)pp+='<w:keepNext/>';
    if(o.shade)pp+='<w:shd w:val="clear" w:color="auto" w:fill="'+o.shade+'"/>';
    pp+='<w:spacing w:before="'+(o.before||0)+'" w:after="'+(o.after==null?80:o.after)+'"/>';
    return '<w:p><w:pPr>'+pp+'</w:pPr>'+runs+'</w:p>';
  }
  function img(id,rid,cx,cy){
    return '<w:p><w:pPr><w:spacing w:before="60" w:after="120"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0">'+
      '<wp:extent cx="'+cx+'" cy="'+cy+'"/><wp:docPr id="'+id+'" name="Imagen '+id+'"/>'+
      '<a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture">'+
      '<pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="'+id+'" name="img'+id+'.jpg"/><pic:cNvPicPr/></pic:nvPicPr>'+
      '<pic:blipFill><a:blip r:embed="'+rid+'"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill>'+
      '<pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="'+cx+'" cy="'+cy+'"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic>'+
      '</a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>';
  }
  function b64(s){var bin=atob(s),u=new Uint8Array(bin.length);for(var i=0;i<bin.length;i++)u[i]=bin.charCodeAt(i);return u}
  // data: {title, course, nombre, fecha, items:[{title,prompt,kind,text,imgs:[{b64,w,h}]}]}
  function buildDocx(data){
    var body='',files=[],rels='',n=0;
    body+=para(run(data.title,{b:1,sz:34,color:'1F3864'}),{after:60});
    body+=para(run(data.course,{color:'595959',sz:22}),{after:60});
    body+=para(run('Nombre: ',{b:1})+run(data.nombre||'(sin nombre)')+run('     Fecha: ',{b:1})+run(data.fecha||''),{after:240});
    data.items.forEach(function(it){
      body+=para(run(it.title,{b:1,sz:26,color:'2E74B5'}),{before:200,after:40,keep:1});
      if(it.prompt)body+=para(run(it.prompt,{i:1,color:'7F7F7F',sz:18}),{after:80,keep:1});
      var t=(it.text||'').replace(/\r/g,'').replace(/\t/g,'    ');
      var hasImg=it.imgs&&it.imgs.length;
      if(t.trim()){
        t.split('\n').forEach(function(line){
          if(it.kind==='code')body+=para(run(line,{font:'Consolas',sz:20}),{after:0,shade:'F2F2F2'});
          else body+=para(run(line),{after:60});
        });
      }else if(!hasImg){body+=para(run('(sin responder)',{i:1,color:'A6A6A6'}))}
      if(hasImg)it.imgs.forEach(function(im){
        n++;var maxW=5400000,cx=maxW,cy=Math.round(maxW*im.h/im.w);
        if(cy>7200000){cy=7200000;cx=Math.round(cy*im.w/im.h)}
        files.push({name:'word/media/image'+n+'.jpg',data:b64(im.b64)});
        rels+='<Relationship Id="rId'+(n+10)+'" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/image" Target="media/image'+n+'.jpg"/>';
        body+=img(n,'rId'+(n+10),cx,cy);
      });
    });
    var doc='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><w:document xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"><w:body>'+body+
      '<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="1134" w:right="1134" w:bottom="1134" w:left="1134" w:header="709" w:footer="709" w:gutter="0"/></w:sectPr></w:body></w:document>';
    var ct='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="jpg" ContentType="image/jpeg"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/></Types>';
    var rr='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="word/document.xml"/></Relationships>';
    var dr='<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships">'+rels+'</Relationships>';
    return zip([{name:'[Content_Types].xml',data:utf8(ct)},{name:'_rels/.rels',data:utf8(rr)},
      {name:'word/document.xml',data:utf8(doc)},{name:'word/_rels/document.xml.rels',data:utf8(dr)}].concat(files));
  }
  function buildPy(data){
    var out='# '+data.title+'\n# Nombre: '+(data.nombre||'')+'\n\n';
    data.items.forEach(function(it){
      var t=(it.text||'').replace(/\r/g,'');if(!t.trim())return;
      out+='# --- '+it.title+' ---\n';
      out+=(it.kind==='code'?t:t.split('\n').map(function(l){return '# '+l}).join('\n'))+'\n\n';
    });
    return out;
  }
  function slug(s){return String(s||'').normalize('NFD').replace(/[̀-ͯ]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'')}
  function fname(file,nombre){
    var base=file.replace(/\.py$/,''),n=slug(nombre)||'alumno';
    return base.indexOf('tunombre')>=0?base.replace('tunombre',n):base+'_'+n;
  }
  root.CyRDocx={buildDocx:buildDocx,buildPy:buildPy,fname:fname,zip:zip};
  if(typeof module!=='undefined')module.exports=root.CyRDocx;
  if(typeof document==='undefined')return;

  // ---------- Interfaz ----------
  var KEY='cyr-entrega-v1';
  function load(){try{return JSON.parse(localStorage.getItem(KEY))||{}}catch(e){return {}}}
  function toast(m){var t=document.getElementById('toast');if(!t)return;t.textContent=m;t.style.display='block';setTimeout(function(){t.style.display='none'},3200)}
  function persist(d){try{localStorage.setItem(KEY,JSON.stringify(d));return true}catch(e){toast('⚠️ No cabe en este navegador. Descarga tu entrega ya para no perderla.');return false}}
  function shrink(file,cb){
    var fr=new FileReader();
    fr.onload=function(){var im=new Image();im.onload=function(){
      var m=1100,s=Math.min(1,m/Math.max(im.width,im.height)),w=Math.round(im.width*s),h=Math.round(im.height*s);
      var c=document.createElement('canvas');c.width=w;c.height=h;var g=c.getContext('2d');
      g.fillStyle='#fff';g.fillRect(0,0,w,h);g.drawImage(im,0,0,w,h);
      cb({d:c.toDataURL('image/jpeg',0.72),w:w,h:h});
    };im.src=fr.result};
    fr.readAsDataURL(file);
  }
  document.querySelectorAll('.entrega').forEach(function(box){
    var key=box.dataset.key,db=load();db[key]=db[key]||{nombre:'',ans:{}};var st=db[key];
    var nom=box.querySelector('.en-nombre');nom.value=st.nombre||'';
    nom.addEventListener('input',function(){st.nombre=nom.value;persist(db)});
    box.querySelectorAll('.ex').forEach(function(ex){
      var i=ex.dataset.i,kind=ex.dataset.kind,ta=ex.querySelector('textarea'),th=ex.querySelector('.thumbs');
      st.ans[i]=st.ans[i]||{text:'',imgs:[]};var a=st.ans[i];
      if(ta){
        ta.value=a.text||'';
        ta.addEventListener('input',function(){a.text=ta.value;persist(db)});
        if(kind==='code')ta.addEventListener('keydown',function(e){
          if(e.key==='Tab'){e.preventDefault();var s=ta.selectionStart;ta.value=ta.value.slice(0,s)+'    '+ta.value.slice(ta.selectionEnd);ta.selectionStart=ta.selectionEnd=s+4;a.text=ta.value;persist(db)}});
      }
      function draw(){
        if(!th)return;th.innerHTML='';
        a.imgs.forEach(function(im,k){
          var d=document.createElement('div');d.className='th';
          var p=document.createElement('img');p.src=im.d;d.appendChild(p);
          var b=document.createElement('button');b.type='button';b.textContent='✕';b.title='Quitar';
          b.onclick=function(){a.imgs.splice(k,1);persist(db);draw()};d.appendChild(b);th.appendChild(d);
        });
      }
      function add(file){if(!file||!/^image\//.test(file.type))return;
        shrink(file,function(r){a.imgs.push(r);persist(db);draw();toast('📷 Captura añadida')})}
      if(kind==='img'){
        var f=ex.querySelector('input[type=file]');
        f.addEventListener('change',function(){Array.prototype.forEach.call(f.files,add);f.value=''});
        ex.addEventListener('paste',function(e){var it=(e.clipboardData||{}).items||[];
          for(var k=0;k<it.length;k++)if(it[k].type.indexOf('image')===0){add(it[k].getAsFile());e.preventDefault()}});
        draw();
      }
    });
    function collect(){
      var items=[];box.querySelectorAll('.ex').forEach(function(ex){
        var a=st.ans[ex.dataset.i]||{text:'',imgs:[]};
        items.push({title:ex.dataset.title,prompt:ex.dataset.prompt,kind:ex.dataset.kind,text:a.text||'',
          imgs:(a.imgs||[]).map(function(im){return {b64:im.d.split(',')[1],w:im.w,h:im.h}})});
      });
      return {title:box.dataset.title,course:box.dataset.course,nombre:st.nombre,
        fecha:new Date().toLocaleDateString('es-ES'),items:items};
    }
    function save(blob,name){var u=URL.createObjectURL(blob),l=document.createElement('a');l.href=u;l.download=name;
      document.body.appendChild(l);l.click();setTimeout(function(){URL.revokeObjectURL(u);l.remove()},500)}
    function need(){if(!(st.nombre||'').trim()){toast('✍️ Escribe primero tu nombre (sin apellidos)');nom.focus();return false}return true}
    box.querySelector('.en-dl').onclick=function(){
      if(!need())return;var d=collect();
      save(new Blob([CyRDocx.buildDocx(d)],{type:'application/vnd.openxmlformats-officedocument.wordprocessingml.document'}),CyRDocx.fname(box.dataset.file,st.nombre)+'.docx');
      toast('⬇️ Entrega descargada. Súbela a Google Classroom.');
    };
    var py=box.querySelector('.en-py');
    if(py)py.onclick=function(){if(!need())return;
      save(new Blob([CyRDocx.buildPy(collect())],{type:'text/x-python;charset=utf-8'}),CyRDocx.fname(box.dataset.file,st.nombre)+'.py')};
    box.querySelector('.en-clear').onclick=function(){
      if(!confirm('¿Borrar todas las respuestas y capturas de esta misión en este navegador?'))return;
      delete db[key];persist(db);location.reload()};
  });
})(typeof window!=='undefined'?window:globalThis);
