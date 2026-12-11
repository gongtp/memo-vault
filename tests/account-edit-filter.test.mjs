import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const source=await readFile(new URL('../app.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('function filteredAccounts(){'),source.indexOf('function renderDetail(){'))+source.slice(source.indexOf("$('account-form').onsubmit=e=>{"),source.indexOf('const closeAccount='));
async function save({filter='category:A',query='match',fields={},fail=false,edit=true}={}){
 const records=Array.from({length:85},(_,i)=>({id:i+1,name:`match ${String(i).padStart(2,'0')}`,username:'user',note:'',category:'A',method:'密码',password:'test',url:'',favorite:true,date:'2026.10.01'}));
 const nodes=new Map();let pending,toastText='',detail=false;
 const context={onlyFavorites:false,accounts:records,editId:edit?52:null,selected:52,accountLimit:80,ACCOUNT_BATCH_SIZE:40,filter,query,sort:'name',page:'accounts',busy:false,FormData:class{get(key){return ({...records[51],...fields})[key]??'';}has(key){return key==='favorite'&&(fields.favorite??true);}},$:id=>{if(!nodes.has(id))nodes.set(id,{reset(){},close(){}});return nodes.get(id);},document:{querySelector:()=>({classList:{contains:()=>true,add:()=>detail=true}})},session:{options:{categoryParents:[]},unlocked:true,accounts:records,async save(next){if(fail)throw Error('save failed');this.accounts=next;}},changed(){},toast:text=>toastText=text,perform:fn=>{pending=fn().catch(()=>{});},render(){const visible=context.filteredAccounts().slice(0,context.accountLimit);if(!visible.some(a=>a.id===context.selected))context.selected=visible[0]?.id??null;}};
 runInNewContext(code,context);nodes.get('account-form').onsubmit({preventDefault(){},target:{}});await pending;return {context,toastText,detail};
}
test('分类筛选后编辑保存保留搜索、排序、已显示的列表和手机详情',async()=>{
 const {context:c,detail}=await save({fields:{note:'已修改'}});assert.equal(c.filter,'category:A');assert.equal(c.query,'match');assert.equal(c.sort,'name');assert.equal(c.accountLimit,80);assert.equal(c.selected,52);assert.equal(detail,true);assert.equal(c.accounts.find(a=>a.id===52).note,'已修改');
});
test('修改分类、取消常用或不再匹配搜索时保留筛选并提示',async()=>{
 for(const options of [{fields:{category:'B'}},{filter:'常用',fields:{favorite:false}},{fields:{name:'new name'}}]){const {context:c,toastText,detail}=await save(options);assert.equal(c.filter,options.filter??'category:A');assert.equal(c.query,'match');assert.match(toastText,/不符合当前筛选/);assert.equal(detail,false);assert.equal(c.accounts.length,85);}
});
test('保存失败保留筛选和原数据；新增仍可定位新账号',async()=>{
 const {context:c}=await save({fail:true,fields:{category:'B'}});assert.equal(c.filter,'category:A');assert.equal(c.accountLimit,80);assert.equal(c.editId,52);assert.equal(c.accounts.find(a=>a.id===52).category,'A');
 const {context:n}=await save({edit:false});assert.equal(n.filter,'category:A');assert.equal(n.query,'');assert.equal(n.accounts.length,86);
});

test('一级分类包含子分类，并可同时筛选常用及搜索',()=>{
 const functionCode=source.slice(source.indexOf('function filteredAccounts(){'),source.indexOf('function renderDetail(){'));
 const ctx={filter:'category:工作',onlyFavorites:true,query:'demo',sort:'name',session:{options:{categoryParents:[{name:'开发',parent:'工作'}]}},accounts:[{id:1,name:'demo 1',username:'',note:'',category:'工作',favorite:true},{id:2,name:'demo 2',username:'',note:'',category:'开发',favorite:true},{id:3,name:'demo 3',username:'',note:'',category:'开发',favorite:false},{id:4,name:'demo 4',username:'',note:'',category:'生活',favorite:true}]};
 runInNewContext(functionCode,ctx);assert.deepEqual(Array.from(ctx.filteredAccounts(),a=>a.id),[1,2]);
 ctx.filter='category:开发';assert.deepEqual(Array.from(ctx.filteredAccounts(),a=>a.id),[2]);ctx.onlyFavorites=false;assert.deepEqual(Array.from(ctx.filteredAccounts(),a=>a.id),[2,3]);
});

function directoryFixture(){
 const nodes=new Map();
 function node(id){
  if(!nodes.has(id))nodes.set(id,{innerHTML:'',focus(){},scrollIntoView(){}});
  return nodes.get(id);
 }
 const categories=['工作','开发','设计','生活','出行','独立分类'];
 const categoryParents=[{name:'开发',parent:'工作'},{name:'设计',parent:'工作'},{name:'出行',parent:'生活'}];
 const accounts=['工作','开发','设计','出行','独立分类',''].map((category,index)=>({
  id:index+1,name:'账号'+index,username:'user'+index,date:'2026.12.10',category,favorite:index===1
 }));
 const ctx={
  $:node,content:{querySelector:node},document:{getElementById:node},window:{matchMedia:()=>({matches:false})},
  session:{unlocked:true,options:{categories,categoryParents}},accounts,filter:'全部',query:'',onlyFavorites:false,
  sort:'name',selected:null,busy:false,organizingGroups:false,directoryRoot:null,groupFromForm:false,
  groupEditor:{active:false,anchor:null,reset(){}},ACCOUNT_BATCH_SIZE:40,accountLimit:40,
  hidePassword(){},renderDetail(){},platform:()=>'',icon:()=>'',escapeHTML:String,CSS:{escape:String}
 };
 const rendering=source.slice(source.indexOf('function renderRows('),source.indexOf('function renderDetail('));
 const actions=source.slice(source.indexOf('function handleAccountGroupClick('),source.indexOf("content.addEventListener('input',e=>groupEditor.handleInput"));
 runInNewContext(rendering+actions,ctx);
 ctx.renderRows();
 function picker(attribute){
  const select=node('account-category-filters').innerHTML.match(new RegExp('<select\\b[^>]*\\b'+attribute+'\\b[^>]*>[\\s\\S]*?<\\/select>'));
  assert.ok(select,'存在 '+attribute+' 下拉控件');
  const markup=select[0];
  return {
   disabled:/\bdisabled\b/.test(markup.slice(0,markup.indexOf('>'))),
   values:[...markup.matchAll(/<option\b[^>]*\bvalue="([^"]*)"/g)].map(match=>match[1])
  };
 }
 function choose(attribute,value){
  const select=picker(attribute);
  assert.equal(select.disabled,false);
  assert.ok(select.values.includes(value),'显示选项 '+value);
  ctx.changeGroupFilter({value,matches:selector=>selector==='['+attribute+']'});
 }
 const ids=()=>[...node('account-rows').innerHTML.matchAll(/\bdata-account="(\d+)"/g)].map(match=>Number(match[1]));
 return {ctx,ids,picker,choose,node};
}

test('从账号编辑表单整理分类后恢复原二级筛选与详情',()=>{
 const {ctx}=directoryFixture();
 ctx.filter='category:开发';ctx.editId=2;ctx.organizingGroups=true;
 ctx.groupFromForm={selected:2,detail:true};
 const reopened=[];
 ctx.$=id=>({showModal:()=>reopened.push(id),focus(){}});
 ctx.content.querySelector=()=>({classList:{add:name=>reopened.push(name)}});
 ctx.renderAccounts=()=>{};
 const start=source.indexOf('function toggleGroupOrganization(){');
 runInNewContext(source.slice(start,source.indexOf('function handleAccountGroupClick(',start)),ctx);
 ctx.toggleGroupOrganization();
 assert.equal(ctx.filter,'category:开发');assert.deepEqual(reopened,['show-detail','account-dialog']);
});

test('两级下拉默认显示跨分类账号，切换一级会清除原子类并包含直属账号',()=>{
 const {ctx,ids,picker,choose}=directoryFixture();
 assert.deepEqual(ids(),[1,2,3,4,5,6]);
 assert.deepEqual(picker('data-group-root').values,['全部','category:工作','category:生活','category:独立分类','category:']);
 assert.equal(picker('data-group-filter').disabled,true);

 choose('data-group-root','category:工作');
 assert.deepEqual(ids(),[1,2,3]);
 assert.deepEqual(picker('data-group-filter').values,['category:工作','category:开发','category:设计']);
 choose('data-group-filter','category:开发');
 assert.deepEqual(ids(),[2]);
 ctx.accountLimit=80;
 choose('data-group-root','category:生活');
 assert.equal(ctx.accountLimit,40);
 assert.deepEqual(picker('data-group-filter').values,['category:生活','category:出行']);
 assert.deepEqual(ids(),[4]);

 choose('data-group-root','category:独立分类');
 assert.equal(picker('data-group-filter').disabled,true);
 assert.deepEqual(ids(),[5]);
 choose('data-group-root','category:');
 assert.equal(picker('data-group-filter').disabled,true);
 assert.deepEqual(ids(),[6]);
 choose('data-group-root','全部');
 assert.deepEqual(ids(),[1,2,3,4,5,6]);
});

test('搜索和常用与所选子分类叠加，匹配为空也保留筛选范围',()=>{
 const {ctx,ids,choose}=directoryFixture();
 choose('data-group-root','category:工作');
 choose('data-group-filter','category:开发');
 ctx.onlyFavorites=true;
 ctx.query='user1';ctx.renderRows();
 assert.deepEqual(ids(),[2]);
 ctx.query='user3';ctx.renderRows();
 assert.deepEqual(ids(),[]);
 assert.equal(ctx.filter,'category:开发');
 choose('data-group-root','category:生活');
 assert.deepEqual(ids(),[]);assert.equal(ctx.onlyFavorites,true);assert.equal(ctx.query,'user3');assert.equal(ctx.sort,'name');
 ctx.onlyFavorites=false;ctx.renderRows();
 assert.deepEqual(ids(),[4]);
});

test('整理分类时展开和收起目录都保留原浏览范围',()=>{
 const {ctx,choose}=directoryFixture();
 choose('data-group-root','category:工作');choose('data-group-filter','category:开发');
 ctx.organizingGroups=true;
 function toggle(expanded){
  const button={dataset:{accountGroup:'生活'},getAttribute:()=>String(expanded)};
  assert.equal(ctx.handleAccountGroupClick({target:{closest:()=>button}}),true);
 }
 toggle(false);assert.equal(ctx.directoryRoot,'生活');assert.equal(ctx.filter,'category:开发');
 toggle(true);assert.equal(ctx.directoryRoot,null);assert.equal(ctx.filter,'category:开发');
});
