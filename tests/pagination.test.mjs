import {test} from 'node:test';
import assert from 'node:assert/strict';
import {paginate,paginationControls} from '../notes-model.mjs';

test('笔记分页遍历无重复遗漏，不修改源数据',()=>{
 const records=Array.from({length:23},(_,i)=>({id:`note-${i}`,name:`记录${i}`,text:'内容'})),original=structuredClone(records);
 const pages=[1,2,3].map(page=>paginate(records,page));assert.deepEqual(pages.map(p=>p.items.length),[10,10,3]);
 assert.deepEqual(pages.flatMap(p=>p.items),records);assert.deepEqual(records,original);
 assert.deepEqual([pages[2].page,pages[2].pages,pages[2].start,pages[2].end,pages[2].total],[3,3,21,23,23]);
});
test('先过滤全部数据再分页，搜索可找到后续页记录',()=>{
 const records=Array.from({length:31},(_,i)=>({id:i,category:i%2?'A':'B'}));
 assert.equal(paginate(records.filter(r=>r.id===30),1).items[0].id,30);
 const filtered=records.filter(r=>r.category==='A');assert.equal(paginate(filtered,2).items.length,5);
 assert.equal(paginate([...records].reverse(),1).items[0].id,30);
});
test('空列表、整页边界、删除末页与异常页码均回到有效页',()=>{
 const records=Array.from({length:20},(_,i)=>i);
 assert.equal(paginate(records,3).page,2);assert.equal(paginate(records.slice(0,10),2).page,1);
 for(const value of [0,-1,NaN,Infinity])assert.equal(paginate(records,value).page,1);
 assert.deepEqual(paginate([],9),{items:[],page:1,pages:1,total:0,start:0,end:0});
 assert.equal(paginate(records,1).end,10);assert.equal(paginate(records,2).start,11);
});
test('首尾页按钮禁用，页码和范围对应当前筛选结果',()=>{
 const records=Array.from({length:11},(_,i)=>i);
 const first=paginationControls(paginate(records,1),'notes');assert.match(first,/data-list-page="0" disabled/);assert.match(first,/1 \/ 2 页/);
 const last=paginationControls(paginate(records,2),'notes');assert.match(last,/data-list-page="3" disabled/);assert.match(last,/11–11 条/);
 const empty=paginationControls(paginate([],1),'notes');assert.equal((empty.match(/disabled/g)||[]).length,2);
});


test('账号连续浏览首批40条，原位追加后焦点进入新增行，筛选包含尚未显示的账号',async()=>{
 const {readFile}=await import('node:fs/promises'),{runInNewContext}=await import('node:vm');
 const source=await readFile(new URL('../app.js',import.meta.url),'utf8');
 const render=source.slice(source.indexOf('function renderRows('),source.indexOf('function renderDetail(){'));
 const nodes=new Map();const context={window:{matchMedia:()=>({matches:true}),scrollY:950},onlyFavorites:false,accounts:Array.from({length:83},(_,i)=>({id:i,name:'账号'+i,username:'user'+i,note:'',date:'2026-10-26',category:'',favorite:false})),filter:'全部',query:'',sort:'recent',selected:80,ACCOUNT_BATCH_SIZE:40,accountLimit:40,escapeHTML:String,platform:()=>'',icon:()=>'',renderDetail:()=>{},document:{getElementById:id=>{if(!nodes.has(id))nodes.set(id,{});return nodes.get(id);}}};
 Object.assign(context,{$:context.document.getElementById,session:{options:{categories:[]}},organizingGroups:false,groupFromForm:false,groupEditor:{active:false,anchor:null}});
 const ids=markup=>[...markup.matchAll(/data-account="(\d+)"/g)].map(row=>Number(row[1]));
 runInNewContext(render+'renderRows();',context);
 const list=nodes.get('account-rows'),firstMarkup=list.innerHTML;
 const rendered=ids(firstMarkup);
 assert.equal(rendered.length,40);assert.equal(context.selected,80);
 assert.match(firstMarkup,/data-account-more/);assert.doesNotMatch(firstMarkup,/data-list-page/);
 let removed=false,focused;
 const more={
  insertAdjacentHTML(position,markup){assert.equal(position,'beforebegin');rendered.push(...ids(markup));},
  parentElement:{querySelector(selector){return {focus(options){assert.equal(options.preventScroll,true);focused=selector;}};}},
  remove(){removed=true;}
 };
 context.appendAccountRows(more);assert.equal(rendered.length,80);assert.equal(focused,'[data-account="42"]');assert.equal(removed,false);
 context.appendAccountRows(more);assert.deepEqual(rendered,context.accounts.map(a=>a.id).reverse());assert.equal(focused,'[data-account="2"]');assert.equal(removed,true);
 assert.equal(list.innerHTML,firstMarkup);assert.equal(context.selected,80);
 context.accountLimit=40;context.query='user0';context.renderRows();
 assert.deepEqual(ids(list.innerHTML),[0]);assert.equal(context.selected,0);assert.doesNotMatch(list.innerHTML,/data-account-more/);
 assert.equal(nodes.get('list-count').textContent,'1 个账号');
});

