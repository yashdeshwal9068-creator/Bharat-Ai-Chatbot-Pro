/**
 * script.js — Bharat AI v3.0
 * Main logic: chat management, LocalStorage, auto-model selection,
 * image/file upload, copy, regenerate, streaming UI.
 */

/* ══════════════════════════════════════════════════════════════
   STATE
══════════════════════════════════════════════════════════════ */
const State = {
  chats:        {},
  activeChatId: null,
  isStreaming:  false,
  abortCtrl:    null,

  // Staged attachments (cleared after send)
  attachments: [], // [{ type:'image'|'file', file:File, base64?:str, text?:str, preview?:str }]
};

/* ══════════════════════════════════════════════════════════════
   DOM REFS
══════════════════════════════════════════════════════════════ */
const $ = id => document.getElementById(id);
const Dom = {
  sidebar:          $('sidebar'),
  overlay:          $('overlay'),
  openSidebar:      $('openSidebar'),
  closeSidebar:     $('closeSidebar'),
  chatHistoryList:  $('chatHistoryList'),
  newChatBtn:       $('newChatBtn'),
  clearAllBtn:      $('clearAllBtn'),
  activeChatTitle:  $('activeChatTitle'),
  chatWindow:       $('chatWindow'),
  welcomeScreen:    $('welcomeScreen'),
  messagesContainer:$('messagesContainer'),
  userInput:        $('userInput'),
  sendBtn:          $('sendBtn'),
  suggestionChips:  $('suggestionChips'),
  charCount:        $('charCount'),

  // Auto-model UI
  autoBadge:        $('autoBadge'),
  autoBadgeLabel:   $('autoBadgeLabel'),
  modelInfoBar:     $('modelInfoBar'),
  modelInfoIcon:    $('modelInfoIcon'),
  modelInfoText:    $('modelInfoText'),
  modelInfoClose:   $('modelInfoClose'),

  // Attachments
  uploadImageBtn:   $('uploadImageBtn'),
  uploadFileBtn:    $('uploadFileBtn'),
  imageFileInput:   $('imageFileInput'),
  textFileInput:    $('textFileInput'),
  attachmentBar:    $('attachmentBar'),
  attachmentList:   $('attachmentList'),
  clearAttachments: $('clearAttachments'),

  // Settings
  settingsModal:    $('settingsModal'),
  openSettings:     $('openSettings'),
  openSettingsTopbar: $('openSettingsTopbar'),
  closeSettings:    $('closeSettings'),
  saveSettings:     $('saveSettings'),
  resetSettings:    $('resetSettings'),
  providerSelect:   $('providerSelect'),
  apiKeyInput:      $('apiKeyInput'),
  toggleKeyVis:     $('toggleKeyVisibility'),
  autoModelToggle:  $('autoModelToggle'),
  manualModelSection: $('manualModelSection'),
  modelSelect:      $('modelSelect'),
  tempSlider:       $('temperatureSlider'),
  tempValue:        $('tempValue'),
  systemPromptInput:$('systemPromptInput'),
  presetChips:      $('presetChips'),

  // Lightbox
  lightbox:         $('lightbox'),
  lightboxBg:       $('lightboxBg'),
  lightboxImg:      $('lightboxImg'),
};

/* ══════════════════════════════════════════════════════════════
   LOCAL STORAGE
══════════════════════════════════════════════════════════════ */
const LS = { CHATS: 'bharatai_chats_v3', SETTINGS: 'bharatai_settings_v3' };

function saveChats()  { localStorage.setItem(LS.CHATS,    JSON.stringify(State.chats)); }
function loadChats()  {
  try { State.chats = JSON.parse(localStorage.getItem(LS.CHATS) || '{}'); }
  catch { State.chats = {}; }
}
function saveSettings(s) { localStorage.setItem(LS.SETTINGS, JSON.stringify(s)); }
function loadSettings()  {
  try { return JSON.parse(localStorage.getItem(LS.SETTINGS) || '{}'); }
  catch { return {}; }
}

