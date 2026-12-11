import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';

const source=await readFile(new URL('../app.js',import.meta.url),'utf8');
const code=source.slice(source.indexOf('function renderCategoryPicker(){'),source.indexOf("$('form-category-button').onclick"));
test('账号表单选择所属分类时可搜索子项、显示上级并保留所选项',()=>{
 const tree={},search={value:''},form={elements:{category:{value:'开发'}}};
 const nodes={'category-tree':tree,'category-search':search,'account-form':form};
 const ctx={
  $:id=>nodes[id],session:{unlocked:true,options:{categories:['工作','开发','个人'],categoryParents:[{name:'开发',parent:'工作'}]}},
  accounts:[{category:'工作'},{category:'开发'}],expandedCategories:new Set(),escapeHTML:String,icon:()=>''
 };
 runInNewContext(code,ctx);ctx.renderCategoryPicker();
 assert.match(tree.innerHTML,/data-category-choice="工作"[^>]*><span[^>]*>工作<\/span><small aria-label="2 个账号"/);
 search.value='开发';ctx.renderCategoryPicker();
 assert.match(tree.innerHTML,/data-category-choice="开发" aria-pressed="true"/);
 assert.match(tree.innerHTML,/data-category-choice="工作"/);
 assert.doesNotMatch(tree.innerHTML,/data-category-choice="个人"/);
 search.value='未知';ctx.renderCategoryPicker();assert.match(tree.innerHTML,/没有找到匹配的分类/);
});
