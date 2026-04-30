let currentTab = null;
let activePanel = 'save';
let editingBookmarkId = null;

const EMOJIS = ['📁','📂','📚','📖','📝','💡','🔖','⭐','🎯','💼','🔬','🎨','🎵','🏠','💻','📱','🌐','✅','❤️','🔥','🌿','🎬','📊','🔑'];

function showEmojiPicker(anchorEl, currentEmoji, onSelect) {
  document.querySelector('.emoji-picker')?.remove();
  const picker = document.createElement('div');
  picker.className = 'emoji-picker';
  EMOJIS.forEach((emoji) => {
    const btn = document.createElement('button');
    btn.className = 'emoji-opt';
    btn.textContent = emoji;
    if (emoji === currentEmoji) btn.style.background = '#eff6ff';
    btn.addEventListener('click', (e) => {
      e.stopPropagation();
      onSelect(emoji);
      picker.remove();
    });
    picker.appendChild(btn);
  });
  document.body.appendChild(picker);
  const rect = anchorEl.getBoundingClientRect();
  picker.style.top = rect.bottom + 4 + 'px';
  picker.style.left = rect.left + 'px';
  setTimeout(() => {
    document.addEventListener('click', () => picker.remove(), { once: true });
  }, 0);
}

function $(id) { return document.getElementById(id); }
function saveData(data, cb) { chrome.storage.local.set(data, cb); }
function getData(cb) { chrome.storage.local.get({ folders: [], bookmarks: [] }, cb); }

function safeUrl(url) {
  try {
    const { protocol } = new URL(url);
    return protocol === 'http:' || protocol === 'https:' ? url : '#';
  } catch { return '#'; }
}

function showToast(msg) {
  const t = $('toast');
  t.textContent = msg;
  t.classList.add('show');
  setTimeout(() => t.classList.remove('show'), 2000);
}

function highlight(text, query) {
  const fragment = document.createDocumentFragment();
  if (!query) {
    fragment.appendChild(document.createTextNode(text));
    return fragment;
  }
  const lower = text.toLowerCase();
  const q = query.toLowerCase();
  let last = 0;
  let idx;
  while ((idx = lower.indexOf(q, last)) !== -1) {
    if (idx > last) fragment.appendChild(document.createTextNode(text.slice(last, idx)));
    const mark = document.createElement('mark');
    mark.textContent = text.slice(idx, idx + q.length);
    fragment.appendChild(mark);
    last = idx + q.length;
  }
  if (last < text.length) fragment.appendChild(document.createTextNode(text.slice(last)));
  return fragment;
}

function makeBtn(text, cls, onClick) {
  const btn = document.createElement('button');
  btn.className = 'btn ' + cls;
  btn.textContent = text;
  btn.addEventListener('click', onClick);
  return btn;
}

// 탭 전환
document.querySelectorAll('.tab').forEach((tab) => {
  tab.addEventListener('click', () => {
    document.querySelectorAll('.tab').forEach((t) => t.classList.remove('active'));
    document.querySelectorAll('.panel').forEach((p) => p.classList.remove('active'));
    tab.classList.add('active');
    const panel = tab.dataset.panel;
    $(panel + '-panel').classList.add('active');
    activePanel = panel;
    if (panel === 'save') initSavePanel();
    if (panel === 'list') { populateFolderFilter(); renderList(); }
    if (panel === 'folder') renderFolders();
  });
});

// ── 저장 탭 ──────────────────────────────────────────

