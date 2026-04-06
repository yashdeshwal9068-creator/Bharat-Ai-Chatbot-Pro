/**
 * api.js — Bharat AI v3.0
 * Handles all API communication: streaming SSE, multimodal (image),
 * file content injection, error handling, auto-title generation.
 */

const API = (() => {

  const ENDPOINTS = {
    groq:       'https://api.groq.com/openai/v1/chat/completions',
    openrouter: 'https://openrouter.ai/api/v1/chat/completions',
  };

  /* ─── Build request headers ──────────────────────────────── */
  function buildHeaders(provider, apiKey) {
    const h = {
      'Content-Type':  'application/json',
      'Authorization': `Bearer ${apiKey}`,
    };
    if (provider === 'openrouter') {
      h['HTTP-Referer'] = 'https://bharatai.app';
      h['X-Title']      = 'Bharat AI';
    }
    return h;
  }

  /* ─── Build request payload ──────────────────────────────── */
  function buildPayload(messages, config, stream = true) {
    return {
      model:       config.model,
      messages,
      temperature: config.temperature ?? 0.7,
      max_tokens:  config.maxTokens  ?? 4096,
      stream,
    };
  }

  /* ─── Inject system prompt ───────────────────────────────── */
  function withSystem(messages, systemPrompt) {
    if (!systemPrompt?.trim()) return messages;
    return [{ role: 'system', content: systemPrompt.trim() }, ...messages];
  }

  /* ─── Convert text history to API message format ─────────── */
  function prepareMessages(history, systemPrompt) {
    // history items: { role, content, imageBase64?, imageType?, fileText? }
    const msgs = history.map(msg => {
      // Multimodal message (image attached)
      if (msg.imageBase64 && msg.imageType) {
        const contentParts = [
          {
            type:      'image_url',
            image_url: {
              url: `data:${msg.imageType};base64,${msg.imageBase64}`,
            },
          },
        ];
        const textPart = msg.fileText
          ? `${msg.content}\n\n[Attached file content]\n${msg.fileText}`
          : msg.content;
        if (textPart) contentParts.push({ type: 'text', text: textPart });
        return { role: msg.role, content: contentParts };
      }

      // Text-only message (possibly with injected file content)
      let text = msg.content || '';
      if (msg.fileText) {
        text += `\n\n[Attached file: ${msg.fileName || 'document'}]\n\`\`\`\n${msg.fileText}\n\`\`\``;
      }
      return { role: msg.role, content: text };
    });

    return withSystem(msgs, systemPrompt);
  }

  /* ═══════════════════════════════════════════════════════════
     sendStream — primary streaming call
     history    : full conversation array from State
     config     : { provider, apiKey, model, temperature, maxTokens, systemPrompt }
     onChunk    : (deltaText) => void
     onDone     : (fullText) => void
     onError    : (Error)    => void
     signal     : AbortSignal (optional)
  ═══════════════════════════════════════════════════════════ */
  async function sendStream(history, config, onChunk, onDone, onError, signal) {
    const { provider = 'groq', apiKey, systemPrompt } = config;

    if (!apiKey) {
      onError(new Error('No API key found. Open ⚙ Settings and paste your key.'));
      return;
    }

    const endpoint = ENDPOINTS[provider] || ENDPOINTS.groq;
    const messages = prepareMessages(history, systemPrompt);
    const payload  = buildPayload(messages, config, true);
    const headers  = buildHeaders(provider, apiKey);

    let fullText = '';

    try {
      const response = await fetch(endpoint, {
        method:  'POST',
        headers,
        body:    JSON.stringify(payload),
        signal,
      });

      if (!response.ok) {
        let errMsg = `HTTP ${response.status}: ${response.statusText}`;
        try {
          const j = await response.json();
          errMsg = j?.error?.message || errMsg;
        } catch { /* ignore */ }
        throw new Error(errMsg);
      }

      const reader  = response.body.getReader();
      const decoder = new TextDecoder('utf-8');
      let   buffer  = '';

      while (true) {
        const { done, value } = await reader.read();
        if (done) break;

        buffer += decoder.decode(value, { stream: true });
        const lines = buffer.split('\n');
        buffer = lines.pop(); // keep incomplete line in buffer

        for (const line of lines) {
          const trimmed = line.trim();
          if (!trimmed.startsWith('data:')) continue;
          const data = trimmed.slice(5).trim();
          if (data === '[DONE]') { onDone(fullText); return; }

          try {
            const parsed = JSON.parse(data);
            const delta  = parsed?.choices?.[0]?.delta?.content;
            if (delta) { fullText += delta; onChunk(delta); }
          } catch { /* malformed chunk */ }
        }
      }

      onDone(fullText); // fallback if [DONE] never arrives

    } catch (err) {
      if (err.name === 'AbortError') {
        onDone(fullText); // partial result on user cancel
      } else {
        onError(err);
      }
    }
  }

  /* ═══════════════════════════════════════════════════════════
     sendOnce — non-streaming, for utility tasks (title gen, etc.)
  ═══════════════════════════════════════════════════════════ */
  async function sendOnce(messages, config) {
    const { provider = 'groq', apiKey } = config;
    const endpoint = ENDPOINTS[provider] || ENDPOINTS.groq;
    const headers  = buildHeaders(provider, apiKey);

    const res = await fetch(endpoint, {
      method:  'POST',
      headers,
      body:    JSON.stringify(buildPayload(messages, { ...config, maxTokens: 64 }, false)),
    });

    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const json = await res.json();
    return json?.choices?.[0]?.message?.content?.trim() || '';
  }

  /* ─── Auto-generate chat title ───────────────────────────── */
  async function generateTitle(firstUserMessage, config) {
    try {
      const messages = [
        {
          role:    'system',
          content: 'Generate a short chat title (max 5 words). Reply with ONLY the title, no punctuation at the end.',
        },
        {
          role:    'user',
          content: `Title this conversation: "${firstUserMessage.slice(0, 200)}"`,
        },
      ];
      return await sendOnce(messages, config);
    } catch {
      return firstUserMessage.slice(0, 40);
    }
  }

  /* ─── Read a File object as base64 ──────────────────────── */
  function fileToBase64(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload  = () => resolve(reader.result.split(',')[1]);
      reader.onerror = () => reject(new Error('File read failed'));
      reader.readAsDataURL(file);
    });
  }

  /* ─── Read a text file ───────────────────────────────────── */
  function fileToText(file) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload  = () => resolve(reader.result);
      reader.onerror = () => reject(new Error('File read failed'));
      reader.readAsText(file);
    });
  }

  return { sendStream, sendOnce, generateTitle, fileToBase64, fileToText };
})();
