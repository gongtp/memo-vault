import {noteTitle} from './notes-model.mjs';
import {createNotes} from './notes.js';
import {mountOfflineSettings} from './offline.js';
import {ConflictError,LockedError} from './vault.mjs';
import {ModuleVault,parseBackupFile,MAX_BACKUP_BYTES} from './module-vault.mjs';
import {installAutoLock} from './lifecycle.mjs';
import {createAccountCategoryEditor} from './account-category-editor.mjs';
const paths = {
 chevron:'<path d="m7 10 5 5 5-5"/>',
 more:'<circle cx="5" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="12" cy="12" r="1.5" fill="currentColor" stroke="none"/><circle cx="19" cy="12" r="1.5" fill="currentColor" stroke="none"/>',

 trash:'<path d="M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15M10 10v7m4-7v7"/>',
 grid:'<rect x="3" y="3" width="7" height="7" rx="1.5"/><rect x="14" y="3" width="7" height="7" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>',
 key:'<circle cx="8" cy="8" r="5"/><path d="m11.5 11.5 9 9m-3-3 3-3m-6 0 3-3"/>',
 note:'<rect x="4" y="3" width="16" height="18" rx="3"/><path d="M8 8h8M8 12h8M8 16h5"/>',
 card:'<rect x="2" y="5" width="20" height="14" rx="3"/><path d="M2 10h20M6 15h4"/>',
 folder:'<path d="M3 7V5a2 2 0 0 1 2-2h5l3 3h6a2 2 0 0 1 2 2v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2Z"/>',
 shield:'<path d="m12 3 8 3v6c0 5-8 9-8 9s-8-4-8-9V6Z"/><path d="m8 12 3 3 5-6"/>',
 settings:'<path d="M10.186 4.723L10.678 2.592L13.322 2.592L13.814 4.723L15.863 5.571L17.717 4.413L19.587 6.283L18.429 8.137L19.277 10.186L21.408 10.678L21.408 13.322L19.277 13.814L18.429 15.863L19.587 17.717L17.717 19.587L15.863 18.429L13.814 19.277L13.322 21.408L10.678 21.408L10.186 19.277L8.137 18.429L6.283 19.587L4.413 17.717L5.571 15.863L4.723 13.814L2.592 13.322L2.592 10.678L4.723 10.186L5.571 8.137L4.413 6.283L6.283 4.413L8.137 5.571Z"/><circle cx="12" cy="12" r="3"/>',
 lock:'<rect x="5" y="10" width="14" height="11" rx="3"/><path d="M8 10V7a4 4 0 0 1 8 0v3m-4 5v2"/>',
 help:'<circle cx="12" cy="12" r="9"/><path d="M9.5 8.5a2.5 2.5 0 1 1 4 2c-1 .5-1.5 1-1.5 2.5m0 3h.01"/>',
 plus:'<path d="M12 5v14M5 12h14"/>',
 search:'<circle cx="10.5" cy="10.5" r="6.5"/><path d="m16 16 4 4"/>',
 star:'<path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9Z"/>',
 clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/>',
 copy:'<rect x="8" y="8" width="12" height="13" rx="2"/><path d="M16 8V5a2 2 0 0 0-2-2H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h3"/>',
 eye:'<path d="M2 12s3-7 10-7 10 7 10 7-3 7-10 7S2 12 2 12Z"/><circle cx="12" cy="12" r="3"/>',
 edit:'<path d="m15 4 5 5M4 20l5-1L21 7a2 2 0 0 0-5-5L4 14Zm0 0h16"/>',
 arrow:'<path d="M7 17 17 7M7 7h10v10"/>',
 back:'<path d="m14 5-7 7 7 7"/>',
 download:'<path d="M12 3v12m-4-4 4 4 4-4M4 16v5h16v-5"/>',
 github:'<path fill="currentColor" stroke="none" d="M12 2a10 10 0 0 0-3.2 19.5v-2.6c-2.5.5-3-1-3-1-.4-1-1-1.3-1-1.3-.8-.6 0-.6 0-.6.9 0 1.4.9 1.4.9.8 1.4 2.1 1 2.7.8.1-.6.3-1 .6-1.3-2-.2-4.2-1-4.2-4.5 0-1 .3-1.8 1-2.5-.1-.3-.5-1.2.1-2.5 0 0 .8-.3 2.7 1a9 9 0 0 1 4.9 0c1.9-1.3 2.7-1 2.7-1 .6 1.3.2 2.2.1 2.5.7.7 1 1.5 1 2.5 0 3.5-2.2 4.3-4.2 4.5.3.3.6.9.6 1.7v3.4A10 10 0 0 0 12 2Z"/>'
};
const icon = (name) => `<svg viewBox="0 0 24 24" aria-hidden="true">${paths[name] || paths.key}</svg>`;
function hydrateIcons(){document.querySelectorAll('[data-icon]').forEach(el=>el.outerHTML=icon(el.dataset.icon));}
const escapeHTML = (value='') => String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const ACCOUNT_BATCH_SIZE=40;
let accounts=[],accountLimit=ACCOUNT_BATCH_SIZE,onlyFavorites=false;
const session=new ModuleVault();
let organizingGroups=false,groupFromForm=false,directoryRoot=null;
const groupEditor=createAccountCategoryEditor({session,escapeHTML,perform,afterSave:finishGroupEdit});
let page='overview',filter='全部',query='',selected=null,sort='recent',editId=null,showPassword=false,pendingImport=null;
let existing=false,ready=false,busy=false,authAction=null,authorization=null,revealTimer,authTimer,pendingDelete=null,pendingOptionDelete=null;
const channel=typeof BroadcastChannel==='function'?new BroadcastChannel('memo-vault-updates'):null;
const content=document.getElementById('page-content');
const notesSession=new Proxy(session,{get(target,key){if(key==='generation')return target.notesGeneration;if(key==='unlocked')return target.isOpen('notes');if(key==='settings')return {...target.settings,verifyBeforeActions:target.policy.notes&&target.settings.verifyBeforeActions};const value=Reflect.get(target,key);return typeof value==='function'?value.bind(target):value;}});
const notes=createNotes({session:notesSession,root:content,changed,toast,onError:error=>{
 if(error instanceof ConflictError||!session.isOpen('notes')){lock(errorText(error));return;}
 toast(errorText(error));
}});
const platform = a => `<span class="platform-icon" aria-hidden="true">${a.logo ? icon(a.logo) : escapeHTML(a.letter)}</span>`;
const banner=()=>`<div class="demo-banner secure-banner">${icon('shield')}<span>${session.settings.usesInitialPassword?'正在使用公开初始密码，请在设置中修改。':'账号本地与导出始终加密。'} · ${session.settings.verifyBeforeActions?'操作前再次验证已开启':'解锁后无需重复验证'}</span><button data-action="explain">安全说明 →</button></div>`;
function render(){
 document.body.dataset.section=page;
 parkGate();
 accounts=session.isOpen('accounts')?session.accounts:[];
 document.getElementById('nav-count').textContent=session.isOpen('accounts')?accounts.length:'';
 document.querySelectorAll('[data-page]').forEach(el=>{el.classList.toggle('active',el.dataset.page===page);el.setAttribute('aria-current',el.dataset.page===page?'page':'false');});
 if(['accounts','notes'].includes(page)&&!session.isOpen(page)){
  content.replaceChildren();$('gate').hidden=false;content.append($('gate'));void refreshGate();return;
 }
 if(page==='accounts') renderAccounts();
 if(page==='overview') renderOverview();
 if(page==='settings') renderSettings();
 if(page==='notes') notes.render();
}
function renderAccounts(){
 content.innerHTML=`<div class="page-heading account-page-heading">
   <h1>${organizingGroups?'整理分类':'账号档案'}</h1>${organizingGroups?'':'<button type="button" class="button primary account-add" data-action="add">'+icon('plus')+'添加账号</button>'}
  </div><div class="accounts-layout${organizingGroups?' is-organizing':''}"><section class="list-panel" aria-label="${organizingGroups?'分类目录':'账号列表'}">
   <div class="list-toolbar">
    ${organizingGroups?'':`<div class="account-views" role="group" aria-label="账号视图">
     <button type="button" data-account-view="all" aria-pressed="${!onlyFavorites}">全部账号</button>
     <button type="button" class="favorite-filter" data-account-view="favorites" aria-pressed="${onlyFavorites}">${icon('star')}常用</button>
    </div>
    <label class="search-box" for="search">${icon('search')}<input id="search" type="search" aria-label="搜索账号" placeholder="搜索平台、账号或备注" value="${escapeHTML(query)}"></label>
    <div id="account-category-filters" class="account-category-filters" role="group" aria-label="按分类筛选账号"></div>`}
    <div class="account-group-bar">${organizingGroups?'<h2>分类</h2>':''}<span id="list-count" aria-live="polite"></span>
     ${organizingGroups?'':'<select class="sort-select" id="sort" aria-label="账号排序"><option value="recent">最近更新</option><option value="name">名称排序</option></select>'}
     <button type="button" data-action="organize-categories" aria-pressed="${organizingGroups}">${organizingGroups?'完成':'整理分类'}</button>
    </div>
   </div><div id="account-rows" class="${organizingGroups?'account-groups':'account-results'}"></div>
  </section>${organizingGroups?'':'<aside class="detail-panel" id="detail" aria-label="账号详情"></aside>'}</div>`;
 if(!organizingGroups){
  $('sort').value=sort;
  $('search').oninput=e=>{
   showPassword=false;clearTimeout(revealTimer);query=e.target.value;accountLimit=ACCOUNT_BATCH_SIZE;renderRows();
  };
  $('sort').onchange=e=>{hidePassword();sort=e.target.value;accountLimit=ACCOUNT_BATCH_SIZE;renderRows();};
 }
 renderRows();
}
function renderRows(){
 const {categories,categoryParents=[]}=session.options;
 const parents=new Map(categoryParents.map(link=>[link.name,link.parent]));
 const groups=new Map(categories.filter(name=>!parents.has(name)).map(name=>[name,{children:[],count:0}]));
 for(const {parent,name} of categoryParents)groups.get(parent).children.push(name);
 const records=organizingGroups?accounts:accountsInCurrentView();
 if(!organizingGroups&&accounts.some(account=>!account.category))groups.set('',{children:[],count:0});
 const categoryCounts=new Map();
 for(const account of records){
  const category=account.category||'',group=groups.get(parents.get(category)??category);
  if(group)group.count++;
  categoryCounts.set(category,(categoryCounts.get(category)??0)+1);
 }
 if(organizingGroups){
  $('list-count').textContent=`${categories.length} 个分类`;
  $('account-rows').innerHTML=renderCategoryDirectory(groups);
  return;
 }
 const category=filter.startsWith('category:')?filter.slice(9):null;
 const root=parents.get(category)??category;
 if(root!==null&&!groups.has(root))filter='全部';
 const group=groups.get(root);
 $('account-category-filters').innerHTML=renderCategoryFilters(groups,categoryCounts,group?root:null,records.length);
 const list=accountsForCategory(records);
 const visible=list.slice(0,accountLimit);
 if(!visible.some(a=>a.id===selected))selected=window.matchMedia('(min-width: 761px)').matches?visible[0]?.id??null:null;
 $('list-count').textContent=`${list.length} 个账号`;
 if(list.length){
  const more=visible.length<list.length?'<button type="button" class="account-load-more" data-account-more>显示更多账号</button>':'';
  $('account-rows').innerHTML=visible.map(accountRow).join('')+more;
 }else{
  const label=accounts.length?'清除搜索和筛选':'添加第一个账号';
  const message=!accounts.length?'档案中还没有账号':query||onlyFavorites?'没有匹配的账号':'此分类暂无账号';
  $('account-rows').innerHTML=`<div class="empty">${icon(accounts.length?'search':'folder')}<p>${message}</p><button class="button secondary" data-action="${accounts.length?'reset':'add'}">${label}</button></div>`;
 }
 renderDetail();
}
function renderCategoryFilters(groups,counts,root,total){
 const option=(value,text,selected)=>`<option value="${escapeHTML(value)}"${selected?' selected':''}>${escapeHTML(text)}</option>`;
 const rootOptions=[option('全部',`全部分类（${total}）`,root===null)];
 for(const [name,group] of groups){
  rootOptions.push(option('category:'+name,`${name||'未分类'}（${group.count}）`,root===name));
 }
 const group=groups.get(root);
 const hasChildren=Boolean(group?.children.length);
 let childOptions;
 if(hasChildren){
  childOptions=[option('category:'+root,`全部（${group.count}）`,filter==='category:'+root)];
  for(const name of group.children)childOptions.push(option('category:'+name,`${name}（${counts.get(name)??0}）`,filter==='category:'+name));
 }else childOptions=[option('',root===null?'先选一级分类':'无二级分类',true)];
 const field=(label,attribute,options,value,disabled=false)=>
  `<label class="category-filter-field"><span class="category-filter-label">${label}</span><span class="category-filter-value" aria-hidden="true">${escapeHTML(value)}</span><select ${attribute} aria-label="${label}" title="${escapeHTML(value)}"${disabled?' disabled':''}>${options.join('')}</select>${icon('chevron')}</label>`;
 const parentText=root===null?'全部分类':root||'未分类';
 const childText=hasChildren?(filter==='category:'+root?'全部':filter.slice(9)):(root===null?'先选一级分类':'无二级分类');
 return field('一级分类','data-group-root',rootOptions,parentText)+field('二级分类','data-group-filter',childOptions,childText,!hasChildren);
}
function renderCategoryDirectory(groups){
 const parts=['<button type="button" class="group-create-root" data-group-new-root>'+icon('plus')+'新建一级分类</button>'];
 if(groupEditor.active&&groupEditor.anchor===null)parts.push(groupEditor.render());
 for(const [name,group] of groups){
  const open=name===directoryRoot,label=escapeHTML(name);
  parts.push(`<section class="account-group"><div class="account-group-heading">
   <button type="button" class="account-group-toggle" data-account-group="${label}" aria-expanded="${open}" title="${label}">${icon('chevron')}<span class="group-name">${label}</span><small class="group-count">${group.count}</small></button>${groupTool('edit',name,'编辑分类','edit')}${groupTool('add',name,'添加子分类','plus')}</div>`);
  if(open){
   parts.push('<div class="account-group-body">');
   if(groupEditor.active&&groupEditor.anchor===name)parts.push(groupEditor.render());
   if(group.children.length){
    parts.push(`<div class="group-directory" role="group" aria-label="${label}的子分类">`);
    for(const child of group.children){
     const text=escapeHTML(child);
     parts.push(`<div class="group-directory-row"><button type="button" class="group-directory-edit" data-group-edit="${text}" aria-label="编辑子分类 · ${text}"><span class="group-child-name">${text}</span>${icon('edit')}</button></div>`);
     if(groupEditor.active&&groupEditor.anchor===child)parts.push(groupEditor.render());
    }
    parts.push('</div>');
   }
   parts.push('</div>');
  }
  parts.push('</section>');
 }
 return parts.join('');
}
function appendAccountRows(button){
 const list=filteredAccounts();
 const next=list.slice(accountLimit,accountLimit+ACCOUNT_BATCH_SIZE);
 const parent=button.parentElement;
 const scrollY=window.scrollY;
 button.insertAdjacentHTML('beforebegin',next.map(accountRow).join(''));
 accountLimit+=ACCOUNT_BATCH_SIZE;
 if(next.length)parent.querySelector(`[data-account="${next[0].id}"]`)?.focus({preventScroll:true});
 if(accountLimit>=list.length)button.remove();
 if(window.scrollY!==scrollY)window.scrollTo({top:scrollY,behavior:'instant'});
}
function accountRow(a){
 return `<button class="account-row ${a.id===selected?'selected':''}" data-account="${a.id}" aria-label="查看 ${escapeHTML(a.name)} · ${escapeHTML(a.username)} 的详情" aria-pressed="${a.id===selected}" ${groupFromForm?'disabled':''}>
  <span class="account-identity">${platform(a)}<span class="account-text"><strong>${escapeHTML(a.name)}</strong><small class="row-username">${escapeHTML(a.username)}</small></span></span>
  ${a.favorite?`<span class="star-icon on" aria-label="常用账号">${icon('star')}</span>`:''}</button>`;
}
function groupTool(action,name,label,symbol){
 const title=escapeHTML(label+' · '+name);
 return `<button type="button" class="group-icon-action" data-group-${action}="${escapeHTML(name)}" title="${title}" aria-label="${title}">${icon(symbol)}</button>`;
}
function filteredAccounts(){
 return accountsForCategory(accountsInCurrentView());
}
function accountsForCategory(records){
 if(filter.startsWith('category:')){
  const name=filter.slice(9),included=new Set([name]);
  for(const link of session.options.categoryParents??[])if(link.parent===name)included.add(link.name);
  records=records.filter(account=>included.has(account.category));
 }
 return records.sort((a,b)=>sort==='name'?a.name.localeCompare(b.name,'zh-CN'):b.date.localeCompare(a.date)||b.id-a.id);
}
function includeAccountAt(index){
 accountLimit=Math.max(accountLimit,Math.ceil((index+1)/ACCOUNT_BATCH_SIZE)*ACCOUNT_BATCH_SIZE);
}
function revealAccountGroup(account){
 filter='category:'+rootOfCategory(account.category||'');
}
function rootOfCategory(name){
 return session.options.categoryParents?.find(link=>link.name===name)?.parent??name;
}
function accountsInCurrentView(){
 const keyword=query.toLowerCase(),favorites=onlyFavorites||filter==='常用';
 return accounts.filter(account=>{
  if(favorites&&!account.favorite)return false;
  return !keyword||[account.name,account.username,account.phone,account.note].some(value=>value?.toLowerCase().includes(keyword));
 });
}
function renderDetail(){
 const detail=document.getElementById('detail');
 if(!detail)return;
 const account=accounts.find(item=>item.id===selected);
 if(!account){
  detail.innerHTML='<button class="mobile-back" data-action="back">返回账号列表</button><div class="empty">选择一个账号，查看详细信息。</div>';
  return;
 }
 let website;
 try {
  const url=new URL(account.url);
  if(['https:','http:'].includes(url.protocol))website=url;
 } catch { /* An account may have no website. */ }

 const copy=(key,label)=>`<button class="reader-action reader-copy" data-copy="${key}" aria-label="复制${label}" title="复制${label}">${icon('copy')}复制</button>`;
 const field=(label,value,controls='')=>`<div class="reader-field">
  <dt>${label}</dt><dd><span class="reader-value">${value}</span>${controls?`<span class="reader-controls">${controls}</span>`:''}</dd>
 </div>`;
 const password=showPassword?escapeHTML(account.password):'••••••••';
 const reveal=`<button class="reader-action" data-action="reveal" aria-label="${showPassword?'隐藏':'查看'}密码" title="${showPassword?'隐藏':'查看'}密码" aria-pressed="${showPassword}">${icon('eye')}</button>`;
 const favorite=account.favorite?'取消常用':'设为常用';
 detail.innerHTML=`<article class="account-reader">
  <header class="reader-toolbar">
   <button class="reader-back" data-action="back" aria-label="返回账号列表">${icon('back')}全部账号</button>
   <button class="reader-edit" data-action="edit">${icon('edit')}编辑</button>
   <details class="account-options">
    <summary aria-label="更多账号操作">${icon('more')}</summary>
    <div class="account-options-list">
     <button data-action="favorite">${icon('star')}${favorite}</button>
     <button class="remove-account" data-action="delete">${icon('trash')}删除账号</button>
    </div>
   </details>
  </header>
  <div class="reader-identity">
   ${platform(account)}<div class="reader-heading-copy"><h2>${escapeHTML(account.name)}</h2>
    <div class="reader-byline"><span class="reader-category">${icon('folder')}${escapeHTML(categoryPath(account.category)||'未分类')}</span><time class="reader-updated" datetime="${escapeHTML(account.date)}">更新于 ${escapeHTML(account.date)}</time></div>
   </div>
  </div>
  <section class="account-info-section" aria-labelledby="login-data-heading"><h3 id="login-data-heading">登录凭据</h3>
  <dl class="reader-fields credential-fields">
   ${field('登录账号',escapeHTML(account.username),copy('username','登录账号'))}
   ${account.password?field('密码',`<span class="${showPassword?'':'reader-mask'}">${password}</span>`,reveal+copy('password','密码')):field('密码','无需保存密码')}
  </dl></section>
  <section class="account-info-section" aria-labelledby="account-info-heading"><h3 id="account-info-heading">账号信息</h3>
  <dl class="reader-fields record-fields">
   ${website?field('网站',`<a href="${escapeHTML(website.href)}" target="_blank" rel="noopener noreferrer">${escapeHTML(website.hostname)}${icon('arrow')}</a>`):''}
   ${field('登录方式',escapeHTML(account.method||'未设置'))}
   ${account.phone?field('手机号',escapeHTML(account.phone),copy('phone','手机号')):''}
  </dl></section>
  ${account.note?`<section class="reader-memo" aria-label="备注"><h3>备注</h3><p>${escapeHTML(account.note)}</p></section>`:''}
 </article>`;
}
function renderOverview(){
 const accountsOpen=session.isOpen('accounts'),notesOpen=session.isOpen('notes');
 const favorites=accountsOpen?accounts.filter(a=>a.favorite).sort((a,b)=>b.date.localeCompare(a.date)||b.id-a.id):[];
 const recent=notesOpen?session.noteData.notes.sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt)):[];
 const today=new Intl.DateTimeFormat('zh-CN',{year:'numeric',month:'long',day:'numeric',weekday:'long'}).format(new Date());
 const shortDate=new Intl.DateTimeFormat('zh-CN',{month:'short',day:'numeric'});
 const empty=(symbol,message,pageName,label,shortcut='')=>`<div class="desk-empty">
   <span class="desk-symbol">${icon(symbol)}</span><div><p>${message}</p>
   <button type="button" data-page="${pageName}" data-shortcut="${shortcut}">${label} ${icon('chevron')}</button></div></div>`;
 const recentRow=n=>{
   const markdown=n.format==='markdown', table=n.table||n.sections?.some(part=>part.type==='table');
   const kind=markdown?'Markdown 笔记':table?'含表格笔记':'文字笔记';
   return `<button type="button" class="desk-entry desk-note" data-page="notes" data-open-note="${escapeHTML(n.id)}">
    <span class="desk-symbol ${markdown?'desk-markdown':table?'desk-table':'desk-text'}">${icon(markdown?'edit':table?'grid':'note')}</span>
    <span class="desk-entry-copy"><strong>${escapeHTML(noteTitle(n))}</strong><small>${kind}</small></span>
    <time datetime="${escapeHTML(n.updatedAt)}">${shortDate.format(new Date(n.updatedAt))}</time></button>`;
 };
 content.innerHTML=`<header class="page-heading desk-heading">
   <div><h1>我的工作台</h1><p class="desk-date">${today}</p></div>
   <div class="desk-actions"><button type="button" class="button primary" data-page="accounts" data-shortcut="search">${icon(accountsOpen?'search':'key')}${accountsOpen?'查找账号':'解锁账号档案'}</button>
    <button type="button" class="button secondary" data-page="notes" data-shortcut="new-note">${icon(notesOpen?'plus':'lock')}${notesOpen?'写笔记':'解锁笔记簿'}</button></div>
  </header>
  <div class="overview-modules">
   <section class="desk-section desk-favorites"><header><h2>${icon('star')}常用账号</h2><button type="button" data-page="accounts" aria-label="查看全部账号">全部账号 ${icon('chevron')}</button></header>
    ${!accountsOpen?empty('lock','账号档案已锁定','accounts','输入主密码解锁'):favorites.length?
     favorites.slice(0,4).map(a=>`<button type="button" class="desk-entry" data-page="accounts" data-open-account="${a.id}">${platform(a)}<span class="desk-entry-copy"><strong>${escapeHTML(a.name)}</strong><small>${escapeHTML(a.username)}</small></span></button>`).join(''):
     accounts.length?empty('star','将账号标为常用，即可在这里打开。','accounts','选择常用账号'):empty('key','还没有保存的登录账号。','accounts','添加第一个账号','add-account')}
   </section>
   <div class="desk-side"><section class="desk-section desk-recent"><header><h2>${icon('clock')}最近笔记</h2><button type="button" data-page="notes" aria-label="查看全部笔记">全部笔记 ${icon('chevron')}</button></header>
    ${!notesOpen?empty('lock','笔记簿已锁定','notes','输入主密码解锁'):recent.length?
     recent.slice(0,4).map(recentRow).join(''):empty('note','还没有笔记','notes','新建笔记','new-note')}
   </section>
   <button type="button" class="desk-storage" data-page="settings"><span class="desk-symbol">${icon('shield')}</span><span class="desk-entry-copy"><strong>备份与保护设置</strong><small>数据保存在此设备</small></span>${icon('chevron')}</button></div>
  </div>`;
}
function renderSettings(){
 const policy=session.policy,authenticated=session.authenticated;
 const activeTab=content.querySelector('.settings-tabs [aria-selected="true"]')?.dataset.settingsTab||'access';
 const sections=[['access','访问保护','shield'],['backup','备份与恢复','folder'],['offline','离线使用','download']];
 const modules=[
  ['accounts','账号','账号始终加密保存。关闭后，本机会保存免解锁密钥。'],
  ['notes','笔记','开启后，本机笔记加密保存，打开时需输入主密码。']
 ];
 content.innerHTML=`<header class="page-heading settings-heading">
   <h1>设置与备份</h1>
   <button type="button" class="button secondary" data-action="lock">${icon('lock')}立即锁定</button>
  </header>
  <div class="settings-grid">
   <div class="settings-tabs" role="tablist" aria-label="设置分类">${sections.map(([id,label,symbol])=>`<button type="button" role="tab" id="settings-tab-${id}" data-settings-tab="${id}" aria-controls="settings-panel-${id}" aria-selected="${id===activeTab}" tabindex="${id===activeTab?0:-1}">${icon(symbol)}${label}</button>`).join('')}</div>
   <section class="setting-card settings-access" role="tabpanel" id="settings-panel-access" aria-labelledby="settings-tab-access" tabindex="0" ${activeTab==='access'?'':'hidden'}>
    <h2>打开时验证主密码</h2>
    <p class="settings-intro">切到后台或闲置 5 分钟后，受保护的内容会自动锁定。</p>
    <div class="settings-switches">
     ${modules.map(([key,label,description])=>`<label class="setting-toggle"><span>${label}<small>${description}</small></span><input type="checkbox" role="switch" aria-label="${label}保护" data-module-lock="${key}" ${policy[key]?'checked':''} ${ready?'':'disabled'}></label>`).join('')}
    </div>
    ${session.legacy?'<p class="inline-error">请先验证主密码以迁移旧笔记，之后即可管理模块保护。</p>':''}
    <h2>密码与敏感操作</h2>
    ${authenticated?`<label class="setting-toggle"><span>敏感操作前再次验证<small>适用于账号和受保护的笔记。</small></span><input id="verify-actions" type="checkbox" role="switch" ${session.settings.verifyBeforeActions?'checked':''}></label>`:`<button type="button" class="setting-action" data-action="unlock-settings"><span><strong>敏感操作前再次验证</strong><small>验证主密码后可查看和更改此项。</small></span><span class="settings-link">验证</span></button>`}
    <button type="button" class="setting-action" data-action="change-password"><span><strong>修改主密码</strong><small>${authenticated&&session.settings.usesInitialPassword?'当前使用的是初始密码。':'账号和受保护的笔记共用此密码。'}</small></span>${icon('chevron')}</button>
    <details class="settings-info"><summary>主密码说明</summary><p>首次使用的主密码为 <code>a12345678</code>。新密码至少 8 个字符，更改后会重新加密本机受保护的数据。旧备份仍需导出时的密码。</p></details>
   </section>
    <section class="setting-card settings-backup" role="tabpanel" id="settings-panel-backup" aria-labelledby="settings-tab-backup" tabindex="0" ${activeTab==='backup'?'':'hidden'}>
     <h2>导出备份</h2>
     <div class="backup-export">
      <p>备份文件中的账号以密文保存，全部笔记和标签以明文保存。</p>
      <button type="button" class="button primary" data-action="export">${icon('download')}导出 JSON 备份</button>
     </div>
     <button type="button" class="setting-action" data-action="import"><span><strong>从备份恢复</strong><small>先预览文件，确认后替换本机全部账号与笔记。</small></span>${icon('chevron')}</button>
     <details class="settings-info"><summary>支持的备份格式</summary><p>支持 JSON 和旧版加密备份，文件最大 32 MB。恢复时保留本机主密码和模块保护设置。</p></details>
    </section>
    <section class="setting-card offline-card" role="tabpanel" id="settings-panel-offline" aria-labelledby="settings-tab-offline" tabindex="0" ${activeTab==='offline'?'':'hidden'}>
     <h2>此设备的离线状态</h2>
    </section>
  </div>`;
 mountOfflineSettings(content.querySelector(".offline-card"));
 const tabs=[...content.querySelectorAll('[data-settings-tab]')];
 const activate=selected=>{
  for(const tab of tabs){
   const current=tab===selected;
   tab.setAttribute('aria-selected',String(current));
   tab.tabIndex=current?0:-1;
   document.getElementById(tab.getAttribute('aria-controls')).hidden=!current;
  }
 };
 tabs.forEach((tab,index)=>{
  tab.onclick=()=>activate(tab);
  tab.onkeydown=e=>{
   const next={ArrowRight:(index+1)%tabs.length,ArrowLeft:(index+tabs.length-1)%tabs.length,Home:0,End:tabs.length-1}[e.key];
   if(next===undefined)return;
   e.preventDefault();activate(tabs[next]);tabs[next].focus();
  };
 });
}
let toastTimer,operation=0,pendingFile=null;
const $=id=>document.getElementById(id);
const masterDialog=document.createElement('dialog');
masterDialog.setAttribute('aria-labelledby','module-auth-title');
masterDialog.innerHTML='<form id="module-auth-form"><div class="dialog-heading"><h2 id="module-auth-title">验证统一主密码</h2><button class="icon-button" type="button" id="cancel-module-auth" aria-label="取消">×</button></div><p class="form-note">管理保护设置、修改主密码及整库备份前验证身份。</p><label>主密码<input type="password" id="module-auth-password" autocomplete="current-password" maxlength="1024" required></label><p class="inline-error" id="module-auth-error" role="alert"></p><button type="submit" class="button primary">验证并继续</button></form>';
document.body.append(masterDialog);
let masterRequest=null;
function cancelMaster(){if(masterRequest&&busy)session.lock();masterRequest?.resolve(false);masterRequest=null;$('module-auth-form').reset();$('module-auth-error').textContent='';masterDialog.close();}
$('cancel-module-auth').onclick=cancelMaster;masterDialog.addEventListener('cancel',cancelMaster);
async function requireMaster(work,force=false){
 if(!ready){toast('本地信息库尚未就绪。');return false;}
 if(session.authenticated&&!force){await perform(()=>work(''));return true;}
 cancelMaster();$('module-auth-error').textContent='';
 return new Promise(resolve=>{masterRequest={work,resolve,generation:session.generation};masterDialog.showModal();$('module-auth-password').focus();});
}
$('module-auth-form').onsubmit=e=>{
 e.preventDefault();const request=masterRequest;let password=$('module-auth-password').value;$('module-auth-password').value='';$('module-auth-error').textContent='';
 void perform(async()=>{
  try{
   if(!request||request.generation!==session.generation)throw new LockedError();
   const migrating=session.legacy;await session.unlock(password,'settings');if(migrating)changed();
   if(masterRequest!==request)throw new LockedError();accounts=session.accounts;autoLock.resume();
   masterDialog.close();await request.work(password);request.resolve(true);masterRequest=null;
  }catch(error){if(masterRequest===request&&!masterDialog.open)masterDialog.showModal();throw error;}
  finally{password='';}
 },'module-auth-error');
};
function parkGate(){const gate=$('gate');if(gate.parentElement!==document.body)document.body.append(gate);gate.hidden=true;}
async function reloadModules(message=''){
 ready=false;lock(message);notes.reset();session.lock();
 try{await session.load();ready=true;render();if(message)toast(message);}catch(error){content.textContent=errorText(error);}
}
function toast(message){const el=$('toast');el.textContent=message;el.classList.add('visible');clearTimeout(toastTimer);toastTimer=setTimeout(()=>el.classList.remove('visible'),4000);}
function errorText(error){return error instanceof Error?error.message:'操作失败，请重试。';}
function hidePassword(){showPassword=false;clearTimeout(revealTimer);renderDetail();}
function syncButtons(){
 document.querySelectorAll('form button[type="submit"],#gate-submit,#reauth-submit,#decrypt-import').forEach(el=>el.disabled=busy);
 $('gate-submit').disabled=busy||!ready;
 $('confirm-import').disabled=busy||!pendingImport||!$('import-confirm').checked;
 if($('verify-actions'))$('verify-actions').disabled=busy;
 if($('verify-actions'))$('verify-actions').disabled=busy||!session.authenticated;
 document.querySelectorAll('[data-module-lock]').forEach(el=>el.disabled=busy||!ready);
 $('confirm-delete').disabled=busy||!pendingDelete;
 $('cancel-delete').disabled=busy;$('close-delete').disabled=busy;
 document.querySelectorAll('#options-dialog button,#options-dialog input,#options-dialog select').forEach(el=>el.disabled=busy);
}
async function perform(work,errorTarget=null){
 if(busy)return;
 busy=true;const id=++operation;syncButtons();
 try{await work();}
 catch(error){
  if(error instanceof ConflictError)void reloadModules(errorText(error));
  if(error instanceof LockedError){render();return;}
  if(errorTarget)$(errorTarget).textContent=errorText(error);else toast(errorText(error));
 }
 finally{if(operation===id){busy=false;syncButtons();}}
}
async function refreshGate(){
 try{
  $('gate-title').textContent=page==='notes'?'解锁日常笔记':'解锁账号管理';
  $('gate-note').textContent=session.legacy?'旧信息库需要验证一次主密码，迁移后笔记默认无需解锁。':'输入统一主密码进入此模块。首次使用的初始密码为 a12345678。';
  $('master-password').disabled=false;
  $('master-password').autocomplete='current-password';
  $('master-password').minLength=1;
  $('gate-submit').textContent='解锁模块';syncButtons();
 }catch(error){ready=false;$('gate-title').textContent='无法读取本地信息库';$('gate-error').textContent=errorText(error);syncButtons();}
}
function enterVault(){
 if(document.hidden){lock(undefined,{preserveAccount:true});return;}
 accounts=session.isOpen('accounts')?session.accounts:[];selected=window.matchMedia('(min-width: 761px)').matches?accounts[0]?.id??null:null;existing=true;
 $('gate-form').reset();$('gate-error').textContent='';document.body.classList.remove('is-locked');
 if(!restoreAccountContext())render();autoLock.resume();navigator.storage?.persist?.().catch(()=>{});
 if(session.maintenanceWarning)toast(session.maintenanceWarning);
}
function clearAuth(){
 authAction=null;authorization=null;clearTimeout(authTimer);$('reauth-form').reset();
 $('reauth-password').disabled=false;$('reauth-submit').hidden=false;$('verified-copy').hidden=true;
 $('reauth-error').textContent='';
}
function clearImport(){
 pendingImport=null;pendingFile=null;$('import-decrypt-form').reset();$('import-password').value='';
 $('import-summary').textContent='';$('import-preview').hidden=true;$('import-decrypt-form').hidden=false;
 $('import-confirm').checked=false;$('import-error').textContent='';
}
function closeImport(){clearImport();$('import-dialog').close();}
// Session-only UI context. Never persisted, exported, or rendered until accounts unlock.
let accountResumeContext=null;
const accountDraftFields=['name','username','phone','category','method','password','url','note'];
function captureAccountContext(){
 if(accountResumeContext||page!=='accounts'||!session.isOpen('accounts'))return;
 const form=$('account-form'),field=document.activeElement,body=document.querySelector('.account-form-body');
 const editing=$('account-dialog').open||groupFromForm;
 accountResumeContext={selected,filter,query,sort,onlyFavorites,accountLimit,detail:Boolean(document.querySelector('.accounts-layout')?.classList.contains('show-detail')),scrollX:window.scrollX,scrollY:window.scrollY,returnPosition:accountReturnPosition?{...accountReturnPosition}:null,
  form:editing?{editId,prior:editId?JSON.stringify(accounts.find(a=>a.id===editId)):null,values:Object.fromEntries(accountDraftFields.map(name=>[name,form.elements[name].value])),favorite:form.elements.favorite.checked,scrollTop:body.scrollTop,focus:form.contains(field)&&accountDraftFields.includes(field.name)?{name:field.name,start:field.selectionStart,end:field.selectionEnd,direction:field.selectionDirection,scrollTop:field.scrollTop}:null}:null};
}
function restoreAccountContext(){
 if(!accountResumeContext||page!=='accounts'||!session.isOpen('accounts')||document.hidden)return false;
 const saved=accountResumeContext;accountResumeContext=null;
 ({selected,filter,query,sort,onlyFavorites,accountLimit}=saved);accountReturnPosition=saved.returnPosition;showPassword=false;
 if(filter.startsWith('category:')&&filter!=='category:'&&!session.options.categories.includes(filter.slice(9)))filter='全部';
 render();
 const present=accounts.some(a=>a.id===saved.selected);
 if(saved.detail&&present)document.querySelector('.accounts-layout')?.classList.add('show-detail');
 window.scrollTo({left:saved.scrollX,top:saved.scrollY,behavior:'instant'});
 const draft=saved.form;
 if(draft){
  if(draft.editId&&JSON.stringify(accounts.find(a=>a.id===draft.editId))!==draft.prior){toast('账号已发生变化，已恢复列表；请重新打开账号核对。');return true;}
  if(draft.editId)selected=draft.editId;
  openForm(Boolean(draft.editId));
  const form=$('account-form');
  for(const name of accountDraftFields)form.elements[name].value=draft.values[name];
  form.elements.favorite.checked=draft.favorite;syncCategoryButton();
  const generation=session.generation;
  requestAnimationFrame(()=>{
   if(document.hidden||generation!==session.generation||!$('account-dialog').open)return;
   const field=draft.focus&&form.elements[draft.focus.name];
   if(field){field.focus({preventScroll:true});if(draft.focus.start!==null&&typeof field.setSelectionRange==='function')field.setSelectionRange(draft.focus.start,draft.focus.end,draft.focus.direction??'none');field.scrollTop=draft.focus.scrollTop;}
   document.querySelector('.account-form-body').scrollTop=draft.scrollTop;
  });
 }
 return true;
}
function lock(message='已锁定。请输入主密码继续。',{preserveAccount=false}={}){
 if(preserveAccount)captureAccountContext();else accountResumeContext=null;
 const keepNotes=page==='notes'&&!session.policy.notes&&notes.active;
 groupEditor.reset();organizingGroups=false;groupFromForm=false;directoryRoot=null;filter='全部';
 session.lock();if(!keepNotes)notes.reset();operation++;busy=false;accounts=[];accountLimit=ACCOUNT_BATCH_SIZE;query='';onlyFavorites=false;selected=null;editId=null;showPassword=false;clearDelete();clearOptions();
 $('category-tree').replaceChildren();$('category-search').value='';$('form-category-button').textContent='未分类';expandedCategories.clear();accountReturnPosition=null;
 clearTimeout(revealTimer);clearAuth();clearImport();cancelMaster();
 for(const dialog of document.querySelectorAll('dialog[open]'))if(!keepNotes||!dialog.classList.contains('notes-dialog'))dialog.close();
 $('account-form').reset();$('account-form').elements.category.replaceChildren();$('account-form').elements.method.replaceChildren();$('gate-form').reset();$('change-password-form').reset();$('change-password-error').textContent='';$('save-error').textContent='';
 $('nav-count').textContent='';$('toast').textContent='';$('toast').classList.remove('visible');
 if(!keepNotes)render();$('gate-error').textContent=message;syncButtons();
}
function changed(){channel?.postMessage('changed');}
let accountReturnPosition=null;
function returnToAccountList(){
 const layout=document.querySelector('.accounts-layout');
 if(!layout)return;
 hidePassword();layout.classList.remove('show-detail');
 const returnId=selected;
 if(window.matchMedia('(max-width: 760px)').matches){selected=null;renderRows();}
 const row=layout.querySelector(`[data-account="${returnId}"]`);
 if(!row)return;
 row.focus({preventScroll:true});
 if(accountReturnPosition?.id===Number(row.dataset.account)){
  const rect=row.getBoundingClientRect();
  const nav=document.querySelector('.mobile-nav')?.getBoundingClientRect();
  const bottom=nav?.height?nav.top:window.innerHeight;
  const top=Math.max(12,Math.min(accountReturnPosition.top,bottom-rect.height-12));
  window.scrollTo({top:Math.max(0,window.scrollY+rect.top-top),behavior:'instant'});
 }else row.scrollIntoView({block:'center',behavior:'instant'});
 accountReturnPosition=null;
}
function openForm(edit=false){
 if(!session.unlocked)return;
 hidePassword();editId=edit?selected:null;const form=$('account-form');form.reset();$('save-error').textContent='';
 $('form-title').textContent=edit?'编辑账号':'添加一个账号';
 populateAccountOptions({category:filter.startsWith('category:')?filter.slice(9):session.options.categories[0]??'',method:session.options.methods[0]??''});
 if(edit){const a=accounts.find(a=>a.id===selected);if(!a)return;for(const field of ['name','username','phone','category','method','password','url','note'])form.elements[field].value=a[field]??'';form.elements.favorite.checked=a.favorite;}
 syncCategoryButton();
 refreshDialogViewport();$('account-dialog').showModal();document.querySelector('.account-form-body').scrollTop=0;
}
function refreshDialogViewport(){
 const viewport=window.visualViewport;
 document.documentElement.style.setProperty('--dialog-vp-height',`${viewport?.height??window.innerHeight}px`);
 document.documentElement.style.setProperty('--dialog-vp-top',`${viewport?.offsetTop??0}px`);
}
let accountFocusFrame=0,accountFocusTimer=0;
function revealAccountField(){
 const dialog=$('account-dialog'),field=document.activeElement,body=dialog.querySelector('.account-form-body');
 if(!dialog.open||!body?.contains(field)||!field.matches('input:not([type=checkbox]),textarea,select'))return;
 const area=body.getBoundingClientRect(),rect=field.getBoundingClientRect(),viewport=window.visualViewport;
 const top=Math.max(area.top,viewport?.offsetTop??0)+12;
 const bottom=Math.min(area.bottom,(viewport?.offsetTop??0)+(viewport?.height??window.innerHeight))-12;
 if(bottom<=top)return;
 // Scroll only the form body, after keyboard-driven layout; never move focus or the page.
 const delta=rect.top<top?rect.top-top:rect.bottom>bottom?Math.min(rect.bottom-bottom,rect.top-top):0;
 if(delta)body.scrollTop+=delta;
}
function scheduleAccountField(){
 cancelAnimationFrame(accountFocusFrame);
 accountFocusFrame=requestAnimationFrame(revealAccountField);
}
function resizeAccountDialog(){
 if(!$('account-dialog').open)return;
 refreshDialogViewport();scheduleAccountField();
}
window.visualViewport?.addEventListener('resize',resizeAccountDialog,{passive:true});
window.visualViewport?.addEventListener('scroll',()=>{if($('account-dialog').open)refreshDialogViewport();},{passive:true});
window.addEventListener('resize',resizeAccountDialog,{passive:true});
$('account-form').addEventListener('focusin',()=>{
 scheduleAccountField();clearTimeout(accountFocusTimer);
 accountFocusTimer=setTimeout(()=>{if($('account-dialog').open){refreshDialogViewport();scheduleAccountField();}},400);
});
$('account-dialog').addEventListener('close',()=>{cancelAnimationFrame(accountFocusFrame);clearTimeout(accountFocusTimer);});
function requestVerification(type){
 if(!session.unlocked||(type!=='changePassword'&&!accounts.some(a=>a.id===selected)))return;
 if(!session.settings.verifyBeforeActions){runAccountAction(type);return;}
 hidePassword();clearAuth();authAction={type,id:selected,generation:session.generation};
 $('reauth-note').textContent=({reveal:'验证后显示这一个账号的密码，30 秒后自动隐藏。',copy:'验证后再次点击“复制密码”，复制权限仅限这一次操作、30 秒内有效。',edit:'编辑可能显示现有密码，请先验证主密码。',delete:'验证后将显示删除确认，请核对要删除的账号。',changePassword:'验证当前主密码后设置新的主密码。'})[type];
 $('reauth-dialog').showModal();$('reauth-password').focus();
}
function explain(){toast('设置中选择需要解锁的模块，共用一个主密码。账号本地与导出始终加密；笔记导出为普通 JSON，本地保护单独设置。');}
function copyPassword(id){
 if(!session.unlocked||document.hidden)return;
 const account=accounts.find(a=>a.id===id);if(!account)return;
 const generation=session.generation;const result=navigator.clipboard?.writeText(account.password);
 if(!result){toast('当前浏览器不支持复制。');return;}
 result.then(()=>{if(generation===session.generation)toast('密码已复制，请注意系统剪贴板中的敏感内容。');}).catch(()=>{if(generation===session.generation)toast('浏览器未允许复制，请查看后手动输入。');});
}
function runAccountAction(type){
 if(!session.unlocked||document.hidden)return;
 if(type==='changePassword'){
  $('change-password-form').reset();$('change-password-error').textContent='';$('change-password-dialog').showModal();return;
 }
 if(type==='edit')openForm(true);
 if(type==='delete'){
  const account=accounts.find(a=>a.id===selected);if(!account)return;
  hidePassword();pendingDelete={id:account.id,generation:session.generation};
  $('delete-account-name').textContent=account.name;
  $('delete-account-username').textContent=account.username;
  $('delete-error').textContent='';syncButtons();$('delete-dialog').showModal();
 }
 if(type==='copy')copyPassword(selected);
 if(type==='reveal'){showPassword=true;renderDetail();revealTimer=setTimeout(hidePassword,30000);}
}
async function exportFile(){
 if(!session.authenticated)throw new LockedError();
 await notes.flush();const generation=session.generation;const text=await session.exportFile();
 if(generation!==session.generation||document.hidden)throw new LockedError();
 const blob=new Blob([text],{type:'application/json'});const url=URL.createObjectURL(blob);const link=document.createElement('a');
 link.href=url;link.download=`memo-vault-backup-${new Date().toISOString().replace(/[:.]/g,'-')}.json`;link.click();setTimeout(()=>URL.revokeObjectURL(url),1000);
 toast('已发起 JSON 备份导出：账号已加密，笔记为普通 JSON。');
}
$('gate-form').onsubmit=e=>{
 e.preventDefault();let password=$('master-password').value;
 $('gate-form').reset();$('gate-error').textContent='';
 void perform(async()=>{
  if(!ready)throw new Error('本地存储尚未就绪。');
  try{const migrating=session.legacy;await session.unlock(password,page);if(migrating)changed();}
  finally{password='';}
  enterVault();
 },'gate-error');
};
$('reauth-form').onsubmit=e=>{
 e.preventDefault();let password=$('reauth-password').value;$('reauth-password').value='';$('reauth-error').textContent='';
 const requested=authAction;
 void perform(async()=>{
  if(!requested||requested.generation!==session.generation)throw new LockedError();
  try{await session.verify(password);}finally{password='';}
  if(authAction!==requested||!session.unlocked||document.hidden)throw new LockedError();
  if(requested.type==='copy'){
   authorization={id:requested.id,generation:session.generation,expires:Date.now()+30000};
   $('reauth-password').disabled=true;$('reauth-submit').hidden=true;$('verified-copy').hidden=false;
   $('verified-copy').focus();authTimer=setTimeout(()=>{clearAuth();$('reauth-dialog').close();toast('复制授权已过期，请重新验证。');},30000);
  }else{
   $('reauth-dialog').close();clearAuth();
   if(requested.type!=='changePassword'&&selected!==requested.id)return;
   runAccountAction(requested.type);
  }
 },'reauth-error');
};
$('verified-copy').onclick=()=>{
 const grant=authorization;authorization=null;
 if(!grant||grant.generation!==session.generation||Date.now()>=grant.expires||!session.unlocked||document.hidden){clearAuth();$('reauth-dialog').close();toast('授权已失效，请重新验证。');return;}
 copyPassword(grant.id);
 clearAuth();$('reauth-dialog').close();
};
$('cancel-reauth').onclick=()=>{clearAuth();$('reauth-dialog').close();};
$('reauth-dialog').addEventListener('cancel',clearAuth);
document.addEventListener('change',e=>{
 const module=e.target.dataset.moduleLock;
 if(module){
  const value=e.target.checked;e.target.checked=session.policy[module];
  if(busy)return;
  void requireMaster(async password=>{await session.setModuleLock(module,value,password);changed();render();toast('模块锁定设置已保存。');},true);return;
 }
 if(e.target.id!=='verify-actions')return;
 const value=e.target.checked;
 if(busy||!session.authenticated){e.target.checked=session.settings.verifyBeforeActions;return;}
 hidePassword();clearAuth();
 void perform(async()=>{await session.updateSettings(value);changed();renderSettings();toast(value?'已开启操作前再次验证。':'已关闭重复验证，账号仍然加密，笔记按本地锁定设置保存。');}).then(()=>{if(session.unlocked&&page==='settings')renderSettings();});
});
$('change-password-form').onsubmit=e=>{
 e.preventDefault();let password=$('new-master-password').value;$('new-master-password').value='';$('change-password-error').textContent='';
 void perform(async()=>{
  try{await session.changePassword(password);}finally{password='';}
  hidePassword();clearAuth();changed();$('change-password-form').reset();$('change-password-dialog').close();render();toast('主密码已修改，请用新密码重新导出 JSON 备份。');
 },'change-password-error');
};
$('cancel-change-password').onclick=()=>{$('change-password-form').reset();$('change-password-dialog').close();};
$('change-password-dialog').addEventListener('cancel',()=>{$('change-password-form').reset();});
function clearDelete(){pendingDelete=null;$('delete-account-name').textContent='';$('delete-account-username').textContent='';$('delete-error').textContent='';}
const cancelDelete=()=>{clearDelete();$('delete-dialog').close();};
$('cancel-delete').onclick=cancelDelete;
$('close-delete').onclick=cancelDelete;
$('delete-dialog').addEventListener('cancel',e=>{if(busy)e.preventDefault();else clearDelete();});
function populateAccountOptions(preferred={}){
 const form=$('account-form');
 for(const [kind,field,empty] of [['categories','category','未分类'],['methods','method','未设置']]){
  const value=Object.hasOwn(preferred,field)?preferred[field]:form.elements[field].value;
  const names=session.options[kind];form.elements[field].innerHTML=`<option value="">${empty}</option>`+names.map(name=>`<option value="${escapeHTML(name)}">${escapeHTML(name)}</option>`).join('');
  form.elements[field].value=names.includes(value)?value:'';
 }
 syncCategoryButton();
}
function syncCategoryButton(){const value=$('account-form').elements.category.value;$('form-category-button').textContent=value?categoryPath(value):'未分类';}
const expandedCategories=new Set();
function categoryPath(name){const parent=session.options.categoryParents?.find(x=>x.name===name)?.parent;return parent?`${parent} / ${name}`:name;}
function openFormCategoryPicker(){
 if(!session.unlocked||busy)return;
 $('category-search').value='';expandedCategories.clear();
 const chosen=$('account-form').elements.category.value;
 const parent=session.options.categoryParents?.find(link=>link.name===chosen)?.parent;
 if(parent)expandedCategories.add(parent);
 renderCategoryPicker();$('category-tree').scrollTop=0;
 $('category-picker').showModal();syncCategoryViewport();
 $(window.matchMedia('(min-width:761px)').matches?'category-search':'category-picker-title').focus({preventScroll:true});
}
function syncCategoryViewport(){
 if(!$('category-picker').open)return;
 const viewport=window.visualViewport;
 $('category-picker').style.setProperty('--category-vp-height',`${viewport?.height??window.innerHeight}px`);
 $('category-picker').style.setProperty('--category-vp-bottom',`${Math.max(0,window.innerHeight-(viewport?.height??window.innerHeight)-(viewport?.offsetTop??0))}px`);
}
window.visualViewport?.addEventListener('resize',syncCategoryViewport,{passive:true});
window.visualViewport?.addEventListener('scroll',syncCategoryViewport,{passive:true});
window.addEventListener('resize',syncCategoryViewport,{passive:true});
function renderCategoryPicker(){
 if(!session.unlocked)return;
 const {categories,categoryParents=[]}=session.options;
 const parents=new Map(categoryParents.map(link=>[link.name,link.parent]));
 const children=new Map(),counts=new Map();
 for(const name of categories){
  const parent=parents.get(name);
  if(!parent)continue;
  if(!children.has(parent))children.set(parent,[]);
  children.get(parent).push(name);
 }
 for(const account of accounts){
  const name=account.category||'',parent=parents.get(name);
  counts.set(name,(counts.get(name)||0)+1);
  if(parent)counts.set(parent,(counts.get(parent)||0)+1);
 }
 const chosen=$('account-form').elements.category.value,search=$('category-search').value.trim().toLocaleLowerCase();
 function row(name,symbol){
  const text=escapeHTML(name||'未分类'),selected=chosen===name,total=counts.get(name)||0;
  return `<button type="button" class="category-choice ${selected?'chosen':''}" data-category-choice="${escapeHTML(name)}" aria-pressed="${selected}">${symbol?icon(symbol):''}<span title="${text}">${text}</span><small aria-label="${total} 个账号">${total}</small>${selected?'<b aria-hidden="true">✓</b>':''}</button>`;
 }
 const parts=[];
 if(!search||'未分类'.includes(search))parts.push(row('','grid'));
 for(const name of categories){
  if(parents.has(name))continue;
  const nested=children.get(name)||[],rootMatch=name.toLocaleLowerCase().includes(search);
  const matches=rootMatch?nested:nested.filter(child=>child.toLocaleLowerCase().includes(search));
  if(!rootMatch&&!matches.length)continue;
  const value=escapeHTML(name),open=Boolean(search)||expandedCategories.has(name);
  const toggle=nested.length?`<button type="button" class="category-expand" data-category-expand="${value}" aria-label="${open?'收起':'展开'}${value}" aria-expanded="${open}" ${search?'disabled':''}>${icon('chevron')}</button>`:'<span class="category-expand-spacer" aria-hidden="true"></span>';
  parts.push(`<div class="category-branch"><div class="category-parent-row">${toggle}${row(name,'folder')}</div>${open&&matches.length?`<div class="category-children">${matches.map(child=>row(child)).join('')}</div>`:''}</div>`);
 }
 $('category-tree').innerHTML=parts.join('')||'<p class="category-empty" role="status">没有找到匹配的分类</p>';
}
$('form-category-button').onclick=openFormCategoryPicker;
$('close-category-picker').onclick=()=>$('category-picker').close();
$('category-search').oninput=()=>{renderCategoryPicker();$('category-tree').scrollTop=0;};
$('category-tree').onclick=e=>{
 if(busy)return;
 const expand=e.target.closest('[data-category-expand]');
 if(expand){
  const name=expand.dataset.categoryExpand;
  if(expandedCategories.has(name))expandedCategories.delete(name);else expandedCategories.add(name);
  renderCategoryPicker();$('category-tree').querySelector(`[data-category-expand="${CSS.escape(name)}"]`).focus({preventScroll:true});return;
 }
 const choice=e.target.closest('[data-category-choice]');if(!choice)return;
 $('account-form').elements.category.value=choice.dataset.categoryChoice;
 syncCategoryButton();$('category-picker').close();$('form-category-button').focus({preventScroll:true});
};
function organizeFromAccountForm(){
 if(!session.unlocked||busy)return;
 groupFromForm={selected,detail:document.querySelector('.accounts-layout')?.classList.contains('show-detail')};
 for(const id of ['category-picker','options-dialog','account-dialog'])if($(id).open)$(id).close();
 organizingGroups=true;groupEditor.reset();
 directoryRoot=rootOfCategory($('account-form').elements.category.value)||null;
 hidePassword();renderAccounts();
 content.querySelector('[data-action="organize-categories"]').focus();
}
$('category-manage').onclick=organizeFromAccountForm;

