import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { noteTitle } from '../notes-model.mjs';

const source = await readFile(new URL('../app.js', import.meta.url), 'utf8');
const overview = source.slice(source.indexOf('function renderOverview(){'), source.indexOf('function renderSettings(){'));

test('工作台的快捷操作和内容区都按账号、笔记排列，备份入口在最后', () => {
  const content = { innerHTML: '' };
  const session = { isOpen: () => true, noteData: { notes: [] } };
  runInNewContext(overview + 'renderOverview()', { content, session, accounts: [], icon: () => '' });

  const pages = [...content.innerHTML.matchAll(/<button\b[^>]*\bdata-page="([^"]+)"/g)].map(match => match[1]);
  assert.deepEqual(pages.slice(0, 2), ['accounts', 'notes']);
  const modules = pages.slice(2).filter((page, index, body) => page !== body[index - 1]);
  assert.deepEqual(modules, ['accounts', 'notes', 'settings']);
});

test('工作台仅访问和呈现已解锁模块的记录，每次锁定都移除旧预览', () => {
  const content = { innerHTML: '' };
  const accounts = [{ id: 12, favorite: true, name: '测试平台', username: '测试用户', password: '测试口令' }];
  const note = { id: 'note-1', title: '测试标题', updatedAt: '2026-11-20T00:00:00Z' };
  const open = { accounts: true, notes: true };
  const session = {
    isOpen(module) { return open[module]; },
    get noteData() {
      assert.ok(open.notes, '锁定时不应访问笔记数据');
      return { notes: [note] };
    }
  };
  for (const [accountAccess, noteAccess] of [[true,true], [false,true], [true,false], [false,false]]) {
    Object.assign(open, { accounts: accountAccess, notes: noteAccess });
    runInNewContext(overview + 'renderOverview()', { content, session, accounts, noteTitle, escapeHTML: String, platform: () => '', icon: () => '' });
    assert.equal(content.innerHTML.includes('测试用户'), accountAccess);
    assert.equal(content.innerHTML.includes('data-open-account="12"'), accountAccess);
    assert.equal(content.innerHTML.includes('测试标题'), noteAccess);
    assert.equal(content.innerHTML.includes('data-open-note="note-1"'), noteAccess);
    assert.ok(!content.innerHTML.includes('测试口令'));
  }
});
