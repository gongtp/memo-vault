import {newTable,cellValue,total,format,validateTable,formulaLabel,operators,tableWithTotal,moveTableColumn} from './table-model.mjs';
import {newMarkdown,renderMarkdown,markdownExcerpt,newNote,noteTitle,noteText,hasContent,normalizeDocuments,documentText,documentBlocks,mixedSections,insertDocumentTable,deleteTextBoundary,paginate,paginationControls} from './notes-model.mjs';

const esc=(value='')=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const button=(action,label,style='secondary')=>`<button type="button" class="button ${style}" data-note-action="${action}">${label}</button>`;
const dateLabel=value=>new Date(value).toLocaleDateString('zh-CN',{year:'numeric',month:'long',day:'numeric'});
const notesBackButton = `<button type="button" class="notes-back" data-note-action="back">
 <svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="m14 5-7 7 7 7"/></svg>
 <span>全部笔记</span>
</button>`;
const searchIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="6.5"/><path d="m15.5 15.5 5 5"/></svg>';
const pinIcon='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m9 3 8 0-1 6 3 4v1H7v-1l3-4-1-6Zm4 11v7"/></svg>';
const notebookIcon='<svg viewBox="0 0 32 32" aria-hidden="true"><rect x="6" y="3.5" width="21" height="25" rx="3"/><path d="M11 4v24m4-17h7m-7 5h5"/></svg>';

