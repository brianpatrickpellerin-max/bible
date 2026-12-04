/* Optional Septuagint layer: native references, independent tokens and caches. */
window.createLXX=function(api){
  'use strict';
  const C=LXXCore,$=id=>document.getElementById(id),esc=api.esc,CACHE='bible-lxx-v1';
  const PLUS_MANIFEST='data/lxx-plus/manifest.5f24124c1d.json';
  const ENGLISH_MANIFEST='data/lxx-english/manifest.unified-module2.json';
  let englishManifest=null;
  const PACK_MANIFEST='data/lxx/manifest.de6f6944de.json';
  let active=false,mode='interlinear',manifest=null,plus=null,lex=null,reverse=null,pending=null,worker=null,seq=0,operation=0,current=null,lastResults=null,downloadBusy=false;
  const loaded=new Map(),waits=new Map();
  let gapResults=null;
  let scope='ot',bookFilter='',accents=false;
  try{active=localStorage.getItem('bl_lxx')==='1'&&(!location.hash||location.hash.startsWith('#lxx/'));mode=localStorage.getItem('bl_lxx_mode')||mode;}catch(e){}
  function save(){try{localStorage.setItem('bl_lxx',active?'1':'0');localStorage.setItem('bl_lxx_mode',mode);}catch(e){}badge();}
  // Search always covers all three sources; there is no separate LXX tab.
  function badge(){const el=$('lxxbadge');if(el)el.remove();}
  async function get(url){
    let c=null,r=null;try{c=await caches.open(CACHE);r=await c.match(url);}catch(e){}
    if(!r){r=await fetch(url);if(!r.ok)throw Error('Could not download the Greek data. Connect and try again.');if(c)await c.put(url,r.clone());}
    const bytes=new Uint8Array(await r.arrayBuffer());
    const text=bytes[0]===31&&bytes[1]===139?await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text():new TextDecoder().decode(bytes);
    return JSON.parse(text);
  }
  function ready(){return pending||(pending=(async()=>{
    manifest=C.canonicalManifest(await get(PACK_MANIFEST));lex=await get(manifest.lexicon);plus=await get(PLUS_MANIFEST);
    if(plus.base_lexicon!==manifest.lexicon)throw Error('Greek dictionary versions do not match. Reload while online.');
    C.supplement(lex,await get(plus.dictionary));englishManifest=await get(ENGLISH_MANIFEST).catch(()=>({books:{},unavailable:true}));return manifest;
  })().catch(e=>{pending=null;throw e;}));}
  function book(id){return manifest.books.find(b=>b.id===id);}
  async function data(id){if(loaded.has(id))return loaded.get(id);const b=book(id);if(!b)throw Error('Unknown Greek book.');const d=await get(b.file);d.extra=plus.books[id]?await get(plus.books[id]):{links:{},reviewed:{},brenton:{}};d.verses=d.verses.filter(([r])=>C.canonicalVerse(id,r));d.byref=new Map(d.verses.map(v=>[v[0],v[1]]));if(id==='esther-greek'&&d.byref.has('1:1s'))d.mapping['1:1s']={refs:['Esth 1:1'],method:'canonical correspondence'};
    const en=englishManifest.books[id];d.englishUnavailable=!!englishManifest.unavailable;
    if(en){try{if(en.base_file!==b.file)throw Error('English source and Greek text versions differ.');const source=await get(en.file);if(source.base_file!==b.file)throw Error('English source and Greek text versions differ.');d.english=source;}catch(e){d.englishUnavailable=true;}}
    if(!d.englishUnavailable)loaded.set(id,d);else if(englishManifest.unavailable)pending=null;return d;}
  const key=(b,r)=>b+' '+r;
  function split(k){const m=String(k||'').match(/^(.*) (\d+:\d+[a-z]*)$/);return m?{book:m[1],ref:m[2]}:current;}
  function name(b,r){const a=C.publicRef(b,r);return (a.book==='ezra'?'Ezra':a.book==='nehemiah'?'Nehemiah':book(b).name)+' '+a.ref;}
  function route(b,r){const a=C.publicRef(b,r);return '#lxx/'+a.book+'/'+encodeURIComponent(a.ref);}
  function reversePairs(ref){const pairs=(reverse[ref]||[]).filter(([b,r])=>!!book(b)&&C.canonicalVerse(b,r));return ref==='Esth 1:1'&&book('esther-greek')&&!pairs.some(([b,r])=>b==='esther-greek'&&r==='1:1s')?[...pairs,['esther-greek','1:1s']]:pairs;}
  function lxxName(b,r){return 'LXX '+name(b,r);}
  function activate(){active=true;save();}
  function deactivate(){active=false;current=null;operation++;seq++;save();}
  function state(t,ref){api.setView({t,ref,lxx:true});}
  function push(s,url,replace){history[replace?'replaceState':'pushState']({lxx:s},'',url);}
  function busy(text){state('busy');$('out').innerHTML=`<div class="msg">${esc(text||'Opening Greek Old Testament…')}</div>`;}
  function fail(e){state('none');$('out').innerHTML=`<div class="msg">${esc(e.message||String(e))}</div><a class="link" data-lxx-action="menu">Greek Old Testament options</a>`;}
  const run=fn=>Promise.resolve().then(fn).catch(fail);
  function text(tokens){return tokens.map(t=>t[0]).join(' ');}
  function refLink(b,r,label){return `<a class="li" href="${route(b,r)}" data-lxx-book="${esc(b)}" data-lxx-ref="${esc(r)}"><span class="t">${esc(label||name(b,r))}</span></a>`;}
  function words(tokens,interlinear,reviewed){return `<div class="${interlinear?'il':'vt'} lxxwords" dir="ltr">`+tokens.map((t,i)=>`<span class="w" data-lxx-word="${i}"><span class="o">${esc(t[0])}</span>${interlinear?`<span class="g">${esc(reviewed&&reviewed[i]||lex.lemmas[t[1]].short||lex.lemmas[t[1]].gloss||'—')}</span>`:''}</span>`).join(' ')+`</div>`;}
  function matchingEnglish(d,ref,tokens){const a=d.english&&d.english.verses[ref];return a&&a.length===tokens.length&&a.some(x=>x[1])&&a.every((x,i)=>C.surfaceKey(x[0])===C.surfaceKey(tokens[i][0]))?a:null;}
  const draftLabel='Literal English draft · awaiting further review';
  const missingEnglish=unavailable=>unavailable?'LXX English data couldn’t load. Try again when online.':'No aligned LXX English for this verse yet.';
  function isDraft(source,ref){return !!source&&(source.kind==='assistant-draft'||(source.draft_refs||[]).includes(ref));}
  function indices(a,order){return C.validOrder(order,a.length)||a.map((_,i)=>i);}
  function englishText(a,order){return a?indices(a,order).map(i=>a[i][1]||'…').join(' '):'';}
  function englishWords(a,order,unavailable){return a?'<div class="vt hl lxxwords" dir="ltr">'+indices(a,order).map(i=>`<span class="w" data-lxx-word="${i}" role="button" tabindex="0"><span class="g">${esc(a[i][1]||'…')}</span></span>`).join(' ')+'</div>':`<div class="note">${esc(missingEnglish(unavailable))}</div>`;}
  async function show(k,noPush){
    const id=++operation,p=split(k);if(!p)return;activate();api.closeSheet();busy();await ready();const d=await data(p.book);if(id!==operation)return;
    const tokens=d.byref.get(p.ref);if(!tokens)throw Error('That reference is not present in this Greek text. Use Books to choose its native chapter.');
    const reviewed=d.extra.reviewed[p.ref],english=matchingEnglish(d,p.ref,tokens);
    const displayOrder=english&&C.validOrder((d.english.orders||{})[p.ref],tokens.length);
    current={...p,tokens,reviewed,english,englishSource:d.english,displayOrder};state('verse',key(p.book,p.ref));
    if(!noPush)push(p,route(p.book,p.ref));
    $('q').value=lxxName(p.book,p.ref);
    let h=`<div class="verse lxxverse">${englishWords(english,displayOrder,d.englishUnavailable)}<div class="vref" data-lxx-action="chapter">${esc(lxxName(p.book,p.ref))}</div>`;
    if(english)h+=isDraft(d.english,p.ref)?`<div class="note">${draftLabel}</div>`:'<div class="note">English word renderings · Oleksii Vynokurov, bible.in.ua</div>';
    if(english&&english.some(x=>!x[1]))h+='<div class="note">Ellipses mark words with no English supplied in the source.</div>';
    if(book(p.book).partial)h+='<div class="note">Variant passages supplied by the source; this is not a separate complete Joshua text.</div>';
    h+=`<a class="link" data-lxx-action="compare">Compare Hebrew / English</a><a class="link" data-lxx-action="brenton">Brenton English Septuagint</a><div id="lxxcomparison"></div><div id="lxxbrenton"></div></div>`;
    h+=`<div class="seg"><a class="it" data-lxx-action="prev">Previous</a><a class="it" data-lxx-action="menu">Options</a><a class="it" data-lxx-action="next">Next</a></div>`;
    $('out').innerHTML=h;scrollTo(0,0);
  }
  async function chapter(k,noPush){
    const id=++operation,p=split(k);if(!p)return;activate();api.closeSheet();busy();await ready();const d=await data(p.book);if(id!==operation)return;
    const ch=p.ref.split(':')[0],rows=d.verses.filter(v=>v[0].split(':')[0]===ch);if(!rows.length)throw Error('This chapter is not present in this Greek text.');
    current={book:p.book,ref:rows[0][0]};state('chapter',key(p.book,rows[0][0]));
    if(!noPush)push({...current,chapter:true},route(p.book,rows[0][0])+'/chapter');
    $('out').innerHTML=`<div class="chap"><h2>${esc(lxxName(p.book,rows[0][0]).split(':')[0])}</h2>`+rows.map(([r,t])=>{const a=matchingEnglish(d,r,t);return `<p data-lxx-book="${p.book}" data-lxx-ref="${r}"><sup>${esc(C.publicRef(p.book,r).ref.split(':')[1])}</sup>${esc(a?englishText(a,(d.english.orders||{})[r]):missingEnglish(d.englishUnavailable))}${a&&isDraft(d.english,r)?`<span class="sub" style="display:block">${draftLabel}</span>`:''}</p>`;}).join('')+'<div class="sub" style="margin-top:28px">Ellipses mark words without supplied English. Tap a verse for word study.</div></div><div class="seg"><a class="it" data-lxx-action="chapter-prev">Previous chapter</a><a class="it" data-lxx-action="chapter-next">Next chapter</a></div>';scrollTo(0,0);
  }
  async function moveChapter(direction){
    if(!current)return;const b=book(current.book),ch=current.ref.split(':')[0],i=b.chapters.indexOf(ch),next=b.chapters[i+direction];
    if(next!==undefined)return chapter(key(b.id,next+':1'));
    const nb=manifest.books[manifest.books.indexOf(b)+direction];if(nb)return chapter(key(nb.id,direction>0?nb.first:nb.last));
  }
  function step(k,d){const p=split(k);const b=p&&loaded.get(p.book);if(!b)return null;const i=b.verses.findIndex(v=>v[0]===p.ref),v=b.verses[i+d];if(v)return key(p.book,v[0]);const bi=manifest.books.findIndex(b=>b.id===p.book),next=manifest.books[bi+d];return next?key(next.id,d>0?next.first:next.last):null;}
  async function move(d){if(!current)return;const next=step(key(current.book,current.ref),d);if(next)await show(next);}
  async function books(){api.closeSheet();await ready();activate();api.openSheet('<div class="st">Greek Old Testament · Rahlfs 1935</div><div class="grid bk">'+manifest.books.flatMap(b=>b.id==='2-esdras'?[{id:'ezra',name:'Ezra'},{id:'nehemiah',name:'Nehemiah'}]:[b]).map(b=>`<a class="it" data-lxx-choose="${b.id}">${esc(b.name)}</a>`).join('')+'</div>','books');}
  async function chapters(id){await ready();const b=id==='ezra'?{id,name:'Ezra',chapters:Array.from({length:10},(_,i)=>i+1)}:id==='nehemiah'?{id,name:'Nehemiah',chapters:Array.from({length:13},(_,i)=>i+1)}:book(id);if(!b)return;api.openSheet(`<div class="st">${esc(b.name)}</div><div class="grid">`+b.chapters.map(c=>`<a class="it" data-lxx-chapter="${id}" data-lxx-ch="${c}">${c==='0'?'Prologue':c}</a>`).join('')+'</div>','chapters');}
  async function fromMT(ref){
    await ready();if(!reverse)reverse=await get(manifest.mapping);const pairs=reversePairs(ref);
    if(!pairs.length){api.openSheet(`<div class="st">${esc(api.refName(ref))}</div><div class="row">No Greek counterpart is listed in the source mapping.</div><a class="it" data-lxx-action="books">Browse Greek books</a>`,'lxxmapping');return;}
    if(pairs.length===1)return show(key(...pairs[0]));
    api.openSheet(`<div class="st">Greek counterparts of ${esc(api.refName(ref))}</div>`+pairs.map(([b,r])=>refLink(b,r)).join(''),'lxxmapping');
  }
  async function select(newMode,ref){
    mode=newMode||mode;save();if(active&&current)return show(key(current.book,current.ref));
    if(ref)return fromMT(ref);activate();api.home();badge();
  }
  function mt(ref){deactivate();api.closeSheet();try{localStorage.setItem('bl_phtr','HLIT');}catch(e){}$('q').value=api.refName(ref);api.show(ref);}
  async function compare(){
    if(!current)return;const p={...current},id=operation;const d=await data(p.book),m=d.mapping[p.ref];const box=$('lxxcomparison');if(!box)return;
    if(!m||!m.refs.length){box.innerHTML='<div class="note">No Hebrew counterpart is listed for this Greek passage.</div>';return;}
    box.innerHTML='<div class="note">Opening corresponding passages…</div>';await api.waitFor('il').catch(()=>{});if(id!==operation)return;
    box.innerHTML=m.refs.map(r=>{const a=api.mtText(r);return `<div class="cmpv"><div class="vt">${esc(a.text||'No text available for this reference.')}</div><a class="vref" data-lxx-mt="${esc(r)}">${esc(api.refName(r))}</a><div class="vtr">${esc(a.name)}</div></div>`;}).join('')+`<div class="note">Verse correspondence from the source mapping${m.flag?' · '+esc(m.flag.replace(/-/g,' ')):''}. This does not establish individual word equivalence.</div>`;
  }
  async function brenton(){
    if(!current)return;api.closeSheet();const p={...current},id=operation,d=await data(p.book);if(id!==operation)return;
    const box=$('lxxbrenton');if(!box)return;const value=d.extra.brenton[p.ref];
    box.innerHTML=`<div class="cmpv"><div class="vtr">Brenton English Septuagint (1851) · ${esc(name(p.book,p.ref))}</div><div class="vt">${esc(value||'No Brenton verse with this reference is supplied for this text.')}</div><div class="note">Companion edition with its own wording and verse divisions. The same reference does not guarantee an exact correspondence with Rahlfs. This is not a word-by-word gloss.</div></div>`;
  }
  function menu(){
    api.openSheet('<div class="st">Options</div><a class="it" data-lxx-action="english-sources">Source English coverage</a>'+(current?'<a class="it" data-lxx-action="chapter">Open chapter</a><a class="it" data-lxx-action="compare">Compare corresponding passage</a><a class="it" data-lxx-action="brenton">Brenton English Septuagint</a><a class="it" data-lxx-action="copy">Copy verse</a><a class="it" data-lxx-action="image">Share as image</a>':'')+
      '<div class="gap"></div><a class="it" data-lxx-action="books">Books</a><a class="it" data-lxx-action="settings">Search and display settings</a><a class="it" data-lxx-action="download">Download Greek data</a><a class="it" data-lxx-action="gaps">Unresolved dictionary words</a><a class="it" data-lxx-action="sources">Sources and coverage</a>','tr');
  }
  async function settings(){await ready();api.openSheet('<div class="st">Text size</div><div class="seg"><a class="it" data-lxx-size="-2">Smaller</a><a class="it" data-lxx-size="2">Larger</a></div><div class="st">Search all Scripture</div><div class="note">Every search checks Hebrew OT, Greek OT and Greek NT. English searches supplied translations; LXX English coverage is still incomplete.</div>'+`<a class="it" data-lxx-action="accents">Exact accents: ${accents?'on':'off'}</a><div class="note">Use a word or quoted phrase, a Strong’s number, or lemma:λόγος. Grammar filters apply only where grammatical data is available.</div><a class="it" data-lxx-action="menu">Back</a>`,'set');
  }
  function getWorker(){if(worker)return worker;worker=new Worker('lxx-worker.js');worker.onmessage=e=>{
    const m=e.data;if(m.id!==seq)return;if(m.type==='progress'){const el=$('lxxprogress');if(el)el.textContent=`Searching ${m.done} of ${m.total} Greek OT texts…`;return;}
    const w=waits.get(m.id);if(!w)return;waits.delete(m.id);m.type==='error'?w.reject(Error(m.message)):w.resolve(m);
  };worker.onerror=()=>{for(const w of waits.values())w.reject(Error('Greek search could not start. Reload the page and try again.'));waits.clear();worker.terminate();worker=null;};return worker;}
  async function ntSearch(q){
    await api.waitFor('il');const rows=[],byCode=new Map();
    lex.lemmas.forEach(l=>l.entries.forEach(e=>{const code=C.strong(e.strong);if(!code)return;if(!byCode.has(code))byCode.set(code,new Set());byCode.get(code).add(C.normal(l.lemma));}));
    const greek=/[\u0370-\u03ff\u1f00-\u1fff]/,original=q.greek||/[א-ת]/.test(q.words.join(''));
    for(const [r,t] of Object.entries(api.data.il)){
      if(!t.length)continue;const corpus=greek.test(t[0][0])?'Greek NT':'Hebrew OT';let hits=0;
      for(const w of t){const code=C.strong(w[4]||''),lemmas=byCode.get(code)||new Set();
        if(q.terms.every(([k,v])=>k==='strong'?code===C.strong(v):k==='lemma'?lemmas.has(C.normal(v)):false))hits++;}
      if(q.terms.length&&!hits)continue;
      const stream=t.flatMap(w=>{const part=C.words(original?w[0]:(w[1]||''),q.accents);return part.length?part:[null];});
      if(q.words.length){if(q.phrase){let yes=false;for(let i=0;i<=stream.length-q.words.length;i++)if(q.words.every((w,j)=>stream[i+j]===w)){yes=true;break;}if(!yes)continue;}else if(!q.words.every(w=>stream.includes(w)))continue;}
      const englishWords=t.map(w=>w[1]||'');
      rows.push({mt:r,corpus,englishWords,english:englishWords.join(' '),hits:q.terms.length?hits:0});
    }
    return rows;
  }
  async function search(query,noPush,study){
    const id=++operation;current=null;activate();api.closeSheet();busy('Searching Scripture…');await ready();if(id!==operation)return;
    const q=C.query(query,accents);if(!q.words.length&&!q.terms.length)throw Error('Type a Greek word, an English gloss or a dictionary search.');
    $('q').value=query;
    if(!noPush)push({query,study:!!study},'#lxx/search/'+encodeURIComponent(query));
    $('out').innerHTML='<div class="msg" id="lxxprogress">Preparing Greek search…</div>';
    const searchScope='both',appliedBook='',ntPromise=ntSearch(q);
    let result={rows:[],occurrences:0};
    if(searchScope!=='nt'){
      for(const old of waits.values())old.resolve({cancelled:true});waits.clear();
      const n=++seq;result=await new Promise((resolve,reject)=>{waits.set(n,{resolve,reject});getWorker().postMessage({type:'search',id:n,query,book:appliedBook,accents,english:true,englishManifest:ENGLISH_MANIFEST});});
    }
    const nt=await ntPromise;if(id!==operation||result.cancelled)return;
    const groups=[nt.filter(x=>x.corpus==='Hebrew OT'),result.rows,nt.filter(x=>x.corpus==='Greek NT')],rows=[];
    for(let i=0;i<Math.max(...groups.map(g=>g.length));i++)for(const g of groups)if(g[i])rows.push(g[i]);
    state('phrase');lastResults={query,rows,shown:0};
    const n=result.rows.length,ntn=nt.filter(x=>x.corpus==='Greek NT').length,otn=nt.length-ntn;
    let header=`<div class="study"><div class="big">${esc(query)}</div><div class="stat">${otn} Hebrew OT verses · ${n} Greek OT verses · ${ntn} Greek NT verses</div>`;
    if(result.sourceEnglish){const c=result.englishCoverage,total=manifest.counts.verses;
      const status=c.missingManifest?'LXX English data couldn’t load.':`${c.searchable.toLocaleString()} of ${total.toLocaleString()} Greek OT verse records were searchable in English (${c.draft.toLocaleString()} draft${c.draft===1?'':'s'}, ${c.partial.toLocaleString()} with missing words).${c.failedBooks?' Some English data couldn’t load.':''}`;
      header+=`<div class="note" role="status">${n||c.missingManifest?'':'<strong>No matches in the available LXX English.</strong> '}${status} A verse with no searchable English won’t appear here. Try an LXX reference or search the original Greek.</div>`;}
    if(q.terms.length&&searchScope!=='nt')header+=`<div class="sub">${result.occurrences} matching Greek OT words · alternate texts counted separately</div>`;
    if(q.terms.length&&result.forms){
      const details=(label,entries)=>'<details class="note"><summary>'+label+'</summary>'+entries.map(([w,n])=>`<div class="row">${esc(w)} · ${n}</div>`).join('')+'</details>';
      header+=details('Spelling forms',Object.entries(result.forms).sort((a,b)=>b[1]-a[1]));
      header+=details('Grammatical forms',Object.entries(result.parsing).sort((a,b)=>b[1]-a[1]).map(([p,n])=>[expandParsing(p),n]));
      header+=details('Occurrences by book',Object.entries(result.bookCounts).map(([b,n])=>[b==='ezra'?'Ezra':b==='nehemiah'?'Nehemiah':book(b).name,n]));
    }
    if(appliedBook)header+=`<div class="sub">Greek OT filter: ${esc(book(appliedBook).name)}</div>`;
    if(q.terms.some(t=>t[0]==='morph'||t[0]==='pos')&&searchScope!=='ot')header+='<div class="note">Grammar filters apply to Greek OT data; Greek NT grammar search is not available here.</div>';
    header+='<a class="link" data-lxx-action="english-sources">English source and coverage</a><a class="link" data-lxx-action="settings">Search settings</a></div>';
    $('out').innerHTML=header+'<div id="lxxresults"></div><a class="link" id="lxxmore" data-lxx-action="more">More results</a>';
    more();scrollTo(0,0);
  }
  function more(){if(!lastResults)return;const r=lastResults,start=r.shown,rows=r.rows.slice(start,start+50);r.shown+=rows.length;
    $('lxxresults').insertAdjacentHTML('beforeend',rows.map((x,j)=>{const labels=x.englishWords||[],order=C.validOrder(x.displayOrder,labels.length)||labels.map((_,i)=>i),words=labels.length?order.map(i=>`<span class="result-word" role="button" tabindex="0" data-lxx-result-word="${start+j}" data-word-index="${i}">${esc(labels[i]||'…')}</span>`).join(' '):x.mt?'English translation not available yet.':esc(missingEnglish(x.englishUnavailable));
      const ref=x.mt?`<a class="r" data-lxx-mt="${esc(x.mt)}">${esc(api.refName(x.mt))}</a>`:`<a class="r" data-lxx-book="${esc(x.book)}" data-lxx-ref="${esc(x.ref)}">${esc(lxxName(x.book,x.ref))}</a>`;
      return `<div class="li"><span class="t">${words}</span>${ref}${x.draft?`<span class="sub">${draftLabel}</span>`:''}${labels.some(w=>!w)?'<span class="sub">Ellipses mark words without supplied English.</span>':''}</div>`;}).join(''));
    $('lxxmore').style.display=r.shown<r.rows.length?'block':'none';if(!r.rows.length)$('lxxresults').innerHTML='<div class="msg">No matching verses in the available searchable text.</div>';
  }
  async function gaps(noPush){
    const id=++operation;current=null;activate();api.closeSheet();busy('Opening dictionary coverage…');
    await ready();const counts=new Map();let wordCount=0;
    for(const b of manifest.books){const d=await get(b.file);if(id!==operation)return;
      for(const [ref,tokens] of d.verses){if(!C.canonicalVerse(b.id,ref))continue;
        for(const t of tokens){const lemma=lex.lemmas[t[1]];if(lemma&&!lemma.entries.length){counts.set(lemma.lemma,(counts.get(lemma.lemma)||0)+1);wordCount++;}}
      }
    }
    state('phrase');if(!noPush)push({gaps:true},'#lxx/gaps');$('q').value='';
    gapResults={rows:[...counts].sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])),shown:0};
    $('out').innerHTML=`<div class="study"><div class="big">Unresolved Greek words</div><div class="stat">${counts.size.toLocaleString()} lemmas · ${wordCount.toLocaleString()} word records</div><div class="note">No dictionary entry has been matched for these source lemmas. Tap a word to examine its Scripture occurrences. Counts include alternate texts separately. A missing match does not mean the Greek word has no known meaning.</div></div><div id="lxxgaps"></div><a class="link" id="lxxgapsmore" data-lxx-action="gaps-more">More words</a>`;
    moreGaps();scrollTo(0,0);
  }
  function moreGaps(){
    if(!gapResults||!$('lxxgaps'))return;const r=gapResults,rows=r.rows.slice(r.shown,r.shown+100);r.shown+=rows.length;
    $('lxxgaps').insertAdjacentHTML('beforeend',rows.map(([lemma,n])=>`<a class="li" data-lxx-lemma="${esc(lemma)}"><span class="t">${esc(lemma)}</span><span class="r">${n.toLocaleString()} word records</span></a>`).join(''));
    $('lxxgapsmore').style.display=r.shown<r.rows.length?'block':'none';
  }
  function expandParsing(s){const dict={fem:'feminine',masc:'masculine',neut:'neuter',nom:'nominative',gen:'genitive',dat:'dative',acc:'accusative',voc:'vocative',sg:'singular',pl:'plural',du:'dual',pres:'present',aor:'aorist',imperf:'imperfect',perf:'perfect',plup:'pluperfect',fut:'future',ind:'indicative',subj:'subjunctive',opt:'optative',imperat:'imperative',inf:'infinitive',part:'participle',act:'active',mid:'middle',pass:'passive'};return s.replace(/\b\w+\b/g,x=>dict[x]||x);}
  function quality(q){return typeof q==='number'?'Automated link · stability '+q.toFixed(4):q==='source-reviewed'?'Source-reviewed link':'Convention rule · '+q.replace(/^rule:/,'');}
  function validLink(link){const w=(api.data.il[link[1]]||[])[link[2]];return w&&C.hebrew(w[0])===link[4]?w:null;}
  async function word(i){const p=current,t=p&&p.tokens&&p.tokens[i];if(!t)return;const id=operation,l=lex.lemmas[t[1]];
    const d=await data(p.book),links=(d.extra.links[p.ref]||[]).filter(x=>x[0]===i);
    if(links.length)await api.waitFor('il');if(id!==operation)return;
    const counterparts=links.map(x=>{const w=validLink(x);return w?`<div class="row"><span dir="rtl">${esc(w[0])}</span> · ${esc(w[1]||'—')}<div class="sub">${esc(quality(x[3]))}</div><a data-lxx-mt="${esc(x[1])}">${esc(api.refName(x[1]))}</a></div>`:'';}).join('');
    api.openSheet(`<div class="wd"><div class="o">${esc(t[0])}</div><div class="lbl">Dictionary word</div><div class="row">${esc(l.lemma)}</div>`+
      (p.reviewed&&p.reviewed[i]?`<div class="lbl">Source-reviewed word gloss</div><div class="row">${esc(p.reviewed[i])}</div>`:'')+
      (p.english?`<div class="lbl">${isDraft(p.englishSource,p.ref)?'Literal English draft':'English interlinear · Oleksii Vynokurov'}</div><div class="row">${esc(p.english[i][1]||'The source leaves this word without an English gloss.')}</div>`+(p.englishSource.source_url&&p.english[i][2]?`<a class="link" href="${esc(p.englishSource.source_url)}#page=${p.english[i][2]}" target="_blank" rel="noopener">Source PDF · page ${p.english[i][2]}</a>`:''):'')+
      `<div class="lbl">Dictionary glosses</div><div class="row">${esc(l.gloss||'No dictionary entry matched. No meaning has been supplied.')}</div><div class="lbl">Parsing</div><div class="row">${esc(expandParsing(lex.morphs[t[2]])||'Not supplied')}</div><div class="sub">Source analysis · ${esc(lex.confidence[t[3]])} confidence · ${esc(lex.sources[t[4]].replace(/_/g,' '))}</div>`+
      l.entries.map(e=>`<div class="lbl">${esc(e.id)} · ${esc(e.head)}</div><div class="row">${esc(e.definition)}</div>`+(e.source?`<div class="sub">${esc(e.source)}</div>`:'')).join('')+
      `<div class="lbl">Hebrew counterparts</div>${counterparts||'<div class="row">No usable word link is supplied. This alone does not establish an omission.</div>'}<div class="note">Hebrew glosses describe the Hebrew words. Automated stability measures reproducibility, not correctness. A word link does not make two words interchangeable.</div></div>`+`<a class="it" data-lxx-lemma="${esc(l.lemma)}">Every occurrence of this dictionary word · Greek OT and NT</a><a class="it" data-lxx-spelling="${esc(t[0])}">Same spelling</a>`,'word');
  }
  async function hebrewLinks(ref,index){
    const id=operation;api.closeSheet();await ready();await api.waitFor('il');if(!reverse)reverse=await get(manifest.mapping);
    const rows=[];for(const [b,r] of reversePairs(ref)){const d=await data(b);for(const x of d.extra.links[r]||[]){
      if(x[1]!==ref||x[2]!==index||!validLink(x))continue;
      const t=(d.byref.get(r)||[])[x[0]];if(t)rows.push(refLink(b,r,t[0]+' · '+name(b,r))+`<div class="sub">${esc(quality(x[3]))}</div>`);
    }}
    if(id!==operation)return;api.openSheet(`<div class="st">Greek counterparts · ${esc(api.refName(ref))}</div>`+rows.join('')+(rows.length?'':'<div class="row">No usable word link is supplied for this Hebrew word.</div>')+'<div class="note">Source word links, including automated alignments. A word link does not establish identical meaning.</div>','lxxlinks');
  }
  async function sources(){await ready();api.openSheet(`<div class="st">Greek Old Testament · Rahlfs 1935</div><div class="row">${manifest.books.length} text files · ${manifest.counts.verses.toLocaleString()} verse records in the canonical Old Testament. Alternate forms of canonical books have separate identities.</div><div class="row">Greek transcription and morphology: Seth Kushniryk / Open Scriptorium, derived from the Eliran Wong digital edition. Morphology includes automated and reviewed analysis; confidence is retained on every word.</div><a class="it" href="https://github.com/OpenScriptorium/lxx-morph" target="_blank" rel="noopener">Morphology source</a><div class="row">Dictionary: STEPBible TBESG, based on work at Tyndale House Cambridge. Glosses describe dictionary words; they are not verified contextual translations. Missing entries remain blank.</div><a class="it" href="https://github.com/STEPBible/STEPBible-Data" target="_blank" rel="noopener">Dictionary and mapping sources</a><div class="row">Verse mapping and word links: Open Scriptorium, incorporating STEPBible TVTMS. Word links retain their automated stability, convention-rule or source-reviewed status. Hebrew token positions were checked against Open Scriptures Hebrew Bible and this website.</div><div class="row">Additional dictionary headwords: STEPBible TIPNR name equivalents and LSJ9 / Francisco Riordan, CC BY 4.0. Name equivalents are not etymological meanings. Brenton English Septuagint (1851), public domain, is a companion edition.</div><a class="it" href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0 · data licence</a><a class="it" href="LXX-SOURCES.md" target="_blank">Source revisions and conversion details</a>`,'lxxsources');}
  async function englishSources(){await ready();
    const filtered=new Map();await Promise.all(manifest.books.filter(b=>C.additions[b.id]&&englishManifest.books[b.id]).map(async b=>{const d=await data(b.id);let listed=0,draft=0;for(const [r,t] of d.verses){if(matchingEnglish(d,r,t)){listed++;if(isDraft(d.english,r))draft++;}}filtered.set(b.id,{listed,draft,unavailable:d.englishUnavailable});}));
    api.openSheet('<div class="st">Greek Old Testament English coverage</div><div class="row">English search only covers the word renderings and drafts listed here. Some renderings have gaps. The other verses are still available by reference.</div>'+(englishManifest.unavailable?`<div class="row">${esc(missingEnglish(true))}</div>`:manifest.books.map(b=>{const source=englishManifest.books[b.id],counts=source?.counts||{},local=filtered.get(b.id),listed=local?.listed??(counts.accepted_verses||0),total=(counts.site_verses??b.verses)-(C.additions[b.id]||0),draft=local?.draft??(counts.draft_verses||0);
      return `<div class="row">${esc(b.name)} · ${listed?`${listed.toLocaleString()} with aligned English${Number.isInteger(total)?` · ${Math.max(0,total-listed).toLocaleString()} without`:''}${draft?` · ${draft.toLocaleString()} draft${draft===1?'':'s'} awaiting review`:''}`:local?.unavailable?'LXX English data couldn’t load.':'No aligned English yet'}</div>`+(source?.source_url?`<a class="it" href="${esc(source.source_url)}" target="_blank" rel="noopener">Source PDF</a>`:'');}).join(''))+'<div class="note">An ellipsis marks an English label missing in the source. The module is adapted by selecting matching passages and displaying their English word renderings.</div><a class="it" href="https://www.bible.in.ua/" target="_blank" rel="noopener">Oleksii Vynokurov · bible.in.ua</a><a class="it" href="https://creativecommons.org/licenses/by-nc/4.0/" target="_blank" rel="noopener">English module licence · CC BY-NC 4.0</a><a class="it" href="https://www.bible.in.ua/underl/SUPP/use_en.htm" target="_blank" rel="noopener">Source terms</a>','englishsources');}
  async function download(){
    if(downloadBusy){api.toast('The Greek download is already running');return;}downloadBusy=true;api.closeSheet();
    try{if(typeof caches==='undefined')throw Error('Offline storage is unavailable. Open the website over HTTPS or check your browser storage settings.');
      await ready();englishManifest=await get(ENGLISH_MANIFEST);const urls=[PACK_MANIFEST,PLUS_MANIFEST,ENGLISH_MANIFEST,manifest.lexicon,plus.dictionary,manifest.mapping,...manifest.books.map(b=>b.file),...manifest.books.map(b=>plus.books[b.id]),...manifest.books.map(b=>englishManifest.books[b.id]?.file)].filter(Boolean);
      api.openSheet(`<div class="st">Download Greek Old Testament</div><div class="row">Canonical Greek texts, dictionaries, word links, source English and Brenton English</div><div id="lxxdownload" class="row">Preparing…</div>`,'lxxdownload');
      const cache=await caches.open(CACHE);let i=0,done=0;
      const task=async()=>{while(i<urls.length){const u=urls[i++];await get(u);done++;const el=$('lxxdownload');if(el)el.textContent=`${done} of ${urls.length} files verified`;}};
      await Promise.all([task(),task()]);for(const u of urls)if(!await cache.match(u))throw Error('The download could not be saved completely. Free some storage and try again.');
      for(const [id,d] of loaded){const b=englishManifest.books[id];if(b&&b.base_file===book(id).file)d.english=await get(b.file);}
      let offlineShell=false;try{const reg=await navigator.serviceWorker.ready;offlineShell=!!(reg.active&&navigator.serviceWorker.controller);}catch(e){}
      const el=$('lxxdownload');if(el)el.textContent=offlineShell?'Greek pack complete. Reopen from your Home Screen and test in airplane mode.':'Greek pack saved. Reload online once to activate offline website support.';
      if(navigator.storage&&navigator.storage.persist)navigator.storage.persist().catch(()=>{});
    }finally{downloadBusy=false;}
  }
  async function copy(){if(!current||!current.english){api.toast('English translation is not available yet');return;}const credit=isDraft(current.englishSource,current.ref)?'':'\nEnglish word renderings: Oleksii Vynokurov, https://www.bible.in.ua/ · CC BY-NC 4.0';const s=englishText(current.english,current.displayOrder)+'\n'+lxxName(current.book,current.ref)+credit;try{await navigator.clipboard.writeText(s);api.toast('Copied');}catch(e){prompt('Copy this:',s);}}
  async function image(){if(!current||!current.english){api.toast('English translation is not available yet');return;}const canvas=document.createElement('canvas');canvas.width=1080;canvas.height=1080;const ctx=canvas.getContext('2d');ctx.fillStyle='#000';ctx.fillRect(0,0,1080,1080);ctx.fillStyle='#f2f2f2';ctx.textAlign='center';let lines=[],size=62;
    for(;size>=20;size-=2){ctx.font=size+'px sans-serif';lines=[];let line='';for(const w of englishText(current.english,current.displayOrder).split(' ')){if(line&&ctx.measureText(line+' '+w).width>900){lines.push(line);line=w;}else line+=(line?' ':'')+w;}if(line)lines.push(line);if(lines.length*size*1.5<740)break;}
    let y=150+(740-lines.length*size*1.5)/2;for(const l of lines){ctx.fillText(l,540,y);y+=size*1.5;}ctx.font='30px sans-serif';ctx.fillText(lxxName(current.book,current.ref),540,930);ctx.font='24px sans-serif';ctx.fillText('Septuagint · Rahlfs 1935',540,970);if(!isDraft(current.englishSource,current.ref)){ctx.font='20px sans-serif';ctx.fillText('English: Oleksii Vynokurov · bible.in.ua · CC BY-NC 4.0',540,1010);}
    const blob=await new Promise(r=>canvas.toBlob(r));if(!blob)throw Error('Could not create verse image.');const f=new File([blob],'septuagint-verse.png',{type:'image/png'});
    if(navigator.canShare&&navigator.canShare({files:[f]})){await navigator.share({files:[f]}).catch(()=>{});}else{const url=URL.createObjectURL(blob);api.openSheet('<img id="lxxshare" alt="Greek verse image"><a class="it" id="lxxsave" download="septuagint-verse.png">Save picture</a>','share');$('lxxshare').src=url;$('lxxsave').href=url;setTimeout(()=>URL.revokeObjectURL(url),120000);}
  }
  async function render(q,noPush){
    const explicit=/^lxx\s+/i.test(q);q=q.replace(/^lxx\s+/i,'').trim();await ready();
    const m=q.match(/^(.+?)\s+(\d+)(?::(\d+[a-z]*))?$/i);
    if(m){const wanted=C.normal(m[1]);
      if(['ezra','neh','nehemiah'].includes(wanted)){const p=C.internalRef(wanted==='ezra'?'ezra':'nehemiah',m[2]+':'+(m[3]||'1'));if(!p)throw Error('That reference is not in the selected book.');return m[3]?show(key(p.book,p.ref),noPush):chapter(key(p.book,p.ref),noPush);}
      const matches=manifest.books.filter(b=>[b.id,b.name,b.prefix,...aliases(b.id)].some(n=>C.normal(n)===wanted));const b=matches.find(b=>b.id!=='2-esdras');
      if(b){const p=C.internalRef(b.id,m[2]+':'+(m[3]||'1'));if(m[3])return show(key(p.book,p.ref),noPush);return chapter(key(p.book,p.ref),noPush);}
      if(explicit&&m[3])throw Error('That reference is not part of the canonical Greek Old Testament.');}
    return search(q,noPush);
  }
  function aliases(id){return {'joshua-vaticanus-b':['Joshua','Josh'],'judges':['Judges','Judg'],'esther-greek':['Esther','Esth'],'psalms-lxx':['Psalms','Psalm','Ps'],'job-lxx':['Job'],'jeremiah-lxx':['Jeremiah','Jer'],'daniel':['Daniel','Dan'],'song-of-solomon':['Song of Songs','Song'],'1-samuel':['1Sam'],'2-samuel':['2Sam'],'1-kings':['1Kgs'],'2-kings':['2Kgs'],'1-chronicles':['1Chr'],'2-chronicles':['2Chr']}[id]||[];}
  function restore(){const hash=location.hash.slice(1);if(!hash.startsWith('lxx/'))return false;
    activate();const parts=hash.split('/');if(parts[1]==='gaps')run(()=>gaps(true));else if(parts[1]==='search')run(()=>search(decodeURIComponent(parts.slice(2).join('/')),true,!!(history.state&&history.state.lxx&&history.state.lxx.study)));
    else if(parts[2])run(()=>{const p=C.internalRef(parts[1],decodeURIComponent(parts[2]));if(!p||!C.canonicalVerse(p.book,p.ref))throw Error('That reference is not part of the canonical Greek Old Testament.');const canonicalUrl=route(p.book,p.ref)+(parts[3]==='chapter'?'/chapter':'');if(location.hash!==canonicalUrl)push({...p,chapter:parts[3]==='chapter'},canonicalUrl,true);return parts[3]==='chapter'?chapter(key(p.book,p.ref),true):show(key(p.book,p.ref),true);});return true;}
  // Capture extension controls before the original app's gesture/click handlers.
  document.addEventListener('keydown',e=>{const a=e.target.closest('[data-lxx-result-word],[data-lxx-word]');if(a&&(e.key==='Enter'||e.key===' ')){e.preventDefault();a.click();}},true);
  document.addEventListener('click',e=>{
    const a=e.target.closest('[data-lxx-action],[data-lxx-book],[data-lxx-choose],[data-lxx-chapter],[data-lxx-mode],[data-lxx-word],[data-lxx-result-word],[data-lxx-lemma],[data-lxx-spelling],[data-lxx-mt],[data-lxx-size],[data-lxx-scope]');if(!a)return;
    e.preventDefault();e.stopImmediatePropagation();
    run(async()=>{
      if(a.dataset.lxxResultWord!==undefined){const row=lastResults&&lastResults.rows[+a.dataset.lxxResultWord],i=+a.dataset.wordIndex;if(!row)return;
        if(row.mt){deactivate();api.closeSheet();return api.openMtWord(row.mt,i);}
        await show(key(row.book,row.ref));return word(i);}
      if(a.dataset.lxxBook)return show(key(a.dataset.lxxBook,a.dataset.lxxRef));
      if(a.dataset.lxxChoose)return chapters(a.dataset.lxxChoose);
      if(a.dataset.lxxChapter){const p=C.internalRef(a.dataset.lxxChapter,a.dataset.lxxCh+':1');return p&&chapter(key(p.book,p.ref));}
      if(a.dataset.lxxMode){mode=a.dataset.lxxMode;save();api.closeSheet();return current?show(key(current.book,current.ref),true):undefined;}
      if(a.dataset.lxxWord!==undefined)return word(+a.dataset.lxxWord);
      if(a.dataset.lxxLemma)return search('lemma:'+a.dataset.lxxLemma,false,true);
      if(a.dataset.lxxSpelling)return search(a.dataset.lxxSpelling);
      if(a.dataset.lxxMt)return mt(a.dataset.lxxMt);
      if(a.dataset.lxxSize){api.setFs(api.curFs()+ +a.dataset.lxxSize);return;}
      if(a.dataset.lxxScope){scope=a.dataset.lxxScope;return settings();}
      const act=a.dataset.lxxAction;
      if(act==='english-sources')return englishSources();
      if(act==='gaps')return gaps();if(act==='gaps-more')return moreGaps();
      if(act==='enter')return select();if(act==='menu')return menu();if(act==='books')return books();if(act==='settings')return settings();
      if(act==='chapter')return current&&chapter(key(current.book,current.ref));if(act==='compare'){api.closeSheet();return compare();}
      if(act==='brenton')return brenton();if(act==='chapter-prev')return moveChapter(-1);if(act==='chapter-next')return moveChapter(1);
      if(act==='prev')return move(-1);if(act==='next')return move(1);if(act==='more')return more();if(act==='sources')return sources();
      if(act==='download')return download();if(act==='copy')return copy();if(act==='image')return image();if(act==='accents'){accents=!accents;return settings();}
      if(act==='leave'){const p=current;const d=p&&loaded.get(p.book),m=d&&d.mapping[p.ref];deactivate();if(m&&m.refs.length)return mt(m.refs[0]);api.home();api.translations();}
    });
  },true);
  window.addEventListener('popstate',e=>{if(location.hash.startsWith('#lxx/')){e.stopImmediatePropagation();restore();}else{deactivate();}},true);
  badge();
  return {get active(){return active;},get current(){return current;},render:(q,n)=>run(()=>render(q,n)),show:(k,n)=>run(()=>show(k,n)),chapter:(k,n)=>run(()=>chapter(k,n)),books:()=>run(books),chapters:id=>run(()=>chapters(id)),select:(m,r)=>run(()=>select(m,r)),menu,settings:()=>run(settings),step,moveChapter:d=>run(()=>moveChapter(d)),restore,deactivate,hebrewLinks:(r,i)=>run(()=>hebrewLinks(r,i)),fromMT:r=>run(()=>fromMT(r)),study:code=>run(()=>search(code,false,true)),status:()=>({active,loaded:loaded.size,ready:!!manifest,current:current&&{book:current.book,ref:current.ref},results:lastResults&&lastResults.rows.length}),download:()=>run(download)};
};