function initSavePanel() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    currentTab = tabs[0];

    try {
      const domain = new URL(currentTab.url).hostname;
      const fav = $('preview-favicon');
      fav.src = `https://www.google.com/s2/favicons?domain=${domain}&sz=16`;
      fav.onerror = () => { fav.style.display = 'none'; };
    } catch {
      $('preview-favicon').style.display = 'none';
    }

    $('preview-title').textContent = currentTab.title || '제목 없음';
    $('preview-url').textContent = currentTab.url;

    chrome.storage.local.get({ lastFolderId: null }, ({ lastFolderId }) => {
      getData((data) => {
        const select = $('folder-select');
        const btn = $('save-btn');
        const banner = $('saved-banner');
        select.innerHTML = '';
        editingBookmarkId = null;

        // 이미 저장된 페이지인지 확인
        const existing = data.bookmarks.find((b) => b.url === currentTab.url);

        if (data.folders.length === 0) {
          const opt = document.createElement('option');
          opt.textContent = '폴더 탭에서 폴더를 먼저 만들어줘';
          opt.disabled = true;
          opt.selected = true;
          select.appendChild(opt);
          btn.disabled = true;
          banner.style.display = 'none';
        } else {
          data.folders.forEach((f) => {
            const opt = document.createElement('option');
            opt.value = f.id;
            opt.textContent = (f.emoji || '📁') + ' ' + f.name;
            select.appendChild(opt);
          });
          btn.disabled = false;

          if (existing) {
            // 수정 모드
            editingBookmarkId = existing.id;
            $('memo').value = existing.memo || '';
            const folderOpt = select.querySelector(`option[value="${existing.folderId}"]`);
            if (folderOpt) folderOpt.selected = true;
            const folder = data.folders.find((f) => f.id === existing.folderId);
            $('saved-folder-name').textContent = (folder?.emoji || '📁') + ' ' + (folder?.name || '');
            banner.style.display = 'flex';
            btn.textContent = '메모 수정하기';
          } else {
            // 새 저장 모드
            $('memo').value = '';
            const preferOpt = select.querySelector(`option[value="${lastFolderId}"]`);
            if (preferOpt) preferOpt.selected = true;
            banner.style.display = 'none';
            btn.textContent = '저장하기';
          }
        }
      });
    });
  });
}

$('save-btn').addEventListener('click', () => {
  const folderId = Number($('folder-select').value);
  if (!folderId) {
    showToast('폴더를 먼저 만들어줘!');
    return;
  }
  const memo = $('memo').value;
  const folderName = $('folder-select').selectedOptions[0]?.text ?? '';

  getData((data) => {
    if (editingBookmarkId) {
      // 수정 모드: 메모 + 폴더 업데이트
      const bookmarks = data.bookmarks.map((b) =>
        b.id === editingBookmarkId ? { ...b, memo, folderId } : b
      );
      saveData({ bookmarks }, () => {
        showToast('메모를 수정했어!');
        initSavePanel();
      });
    } else {
      // 신규 저장
      const item = {
        id: Date.now(),
        folderId,
        url: currentTab.url,
        title: currentTab.title,
        memo,
        savedAt: new Date().toLocaleString(),
      };
      chrome.storage.local.set({ lastFolderId: folderId });
      data.bookmarks.push(item);
      saveData({ bookmarks: data.bookmarks }, () => {
        showToast(`${folderName}에 저장했어!`);
        const btn = $('save-btn');
        btn.textContent = '저장됨 ✓';
        btn.disabled = true;
        setTimeout(() => initSavePanel(), 1500);
      });
    }
  });
});

// ── 목록 탭 ──────────────────────────────────────────

function renderList(query = '') {
  getData((data) => {
    const list = $('bookmark-list');
    list.innerHTML = '';

    let items = [...data.bookmarks];

    // 폴더 필터
    const folderFilter = $('folder-filter').value;
    if (folderFilter !== 'all') {
      items = items.filter((b) => b.folderId === Number(folderFilter));
    }

    // 검색 필터
    if (query) {
      const q = query.toLowerCase();
      items = items.filter(
        (b) =>
          b.title.toLowerCase().includes(q) ||
          b.url.toLowerCase().includes(q) ||
          b.memo.toLowerCase().includes(q)
      );
    }

    // 정렬
    const sort = $('sort-select').value;
    if (sort === 'newest') items.reverse();
    else if (sort === 'oldest') { /* id 오름차순이 기본 */ }
    else if (sort === 'name') items.sort((a, b) => a.title.localeCompare(b.title));

    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = query ? '검색 결과가 없어.' : '저장된 북마크가 없어.';
      list.appendChild(empty);
      return;
    }

    const refresh = () => renderList($('search-input').value.trim());
    items.forEach((item) => {
      const folder = data.folders.find((f) => f.id === item.folderId);
      list.appendChild(createBookmarkEl(item, folder, refresh, query));
    });
  });
}

function populateFolderFilter() {
  getData((data) => {
    const sel = $('folder-filter');
    const current = sel.value;
    sel.innerHTML = '<option value="all">전체 폴더</option>';
    data.folders.forEach((f) => {
      const opt = document.createElement('option');
      opt.value = f.id;
      opt.textContent = f.name;
      if (String(f.id) === current) opt.selected = true;
      sel.appendChild(opt);
    });
  });
}

