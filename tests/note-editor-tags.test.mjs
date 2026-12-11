import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';
import {newNote,newMarkdown,hasContent} from '../notes-model.mjs';

const source=await readFile(new URL('../notes.js',import.meta.url),'utf8');
const openEditor=source.slice(source.indexOf(' async function open('),source.indexOf(' function bindNoteImport('));
const flushEditor=source.slice(source.indexOf(' async function flush('),source.indexOf(' async function settle('));

test('有标签的列表新建时继承标签，空白笔记不会因标签自动入库',async()=>{
 const writes=[];
 const ctx={
  tag:'work',session:{unlocked:true,generation:0,saveNote:note=>writes.push(note)},active:true,saving:null,
  data:()=>({tags:[{id:'work',name:'工作'}],notes:[]}),newNote,newMarkdown,hasContent,
  snapshot:()=>structuredClone(ctx.draft),settle:async()=>true,touched:()=>{ctx.dirty=true;},
  status(){},stopTimers(){},renderList(){},renderDetail(){},changed(){},$:()=>null,window:{scrollTo(){}},version:0
 };
 const run=code=>runInNewContext(code,ctx);
 run(openEditor+flushEditor);
 await run('open()');
 assert.deepEqual(Array.from(ctx.draft.tagIds),['work']);
 ctx.dirty=true;await run('flush()');
 assert.equal(writes.length,0);
 await run('open(null,newMarkdown("内容","导入文档"))');await run('flush()');
 assert.deepEqual(Array.from(writes[0].tagIds),['work']);
 assert.equal(Object.hasOwn(writes[0],'tagNames'),false);
 const existingFilter={value:'工作'};
 ctx.$=selector=>selector.endsWith('search')?existingFilter:null;
 ctx.query='周报';ctx.tagListExpanded=true;ctx.tagQuery='工';
 await run('open(null,null,true,"")');
 assert.deepEqual(Array.from(ctx.draft.tagIds),[]);
 assert.equal(ctx.tag,'');assert.equal(ctx.query,'');assert.equal(ctx.tagListExpanded,false);
 assert.equal(ctx.tagQuery,'');assert.equal(existingFilter.value,'');
 ctx.tag=':untagged';await run('open()');
 assert.deepEqual(Array.from(ctx.draft.tagIds),[]);
});