/* ══════════════════════════════════════════════════════════════
   SETTINGS HELPERS
══════════════════════════════════════════════════════════════ */
function getActiveConfig(overrideModel) {
  const s        = loadSettings();
  const provider = s.provider || 'groq';
  const models   = CONFIG.MODELS[provider] || CONFIG.MODELS.groq;
  const model    = overrideModel || s.model || models[0]?.id || '';
  return {
    provider,
    apiKey:       s.apiKey       || '',
    model,
    temperature:  s.temperature  !== undefined ? s.temperature : 0.7,
    systemPrompt: s.systemPrompt || CONFIG.DEFAULT_SYSTEM_PROMPT,
    maxTokens:    CONFIG.MAX_TOKENS,
    autoModel:    s.autoModel    !== undefined ? s.autoModel   : true,
  };
}

function applySettingsToUI() {
  const s = loadSettings();
  Dom.providerSelect.value     = s.provider    || 'groq';
  Dom.apiKeyInput.value        = s.apiKey      || '';
  Dom.tempSlider.value         = s.temperature !== undefined ? s.temperature : 0.7;
  Dom.tempValue.textContent    = Dom.tempSlider.value;
  Dom.systemPromptInput.value  = s.systemPrompt || CONFIG.DEFAULT_SYSTEM_PROMPT;
  Dom.autoModelToggle.checked  = s.autoModel !== false;
  updateManualModelVisibility();
  populateModelSelect(Dom.providerSelect.value, s.model);
  updateAutoBadge();
}

function populateModelSelect(provider, selectedModel) {
  const models = CONFIG.MODELS[provider] || CONFIG.MODELS.groq;
  let lastCat  = '';
  let html     = '';
  for (const m of models) {
    if (m.category !== lastCat) {
      if (lastCat) html += '</optgroup>';
      html    += `<optgroup label="${m.category}">`;
      lastCat  = m.category;
    }
    html += `<option value="${m.id}" ${m.id === selectedModel ? 'selected' : ''}>${m.label}</option>`;
  }
  if (lastCat) html += '</optgroup>';
  Dom.modelSelect.innerHTML = html;
}

function updateManualModelVisibility() {
  const auto = Dom.autoModelToggle.checked;
  Dom.manualModelSection.style.display = auto ? 'none' : 'block';
}

function updateAutoBadge() {
  const s = loadSettings();
  const isAuto = s.autoModel !== false;
  if (isAuto) {
    Dom.autoBadge.classList.remove('manual');
    Dom.autoBadgeLabel.textContent = 'Auto';
  } else {
    Dom.autoBadge.classList.add('manual');
    const provider = s.provider || 'groq';
    const models   = CONFIG.MODELS[provider] || CONFIG.MODELS.groq;
    const found    = models.find(m => m.id === s.model);
    Dom.autoBadgeLabel.textContent = found ? found.label.replace(/ 👁| 🧠| ⚡/g,'') : 'Manual';
  }
}

function populatePresetChips() {
  Dom.presetChips.innerHTML = CONFIG.SYSTEM_PRESETS.map(p =>
    `<button class="preset-chip" data-prompt="${encodeURIComponent(p.prompt)}">${p.name}</button>`
  ).join('');
  Dom.presetChips.querySelectorAll('.preset-chip').forEach(btn => {
    btn.addEventListener('click', () => {
      Dom.systemPromptInput.value = decodeURIComponent(btn.dataset.prompt);
      Dom.presetChips.querySelectorAll('.preset-chip').forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
    });
  });
}

/* ══════════════════════════════════════════════════════════════
   CHAT MANAGEMENT
══════════════════════════════════════════════════════════════ */
function createChat() {
  const id = 'chat_' + Date.now();
  State.chats[id] = { id, title:'New Chat', messages:[], createdAt:Date.now() };
  saveChats();
  return id;
}

function switchChat(id) {
  State.activeChatId = id;
  renderHistoryList();
  renderMessages();
  Dom.activeChatTitle.textContent = State.chats[id]?.title || 'New Chat';
  closeSidebar();
}

function deleteChat(id, e) {
  e && e.stopPropagation();
  delete State.chats[id];
  saveChats();
  if (State.activeChatId === id) {
    const ids = Object.keys(State.chats);
    switchChat(ids.length ? ids[ids.length - 1] : createChat());
  } else {
    renderHistoryList();
  }
}

function clearAllChats() {
  if (!confirm('Delete all conversations? This cannot be undone.')) return;
  State.chats = {};
  saveChats();
  switchChat(createChat());
  showToast('All chats cleared.', 'success');
}