$('search-input').addEventListener('input', () => renderList($('search-input').value.trim()));
$('folder-filter').addEventListener('change', () => renderList($('search-input').value.trim()));
$('sort-select').addEventListener('change', () => renderList($('search-input').value.trim()));

function createBookmarkEl(item, folder, onRefresh, query = '') {
  const div = document.createElement('div');
  div.className = 'bookmark-item';
  div.dataset.id = item.id;

  // 제목 행
  const titleRow = document.createElement('div');
  titleRow.className = 'bm-title-row';

  const favicon = document.createElement('img');
  try {
    favicon.src = `https://www.google.com/s2/favicons?domain=${new URL(item.url).hostname}&sz=16`;
    favicon.onerror = () => { favicon.style.display = 'none'; };
  } catch { favicon.style.display = 'none'; }

  const a = document.createElement('a');
  a.href = safeUrl(item.url);
  a.target = '_blank';
  a.rel = 'noopener noreferrer';
  a.appendChild(highlight(item.title, query));

  titleRow.appendChild(favicon);
  titleRow.appendChild(a);

  // 메타 행 (폴더 태그 + 날짜)
  const meta = document.createElement('div');
  meta.className = 'bm-meta';

  const tag = document.createElement('span');
  if (folder) {
    tag.className = 'folder-tag';
    tag.textContent = (folder.emoji || '📁') + ' ' + folder.name;
  } else {
    tag.className = 'folder-tag';
    tag.style.cssText = 'background:#f3f4f6; color:#9ca3af;';
    tag.textContent = '📦 미분류';
  }
  meta.appendChild(tag);

  const date = document.createElement('span');
  date.className = 'bm-date';
  date.textContent = item.savedAt;
  meta.appendChild(date);

  // 메모
  const memoDiv = document.createElement('div');
  if (item.memo) {
    memoDiv.className = 'bm-memo';
    memoDiv.appendChild(highlight(item.memo, query));
  } else {
    memoDiv.className = 'bm-memo-empty';
    memoDiv.textContent = '메모 없음';
  }

  // 인라인 UI 영역
  const editUI = document.createElement('div');
  editUI.className = 'inline-ui edit-ui';
  editUI.style.display = 'none';

  const moveUI = document.createElement('div');
  moveUI.className = 'inline-ui move-ui';
  moveUI.style.display = 'none';

  // 액션 버튼
  const actions = document.createElement('div');
  actions.className = 'bm-actions';
  actions.appendChild(makeBtn('수정', 'btn-sm', () => toggleEdit(item.id, item.memo, onRefresh)));
  actions.appendChild(makeBtn('이동', 'btn-sm', () => toggleMove(item.id, onRefresh)));
  actions.appendChild(makeBtn('삭제', 'btn-sm btn-danger', () => deleteBookmark(item.id, onRefresh)));

  div.appendChild(titleRow);
  div.appendChild(meta);
  div.appendChild(memoDiv);
  div.appendChild(editUI);
  div.appendChild(moveUI);
  div.appendChild(actions);

  return div;
}

function toggleEdit(id, originalMemo, onRefresh) {
  const div = document.querySelector(`.bookmark-item[data-id="${id}"]`);
  const editUI = div.querySelector('.edit-ui');
  const moveUI = div.querySelector('.move-ui');
  const memoDiv = div.querySelector('.bm-memo');
  const actions = div.querySelector('.bm-actions');

  if (editUI.style.display !== 'none') {
    editUI.style.display = 'none';
    memoDiv.style.display = originalMemo ? '' : 'none';
    actions.style.display = '';
    return;
  }

  moveUI.style.display = 'none';
  editUI.innerHTML = '';

  const textarea = document.createElement('textarea');
  textarea.value = memoDiv.textContent;
  textarea.style.height = '60px';

  const btnRow = document.createElement('div');
  btnRow.className = 'inline-btns';
  btnRow.appendChild(makeBtn('저장', 'btn-sm btn-primary', () => {
    getData((data) => {
      const bookmarks = data.bookmarks.map((b) =>
        b.id === id ? { ...b, memo: textarea.value } : b
      );
      saveData({ bookmarks }, () => {
        showToast('수정했어!');
        onRefresh?.();
      });
    });
  }));
  btnRow.appendChild(makeBtn('취소', 'btn-sm', () => {
    editUI.style.display = 'none';
    memoDiv.style.display = originalMemo ? '' : 'none';
    actions.style.display = '';
  }));

  editUI.appendChild(textarea);
  editUI.appendChild(btnRow);
  editUI.style.display = 'block';
  memoDiv.style.display = 'none';
  actions.style.display = 'none';
}

