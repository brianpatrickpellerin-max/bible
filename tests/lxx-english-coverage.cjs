// UI controller and live search worker coverage regression with deterministic local data.
const fs = require('node:fs');
const path = require('node:path');
const files = Object.fromEntries(['lxx.js','lxx-core.js','lxx-worker.js','sw.js'].map(name => [name, fs.readFileSync(path.join(__dirname, '..', name), 'utf8')]));
const vm=require("node:vm"), assert=require("node:assert/strict");
for(const [name,source] of Object.entries(files))new vm.Script(source,{filename:name});
const pack='data/lxx/manifest.de6f6944de.json', plus='data/lxx-plus/manifest.5f24124c1d.json', en='data/lxx-english/manifest.unified-module2.json';
const alpha={id:'genesis',name:'Genesis',file:'a',verses:3}, beta={id:'ruth',name:'Ruth',file:'b',verses:1}, gamma={id:'job-lxx',name:'Job',file:'c',verses:1};
const pair=(w,i=0)=>[w,i,0];
const fixtures={
 [pack]:{books:[alpha,beta,gamma],counts:{verses:5},lexicon:'lex'},
 [plus]:{base_lexicon:'lex',dictionary:'dict',books:{}},
 [en]:{books:{'genesis':{base_file:'a',file:'a-en',counts:{accepted_verses:2,site_verses:3,draft_verses:1}}, 'ruth':{base_file:'b',file:'b-en',counts:{accepted_verses:1,site_verses:1}}}},
 lex:{lemmas:[{lemma:'κύριος',entries:[],gloss:'Lord'}],morphs:['noun']},dict:{},
 a:{verses:[['13:1',[pair('κύριος')]],['13:2',[pair('κύριος'),pair('θεός')]],['13:3',[pair('κύριος')]]]},
 'a-en':{base_file:'a',verses:{'13:1':[['κύριος','Lord']],'13:2':[['κύριος','Master'],['θεός','']],'13:3':[['incorrect','Lord']]},draft_refs:['13:1']},
 b:{verses:[['1:1',[pair('κύριος')]]]},'b-en':{base_file:'b',verses:{'1:1':[['κύριος','Lord']]}},
 c:{verses:[['1:1',[pair('κύριος')]]]}
};
function mount(omit=[], hash=''){
 let sheet='';const reads=[];const routes=[];
 const get=async name=>{reads.push(name);const value=fixtures[name];return value&&!omit.includes(name)?new Response(JSON.stringify(value)):{ok:false};};
 const nodes={}, mk=()=>({innerHTML:'',style:{},insertAdjacentHTML(_where,html){this.innerHTML+=html;}});
 for(const id of ['out','q','lxxresults','lxxmore','lxxprogress'])nodes[id]=mk();
 let content='';Object.defineProperty(nodes.out,'innerHTML',{get(){return content;},set(value){content=value;nodes.lxxresults.innerHTML='';}});
 const win={},handlers={}, doc={getElementById:id=>nodes[id],addEventListener:(event,fn)=>{handlers[event]=fn;}};
 const base={fetch:get,Response,Blob,TextDecoder,Uint8Array,DecompressionStream,setTimeout,location:{hash},history:{pushState(_s,_t,url){routes.push(url);},replaceState(_s,_t,url){routes.push(url);}},scrollTo(){},localStorage:{getItem(){},setItem(){}},document:doc};
 class Worker{
  constructor(name){const ctx=vm.createContext({...base,onmessage:null,postMessage:m=>this.onmessage({data:m})});ctx.self=ctx;ctx.importScripts=name=>vm.runInContext(files[name],ctx);vm.runInContext(files[name],ctx);this.ctx=ctx;}
  postMessage(data){this.ctx.onmessage({data});}
 }
 const ctx=vm.createContext({...base,window:win,Worker});win.addEventListener=()=>{};vm.runInContext(files['lxx-core.js'],ctx);vm.runInContext(files['lxx.js'],ctx);
 const api={esc:s=>String(s),data:{il:{'Jn 1:1':[['θεός','God']]}},waitFor:async()=>{},setView(){},closeSheet(){},openSheet(h){sheet=h;},refName:r=>r};
 return {ui:win.createLXX(api),nodes,reads,routes,click:async name=>{handlers.click({target:{closest:()=>({dataset:{lxxAction:name}})},preventDefault(){},stopImmediatePropagation(){}});await new Promise(r=>setTimeout(r,5));return sheet;}};
}
(async()=>{
 const okay=mount();
 await okay.ui.render('Lord');assert.match(okay.nodes.out.innerHTML,/3 of 5 Greek OT verse records were searchable in English \(1 draft, 1 with missing words\)/);assert.match(okay.nodes.lxxresults.innerHTML,/Literal English draft/);
 await okay.ui.render('Lordtastic');assert.match(okay.nodes.out.innerHTML,/No matches in the available LXX English/);assert.match(okay.nodes.out.innerHTML,/Try an LXX reference or search the original Greek/);
 await okay.ui.render('κύριος');assert.doesNotMatch(okay.nodes.out.innerHTML,/were searchable in English/);assert.match(okay.nodes.lxxresults.innerHTML,/No aligned LXX English for this verse yet/);
 await okay.ui.render('LXX Genesis 13:1');assert.match(okay.nodes.out.innerHTML,/Literal English draft/);
 await okay.ui.render('LXX Genesis 13:3');assert.match(okay.nodes.out.innerHTML,/No aligned LXX English for this verse yet/);
 await okay.ui.render('LXX Genesis 13');assert.match(okay.nodes.out.innerHTML,/Literal English draft/);assert.match(okay.nodes.out.innerHTML,/No aligned LXX English for this verse yet/);
 assert.match(await okay.click('english-sources'),/Ruth · 1 with aligned English/);assert.match(await okay.click('english-sources'),/Job · No aligned English yet/);
 const bad=mount(['b-en']);await bad.ui.render('Lord');assert.match(bad.nodes.out.innerHTML,/2 of 5.*Some English data couldn’t load/);assert.match(bad.nodes.lxxresults.innerHTML,/Literal English draft/);
 await bad.ui.render('LXX Ruth 1:1');assert.match(bad.nodes.out.innerHTML,/LXX English data couldn’t load/);
 const noMeta=mount([en]);await noMeta.ui.render('God');assert.match(noMeta.nodes.out.innerHTML,/LXX English data couldn’t load/);assert.match(noMeta.nodes.out.innerHTML,/1 Greek NT verses/);assert.doesNotMatch(noMeta.nodes.out.innerHTML,/No matches in the available LXX English/);

 const fm=fixtures[pack];
 fixtures[pack]={...fm,books:[...fm.books,
  {id:'wisdom',name:'Wisdom',file:'excluded-wisdom',verses:1},
  {id:'1-esdras',name:'1 Esdras',file:'excluded-esdras',verses:1},
  {id:'2-esdras',name:'2 Esdras',file:'combined',verses:2,chapters:['1','11'],first:'1:1',last:'11:1'},
  {id:'daniel',name:'Daniel (Old Greek)',file:'daniel',verses:69,chapters:['3'],first:'3:23',last:'3:91'}
 ]};
 fixtures.combined={verses:[['1:1',[pair('κύριος')]],['11:1',[pair('κύριος')]]]};
 fixtures.daniel={verses:[['3:23',[pair('κύριος')]],['3:24',[pair('κύριος')]],['3:90',[pair('κύριος')]],['3:91',[pair('κύριος')]]]};
 fixtures['excluded-wisdom']=fixtures['excluded-esdras']={verses:[['1:1',[pair('κύριος')]]]};
 fixtures[pack].books.push({id:'esther-greek',name:'Esther (Greek)',file:'esther',verses:89,chapters:['1'],first:'1:1a',last:'1:1s'});
 fixtures.esther={mapping:{},verses:[['1:1a',[pair('κύριος')]],['1:1s',[pair('κύριος')]]]};
 const canonical=mount();
 await canonical.ui.render('κύριος');
 assert.doesNotMatch(canonical.nodes.lxxresults.innerHTML,/Wisdom|Esdras|3:24|3:90/);
 assert.match(canonical.nodes.lxxresults.innerHTML,/LXX Ezra 1:1/);
 assert.match(canonical.nodes.lxxresults.innerHTML,/LXX Nehemiah 1:1/);
 assert.match(canonical.nodes.lxxresults.innerHTML,/Daniel \(Old Greek\) 3:91/);
 assert.ok(!canonical.reads.includes('excluded-wisdom')&&!canonical.reads.includes('excluded-esdras'));
 await canonical.ui.render('LXX Ezra 1:1');
 assert.match(canonical.nodes.out.innerHTML,/LXX Ezra 1:1/);assert.match(canonical.routes.at(-1),/#lxx\/ezra\/1%3A1/);
 await canonical.ui.render('LXX Nehemiah 1:1');
 assert.match(canonical.nodes.out.innerHTML,/LXX Nehemiah 1:1/);assert.match(canonical.routes.at(-1),/#lxx\/nehemiah\/1%3A1/);
 await canonical.ui.render('LXX Nehemiah 1');assert.match(canonical.nodes.out.innerHTML,/LXX Nehemiah 1<\/h2>/);
 await canonical.ui.render('LXX Esther 1:1');assert.match(canonical.nodes.out.innerHTML,/LXX Esther \(Greek\) 1:1/);assert.match(canonical.routes.at(-1),/#lxx\/esther-greek\/1%3A1/);
 await canonical.ui.render('LXX Esther 1:1a');assert.match(canonical.nodes.out.innerHTML,/not present/);
 await canonical.ui.render('LXX Wisdom 1:1');assert.match(canonical.nodes.out.innerHTML,/not part of the canonical/);
 const legacy=mount([], '#lxx/2-esdras/11%3A1');assert.ok(legacy.ui.restore());await new Promise(r=>setTimeout(r,30));assert.match(legacy.nodes.out.innerHTML,/LXX Nehemiah 1:1/);assert.match(legacy.routes.at(-1),/#lxx\/nehemiah\/1%3A1/);
 const excluded=mount([], '#lxx/1-esdras/1%3A1');assert.ok(excluded.ui.restore());await new Promise(r=>setTimeout(r,30));assert.match(excluded.nodes.out.innerHTML,/not part of the canonical/);assert.ok(!excluded.reads.includes('excluded-esdras'));
 console.log('PASS: coverage labels, canonical search, chapter references and bookmarked links.');
})().catch(e=>{console.error(e);process.exitCode=1;});