export function createNotes({session,root,changed,toast,onError}){
 let mdPreview=false,automaticSelection=false;
 let tagListExpanded=false,tagQuery='';
 let active=false,selected=null,draft=null,editing=false,dirty=false,version=0,timer,maxTimer,saving=null,composing=false,working=false;
 let legacyEditingParts=null,textCaret=null,cellCursor=null,tableSelected=false,expandedTable=false,returnScroll=0;let rowDraftDirty=false;let activeTableId=null;let listPage=1;let query='',tag='',sort='recent',history=[],future=[],lastHistory=0;
 const dialog=document.createElement('dialog');dialog.className='notes-dialog';document.body.append(dialog);
 let dialogResolve=null;
 const $=selector=>root.querySelector(selector);
 const data=()=>normalizeDocuments(session.noteData);
 const snapshot=()=>structuredClone(draft);
 function closeDialog(result=false){rowDraftDirty=false;dialog.classList.remove('table-row-dialog');dialog.close();dialog.replaceChildren();const resolve=dialogResolve;dialogResolve=null;resolve?.(result);}
 dialog.addEventListener('cancel',e=>{e.preventDefault();closeDialog();});
 function ask(title,message,{password=false,input=null,accept='确认',danger=false}={}){
  closeDialog();dialog.innerHTML=`<form class="notes-dialog-form"><h2 id="notes-dialog-title">${esc(title)}</h2><p>${esc(message)}</p>${password?'<label>主密码<input type="password" name="value" autocomplete="current-password" maxlength="1024" required></label>':input!==null?`<label>标签名称<input name="value" value="${esc(input)}" maxlength="20" required></label>`:''}<p class="inline-error" role="alert"></p><div class="form-footer"><button type="button" class="button secondary" data-cancel>取消</button><button class="button ${danger?'danger':'primary'}" type="submit">${esc(accept)}</button></div></form>`;
  dialog.setAttribute('aria-labelledby','notes-dialog-title');dialog.showModal();
  dialog.querySelector('input, [data-cancel]').focus();
  dialog.querySelector('[data-cancel]').onclick=()=>closeDialog();
  return new Promise(resolve=>{
   dialogResolve=resolve;const generation=session.generation;
   dialog.querySelector('form').onsubmit=async e=>{
    e.preventDefault();const form=e.target;const value=form.elements.value?.value;
    if(password){
     form.elements.value.value='';form.querySelector('[type=submit]').disabled=true;
     try{await session.verify(value);if(generation!==session.generation||!dialog.open||!dialog.contains(form))return;closeDialog(true);}
     catch(error){if(generation===session.generation&&dialog.open&&dialog.contains(form)){form.querySelector('.inline-error').textContent=error.message;form.querySelector('[type=submit]').disabled=false;}}
    }else closeDialog(input!==null?value.trim():true);
   };
  });
 }
 async function authorize(){return !session.settings.verifyBeforeActions||await ask('验证主密码','验证后继续本次笔记操作。编辑期间自动保存不会重复验证。',{password:true,accept:'验证并继续'});}
 function status(text,error=false){const el=$('#note-save-status');if(el){el.textContent=text;el.classList.toggle('save-error',error);}}
 function stopTimers(){clearTimeout(timer);clearTimeout(maxTimer);timer=maxTimer=null;}
 function remember(force=false){const now=Date.now();if(force||now-lastHistory>600){history.push(snapshot());if(history.length>80)history.shift();lastHistory=now;}future=[];}
 function touched(){dirty=true;version++;status('待保存');clearTimeout(timer);timer=setTimeout(()=>void autoSave(),600);if(!maxTimer)maxTimer=setTimeout(()=>{maxTimer=null;void autoSave();},3000);}
 async function autoSave(){if(composing)return;const generation=session.generation;try{await flush();}catch(error){if(generation!==session.generation){if(!session.unlocked&&active)onError(error);return;}if(session.unlocked&&active)status(`${error.message} 点击重试`,true);else onError(error);}}
 async function flush(){
  const started=session.generation;stopTimers();if(saving)await saving;
  if(started!==session.generation)return;
  while(dirty&&draft&&session.unlocked){
   if(!hasContent(draft)&&!data().notes.some(n=>n.id===draft.id)){dirty=false;status('空白笔记不会保存');return;}
   const current=snapshot(),revision=version,generation=session.generation;
   current.updatedAt=new Date().toISOString();
   status('正在保存…');
   const pending=session.saveNote(current);saving=pending;
   try{await pending;}catch(error){if(generation===session.generation)status(`${error.message} 点击重试`,true);throw error;}finally{if(saving===pending)saving=null;}
   if(generation!==session.generation||!active)return;
   changed();if(version===revision){dirty=false;draft.updatedAt=current.updatedAt;status('已保存到本机');}
   renderList();
  }
 }
 async function settle(){
  try{await flush();return true;}catch(error){
   if(!session.unlocked){onError(error);return false;}
   const discard=await ask('尚有未保存的更改',`${error.message} 取消后可重试；放弃只丢弃尚未成功保存的更改。`,{accept:'放弃未保存更改',danger:true});
   if(discard){dirty=false;draft=null;editing=false;history=[];future=[];renderDetail();}return discard;
  }
 }
 async function leave(){if(working)return false;if(!active)return true;working=true;try{if(!await settle())return false;clear();return true;}finally{working=false;}}
 function clear(){stopTimers();active=false;selected=null;draft=null;editing=false;dirty=false;saving=null;version++;history=[];future=[];composing=false;activeTableId=null;textCaret=null;closeDialog();expandedTable=false;tableSelected=false;cellCursor=null;document.body.classList.remove('note-focus','document-editing','table-expanded','reading-table-expanded');}
 function reset(){clear();listPage=1;query='';tag='';sort='recent';tagListExpanded=false;tagQuery='';}
 function render(){
  const entering=!active;
  active=true;
  root.innerHTML=`<div class="notes-layout document-layout">
   <section class="list-panel notes-list" aria-label="笔记列表">
    <header class="page-heading notes-heading">
    <div class="note-library-title"><span class="notebook-mark" aria-hidden="true">${notebookIcon}</span><h1>笔记簿</h1></div>
    <div class="note-create">
     ${button('new','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14"/></svg>新建笔记','primary')}
     <details class="note-create-options"><summary aria-label="更多新建选项" title="更多新建选项"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="m5 8 5 5 5-5"/></svg></summary>
      <div><button type="button" data-note-action="new-md" data-new-md>新建 Markdown 笔记</button><button type="button" data-import-md>导入 Markdown 文件…</button></div>
     </details>
     <input type="file" data-md-file accept=".md,.markdown,text/markdown,text/plain" hidden>
    </div>
    </header>
    <div id="note-list-tools" class="list-toolbar">
     <label class="search-box" for="note-search">${searchIcon}<input id="note-search" type="search" aria-label="搜索笔记" placeholder="搜索标题、正文或标签" value="${esc(query)}"></label>
     <section class="tag-browser" aria-label="按标签筛选">
      <div class="tag-browser-heading"><strong>标签</strong><button type="button" data-note-action="tags">管理标签</button></div>
      <div class="tag-shortcuts" role="group" aria-label="筛选笔记">
       <div id="note-tag-choices"></div>
       <button type="button" id="more-note-tags" aria-controls="note-tag-panel" hidden></button>
      </div>
      <div id="note-tag-panel" hidden>
       <input id="note-tag-search" type="search" aria-label="查找标签" placeholder="按名称查找标签" value="${esc(tagQuery)}">
       <div id="note-tag-options" role="group" aria-label="可选标签"></div>
      </div>
     </section>
     <div class="note-results-tools"><span id="note-count" aria-live="polite"></span><label><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M3 5h13M3 10h9M3 15h5"/></svg><select id="note-sort" aria-label="笔记排序"><option value="recent">最近编辑</option><option value="date">记录日期</option></select></label></div>
    </div>
    <div id="note-rows"></div><div id="note-pagination"></div>
   </section>
   <section class="notes-detail document-detail" id="note-detail" aria-label="文档内容"></section>
  </div>`;
  $('#note-sort').value=sort;
  bindNoteImport();
  $('#note-search').oninput=e=>{query=e.target.value;listPage=1;refreshResults();};
  $('#more-note-tags').onclick=()=>{
   tagListExpanded=!tagListExpanded;tagQuery='';$('#note-tag-search').value='';
   renderTagFilters(data());
   if(tagListExpanded){
    const options=$('#note-tag-options'),selectedOption=options.querySelector('[aria-pressed=true]');
    options.scrollTop=selectedOption?.offsetTop??0;
    $('#note-tag-search').focus();
   }
  };
  $('#note-tag-panel').onkeydown=e=>{
   if(e.key==='Escape'&&!e.isComposing){
    e.preventDefault();e.stopPropagation();$('#more-note-tags').click();$('#more-note-tags').focus();
   }
  };
  $('#note-sort').onchange=e=>{sort=e.target.value;listPage=1;refreshResults();};
  const firstId=renderList();
  if(entering&&firstId&&!session.settings.verifyBeforeActions&&window.matchMedia('(min-width: 761px)').matches){
   automaticSelection=true;selected=firstId;$('.note-row').setAttribute('aria-pressed','true');
  }
  renderDetail();
 }
 function refreshResults(){
  const firstId=renderList();
  if(editing||!window.matchMedia('(min-width: 761px)').matches||$('.note-row[aria-pressed="true"]'))return;
  selected=session.settings.verifyBeforeActions?null:firstId??null;
  automaticSelection=true;
  if(selected)$('.note-row').setAttribute('aria-pressed','true');
  renderDetail();
 }
 function renderList(){
  if(!active||!$('#note-rows'))return;
  const store=data(),q=query.trim().toLocaleLowerCase();
  const tagNames=new Map(store.tags.map(t=>[t.id,t.name]));
  const list=store.notes.filter(n=>{
   if(tag===':untagged'&&n.tagIds.length)return false;
   if(tag&&tag!==':untagged'&&!n.tagIds.includes(tag))return false;
   return !q||[n.title,noteText(n),...n.tagIds.map(id=>tagNames.get(id))].some(s=>s?.toLocaleLowerCase().includes(q));
  }).sort(compareNotes);
  const view=paginate(list,listPage);listPage=view.page;$('#note-pagination').innerHTML=view.pages>1?paginationControls(view,'notes'):'';
  $('#note-count').textContent=`${list.length} 篇`;
  renderTagFilters(store);
  const group=(label,items,style='')=>items.length?`<section class="note-list-section ${style}"><h2>${label}</h2><div class="note-group-items">${items.map(note=>noteListRow(note,tagNames)).join('')}</div></section>`:'';
  const pinned=group('置顶',view.items.filter(n=>n.isPinned),'pinned-notes');
  const recent=group(sort==='date'?'按记录日期':'最近编辑',view.items.filter(n=>!n.isPinned));
  const filtered=Boolean(query||tag);
  $('#note-rows').innerHTML=list.length?pinned+recent:filtered
   ?`<div class="note-list-empty"><p>${query?'没有找到匹配的笔记':tag===':untagged'?'没有未加标签的笔记':'这个标签下还没有笔记'}</p>${query?button('clear-filter','清除搜索和筛选'):button('new','新建笔记')}</div>`
   :`<div class="note-list-empty empty-library"><span class="empty-notebook" aria-hidden="true">${notebookIcon}</span><p>还没有笔记</p>${button('write-first','写下第一篇笔记')}</div>`;
  return view.items[0]?.id;
 }
 function renderTagFilters(store){
  const chip=(id,label)=>`<button type="button" data-tag-filter="${esc(id)}" aria-pressed="${id===tag}">${esc(label)}</button>`;
  const tags=store.tags;
  const usePicker=tags.length>4||tags.some(t=>t.name.length>10)||tags.reduce((length,t)=>length+t.name.length,0)>16;
  if(!usePicker){tagListExpanded=false;tagQuery='';$('#note-tag-search').value='';}
  $('#note-tag-choices').innerHTML=chip('','全部')+chip(':untagged','未加标签')+(usePicker?'':tags.map(t=>chip(t.id,t.name)).join(''));
  const more=$('#more-note-tags'),current=tags.find(t=>t.id===tag);
  more.hidden=!usePicker;
  more.setAttribute('aria-expanded',String(tagListExpanded));
  more.setAttribute('data-selected',String(Boolean(current)));
  more.setAttribute('aria-label',current?`选择标签，当前为${current.name}`:`选择标签，共 ${tags.length} 个`);
  more.innerHTML=current?esc(current.name):`选择标签 <small>${tags.length}</small>`;
  $('#note-tag-panel').hidden=!tagListExpanded;
  const options=$('#note-tag-options');
  if(!tagListExpanded){options.innerHTML='';return;}
  function showMatches(){
   const term=tagQuery.trim().toLocaleLowerCase();
   const matches=tags.filter(t=>t.name.toLocaleLowerCase().includes(term));
   options.innerHTML=matches.map(t=>chip(t.id,t.name)).join('')||'<span class="tag-no-match" role="status">没有匹配的标签</span>';
  }
  showMatches();
  $('#note-tag-search').oninput=e=>{
   tagQuery=e.target.value;showMatches();options.scrollTop=0;
  };
 }
 function compareNotes(a,b){
  return Number(b.isPinned)-Number(a.isPinned)||(sort==='date'?b.recordDate.localeCompare(a.recordDate):0)||b.updatedAt.localeCompare(a.updatedAt);
 }
 function noteFormatMark(isMarkdown,table){
  const kind=isMarkdown?'markdown':table?'table':'text';
  const label=isMarkdown?'Markdown 笔记':table?'含表格笔记':'文字笔记';
  const shapes={
   markdown:'<rect x="2.5" y="4.5" width="19" height="15" rx="2.5"/><path d="M6 15v-6l3 3.5L12 9v6m4-6v6m-2-2 2 2 2-2"/>',
   table:'<rect x="3.5" y="4" width="17" height="16" rx="2.5"/><path d="M4 9h16M4 14h16M10 9v11"/>',
   text:'<path d="M13.5 2.8H6.8a2.3 2.3 0 0 0-2.3 2.3v13.8a2.3 2.3 0 0 0 2.3 2.3h10.4a2.3 2.3 0 0 0 2.3-2.3V8.8z"/><path d="M13.5 3v5.8h5.8M8 13h8m-8 3.5h5"/>'
  };
  return `<span class="note-format-mark format-${kind}" role="img" aria-label="${label}" title="${label}"><svg viewBox="0 0 24 24" aria-hidden="true">${shapes[kind]}</svg></span>`;
 }
 function noteListRow(note,tagNames){
  const text=note.sections
   ? note.sections.find(part=>part.type==='text'&&part.text.trim())?.text||''
   : documentText({...note,table:undefined});
  const table=note.sections?.find(part=>part.type==='table')?.table??note.table;
  const lines=text.trim().split('\n');
  if(!note.title.trim()&&lines[0]===noteTitle(note))lines.shift();
  const preview=note.format==='markdown'?markdownExcerpt(lines.join('\n')):lines.join(' ').trim().slice(0,200);
  const excerpt=preview||(table?`表格 · ${table.rows.length} 行 × ${table.columns.length} 列`:'');
  const date=sort==='date'?new Date(note.recordDate+'T12:00:00'):new Date(note.updatedAt);
  const when=sort==='recent'&&date.toDateString()===new Date().toDateString()
   ? date.toLocaleTimeString('zh-CN',{hour:'2-digit',minute:'2-digit'})
   : date.toLocaleDateString('zh-CN',{month:'numeric',day:'numeric'});
  const labels=note.tagIds.map(id=>tagNames.get(id)).filter(Boolean);
  return `<button class="note-row" data-note-id="${esc(note.id)}" aria-pressed="${note.id===selected}">
   ${noteFormatMark(note.format==='markdown',table)}
   <strong>${esc(noteTitle(note))}</strong><time datetime="${esc(sort==='date'?note.recordDate:note.updatedAt)}">${esc(when)}</time>
   ${excerpt?`<span class="note-row-preview">${esc(excerpt)}</span>`:''}
   ${labels.length?`<span class="note-row-tags">${labels.slice(0,2).map(label=>`<span># ${esc(label)}</span>`).join('')}${labels.length>2?`<small>+${labels.length-2}</small>`:''}</span>`:''}</button>`;
 }
 function renderDetail(){
  const el=$('#note-detail');if(!el)return;
  const n=draft??data().notes.find(n=>n.id===selected);
  const nextId=n?.id??'';
  if(el.dataset.documentId!==nextId){el.scrollTop=0;el.dataset.documentId=nextId;}
  document.body.classList.toggle('note-focus',Boolean(n)&&(!automaticSelection||editing));document.body.classList.toggle('document-editing',Boolean(n)&&editing);
  if(!n){
   editing=false;
   el.innerHTML=$('.note-row')?`<div class="notes-welcome">${notebookIcon}<h2>选择一篇笔记</h2></div>`:'';
   return;
  }
  if(!editing){renderReading(el,n);return;}
  if(!draft)draft=structuredClone(n);
  const isMarkdown=draft.format==='markdown';
  const hasSections=Boolean(draft.sections||draft.table);
  const source=hasSections?'':documentText(draft);
  el.innerHTML=`<div class="note-detail-toolbar document-toolbar note-editor-toolbar">
    ${notesBackButton}
    <button type="button" id="note-save-status" class="note-save-status" aria-live="polite" aria-keyshortcuts="Control+s Meta+s" title="立即保存（Ctrl / ⌘ + S）" data-note-action="retry">${dirty?'待保存':hasContent(draft)?'已保存到本机':'自动保存'}</button>
    ${button('done','完成','primary')}
   </div>
   <div class="document-paper note-editor-paper">
    <div class="document-writing-tools" role="group" aria-label="编辑工具"></div>
    <input id="note-title" class="document-title" aria-label="笔记标题" maxlength="100" placeholder="笔记标题" value="${esc(draft.title)}">
    <button class="note-tag-entry" type="button" data-note-action="pick-tags" aria-haspopup="dialog">${editorTagSummary()}</button>
    ${hasSections?mixedEditor():`<textarea id="note-body" class="document-body ${isMarkdown?'markdown-source':''}" aria-label="${isMarkdown?'Markdown 源码':'笔记正文'}" placeholder="${isMarkdown?'从这里开始写 Markdown…':'从这里开始写…'}" maxlength="20000" rows="12" spellcheck="false">${esc(source)}</textarea>`}
    ${isMarkdown?'<div id="markdown-preview" class="markdown-rendered" hidden></div>':''}
    <details class="document-properties">
     <summary>笔记信息${hasSections?'':`<span class="document-foot" id="document-word-count">${source.length} 字</span>`}</summary>
     <div class="note-meta-inputs">
      <label>记录日期<input id="note-date" type="date" value="${esc(draft.recordDate)}" required></label>
      ${session.settings.moduleLocks.notes?'<span class="note-storage-mode">加密保存在本机</span>':''}
     </div>
    </details>
   </div>`;
  syncTools();syncViewport();
  for(const [id,key] of [['note-title','title'],['note-date','recordDate']])$('#'+id).oninput=e=>{remember();draft[key]=e.target.value;touched();};
  $('#note-title').onkeydown=e=>{
   if(e.key==='Enter'&&!composing&&!e.isComposing){
    e.preventDefault();$('#note-body, .mixed-text')?.focus();
   }
  };
  if(draft.sections||draft.table){bindMixed();return;}
  const body=$('#note-body');resize(body);trackCaret(body);
  body.oninput=()=>{remember();draft.blocks=draft.format==='markdown'?[{...draft.blocks[0],text:body.value}]:documentBlocks(body.value);$('#document-word-count').textContent=`${body.value.length} 字`;resize(body);touched();};
 }

 function tableReading(table){
  const alignment=column=>['money','number','product'].includes(column.type)?' class="numeric"':'';
  return `<div class="note-table-scroll reading-table-scroll" tabindex="0" aria-label="可横向滚动的表格">
   <table class="note-table reading-table"><thead><tr>${table.columns.map(c=>`<th scope="col"${alignment(c)}>${esc(c.name)}</th>`).join('')}</tr></thead>
    <tbody>${table.rows.map(row=>`<tr>${table.columns.map(c=>`<td${alignment(c)}>${esc(c.type==='product'?calculated(()=>cellValue(table,row,c)):row[c.id]??'')}</td>`).join('')}</tr>`).join('')}</tbody>
   </table></div><div class="table-totals">${table.columns.filter(c=>c.sum).map(c=>`<span>${esc(c.name)}合计 <strong>${esc(calculated(()=>total(table,c)))}</strong></span>`).join('')}</div>`;
 }
 function editorTagSummary(){
  const labels=data().tags.filter(item=>draft.tagIds.includes(item.id)).map(item=>item.name);
  if(!labels.length)return '<span aria-hidden="true">＋</span> 添加标签';
  return `编辑标签 <span class="editor-tag-names">${esc(labels.join('、'))}</span>`;
 }
 function pickTags(){
  const noteId=draft.id,generation=session.generation,chosen=new Set(draft.tagIds);
  const isCurrent=()=>active&&editing&&draft?.id===noteId&&session.unlocked&&session.generation===generation;
  let search='';
  function show(){
   closeDialog();
   dialog.setAttribute('aria-labelledby','pick-tags-title');dialog.removeAttribute('aria-label');
   dialog.innerHTML=`<div class="tag-picker">
    <div class="dialog-heading"><h2 id="pick-tags-title">选择标签</h2><button type="button" class="icon-button" data-cancel-picker aria-label="取消选择">×</button></div>
    <input type="search" class="picker-query" aria-label="查找或新建标签" placeholder="查找或新建标签" maxlength="20" value="${esc(search)}">
    <div class="picker-options" role="group" aria-label="可选标签"></div>
    <button type="button" class="button secondary" data-create-choice hidden></button>
    <p class="inline-error" role="alert"></p>
    <div class="form-footer"><span class="picker-count" aria-live="polite"></span><button type="button" class="button secondary" data-cancel-picker>取消</button><button type="button" class="button primary" data-apply-choice>确定</button></div>
   </div>`;
   const panel=dialog.querySelector('.tag-picker'),input=panel.querySelector('.picker-query'),options=panel.querySelector('.picker-options'),create=panel.querySelector('[data-create-choice]'),error=panel.querySelector('.inline-error');
   const tags=data().tags;
   function updateCount(){
    panel.querySelector('.picker-count').textContent=`已选 ${chosen.size} / 10`;
    for(const box of options.querySelectorAll('input'))box.disabled=!box.checked&&chosen.size>=10;
    create.disabled=chosen.size>=10;
   }
   function showOptions(){
    const name=search.trim(),q=name.toLocaleLowerCase(),matches=tags.filter(t=>t.name.toLocaleLowerCase().includes(q));
    options.innerHTML=matches.map(t=>`<label><input type="checkbox" value="${esc(t.id)}" ${chosen.has(t.id)?'checked':''}><span>${esc(t.name)}</span></label>`).join('')
      ||`<p>${tags.length?'没有匹配的标签':'还没有标签，输入名称即可新建。'}</p>`;
    create.hidden=!name||matches.some(t=>t.name.toLocaleLowerCase()===q);
    create.textContent=`新建并选中「${name}」`;
    updateCount();
   }
   input.oninput=()=>{search=input.value;error.textContent='';showOptions();};
   options.onchange=e=>{
    if(e.target.checked)chosen.add(e.target.value);else chosen.delete(e.target.value);
    updateCount();
   };
   panel.querySelectorAll('[data-cancel-picker]').forEach(el=>el.onclick=()=>closeDialog());
   panel.querySelector('[data-apply-choice]').onclick=()=>{
    if(!isCurrent())return;
    if(chosen.size!==draft.tagIds.length||draft.tagIds.some(id=>!chosen.has(id))){
     remember(true);draft.tagIds=[...chosen];touched();
     $('[data-note-action="pick-tags"]').innerHTML=editorTagSummary();
    }
    closeDialog();
   };
   create.onclick=()=>void run(async()=>{
    const name=search.trim();
    if(name.length>20||/[,，]/.test(name)){error.textContent='标签最多 20 字，不能包含逗号。';input.focus();return;}
    if(session.settings.verifyBeforeActions){
     const verified=await authorize();if(!isCurrent())return;
     show();if(!verified)return;
    }
    const creatingPanel=dialog.querySelector('.tag-picker');
    for(const control of creatingPanel.querySelectorAll('input,button:not([data-cancel-picker])'))control.disabled=true;
    try{
     const newTag=await session.createTag(name);
     if(!isCurrent())return;
     changed();renderList();
     if(!dialog.contains(creatingPanel))return;
     chosen.add(newTag.id);search='';show();
    }catch(err){
     if(!isCurrent()){if(!session.unlocked&&active)onError(err);return;}
     if(!dialog.contains(creatingPanel))return;
     show();dialog.querySelector('.tag-picker .inline-error').textContent=err.message;
    }
   });
   showOptions();dialog.showModal();
   (options.querySelector('input:checked')||options.querySelector('input')||input).focus();
  }
  show();
 }
 function renderReading(el,n){
  const table=n.table;
  let readIndex=0;const readTable=t=>`<div class="reading-table-block"><button class="button secondary reading-expand" type="button" data-expand-reading="${readIndex++}">展开表格</button>${tableReading(t)}</div>`;
  const body=n.format==='markdown'?`<div class="markdown-rendered">${renderMarkdown(documentText(n))||'<p class="document-empty">暂无正文</p>'}</div>`:n.sections?n.sections.map(part=>part.type==='table'?readTable(part.table):`<div class="document-reading-body mixed-reading-text" data-read-section="${esc(part.id)}">${esc(part.text)}</div>`).join(''):table?readTable(table):`<div class="document-reading-body">${esc(documentText(n))||'<span class="document-empty">暂无正文</span>'}</div>`;
  const tagsById=new Map(data().tags.map(tag=>[tag.id,tag]));
  const tags=n.tagIds.map(id=>tagsById.get(id)).filter(Boolean);
  const isMarkdown=n.format==='markdown',hasTable=table||n.sections?.some(part=>part.type==='table');
  el.innerHTML=`<div class="note-detail-toolbar document-toolbar reading-toolbar">${notesBackButton}
      <div class="document-kind"><span aria-hidden="true">${noteFormatMark(isMarkdown,hasTable)}</span>${isMarkdown?'Markdown 笔记':hasTable?'含表格笔记':'文字笔记'}</div>
      <div class="reading-actions">${button('edit','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m15 5 4 4M4 20l4-1L20 7a2.8 2.8 0 0 0-4-4L4 15z"/></svg>编辑')}
       <details class="notes-more"><summary aria-label="更多笔记操作"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/></svg></summary><div>${button('pin',n.isPinned?'取消置顶':'置顶笔记')}${button('copy','复制全文')}${n.format==='markdown'?button('export-md','导出 .md'):''}${button('delete','删除笔记','danger')}</div></details>
      </div>
     </div>
   <article class="document-paper document-reading">
    <header class="note-reader-header">
     <h2>${esc(noteTitle(n))}</h2>
     <div class="note-byline"><time datetime="${esc(n.updatedAt)}">更新于 ${esc(dateLabel(n.updatedAt))}</time>
      ${n.isPinned?`<span class="reader-pin">${pinIcon}置顶</span>`:''}
      ${tags.length?`<div class="reader-tags" role="group" aria-label="按标签浏览">${tags.map(tag=>`<button type="button" data-browse-note-tag="${esc(tag.id)}" aria-label="查看标签「${esc(tag.name)}」的笔记"># ${esc(tag.name)}</button>`).join('')}</div>`:''}
     </div>
    </header>
    <div class="note-reader-content">${body}</div>
   </article>`;
 }

 function resize(el,minHeight=360){
  // Measure off-flow: shrinking the live textarea clamps iOS's scroll position.
  const measure=el.cloneNode(false);measure.removeAttribute('id');measure.removeAttribute('name');measure.setAttribute('aria-hidden','true');measure.tabIndex=-1;measure.value=el.value;
  Object.assign(measure.style,{position:'fixed',top:'0',left:'0',visibility:'hidden',pointerEvents:'none',width:`${el.getBoundingClientRect().width}px`,height:'0',minHeight:'0',maxHeight:'none',overflow:'hidden'});
  el.parentElement.append(measure);
  try{const height=`${Math.max(minHeight,measure.scrollHeight+2)}px`;if(el.style.height!==height)el.style.height=height;}finally{measure.remove();}
 }
 async function open(id=null,created=null,fromOverview=false,initialTag=tag){
  if(!await settle()||id&&!await authorize())return;
  const all=id?data().notes:null;
  const n=id?all.find(n=>n.id===id):(created??newNote());if(!n)return;
  if(fromOverview){
   query='';tag='';tagListExpanded=false;tagQuery='';
   $('#note-search').value='';$('#note-tag-search').value='';
   listPage=id?Math.floor(all.sort(compareNotes).findIndex(item=>item.id===id)/10)+1:1;
  }
  automaticSelection=false;
  if(!id){
   listPage=1;
   if(initialTag&&data().tags.some(t=>t.id===initialTag))n.tagIds=[initialTag];
  }
  mdPreview=false;textCaret=null;tableSelected=false;cellCursor=null;expandedTable=false;selected=n.id;editing=!id;draft=id?null:n;
  dirty=false;history=[];future=[];renderList();renderDetail();
  if(!id&&(n.table||hasContent(n)))touched();if(!id)$('#note-title')?.focus();window.scrollTo(0,0);
 }

 function bindNoteImport(){
  const fileInput=$('[data-md-file]');
  $('[data-import-md]').onclick=()=>{
   $('.note-create-options').open=false;
   $('.note-create-options summary').focus();
   fileInput.click();
  };
  fileInput.onchange=()=>{const file=fileInput.files[0];if(!file)return;const generation=session.generation,initialTag=tag;fileInput.value='';void run(async()=>{
   if(!/\.(md|markdown)$/i.test(file.name))throw Error('请选择 .md 或 .markdown 文件。');
   if(file.size>100000)throw Error('Markdown 文件过大，正文最多 20,000 字。');
   const text=new TextDecoder('utf-8',{fatal:true}).decode(await file.arrayBuffer()).replace(/^\uFEFF/,'');
   if(generation!==session.generation||!active||!session.unlocked)return;
   const note=newMarkdown(text,file.name.replace(/\.(md|markdown)$/i,'').slice(0,100));await open(null,note,false,initialTag);
  });};
 }
 function markdownTools(){if(mdPreview)return button('md-preview','返回源码');return `${button('md-preview',mdPreview?'返回源码':'预览')}${button('md-heading','标题')}${button('md-bold','加粗')}${button('md-list','列表')}${button('md-code','代码')}<details class="notes-more"><summary aria-label="更多 Markdown 工具">•••</summary><div>${button('md-quote','引用')}${button('md-link','链接')}${button('md-table','表格')}${button('undo','撤销')}${button('redo','重做')}</div></details>`;}
 function insertMarkdown(kind){
  if(composing||mdPreview)return;
  const body=$('#note-body');if(!body)return;
  const start=body.selectionStart,end=body.selectionEnd,selectedText=body.value.slice(start,end);
  const snippets={heading:['## ','标题',''],bold:['**','加粗文字','**'],list:['- ','列表项',''],code:['`','代码','`'],quote:['> ','引用内容',''],link:['[','链接文字','](https://example.com)'],table:['','| 列一 | 列二 |\n| --- | --- |\n| 内容 | 内容 |','']};
  const [prefix,placeholder,suffix]=snippets[kind],line=['heading','list','quote','table'].includes(kind),before=line&&start>0&&body.value[start-1]!=='\n'?'\n':'';
  const text=selectedText||placeholder,insert=before+prefix+text+suffix+(line?'\n':'');
  if(body.value.length-(end-start)+insert.length>20000){toast('正文最多 20,000 字。');return;}
  remember(true);body.setRangeText(insert,start,end,'end');draft.blocks=[{...draft.blocks[0],text:body.value}];resize(body);touched();$('#document-word-count').textContent=`${body.value.length} 字`;
  body.focus({preventScroll:true});body.setSelectionRange(start+before.length+prefix.length,start+before.length+prefix.length+text.length);
 }

 const calculated=fn=>{try{return format(fn());}catch(error){return error.message.includes('除数')?'除数不能为 0':'待修正';}};

 function currentTable(){return draft.sections?draft.sections.find(p=>p.id===activeTableId)?.table:draft.table;}
 function setCurrentTable(table){if(draft.sections)draft.sections.find(p=>p.id===activeTableId).table=table;else draft.table=table;}
 function tableRoot(){return $('#table-settings-host');}
 function gridRoot(){return root.querySelector(`[data-table-id="${activeTableId}"]`);}
 function trackCaret(el){
  const capture=()=>{textCaret={noteId:draft.id,offset:el.selectionStart,...(el.dataset.sectionText?(draft.sections?{sectionId:el.dataset.sectionText}:{plain:true}):el.dataset.textGap!==undefined?{gap:Number(el.dataset.textGap)}:{plain:true})};};
  for(const event of ['focus','click','keyup','select','input','blur'])el.addEventListener(event,capture);
  el.addEventListener('focus',()=>{tableSelected=false;syncTools();});
 }
 function mixedEditor(){
  const parts=draft.sections??(legacyEditingParts=mixedSections(draft));
  if(!parts.some(p=>p.id===activeTableId&&p.type==='table'))activeTableId=parts.find(p=>p.type==='table')?.id??null;
  const textArea=(value,attrs)=>`<textarea class="mixed-text" ${attrs} aria-label="文档正文" rows="1">${esc(value)}</textarea>`;
  const gap=index=>textArea('',`data-text-gap="${index}"`);
  return parts.map((part,index)=>`${part.type==='table'&&(index===0||parts[index-1].type==='table')?gap(index):''}<section class="document-section">${part.type==='text'?textArea(part.text,`data-section-text="${esc(part.id)}"`):tableGrid(part.table,part.id)}</section>`).join('')+(!parts.length||parts.at(-1).type==='table'?gap(parts.length):'')+'<div id="table-settings-host" hidden></div>';

 }
 function bindMixed(){
  const legacyParts=legacyEditingParts;
  root.querySelectorAll('[data-section-text],[data-text-gap]').forEach(el=>{
   const resizeText=()=>resize(el,48);resizeText();
   el.oninput=()=>{
    const sections=draft.sections??legacyParts;
    if(el.dataset.textGap!==undefined&&sections.length>=60){toast('单篇最多 60 个内容段。');el.value='';resizeText();return;}
    remember();
    if(!draft.sections){draft.sections=sections;delete draft.table;draft.blocks=documentBlocks('');activeTableId=sections.find(p=>p.type==='table')?.id??null;}
    let part=sections.find(p=>p.id===el.dataset.sectionText);
    if(!part){const index=Number(el.dataset.textGap);part={id:crypto.randomUUID(),type:'text',text:''};sections.splice(index,0,part);delete el.dataset.textGap;el.dataset.sectionText=part.id;
     root.querySelectorAll('[data-text-gap]').forEach(other=>{if(Number(other.dataset.textGap)>=index)other.dataset.textGap=Number(other.dataset.textGap)+1;});}
    part.text=el.value;resizeText();touched();
   };
   const deleteBoundary=(e,direction)=>{
    if(composing||e.isComposing||el.selectionStart!==el.selectionEnd||el.selectionStart!==(direction<0?0:el.value.length)||!draft.sections)return;
    const result=deleteTextBoundary(draft.sections,el.dataset.sectionText,direction);if(!result)return;
    e.preventDefault();remember(true);draft.sections=result.sections;textCaret=null;renderDetail();touched();
    const text=root.querySelector(`[data-section-text="${result.focusId}"]`);
    if(text){text.focus();text.setSelectionRange(result.offset,result.offset);text.dispatchEvent(new Event('select'));}
    else{const grid=root.querySelector(`[data-table-id="${result.focusId}"]`),cells=grid?.querySelectorAll('[data-table-row]');(direction<0?cells?.[cells.length-1]:cells?.[0])?.focus();}
   };
   el.addEventListener('keydown',e=>{if(e.key==='Backspace')deleteBoundary(e,-1);else if(e.key==='Delete')deleteBoundary(e,1);});
   el.addEventListener('beforeinput',e=>{if(e.inputType==='deleteContentBackward')deleteBoundary(e,-1);else if(e.inputType==='deleteContentForward')deleteBoundary(e,1);});
   trackCaret(el);
  });
  bindGrids();
 }
 async function sectionAction(el){
  if(!editing)return;
  if(el.dataset.editTable){activeTableId=el.dataset.editTable;renderDetail();return;}
  if(el.dataset.removePart){if(!await ask('移除这张表格？','表格会被移除，可在当前编辑过程撤销。',{accept:'移除',danger:true}))return;remember(true);if(draft.sections)draft.sections=draft.sections.filter(p=>p.id!==el.dataset.removePart);else delete draft.table;expandedTable=false;tableSelected=false;document.body.classList.remove('table-expanded');textCaret=null;renderDetail();touched();return;}
  const blank=newTable();blank.columns[1]={...blank.columns[1],name:'内容',type:'text'};
  const result=insertDocumentTable(draft,blank,textCaret?.noteId===draft.id?textCaret:null);
  remember(true);draft.sections=result.sections;draft.blocks=documentBlocks('');delete draft.table;
  activeTableId=result.tableId;textCaret=null;tableSelected=true;renderDetail();touched();gridRoot()?.querySelector('[data-table-row]')?.focus();
 }

 function syncViewport(){
  const v=window.visualViewport;if(!v)return;
  for(const [name,value] of [['--keyboard-inset',`${Math.max(0,window.innerHeight-v.height-v.offsetTop)}px`],['--editor-height',`${v.height}px`]])if(root.style.getPropertyValue(name)!==value)root.style.setProperty(name,value);
 }
 function syncTools(){
  const bar=$('.document-writing-tools');if(!bar)return;
  if(draft?.format==='markdown'){bar.innerHTML=markdownTools();return;}
  bar.innerHTML=tableSelected&&currentTable()?`${button('previous-cell','上一格')}${button('next-cell','下一格')}${button('add-row','＋ 行')}${button('quick-column','＋ 列')}${button('calculate','计算')}<details class="notes-more"><summary aria-label="更多表格操作">•••</summary><div>${button('undo','撤销')}${button('redo','重做')}${button('columns','列设置')}${button('remove-current-row','删除当前行')}${button('remove-current-table','删除表格','danger')}</div></details>`:
   `${button('undo','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m8 4-5 5 5 5M3 9h10a7 7 0 0 1 0 14" transform="translate(0 -2)"/></svg>撤销')}
    ${button('redo','<svg viewBox="0 0 24 24" aria-hidden="true"><path d="m16 4 5 5-5 5m5-5H11a7 7 0 0 0 0 14" transform="translate(0 -2)"/></svg>重做')}
    <button class="button secondary insert-table-direct" type="button" data-insert-part="table"><svg viewBox="0 0 24 24" aria-hidden="true"><rect x="3" y="4" width="18" height="16" rx="2"/><path d="M3 10h18M10 10v10"/></svg>插入表格</button>`;
  root.querySelectorAll('[data-table-id]').forEach(el=>el.classList.toggle('selected-table',tableSelected&&el.dataset.tableId===activeTableId));
 }
 function tableGrid(t,id){return `<div class="inline-table ${expandedTable&&activeTableId===id?'expanded-table':''}" data-table-id="${esc(id)}"><div class="table-caption"><span>${t.rows.length} 行 · ${t.columns.length} 列</span><button type="button" class="button secondary" data-expand-table="${esc(id)}">${expandedTable&&activeTableId===id?'收起表格':'展开'}</button></div><div class="note-table-scroll"><table class="note-table"><thead><tr>${t.columns.map(c=>`<th><button type="button" data-configure-column="${esc(c.id)}">${esc(c.name)}</button></th>`).join('')}</tr></thead><tbody>${t.rows.map((row,i)=>`<tr>${t.columns.map(c=>`<td>${c.type==='product'?`<output data-table-result="${i}:${esc(c.id)}">${calculated(()=>cellValue(t,row,c))}</output>`:`<input aria-label="第${i+1}行 ${esc(c.name)}" data-table-row="${i}" data-table-col="${esc(c.id)}" type="${c.type==='date'?'date':'text'}" ${['number','money'].includes(c.type)?'inputmode="decimal"':''} maxlength="500" value="${esc(row[c.id]??'')}" autocomplete="off">`}</td>`).join('')}</tr>`).join('')}</tbody></table></div><button type="button" class="table-append-row" data-append-row>＋ 行</button><div class="table-totals" aria-live="polite">${t.columns.filter(c=>c.sum).map(c=>`<span>${esc(c.name)}合计 <strong data-table-total="${esc(c.id)}">${esc(calculated(()=>total(t,c)))}</strong></span>`).join('')}</div></div>`;}
 function selectGrid(wrapper){if(activeTableId!==wrapper.dataset.tableId)cellCursor=null;activeTableId=wrapper.dataset.tableId;tableSelected=true;textCaret=null;syncTools();}
 function bindGrids(){
  root.querySelectorAll('[data-table-id]').forEach(wrapper=>{
   wrapper.addEventListener('focusin',e=>{selectGrid(wrapper);if(e.target.dataset.tableRow!==undefined)cellCursor={row:Number(e.target.dataset.tableRow),col:e.target.dataset.tableCol};});
   wrapper.querySelectorAll('[data-table-row]').forEach(el=>{
    el.oninput=()=>{selectGrid(wrapper);remember();currentTable().rows[Number(el.dataset.tableRow)][el.dataset.tableCol]=el.value;updateTotals();touched();};
    el.onkeydown=e=>{if(e.key==='Tab'){e.preventDefault();moveCell(e.shiftKey?-1:1);}else if(e.key==='Enter'&&!e.isComposing){e.preventDefault();moveCell(1);}};
   });
   wrapper.querySelector('[data-append-row]').onclick=()=>{selectGrid(wrapper);void run(()=>action('add-row'));};
   wrapper.querySelector('[data-expand-table]').onclick=()=>{selectGrid(wrapper);if(!expandedTable)returnScroll=window.scrollY;expandedTable=!expandedTable;document.body.classList.toggle('table-expanded',expandedTable);renderDetail();if(!expandedTable)window.scrollTo(0,returnScroll);};
   wrapper.querySelectorAll('[data-configure-column]').forEach(el=>el.onclick=()=>{selectGrid(wrapper);showSettings();const card=tableRoot().querySelector(`[data-column-card="${el.dataset.configureColumn}"]`);card.open=true;card.scrollIntoView({block:'nearest'});});
  });syncTools();
 }
 function moveCell(delta){
  const fields=[...gridRoot().querySelectorAll('[data-table-row]')];let index=fields.findIndex(el=>Number(el.dataset.tableRow)===cellCursor?.row&&el.dataset.tableCol===cellCursor?.col);
  index=Math.max(0,Math.min(fields.length-1,index+delta));fields[index]?.focus();fields[index]?.scrollIntoView({block:'nearest',inline:'nearest'});
 }
 function showSettings(calculation=false){
  const host=tableRoot();if(!host||!currentTable())return;
  const body=calculation?`<p class="table-hint">选择需要合计的列；填写数字后，合计自动更新。</p><div class="sum-options">${currentTable().columns.map(c=>`<label><span>${esc(c.name)}</span><input type="checkbox" data-quick-sum="${esc(c.id)}" ${c.sum?'checked':''} ${c.type==='date'?'disabled':''} aria-label="${esc(c.name)}底部合计"></label>`).join('')}</div><button class="button secondary" type="button" data-advanced-calculation>设置计算列（加减乘除）</button>`:tableEditor();
  host.hidden=false;host.innerHTML=`<div class="settings-sheet" role="dialog" aria-modal="true" aria-label="${calculation?'计算与合计':'表格设置'}"><div class="settings-sheet-heading"><strong>${calculation?'计算与合计':'表格设置'}</strong><button type="button" class="button secondary" data-close-settings>完成</button></div>${body}</div>`;
  const close=()=>{host.hidden=true;host.replaceChildren();renderDetail();};host.querySelector('[data-close-settings]').onclick=close;
  host.onkeydown=e=>{if(e.key==='Escape'){e.preventDefault();close();}if(e.key==='Tab'){const fields=[...host.querySelectorAll('button,input,select,summary')].filter(el=>!el.disabled&&el.getClientRects().length);if(e.shiftKey&&document.activeElement===fields[0]){e.preventDefault();fields.at(-1)?.focus();}else if(!e.shiftKey&&document.activeElement===fields.at(-1)){e.preventDefault();fields[0]?.focus();}}};
  if(calculation){
   host.querySelectorAll('[data-quick-sum]').forEach(el=>el.onchange=()=>{let next;try{next=tableWithTotal(currentTable(),el.dataset.quickSum,el.checked);}catch(error){el.checked=!el.checked;toast('这列包含非数字内容，请先修改内容再开启合计。');return;}remember(true);setCurrentTable(next);touched();renderDetail();showSettings(true);});
   host.querySelector('[data-advanced-calculation]').onclick=()=>{showSettings();$('#table-new-type').value='product';$('#new-column-formula').hidden=false;$('#table-new-name').focus();};
  }else{host.querySelector('.table-properties').open=true;bindTable();}
  host.querySelector('[data-close-settings]').focus();
 }
 function tableEditor(){const t=currentTable();return `<details class="table-properties"><summary>设置列</summary><p class="table-hint">可修改列名和类型，按需开启求和。计算列可选择两个数字或金额列进行加、减、乘、除。</p>${t.columns.map(c=>columnSettings(t,c)).join('')}<div class="table-add-column"><label>新列名称<input id="table-new-name" maxlength="40" placeholder="例如：时长、进度、得分"></label><label>列类型<select id="table-new-type" aria-label="新列类型">${typeOptions('text',true)}</select></label><div id="new-column-formula" hidden>${formulaControls(t,{id:'new',factors:[],operator:'+'})}</div>${button('add-column','＋ 添加列')}</div></details>`;}

 const types={text:'文本',number:'数字',money:'金额',date:'日期',product:'计算'};
 function typeOptions(selected,includeFormula=false){return Object.entries(types).filter(([key])=>includeFormula||key!=='product').map(([key,label])=>`<option value="${key}" ${key===selected?'selected':''}>${label}</option>`).join('');}
 function formulaControls(t,c){const numeric=t.columns.filter(x=>['number','money'].includes(x.type));const options=selected=>numeric.map(x=>`<option value="${esc(x.id)}" ${x.id===selected?'selected':''}>${esc(x.name||'未命名列')}</option>`).join('');return `<div class="table-formula" data-formula="${esc(c.id)}"><select aria-label="计算左侧列" data-factor="0">${options(c.factors[0])}</select><select aria-label="运算方式" data-operator>${Object.entries(operators).map(([op,label])=>`<option value="${op}" ${op===(c.operator??'*')?'selected':''}>${label}</option>`).join('')}</select><select aria-label="计算右侧列" data-factor="1">${options(c.factors[1]??numeric[1]?.id)}</select></div>`;}
 function columnSettings(t,c){const index=t.columns.findIndex(column=>column.id===c.id);return `<details class="table-column-card" data-column-card="${esc(c.id)}"><summary><strong data-column-caption="${esc(c.id)}">${esc(c.name||'未命名列')}</strong><span>${types[c.type]}${c.sum?' · 求和':''}</span></summary><div class="table-column-setting"><label class="column-field column-position">列位置<select aria-label="${esc(c.name)}列位置" data-column-position="${esc(c.id)}">${t.columns.map((other,i)=>`<option value="${i}" ${i===index?'selected':''}>第 ${i+1} 列</option>`).join('')}</select></label><label class="column-field">列名称<input aria-label="列名 ${esc(c.name)}" data-column-name="${esc(c.id)}" maxlength="40" value="${esc(c.name)}"></label>${c.type==='product'?'<span>自动计算</span>':`<label class="column-field">内容类型<select aria-label="列类型 ${esc(c.name)}" data-column-type="${esc(c.id)}">${typeOptions(c.type)}</select></label>`}${['number','money','product'].includes(c.type)?`<label class="column-sum"><input type="checkbox" data-column-sum="${esc(c.id)}" ${c.sum?'checked':''}>底部显示合计</label>`:''}${c.type==='product'?formulaControls(t,c):''}<button type="button" data-remove-column="${esc(c.id)}">删除此列</button></div></details>`;}
 function refreshTableSettings(){const opened=[...root.querySelectorAll('[data-column-card][open]')].map(el=>el.dataset.columnCard);renderDetail();showSettings();root.querySelectorAll('[data-column-card]').forEach(el=>el.open=opened.includes(el.dataset.columnCard));}

 function updateTotals(){const t=currentTable();gridRoot().querySelectorAll('[data-table-result]').forEach(el=>{const [index,id]=el.dataset.tableResult.split(':');el.textContent=calculated(()=>cellValue(t,t.rows[index],t.columns.find(c=>c.id===id)));});gridRoot().querySelectorAll('[data-table-total]').forEach(el=>{const c=t.columns.find(c=>c.id===el.dataset.tableTotal);el.textContent=c.sum?calculated(()=>total(t,c)):'';});}

 function bindTable(){
  tableRoot().querySelectorAll('[data-column-position]').forEach(el=>el.onchange=()=>{
   const id=el.dataset.columnPosition,target=Number(el.value);if(currentTable().columns[target]?.id===id)return;
   const next=moveTableColumn(currentTable(),id,target);remember(true);setCurrentTable(next);refreshTableSettings();touched();
   const field=tableRoot().querySelector(`[data-column-position="${id}"]`);field.scrollIntoView({block:'nearest'});field.focus({preventScroll:true});
  });
  tableRoot().querySelectorAll('[data-table-row]').forEach(el=>el.oninput=()=>{remember();currentTable().rows[Number(el.dataset.tableRow)][el.dataset.tableCol]=el.value;updateTotals();touched();});
  $('#table-new-type').onchange=e=>{$('#new-column-formula').hidden=e.target.value!=='product';};
  tableRoot().querySelectorAll('[data-column-type]').forEach(el=>el.onchange=()=>{const next=structuredClone(currentTable()),column=next.columns.find(c=>c.id===el.dataset.columnType);column.type=el.value;if(!['number','money'].includes(column.type))column.sum=false;try{validateTable(next);}catch(error){el.value=currentTable().columns.find(c=>c.id===el.dataset.columnType).type;toast('无法转换：'+error.message);return;}remember(true);setCurrentTable(next);refreshTableSettings();touched();});
  tableRoot().querySelectorAll('[data-formula]').forEach(el=>{if(el.dataset.formula==='new')return;el.onchange=()=>{remember(true);const c=currentTable().columns.find(c=>c.id===el.dataset.formula);c.factors=[...el.querySelectorAll('[data-factor]')].map(x=>x.value);c.operator=el.querySelector('[data-operator]').value;refreshTableSettings();touched();};});
  tableRoot().querySelectorAll('[data-column-name]').forEach(el=>el.oninput=()=>{remember();currentTable().columns.find(c=>c.id===el.dataset.columnName).name=el.value;tableRoot().querySelectorAll('[data-column-caption]').forEach(caption=>{if(caption.dataset.columnCaption===el.dataset.columnName)caption.textContent=el.value||'未命名列';});const index=currentTable().columns.findIndex(c=>c.id===el.dataset.columnName);gridRoot().querySelectorAll('[data-configure-column]')[index].textContent=el.value;tableRoot().querySelectorAll('[data-factor] option').forEach(option=>{option.textContent=currentTable().columns.find(c=>c.id===option.value)?.name||'未命名列';});currentTable().columns.forEach((c,i)=>{if(c.type==='product')gridRoot().querySelectorAll('[data-configure-column]')[i].innerHTML=esc(c.name)+'<small>'+esc(formulaLabel(currentTable(),c))+'</small>';});gridRoot().querySelectorAll('.table-totals [data-table-total]').forEach(output=>{output.parentElement.firstChild.textContent=currentTable().columns.find(c=>c.id===output.dataset.tableTotal).name+'合计 ';});touched();});

  tableRoot().querySelectorAll('[data-column-sum]').forEach(el=>el.onchange=()=>{remember();currentTable().columns.find(c=>c.id===el.dataset.columnSum).sum=el.checked;refreshTableSettings();touched();});
  tableRoot().querySelectorAll('[data-remove-row],[data-remove-column]').forEach(el=>el.onclick=()=>void run(async()=>{
   const id=el.dataset.removeColumn;
   if(id&&currentTable().columns.length===1)throw Error('至少保留一列。');
   if(id&&currentTable().columns.some(c=>c.factors?.includes(id)))throw Error('这列被计算列引用，请先修改计算方式或删除对应计算列。');
   if(!await ask(id?'删除这一列？':'删除这一行？','其中的内容也会移除，可在当前编辑过程撤销。',{accept:'删除',danger:true}))return;
   remember(true);if(id){currentTable().columns=currentTable().columns.filter(c=>c.id!==id);currentTable().rows.forEach(row=>delete row[id]);}else currentTable().rows.splice(Number(el.dataset.removeRow),1);renderDetail();touched();
  }));
 }

 async function manageTags(){
  if(!await settle()||!await authorize())return;
  const generation=session.generation;
  const current=()=>session.unlocked&&active&&session.generation===generation;
  const show=(focusId='')=>{
   if(!current())return;
   const store=data(),counts=new Map();
   for(const note of store.notes)for(const id of note.tagIds)counts.set(id,(counts.get(id)||0)+1);
   closeDialog();dialog.removeAttribute('aria-label');dialog.setAttribute('aria-labelledby','manage-note-tags-title');
   dialog.innerHTML=`<div class="dialog-heading"><h2 id="manage-note-tags-title">管理标签</h2><button type="button" class="icon-button" data-close-tags aria-label="关闭标签管理">×</button></div>
    <form class="tag-create-form"><label for="new-note-tag">新标签名称</label><div><input id="new-note-tag" maxlength="20" placeholder="例如：读书" autocomplete="off" required><button class="button primary">创建标签</button></div></form>
    <p class="inline-error" data-tag-error role="alert"></p>
    <div class="notes-tag-list">${store.tags.map(t=>`<div class="notes-tag-row"><span>${esc(t.name)}<small>${counts.get(t.id)||0} 篇笔记</small></span><button type="button" class="button secondary" data-rename-tag="${esc(t.id)}">改名</button><button type="button" class="button secondary" data-delete-tag="${esc(t.id)}">删除</button></div>`).join('')||'<p>还没有标签。创建后，就可以在笔记里选用。</p>'}</div>`;
   dialog.showModal();dialog.querySelector('[data-close-tags]').onclick=()=>closeDialog();
   const form=dialog.querySelector('form'),input=form.querySelector('input');
   (dialog.querySelector(`[data-rename-tag="${focusId}"]`)||input).focus();
   form.onsubmit=e=>{e.preventDefault();void run(async()=>{
    const name=input.value.trim();
    if(store.tags.some(t=>t.name.toLocaleLowerCase()===name.toLocaleLowerCase())){
     dialog.querySelector('[data-tag-error]').textContent='这个标签已经存在。';input.focus();return;
    }
    try{await session.createTag(name);}catch(error){
     if(current()&&dialog.contains(form))dialog.querySelector('[data-tag-error]').textContent=error.message;
     onError(error);return;
    }
    if(!current())return;
    changed();renderList();if(dialog.contains(form))show();toast('标签已创建。');
   });};
   dialog.querySelectorAll('[data-rename-tag],[data-delete-tag]').forEach(el=>el.onclick=()=>void run(async()=>{
    const id=el.dataset.renameTag||el.dataset.deleteTag,t=store.tags.find(t=>t.id===id),removing=Boolean(el.dataset.deleteTag);
    const result=await ask(removing?'删除标签':'重命名标签',removing?`将从 ${counts.get(id)||0} 篇笔记中移除「${t.name}」，笔记内容保留。`:'名称最多 20 字。',removing?{danger:true,accept:'删除标签'}:{input:t.name,accept:'保存'});
    if(!current())return;
    if(result){
     try{await session.changeNoteTag(id,removing?null:result);}catch(error){onError(error);show(id);return;}
     if(!current())return;
     if(removing){
      if(tag===id){tag='';listPage=1;}
      for(const n of [draft,...history,...future])if(n)n.tagIds=n.tagIds.filter(value=>value!==id);
     }
     changed();refreshResults();renderDetail();
    }
    show(id);
   }));
  };
  show();
 }
 async function startEditing(selector='#note-body, .mixed-text, [data-table-row]',selection=null){
  if(editing||!await authorize())return;
  const note=data().notes.find(n=>n.id===selected);if(!note)return;
  draft=structuredClone(note);editing=true;dirty=false;mdPreview=false;textCaret=null;history=[];future=[];
  renderDetail();
  const field=$(selector)||$('#note-title');
  field.focus();
  if(selection)field.setSelectionRange(selection[0],selection[1]);
 }
 async function action(name){
  if(name==='md-preview'&&editing&&draft?.format==='markdown'){
   mdPreview=!mdPreview;const body=$('#note-body'),preview=$('#markdown-preview');
   if(mdPreview)preview.innerHTML=renderMarkdown(documentText(draft))||'<p>暂无正文</p>';
   body.hidden=mdPreview;preview.hidden=!mdPreview;$('.document-foot').hidden=mdPreview;syncTools();if(!mdPreview)resize(body);return;
  }
  if(name.startsWith('md-')&&editing&&draft?.format==='markdown'){insertMarkdown(name.slice(3));return;}

  if(name==='pin'&&!editing){
   if(!await authorize())return;
   const note=data().notes.find(n=>n.id===selected);if(!note)return;
   await session.saveNote({...note,isPinned:!note.isPinned});changed();listPage=1;renderList();renderDetail();return;
  }
  if(name==='edit'){await startEditing();return;}
  if(name==='pick-tags'){if(editing&&draft)pickTags();return;}
  if(name==='done'){await flush();if(dirty)return;expandedTable=false;tableSelected=false;document.body.classList.remove('table-expanded');editing=false;draft=null;history=[];future=[];renderList();renderDetail();($('[data-note-action="edit"]')||$('.note-create [data-note-action="new"]'))?.focus({preventScroll:true});return;}
  if(['undo','redo','add-row','add-column','retry'].includes(name)&&!editing)return;

  if(name==='previous-cell'||name==='next-cell'){moveCell(name==='previous-cell'?-1:1);return;}
  if(name==='quick-column'){if(currentTable().columns.length>=12)throw Error('最多 12 列。');remember(true);const c={id:crypto.randomUUID(),name:'列 '+(currentTable().columns.length+1),type:'text'};currentTable().columns.push(c);renderDetail();touched();gridRoot()?.querySelector(`[data-table-col="${c.id}"]`)?.focus();return;}
  if(name==='remove-current-table'){await sectionAction({dataset:{removePart:activeTableId}});expandedTable=false;tableSelected=false;document.body.classList.remove('table-expanded');syncTools();return;}
  if(name==='remove-current-row'){if(cellCursor===null||!currentTable().rows[cellCursor.row]){toast('请先点选要删除的行中的单元格。');return;}if(!await ask('删除当前行？','可在编辑过程撤销。',{accept:'删除',danger:true}))return;remember(true);currentTable().rows.splice(cellCursor.row,1);cellCursor=null;renderDetail();touched();return;}
  if(name==='new'||name==='write-first'){await open();return;}
  if(name==='new-md'){$('.note-create-options').open=false;await open(null,newMarkdown());return;}
  if(name==='add-row'){if(currentTable().rows.length>=500)throw Error('最多 500 行。');remember(true);currentTable().rows.push({});renderDetail();touched();gridRoot()?.querySelectorAll('[data-table-row]')[ (currentTable().rows.length-1)*currentTable().columns.filter(c=>c.type!=='product').length ]?.focus();return;}
  if(name==='columns'||name==='calculate'){showSettings(name==='calculate');return;}
  if(name==='add-column'){if(currentTable().columns.length>=12)throw Error('最多 12 列。');const type=$('#table-new-type').value,column={id:crypto.randomUUID(),name:$('#table-new-name').value.trim()||'新列',type,sum:false};if(type==='product'){const controls=$('#new-column-formula');column.factors=[...controls.querySelectorAll('[data-factor]')].map(el=>el.value);column.operator=controls.querySelector('[data-operator]').value;if(column.factors.some(id=>!id))throw Error('请先添加数字或金额列，再选择参与计算的列。');}validateTable({...currentTable(),columns:[...currentTable().columns,column]});remember(true);currentTable().columns.push(column);refreshTableSettings();touched();return;}
  if(name==='retry'){await flush();return;}
  if(name==='back'){if(await settle()){expandedTable=false;tableSelected=false;document.body.classList.remove('table-expanded');draft=null;selected=null;editing=false;dirty=false;render();}return;}
  if(name==='undo'||name==='redo'){
   const source=name==='undo'?history:future,target=name==='undo'?future:history;
   if(!source.length)return;target.push(snapshot());draft=source.pop();mdPreview=false;textCaret=null;lastHistory=0;renderDetail();touched();$('#note-body')?.focus();return;
  }
  if(name==='tags'){await manageTags();return;}
  if(name==='clear-filter'){listPage=1;query='';tag='';$('#note-search').value='';refreshResults();$('#note-search').focus();return;}
  if(!await settle()||!await authorize())return;
  const n=data().notes.find(n=>n.id===selected);if(!n)return;
  if(name==='export-md'&&n.format==='markdown'){
   const url=URL.createObjectURL(new Blob([documentText(n)],{type:'text/markdown;charset=utf-8'}));const link=document.createElement('a');link.href=url;link.download=(noteTitle(n).replace(/[\\/:*?"<>|\x00-\x1f]/g,'_').slice(0,80)||'文档')+'.md';document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(url),10000);toast('已导出 Markdown 源文件。');return;
  }
  if(name==='copy'){
   closeDialog();dialog.innerHTML=`<h2>复制文档</h2><p class="gate-hint">内容将进入系统剪贴板。</p><div class="form-footer"><button class="button secondary" data-close-copy>取消</button><button class="button primary" data-copy-note>复制全文</button></div>`;dialog.removeAttribute('aria-labelledby');dialog.setAttribute('aria-label','复制文档');dialog.showModal();
   dialog.querySelector('[data-close-copy]').onclick=()=>closeDialog();
   dialog.querySelector('[data-copy-note]').onclick=()=>{const generation=session.generation;navigator.clipboard?.writeText(`${noteTitle(n)}\n${documentText(n)}`).then(()=>{if(generation===session.generation){closeDialog();toast('文档已复制。');}}).catch(()=>toast('浏览器未允许复制，请手动选择文字。'));};return;
  }
  if(name==='delete'){
   if(!await ask('删除这篇文档？',`「${noteTitle(n)}」将直接删除，应用内无法恢复。之前导出的备份不受影响。`,{danger:true,accept:'确认删除'}))return;
   await session.deleteNote(n.id);changed();selected=null;draft=null;editing=false;dirty=false;render();toast('文档已删除。');
  }
 }
 async function run(work){if(working||!active||!session.unlocked)return;working=true;const generation=session.generation;try{await work();}catch(error){if(generation===session.generation||(!session.unlocked&&active))onError(error);}finally{working=false;}}
 document.addEventListener('click',e=>{
  if(active&&!e.target.closest('.note-create-options')){
   const menu=$('.note-create-options[open]');if(menu)menu.open=false;
  }
 });
 root.addEventListener('dblclick',e=>{
  if(!active||editing||!window.matchMedia('(min-width: 761px) and (hover: hover)').matches)return;
  const target=e.target.closest('.note-reader-header h2, .document-reading-body');
  if(!target)return;
  const selector=target.matches('h2')?'#note-title':target.dataset.readSection?`[data-section-text="${CSS.escape(target.dataset.readSection)}"]`:'#note-body';
  const selection=window.getSelection();
  const offsets=selection?.anchorNode===target.firstChild&&selection.focusNode===target.firstChild
   ?[Math.min(selection.anchorOffset,selection.focusOffset),Math.max(selection.anchorOffset,selection.focusOffset)]:null;
  void run(()=>startEditing(selector,offsets));
 });
 document.addEventListener('keydown',e=>{
  if(!active||e.defaultPrevented||composing||e.isComposing||document.querySelector('dialog[open]'))return;
  if(e.key==='Escape'){
   const menu=$('.note-create-options[open], .notes-more[open]');
   if(menu){e.preventDefault();menu.open=false;menu.querySelector('summary').focus();return;}
  }
  if(!editing)return;
  if((e.ctrlKey||e.metaKey)&&!e.altKey&&!e.shiftKey&&e.key.toLowerCase()==='s'){
   e.preventDefault();void run(flush);return;
  }
  if(e.key==='Escape'&&root.contains(e.target)&&e.target.closest('#note-detail')&&!e.target.matches('input[type=date],select')){
   e.preventDefault();
   if($('#table-settings-host:not([hidden])')){$('[data-close-settings]').click();return;}
   if(expandedTable){$('.expanded-table [data-expand-table]').click();return;}
   void run(()=>action('done'));
  }
 });
 root.addEventListener('pointerdown',e=>{if(editing&&e.target.closest('.document-writing-tools button'))e.preventDefault();});
 root.addEventListener('click',e=>{
  if(!active)return;
  const filterButton=e.target.closest('[data-tag-filter]');
  if(filterButton){
   tag=filterButton.dataset.tagFilter;listPage=1;tagListExpanded=false;tagQuery='';$('#note-tag-search').value='';
   refreshResults();($('#note-tag-choices [aria-pressed=true]')||$('#more-note-tags')).focus({preventScroll:true});return;
  }
  const tagLink=e.target.closest('[data-browse-note-tag]');
  if(tagLink){
   void run(async()=>{
    if(editing||!await settle())return;
    tag=tagLink.dataset.browseNoteTag;query='';listPage=1;tagListExpanded=false;tagQuery='';
    if(window.matchMedia('(max-width: 760px)').matches)selected=null;
    render();($('#note-tag-choices [aria-pressed=true]')||$('#more-note-tags')).focus();window.scrollTo(0,0);
   });
   return;
  }
  const pager=e.target.closest('[data-list-kind="notes"][data-list-page]');if(pager){void run(async()=>{if(!await settle())return;listPage=Number(pager.dataset.listPage);refreshResults();$('.notes-heading').scrollIntoView({block:'start'});});return;}
  const readingExpand=e.target.closest('[data-expand-reading]');if(readingExpand){const block=readingExpand.closest('.reading-table-block'),opening=!block.classList.contains('expanded-reading-table');if(opening)returnScroll=window.scrollY;block.classList.toggle('expanded-reading-table',opening);document.body.classList.toggle('reading-table-expanded',opening);readingExpand.textContent=opening?'收起表格':'展开表格';if(!opening)window.scrollTo(0,returnScroll);return;}
  const sectionEl=e.target.closest('[data-insert-part],[data-remove-part],[data-edit-table]');if(sectionEl){void run(()=>sectionAction(sectionEl));return;}
  const actionEl=e.target.closest('[data-note-action]'),row=e.target.closest('[data-note-id]');
  if(actionEl)void run(()=>action(actionEl.dataset.noteAction));else if(row)void run(()=>open(row.dataset.noteId));
 });
 root.addEventListener('compositionstart',()=>{if(active)composing=true;});
 root.addEventListener('compositionend',()=>{if(active){composing=false;if(dirty)touched();}});
 let editorWidth=Math.round(root.clientWidth);
 const resizeEditor=()=>{
  if(!active||!editing)return;syncViewport();
  const width=Math.round(root.clientWidth);if(width===editorWidth)return;editorWidth=width;
  if($('#note-body'))resize($('#note-body'));
  root.querySelectorAll('.mixed-text').forEach(el=>resize(el,48));
 };
 const scrollViewport=()=>{if(active&&editing)syncViewport();};
 window.addEventListener('resize',resizeEditor,{passive:true});window.visualViewport?.addEventListener('resize',resizeEditor,{passive:true});window.visualViewport?.addEventListener('scroll',scrollViewport,{passive:true});
 window.addEventListener('beforeunload',e=>{if(active&&(dirty||saving||rowDraftDirty)){e.preventDefault();e.returnValue='';}});
 return {render,leave,reset,flush,new:()=>run(()=>open(null,null,true,'')),open:id=>run(()=>open(id,null,true)),get active(){return active;}};
}