/* ══════════════════════════════════════════════════════════════
   RENDER: HISTORY
══════════════════════════════════════════════════════════════ */
function renderHistoryList() {
  const ids = Object.keys(State.chats).sort((a, b) =>
    (State.chats[b].createdAt || 0) - (State.chats[a].createdAt || 0)
  );
  if (!ids.length) {
    Dom.chatHistoryList.innerHTML = '<li class="empty-history">No conversations yet.</li>';
    return;
  }
  Dom.chatHistoryList.innerHTML = ids.map(id => {
    const chat   = State.chats[id];
    const active = id === State.activeChatId ? ' active' : '';
    return `<li class="history-item${active}" data-id="${id}">
      <span class="history-item-title">${escHtml(chat.title || 'New Chat')}</span>
      <button class="history-item-delete" data-delete="${id}">✕</button>
    </li>`;
  }).join('');

  Dom.chatHistoryList.querySelectorAll('.history-item').forEach(el =>
    el.addEventListener('click', () => switchChat(el.dataset.id))
  );
  Dom.chatHistoryList.querySelectorAll('.history-item-delete').forEach(btn =>
    btn.addEventListener('click', e => deleteChat(btn.dataset.delete, e))
  );
}

/* ══════════════════════════════════════════════════════════════
   RENDER: MESSAGES
══════════════════════════════════════════════════════════════ */
function renderMessages() {
  const chat = State.chats[State.activeChatId];
  if (!chat) return;
  Dom.messagesContainer.innerHTML = '';
  if (!chat.messages.length) {
    Dom.welcomeScreen.style.display   = 'flex';
    Dom.messagesContainer.style.display = 'none';
  } else {
    Dom.welcomeScreen.style.display   = 'none';
    Dom.messagesContainer.style.display = 'flex';
    chat.messages.forEach(msg => appendMessage(msg, false));
  }
  scrollToBottom();
}

/**
 * appendMessage — renders a full message row into the DOM.
 * msg: { role, content, imageBase64?, imageType?, fileText?, fileName?, modelLabel? }
 */
function appendMessage(msg, animate = true) {
  Dom.welcomeScreen.style.display    = 'none';
  Dom.messagesContainer.style.display = 'flex';

  const row = document.createElement('div');
  row.className = `message-row ${msg.role}`;
  if (!animate) row.style.animation = 'none';

  const now     = new Date().toLocaleTimeString([], { hour:'2-digit', minute:'2-digit' });
  const isUser  = msg.role === 'user';
  const avatarLabel = isUser ? 'U' : '⬡';

  // Build bubble content
  let bubbleInner = '';

  // Image preview (user messages with image)
  if (msg.imageBase64 && msg.imageType) {
    bubbleInner += `<img class="bubble-image" src="data:${msg.imageType};base64,${msg.imageBase64}" alt="Uploaded image" />`;
  }

  // File chip
  if (msg.fileText && msg.fileName) {
    const icon = fileIcon(msg.fileName);
    bubbleInner += `<div class="bubble-file-chip">${icon} ${escHtml(msg.fileName)}</div>`;
  }

  // Text content
  if (msg.content) {
    bubbleInner += isUser
      ? `<span style="white-space:pre-wrap;">${escHtml(msg.content)}</span>`
      : formatMarkdown(msg.content);
  }

  // Meta + actions
  const modelTag = msg.modelLabel && !isUser
    ? `<span style="color:var(--accent2);font-size:.6rem;">${escHtml(msg.modelLabel)}</span>` : '';

  const actions = !isUser ? `
    <div class="bubble-actions">
      <button class="bubble-action-btn copy-btn" title="Copy">📋 Copy</button>
      <button class="bubble-action-btn regen-btn" title="Regenerate">↺ Redo</button>
    </div>` : '';

  row.innerHTML = `
    <div class="avatar ${isUser ? 'user-avatar' : 'ai-avatar'}">${avatarLabel}</div>
    <div class="bubble-wrap">
      <div class="bubble ${msg.role}">${bubbleInner}</div>
      <div class="bubble-meta">
        ${now} ${modelTag}
        ${actions}
      </div>
    </div>`;

  // Wire up action buttons
  const copyBtn  = row.querySelector('.copy-btn');
  const regenBtn = row.querySelector('.regen-btn');
  if (copyBtn)  copyBtn.addEventListener('click',  () => copyMessage(msg.content));
  if (regenBtn) regenBtn.addEventListener('click', () => regenerateLastResponse());

  // Image lightbox
  const img = row.querySelector('.bubble-image');
  if (img) img.addEventListener('click', () => openLightbox(img.src));

  Dom.messagesContainer.appendChild(row);
  if (animate) scrollToBottom();
  return row;
}

