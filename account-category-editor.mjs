import { ConflictError, LockedError } from './vault.mjs';

export function createAccountCategoryEditor({session, escapeHTML, perform, afterSave}) {
  let draft = null;

  function current() {
    if (draft && (!session.unlocked || draft.generation !== session.generation)) draft = null;
    return draft;
  }

  function open(original = null, parent = '') {
    if (!session.unlocked || current()?.saving) return;
    const {categories, categoryParents = []} = session.options;
    if (original !== null && !categories.includes(original)) return;
    const originalParent = original === null ? parent : categoryParents.find(link => link.name === original)?.parent || '';
    draft = {
      original, originalParent, name: original ?? '', parent: originalParent, anchor: original ?? (parent || null),
      generation: session.generation, confirming: false, saving: false, error: ''
    };
  }

  function render() {
    const state = current();
    if (!state) return '';
    const {categories, categoryParents = []} = session.options;
    const hasChildren = categoryParents.some(link => link.parent === state.original);
    const childNames = new Set(categoryParents.map(link => link.name));
    const choices = categories.filter(name => name !== state.original && !childNames.has(name));
    const heading = state.original !== null ? '编辑分类' : state.anchor ? '新建子分类' : '新建一级分类';
    const options = hasChildren ? '' : choices.map(name =>
      `<option value="${escapeHTML(name)}"${name === state.parent ? ' selected' : ''}>${escapeHTML(name)}</option>`
    ).join('');
    return `<form class="group-editor" data-group-editor>
      <fieldset${state.saving ? ' disabled' : ''}><legend>${heading}</legend>
        <div class="group-editor-fields">
          <label>分类名称<input name="name" required maxlength="40" autocomplete="off" value="${escapeHTML(state.name)}"></label>
          <label>上级分类<select name="parent"${hasChildren ? ' disabled aria-describedby="group-parent-hint"' : ''}>
            <option value="">无上级（一级分类）</option>${options}
          </select></label>
        </div>
        ${hasChildren ? '<p class="group-editor-hint" id="group-parent-hint">已有子分类，须保留在第一级。</p>' : ''}
        <p class="inline-error" data-group-error role="alert">${escapeHTML(state.error)}</p>
        <div class="group-editor-actions" data-group-editor-controls${state.confirming ? ' hidden' : ''}>
          ${state.original === null ? '' : '<button type="button" class="button secondary" data-group-editor-action="delete">删除分类</button>'}
          <button type="button" class="button secondary" data-group-editor-action="cancel">取消</button>
          <button type="submit" class="button primary">保存分类</button>
        </div>
        <div class="group-editor-confirm" data-group-confirm${state.confirming ? '' : ' hidden'}>
          <p>确认删除空分类「${escapeHTML(state.original ?? '')}」？</p>
          <button type="button" class="button secondary" data-group-editor-action="keep">取消删除</button>
          <button type="button" class="button danger" data-group-editor-action="confirm">确认删除</button>
        </div>
      </fieldset>
    </form>`;
  }

  function readFields(form, state) {
    state.name = form.elements.namedItem('name').value;
    state.parent = form.elements.namedItem('parent').value;
  }

  function showError(form, state, message) {
    state.error = message;
    form.querySelector('[data-group-error]').textContent = message;
  }

  function handleInput(event) {
    const form = event.target.closest('[data-group-editor]');
    if (!form) return false;
    const state = current();
    if (state && !state.saving) {
      readFields(form, state);
      if (state.error) showError(form, state, '');
    }
    return true;
  }

  function confirmDelete(form, state, confirming) {
    state.confirming = confirming;
    form.querySelector('[data-group-editor-controls]').hidden = confirming;
    form.querySelector('[data-group-confirm]').hidden = !confirming;
    const focusAction = confirming ? 'keep' : 'delete';
    form.querySelector(`[data-group-editor-action="${focusAction}"]`).focus({preventScroll:true});
  }

  function commit(form, state, deleted) {
    readFields(form, state);
    showError(form, state, '');
    const {original, parent} = state;
    const name = state.name.trim();
    void perform(async () => {
      if (current() !== state || state.saving) return;
      state.saving = true;
      const fieldset = form.querySelector('fieldset');
      fieldset.disabled = true;
      try {
        if (deleted) await session.removeOption('categories', original);
        else await session.saveCategory(original, name, parent);
      } catch (error) {
        if (error instanceof ConflictError || error instanceof LockedError) throw error;
        if (current() === state) {
          // A concurrent render may have replaced the original form while the write was pending.
          const mounted = form.isConnected ? form : form.ownerDocument.querySelector('[data-group-editor]');
          state.error = error instanceof Error ? error.message : '操作失败，请重试。';
          if (mounted) {
            mounted.querySelector('fieldset').disabled = false;
            showError(mounted, state, state.error);
          }
        }
        return;
      } finally {
        state.saving = false;
        fieldset.disabled = false;
      }
      if (current() !== state) return;
      draft = null;
      afterSave({original, name: deleted ? original : name, parent: deleted ? state.originalParent : parent, deleted});
    });
  }

  function handleClick(event) {
    const form = event.target.closest('[data-group-editor]');
    if (!form) return false;
    const action = event.target.closest('[data-group-editor-action]')?.dataset.groupEditorAction;
    const state = current();
    if (!state || state.saving || !action) return true;
    if (action === 'cancel') {
      draft = null;
      afterSave(null);
    } else if (action === 'keep') {
      confirmDelete(form, state, false);
    } else if (action === 'delete' && state.original !== null) {
      readFields(form, state);
      const used = session.accounts.some(account => account.category === state.original);
      const children = session.options.categoryParents?.some(link => link.parent === state.original);
      const reason = used ? '此分类下还有账号，请先修改账号归属。' : children ? '请先移动或删除此分类的子分类。' : '';
      showError(form, state, reason);
      if (!reason) confirmDelete(form, state, true);
    } else if (action === 'confirm' && state.confirming) {
      commit(form, state, true);
    }
    return true;
  }

  function handleSubmit(event) {
    const form = event.target.closest('[data-group-editor]');
    if (!form) return false;
    event.preventDefault();
    const state = current();
    if (state && !state.saving && !state.confirming) commit(form, state, false);
    return true;
  }

  return {
    open, render, handleClick, handleInput, handleSubmit,
    reset() { draft = null; },
    get active() { return Boolean(current()); },
    get anchor() { return current()?.anchor ?? null; }
  };
}