function finishGroupEdit(change){
 if(!session.unlocked)return;
 if(change){
  const {original,name,parent,deleted}=change;
  accounts=session.accounts;
  directoryRoot=deleted?(parent||null):rootOfCategory(name);
  if(original!==null&&filter==='category:'+original){
   filter=deleted?(parent?'category:'+parent:'全部'):'category:'+name;
  }
  const preferred=$('account-form').elements.category.value===original?{category:deleted?'':name}:{};
  populateAccountOptions(preferred);changed();
  toast(deleted?'已删除空分类。':'分类已保存。');
 }
 renderRows();
 const focus=change&&!change.deleted?content.querySelector(`[data-group-edit="${CSS.escape(change.name)}"]`):null;
 (focus||content.querySelector('[data-action="organize-categories"]'))?.focus({preventScroll:true});
}
function toggleGroupOrganization(){
 groupEditor.reset();organizingGroups=!organizingGroups;
 directoryRoot=organizingGroups&&filter.startsWith('category:')?rootOfCategory(filter.slice(9)):null;
 if(!organizingGroups&&groupFromForm){
  const previous=groupFromForm;groupFromForm=false;
  selected=editId??previous.selected;
  const index=previous.detail?filteredAccounts().findIndex(account=>account.id===selected):-1;
  if(index>=0)includeAccountAt(index);
  renderAccounts();if(index>=0)content.querySelector('.accounts-layout').classList.add('show-detail');
  $('account-dialog').showModal();$('form-category-button').focus({preventScroll:true});return;
 }
 hidePassword();renderAccounts();content.querySelector('[data-action="organize-categories"]').focus({preventScroll:true});
}
function handleAccountGroupClick(event){
 if(!organizingGroups)return false;
 const button=event.target.closest('[data-account-group],[data-group-edit],[data-group-add],[data-group-new-root]');
 if(!button)return false;
 const {accountGroup,groupEdit,groupAdd}=button.dataset;
 const editing=accountGroup===undefined;
 groupEditor.reset();hidePassword();
 if(editing){
  const anchor=groupEdit??groupAdd;
  if(anchor!==undefined)directoryRoot=rootOfCategory(anchor);
  groupEditor.open(groupEdit??null,groupAdd??'');
 }else directoryRoot=button.getAttribute('aria-expanded')==='true'?null:accountGroup;
 renderRows();
 if(editing)content.querySelector('[data-group-editor] input[name="name"]')?.focus();
 else{
  const heading=content.querySelector(`[data-account-group="${CSS.escape(accountGroup)}"]`);
  heading?.focus({preventScroll:true});
  heading?.scrollIntoView({block:'nearest'});
 }
 return true;
}
function changeGroupFilter(control){
 if(busy||organizingGroups||!session.unlocked||control.disabled)return;
 const selector=control.matches('[data-group-root]')?'[data-group-root]':'[data-group-filter]';
 filter=control.value;
 accountLimit=ACCOUNT_BATCH_SIZE;
 hidePassword();
 renderRows();
 content.querySelector(selector)?.focus({preventScroll:true});
}
content.addEventListener('input',e=>groupEditor.handleInput(e));
content.addEventListener('change',e=>{
 if(e.target.matches('[data-group-root],[data-group-filter]'))changeGroupFilter(e.target);
 else groupEditor.handleInput(e);
});
content.addEventListener('submit',e=>groupEditor.handleSubmit(e));
function clearOptions(){pendingOptionDelete=null;$('option-add-form').reset();$('option-list').replaceChildren();$('option-delete-panel').hidden=true;$('option-delete-description').textContent='';$('option-error').textContent='';}
function renderOptionManager(){
 if(!session.unlocked)return;
 const names=session.options.methods;
 $('option-list').innerHTML=names.length?names.map((name,index)=>`<div class="option-row"><span>${escapeHTML(name)}<small>${accounts.filter(a=>a.method===name).length} 个账号使用</small></span><button class="icon-button delete-action" type="button" data-remove-option="${index}" aria-label="删除${escapeHTML(name)}">${icon('trash')}</button></div>`).join(''):'<p class="gate-hint">暂无选项，可以添加新的。</p>';
 pendingOptionDelete=null;$('option-delete-panel').hidden=true;syncButtons();
}
function openOptionManager(kind){
 if(!session.unlocked||busy)return;
 if(kind==='categories'){organizeFromAccountForm();return;}
 clearOptions();renderOptionManager();$('options-dialog').showModal();
}
function refreshOptions(preferred={}){
 accounts=session.accounts;
 if(filter.startsWith('category:')&&filter!=='category:'&&!session.options.categories.includes(filter.slice(9)))filter='全部';
 render();populateAccountOptions(preferred);renderOptionManager();if($('category-picker').open)renderCategoryPicker();changed();
}
$('option-add-form').onsubmit=e=>{
 e.preventDefault();const name=$('new-option-name').value.trim();
 $('option-error').textContent='';
 void perform(async()=>{await session.addOption('methods',name);$('option-add-form').reset();refreshOptions({method:name});toast('已添加选项。');},'option-error');
};
document.addEventListener('click',async e=>{
 const manage=e.target.closest('[data-manage-options]');if(manage){openOptionManager(manage.dataset.manageOptions);return;}
 const remove=e.target.closest('[data-remove-option]');if(!remove||busy||!session.unlocked)return;
 const name=session.options.methods[Number(remove.dataset.removeOption)];if(name===undefined)return;
 const count=accounts.filter(a=>a.method===name).length;
 if(count){pendingOptionDelete=null;$('option-delete-panel').hidden=true;$('option-error').textContent=`已有 ${count} 个账号使用“${name}”，不可删除。请先修改相关账号。`;return;}
 pendingOptionDelete={name,generation:session.generation};
 $('option-delete-description').textContent=`确认删除“${name}”？删除后将不再出现在下拉选项中。`;
 $('option-delete-panel').hidden=false;$('option-error').textContent='';
});
$('cancel-option-delete').onclick=()=>{pendingOptionDelete=null;$('option-delete-panel').hidden=true;};
$('confirm-option-delete').onclick=()=>{
 const target=pendingOptionDelete;if(!target||busy)return;
 const preferred=$('account-form').elements.method.value===target.name?{method:''}:{};
 $('option-error').textContent='';
 void perform(async()=>{if(target.generation!==session.generation)throw new LockedError();await session.removeOption('methods',target.name);refreshOptions(preferred);toast('已删除选项。');},'option-error');
};
$('close-options').onclick=()=>{clearOptions();$('options-dialog').close();};
$('options-dialog').addEventListener('cancel',e=>{if(busy)e.preventDefault();else clearOptions();});
$('confirm-delete').onclick=()=>void perform(async()=>{
 const target=pendingDelete;
 if(!target||target.generation!==session.generation||!session.unlocked)throw new LockedError();
 await session.deleteAccount(target.id);
 accounts=session.accounts;selected=null;hidePassword();clearDelete();$('delete-dialog').close();changed();render();toast('账号已删除，已加密保存。');
},'delete-error');