/* Typing indicator → streaming bubble upgrade */
function showTypingIndicator() {
  Dom.welcomeScreen.style.display    = 'none';
  Dom.messagesContainer.style.display = 'flex';

  const row = document.createElement('div');
  row.id    = 'typingRow';
  row.className = 'message-row assistant';
  row.innerHTML = `
    <div class="avatar ai-avatar">⬡</div>
    <div class="bubble-wrap">
      <div class="bubble assistant typing-indicator">
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
        <div class="typing-dot"></div>
      </div>
    </div>`;
  Dom.messagesContainer.appendChild(row);
  scrollToBottom();
  return row;
}

function upgradeToStreamBubble(row) {
  row.innerHTML = `
    <div class="avatar ai-avatar">⬡</div>
    <div class="bubble-wrap">
      <div class="bubble assistant cursor-blink" id="streamBubble"></div>
    </div>`;
  return $('streamBubble');
}

/* ══════════════════════════════════════════════════════════════
   FILE / IMAGE UPLOAD
══════════════════════════════════════════════════════════════ */
function handleImageFile(file) {
  const maxBytes = CONFIG.MAX_IMAGE_MB * 1024 * 1024;
  if (!CONFIG.SUPPORTED_TYPES.image.includes(file.type)) {
    showToast('Unsupported image type.', 'error'); return;
  }
  if (file.size > maxBytes) {
    showToast(`Image too large (max ${CONFIG.MAX_IMAGE_MB}MB).`, 'error'); return;
  }

  API.fileToBase64(file).then(b64 => {
    const preview = URL.createObjectURL(file);
    State.attachments.push({ type:'image', file, base64:b64, mimeType:file.type, preview });
    renderAttachmentBar();
  }).catch(() => showToast('Failed to read image.', 'error'));
}

function handleTextFile(file) {
  const maxBytes = CONFIG.MAX_FILE_MB * 1024 * 1024;
  if (file.size > maxBytes) {
    showToast(`File too large (max ${CONFIG.MAX_FILE_MB}MB).`, 'error'); return;
  }
  API.fileToText(file).then(text => {
    State.attachments.push({ type:'file', file, text, name:file.name });
    renderAttachmentBar();
  }).catch(() => showToast('Failed to read file.', 'error'));
}

function renderAttachmentBar() {
  if (!State.attachments.length) {
    Dom.attachmentBar.style.display = 'none';
    return;
  }
  Dom.attachmentBar.style.display = 'flex';
  Dom.attachmentList.innerHTML = State.attachments.map((a, i) => {
    if (a.type === 'image') {
      return `<div class="attachment-chip" data-idx="${i}">
        <img class="attachment-chip-thumb" src="${a.preview}" alt="" />
        <span class="attachment-chip-name">${escHtml(a.file.name)}</span>
        <button class="attachment-chip-remove" data-idx="${i}">✕</button>
      </div>`;
    } else {
      return `<div class="attachment-chip" data-idx="${i}">
        <span class="attachment-chip-icon">${fileIcon(a.name)}</span>
        <span class="attachment-chip-name">${escHtml(a.name)}</span>
        <button class="attachment-chip-remove" data-idx="${i}">✕</button>
      </div>`;
    }
  }).join('');

  Dom.attachmentList.querySelectorAll('.attachment-chip-remove').forEach(btn => {
    btn.addEventListener('click', e => {
      e.stopPropagation();
      State.attachments.splice(parseInt(btn.dataset.idx), 1);
      renderAttachmentBar();
    });
  });
}

function clearAllAttachments() {
  State.attachments.forEach(a => { if (a.preview) URL.revokeObjectURL(a.preview); });
  State.attachments = [];
  Dom.attachmentBar.style.display = 'none';
}

