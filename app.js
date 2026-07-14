(() => {
  "use strict";

  const DEFAULT_PROJECT = {
    name: "Untitled Project",
    html: `<main>
  <h1>Hello from PocketJS</h1>
  <p>Edit the files, then press Run.</p>
  <button id="helloBtn">Click me</button>
</main>`,
    css: `body {
  font-family: system-ui, sans-serif;
  padding: 24px;
  background: #f4f7fb;
  color: #172033;
}

button {
  padding: 10px 16px;
  border: 0;
  border-radius: 8px;
  background: #2563eb;
  color: white;
}`,
    js: `const button = document.getElementById("helloBtn");

button.addEventListener("click", () => {
  console.log("Button clicked!");
  button.textContent = "It works!";
});`,
    updatedAt: Date.now()
  };

  const STORAGE_KEY = "pocketjs-projects-v1";
  const SETTINGS_KEY = "pocketjs-settings-v1";

  const editor = document.getElementById("editor");
  const lineNumbers = document.getElementById("lineNumbers");
  const preview = document.getElementById("preview");
  const consolePanel = document.getElementById("console");
  const autocomplete = document.getElementById("autocomplete");
  const projectNameLabel = document.getElementById("projectNameLabel");
  const projectNameInput = document.getElementById("projectNameInput");
  const drawer = document.getElementById("drawer");
  const toast = document.getElementById("toast");
  const projectList = document.getElementById("projectList");

  let currentFile = "html";
  let currentProject = structuredCloneSafe(DEFAULT_PROJECT);
  let currentProjectId = null;
  let autoRunTimer = null;
  let suggestions = [];
  let selectedSuggestion = 0;
  let completionRange = null;

  const JS_KEYWORDS = [
    "const", "let", "var", "function", "return", "if", "else", "for", "while",
    "do", "switch", "case", "break", "continue", "try", "catch", "finally",
    "throw", "class", "extends", "new", "this", "super", "import", "export",
    "async", "await", "true", "false", "null", "undefined", "typeof", "instanceof",
    "in", "of", "delete", "yield", "static", "get", "set"
  ];

  const GLOBALS = [
    "console", "document", "window", "localStorage", "sessionStorage", "fetch",
    "setTimeout", "setInterval", "clearTimeout", "clearInterval", "JSON", "Math",
    "Date", "Array", "Object", "String", "Number", "Boolean", "Map", "Set",
    "Promise", "Error", "RegExp", "URL", "URLSearchParams", "navigator", "location",
    "alert", "confirm", "prompt", "requestAnimationFrame"
  ];

  const SNIPPETS = {
    "log": 'console.log();',
    "func": 'function name() {\n  \n}',
    "arrow": 'const name = () => {\n  \n};',
    "if": 'if (condition) {\n  \n}',
    "for": 'for (let i = 0; i < items.length; i++) {\n  \n}',
    "foreach": 'items.forEach((item) => {\n  \n});',
    "event": 'element.addEventListener("click", () => {\n  \n});',
    "query": 'document.querySelector("");',
    "id": 'document.getElementById("");',
    "class": 'class Name {\n  constructor() {\n    \n  }\n}'
  };

  const MEMBER_COMPLETIONS = {
    console: ["log", "warn", "error", "info", "table", "clear", "time", "timeEnd"],
    document: ["getElementById", "querySelector", "querySelectorAll", "createElement",
      "addEventListener", "body", "head", "title", "forms", "images"],
    window: ["addEventListener", "innerWidth", "innerHeight", "location", "history",
      "localStorage", "setTimeout", "setInterval", "requestAnimationFrame"],
    Math: ["random", "floor", "ceil", "round", "max", "min", "abs", "pow", "sqrt", "PI"],
    JSON: ["parse", "stringify"],
    Array: ["isArray", "from", "of"],
    Object: ["keys", "values", "entries", "assign", "create", "freeze"],
    String: ["fromCharCode", "raw"],
    Date: ["now", "parse", "UTC"]
  };

  function structuredCloneSafe(value) {
    return JSON.parse(JSON.stringify(value));
  }

  function getProjects() {
    try {
      return JSON.parse(localStorage.getItem(STORAGE_KEY)) || {};
    } catch {
      return {};
    }
  }

  function setProjects(projects) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(projects));
  }

  function getSettings() {
    try {
      return Object.assign({ autoRun: true, fontSize: 16, wordWrap: true },
        JSON.parse(localStorage.getItem(SETTINGS_KEY)) || {});
    } catch {
      return { autoRun: true, fontSize: 16, wordWrap: true };
    }
  }

  function saveSettings(settings) {
    localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings));
  }

  function showToast(message) {
    toast.textContent = message;
    toast.classList.remove("hidden");
    clearTimeout(showToast.timer);
    showToast.timer = setTimeout(() => toast.classList.add("hidden"), 1800);
  }

  function syncEditorToProject() {
    currentProject[currentFile] = editor.value;
    currentProject.updatedAt = Date.now();
  }

  function loadCurrentFile() {
    editor.value = currentProject[currentFile] || "";
    projectNameLabel.textContent = currentProject.name;
    projectNameInput.value = currentProject.name;
    updateLineNumbers();
    hideAutocomplete();
    editor.focus();
  }

  function switchFile(file) {
    syncEditorToProject();
    currentFile = file;
    document.querySelectorAll(".tab").forEach(tab => {
      tab.classList.toggle("active", tab.dataset.file === file);
    });
    loadCurrentFile();
  }

  function updateLineNumbers() {
    const count = Math.max(1, editor.value.split("\n").length);
    lineNumbers.textContent = Array.from({ length: count }, (_, i) => i + 1).join("\n");
    lineNumbers.scrollTop = editor.scrollTop;
  }

  function buildSrcdoc() {
    syncEditorToProject();
    const bridge = `
<script>
(() => {
  const send = (type, values) => {
    parent.postMessage({
      source: "pocketjs-preview",
      type,
      values: values.map(value => {
        try {
          if (typeof value === "string") return value;
          return JSON.stringify(value, null, 2);
        } catch {
          return String(value);
        }
      })
    }, "*");
  };

  ["log", "info", "warn", "error"].forEach(type => {
    const original = console[type];
    console[type] = (...values) => {
      send(type, values);
      original.apply(console, values);
    };
  });

  window.addEventListener("error", event => {
    send("error", [event.message + " at line " + event.lineno]);
  });

  window.addEventListener("unhandledrejection", event => {
    send("error", ["Unhandled promise rejection:", event.reason]);
  });
})();
<\/script>`;

    return `<!DOCTYPE html>
<html>
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<style>${currentProject.css}</style>
</head>
<body>
${currentProject.html}
${bridge}
<script>
try {
${currentProject.js}
} catch (error) {
  console.error(error.stack || error.message || String(error));
}
<\/script>
</body>
</html>`;
  }

  function runProject() {
    consolePanel.textContent = "";
    preview.srcdoc = buildSrcdoc();
    showToast("Project running");
  }

  function scheduleRun() {
    const settings = getSettings();
    if (!settings.autoRun) return;
    clearTimeout(autoRunTimer);
    autoRunTimer = setTimeout(runProject, 650);
  }

  function appendConsole(type, values) {
    const prefix = {
      log: "›",
      info: "ℹ",
      warn: "⚠",
      error: "✕"
    }[type] || "›";
    consolePanel.textContent += `${prefix} ${values.join(" ")}\n`;
    consolePanel.scrollTop = consolePanel.scrollHeight;
  }

  window.addEventListener("message", event => {
    if (event.data?.source !== "pocketjs-preview") return;
    appendConsole(event.data.type, event.data.values || []);
  });

  function saveProject(forceNew = false) {
    syncEditorToProject();
    const name = projectNameInput.value.trim() || currentProject.name || "Untitled Project";
    currentProject.name = name;
    currentProject.updatedAt = Date.now();

    const projects = getProjects();
    if (!currentProjectId || forceNew) {
      currentProjectId = crypto.randomUUID ? crypto.randomUUID() : String(Date.now());
    }
    projects[currentProjectId] = structuredCloneSafe(currentProject);
    setProjects(projects);
    projectNameLabel.textContent = currentProject.name;
    renderProjectList();
    showToast("Project saved");
  }

  function loadProject(id) {
    const projects = getProjects();
    if (!projects[id]) return;
    syncEditorToProject();
    currentProjectId = id;
    currentProject = structuredCloneSafe(projects[id]);
    loadCurrentFile();
    runProject();
    drawer.classList.add("hidden");
    showToast("Project loaded");
  }

  function newProject() {
    syncEditorToProject();
    currentProjectId = null;
    currentProject = structuredCloneSafe(DEFAULT_PROJECT);
    currentProject.name = "Untitled Project";
    loadCurrentFile();
    runProject();
    showToast("New project created");
  }

  function deleteProject() {
    if (!currentProjectId) {
      showToast("This project has not been saved");
      return;
    }
    if (!confirm(`Delete "${currentProject.name}"?`)) return;
    const projects = getProjects();
    delete projects[currentProjectId];
    setProjects(projects);
    newProject();
    renderProjectList();
  }

  function exportProject() {
    syncEditorToProject();
    const payload = {
      app: "PocketJS",
      version: 1,
      project: currentProject
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: "application/json" });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = `${safeFilename(currentProject.name)}.pocketjs.json`;
    anchor.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast("Project exported");
  }

  function safeFilename(name) {
    return (name || "project").replace(/[^\w\-]+/g, "_").slice(0, 60);
  }

  async function importProject(file) {
    try {
      const data = JSON.parse(await file.text());
      const project = data.project || data;
      if (!project.html || project.css === undefined || project.js === undefined) {
        throw new Error("Not a valid PocketJS project");
      }
      currentProject = {
        name: project.name || "Imported Project",
        html: String(project.html),
        css: String(project.css),
        js: String(project.js),
        updatedAt: Date.now()
      };
      currentProjectId = null;
      loadCurrentFile();
      runProject();
      saveProject(true);
      showToast("Project imported");
    } catch (error) {
      alert(error.message);
    }
  }

  function renderProjectList() {
    const projects = getProjects();
    const entries = Object.entries(projects).sort((a, b) =>
      (b[1].updatedAt || 0) - (a[1].updatedAt || 0)
    );

    projectList.innerHTML = "";
    if (!entries.length) {
      projectList.innerHTML = `<p style="color:var(--muted)">No saved projects yet.</p>`;
      return;
    }

    entries.forEach(([id, project]) => {
      const card = document.createElement("div");
      card.className = "project-card";
      const date = new Date(project.updatedAt || Date.now()).toLocaleString();
      card.innerHTML = `
        <div>
          <strong></strong>
          <small></small>
        </div>
        <button>Open</button>`;
      card.querySelector("strong").textContent = project.name;
      card.querySelector("small").textContent = date;
      card.querySelector("button").addEventListener("click", () => loadProject(id));
      projectList.appendChild(card);
    });
  }

  function getCustomIdentifiers(code) {
    const found = new Set();
    const patterns = [
      /\b(?:const|let|var|function|class)\s+([A-Za-z_$][\w$]*)/g,
      /\bfunction\s+\w*\s*\(([^)]*)\)/g,
      /\(([^)]*)\)\s*=>/g
    ];

    let match;
    while ((match = patterns[0].exec(code))) found.add(match[1]);
    for (let i = 1; i < patterns.length; i++) {
      while ((match = patterns[i].exec(code))) {
        match[1].split(",").map(v => v.trim()).filter(Boolean).forEach(v => {
          const name = v.match(/[A-Za-z_$][\w$]*/)?.[0];
          if (name) found.add(name);
        });
      }
    }
    return [...found];
  }

  function findObjectProperties(code, objectName) {
    const escaped = objectName.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const regex = new RegExp(`(?:const|let|var)\\s+${escaped}\\s*=\\s*\\{([\\s\\S]*?)\\}`, "m");
    const match = code.match(regex);
    if (!match) return [];
    const props = [];
    const propRegex = /(?:^|,|\n)\s*([A-Za-z_$][\w$]*)\s*:/g;
    let prop;
    while ((prop = propRegex.exec(match[1]))) props.push(prop[1]);
    return props;
  }

  function getCompletionContext() {
    const position = editor.selectionStart;
    const before = editor.value.slice(0, position);
    const memberMatch = before.match(/([A-Za-z_$][\w$]*)\.([A-Za-z_$][\w$]*)?$/);
    if (memberMatch) {
      const objectName = memberMatch[1];
      const prefix = memberMatch[2] || "";
      return {
        type: "member",
        objectName,
        prefix,
        start: position - prefix.length,
        end: position
      };
    }

    const wordMatch = before.match(/[A-Za-z_$][\w$]*$/);
    const prefix = wordMatch ? wordMatch[0] : "";
    return {
      type: "word",
      prefix,
      start: position - prefix.length,
      end: position
    };
  }

  function buildSuggestions(context) {
    if (currentFile !== "js") return [];
    const code = currentProject.js === editor.value ? editor.value : editor.value;

    if (context.type === "member") {
      let choices = MEMBER_COMPLETIONS[context.objectName] || findObjectProperties(code, context.objectName);
      return choices
        .filter(item => item.toLowerCase().startsWith(context.prefix.toLowerCase()))
        .slice(0, 30)
        .map(label => ({ label, insert: label, type: "property" }));
    }

    if (!context.prefix) return [];
    const identifiers = getCustomIdentifiers(code);
    const all = [
      ...identifiers.map(label => ({ label, insert: label, type: "variable" })),
      ...Object.keys(SNIPPETS).map(label => ({ label, insert: SNIPPETS[label], type: "snippet" })),
      ...JS_KEYWORDS.map(label => ({ label, insert: label, type: "keyword" })),
      ...GLOBALS.map(label => ({ label, insert: label, type: "global" }))
    ];

    const unique = new Map();
    all.forEach(item => {
      if (item.label.toLowerCase().startsWith(context.prefix.toLowerCase())) {
        unique.set(`${item.label}:${item.type}`, item);
      }
    });
    return [...unique.values()].slice(0, 40);
  }

  function showAutocomplete() {
    syncEditorToProject();
    const context = getCompletionContext();
    suggestions = buildSuggestions(context);
    completionRange = context;

    if (!suggestions.length) {
      hideAutocomplete();
      return;
    }

    selectedSuggestion = 0;
    autocomplete.innerHTML = "";
    suggestions.forEach((item, index) => {
      const row = document.createElement("div");
      row.className = `suggestion${index === 0 ? " selected" : ""}`;
      row.innerHTML = `<span></span><small></small>`;
      row.querySelector("span").textContent = item.label;
      row.querySelector("small").textContent = item.type;
      row.addEventListener("pointerdown", event => {
        event.preventDefault();
        acceptSuggestion(index);
      });
      autocomplete.appendChild(row);
    });
    autocomplete.classList.remove("hidden");
  }

  function hideAutocomplete() {
    autocomplete.classList.add("hidden");
    suggestions = [];
    completionRange = null;
  }

  function acceptSuggestion(index = selectedSuggestion) {
    const item = suggestions[index];
    if (!item || !completionRange) return;
    const start = completionRange.start;
    const end = completionRange.end;
    const before = editor.value.slice(0, start);
    const after = editor.value.slice(end);
    editor.value = before + item.insert + after;

    let cursor = start + item.insert.length;
    const marker = item.insert.indexOf("condition");
    if (marker >= 0) {
      editor.setSelectionRange(start + marker, start + marker + "condition".length);
    } else if (item.insert.includes('""')) {
      cursor = start + item.insert.indexOf('""') + 1;
      editor.setSelectionRange(cursor, cursor);
    } else {
      editor.setSelectionRange(cursor, cursor);
    }

    syncEditorToProject();
    updateLineNumbers();
    hideAutocomplete();
    scheduleRun();
    editor.focus();
  }

  function moveSuggestion(direction) {
    if (autocomplete.classList.contains("hidden")) return;
    selectedSuggestion = (selectedSuggestion + direction + suggestions.length) % suggestions.length;
    autocomplete.querySelectorAll(".suggestion").forEach((row, index) => {
      row.classList.toggle("selected", index === selectedSuggestion);
    });
    autocomplete.children[selectedSuggestion]?.scrollIntoView({ block: "nearest" });
  }

  function insertText(text) {
    const start = editor.selectionStart;
    const end = editor.selectionEnd;
    editor.setRangeText(text, start, end, "end");
    editor.dispatchEvent(new Event("input"));
    editor.focus();
  }

  editor.addEventListener("input", () => {
    syncEditorToProject();
    updateLineNumbers();
    scheduleRun();
    showAutocomplete();
  });

  editor.addEventListener("scroll", () => {
    lineNumbers.scrollTop = editor.scrollTop;
  });

  editor.addEventListener("keydown", event => {
    if (!autocomplete.classList.contains("hidden")) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        moveSuggestion(1);
        return;
      }
      if (event.key === "ArrowUp") {
        event.preventDefault();
        moveSuggestion(-1);
        return;
      }
      if (event.key === "Enter" || event.key === "Tab") {
        event.preventDefault();
        acceptSuggestion();
        return;
      }
      if (event.key === "Escape") {
        hideAutocomplete();
        return;
      }
    }

    if (event.key === "Tab") {
      event.preventDefault();
      insertText("  ");
      return;
    }

    if (event.key === "Enter") {
      const before = editor.value.slice(0, editor.selectionStart);
      const line = before.split("\n").pop() || "";
      const indent = line.match(/^\s*/)?.[0] || "";
      const extra = /[{[(]\s*$/.test(line) ? "  " : "";
      event.preventDefault();
      insertText("\n" + indent + extra);
      return;
    }

  });


  const AUTO_PAIRS = {
    "(": ")",
    "[": "]",
    "{": "}",
    '"': '"',
    "'": "'",
    "`": "`"
  };

  const CLOSING_CHARACTERS = new Set(Object.values(AUTO_PAIRS));

  editor.addEventListener("beforeinput", event => {
    if (event.inputType === "insertText" && event.data) {
      const typed = event.data;
      const start = editor.selectionStart;
      const end = editor.selectionEnd;
      const selectedText = editor.value.slice(start, end);
      const nextCharacter = editor.value.slice(start, start + 1);

      // Opening brackets and quotes insert their matching closing character.
      // Selected text is wrapped instead of replaced.
      if (AUTO_PAIRS[typed]) {
        event.preventDefault();
        const closing = AUTO_PAIRS[typed];
        editor.setRangeText(typed + selectedText + closing, start, end, "end");

        if (selectedText) {
          editor.setSelectionRange(start + 1, start + 1 + selectedText.length);
        } else {
          editor.setSelectionRange(start + 1, start + 1);
        }

        editor.dispatchEvent(new Event("input", { bubbles: true }));
        return;
      }

      // Typing a closing character when it is already ahead of the cursor
      // moves over it instead of inserting a duplicate.
      if (start === end && CLOSING_CHARACTERS.has(typed) && nextCharacter === typed) {
        event.preventDefault();
        editor.setSelectionRange(start + 1, start + 1);
      }
    }

    // Backspace between an empty pair removes both characters.
    if (event.inputType === "deleteContentBackward" && editor.selectionStart === editor.selectionEnd) {
      const cursor = editor.selectionStart;
      const previous = editor.value.slice(cursor - 1, cursor);
      const next = editor.value.slice(cursor, cursor + 1);

      if (AUTO_PAIRS[previous] === next) {
        event.preventDefault();
        editor.setRangeText("", cursor - 1, cursor + 1, "end");
        editor.dispatchEvent(new Event("input", { bubbles: true }));
      }
    }
  });

  editor.addEventListener("blur", () => {
    setTimeout(hideAutocomplete, 120);
  });

  document.querySelectorAll(".tab").forEach(tab =>
    tab.addEventListener("click", () => switchFile(tab.dataset.file))
  );

  document.querySelectorAll(".editor-toolbar [data-insert]").forEach(button =>
    button.addEventListener("click", () => insertText(button.dataset.insert))
  );

  document.getElementById("undoBtn").addEventListener("click", () => {
    editor.focus();
    document.execCommand("undo");
  });

  document.getElementById("redoBtn").addEventListener("click", () => {
    editor.focus();
    document.execCommand("redo");
  });

  document.getElementById("runBtn").addEventListener("click", runProject);
  document.getElementById("menuBtn").addEventListener("click", () => {
    renderProjectList();
    drawer.classList.remove("hidden");
  });
  document.getElementById("closeMenuBtn").addEventListener("click", () => drawer.classList.add("hidden"));

  document.getElementById("newProjectBtn").addEventListener("click", newProject);
  document.getElementById("saveProjectBtn").addEventListener("click", () => saveProject(false));
  document.getElementById("saveAsBtn").addEventListener("click", () => saveProject(true));
  document.getElementById("deleteProjectBtn").addEventListener("click", deleteProject);
  document.getElementById("exportBtn").addEventListener("click", exportProject);
  document.getElementById("importBtn").addEventListener("click", () => document.getElementById("importFile").click());
  document.getElementById("importFile").addEventListener("change", event => {
    const file = event.target.files?.[0];
    if (file) importProject(file);
    event.target.value = "";
  });

  projectNameInput.addEventListener("input", () => {
    currentProject.name = projectNameInput.value || "Untitled Project";
    projectNameLabel.textContent = currentProject.name;
  });

  document.querySelectorAll(".output-tab").forEach(tab => {
    tab.addEventListener("click", () => {
      document.querySelectorAll(".output-tab").forEach(t => t.classList.remove("active"));
      tab.classList.add("active");
      const showPreview = tab.dataset.panel === "preview";
      preview.classList.toggle("hidden", !showPreview);
      consolePanel.classList.toggle("hidden", showPreview);
    });
  });

  document.getElementById("clearConsoleBtn").addEventListener("click", () => {
    consolePanel.textContent = "";
  });

  const settings = getSettings();
  const autoRunToggle = document.getElementById("autoRunToggle");
  const fontSizeRange = document.getElementById("fontSizeRange");
  const wordWrapToggle = document.getElementById("wordWrapToggle");

  autoRunToggle.checked = settings.autoRun;
  fontSizeRange.value = settings.fontSize;
  wordWrapToggle.checked = settings.wordWrap;

  function applySettings() {
    const next = {
      autoRun: autoRunToggle.checked,
      fontSize: Number(fontSizeRange.value),
      wordWrap: wordWrapToggle.checked
    };
    editor.style.fontSize = `${next.fontSize}px`;
    lineNumbers.style.fontSize = `${next.fontSize}px`;
    editor.style.whiteSpace = next.wordWrap ? "pre-wrap" : "pre";
    saveSettings(next);
  }

  autoRunToggle.addEventListener("change", applySettings);
  fontSizeRange.addEventListener("input", applySettings);
  wordWrapToggle.addEventListener("change", applySettings);

  applySettings();
  loadCurrentFile();
  renderProjectList();
  runProject();

  if ("serviceWorker" in navigator) {
    window.addEventListener("load", () => {
      navigator.serviceWorker.register("./service-worker.js").catch(error => {
        console.warn("Service worker registration failed:", error);
      });
    });
  }
})();
