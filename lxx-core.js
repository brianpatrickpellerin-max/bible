/* Shared search rules. Display spelling is never normalised or rewritten. */
(function(root){
  const fold=s=>String(s||'').normalize('NFD').replace(/[\u0300-\u036f]/g,'').replace(/ς/g,'σ').toLowerCase();
  const words=(s,accents)=> (accents?String(s||'').normalize('NFC').toLowerCase():fold(s)).match(/[\p{L}\p{N}]+/gu)||[];
  const normal=s=>fold(s).replace(/[^\p{L}\p{N}]/gu,'');
  function query(text,accents){
    text=text.trim(); const terms=[];
    text=text.replace(/\b(lemma|strong|morph|pos):(?:"([^"]+)"|(\S+))/giu,(_,kind,a,b)=>{terms.push([kind.toLowerCase(),a||b]);return ' ';});
    const g=text.trim().match(/^(?:root\s*)?([GH]\d+[a-z]*)$/i);
    if(g){terms.push(['strong',g[1].toUpperCase()]);text='';}
    const quoted=/^["“][\s\S]*["”]$/.test(text.trim());
    return {terms,words:words(text.replace(/["“”]/g,''),accents),greek:/[\u0370-\u03ff\u1f00-\u1fff]/.test(text),phrase:quoted,accents:!!accents};
  }
  const strong=s=>String(s).replace(/^G0*(\d+)/i,(_,n)=>'G'+Number(n)).toUpperCase();
  function validOrder(value,n){
    if(!Array.isArray(value)||value.length!==n||value.some(i=>!Number.isInteger(i)||i<0||i>=n)||new Set(value).size!==n)return null;
    return value;
  }
  function matches(tokens,q,lex,renderings,displayOrder){
    // Structured filters must apply to the same token, not unrelated words in a verse.
    const hit=[];
    tokens.forEach((t,i)=>{
      const l=lex.lemmas[t[1]]||{lemma:'',entries:[]};
      if(q.terms.every(([k,v])=>k==='lemma'?normal(l.lemma)===normal(v):k==='strong'?l.entries.some(e=>strong(e.strong)===strong(v)||strong(e.id)===strong(v)):k==='pos'?words(lex.morphs[t[2]])[0]===fold(v):words(v).every(x=>words(lex.morphs[t[2]]).includes(x))))hit.push(i);
    });
    if(q.terms.length&&!hit.length)return null;
    if(q.words.length){
      const per=tokens.map((t,i)=>words(q.greek?t[0]:renderings?renderings[i]:(lex.lemmas[t[1]]||{}).gloss,q.accents));
      const order=validOrder(displayOrder,per.length);
      // A missing rendering is a gap, not permission to join the surrounding
      // words into an apparently continuous phrase.
      const stream=(order?order.map(i=>per[i]):per).flatMap(part=>part.length?part:[null]);
      if(q.phrase){let found=false;for(let i=0;i<=stream.length-q.words.length;i++)if(q.words.every((w,j)=>stream[i+j]===w)){found=true;break;}if(!found)return null;}
      else if(!q.words.every(w=>stream.includes(w)))return null;
      return per.map((a,i)=>q.words.some(w=>a.includes(w))?i:-1).filter(i=>i>=0);
    }
    return hit;
  }
  function supplement(lex,extra){
    for(const [i,l] of Object.entries(extra)){
      if(!lex.lemmas[i]||lex.lemmas[i].entries.length)continue;
      Object.assign(lex.lemmas[i],l);
    }
    return lex;
  }
  const hebrew=s=>String(s||'').replace(/[^א-ת]/g,'');
  const surfaceKey=s=>String(s||'').normalize('NFC').toLowerCase().replace(/ς/g,'σ').replace(/[^\p{L}\p{M}]/gu,'');

  // 39-book OT. Source key 2-esdras is the canonical combined Ezra–Nehemiah.
  const canon=new Set('genesis exodus leviticus numbers deuteronomy joshua-vaticanus-b joshua judges judges-vaticanus-b ruth 1-samuel 2-samuel 1-kings 2-kings 1-chronicles 2-chronicles 2-esdras esther-greek psalms-lxx proverbs ecclesiastes song-of-solomon job-lxx hosea amos micah joel obadiah jonah nahum habakkuk zephaniah haggai zechariah malachi isaiah jeremiah-lxx lamentations ezekiel daniel daniel-theodotion'.split(' '));
  const additions={'psalms-lxx':7,'esther-greek':88,daniel:67,'daniel-theodotion':67};
  function canonicalVerse(book,ref){
    if(!canon.has(book))return false;
    const m=String(ref||'').match(/^(\d+):(\d+)([a-z]*)$/i);if(!m)return false;
    const ch=+m[1],v=+m[2];
    if(book==='psalms-lxx')return ch<=150;
    if(book==='esther-greek')return !m[3]||ref==='1:1s'; // counterpart of Hebrew Esther 1:1
    if(book==='daniel'||book==='daniel-theodotion')return ch<=12&&(ch!==3||v<24||v>90);
    return true;
  }
  function canonicalManifest(manifest){
    const books=manifest.books.filter(b=>canon.has(b.id)).map(b=>{
      if(b.id==='2-esdras')return {...b,name:'Ezra–Nehemiah',prefix:'Ezra–Nehemiah'};
      if(b.id==='esther-greek')return {...b,prefix:'Esth',first:'1:1s',last:'10:3'};
      if(b.id==='psalms-lxx')return {...b,chapters:b.chapters.filter(ch=>+ch<=150),last:'150:6'};
      return b;
    });
    return {...manifest,books,counts:{...manifest.counts,verses:books.reduce((n,b)=>n+Math.max(0,(b.verses||0)-(additions[b.id]||0)),0)}};
  }
  function publicRef(book,ref){
    if(book==='esther-greek'&&ref==='1:1s')return {book,ref:'1:1'};
    if(book!=='2-esdras')return {book,ref};
    const [ch,v]=ref.split(':');
    return +ch>10?{book:'nehemiah',ref:(+ch-10)+':'+v}:{book:'ezra',ref};
  }
  function internalRef(book,ref){
    if(book==='esther-greek'&&ref==='1:1')return {book,ref:'1:1s'};
    if(book!=='ezra'&&book!=='nehemiah')return {book,ref};
    const [ch,v]=String(ref||'').split(':');
    return /^\d+$/.test(ch)&&/^\d+[a-z]*$/i.test(v||'')&&+ch>=1&&+ch<=(book==='ezra'?10:13)
      ?{book:'2-esdras',ref:(+ch+(book==='ezra'?0:10))+':'+v}:null;
  }
  const api={canonicalVerse,canonicalManifest,publicRef,internalRef,additions,fold,words,normal,query,strong,matches,supplement,hebrew,surfaceKey,validOrder};root.LXXCore=api;
  if(typeof module!=='undefined')module.exports=api;
})(typeof self!=='undefined'?self:globalThis);