/* ══════════════════════════════════════════════════════════════
   SEND MESSAGE
══════════════════════════════════════════════════════════════ */
async function sendMessage(rawText) {
  const text = rawText.trim();
  if (!text && !State.attachments.length) return;
  if (State.isStreaming) return;

  const chat = State.chats[State.activeChatId];
  if (!chat) return;

  // Snapshot and clear attachments
  const attachSnap = [...State.attachments];
  clearAllAttachments();
  Dom.userInput.value = '';
  autoResizeInput();

  // Determine which model to use
  const baseCfg     = getActiveConfig();
  const hasAttach   = attachSnap.length > 0;
  let   finalModel  = baseCfg.model;
  let   selectedRule= null;

  if (baseCfg.autoModel) {
    const { model, rule } = smartSelectModel(text, hasAttach, baseCfg.provider);
    finalModel   = model.id;
    selectedRule = rule;
    showModelInfoBar(rule, model);
  }

  const config = { ...baseCfg, model: finalModel };

  // Build the user message object
  const imageAttach = attachSnap.find(a => a.type === 'image');
  const fileAttach  = attachSnap.find(a => a.type === 'file');

  const userMsg = {
    role:        'user',
    content:     text,
    ...(imageAttach ? { imageBase64: imageAttach.base64, imageType: imageAttach.mimeType } : {}),
    ...(fileAttach  ? { fileText: fileAttach.text, fileName: fileAttach.name } : {}),
  };

  // Push & save
  chat.messages.push(userMsg);
  saveChats();
  appendMessage(userMsg);

  if (chat.messages.length === 1) {
    Dom.activeChatTitle.textContent = text.slice(0,38) || attachSnap[0]?.file?.name || 'New Chat';
  }

  // Start streaming
  State.isStreaming = true;
  State.abortCtrl   = new AbortController();
  setSendBtnStop();

  let typingRow    = showTypingIndicator();
  let streamBubble = null;
  let fullResponse = '';

  await API.sendStream(
    chat.messages,
    config,
    // onChunk
    (chunk) => {
      if (!streamBubble) streamBubble = upgradeToStreamBubble(typingRow);
      fullResponse += chunk;
      streamBubble.innerHTML = formatMarkdown(fullResponse);
      scrollToBottom();
    },
    // onDone
    async (fullText) => {
      fullResponse = fullText;

      // Find model label
      const models     = CONFIG.MODELS[config.provider] || CONFIG.MODELS.groq;
      const modelObj   = models.find(m => m.id === config.model);
      const modelLabel = modelObj?.label || config.model;

      const assistantMsg = {
        role:       'assistant',
        content:    fullResponse,
        modelLabel,
      };

      if (typingRow?.parentNode) typingRow.remove();
      appendMessage(assistantMsg);

      chat.messages.push(assistantMsg);

      // Auto-generate title after first exchange
      if (chat.messages.length === 2) {
        const titleText = text || (fileAttach?.name) || 'Attachment';
        const title = await API.generateTitle(titleText, config);
        if (title) {
          chat.title = title;
          Dom.activeChatTitle.textContent = title;
          renderHistoryList();
        }
      }

      saveChats();
      resetSendBtn();
    },
    // onError
    (err) => {
      if (typingRow?.parentNode) typingRow.remove();
      const errRow = document.createElement('div');
      errRow.className = 'message-row assistant';
      errRow.innerHTML = `
        <div class="avatar ai-avatar">⬡</div>
        <div class="bubble-wrap">
          <div class="error-msg">⚠ ${escHtml(err.message)}</div>
        </div>`;
      Dom.messagesContainer.appendChild(errRow);
      scrollToBottom();
      showToast(err.message, 'error');
      resetSendBtn();
    },
    State.abortCtrl.signal
  );
}

/* ══════════════════════════════════════════════════════════════
   SEND BUTTON STATES
══════════════════════════════════════════════════════════════ */
const SEND_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round" stroke-linejoin="round"><line x1="22" y1="2" x2="11" y2="13"/><polygon points="22 2 15 22 11 13 2 9 22 2"/></svg>`;
const STOP_ICON = `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.5" stroke-linecap="round"><rect x="6" y="6" width="12" height="12" rx="2"/></svg>`;