function toggleMove(id, onRefresh) {
  const div = document.querySelector(`.bookmark-item[data-id="${id}"]`);
  const editUI = div.querySelector('.edit-ui');
  const moveUI = div.querySelector('.move-ui');
  const actions = div.querySelector('.bm-actions');

  if (moveUI.style.display !== 'none') {
    moveUI.style.display = 'none';
    actions.style.display = '';
    return;
  }

  getData((data) => {
    const bk = data.bookmarks.find((b) => b.id === id);
    const otherFolders = data.folders.filter((f) => f.id !== bk.folderId);

    if (otherFolders.length === 0) {
      showToast('이동할 폴더가 없어. 폴더를 먼저 만들어봐!');
      return;
    }

    editUI.style.display = 'none';
    moveUI.innerHTML = '';

    const select = document.createElement('select');
    otherFolders.forEach((f) => {
      const opt = document.createElement('option');
      opt.value = f.id;
      opt.textContent = f.name;
      select.appendChild(opt);
    });

    const btnRow = document.createElement('div');
    btnRow.className = 'inline-btns';
    btnRow.appendChild(makeBtn('확인', 'btn-sm btn-primary', () => {
      const targetId = Number(select.value);
      const bookmarks = data.bookmarks.map((b) =>
        b.id === id ? { ...b, folderId: targetId } : b
      );
      saveData({ bookmarks }, () => {
        showToast('이동했어!');
        onRefresh?.();
      });
    }));
    btnRow.appendChild(makeBtn('취소', 'btn-sm', () => {
      moveUI.style.display = 'none';
      actions.style.display = '';
    }));

    moveUI.appendChild(select);
    moveUI.appendChild(btnRow);
    moveUI.style.display = 'block';
    actions.style.display = 'none';
  });
}

function deleteBookmark(id, onRefresh) {
  if (!confirm('이 북마크를 삭제할까?')) return;
  getData((data) => {
    const bookmarks = data.bookmarks.filter((b) => b.id !== id);
    saveData({ bookmarks }, () => {
      showToast('삭제했어!');
      onRefresh?.();
    });
  });
}

// ── 폴더 탭 ──────────────────────────────────────────

function renderFolders() {
  getData((data) => {
    const list = $('folder-list');
    list.innerHTML = '';

    if (data.folders.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.textContent = '폴더가 없어. 만들어봐!';
      list.appendChild(empty);
      return;
    }

    data.folders.forEach((folder) => {
      const count = data.bookmarks.filter((b) => b.folderId === folder.id).length;
      list.appendChild(createFolderRow(folder, count));
    });
  });
}

function createFolderRow(folder, count) {
  const wrapper = document.createElement('div');

  const row = document.createElement('div');
  row.className = 'folder-row';
  row.dataset.id = folder.id;

  const emoji = folder.emoji || '📁';

  const emojiBtn = document.createElement('button');
  emojiBtn.className = 'btn btn-sm emoji-btn';
  emojiBtn.textContent = emoji;
  emojiBtn.addEventListener('click', (e) => {
    e.stopPropagation();
    showEmojiPicker(emojiBtn, emojiBtn.textContent, (newEmoji) => {
      emojiBtn.textContent = newEmoji;
      getData((data) => {
        const folders = data.folders.map((f) =>
          f.id === folder.id ? { ...f, emoji: newEmoji } : f
        );
        saveData({ folders });
      });
    });
  });

  const nameSpan = document.createElement('span');
  nameSpan.className = 'folder-row-name';
  nameSpan.textContent = folder.name;

  const countSpan = document.createElement('span');
  countSpan.className = 'folder-row-count';
  countSpan.textContent = `${count}개`;

  const chevron = document.createElement('span');
  chevron.textContent = '›';
  chevron.style.cssText = 'color:#9ca3af; font-size:16px; transition:transform 0.15s; margin-left:2px;';

  const btns = document.createElement('div');
  btns.className = 'folder-row-btns';
  btns.appendChild(makeBtn('모두 열기', 'btn-sm', (e) => {
    e.stopPropagation();
    openAllBookmarks(folder.id, folder.name);
  }));
  btns.appendChild(makeBtn('수정', 'btn-sm', (e) => {
    e.stopPropagation();
    startRename(folder, row, nameSpan, countSpan, btns, chevron, emojiBtn);
  }));
  btns.appendChild(makeBtn('삭제', 'btn-sm btn-danger', (e) => {
    e.stopPropagation();
    deleteFolder(folder.id, count);
  }));

  row.appendChild(emojiBtn);
  row.appendChild(nameSpan);
  row.appendChild(countSpan);
  row.appendChild(btns);
  row.appendChild(chevron);

  // 북마크 목록 영역
  const bookmarkArea = document.createElement('div');
  bookmarkArea.style.cssText = 'display:none; background:#f8fafc; border-bottom:1px solid #e5e7eb; padding:0 8px;';

  let expanded = false;
  row.style.cursor = 'pointer';
  row.addEventListener('click', () => {
    expanded = !expanded;
    chevron.style.transform = expanded ? 'rotate(90deg)' : '';
    if (expanded) {
      renderFolderBookmarks(folder, bookmarkArea, countSpan);
      bookmarkArea.style.display = 'block';
    } else {
      bookmarkArea.style.display = 'none';
    }
  });

  wrapper.appendChild(row);
  wrapper.appendChild(bookmarkArea);

  return wrapper;
}

