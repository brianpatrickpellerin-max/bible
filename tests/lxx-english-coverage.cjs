// UI controller and live search worker coverage regression with deterministic local data.
const fs = require('node:fs');
const path = require('node:path');
const files = Object.fromEntries(['lxx.js','lxx-core.js','lxx-worker.js','sw.js'].map(name => [name, fs.readFileSync(path.join(__dirname, '..', name), 'utf8')]));
const vm=require("node:vm"), assert=require("node:assert/strict");
for(const [name,source] of Object.entries(files))new vm.Script(source,{filename:name});
const pack='data/lxx/manifest.de6f6944de.json', plus='data/lxx-plus/manifest.5f24124c1d.json', en='data/lxx-english/manifest.unified-module2.json';
const alpha={id:'psalms-lxx',name:'Psalms',file:'a',verses:3}, beta={id:'sirach',name:'Sirach',file:'b',verses:1}, gamma={id:'judith',name:'Judith',file:'c',verses:1};
const pair=(w,i=0)=>[w,i,0];
const fixtures={
 [pack]:{books:[alpha,beta,gamma],counts:{verses:5},lexicon:'lex'},
 [plus]:{base_lexicon:'lex',dictionary:'dict',books:{}},
 [en]:{books:{'psalms-lxx':{base_file:'a',file:'a-en',counts:{accepted_verses:2,site_verses:3,draft_verses:1}}, 'sirach':{base_file:'b',file:'b-en',counts:{accepted_verses:1,site_verses:1}}}},
 lex:{lemmas:[{lemma:'κύριος',entries:[],gloss:'Lord'}],morphs:['noun']},dict:{},
 a:{verses:[['13:1',[pair('κύριος')]],['13:2',[pair('κύριος'),pair('θεός')]],['13:3',[pair('κύριος')]]]},
 'a-en':{base_file:'a',verses:{'13:1':[['κύριος','Lord']],'13:2':[['κύριος','Master'],['θεός','']],'13:3':[['incorrect','Lord']]},draft_refs:['13:1']},
 b:{verses:[['1:1',[pair('κύριος')]]]},'b-en':{base_file:'b',verses:{'1:1':[['κύριος','Lord']]}},
 c:{verses:[['1:1',[pair('κύριος')]]]}
};
function mount(omit=[]){
 let sheet='';
 const get=async name=>{const value=fixtures[name];return value&&!omit.includes(name)?new Response(JSON.stringify(value)):{ok:false};};
 const nodes={}, mk=()=>({innerHTML:'',style:{},insertAdjacentHTML(_where,html){this.innerHTML+=html;}});
 for(const id of ['out','q','lxxresults','lxxmore','lxxprogress'])nodes[id]=mk();
 let content='';Object.defineProperty(nodes.out,'innerHTML',{get(){return content;},set(value){content=value;nodes.lxxresults.innerHTML='';}});
 const win={},handlers={}, doc={getElementById:id=>nodes[id],addEventListener:(event,fn)=>{handlers[event]=fn;}};
 const base={fetch:get,Response,Blob,TextDecoder,Uint8Array,DecompressionStream,setTimeout,location:{hash:''},history:{pushState(){},replaceState(){}},scrollTo(){},localStorage:{getItem(){},setItem(){}},document:doc};
 class Worker{
  constructor(name){const ctx=vm.createContext({...base,onmessage:null,postMessage:m=>this.onmessage({data:m})});ctx.self=ctx;ctx.importScripts=name=>vm.runInContext(files[name],ctx);vm.runInContext(files[name],ctx);this.ctx=ctx;}
  postMessage(data){this.ctx.onmessage({data});}
 }
 const ctx=vm.createContext({...base,window:win,Worker});win.addEventListener=()=>{};vm.runInContext(files['lxx-core.js'],ctx);vm.runInContext(files['lxx.js'],ctx);
 const api={esc:s=>String(s),data:{il:{'Jn 1:1':[['θεός','God']]}},waitFor:async()=>{},setView(){},closeSheet(){},openSheet(h){sheet=h;},refName:r=>r};
 return {ui:win.createLXX(api),nodes,click:async name=>{handlers.click({target:{closest:()=>({dataset:{lxxAction:name}})},preventDefault(){},stopImmediatePropagation(){}});await new Promise(r=>setTimeout(r,5));return sheet;}};
}
(async()=>{
 const okay=mount();
 await okay.ui.render('Lord');assert.match(okay.nodes.out.innerHTML,/3 of 5 Greek OT verse records were searchable in English \(1 draft, 1 with missing words\)/);assert.match(okay.nodes.lxxresults.innerHTML,/Literal English draft/);
 await okay.ui.render('Lordtastic');assert.match(okay.nodes.out.innerHTML,/No matches in the available LXX English/);assert.match(okay.nodes.out.innerHTML,/Try an LXX reference or search the original Greek/);
 await okay.ui.render('κύριος');assert.doesNotMatch(okay.nodes.out.innerHTML,/were searchable in English/);assert.match(okay.nodes.lxxresults.innerHTML,/No aligned LXX English for this verse yet/);
 await okay.ui.render('LXX Psalm 13:1');assert.match(okay.nodes.out.innerHTML,/Literal English draft/);
 await okay.ui.render('LXX Psalm 13:3');assert.match(okay.nodes.out.innerHTML,/No aligned LXX English for this verse yet/);
 await okay.ui.render('LXX Psalm 13');assert.match(okay.nodes.out.innerHTML,/Literal English draft/);assert.match(okay.nodes.out.innerHTML,/No aligned LXX English for this verse yet/);
 assert.match(await okay.click('english-sources'),/Sirach · 1 with aligned English/);assert.match(await okay.click('english-sources'),/Judith · No aligned English yet/);
 const bad=mount(['b-en']);await bad.ui.render('Lord');assert.match(bad.nodes.out.innerHTML,/2 of 5.*Some English data couldn’t load/);assert.match(bad.nodes.lxxresults.innerHTML,/Literal English draft/);
 await bad.ui.render('LXX Sirach 1:1');assert.match(bad.nodes.out.innerHTML,/LXX English data couldn’t load/);
 const noMeta=mount([en]);await noMeta.ui.render('God');assert.match(noMeta.nodes.out.innerHTML,/LXX English data couldn’t load/);assert.match(noMeta.nodes.out.innerHTML,/1 Greek NT verses/);assert.doesNotMatch(noMeta.nodes.out.innerHTML,/No matches in the available LXX English/);
 console.log('Syntax and 18 reader/search/worker assertions passed.');
})().catch(e=>{console.error(e);process.exitCode=1;});