document.addEventListener('click',async e=>{
 const action=e.target.closest('[data-action]')?.dataset.action;
 const options=document.querySelector('.account-options[open]');
 if(options&&(!options.contains(e.target)||action)){
  options.open=false;
  if(action&&options.contains(e.target))options.querySelector('summary').focus();
 }
 if(busy&&action!=='lock')return;
 const nav=e.target.closest('[data-page]');if(nav){
  if(!await notes.leave())return;
  hidePassword();page=nav.dataset.page;
  const shortcut=nav.dataset.shortcut;
  const accountId=Number(nav.dataset.openAccount);
  if(page==='accounts'&&groupFromForm&&session.unlocked){render();window.scrollTo(0,0);return;}
  if(page==='accounts'&&(accountId||shortcut)){organizingGroups=false;groupEditor.reset();}
  if(page==='accounts'&&session.isOpen('accounts')&&(accountId||shortcut==='search')){
   filter='全部';onlyFavorites=false;query='';accountLimit=ACCOUNT_BATCH_SIZE;accountReturnPosition=null;
   if(accountId){
    selected=accountId;
    const record=accounts.find(a=>a.id===accountId);
    if(record)revealAccountGroup(record);
    includeAccountAt(filteredAccounts().findIndex(a=>a.id===accountId));
   }
  }
  render();window.scrollTo(0,0);
  if(page==='accounts'&&session.isOpen('accounts')){
   if(accountId)document.querySelector('.accounts-layout').classList.add('show-detail');
   if(shortcut==='search')$('search').focus();
   if(shortcut==='add-account')openForm();
  }
  if(page==='notes'&&session.isOpen('notes')){
   if(nav.dataset.openNote)await notes.open(nav.dataset.openNote);
   else if(shortcut==='new-note')await notes.new();
  }
  return;
 }
 if(action==='lock'){lock();return;}
 if(action==='explain'){explain();return;}
 if(action==='unlock-settings'){void requireMaster(async()=>{render();},true);return;}
 if(action==='change-password'){void requireMaster(async()=>runAccountAction('changePassword'));return;}
 if(action==='export'){void requireMaster(exportFile);return;}
 if(action==='import'){
  if(!ready)return;
  if(notes.active&&!await notes.leave())return;
  void requireMaster(async()=>{hidePassword();$('import-file').click();});return;
 }
 if(!session.unlocked)return;
 if(groupEditor.handleClick(e)||handleAccountGroupClick(e))return;
 if(action==='organize-categories'){toggleGroupOrganization();return;}
 const more=e.target.closest('[data-account-more]');if(more){hidePassword();appendAccountRows(more);return;}
 const row=e.target.closest('[data-account]');if(row){accountReturnPosition={id:Number(row.dataset.account),top:row.getBoundingClientRect().top};hidePassword();selected=Number(row.dataset.account);renderRows();document.querySelector('.accounts-layout').classList.add('show-detail');window.scrollTo(0,0);return;}
 const copy=e.target.closest('[data-copy]');if(copy){
  if(copy.dataset.copy==='password')requestVerification('copy');
  else navigator.clipboard?.writeText(accounts.find(a=>a.id===selected)[copy.dataset.copy==='phone'?'phone':'username']).then(()=>toast(copy.dataset.copy==='phone'?'手机号已复制。':'登录账号已复制。')).catch(()=>toast('浏览器未允许复制，请手动选择。'));
  return;
 }
 if(action==='add')openForm();
 if(action==='edit')requestVerification('edit');
 if(action==='delete')requestVerification('delete');
 if(action==='change-password')requestVerification('changePassword');
 if(action==='explain')explain();
 if(action==='reveal'){if(showPassword)hidePassword();else requestVerification('reveal');}
 if(action==='back')returnToAccountList();
 const viewButton=e.target.closest('[data-account-view]');
 if(viewButton){
  const favorites=viewButton.dataset.accountView==='favorites';
  if(onlyFavorites!==favorites){onlyFavorites=favorites;accountLimit=ACCOUNT_BATCH_SIZE;hidePassword();renderAccounts();document.querySelector('[data-account-view][aria-pressed=true]').focus({preventScroll:true});}
  return;
 }
 if(action==='reset'){onlyFavorites=false;accountLimit=ACCOUNT_BATCH_SIZE;hidePassword();filter='全部';query='';renderAccounts();}
 if(action==='favorite')void perform(async()=>{
  hidePassword();const next=accounts.map(a=>a.id===selected?{...a,favorite:!a.favorite}:a);
  const mobile=document.querySelector('.accounts-layout').classList.contains('show-detail');
  await session.save(next);accounts=session.accounts;changed();renderAccounts();if(mobile)document.querySelector('.accounts-layout').classList.add('show-detail');
 });
 if(action==='lock')lock();
 if(action==='export')void perform(exportFile);
});
$('import-file').onchange=async e=>{
 const file=e.target.files[0];e.target.value='';if(!file)return;
 const generation=session.generation;
 try{
  if(file.size>MAX_BACKUP_BYTES)throw new Error('备份文件不能超过 32 MB。');
  const parsed=parseBackupFile(await file.text());if(generation!==session.generation)return;
  clearImport();pendingFile=parsed;$('import-dialog').showModal();
 }catch(error){toast(errorText(error));}
};
$('import-decrypt-form').onsubmit=e=>{
 e.preventDefault();let password=$('import-password').value;$('import-password').value='';$('import-error').textContent='';
 const file=pendingFile;
 void perform(async()=>{
  if(!file)throw new Error('请重新选择备份 JSON。');
  let staged;try{staged=await session.stageImport(file,password);}finally{password='';}
  if(file!==pendingFile||document.hidden)throw new LockedError();
  pendingImport=staged;$('import-decrypt-form').hidden=true;$('import-preview').hidden=false;
  $('import-summary').textContent=`即将导入 ${staged.accounts.length} 个账号。${session.unlocked?`替换本设备当前 ${accounts.length} 个账号。`:'在本设备创建信息库。'}`;
  $('import-summary').textContent+=` 文档：${staged.noteData.notes.length} 篇。${staged.schemaVersion===1?'这是旧版备份，不含文档。':''}${staged.noteData.notes.some(n=>n.deletedAt||n.archivedAt)?'旧归档和回收站内容将恢复为普通文档。':''} 将替换本机全部文档，不会合并。`;
  $('import-policy').textContent=session.unlocked?'整库替换，不自动合并。当前设备主密码保持不变；文件仍使用导出时的主密码。':'导入后使用这份文件的主密码解锁。不会更改原设备数据。';
  $('export-before-import').hidden=!session.unlocked;$('import-confirm').checked=false;syncButtons();
 },'import-error');
};
$('close-import').onclick=closeImport;$('import-dialog').addEventListener('cancel',clearImport);
$('import-confirm').onchange=syncButtons;
$('confirm-import').onclick=()=>void perform(async()=>{
 if(!pendingImport||!$('import-confirm').checked)return;
 const staged=pendingImport;await session.importPrepared(staged);changed();closeImport();
  accountResumeContext=null;page='accounts';filter='全部';query='';onlyFavorites=false;accountLimit=ACCOUNT_BATCH_SIZE;enterVault();toast('备份已导入并保存到本设备。');
},'import-error');
$('account-form').onsubmit=e=>{
 e.preventDefault();if(busy||!session.unlocked)return;
 const data=new FormData(e.target);const prior=accounts.find(a=>a.id===editId);
 const keepDetail=Boolean(document.querySelector('.accounts-layout')?.classList.contains('show-detail'));
 const record={id:editId||Math.max(Date.now(),...accounts.map(a=>a.id+1)),color:prior?.color||'#efefff',ink:prior?.ink||'#7a77ca',letter:prior?.letter||String(data.get('name')).slice(0,1).toUpperCase(),...(prior?.logo?{logo:prior.logo}:{}),
  ...Object.fromEntries(['name','username','phone','category','method','password','url','note'].map(k=>[k,k==='password'?String(data.get(k)):String(data.get(k)??'').trim()])),favorite:data.has('favorite'),date:new Intl.DateTimeFormat('sv-SE',{timeZone:'Asia/Shanghai'}).format(new Date()).replaceAll('-','.')};
 $('save-error').textContent='';
 void perform(async()=>{
  const next=editId?accounts.map(a=>a.id===editId?record:a):[...accounts,record];await session.save(next);
  accounts=session.accounts;selected=record.id;
  if(!prior){revealAccountGroup(record);query='';onlyFavorites=false;accountLimit=ACCOUNT_BATCH_SIZE;}
  const index=filteredAccounts().findIndex(a=>a.id===record.id);
  if(index>=0)includeAccountAt(index);
  page='accounts';$('account-form').reset();$('account-dialog').close();editId=null;changed();render();
  if(prior&&keepDetail&&index>=0)document.querySelector('.accounts-layout')?.classList.add('show-detail');
  toast(index<0?'已加密保存；该账号已不符合当前筛选条件，筛选已保留。':'已加密保存到本设备。');
 },'save-error');
};
const closeAccount=()=>{$('account-form').reset();$('account-dialog').close();editId=null;};
for(const id of ['close-form','cancel-form'])$(id).onclick=closeAccount;
$('account-dialog').addEventListener('cancel',()=>{$('account-form').reset();editId=null;});
$('help').onclick=explain;
const autoLock=installAutoLock({document,window,lock:message=>lock(message,{preserveAccount:true}),isUnlocked:()=>session.hasProtectedAccess});
document.addEventListener('visibilitychange',()=>{if(!document.hidden)restoreAccountContext();});
channel?.addEventListener('message',()=>void reloadModules('另一页面已修改信息库，已刷新本地数据并锁定受保护模块。'));
document.addEventListener('keydown',async e=>{
 if(e.key==='Escape'){
  const options=document.querySelector('.account-options[open]');
  if(options){
   options.open=false;
   options.querySelector('summary').focus();
   e.preventDefault();
   return;
  }
 }
 if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='k'){e.preventDefault();if(document.querySelector('dialog[open]'))return;if(page==='notes'&&session.isOpen('notes')){if(!await notes.leave())return;render();document.getElementById('note-search').focus();return;}if(page!=='accounts'){page='accounts';render();}$('search')?.focus();}
});
function setNavigationCompact(compact){
 document.body.classList.toggle('nav-compact',compact);
 const control=$('shell-collapse');
 control.setAttribute('aria-expanded',String(!compact));
 control.setAttribute('aria-label',compact?'展开导航':'收起导航');
 control.title=control.getAttribute('aria-label');
}
try{setNavigationCompact(localStorage.getItem('memo-vault:compact-navigation')==='true');}catch{/* Storage preferences are optional. */}
$('shell-collapse').onclick=()=>{
 const compact=!document.body.classList.contains('nav-compact');
 setNavigationCompact(compact);
 try{localStorage.setItem('memo-vault:compact-navigation',String(compact));}catch{/* Keep the current layout for this session. */}
};
hydrateIcons();parkGate();
void (async()=>{try{
 if(!globalThis.isSecureContext||!crypto.subtle)throw Error('需要 HTTPS 或 localhost 才能使用加密功能。');
 await session.load();ready=true;existing=true;document.body.classList.remove('is-locked');render();navigator.storage?.persist?.().catch(()=>{});
}catch(error){document.body.classList.remove('is-locked');content.textContent=errorText(error);}})();
