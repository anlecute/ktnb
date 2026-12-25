(() => {
  "use strict";

  const STORAGE_KEY = "studyGameState_v2";
  const AUTO_ADVANCE_DELAY_MS = 700;
  const GAME_MODES = {
    KEYWORD: "keywordCompletion",
    BUILDER: "sentenceBuilder",
    BUBBLE: "bubbleShooter"
  };

  const BUBBLE_PALETTES = [
    { tint: "rgba(56, 189, 248, 0.45)", deep: "rgba(2, 132, 199, 0.70)", border: "rgba(125, 211, 252, 0.85)", glow: "rgba(56, 189, 248, 0.30)" },
    { tint: "rgba(59, 130, 246, 0.45)", deep: "rgba(29, 78, 216, 0.70)", border: "rgba(147, 197, 253, 0.85)", glow: "rgba(59, 130, 246, 0.30)" },
    { tint: "rgba(99, 102, 241, 0.45)", deep: "rgba(67, 56, 202, 0.70)", border: "rgba(165, 180, 252, 0.85)", glow: "rgba(99, 102, 241, 0.30)" },
    { tint: "rgba(139, 92, 246, 0.45)", deep: "rgba(109, 40, 217, 0.70)", border: "rgba(196, 181, 253, 0.85)", glow: "rgba(139, 92, 246, 0.30)" },
    { tint: "rgba(168, 85, 247, 0.45)", deep: "rgba(126, 34, 206, 0.70)", border: "rgba(216, 180, 254, 0.85)", glow: "rgba(168, 85, 247, 0.30)" },
    { tint: "rgba(129, 140, 248, 0.45)", deep: "rgba(79, 70, 229, 0.70)", border: "rgba(199, 210, 254, 0.85)", glow: "rgba(129, 140, 248, 0.30)" },
    { tint: "rgba(34, 211, 238, 0.42)", deep: "rgba(8, 145, 178, 0.68)", border: "rgba(103, 232, 249, 0.85)", glow: "rgba(34, 211, 238, 0.28)" },
    { tint: "rgba(192, 132, 252, 0.42)", deep: "rgba(147, 51, 234, 0.68)", border: "rgba(233, 213, 255, 0.85)", glow: "rgba(192, 132, 252, 0.28)" }
  ];

  const dom = {
    homeScreen: document.getElementById("home-screen"),
    startKeywordBtn: document.getElementById("start-keyword-btn"),
    startBuilderBtn: document.getElementById("start-builder-btn"),
    startBubbleBtn: document.getElementById("start-bubble-btn"),
    appShell: document.getElementById("app-shell"),
    backHomeBtn: document.getElementById("back-home-btn"),
    gameModeLabel: document.getElementById("game-mode-label"),
    questionSelect: document.getElementById("question-select"),
    resetBtn: document.getElementById("reset-btn"),
    progressBarFill: document.getElementById("progress-bar-fill"),
    progressCount: document.getElementById("progress-count"),
    progressPercent: document.getElementById("progress-percent"),
    questionPrompt: document.getElementById("question-prompt"),
    lyricsContainer: document.getElementById("lyrics-container"),
    bubbleStage: document.getElementById("bubble-stage"),
    bubbleSentenceBox: document.getElementById("bubble-sentence-box"),
    bubbleArena: document.getElementById("bubble-arena"),
    bubbleFxCanvas: document.getElementById("bubble-fx-canvas"),
    bubbleLayer: document.getElementById("bubble-layer"),
    bubbleCannon: document.getElementById("bubble-cannon"),
    studyFooter: document.getElementById("study-footer"),
    wordBank: document.getElementById("word-bank"),
    prevBtn: document.getElementById("prev-btn"),
    nextBtn: document.getElementById("next-btn"),
    keywordProgress: document.getElementById("keyword-progress")
  };

  let appData = null;
  const questionMetaByMode = {
    [GAME_MODES.KEYWORD]: new Map(),
    [GAME_MODES.BUILDER]: new Map(),
    [GAME_MODES.BUBBLE]: new Map()
  };

  let state = {
    activeGame: null,
    [GAME_MODES.KEYWORD]: {
      activeQuestionId: null,
      questionStates: {}
    },
    [GAME_MODES.BUILDER]: {
      activeQuestionId: null,
      questionStates: {}
    },
    [GAME_MODES.BUBBLE]: {
      activeQuestionId: null,
      questionStates: {}
    }
  };

  const bubbleSim = {
    rafId: null,
    stepKey: null,
    bubbles: [],
    projectile: null,
    aimAngle: -Math.PI / 2,
    lastTs: 0,
    flashBlankKey: null,
    flashTimer: null
  };

  let autoAdvanceTimer = null;
  let lastScrolledStepKey = null;

  const sadTromboneAudio = new Audio(encodeURI("./Sad Trombone - Sound Effect (HD).mp3"));
  sadTromboneAudio.preload = "auto";

  function playSadTrombone() {
    try {
      sadTromboneAudio.pause();
      sadTromboneAudio.currentTime = 0;
      sadTromboneAudio.play().catch(() => {});
    } catch (_err) {
      // Ignore audio playback errors safely.
    }
  }

  function cancelAutoAdvance() {
    if (autoAdvanceTimer !== null) {
      clearTimeout(autoAdvanceTimer);
      autoAdvanceTimer = null;
    }
  }

  function shuffleArray(items) {
    const arr = items.slice();
    for (let i = arr.length - 1; i > 0; i -= 1) {
      const j = Math.floor(Math.random() * (i + 1));
      [arr[i], arr[j]] = [arr[j], arr[i]];
    }
    return arr;
  }

  function isInteractiveSentence(item) {
    return (
      item &&
      typeof item === "object" &&
      item.type === "sentence" &&
      item.interactive !== false &&
      !item.referenceOnly &&
      Array.isArray(item.keywords) &&
      item.keywords.length > 0
    );
  }

  function parseSentenceParts(sentence) {
    const keywordByPlaceholder = new Map();
    for (const kw of sentence.keywords) {
      keywordByPlaceholder.set(kw.placeholder, kw);
    }

    const parts = [];
    const regex = /\{\{([a-zA-Z0-9_-]+)\}\}/g;
    let lastIndex = 0;
    let match;

    while ((match = regex.exec(sentence.text)) !== null) {
      if (match.index > lastIndex) {
        parts.push({ type: "text", value: sentence.text.slice(lastIndex, match.index) });
      }
      const placeholder = match[1];
      const keyword = keywordByPlaceholder.get(placeholder);
      if (keyword) {
        parts.push({ type: "blank", placeholder, keyword });
      } else {
        parts.push({ type: "text", value: match[0] });
      }
      lastIndex = regex.lastIndex;
    }

    if (lastIndex < sentence.text.length) {
      parts.push({ type: "text", value: sentence.text.slice(lastIndex) });
    }

    return parts;
  }

  /* ---------------- Phrase Splitting for Sentence Builder ---------------- */

  function isOpeningPunctOnly(text) {
    return /^[(\["“‘]+$/.test(text);
  }

  function isPunctOnly(text) {
    return /^[.,:;!?)\]"”’…\-–—>]+$/.test(text);
  }

  function splitLongClause(text) {
    if (text.length <= 36) return [text];
    const segments = text.split(/(?<=[,;])\s+/);
    const result = [];
    for (const seg of segments) {
      const trimmed = seg.trim();
      if (trimmed) result.push(trimmed);
    }
    return result.length > 0 ? result : [text];
  }

  function buildSentencePhrases(sentence) {
    const parts = parseSentenceParts(sentence);
    const rawTokens = [];

    for (const part of parts) {
      if (part.type === "blank") {
        const ans = part.keyword.answer.trim();
        if (ans) {
          rawTokens.push({ text: ans, isKeyword: true });
        }
      } else {
        const trimmed = part.value.trim();
        if (!trimmed) continue;
        const clauses = splitLongClause(trimmed);
        for (const clause of clauses) {
          rawTokens.push({ text: clause, isKeyword: false });
        }
      }
    }

    // Merge punctuation-only tokens with adjacent phrases without breaking keywords
    const merged = [];
    let pendingPrefix = "";

    for (const token of rawTokens) {
      if (!token.isKeyword && isOpeningPunctOnly(token.text)) {
        pendingPrefix += token.text;
        continue;
      }

      if (!token.isKeyword && isPunctOnly(token.text) && merged.length > 0) {
        const prev = merged[merged.length - 1];
        const needsSpace = token.text === "->" || token.text === "-";
        prev.text = needsSpace ? `${prev.text} ${token.text}` : `${prev.text}${token.text}`;
        continue;
      }

      const combinedText = pendingPrefix ? `${pendingPrefix}${token.text}` : token.text;
      pendingPrefix = "";
      merged.push({ text: combinedText });
    }

    if (pendingPrefix && merged.length > 0) {
      merged[merged.length - 1].text += pendingPrefix;
    }

    return merged.map((item, idx) => ({
      id: `${sentence.id}-p${idx}`,
      text: item.text
    }));
  }

  /* ---------------- Step Collection ---------------- */

  function createKeywordStep(sentences, context) {
    const blanks = [];
    const keywords = [];

    for (const sentence of sentences) {
      const parts = parseSentenceParts(sentence);
      for (const part of parts) {
        if (part.type === "blank") {
          blanks.push({
            key: `${sentence.id}::${part.placeholder}`,
            sentenceId: sentence.id,
            placeholder: part.placeholder,
            keyword: part.keyword
          });
        }
      }
      for (const kw of sentence.keywords) {
        keywords.push(kw);
      }
    }

    return {
      id: sentences.map((s) => s.id).join("+"),
      sentences,
      blanks,
      keywords,
      sectionTitle: context ? context.sectionTitle : "",
      subsectionTitle: context ? context.subsectionTitle : ""
    };
  }

  function collectKeywordSteps(sections) {
    const steps = [];

    function walk(items, context) {
      if (!Array.isArray(items)) return;

      const localSteps = [];
      let singleKwBuffer = [];

      const flushBuffer = () => {
        if (singleKwBuffer.length === 0) return;
        if (singleKwBuffer.length === 1 && localSteps.length > 0) {
          const prev = localSteps[localSteps.length - 1];
          localSteps[localSteps.length - 1] = createKeywordStep(
            [...prev.sentences, ...singleKwBuffer],
            context
          );
        } else {
          localSteps.push(createKeywordStep(singleKwBuffer, context));
        }
        singleKwBuffer = [];
      };

      for (const item of items) {
        if (!item || typeof item !== "object") continue;

        if (isInteractiveSentence(item)) {
          if (item.keywords.length === 1) {
            singleKwBuffer.push(item);
          } else if (singleKwBuffer.length === 1) {
            localSteps.push(createKeywordStep([...singleKwBuffer, item], context));
            singleKwBuffer = [];
          } else {
            flushBuffer();
            localSteps.push(createKeywordStep([item], context));
          }
        } else {
          flushBuffer();
          for (const st of localSteps) {
            steps.push(st);
          }
          localSteps.length = 0;

          if (Array.isArray(item.items)) {
            const nextContext =
              item.type === "subsection"
                ? { ...context, subsectionTitle: item.title || context.subsectionTitle }
                : context;
            walk(item.items, nextContext);
          }
        }
      }

      flushBuffer();
      for (const st of localSteps) {
        steps.push(st);
      }
    }

    if (Array.isArray(sections)) {
      for (const section of sections) {
        if (section && Array.isArray(section.items)) {
          walk(section.items, { sectionTitle: section.title || "", subsectionTitle: "" });
        }
      }
    }

    return steps;
  }

  function collectBuilderSteps(sections) {
    const steps = [];

    function walk(items) {
      if (!Array.isArray(items)) return;
      for (const item of items) {
        if (!item || typeof item !== "object") continue;
        if (isInteractiveSentence(item)) {
          steps.push({
            id: item.id,
            sentences: [item],
            phrases: buildSentencePhrases(item)
          });
        }
        if (Array.isArray(item.items)) {
          walk(item.items);
        }
      }
    }

    if (Array.isArray(sections)) {
      for (const section of sections) {
        if (section && Array.isArray(section.items)) {
          walk(section.items);
        }
      }
    }

    return steps;
  }

  /* ---------------- State & localStorage ---------------- */

  function createEmptyQuestionState() {
    return {
      currentStepIndex: 0,
      completedStepIds: [],
      filledBlanks: {},
      placedPhrases: {},
      wordBankOrders: {},
      isCompleted: false
    };
  }

  function sanitizeQuestionState(rawQState, steps, mode) {
    const clean = createEmptyQuestionState();
    if (!rawQState || typeof rawQState !== "object") return clean;

    const stepById = new Map(steps.map((st) => [st.id, st]));

    if (
      Number.isInteger(rawQState.currentStepIndex) &&
      rawQState.currentStepIndex >= 0 &&
      rawQState.currentStepIndex < steps.length
    ) {
      clean.currentStepIndex = rawQState.currentStepIndex;
    }

    if (Array.isArray(rawQState.completedStepIds)) {
      const seen = new Set();
      for (const stId of rawQState.completedStepIds) {
        if (typeof stId === "string" && stepById.has(stId) && !seen.has(stId)) {
          seen.add(stId);
          clean.completedStepIds.push(stId);
        }
      }
    }

    if (
      (mode === GAME_MODES.KEYWORD || mode === GAME_MODES.BUBBLE) &&
      rawQState.filledBlanks &&
      typeof rawQState.filledBlanks === "object"
    ) {
      for (const [stId, blankMap] of Object.entries(rawQState.filledBlanks)) {
        const step = stepById.get(stId);
        if (!step || !blankMap || typeof blankMap !== "object") continue;

        const validBlankKeys = new Set(step.blanks.map((b) => b.key));
        const keywordById = new Map(step.keywords.map((k) => [k.id, k]));
        const cleanBlankMap = {};

        for (const [blankKey, entry] of Object.entries(blankMap)) {
          if (!validBlankKeys.has(blankKey) || !entry || typeof entry !== "object") continue;
          const kw = keywordById.get(entry.keywordId);
          if (!kw) continue;
          cleanBlankMap[blankKey] = {
            keywordId: kw.id,
            answer: kw.answer,
            isCorrect: Boolean(entry.isCorrect)
          };
        }

        if (Object.keys(cleanBlankMap).length > 0) {
          clean.filledBlanks[stId] = cleanBlankMap;
        }
      }
    }

    if (mode === GAME_MODES.BUILDER && rawQState.placedPhrases && typeof rawQState.placedPhrases === "object") {
      for (const [stId, list] of Object.entries(rawQState.placedPhrases)) {
        const step = stepById.get(stId);
        if (!step || !Array.isArray(list)) continue;

        const phraseById = new Map(step.phrases.map((p) => [p.id, p]));
        const seenIds = new Set();
        const cleanList = [];

        for (const entry of list) {
          if (!entry || typeof entry !== "object") continue;
          const phrase = phraseById.get(entry.phraseId);
          if (!phrase || seenIds.has(phrase.id)) continue;
          seenIds.add(phrase.id);
          cleanList.push({
            phraseId: phrase.id,
            text: phrase.text,
            isCorrect: Boolean(entry.isCorrect)
          });
        }

        if (cleanList.length > 0 && cleanList.length <= step.phrases.length) {
          clean.placedPhrases[stId] = cleanList;
        }
      }
    }

    if (rawQState.wordBankOrders && typeof rawQState.wordBankOrders === "object") {
      for (const [stId, order] of Object.entries(rawQState.wordBankOrders)) {
        const step = stepById.get(stId);
        if (!step || !Array.isArray(order)) continue;

        const items = mode === GAME_MODES.BUILDER ? step.phrases : step.keywords;
        const expectedIds = new Set(items.map((it) => it.id));
        if (
          order.length === expectedIds.size &&
          order.every((id) => typeof id === "string" && expectedIds.has(id)) &&
          new Set(order).size === expectedIds.size
        ) {
          clean.wordBankOrders[stId] = order.slice();
        }
      }
    }

    clean.isCompleted =
      Boolean(rawQState.isCompleted) &&
      steps.length > 0 &&
      clean.completedStepIds.length === steps.length;

    return clean;
  }

  function sanitizeModeState(rawModeState, mode) {
    const defaultQuestionId = appData.questions[0].id;
    const metaMap = questionMetaByMode[mode];
    const result = {
      activeQuestionId: defaultQuestionId,
      questionStates: {}
    };

    if (rawModeState && typeof rawModeState === "object") {
      if (typeof rawModeState.activeQuestionId === "string" && metaMap.has(rawModeState.activeQuestionId)) {
        result.activeQuestionId = rawModeState.activeQuestionId;
      }

      if (rawModeState.questionStates && typeof rawModeState.questionStates === "object") {
        for (const q of appData.questions) {
          const meta = metaMap.get(q.id);
          result.questionStates[q.id] = sanitizeQuestionState(
            rawModeState.questionStates[q.id],
            meta.steps,
            mode
          );
        }
      }
    }

    for (const q of appData.questions) {
      if (!result.questionStates[q.id]) {
        result.questionStates[q.id] = createEmptyQuestionState();
      }
    }

    return result;
  }

  function loadState() {
    let parsed = null;
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (raw) {
        parsed = JSON.parse(raw);
      }
    } catch (_err) {
      parsed = null;
    }

    const activeGame =
      parsed &&
      (parsed.activeGame === GAME_MODES.KEYWORD ||
        parsed.activeGame === GAME_MODES.BUILDER ||
        parsed.activeGame === GAME_MODES.BUBBLE)
        ? parsed.activeGame
        : null;

    state = {
      activeGame,
      [GAME_MODES.KEYWORD]: sanitizeModeState(parsed && parsed[GAME_MODES.KEYWORD], GAME_MODES.KEYWORD),
      [GAME_MODES.BUILDER]: sanitizeModeState(parsed && parsed[GAME_MODES.BUILDER], GAME_MODES.BUILDER),
      [GAME_MODES.BUBBLE]: sanitizeModeState(parsed && parsed[GAME_MODES.BUBBLE], GAME_MODES.BUBBLE)
    };

    saveState();
  }

  function saveState() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch (_err) {
      // Ignore storage errors safely.
    }
  }

  function getActiveMode() {
    return state.activeGame;
  }

  function getActiveModeState() {
    return state[state.activeGame];
  }

  function getCurrentMeta() {
    const mode = getActiveMode();
    const modeState = getActiveModeState();
    return questionMetaByMode[mode].get(modeState.activeQuestionId);
  }

  function getCurrentQState() {
    const modeState = getActiveModeState();
    return modeState.questionStates[modeState.activeQuestionId];
  }

  function ensureWordBankOrder(qState, step, items) {
    const existing = qState.wordBankOrders[step.id];
    const expectedIds = new Set(items.map((it) => it.id));
    if (
      Array.isArray(existing) &&
      existing.length === expectedIds.size &&
      existing.every((id) => expectedIds.has(id))
    ) {
      return existing;
    }

    const shuffledIds = shuffleArray(items.map((it) => it.id));
    qState.wordBankOrders[step.id] = shuffledIds;
    saveState();
    return shuffledIds;
  }

  /* ---------------- Keyword Completion Logic ---------------- */

  function getActiveBlankKey(step, filledMap) {
    for (const blank of step.blanks) {
      const filled = filledMap[blank.key];
      if (!filled || !filled.isCorrect) {
        return blank.key;
      }
    }
    return null;
  }

  function countCorrectBlanks(step, filledMap) {
    let count = 0;
    for (const blank of step.blanks) {
      const filled = filledMap[blank.key];
      if (filled && filled.isCorrect) {
        count += 1;
      }
    }
    return count;
  }

  function isKeywordStepCorrect(step, filledMap) {
    return step.blanks.length > 0 && countCorrectBlanks(step, filledMap) === step.blanks.length;
  }

  function handleKeywordChipClick(keywordId) {
    const meta = getCurrentMeta();
    const qState = getCurrentQState();
    if (qState.isCompleted) return;

    const step = meta.steps[qState.currentStepIndex];
    if (!step) return;

    const filledMap = qState.filledBlanks[step.id] || {};
    const activeBlankKey = getActiveBlankKey(step, filledMap);
    if (!activeBlankKey) return;

    const usedIds = new Set(Object.values(filledMap).map((entry) => entry.keywordId));
    if (usedIds.has(keywordId)) return;

    const clickedKeyword = step.keywords.find((k) => k.id === keywordId);
    const targetBlank = step.blanks.find((b) => b.key === activeBlankKey);
    if (!clickedKeyword || !targetBlank) return;

    const isCorrect = clickedKeyword.answer === targetBlank.keyword.answer;
    if (!isCorrect) {
      playSadTrombone();
    }

    qState.filledBlanks[step.id] = {
      ...filledMap,
      [activeBlankKey]: {
        keywordId: clickedKeyword.id,
        answer: clickedKeyword.answer,
        isCorrect
      }
    };

    const allCorrect = isKeywordStepCorrect(step, qState.filledBlanks[step.id]);
    if (allCorrect && !qState.completedStepIds.includes(step.id)) {
      qState.completedStepIds.push(step.id);
    }

    saveState();
    render();

    if (allCorrect) {
      scheduleAutoAdvance(GAME_MODES.KEYWORD, meta.question.id, qState.currentStepIndex);
    }
  }

  function handleRemoveWrongBlank(stepId, blankKey) {
    const qState = getCurrentQState();
    if (qState.isCompleted) return;

    const filledMap = qState.filledBlanks[stepId];
    if (!filledMap || !filledMap[blankKey] || filledMap[blankKey].isCorrect) return;

    cancelAutoAdvance();
    delete filledMap[blankKey];
    saveState();
    render();
  }

  /* ---------------- Sentence Builder Logic ---------------- */

  function hasWrongPlacedPhrase(placedList) {
    return placedList.length > 0 && !placedList[placedList.length - 1].isCorrect;
  }

  function isBuilderStepCorrect(step, placedList) {
    return (
      step.phrases.length > 0 &&
      placedList.length === step.phrases.length &&
      placedList.every((p) => p.isCorrect)
    );
  }

  function handleBuilderChipClick(phraseId) {
    const meta = getCurrentMeta();
    const qState = getCurrentQState();
    if (qState.isCompleted) return;

    const step = meta.steps[qState.currentStepIndex];
    if (!step) return;

    const placedList = qState.placedPhrases[step.id] || [];
    if (hasWrongPlacedPhrase(placedList)) return;
    if (placedList.length >= step.phrases.length) return;

    const usedIds = new Set(placedList.map((p) => p.phraseId));
    if (usedIds.has(phraseId)) return;

    const clickedPhrase = step.phrases.find((p) => p.id === phraseId);
    const expectedPhrase = step.phrases[placedList.length];
    if (!clickedPhrase || !expectedPhrase) return;

    const isCorrect = clickedPhrase.text === expectedPhrase.text;
    if (!isCorrect) {
      playSadTrombone();
    }
    const nextList = [
      ...placedList,
      {
        phraseId: clickedPhrase.id,
        text: clickedPhrase.text,
        isCorrect
      }
    ];

    qState.placedPhrases[step.id] = nextList;

    const allCorrect = isBuilderStepCorrect(step, nextList);
    if (allCorrect && !qState.completedStepIds.includes(step.id)) {
      qState.completedStepIds.push(step.id);
    }

    saveState();
    render();

    if (allCorrect) {
      scheduleAutoAdvance(GAME_MODES.BUILDER, meta.question.id, qState.currentStepIndex);
    }
  }

  function handleRemovePlacedPhrase(stepId, index) {
    const qState = getCurrentQState();
    if (qState.isCompleted) return;

    const placedList = qState.placedPhrases[stepId];
    if (!Array.isArray(placedList) || index < 0 || index >= placedList.length) return;

    cancelAutoAdvance();
    qState.placedPhrases[stepId] = placedList.slice(0, index);
    qState.completedStepIds = qState.completedStepIds.filter((id) => id !== stepId);
    saveState();
    render();
  }

  /* ---------------- Auto Advance ---------------- */

  function scheduleAutoAdvance(mode, questionId, stepIndex) {
    cancelAutoAdvance();
    autoAdvanceTimer = setTimeout(() => {
      autoAdvanceTimer = null;
      if (state.activeGame !== mode) return;

      const modeState = state[mode];
      if (modeState.activeQuestionId !== questionId) return;

      const meta = questionMetaByMode[mode].get(questionId);
      const qState = modeState.questionStates[questionId];
      if (!meta || !qState || qState.currentStepIndex !== stepIndex) return;

      const step = meta.steps[stepIndex];
      const isDone =
        mode === GAME_MODES.KEYWORD || mode === GAME_MODES.BUBBLE
          ? isKeywordStepCorrect(step, qState.filledBlanks[step.id] || {})
          : isBuilderStepCorrect(step, qState.placedPhrases[step.id] || []);

      if (!isDone) return;

      if (stepIndex < meta.steps.length - 1) {
        qState.currentStepIndex = stepIndex + 1;
      } else {
        qState.isCompleted = true;
      }

      saveState();
      render();
    }, AUTO_ADVANCE_DELAY_MS);
  }

  /* ---------------- Rendering ---------------- */

  function renderQuestionOptions() {
    dom.questionSelect.innerHTML = "";
    for (const q of appData.questions) {
      const option = document.createElement("option");
      option.value = q.id;
      option.textContent = `Câu ${q.number}: ${q.question}`;
      dom.questionSelect.appendChild(option);
    }
  }

  function renderHeader() {
    const mode = getActiveMode();
    const meta = getCurrentMeta();
    const qState = getCurrentQState();
    const total = meta.steps.length;
    const completed = qState.completedStepIds.length;
    const percent = total > 0 ? Math.round((completed / total) * 100) : 0;

    const modeLabels = {
      [GAME_MODES.KEYWORD]: "Keyword Completion",
      [GAME_MODES.BUILDER]: "Sentence Builder",
      [GAME_MODES.BUBBLE]: "Bubble Shooter"
    };
    dom.gameModeLabel.textContent = modeLabels[mode] || "Study Game";
    dom.questionSelect.value = meta.question.id;
    dom.questionPrompt.textContent = meta.question.question;
    dom.progressCount.textContent = `${completed}/${total} câu`;
    dom.progressPercent.textContent = `${percent}%`;
    dom.progressBarFill.style.width = `${percent}%`;
  }

  function renderCurrentKeywordSentence(sentence, step, filledMap, activeBlankKey) {
    const p = document.createElement("p");
    p.className = "lyric-sentence lyric-sentence--current";
    p.dataset.sentenceId = sentence.id;

    if (sentence.marker) {
      const markerSpan = document.createElement("span");
      markerSpan.className = "sentence-marker";
      markerSpan.textContent = sentence.marker;
      p.appendChild(markerSpan);
    }

    const parts = parseSentenceParts(sentence);
    for (const part of parts) {
      if (part.type === "text") {
        p.appendChild(document.createTextNode(part.value));
      } else {
        const blankKey = `${sentence.id}::${part.placeholder}`;
        const filled = filledMap[blankKey];
        const isActive = blankKey === activeBlankKey;

        if (filled && !filled.isCorrect) {
          const btn = document.createElement("button");
          btn.type = "button";
          btn.className = "blank-slot blank-slot--wrong";
          if (isActive) btn.classList.add("blank-slot--active");
          btn.textContent = filled.answer;
          btn.title = "Bấm để bỏ chọn đáp án sai";
          btn.addEventListener("click", () => handleRemoveWrongBlank(step.id, blankKey));
          p.appendChild(btn);
        } else {
          const span = document.createElement("span");
          span.className = "blank-slot";
          if (filled && filled.isCorrect) {
            span.classList.add("blank-slot--correct");
            span.textContent = filled.answer;
          } else {
            span.textContent = "_______";
            if (isActive) span.classList.add("blank-slot--active");
          }
          p.appendChild(span);
        }
      }
    }

    return p;
  }

  function renderCurrentBuilderSentence(sentence, step, placedList) {
    const wrap = document.createElement("div");
    wrap.className = "builder-sentence-wrap lyric-sentence--current";
    wrap.dataset.sentenceId = sentence.id;

    const zone = document.createElement("div");
    zone.className = "builder-zone";

    if (sentence.marker) {
      const markerSpan = document.createElement("span");
      markerSpan.className = "sentence-marker";
      markerSpan.textContent = sentence.marker;
      zone.appendChild(markerSpan);
    }

    if (placedList.length === 0) {
      const placeholder = document.createElement("span");
      placeholder.className = "builder-placeholder";
      placeholder.textContent = "Bấm các cụm từ bên dưới để ghép thành câu hoàn chỉnh...";
      zone.appendChild(placeholder);
    } else {
      placedList.forEach((entry, idx) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = `phrase-chip ${
          entry.isCorrect ? "phrase-chip--correct" : "phrase-chip--wrong"
        }`;
        chip.textContent = entry.text;
        chip.title = "Bấm để trả cụm từ này (và các cụm phía sau) về Word Bank";
        chip.addEventListener("click", () => handleRemovePlacedPhrase(step.id, idx));
        zone.appendChild(chip);
      });
    }

    wrap.appendChild(zone);
    return wrap;
  }

  function renderStaticSentenceElement(sentence, relation) {
    const p = document.createElement("p");
    p.className = `lyric-sentence ${
      relation === "past" ? "lyric-sentence--past" : "lyric-sentence--future"
    }`;
    p.dataset.sentenceId = sentence.id;

    if (sentence.marker) {
      const markerSpan = document.createElement("span");
      markerSpan.className = "sentence-marker";
      markerSpan.textContent = sentence.marker;
      p.appendChild(markerSpan);
    }

    if (relation === "past") {
      p.appendChild(document.createTextNode(sentence.originalText));
      return p;
    }

    const parts = parseSentenceParts(sentence);
    for (const part of parts) {
      if (part.type === "text") {
        p.appendChild(document.createTextNode(part.value));
      } else {
        const span = document.createElement("span");
        span.className = "blank-slot";
        span.textContent = "_______";
        p.appendChild(span);
      }
    }
    return p;
  }

  function renderItems(items, container, currentStep, currentStepIndex, sentenceToStepIndex, qState, activeBlankKey) {
    if (!Array.isArray(items)) return;

    const mode = getActiveMode();

    for (const item of items) {
      if (!item || typeof item !== "object") continue;

      if (item.type === "subsection") {
        const block = document.createElement("div");
        block.className = "subsection-block";

        if (item.title) {
          const title = document.createElement("h3");
          title.className = "subsection-title";
          title.textContent = item.title;
          block.appendChild(title);
        }

        renderItems(
          item.items,
          block,
          currentStep,
          currentStepIndex,
          sentenceToStepIndex,
          qState,
          activeBlankKey
        );
        container.appendChild(block);
      } else if (item.type === "note") {
        const note = document.createElement("div");
        note.className = "note-item";
        note.textContent = item.text || "";
        container.appendChild(note);
      } else if (item.type === "example") {
        const ex = document.createElement("div");
        ex.className = "example-block";

        if (item.title) {
          const exTitle = document.createElement("div");
          exTitle.className = "example-title";
          exTitle.textContent = item.title;
          ex.appendChild(exTitle);
        }

        renderItems(
          item.items,
          ex,
          currentStep,
          currentStepIndex,
          sentenceToStepIndex,
          qState,
          activeBlankKey
        );
        container.appendChild(ex);
      } else if (item.type === "sentence") {
        const stIdx = sentenceToStepIndex.get(item.id);
        if (stIdx === undefined) {
          container.appendChild(renderStaticSentenceElement(item, "future"));
        } else if (stIdx === currentStepIndex) {
          if (mode === GAME_MODES.KEYWORD) {
            const filledMap = qState.filledBlanks[currentStep.id] || {};
            container.appendChild(
              renderCurrentKeywordSentence(item, currentStep, filledMap, activeBlankKey)
            );
          } else {
            const placedList = qState.placedPhrases[currentStep.id] || [];
            container.appendChild(renderCurrentBuilderSentence(item, currentStep, placedList));
          }
        } else if (stIdx < currentStepIndex) {
          container.appendChild(renderStaticSentenceElement(item, "past"));
        } else {
          container.appendChild(renderStaticSentenceElement(item, "future"));
        }
      }
    }
  }

  function renderCompletionScreen(meta, qState) {
    const modeState = getActiveModeState();
    const total = meta.steps.length;
    const completed = qState.completedStepIds.length;
    const percent = total > 0 ? Math.round((completed / total) * 100) : 100;

    const card = document.createElement("div");
    card.className = "completion-screen";

    const title = document.createElement("h2");
    title.className = "completion-title";
    title.textContent = `Bạn đã hoàn thành Câu ${meta.question.number}!`;

    const stats = document.createElement("p");
    stats.className = "completion-stats";
    stats.innerHTML = `${completed}/${total} câu<br>${percent}%`;

    const actions = document.createElement("div");
    actions.className = "completion-actions";

    const retryBtn = document.createElement("button");
    retryBtn.type = "button";
    retryBtn.className = "btn btn-secondary";
    retryBtn.textContent = "Học lại";
    retryBtn.addEventListener("click", () => {
      cancelAutoAdvance();
      modeState.questionStates[meta.question.id] = createEmptyQuestionState();
      lastScrolledStepKey = null;
      saveState();
      render();
    });

    const nextQuestionBtn = document.createElement("button");
    nextQuestionBtn.type = "button";
    nextQuestionBtn.className = "btn btn-primary";
    nextQuestionBtn.textContent = "Chọn đề tiếp theo";

    const currentQIdx = appData.questions.findIndex((q) => q.id === meta.question.id);
    if (appData.questions.length <= 1) {
      nextQuestionBtn.disabled = true;
    } else {
      nextQuestionBtn.addEventListener("click", () => {
        cancelAutoAdvance();
        const nextIdx = (currentQIdx + 1) % appData.questions.length;
        modeState.activeQuestionId = appData.questions[nextIdx].id;
        lastScrolledStepKey = null;
        saveState();
        render();
      });
    }

    actions.appendChild(retryBtn);
    actions.appendChild(nextQuestionBtn);

    card.appendChild(title);
    card.appendChild(stats);
    card.appendChild(actions);

    dom.lyricsContainer.innerHTML = "";
    dom.lyricsContainer.appendChild(card);
  }

  function renderLyrics() {
    const mode = getActiveMode();
    const meta = getCurrentMeta();
    const qState = getCurrentQState();

    if (qState.isCompleted) {
      renderCompletionScreen(meta, qState);
      return;
    }

    if (meta.steps.length === 0) {
      dom.lyricsContainer.innerHTML =
        '<div class="status-message">Đề bài này chưa có câu luyện tập.</div>';
      return;
    }

    const currentStep = meta.steps[qState.currentStepIndex];
    const activeBlankKey =
      mode === GAME_MODES.KEYWORD
        ? getActiveBlankKey(currentStep, qState.filledBlanks[currentStep.id] || {})
        : null;

    const fragment = document.createDocumentFragment();
    for (const section of meta.question.sections) {
      const sectionEl = document.createElement("section");
      sectionEl.className = "section-block";

      if (section.title) {
        const titleEl = document.createElement("h2");
        titleEl.className = "section-title";
        titleEl.textContent = section.title;
        sectionEl.appendChild(titleEl);
      }

      renderItems(
        section.items,
        sectionEl,
        currentStep,
        qState.currentStepIndex,
        meta.sentenceToStepIndex,
        qState,
        activeBlankKey
      );

      fragment.appendChild(sectionEl);
    }

    const prevScrollTop = dom.lyricsContainer.scrollTop;
    dom.lyricsContainer.innerHTML = "";
    dom.lyricsContainer.appendChild(fragment);

    const scrollKey = `${mode}:${meta.question.id}:${currentStep.id}`;
    const currentEl = dom.lyricsContainer.querySelector(".lyric-sentence--current");

    if (currentEl) {
      if (lastScrolledStepKey !== scrollKey) {
        lastScrolledStepKey = scrollKey;
        requestAnimationFrame(() => {
          currentEl.scrollIntoView({ behavior: "smooth", block: "center" });
        });
      } else {
        dom.lyricsContainer.scrollTop = prevScrollTop;
      }
    }
  }

  function renderFooter() {
    const mode = getActiveMode();
    const meta = getCurrentMeta();
    const qState = getCurrentQState();

    if (qState.isCompleted || meta.steps.length === 0) {
      dom.wordBank.innerHTML = "";
      dom.keywordProgress.textContent = qState.isCompleted ? "Hoàn thành" : "0/0";
      dom.prevBtn.disabled = meta.steps.length === 0;
      dom.nextBtn.disabled = true;
      return;
    }

    const step = meta.steps[qState.currentStepIndex];
    dom.wordBank.innerHTML = "";

    if (mode === GAME_MODES.KEYWORD || mode === GAME_MODES.BUBBLE) {
      const filledMap = qState.filledBlanks[step.id] || {};
      const total = step.blanks.length;
      const correct = countCorrectBlanks(step, filledMap);
      dom.keywordProgress.textContent = `${correct}/${total} keywords`;

      if (mode === GAME_MODES.KEYWORD) {
        const usedIds = new Set(Object.values(filledMap).map((entry) => entry.keywordId));
        const orderedIds = ensureWordBankOrder(qState, step, step.keywords);
        const keywordById = new Map(step.keywords.map((k) => [k.id, k]));

        for (const kwId of orderedIds) {
          const kw = keywordById.get(kwId);
          if (!kw) continue;

          const chip = document.createElement("button");
          chip.type = "button";
          chip.className = "word-chip";
          chip.textContent = kw.answer;
          chip.disabled = usedIds.has(kw.id);
          chip.addEventListener("click", () => handleKeywordChipClick(kw.id));
          dom.wordBank.appendChild(chip);
        }
      }
    } else {
      const placedList = qState.placedPhrases[step.id] || [];
      const usedIds = new Set(placedList.map((entry) => entry.phraseId));
      const blockedByWrong = hasWrongPlacedPhrase(placedList);
      const orderedIds = ensureWordBankOrder(qState, step, step.phrases);
      const phraseById = new Map(step.phrases.map((p) => [p.id, p]));

      for (const pId of orderedIds) {
        const phrase = phraseById.get(pId);
        if (!phrase) continue;

        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "word-chip";
        chip.textContent = phrase.text;
        chip.disabled = usedIds.has(phrase.id) || blockedByWrong;
        chip.addEventListener("click", () => handleBuilderChipClick(phrase.id));
        dom.wordBank.appendChild(chip);
      }

      const total = step.phrases.length;
      const correct = placedList.filter((p) => p.isCorrect).length;
      dom.keywordProgress.textContent = `${correct}/${total} cụm từ`;
    }

    const isCurrentDone = qState.completedStepIds.includes(step.id);
    dom.prevBtn.disabled = qState.currentStepIndex === 0;
    dom.nextBtn.disabled = !isCurrentDone;
  }

  /* ---------------- Bubble Shooter Engine ---------------- */

  function stopBubbleArena() {
    if (bubbleSim.rafId !== null) {
      cancelAnimationFrame(bubbleSim.rafId);
      bubbleSim.rafId = null;
    }
    if (bubbleSim.flashTimer !== null) {
      clearTimeout(bubbleSim.flashTimer);
      bubbleSim.flashTimer = null;
    }
    bubbleSim.flashBlankKey = null;
    bubbleSim.projectile = null;
    bubbleSim.bubbles = [];
    bubbleSim.stepKey = null;
    bubbleSim.lastTs = 0;

    if (dom.bubbleLayer) {
      dom.bubbleLayer.innerHTML = "";
    }
    if (dom.bubbleFxCanvas) {
      const ctx = dom.bubbleFxCanvas.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, dom.bubbleFxCanvas.width, dom.bubbleFxCanvas.height);
      }
    }
  }

  function renderBubbleSentenceBox(step, filledMap, activeBlankKey) {
    dom.bubbleSentenceBox.innerHTML = "";

    if (step.sectionTitle) {
      const h2 = document.createElement("h2");
      h2.className = "bubble-context-title";
      h2.textContent = step.sectionTitle;
      dom.bubbleSentenceBox.appendChild(h2);
    }

    if (step.subsectionTitle) {
      const h3 = document.createElement("h3");
      h3.className = "bubble-context-subtitle";
      h3.textContent = step.subsectionTitle;
      dom.bubbleSentenceBox.appendChild(h3);
    }

    for (const sentence of step.sentences) {
      const p = document.createElement("p");
      p.className = "lyric-sentence lyric-sentence--current";

      if (sentence.marker) {
        const markerSpan = document.createElement("span");
        markerSpan.className = "sentence-marker";
        markerSpan.textContent = sentence.marker;
        p.appendChild(markerSpan);
      }

      const parts = parseSentenceParts(sentence);
      for (const part of parts) {
        if (part.type === "text") {
          p.appendChild(document.createTextNode(part.value));
        } else {
          const blankKey = `${sentence.id}::${part.placeholder}`;
          const filled = filledMap[blankKey];
          const isActive = blankKey === activeBlankKey;
          const isFlashingWrong = bubbleSim.flashBlankKey === blankKey;

          const span = document.createElement("span");
          span.className = "blank-slot";
          if (filled && filled.isCorrect) {
            span.classList.add("blank-slot--correct");
            span.textContent = filled.answer;
          } else {
            span.textContent = "_______";
            if (isFlashingWrong) {
              span.classList.add("blank-slot--flash-wrong");
            } else if (isActive) {
              span.classList.add("blank-slot--active");
            }
          }
          p.appendChild(span);
        }
      }

      dom.bubbleSentenceBox.appendChild(p);
    }
  }

  function updateCannonAimFromClient(clientX, clientY) {
    const rect = dom.bubbleArena.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return;

    const cannonX = rect.width / 2;
    const cannonY = rect.height - 34;
    const targetX = clientX - rect.left;
    const targetY = clientY - rect.top;

    let angle = Math.atan2(targetY - cannonY, targetX - cannonX);
    if (angle > -0.16 && angle <= Math.PI / 2) angle = -0.16;
    if (angle < -Math.PI + 0.16 || angle > Math.PI / 2) angle = -Math.PI + 0.16;

    bubbleSim.aimAngle = angle;
    const deg = ((angle + Math.PI / 2) * 180) / Math.PI;
    dom.bubbleCannon.style.transform = `rotate(${deg.toFixed(1)}deg)`;
  }

  function fireBubbleProjectile(clientX, clientY) {
    if (state.activeGame !== GAME_MODES.BUBBLE) return;
    if (bubbleSim.projectile) return;

    const activeBubbles = bubbleSim.bubbles.filter((b) => !b.popped);
    if (activeBubbles.length === 0) return;

    updateCannonAimFromClient(clientX, clientY);

    const rect = dom.bubbleArena.getBoundingClientRect();
    const cannonX = rect.width / 2;
    const cannonY = rect.height - 34;
    const speed = 960;

    bubbleSim.projectile = {
      x: cannonX,
      y: cannonY,
      vx: Math.cos(bubbleSim.aimAngle) * speed,
      vy: Math.sin(bubbleSim.aimAngle) * speed,
      radius: 9
    };
  }

  function handleBubbleHit(bubble) {
    if (state.activeGame !== GAME_MODES.BUBBLE) return;

    const meta = getCurrentMeta();
    const qState = getCurrentQState();
    if (qState.isCompleted) return;

    const step = meta.steps[qState.currentStepIndex];
    if (!step) return;

    const filledMap = qState.filledBlanks[step.id] || {};
    const activeBlankKey = getActiveBlankKey(step, filledMap);
    if (!activeBlankKey) return;

    const targetBlank = step.blanks.find((b) => b.key === activeBlankKey);
    if (!targetBlank) return;

    const isCorrect = bubble.keyword.answer === targetBlank.keyword.answer;

    if (isCorrect) {
      bubble.popped = true;
      bubble.el.classList.add("bubble-node--pop");
      setTimeout(() => {
        if (bubble.el.parentNode) {
          bubble.el.parentNode.removeChild(bubble.el);
        }
      }, 200);

      qState.filledBlanks[step.id] = {
        ...filledMap,
        [activeBlankKey]: {
          keywordId: bubble.keyword.id,
          answer: bubble.keyword.answer,
          isCorrect: true
        }
      };

      const allCorrect = isKeywordStepCorrect(step, qState.filledBlanks[step.id]);
      if (allCorrect && !qState.completedStepIds.includes(step.id)) {
        qState.completedStepIds.push(step.id);
      }

      saveState();
      renderHeader();
      renderBubbleSentenceBox(
        step,
        qState.filledBlanks[step.id],
        getActiveBlankKey(step, qState.filledBlanks[step.id])
      );
      renderFooter();

      if (allCorrect) {
        scheduleAutoAdvance(GAME_MODES.BUBBLE, meta.question.id, qState.currentStepIndex);
      }
    } else {
      playSadTrombone();
      bubble.el.classList.add("bubble-node--wrong");
      bubble.y = Math.max(12, bubble.y - 44);
      setTimeout(() => {
        bubble.el.classList.remove("bubble-node--wrong");
      }, 550);

      if (bubbleSim.flashTimer !== null) {
        clearTimeout(bubbleSim.flashTimer);
      }
      bubbleSim.flashBlankKey = activeBlankKey;
      renderBubbleSentenceBox(step, filledMap, activeBlankKey);
      bubbleSim.flashTimer = setTimeout(() => {
        bubbleSim.flashBlankKey = null;
        bubbleSim.flashTimer = null;
        if (state.activeGame === GAME_MODES.BUBBLE && !getCurrentQState().isCompleted) {
          const curMeta = getCurrentMeta();
          const curQState = getCurrentQState();
          const curStep = curMeta.steps[curQState.currentStepIndex];
          if (curStep) {
            const curFilled = curQState.filledBlanks[curStep.id] || {};
            renderBubbleSentenceBox(curStep, curFilled, getActiveBlankKey(curStep, curFilled));
          }
        }
      }, 550);
    }
  }

  function spawnBubblesForStep(step, filledMap, qState) {
    dom.bubbleLayer.innerHTML = "";
    bubbleSim.bubbles = [];
    bubbleSim.projectile = null;

    const usedIds = new Set(Object.values(filledMap).map((entry) => entry.keywordId));
    const orderedIds = ensureWordBankOrder(qState, step, step.keywords);
    const keywordById = new Map(step.keywords.map((k) => [k.id, k]));
    const pendingKeywords = orderedIds
      .map((id) => keywordById.get(id))
      .filter((kw) => kw && !usedIds.has(kw.id));

    if (pendingKeywords.length === 0) {
      const doneMsg = document.createElement("div");
      doneMsg.className = "bubble-arena-empty";
      doneMsg.textContent = "Đã hoàn thành câu này.";
      dom.bubbleLayer.appendChild(doneMsg);
      return;
    }

    const arenaW = Math.max(dom.bubbleArena.clientWidth, 320);
    const arenaH = Math.max(dom.bubbleArena.clientHeight, 260);
    const dangerY = Math.max(120, arenaH - 66);
    const count = pendingKeywords.length;
    const shuffledPalettes = shuffleArray(BUBBLE_PALETTES);

    pendingKeywords.forEach((kw, idx) => {
      const palette = shuffledPalettes[idx % shuffledPalettes.length];
      const el = document.createElement("div");
      el.className = "bubble-node";
      el.textContent = kw.answer;
      el.style.setProperty("--bubble-tint", palette.tint);
      el.style.setProperty("--bubble-deep", palette.deep);
      el.style.setProperty("--bubble-border", palette.border);
      el.style.setProperty("--bubble-glow", palette.glow);

      dom.bubbleLayer.appendChild(el);
      const w = el.offsetWidth || 120;
      const h = el.offsetHeight || 44;

      const laneRatio = (idx % 3 === 0 ? 0.22 : idx % 3 === 1 ? 0.72 : 0.47);
      const jitter = (Math.random() - 0.5) * 40;
      const maxX = Math.max(10, arenaW - w - 10);
      const x = Math.min(maxX, Math.max(10, arenaW * laneRatio - w / 2 + jitter));

      const usableH = Math.max(60, dangerY - h - 56);
      const yStep = usableH / Math.max(count, 1);
      const y = Math.min(dangerY - h - 24, 14 + idx * Math.min(yStep, 76));

      const speedX = (Math.random() < 0.5 ? -1 : 1) * (12 + Math.random() * 14);
      const speedY = 10 + Math.random() * 7;

      el.style.transform = `translate3d(${x.toFixed(1)}px, ${y.toFixed(1)}px, 0)`;

      bubbleSim.bubbles.push({
        keyword: kw,
        el,
        x,
        y,
        w,
        h,
        vx: speedX,
        vy: speedY,
        popped: false
      });
    });
  }

  function stepBubbleLoop(ts) {
    if (state.activeGame !== GAME_MODES.BUBBLE) {
      bubbleSim.rafId = null;
      return;
    }

    const qState = getCurrentQState();
    if (!qState || qState.isCompleted) {
      bubbleSim.rafId = null;
      return;
    }

    const dt = bubbleSim.lastTs ? Math.min((ts - bubbleSim.lastTs) / 1000, 0.05) : 0.016;
    bubbleSim.lastTs = ts;

    const arenaW = dom.bubbleArena.clientWidth;
    const arenaH = dom.bubbleArena.clientHeight;
    if (arenaW > 0 && arenaH > 0) {
      if (dom.bubbleFxCanvas.width !== arenaW || dom.bubbleFxCanvas.height !== arenaH) {
        dom.bubbleFxCanvas.width = arenaW;
        dom.bubbleFxCanvas.height = arenaH;
      }

      const dangerY = arenaH - 66;
      const cannonX = arenaW / 2;
      const cannonY = arenaH - 34;

      const active = bubbleSim.bubbles.filter((b) => !b.popped);

      // Move bubbles gently downward with wall bounce and soft separation
      for (const b of active) {
        b.x += b.vx * dt;
        b.y += b.vy * dt;

        const maxX = Math.max(8, arenaW - b.w - 8);
        if (b.x <= 8) {
          b.x = 8;
          b.vx = Math.abs(b.vx);
        } else if (b.x >= maxX) {
          b.x = maxX;
          b.vx = -Math.abs(b.vx);
        }

        if (b.y + b.h >= dangerY - 10) {
          b.y = 8;
        }
      }

      for (let i = 0; i < active.length; i += 1) {
        for (let j = i + 1; j < active.length; j += 1) {
          const a = active[i];
          const b = active[j];
          const ax = a.x + a.w / 2;
          const ay = a.y + a.h / 2;
          const bx = b.x + b.w / 2;
          const by = b.y + b.h / 2;
          const minDx = (a.w + b.w) / 2 + 8;
          const minDy = (a.h + b.h) / 2 + 16;
          const dx = ax - bx;
          const dy = ay - by;

          if (Math.abs(dx) < minDx && Math.abs(dy) < minDy) {
            const pushX = (minDx - Math.abs(dx)) * 0.08 * (dx >= 0 ? 1 : -1);
            const pushY = (minDy - Math.abs(dy)) * 0.08 * (dy >= 0 ? 1 : -1);
            a.x = Math.min(Math.max(8, a.x + pushX), Math.max(8, arenaW - a.w - 8));
            b.x = Math.min(Math.max(8, b.x - pushX), Math.max(8, arenaW - b.w - 8));
            a.y = Math.max(8, a.y + pushY);
            b.y = Math.max(8, b.y - pushY);
          }
        }
      }

      for (const b of active) {
        b.el.style.transform = `translate3d(${b.x.toFixed(1)}px, ${b.y.toFixed(1)}px, 0)`;
      }

      // Update projectile with sub-stepping so fast shots never skip thin bubbles
      if (bubbleSim.projectile) {
        const p = bubbleSim.projectile;
        const totalDist = Math.hypot(p.vx * dt, p.vy * dt);
        const steps = Math.max(1, Math.ceil(totalDist / 8));
        const subDt = dt / steps;
        let hitBubble = null;

        for (let s = 0; s < steps; s += 1) {
          p.x += p.vx * subDt;
          p.y += p.vy * subDt;

          if (p.x - p.radius <= 0) {
            p.x = p.radius;
            p.vx = Math.abs(p.vx);
          } else if (p.x + p.radius >= arenaW) {
            p.x = arenaW - p.radius;
            p.vx = -Math.abs(p.vx);
          }

          for (const b of active) {
            const closestX = Math.max(b.x, Math.min(p.x, b.x + b.w));
            const closestY = Math.max(b.y, Math.min(p.y, b.y + b.h));
            const distSq = (p.x - closestX) ** 2 + (p.y - closestY) ** 2;
            if (distSq <= p.radius ** 2) {
              hitBubble = b;
              break;
            }
          }

          if (hitBubble || p.y + p.radius < 0) {
            break;
          }
        }

        if (hitBubble) {
          bubbleSim.projectile = null;
          handleBubbleHit(hitBubble);
        } else if (p.y + p.radius < 0) {
          bubbleSim.projectile = null;
        }
      }

      // Draw aim line, descending arrows, and active projectile
      const ctx = dom.bubbleFxCanvas.getContext("2d");
      if (ctx) {
        ctx.clearRect(0, 0, arenaW, arenaH);

        // Subtle dashed aim trajectory
        ctx.save();
        ctx.strokeStyle = "rgba(147, 197, 253, 0.35)";
        ctx.lineWidth = 1.5;
        ctx.setLineDash([6, 6]);
        ctx.beginPath();
        ctx.moveTo(cannonX, cannonY);

        let rayX = cannonX;
        let rayY = cannonY;
        let rayDx = Math.cos(bubbleSim.aimAngle);
        let rayDy = Math.sin(bubbleSim.aimAngle);
        let remaining = Math.min(arenaH * 0.72, 420);

        for (let bounce = 0; bounce < 2 && remaining > 0; bounce += 1) {
          let tWall = Infinity;
          if (rayDx > 0.0001) {
            tWall = (arenaW - 9 - rayX) / rayDx;
          } else if (rayDx < -0.0001) {
            tWall = (9 - rayX) / rayDx;
          }
          const seg = Math.min(remaining, Math.max(0, tWall));
          rayX += rayDx * seg;
          rayY += rayDy * seg;
          ctx.lineTo(rayX, rayY);
          remaining -= seg;
          rayDx = -rayDx;
          if (rayY <= 0) break;
        }
        ctx.stroke();
        ctx.restore();

        // Downward arrow indicator beneath each bubble
        ctx.save();
        ctx.fillStyle = "rgba(148, 163, 184, 0.55)";
        ctx.font = "600 13px sans-serif";
        ctx.textAlign = "center";
        for (const b of active) {
          if (b.y + b.h + 18 < dangerY) {
            ctx.fillText("↓", b.x + b.w / 2, b.y + b.h + 15);
          }
        }
        ctx.restore();

        // Active projectile orb
        if (bubbleSim.projectile) {
          const p = bubbleSim.projectile;
          ctx.save();
          const grad = ctx.createRadialGradient(p.x - 2, p.y - 2, 1, p.x, p.y, p.radius);
          grad.addColorStop(0, "#ffffff");
          grad.addColorStop(0.55, "#93c5fd");
          grad.addColorStop(1, "#6366f1");
          ctx.fillStyle = grad;
          ctx.shadowColor = "rgba(129, 140, 248, 0.8)";
          ctx.shadowBlur = 12;
          ctx.beginPath();
          ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }
      }
    }

    bubbleSim.rafId = requestAnimationFrame(stepBubbleLoop);
  }

  function renderBubbleStage() {
    const meta = getCurrentMeta();
    const qState = getCurrentQState();

    if (meta.steps.length === 0) {
      stopBubbleArena();
      dom.bubbleSentenceBox.innerHTML =
        '<div class="status-message">Đề bài này chưa có câu luyện tập.</div>';
      return;
    }

    const step = meta.steps[qState.currentStepIndex];
    const filledMap = qState.filledBlanks[step.id] || {};
    const activeBlankKey = getActiveBlankKey(step, filledMap);
    const stepKey = `${meta.question.id}:${step.id}`;

    renderBubbleSentenceBox(step, filledMap, activeBlankKey);

    if (bubbleSim.stepKey !== stepKey) {
      stopBubbleArena();
      bubbleSim.stepKey = stepKey;
      bubbleSim.aimAngle = -Math.PI / 2;
      dom.bubbleCannon.style.transform = "rotate(0deg)";

      requestAnimationFrame(() => {
        if (state.activeGame !== GAME_MODES.BUBBLE || bubbleSim.stepKey !== stepKey) return;
        spawnBubblesForStep(step, filledMap, qState);
        bubbleSim.lastTs = 0;
        bubbleSim.rafId = requestAnimationFrame(stepBubbleLoop);
      });
    }
  }

  function render() {
    if (!state.activeGame) {
      stopBubbleArena();
      document.body.classList.remove("mode-bubble");
      dom.homeScreen.hidden = false;
      dom.appShell.hidden = true;
      return;
    }

    const isBubble = state.activeGame === GAME_MODES.BUBBLE;
    document.body.classList.toggle("mode-bubble", isBubble);

    dom.homeScreen.hidden = true;
    dom.appShell.hidden = false;
    renderHeader();

    const qState = getCurrentQState();
    if (isBubble && !qState.isCompleted) {
      dom.lyricsContainer.hidden = true;
      dom.bubbleStage.hidden = false;
      dom.wordBank.hidden = true;
      renderBubbleStage();
    } else {
      stopBubbleArena();
      dom.bubbleStage.hidden = true;
      dom.lyricsContainer.hidden = false;
      dom.wordBank.hidden = isBubble;
      renderLyrics();
    }

    renderFooter();
  }

  /* ---------------- Event Binding ---------------- */

  function enterGame(mode) {
    cancelAutoAdvance();
    state.activeGame = mode;
    lastScrolledStepKey = null;
    saveState();
    render();
  }

  function bindEvents() {
    dom.startKeywordBtn.addEventListener("click", () => enterGame(GAME_MODES.KEYWORD));
    dom.startBuilderBtn.addEventListener("click", () => enterGame(GAME_MODES.BUILDER));
    dom.startBubbleBtn.addEventListener("click", () => enterGame(GAME_MODES.BUBBLE));

    dom.bubbleArena.addEventListener("pointermove", (event) => {
      if (state.activeGame !== GAME_MODES.BUBBLE) return;
      updateCannonAimFromClient(event.clientX, event.clientY);
    });

    dom.bubbleArena.addEventListener("pointerdown", (event) => {
      if (state.activeGame !== GAME_MODES.BUBBLE) return;
      fireBubbleProjectile(event.clientX, event.clientY);
    });

    dom.backHomeBtn.addEventListener("click", () => {
      cancelAutoAdvance();
      stopBubbleArena();
      state.activeGame = null;
      lastScrolledStepKey = null;
      saveState();
      render();
    });

    dom.questionSelect.addEventListener("change", (event) => {
      cancelAutoAdvance();
      const modeState = getActiveModeState();
      modeState.activeQuestionId = event.target.value;
      lastScrolledStepKey = null;
      saveState();
      render();
    });

    dom.prevBtn.addEventListener("click", () => {
      cancelAutoAdvance();
      const meta = getCurrentMeta();
      const qState = getCurrentQState();

      if (qState.isCompleted && meta.steps.length > 0) {
        qState.isCompleted = false;
        qState.currentStepIndex = meta.steps.length - 1;
      } else if (qState.currentStepIndex > 0) {
        qState.currentStepIndex -= 1;
      } else {
        return;
      }

      lastScrolledStepKey = null;
      saveState();
      render();
    });

    dom.nextBtn.addEventListener("click", () => {
      cancelAutoAdvance();
      const meta = getCurrentMeta();
      const qState = getCurrentQState();
      const step = meta.steps[qState.currentStepIndex];
      if (!step) return;

      if (!qState.completedStepIds.includes(step.id)) return;

      if (qState.currentStepIndex < meta.steps.length - 1) {
        qState.currentStepIndex += 1;
      } else {
        qState.isCompleted = true;
      }

      lastScrolledStepKey = null;
      saveState();
      render();
    });

    dom.resetBtn.addEventListener("click", () => {
      const mode = getActiveMode();
      const modeState = getActiveModeState();
      const meta = getCurrentMeta();
      const modeNames = {
        [GAME_MODES.KEYWORD]: "Keyword Completion",
        [GAME_MODES.BUILDER]: "Sentence Builder",
        [GAME_MODES.BUBBLE]: "Bubble Shooter"
      };
      const gameName = modeNames[mode] || "Study Game";

      const confirmed = window.confirm(
        `Bạn có chắc muốn đặt lại tiến độ Câu ${meta.question.number} trong ${gameName} không?`
      );
      if (!confirmed) return;

      cancelAutoAdvance();
      stopBubbleArena();
      modeState.questionStates[meta.question.id] = createEmptyQuestionState();
      lastScrolledStepKey = null;
      saveState();
      render();
    });
  }

  function showLoadError(message) {
    dom.homeScreen.hidden = true;
    dom.appShell.hidden = false;
    dom.questionPrompt.textContent = "Không thể tải dữ liệu.";
    dom.lyricsContainer.innerHTML = `<div class="status-message status-message--error">${message}</div>`;
    dom.wordBank.innerHTML = "";
    dom.prevBtn.disabled = true;
    dom.nextBtn.disabled = true;
    dom.resetBtn.disabled = true;
  }

  async function init() {
    try {
      const response = await fetch("./questions.json");
      if (!response.ok) {
        throw new Error(`HTTP ${response.status}`);
      }

      const data = await response.json();
      if (!data || !Array.isArray(data.questions) || data.questions.length === 0) {
        throw new Error("Dữ liệu questions.json không hợp lệ hoặc rỗng.");
      }

      appData = data;
      questionMetaByMode[GAME_MODES.KEYWORD] = new Map();
      questionMetaByMode[GAME_MODES.BUILDER] = new Map();
      questionMetaByMode[GAME_MODES.BUBBLE] = new Map();

      for (const q of appData.questions) {
        const kwSteps = collectKeywordSteps(q.sections);
        const kwMap = new Map();
        kwSteps.forEach((step, idx) => {
          for (const s of step.sentences) {
            kwMap.set(s.id, idx);
          }
        });
        questionMetaByMode[GAME_MODES.KEYWORD].set(q.id, {
          question: q,
          steps: kwSteps,
          sentenceToStepIndex: kwMap
        });
        questionMetaByMode[GAME_MODES.BUBBLE].set(q.id, {
          question: q,
          steps: kwSteps,
          sentenceToStepIndex: kwMap
        });

        const builderSteps = collectBuilderSteps(q.sections);
        const builderMap = new Map();
        builderSteps.forEach((step, idx) => {
          for (const s of step.sentences) {
            builderMap.set(s.id, idx);
          }
        });
        questionMetaByMode[GAME_MODES.BUILDER].set(q.id, {
          question: q,
          steps: builderSteps,
          sentenceToStepIndex: builderMap
        });
      }

      loadState();
      renderQuestionOptions();
      bindEvents();
      render();
    } catch (error) {
      showLoadError(
        `Lỗi tải dữ liệu từ ./questions.json (${error.message}). Nếu bạn mở trực tiếp bằng file://, hãy chạy qua Live Server hoặc GitHub Pages.`
      );
    }
  }

  init();
})();
