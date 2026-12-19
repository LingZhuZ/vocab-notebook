(function () {
  'use strict';

  var Engine = window.VocabEngine;
  var words = Array.isArray(window.WORDS) ? window.WORDS : [];
  var STORAGE_KEY = 'vocab-app-state-v1';
  var APP_VERSION = 'v2026.12.19';

  var dom = {
    navBtns: Array.prototype.slice.call(document.querySelectorAll('.nav-btn')),
    views: Array.prototype.slice.call(document.querySelectorAll('.view')),
    wordText: document.getElementById('wordText'),
    phonetic: document.getElementById('phonetic'),
    pos: document.getElementById('pos'),
    lastMemory: document.getElementById('lastMemory'),
    memoryLine: document.getElementById('memoryLine'),
    revealBtn: document.getElementById('revealBtn'),
    details: document.getElementById('details'),
    commonList: document.getElementById('commonList'),
    otherList: document.getElementById('otherList'),
    formList: document.getElementById('formList'),
    phraseList: document.getElementById('phraseList'),
    speakBtn: document.getElementById('speakBtn'),
    wordAudio: document.getElementById('wordAudio'),
    actions: document.getElementById('answerActions'),
    actionBtns: Array.prototype.slice.call(document.querySelectorAll('.action-btn')),
    statTotal: document.getElementById('statTotal'),
    statToday: document.getElementById('statToday'),
    statKnown: document.getElementById('statKnown'),
    navCount: document.getElementById('navCount'),
    listCount: document.getElementById('listCount'),
    searchInput: document.getElementById('searchInput'),
    wordListBody: document.getElementById('wordListBody'),
    emptyState: document.getElementById('emptyState'),
    restoreBtn: document.getElementById('restoreBtn'),
    resetBtn: document.getElementById('resetBtn'),
    deleteModal: document.getElementById('deleteModal'),
    deleteWordName: document.getElementById('deleteWordName'),
    deleteCancelBtn: document.getElementById('deleteCancelBtn'),
    deleteConfirmBtn: document.getElementById('deleteConfirmBtn'),
    toast: document.getElementById('toast'),
    exportBtn: document.getElementById('exportBtn'),
    importBtn: document.getElementById('importBtn'),
    importFile: document.getElementById('importFile'),
    appVersion: document.getElementById('appVersion')
  };

  var progress = loadProgress();
  var currentWord = null;
  var currentView = 'review';
  var revealed = false;
  var toastTimer = null;
  var pendingDelete = null;

  var ANSWER_LABEL = { know: '认识', vague: '模糊', forgot: '忘记' };
  var TOAST_TEXT = {
    know: '已标记「认识」— 之后会少出现',
    vague: '已标记「模糊」— 出现概率略有增加',
    forgot: '已标记「忘记」— 之后会更多出现'
  };

  function pad(value) {
    return String(value).padStart(2, '0');
  }

  function dayKey(date) {
    var d = date || new Date();
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());
  }

  function formatTime(timestamp) {
    if (!timestamp) return '';
    var d = new Date(timestamp);
    if (isNaN(d.getTime())) return '';
    return d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate()) +
      ' ' + pad(d.getHours()) + ':' + pad(d.getMinutes());
  }

  function lastMemoryText(state) {
    if (!state || !state.lastReview) return '尚未复习';
    return formatTime(state.lastReview) + ' · ' + (ANSWER_LABEL[state.lastAnswer] || '已复习');
  }

  function parseProgress(parsed) {
    var states = {};
    if (parsed && parsed.states && typeof parsed.states === 'object') {
      Object.keys(parsed.states).forEach(function (word) {
        states[word] = Engine.normalizeState(parsed.states[word]);
      });
    }

    var today = { date: dayKey(), count: 0 };
    if (parsed && parsed.today && parsed.today.date === today.date) {
      var count = Number(parsed.today.count);
      today.count = isFinite(count) && count > 0 ? Math.floor(count) : 0;
    }

    var deleted = [];
    if (parsed && Array.isArray(parsed.deleted)) {
      parsed.deleted.forEach(function (word) {
        if (typeof word !== 'string') return;
        var key = word.trim().toLowerCase();
        if (key && deleted.indexOf(key) < 0) deleted.push(key);
      });
    }

    return { states: states, today: today, deleted: deleted };
  }

  function loadProgress() {
    var parsed = null;
    try {
      var raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) parsed = JSON.parse(raw);
    } catch (error) {
      parsed = null;
    }
    return parseProgress(parsed);
  }

  function persist() {
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(progress));
    } catch (error) {
      // 浏览器禁用本地存储时应用仍可使用，只是刷新后进度不保留
    }
  }

  function backupFileName() {
    return '背单词备份_' + dayKey() + '_' + pad(new Date().getHours()) + pad(new Date().getMinutes()) + '.json';
  }

  function exportBackup() {
    var payload = {
      app: 'vocab-notebook',
      format: 1,
      exportedAt: new Date().toISOString(),
      wordCount: words.length,
      progress: progress
    };
    var text = JSON.stringify(payload, null, 2);
    var blob = new Blob([text], { type: 'application/json;charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var link = document.createElement('a');
    link.href = url;
    link.download = backupFileName();
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(function () {
      URL.revokeObjectURL(url);
    }, 2000);
    showToast('已导出备份 · ' + Object.keys(progress.states).length + ' 条记忆记录');
  }

  function pickImportFile() {
    if (!dom.importFile) return;
    dom.importFile.value = '';
    dom.importFile.click();
  }

  function importBackup(file) {
    if (!file) return;
    var reader = new FileReader();
    reader.onload = function () {
      var data = null;
      try {
        data = JSON.parse(String(reader.result));
      } catch (error) {
        showToast('备份文件不是有效的 JSON');
        return;
      }
      var payload = data && data.progress && typeof data.progress === 'object' ? data.progress : data;
      if (!payload || typeof payload !== 'object' || !payload.states || typeof payload.states !== 'object') {
        showToast('备份文件格式不正确，缺少记忆记录');
        return;
      }
      var count = Object.keys(payload.states).length;
      var stamp = data && data.exportedAt ? formatTime(Date.parse(data.exportedAt)) : '未知时间';
      var message = '备份包含 ' + count + ' 条记忆记录\n导出时间：' + (stamp || '未知时间') +
        '\n\n导入会覆盖当前复习进度，是否继续？';
      if (!window.confirm(message)) return;
      progress = parseProgress(payload);
      persist();
      renderStats();
      renderWordList();
      if (currentView === 'review') nextWord();
      showToast('已导入备份 · ' + count + ' 条记忆记录');
    };
    reader.onerror = function () {
      showToast('读取备份文件失败');
    };
    reader.readAsText(file, 'utf-8');
  }

  function todayCount() {
    var key = dayKey();
    if (progress.today.date !== key) {
      progress.today = { date: key, count: 0 };
    }
    return progress.today.count;
  }

  function fillTextList(element, items) {
    element.innerHTML = '';
    (items || []).forEach(function (item) {
      var li = document.createElement('li');
      li.textContent = item;
      element.appendChild(li);
    });
  }

  function fillPhrases(element, phrases) {
    element.innerHTML = '';
    (phrases || []).forEach(function (phrase) {
      var li = document.createElement('li');
      var en = document.createElement('span');
      en.className = 'en';
      en.textContent = phrase.en;
      var zh = document.createElement('span');
      zh.className = 'zh';
      zh.textContent = phrase.zh;
      li.appendChild(en);
      li.appendChild(zh);
      element.appendChild(li);
    });
  }

  function fillForms(element, forms) {
    element.innerHTML = '';
    if (!forms || !forms.length) {
      var empty = document.createElement('li');
      empty.className = 'is-empty';
      empty.textContent = '无常见词形变化';
      element.appendChild(empty);
      return;
    }
    forms.forEach(function (form) {
      var li = document.createElement('li');
      var label = document.createElement('span');
      label.className = 'form-label';
      label.textContent = form.label;
      var value = document.createElement('span');
      value.className = 'form-value';
      value.textContent = form.value;
      li.appendChild(label);
      li.appendChild(value);
      element.appendChild(li);
    });
  }

  function renderStats() {
    var active = activeWords();
    var known = 0;
    active.forEach(function (item) {
      var state = progress.states[item.word];
      if (state && state.lastAnswer === 'know') known += 1;
    });
    dom.statTotal.textContent = String(active.length);
    dom.statToday.textContent = String(todayCount());
    dom.statKnown.textContent = String(known);
    dom.navCount.textContent = String(active.length);

    var deletedCount = words.length - active.length;
    dom.restoreBtn.hidden = deletedCount === 0;
    dom.restoreBtn.textContent = '恢复已删除（' + deletedCount + '）';
  }

  function renderCard() {
    if (!currentWord) {
      dom.wordText.textContent = '单词本为空';
      dom.phonetic.textContent = '';
      dom.pos.textContent = '';
      dom.pos.hidden = true;
      dom.lastMemory.textContent = '上次记忆：—';
      dom.memoryLine.textContent = '';
      dom.revealBtn.hidden = true;
      dom.details.hidden = true;
      dom.actions.hidden = true;
      dom.formList.innerHTML = '';
      dom.actionBtns.forEach(function (btn) { btn.disabled = true; });
      dom.speakBtn.disabled = true;
      return;
    }

    dom.speakBtn.disabled = false;
    dom.actionBtns.forEach(function (btn) { btn.disabled = false; });
    revealed = false;
    dom.revealBtn.hidden = false;
    dom.details.hidden = true;
    dom.actions.hidden = true;

    var state = progress.states[currentWord.word] || null;
    dom.wordText.textContent = currentWord.word;
    dom.phonetic.textContent = currentWord.phonetic || '';
    dom.pos.textContent = currentWord.pos || '';
    dom.pos.hidden = !currentWord.pos;
    dom.lastMemory.textContent = '上次记忆：' + lastMemoryText(state);
    dom.memoryLine.textContent = state && state.lastReview
      ? '上次记忆：' + formatTime(state.lastReview) + '（' + (ANSWER_LABEL[state.lastAnswer] || '已复习') + '） · 已复习 ' + state.reps + ' 次'
      : '上次记忆：尚未复习';

    fillTextList(dom.commonList, currentWord.common);
    fillTextList(dom.otherList, currentWord.other);
    fillForms(dom.formList, currentWord.forms);
    fillPhrases(dom.phraseList, currentWord.phrases);
    prepareAudio(currentWord.word);
  }

  function nextWord() {
    var pool = activeWords();
    if (!pool.length) {
      currentWord = null;
      renderCard();
      return;
    }
    currentWord = Engine.pickWord(pool, progress.states, Date.now());
    renderCard();
  }

  function isDeleted(word) {
    return progress.deleted.indexOf(String(word || '').toLowerCase()) >= 0;
  }

  function activeWords() {
    return words.filter(function (item) {
      return !isDeleted(item.word);
    });
  }

  function revealCurrent() {
    if (!currentWord || revealed) return;
    revealed = true;
    dom.revealBtn.hidden = true;
    dom.details.hidden = false;
    dom.actions.hidden = false;
    playCurrentAudio();
  }

  function showToast(message) {
    dom.toast.textContent = message;
    dom.toast.classList.add('is-show');
    if (toastTimer) window.clearTimeout(toastTimer);
    toastTimer = window.setTimeout(function () {
      dom.toast.classList.remove('is-show');
    }, 1900);
  }

  function handleAnswer(answer) {
    if (!currentWord || !revealed || !ANSWER_LABEL[answer]) return;

    var now = Date.now();
    var key = dayKey();
    if (progress.today.date !== key) {
      progress.today = { date: key, count: 0 };
    }

    var prev = progress.states[currentWord.word] || Engine.createState();
    progress.states[currentWord.word] = Engine.updateState(prev, answer, now);
    progress.today.count += 1;
    persist();

    showToast(TOAST_TEXT[answer]);
    renderStats();
    nextWord();
  }

  function makeCell(className) {
    var td = document.createElement('td');
    if (className) td.className = className;
    return td;
  }

  function appendSenseList(td, items) {
    var ul = document.createElement('ul');
    (items || []).forEach(function (item) {
      var li = document.createElement('li');
      li.textContent = item;
      ul.appendChild(li);
    });
    td.appendChild(ul);
  }

  function appendPhraseList(td, phrases) {
    var ul = document.createElement('ul');
    (phrases || []).forEach(function (phrase) {
      var li = document.createElement('li');
      var en = document.createElement('span');
      en.className = 'en';
      en.textContent = phrase.en;
      var zh = document.createElement('span');
      zh.className = 'zh';
      zh.textContent = phrase.zh;
      li.appendChild(en);
      li.appendChild(zh);
      ul.appendChild(li);
    });
    td.appendChild(ul);
  }

  function appendFormList(td, forms) {
    var ul = document.createElement('ul');
    if (!forms || !forms.length) {
      var empty = document.createElement('li');
      empty.className = 'is-empty';
      empty.textContent = '无常见词形变化';
      ul.appendChild(empty);
    } else {
      forms.forEach(function (form) {
        var li = document.createElement('li');
        var label = document.createElement('span');
        label.className = 'form-label';
        label.textContent = form.label;
        var value = document.createElement('span');
        value.className = 'form-value';
        value.textContent = form.value;
        li.appendChild(label);
        li.appendChild(value);
        ul.appendChild(li);
      });
    }
    td.appendChild(ul);
  }

  function matchesQuery(word, query) {
    if (!query) return true;
    var parts = [word.word || '', word.phonetic || '', word.pos || '']
      .concat(word.common || [], word.other || []);
    (word.phrases || []).forEach(function (phrase) {
      parts.push(phrase.en || '', phrase.zh || '');
    });
    (word.forms || []).forEach(function (form) {
      parts.push(form.label || '', form.value || '');
    });
    return parts.join(' ').toLowerCase().indexOf(query) >= 0;
  }

  function renderWordList() {
    var active = activeWords();
    var query = (dom.searchInput.value || '').trim().toLowerCase();
    var filtered = active.filter(function (item) {
      return matchesQuery(item, query);
    });

    dom.wordListBody.innerHTML = '';

    filtered.forEach(function (item) {
      var tr = document.createElement('tr');

      var wordTd = makeCell('word-cell');
      var wordLine = document.createElement('div');
      wordLine.className = 'w';
      wordLine.textContent = item.word;
      wordTd.appendChild(wordLine);
      if (item.phonetic || item.pos) {
        var metaLine = document.createElement('div');
        metaLine.className = 'word-meta';
        if (item.phonetic) {
          var pLine = document.createElement('span');
          pLine.className = 'p';
          pLine.textContent = item.phonetic;
          metaLine.appendChild(pLine);
        }
        if (item.pos) {
          var posInline = document.createElement('span');
          posInline.className = 'pos-inline';
          posInline.textContent = item.pos;
          metaLine.appendChild(posInline);
        }
        wordTd.appendChild(metaLine);
      }
      tr.appendChild(wordTd);

      var commonTd = makeCell('sense-cell cell-common');
      appendSenseList(commonTd, item.common);
      tr.appendChild(commonTd);

      var otherTd = makeCell('sense-cell cell-other');
      appendSenseList(otherTd, item.other);
      tr.appendChild(otherTd);

      var formTd = makeCell('form-cell');
      appendFormList(formTd, item.forms);
      tr.appendChild(formTd);

      var phraseTd = makeCell('phrase-cell');
      appendPhraseList(phraseTd, item.phrases);
      tr.appendChild(phraseTd);

      var memoryTd = makeCell('memory-cell');
      var state = progress.states[item.word] || null;
      var timeLine = document.createElement('span');
      timeLine.textContent = state && state.lastReview ? formatTime(state.lastReview) : '尚未复习';
      memoryTd.appendChild(timeLine);

      var answer = state && state.lastAnswer ? state.lastAnswer : 'none';
      var badge = document.createElement('span');
      badge.className = 'ans ans-' + answer;
      badge.textContent = answer === 'none' ? '新词' : ANSWER_LABEL[answer];
      memoryTd.appendChild(badge);
      tr.appendChild(memoryTd);

      var actionTd = makeCell('row-action-cell');
      var deleteBtn = document.createElement('button');
      deleteBtn.type = 'button';
      deleteBtn.className = 'delete-btn';
      deleteBtn.textContent = '删除';
      deleteBtn.setAttribute('aria-label', '删除单词 ' + item.word);
      deleteBtn.addEventListener('click', function () {
        askDeleteWord(item.word);
      });
      actionTd.appendChild(deleteBtn);
      tr.appendChild(actionTd);

      dom.wordListBody.appendChild(tr);
    });

    dom.emptyState.textContent = active.length === 0 ? '单词本为空。' : '没有找到匹配的单词。';
    dom.emptyState.hidden = filtered.length > 0;
    dom.listCount.textContent = query
      ? '显示 ' + filtered.length + ' / 共 ' + active.length + ' 词'
      : '共 ' + active.length + ' 词';
  }

  function askDeleteWord(word) {
    pendingDelete = word;
    dom.deleteWordName.textContent = word;
    dom.deleteModal.hidden = false;
    dom.deleteCancelBtn.focus();
  }

  function closeDeleteModal() {
    dom.deleteModal.hidden = true;
    pendingDelete = null;
  }

  function confirmDeleteWord() {
    var word = pendingDelete;
    if (!word) return;
    var key = word.toLowerCase();
    if (progress.deleted.indexOf(key) < 0) progress.deleted.push(key);
    delete progress.states[word];
    persist();
    closeDeleteModal();
    renderStats();
    renderWordList();
    if (!currentWord || currentWord.word === word) nextWord();
    showToast('已删除「' + word + '」');
  }

  function restoreDeletedWords() {
    if (!progress.deleted.length) return;
    var count = words.filter(function (item) {
      return isDeleted(item.word);
    }).length;
    progress.deleted = [];
    persist();
    renderStats();
    renderWordList();
    if (!currentWord) nextWord();
    showToast('已恢复 ' + count + ' 个单词');
  }

  function switchView(view) {
    currentView = view;
    dom.navBtns.forEach(function (btn) {
      btn.classList.toggle('is-active', btn.dataset.view === view);
    });
    dom.views.forEach(function (section) {
      section.classList.toggle('is-active', section.id === 'view-' + view);
    });
    if (view === 'list') {
      renderWordList();
    } else {
      renderStats();
    }
  }

  function audioSourceFor(word) {
    return 'audio/' + String(word || '').trim().toLowerCase().replace(/\s+/g, '_') + '.wav';
  }

  function prepareAudio(word) {
    if (!dom.wordAudio || !word) return;
    var src = audioSourceFor(word);
    if (dom.wordAudio.getAttribute('src') !== src) {
      dom.wordAudio.src = src;
      dom.wordAudio.load();
    }
  }

  function fallbackSpeak(word) {
    if (!('speechSynthesis' in window)) return;
    try {
      window.speechSynthesis.cancel();
      var utterance = new window.SpeechSynthesisUtterance(word);
      utterance.lang = 'en-US';
      utterance.rate = 0.9;
      window.speechSynthesis.speak(utterance);
    } catch (error) {
      // 浏览器不支持朗读时忽略
    }
  }

  function playWordAudio(word) {
    if (!dom.wordAudio || !word) return;
    prepareAudio(word);
    try {
      dom.wordAudio.pause();
      dom.wordAudio.currentTime = 0;
      var played = dom.wordAudio.play();
      if (played && typeof played.catch === 'function') {
        played.catch(function () {
          fallbackSpeak(word);
        });
      }
    } catch (error) {
      fallbackSpeak(word);
    }
  }

  function playCurrentAudio() {
    if (!currentWord) return;
    playWordAudio(currentWord.word);
  }

  function init() {
    if (!Engine) {
      dom.wordText.textContent = '数据加载失败';
      dom.revealBtn.hidden = true;
      dom.actionBtns.forEach(function (btn) { btn.disabled = true; });
      dom.speakBtn.disabled = true;
      return;
    }

    dom.navBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        switchView(btn.dataset.view);
      });
    });

    dom.actionBtns.forEach(function (btn) {
      btn.addEventListener('click', function () {
        handleAnswer(btn.dataset.answer);
      });
    });

    dom.revealBtn.addEventListener('click', revealCurrent);
    dom.speakBtn.addEventListener('click', playCurrentAudio);
    dom.searchInput.addEventListener('input', renderWordList);
    dom.restoreBtn.addEventListener('click', restoreDeletedWords);
    dom.deleteCancelBtn.addEventListener('click', closeDeleteModal);
    dom.deleteConfirmBtn.addEventListener('click', confirmDeleteWord);
    dom.deleteModal.addEventListener('click', function (event) {
      if (event.target === dom.deleteModal) closeDeleteModal();
    });

    dom.resetBtn.addEventListener('click', function () {
      if (!window.confirm('确定要清空所有复习进度吗？此操作不可恢复。')) return;
      progress = { states: {}, today: { date: dayKey(), count: 0 }, deleted: progress.deleted.slice() };
      persist();
      renderStats();
      if (currentView === 'list') {
        renderWordList();
      }
      nextWord();
      showToast('已重置复习进度');
    });

    if (dom.exportBtn) {
      dom.exportBtn.addEventListener('click', exportBackup);
    }
    if (dom.importBtn) {
      dom.importBtn.addEventListener('click', pickImportFile);
    }
    if (dom.importFile) {
      dom.importFile.addEventListener('change', function () {
        if (dom.importFile.files && dom.importFile.files[0]) {
          importBackup(dom.importFile.files[0]);
        }
      });
    }
    if (dom.appVersion) {
      dom.appVersion.textContent = APP_VERSION;
    }

    document.addEventListener('keydown', function (event) {
      if (!dom.deleteModal.hidden) {
        if (event.key === 'Escape') {
          event.preventDefault();
          closeDeleteModal();
        }
        return;
      }
      if (currentView !== 'review') return;
      var target = event.target;
      var tag = target && target.tagName ? target.tagName.toLowerCase() : '';
      if (tag === 'input' || tag === 'textarea' || (target && target.isContentEditable)) return;

      if (event.code === 'Space' || event.key === ' ') {
        if (target && target.closest && target.closest('button')) return;
        event.preventDefault();
        revealCurrent();
        return;
      }
      var answerKey = event.key.toLowerCase();
      if (answerKey === 'a') {
        event.preventDefault();
        handleAnswer('forgot');
      } else if (answerKey === 's') {
        event.preventDefault();
        handleAnswer('vague');
      } else if (answerKey === 'd') {
        event.preventDefault();
        handleAnswer('know');
      }
    });

    renderStats();
    if (words.length) {
      nextWord();
    } else {
      renderCard();
    }
    renderWordList();
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
