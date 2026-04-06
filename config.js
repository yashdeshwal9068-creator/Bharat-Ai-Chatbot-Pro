/**
 * config.js — Bharat AI v3.0
 * Models, smart auto-selection rules, system presets, file type support.
 */

const CONFIG = Object.freeze({

  MAX_TOKENS:          4096,
  DEFAULT_TEMPERATURE: 0.7,

  DEFAULT_SYSTEM_PROMPT:
    'You are Bharat AI, a brilliant and versatile assistant. ' +
    'Be precise, helpful, and concise unless asked to elaborate. ' +
    'Use Markdown for code, lists, and structure when it aids clarity. ' +
    'When analyzing images or files, describe what you observe before answering.',

  /* ─────────────────────────────────────────────────────────────
     MODELS per provider
     Capability flags:
       vision  → accepts image input
       files   → strong at text/document summarisation
       reason  → extended chain-of-thought / maths
       code    → strong at programming tasks
       fast    → lowest latency
  ───────────────────────────────────────────────────────────── */
  MODELS: {
    groq: [
      {
        id:       'meta-llama/llama-4-scout-17b-16e-instruct',
        label:    'Llama 4 Scout 👁',
        vision:   true, files: true, code: true, fast: true,
        category: 'Multimodal',
      },
      {
        id:       'meta-llama/llama-4-maverick-17b-128e-instruct',
        label:    'Llama 4 Maverick 👁',
        vision:   true, files: true, code: true,
        category: 'Multimodal',
      },
      {
        id:       'llama-3.3-70b-versatile',
        label:    'Llama 3.3 70B',
        code:     true, files: true,
        category: 'General',
      },
      {
        id:       'deepseek-r1-distill-llama-70b',
        label:    'DeepSeek R1 🧠',
        reason:   true, code: true,
        category: 'Reasoning',
      },
      {
        id:       'qwen-qwq-32b',
        label:    'Qwen QwQ 32B 🧠',
        reason:   true, code: true,
        category: 'Reasoning',
      },
      {
        id:       'mixtral-8x7b-32768',
        label:    'Mixtral 8x7B',
        code:     true, files: true,
        category: 'General',
      },
      {
        id:       'llama-3.1-8b-instant',
        label:    'Llama 3.1 8B ⚡',
        fast:     true,
        category: 'Fast',
      },
      {
        id:       'gemma2-9b-it',
        label:    'Gemma 2 9B ⚡',
        fast:     true,
        category: 'Fast',
      },
    ],
    openrouter: [
      {
        id:       'meta-llama/llama-4-scout:free',
        label:    'Llama 4 Scout (Free) 👁',
        vision:   true, files: true, code: true, fast: true,
        category: 'Multimodal',
      },
      {
        id:       'google/gemini-2.0-flash-exp:free',
        label:    'Gemini 2.0 Flash (Free) 👁',
        vision:   true, files: true, code: true, fast: true,
        category: 'Multimodal',
      },
      {
        id:       'qwen/qwen2.5-vl-72b-instruct:free',
        label:    'Qwen 2.5 VL 72B (Free) 👁',
        vision:   true, files: true,
        category: 'Multimodal',
      },
      {
        id:       'deepseek/deepseek-r1:free',
        label:    'DeepSeek R1 (Free) 🧠',
        reason:   true, code: true,
        category: 'Reasoning',
      },
      {
        id:       'qwen/qwq-32b:free',
        label:    'Qwen QwQ 32B (Free) 🧠',
        reason:   true, code: true,
        category: 'Reasoning',
      },
      {
        id:       'meta-llama/llama-3.3-70b-instruct:free',
        label:    'Llama 3.3 70B (Free)',
        code:     true, files: true,
        category: 'General',
      },
      {
        id:       'google/gemma-3-27b-it:free',
        label:    'Gemma 3 27B (Free)',
        category: 'General',
      },
      {
        id:       'mistralai/mistral-7b-instruct:free',
        label:    'Mistral 7B (Free) ⚡',
        fast:     true,
        category: 'Fast',
      },
      {
        id:       'openai/gpt-4o-mini',
        label:    'GPT-4o Mini 👁',
        vision:   true, code: true, fast: true,
        category: 'General',
      },
      {
        id:       'anthropic/claude-3-haiku',
        label:    'Claude 3 Haiku',
        fast:     true, files: true,
        category: 'General',
      },
    ],
  },

  /* ─────────────────────────────────────────────────────────────
     AUTO-SELECTION RULES  (evaluated top-to-bottom; first match wins)
  ───────────────────────────────────────────────────────────── */
  AUTO_RULES: [
    {
      id:                  'vision',
      label:               '👁 Vision',
      description:         'Image or file attached',
      prefer:              'vision',
      triggerOnAttachment: true,
    },
    {
      id:          'reasoning',
      label:       '🧠 Reasoning',
      description: 'Maths / logic / deep analysis',
      prefer:      'reason',
      keywords: [
        'solve','proof','prove','theorem','calculus','integral','derivative',
        'equation','algebra','geometry','statistics','probability','logic',
        'reasoning','step by step','explain why','how does','analyse',
        'analyze','compare','evaluate','hypothesis','philosophy','argument',
        'debate','predict','model','inference','scientific',
      ],
    },
    {
      id:          'coding',
      label:       '💻 Coding',
      description: 'Code / programming / debugging',
      prefer:      'code',
      keywords: [
        'code','function','class','bug','debug','error','fix','refactor',
        'python','javascript','typescript','java','rust','c++','c#','go',
        'html','css','sql','api','algorithm','data structure','program',
        'script','compile','runtime','loop','array','object','component',
        'react','node','backend','frontend','database','github','docker',
        'kubernetes','devops','regex','bash','shell','terminal',
      ],
    },
    {
      id:          'fast',
      label:       '⚡ Quick',
      description: 'Simple lookup / short answer',
      prefer:      'fast',
      keywords: [
        'quick','short','brief','tldr','translate','what is','define',
        'meaning','convert','calculate','how many','when was','who is',
        'spell','synonym','antonym','weather','time','date','capital',
        'currency','flag','emoji','joke','fun fact',
      ],
    },
    {
      id:          'general',
      label:       '✨ General',
      description: 'Best all-round model',
      prefer:      null,
    },
  ],

  /* ─────────────────────────────────────────────────────────────
     PERSONALITY PRESETS
  ───────────────────────────────────────────────────────────── */
  SYSTEM_PRESETS: [
    {
      name:   '🤖 Bharat AI',
      prompt: 'You are Bharat AI, a brilliant and helpful assistant. Be precise, thoughtful, and concise. Use Markdown for code and lists.',
    },
    {
      name:   '👨‍💻 Coder',
      prompt: 'You are an expert software engineer. Write clean, well-commented, production-ready code. Use modern best practices. Always explain the reasoning. Format code in Markdown code blocks with language tags.',
    },
    {
      name:   '📚 Teacher',
      prompt: 'You are a patient and inspiring teacher. Break complex ideas into simple steps. Use real-world analogies and examples. Encourage curiosity and ask follow-up questions.',
    },
    {
      name:   '✍️ Writer',
      prompt: 'You are a gifted creative writer. Craft compelling stories, essays, and copy. Focus on vivid language, strong narrative structure, and emotional resonance.',
    },
    {
      name:   '📊 Analyst',
      prompt: 'You are a sharp analytical thinker. Break problems into frameworks. Use structured summaries, bullet points, and data-driven reasoning.',
    },
    {
      name:   '🌐 Translator',
      prompt: 'You are a multilingual expert. Translate accurately and naturally. Note cultural nuances. Support Hindi, English, Tamil, Telugu, Bengali, and all major Indian languages.',
    },
    {
      name:   '🧘 Wellness',
      prompt: 'You are a calm, empathetic companion. Speak gently and thoughtfully. Prioritise the user\'s wellbeing. Listen and acknowledge feelings before offering advice.',
    },
  ],

  /* ─────────────────────────────────────────────────────────────
     FILE SUPPORT
  ───────────────────────────────────────────────────────────── */
  SUPPORTED_TYPES: {
    image: ['image/jpeg','image/png','image/gif','image/webp'],
    text:  [
      'text/plain','text/markdown','text/csv','text/html',
      'application/json','text/xml','application/xml',
      'application/javascript','text/css','text/x-python',
    ],
  },

  MAX_FILE_MB:  10,
  MAX_IMAGE_MB:  5,
});

/* ─────────────────────────────────────────────────────────────
   smartSelectModel(text, hasAttachment, provider)
   → { model: ModelObject, rule: RuleObject }
───────────────────────────────────────────────────────────── */
function smartSelectModel(text = '', hasAttachment = false, provider = 'groq') {
  const models    = CONFIG.MODELS[provider] || CONFIG.MODELS.groq;
  const lower     = text.toLowerCase();

  for (const rule of CONFIG.AUTO_RULES) {
    let matched = false;

    if (rule.triggerOnAttachment && hasAttachment)    matched = true;
    if (!matched && rule.keywords)
      matched = rule.keywords.some(kw => lower.includes(kw));
    if (!matched && rule.id === 'general')            matched = true;

    if (matched) {
      let best = null;
      if (rule.prefer) best = models.find(m => m[rule.prefer]);
      if (!best)       best = models.find(m => !m.vision) || models[0]; // prefer non-vision for text
      if (!best)       best = models[0];
      return { model: best, rule };
    }
  }

  return {
    model: models[0],
    rule:  CONFIG.AUTO_RULES[CONFIG.AUTO_RULES.length - 1],
  };
}