function renderFolderBookmarks(folder, container, countSpan) {
  getData((data) => {
    container.innerHTML = '';
    const items = data.bookmarks.filter((b) => b.folderId === folder.id).reverse();
    if (countSpan) countSpan.textContent = `${items.length}개`;

    if (items.length === 0) {
      const empty = document.createElement('div');
      empty.className = 'empty';
      empty.style.padding = '12px 0';
      empty.textContent = '저장된 북마크가 없어.';
      container.appendChild(empty);
      return;
    }

    const refresh = () => {
      renderFolderBookmarks(folder, container, countSpan);
    };
    items.forEach((item) => {
      const el = createBookmarkEl(item, null, refresh);
      container.appendChild(el);
    });
  });
}

function startRename(folder, row, nameSpan, countSpan, btns, chevron, emojiBtn) {
  if (row.querySelector('.rename-input')) return;

  const input = document.createElement('input');
  input.className = 'rename-input';
  input.value = folder.name;
  input.style.cssText = 'flex:1; padding:4px 8px; border:1px solid #e5e7eb; border-radius:6px; font-size:13px; outline:none;';

  const restore = () => {
    input.replaceWith(nameSpan);
    countSpan.style.display = '';
    btns.style.display = '';
    if (chevron) chevron.style.display = '';
    if (emojiBtn) emojiBtn.style.pointerEvents = '';
    saveBtn.remove();
    cancelBtn.remove();
  };

  const saveBtn = makeBtn('저장', 'btn-sm btn-primary', () => {
    const newName = input.value.trim();
    if (!newName) return;
    getData((data) => {
      const folders = data.folders.map((f) =>
        f.id === folder.id ? { ...f, name: newName } : f
      );
      saveData({ folders }, () => {
        showToast('폴더 이름을 바꿨어!');
        renderFolders();
        if (activePanel === 'save') initSavePanel();
      });
    });
  });

  const cancelBtn = makeBtn('취소', 'btn-sm', restore);
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Enter') saveBtn.click();
    if (e.key === 'Escape') restore();
  });

  nameSpan.replaceWith(input);
  countSpan.style.display = 'none';
  btns.style.display = 'none';
  if (chevron) chevron.style.display = 'none';
  if (emojiBtn) emojiBtn.style.pointerEvents = 'none';
  row.appendChild(saveBtn);
  row.appendChild(cancelBtn);
  input.focus();
}

function openAllBookmarks(folderId, folderName) {
  getData((data) => {
    const items = data.bookmarks.filter((b) => b.folderId === folderId);
    if (items.length === 0) { showToast('저장된 북마크가 없어.'); return; }
    if (items.length > 5 && !confirm(`${items.length}개 탭을 한번에 열까?`)) return;
    items.forEach((item) => chrome.tabs.create({ url: safeUrl(item.url), active: false }));
    showToast(`${items.length}개 탭을 열었어!`);
  });
}