test('笔记实际列表渲染限制每页条数，全文搜索不局限于当前页',async()=>{
 const {readFile}=await import('node:fs/promises'),{runInNewContext}=await import('node:vm');
 const model=await import('../notes-model.mjs');const source=await readFile(new URL('../notes.js',import.meta.url),'utf8');
 const render=source.slice(source.indexOf(' function renderList(){'),source.indexOf(' function renderDetail(){'));
 const notes=Array.from({length:21},(_,i)=>({...model.newNote(),id:String(i),title:'笔记'+i,updatedAt:'2026-10-26T00:00:00.000Z'}));notes[20].blocks[0].text='独有搜索正文';
 const tags=[{id:'reading',name:'阅读'}];notes[20].tagIds=['reading'];
 const nodes=new Map();const context={active:true,selected:null,listPage:2,query:'',tag:'',sort:'recent',tagListExpanded:false,tagQuery:'',data:()=>({notes,tags}),...model,esc:String,button:()=>'',dateLabel:()=>'', $:id=>{if(!nodes.has(id))nodes.set(id,{setAttribute(){}});return nodes.get(id);}};
 runInNewContext(render+'renderList();',context);assert.equal((nodes.get('#note-rows').innerHTML.match(/data-note-id=/g)||[]).length,10);
 context.query='独有搜索正文';context.listPage=1;runInNewContext('renderList();',context);assert.equal((nodes.get('#note-rows').innerHTML.match(/data-note-id=/g)||[]).length,1);assert.match(nodes.get('#note-rows').innerHTML,/data-note-id="20"/);assert.equal(nodes.get('#note-pagination').innerHTML,'');
 context.tag=':untagged';runInNewContext('renderList();',context);assert.equal(nodes.get('#note-count').textContent,'0 篇');
 context.query='';runInNewContext('renderList();',context);assert.equal(nodes.get('#note-count').textContent,'20 篇');
 context.tag='reading';context.query='阅读';runInNewContext('renderList();',context);assert.equal(nodes.get('#note-count').textContent,'1 篇');assert.match(nodes.get('#note-tag-choices').innerHTML,/data-tag-filter="reading" aria-pressed="true"/);
});

test('标签筛选根据数量和名称长度切换布局，收起后显示当前标签',async()=>{
 const {readFile}=await import('node:fs/promises'),{runInNewContext}=await import('node:vm');
 const source=await readFile(new URL('../notes.js',import.meta.url),'utf8');
 const render=source.slice(source.indexOf(' function renderTagFilters('),source.indexOf(' function compareNotes('));
 const nodes=new Map();
 function node(id){
  if(!nodes.has(id))nodes.set(id,{setAttribute(name,value){this[name]=value;}});
  return nodes.get(id);
 }
 const tags=['工作','生活','灵感','阅读'].map((name,id)=>({id:String(id),name}));
 const state={store:{tags},tag:'3',tagListExpanded:false,tagQuery:'',esc:String,$:node};
 const update=()=>runInNewContext(render+'renderTagFilters(store);',state);
 const shortcuts=node('#note-tag-choices'),trigger=node('#more-note-tags'),panel=node('#note-tag-panel'),options=node('#note-tag-options');
 const countOptions=element=>(element.innerHTML.match(/data-tag-filter=/g)||[]).length;
 update();
 assert.equal(trigger.hidden,true);
 assert.equal(countOptions(shortcuts),6);
 assert.match(shortcuts.innerHTML,/data-tag-filter="3" aria-pressed="true"/);

 tags[0].name='项目需求与协作沟通记录';
 tags[1].name='产品设计与用户体验研究参考资料';
 update();
 assert.equal(trigger.hidden,false);
 assert.equal(countOptions(shortcuts),2);
 assert.match(trigger.innerHTML,/阅读/);
 assert.equal(panel.hidden,true);

 while(tags.length<500)tags.push({id:String(tags.length),name:'专题'+tags.length});
 tags[499].name='产品体验研究 UX';
 state.tag=':untagged';
 update();
 assert.match(shortcuts.innerHTML,/data-tag-filter=":untagged" aria-pressed="true"/);
 assert.equal(trigger['data-selected'],'false');
 assert.match(trigger.innerHTML,/500/);
 assert.equal(options.innerHTML,'');

 state.tagListExpanded=true;
 update();
 assert.equal(panel.hidden,false);
 assert.equal(trigger['aria-expanded'],'true');
 assert.equal(countOptions(options),500);
 state.tagQuery='  ux  ';
 update();
 assert.equal(countOptions(options),1);
 assert.match(options.innerHTML,/data-tag-filter="499"/);
 state.tag='499';
 update();
 assert.match(options.innerHTML,/data-tag-filter="499" aria-pressed="true"/);
 state.tagQuery='无此标签';
 update();
 assert.equal(countOptions(options),0);
 assert.match(options.innerHTML,/没有匹配的标签/);

 state.tagListExpanded=false;
 state.tagQuery='';
 update();
 assert.equal(trigger['aria-expanded'],'false');
 assert.equal(trigger['data-selected'],'true');
 assert.match(trigger.innerHTML,/产品体验研究 UX/);
 assert.equal(countOptions(shortcuts),2);
 assert.equal(panel.hidden,true);
 assert.equal(options.innerHTML,'');
});