function setSendBtnStop() {
  Dom.sendBtn.innerHTML = STOP_ICON;
  Dom.sendBtn.classList.add('stop-mode');
  Dom.sendBtn.title = 'Stop generation';
  Dom.sendBtn.onclick = () => State.abortCtrl?.abort();
}
function resetSendBtn() {
  State.isStreaming = false;
  State.abortCtrl   = null;
  Dom.sendBtn.innerHTML = SEND_ICON;
  Dom.sendBtn.classList.remove('stop-mode');
  Dom.sendBtn.title   = 'Send';
  Dom.sendBtn.onclick = null;
}

/* ══════════════════════════════════════════════════════════════
   EXTRA FEATURES
══════════════════════════════════════════════════════════════ */
function copyMessage(text) {
  navigator.clipboard.writeText(text || '').then(() => showToast('Copied!', 'success'));
}

function regenerateLastResponse() {
  if (State.isStreaming) return;
  const chat = State.chats[State.activeChatId];
  if (!chat || chat.messages.length < 2) return;

  // Remove the last assistant message
  if (chat.messages[chat.messages.length - 1].role === 'assistant') {
    chat.messages.pop();
    saveChats();
  }

  // Re-render messages (removes the old last bubble)
  renderMessages();

  // Re-send
  const lastUser = chat.messages[chat.messages.length - 1];
  if (!lastUser || lastUser.role !== 'user') return;

  // Push back user content into attachments for re-send
  const reuseMsg = { ...lastUser };
  chat.messages.pop(); // will be re-added in sendMessage
  saveChats();
  renderMessages();

  // Temporarily restore attachments
  if (reuseMsg.imageBase64) {
    State.attachments.push({
      type: 'image',
      file: { name: 'image' },
      base64: reuseMsg.imageBase64,
      mimeType: reuseMsg.imageType,
    });
  }
  if (reuseMsg.fileText) {
    State.attachments.push({
      type: 'file', file: { name: reuseMsg.fileName }, text: reuseMsg.fileText, name: reuseMsg.fileName,
    });
  }
  sendMessage(reuseMsg.content || '');
}

/* ══════════════════════════════════════════════════════════════
   AUTO-MODEL INFO BAR
══════════════════════════════════════════════════════════════ */
function showModelInfoBar(rule, model) {
  Dom.modelInfoIcon.textContent = rule.label.split(' ')[0];
  Dom.modelInfoText.textContent = `${rule.label} mode · ${model.label} · ${rule.description}`;
  Dom.modelInfoBar.style.display = 'flex';
}

/* ══════════════════════════════════════════════════════════════
   SIDEBAR & MODALS
══════════════════════════════════════════════════════════════ */
function openSidebar()  { Dom.sidebar.classList.add('open'); Dom.overlay.classList.add('visible'); }
function closeSidebar() { Dom.sidebar.classList.remove('open'); Dom.overlay.classList.remove('visible'); }

function openSettingsModal() {
  applySettingsToUI();
  Dom.settingsModal.classList.add('open');
  closeSidebar();
}
function closeSettingsModal() { Dom.settingsModal.classList.remove('open'); }

/* ══════════════════════════════════════════════════════════════
   LIGHTBOX
══════════════════════════════════════════════════════════════ */
function openLightbox(src) {
  Dom.lightboxImg.src          = src;
  Dom.lightbox.style.display   = 'flex';
}
function closeLightbox() { Dom.lightbox.style.display = 'none'; Dom.lightboxImg.src = ''; }

/* ══════════════════════════════════════════════════════════════
   UTILITY
══════════════════════════════════════════════════════════════ */
function scrollToBottom() {
  requestAnimationFrame(() => { Dom.chatWindow.scrollTop = Dom.chatWindow.scrollHeight; });
}

function autoResizeInput() {
  Dom.userInput.style.height = 'auto';
  Dom.userInput.style.height = Math.min(Dom.userInput.scrollHeight, 160) + 'px';
  Dom.charCount.textContent  = Dom.userInput.value.length;
}