function deleteFolder(id, count) {
  const msg = count > 0
    ? `폴더 안에 북마크 ${count}개가 있어. 삭제하면 같이 사라져. 계속할까?`
    : '이 폴더를 삭제할까?';
  if (!confirm(msg)) return;
  getData((data) => {
    const folders = data.folders.filter((f) => f.id !== id);
    const bookmarks = data.bookmarks.filter((b) => b.folderId !== id);
    saveData({ folders, bookmarks }, () => {
      showToast('삭제했어!');
      renderFolders();
      if (activePanel === 'save') initSavePanel();
    });
  });
}

$('new-folder-emoji').addEventListener('click', (e) => {
  e.stopPropagation();
  const btn = $('new-folder-emoji');
  showEmojiPicker(btn, btn.textContent, (emoji) => { btn.textContent = emoji; });
});

$('create-folder-btn').addEventListener('click', createFolder);
$('new-folder-name').addEventListener('keydown', (e) => {
  if (e.key === 'Enter') createFolder();
});

function createFolder() {
  const name = $('new-folder-name').value.trim();
  if (!name) { showToast('폴더 이름을 입력해줘!'); return; }
  const emoji = $('new-folder-emoji').textContent;
  getData((data) => {
    data.folders.push({ id: Date.now(), name, emoji });
    saveData({ folders: data.folders }, () => {
      $('new-folder-name').value = '';
      $('new-folder-emoji').textContent = '📁';
      showToast('폴더를 만들었어!');
      renderFolders();
      if (activePanel === 'save') initSavePanel();
    });
  });
}

// ── 데이터 무결성 ──────────────────────────────────────

function checkDataIntegrity() {
  getData((data) => {
    const folderIds = new Set(data.folders.map((f) => f.id));
    const orphaned = data.bookmarks.filter((b) => !folderIds.has(b.folderId));
    if (orphaned.length === 0) return;

    const miscFolder = { id: Date.now(), name: '미분류', emoji: '📦' };
    const folders = [...data.folders, miscFolder];
    const bookmarks = data.bookmarks.map((b) =>
      !folderIds.has(b.folderId) ? { ...b, folderId: miscFolder.id } : b
    );
    saveData({ folders, bookmarks }, () => {
      showToast(`📦 고아 북마크 ${orphaned.length}개를 미분류 폴더로 옮겼어.`);
      if (activePanel === 'folder') renderFolders();
      if (activePanel === 'save') initSavePanel();
    });
  });
}

// ── 내보내기 / 가져오기 ──────────────────────────────

$('export-btn').addEventListener('click', () => {
  getData((data) => {
    const json = JSON.stringify(data, null, 2);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `my-bookmark-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('내보내기 완료!');
  });
});

$('import-btn').addEventListener('click', () => {
  $('import-file').click();
});

$('import-file').addEventListener('change', () => {
  const file = $('import-file').files[0];
  if (!file) return;

  const reader = new FileReader();
  reader.onload = (e) => {
    try {
      const imported = JSON.parse(e.target.result);
      if (!Array.isArray(imported.folders) || !Array.isArray(imported.bookmarks)) {
        showToast('올바른 백업 파일이 아니야.');
        return;
      }
      const merge = confirm(
        `폴더 ${imported.folders.length}개, 북마크 ${imported.bookmarks.length}개를 가져와.\n\n기존 데이터와 합칠까?\n취소하면 기존 데이터를 지우고 새로 가져와.`
      );
      if (merge) {
        getData((data) => {
          const folderIds = new Set(data.folders.map((f) => f.id));
          const bookmarkIds = new Set(data.bookmarks.map((b) => b.id));
          const newFolders = imported.folders.filter((f) => !folderIds.has(f.id));
          const newBookmarks = imported.bookmarks.filter((b) => !bookmarkIds.has(b.id));
          saveData({
            folders: [...data.folders, ...newFolders],
            bookmarks: [...data.bookmarks, ...newBookmarks],
          }, () => {
            showToast(`폴더 ${newFolders.length}개, 북마크 ${newBookmarks.length}개 추가했어!`);
            checkDataIntegrity();
            renderFolders();
            initSavePanel();
          });
        });
      } else {
        saveData(imported, () => {
          showToast('가져오기 완료!');
          checkDataIntegrity();
          renderFolders();
          initSavePanel();
        });
      }
    } catch {
      showToast('파일을 읽을 수 없어.');
    }
    $('import-file').value = '';
  };
  reader.readAsText(file);
});

// Ctrl+Enter로 저장
$('memo').addEventListener('keydown', (e) => {
  if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) $('save-btn').click();
});

// 시작
checkDataIntegrity();
initSavePanel();