function escHtml(str) {
  return String(str)
    .replace(/&/g,'&amp;').replace(/</g,'&lt;')
    .replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function fileIcon(name = '') {
  const ext = name.split('.').pop().toLowerCase();
  const map  = {
    py:'🐍', js:'🟨', ts:'🔷', html:'🌐', css:'🎨',
    json:'{ }', md:'📝', csv:'📊', txt:'📄',
    sh:'⬛', java:'☕', cpp:'⚙', c:'⚙', rs:'🦀', go:'🔵',
  };
  return map[ext] || '📄';
}

/**
 * formatMarkdown — lightweight MD→HTML renderer.
 * For a richer experience, swap with marked.js from a CDN.
 */
function formatMarkdown(text) {
  let h = escHtml(text);

  // Fenced code blocks
  h = h.replace(/```(\w*)\n?([\s\S]*?)```/g, (_,lang,code) =>
    `<pre><code class="lang-${lang||'text'}">${code.trim()}</code></pre>`
  );

  // Inline code
  h = h.replace(/`([^`\n]+)`/g, '<code>$1</code>');

  // Bold italic
  h = h.replace(/\*\*\*(.+?)\*\*\*/g, '<strong><em>$1</em></strong>');
  h = h.replace(/\*\*(.+?)\*\*/g,      '<strong>$1</strong>');
  h = h.replace(/\*(.+?)\*/g,          '<em>$1</em>');
  h = h.replace(/__(.+?)__/g,          '<strong>$1</strong>');
  h = h.replace(/_(.+?)_/g,            '<em>$1</em>');

  // Blockquote
  h = h.replace(/^&gt; (.+)$/gm, '<blockquote>$1</blockquote>');

  // Headings
  h = h.replace(/^### (.+)$/gm, '<h3>$1</h3>');
  h = h.replace(/^## (.+)$/gm,  '<h2>$1</h2>');
  h = h.replace(/^# (.+)$/gm,   '<h1>$1</h1>');

  // HR
  h = h.replace(/^---$/gm, '<hr>');

  // Unordered list items
  h = h.replace(/^\s*[-*+] (.+)$/gm, '<li>$1</li>');
  h = h.replace(/(<li>[\s\S]+?<\/li>)/g, m => `<ul>${m}</ul>`);

  // Ordered list
  h = h.replace(/^\s*\d+\. (.+)$/gm, '<li>$1</li>');

  // Paragraphs
  h = h.split(/\n{2,}/).map(block => {
    const trimmed = block.trim();
    if (!trimmed) return '';
    if (/^<(h[123]|ul|ol|li|pre|blockquote|hr)/.test(trimmed)) return trimmed;
    return `<p>${trimmed.replace(/\n/g,'<br>')}</p>`;
  }).join('');

  return h;
}

function showToast(message, type = '') {
  let t = document.querySelector('.toast');
  if (!t) { t = document.createElement('div'); t.className = 'toast'; document.body.appendChild(t); }
  t.textContent = message;
  t.className   = `toast ${type}`;
  requestAnimationFrame(() => {
    t.classList.add('show');
    setTimeout(() => t.classList.remove('show'), 3200);
  });
}

/* ══════════════════════════════════════════════════════════════
   EVENT LISTENERS
══════════════════════════════════════════════════════════════ */
function initEvents() {
  // Sidebar
  Dom.openSidebar .addEventListener('click', openSidebar);
  Dom.closeSidebar.addEventListener('click', closeSidebar);
  Dom.overlay     .addEventListener('click', closeSidebar);
  Dom.newChatBtn  .addEventListener('click', () => switchChat(createChat()));
  Dom.clearAllBtn .addEventListener('click', clearAllChats);

  // Settings
  Dom.openSettings      .addEventListener('click', openSettingsModal);
  Dom.openSettingsTopbar.addEventListener('click', openSettingsModal);
  Dom.closeSettings     .addEventListener('click', closeSettingsModal);
  Dom.settingsModal.addEventListener('click', e => { if (e.target===Dom.settingsModal) closeSettingsModal(); });

  Dom.providerSelect.addEventListener('change', () => {
    populateModelSelect(Dom.providerSelect.value);
  });
  Dom.tempSlider.addEventListener('input', () => {
    Dom.tempValue.textContent = Dom.tempSlider.value;
  });
  Dom.toggleKeyVis.addEventListener('click', () => {
    Dom.apiKeyInput.type = Dom.apiKeyInput.type === 'password' ? 'text' : 'password';
  });
  Dom.autoModelToggle.addEventListener('change', updateManualModelVisibility);

  Dom.saveSettings.addEventListener('click', () => {
    saveSettings({
      provider:     Dom.providerSelect.value,
      apiKey:       Dom.apiKeyInput.value.trim(),
      model:        Dom.modelSelect.value,
      temperature:  parseFloat(Dom.tempSlider.value),
      systemPrompt: Dom.systemPromptInput.value,
      autoModel:    Dom.autoModelToggle.checked,
    });
    updateAutoBadge();
    closeSettingsModal();
    showToast('Settings saved ✓', 'success');
  });
  Dom.resetSettings.addEventListener('click', () => {
    if (!confirm('Reset settings to defaults?')) return;
    localStorage.removeItem(LS.SETTINGS);
    applySettingsToUI();
    updateAutoBadge();
    showToast('Settings reset.', '');
  });

  // Input
  Dom.sendBtn.addEventListener('click', () => sendMessage(Dom.userInput.value));
  Dom.userInput.addEventListener('keydown', e => {
    if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); sendMessage(Dom.userInput.value); }
  });
  Dom.userInput.addEventListener('input', autoResizeInput);

  // Suggestion chips
  Dom.suggestionChips.addEventListener('click', e => {
    if (e.target.classList.contains('chip')) {
      const text = e.target.textContent.replace(/^.{2} /, ''); // strip emoji prefix
      Dom.userInput.value = text;
      autoResizeInput();
      sendMessage(text);
    }
  });

  // Image upload
  Dom.uploadImageBtn.addEventListener('click', () => Dom.imageFileInput.click());
  Dom.imageFileInput.addEventListener('change', () => {
    [...Dom.imageFileInput.files].forEach(handleImageFile);
    Dom.imageFileInput.value = '';
  });

  // File upload
  Dom.uploadFileBtn.addEventListener('click', () => Dom.textFileInput.click());
  Dom.textFileInput.addEventListener('change', () => {
    [...Dom.textFileInput.files].forEach(handleTextFile);
    Dom.textFileInput.value = '';
  });

  // Clear attachments
  Dom.clearAttachments.addEventListener('click', clearAllAttachments);

  // Model info bar close
  Dom.modelInfoClose.addEventListener('click', () => {
    Dom.modelInfoBar.style.display = 'none';
  });

  // Lightbox close
  Dom.lightboxBg.addEventListener('click', closeLightbox);
  document.addEventListener('keydown', e => { if (e.key === 'Escape') closeLightbox(); });

  // Paste image from clipboard
  Dom.userInput.addEventListener('paste', e => {
    const items = e.clipboardData?.items;
    if (!items) return;
    for (const item of items) {
      if (item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) handleImageFile(file);
      }
    }
  });

  // Drag-and-drop onto chat window
  Dom.chatWindow.addEventListener('dragover', e => { e.preventDefault(); Dom.chatWindow.style.outline = '2px dashed var(--accent)'; });
  Dom.chatWindow.addEventListener('dragleave', () => { Dom.chatWindow.style.outline = ''; });
  Dom.chatWindow.addEventListener('drop', e => {
    e.preventDefault();
    Dom.chatWindow.style.outline = '';
    const files = [...(e.dataTransfer?.files || [])];
    files.forEach(f => {
      if (CONFIG.SUPPORTED_TYPES.image.includes(f.type)) handleImageFile(f);
      else handleTextFile(f);
    });
  });
}

/* ══════════════════════════════════════════════════════════════
   INIT
══════════════════════════════════════════════════════════════ */
function init() {
  loadChats();
  populatePresetChips();

  const ids = Object.keys(State.chats);
  if (ids.length) {
    const latest = ids.sort((a,b)=>(State.chats[b].createdAt||0)-(State.chats[a].createdAt||0))[0];
    State.activeChatId = latest;
  } else {
    State.activeChatId = createChat();
  }

  renderHistoryList();
  renderMessages();
  Dom.activeChatTitle.textContent = State.chats[State.activeChatId]?.title || 'New Chat';
  updateAutoBadge();
  initEvents();

  // Prompt for API key if missing
  const cfg = getActiveConfig();
  if (!cfg.apiKey) {
    setTimeout(() => showToast('Open ⚙ Settings to add your API key.', ''), 900);
  }
}

document.addEventListener('DOMContentLoaded', init);
