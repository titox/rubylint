"use strict";
(() => {
  var __defProp = Object.defineProperty;
  var __defProps = Object.defineProperties;
  var __getOwnPropDescs = Object.getOwnPropertyDescriptors;
  var __getOwnPropSymbols = Object.getOwnPropertySymbols;
  var __hasOwnProp = Object.prototype.hasOwnProperty;
  var __propIsEnum = Object.prototype.propertyIsEnumerable;
  var __defNormalProp = (obj, key, value) => key in obj ? __defProp(obj, key, { enumerable: true, configurable: true, writable: true, value }) : obj[key] = value;
  var __spreadValues = (a, b) => {
    for (var prop in b || (b = {}))
      if (__hasOwnProp.call(b, prop))
        __defNormalProp(a, prop, b[prop]);
    if (__getOwnPropSymbols)
      for (var prop of __getOwnPropSymbols(b)) {
        if (__propIsEnum.call(b, prop))
          __defNormalProp(a, prop, b[prop]);
      }
    return a;
  };
  var __spreadProps = (a, b) => __defProps(a, __getOwnPropDescs(b));
  var __objRest = (source, exclude) => {
    var target = {};
    for (var prop in source)
      if (__hasOwnProp.call(source, prop) && exclude.indexOf(prop) < 0)
        target[prop] = source[prop];
    if (source != null && __getOwnPropSymbols)
      for (var prop of __getOwnPropSymbols(source)) {
        if (exclude.indexOf(prop) < 0 && __propIsEnum.call(source, prop))
          target[prop] = source[prop];
      }
    return target;
  };

  // src/core/writing-style.ts
  var WRITING_STYLE = `WRITING STYLE (applies to every sentence you write):
- British English spelling and register (BBC style): behaviour, colour, organise.
- Short sentences. Everyday words. Friendly and direct, never gushing.
- No em dashes (\u2014). Use full stops or commas instead.
- No emoji.
- Never use: delve, intricate, tapestry, pivotal, underscore, landscape, foster, testament, enhance, crucial, encompassing, "valuable insight", "key turning point", "plays a vital role", "seamless".
- Avoid "Not X, but Y" constructions, lists forced into groups of three, vague "from X to Y" phrases, unattributed claims ("experts say"), and closing summaries ("Overall", "In summary").
- Say concrete things about this component. No filler, no hype.

`;

  // src/core/platform/prefs.ts
  var PLATFORM_ORDER = ["hig", "m3", "web"];
  var DEFAULT_PLATFORMS = ["web"];
  var PLATFORM_PREFS_KEY = "rubylint-platforms";
  function normalizePlatformPrefs(raw) {
    if (!Array.isArray(raw)) return [...DEFAULT_PLATFORMS];
    return PLATFORM_ORDER.filter((id) => raw.includes(id));
  }
  var KNOWLEDGE_PREF_KEY = "rubylint-design-knowledge";
  function normalizeKnowledgePref(raw) {
    return raw === true;
  }

  // src/core/states/plan.ts
  var STATE_PROP_RE = /^(state|states|status|interaction)$/i;
  function findStateProperty(props) {
    var _a;
    if (!props) return null;
    return (_a = Object.keys(props).find((k) => STATE_PROP_RE.test(k))) != null ? _a : null;
  }
  function parse(name) {
    if (!name.includes("=")) return [];
    return name.split(",").map((p) => p.split("=").map((x) => x.trim())).filter((p) => p.length === 2 && p[0]);
  }
  function withState(name, prop, value) {
    const parts = parse(name);
    const i = parts.findIndex(([k]) => k === prop);
    if (i >= 0) parts[i] = [prop, value];
    else parts.push([prop, value]);
    return parts.map(([k, v]) => `${k}=${v}`).join(", ");
  }
  var BASE_RE = /^(default|enabled|rest|normal|idle)$/i;
  function pickBaseIndex(names, prop) {
    if (prop) {
      const i = names.findIndex((n) => parse(n).some(([k, v]) => k === prop && BASE_RE.test(v)));
      if (i >= 0) return i;
    }
    return 0;
  }
  var STATE_WORDS = {
    Hover: ["hover", "hovered"],
    Focus: ["focus", "focused"],
    Pressed: ["pressed", "active"],
    Disabled: ["disabled"]
  };
  function stateTokenCandidates(varName, state) {
    const words2 = STATE_WORDS[state];
    const segs = varName.split("/");
    if (BASE_RE.test(segs[segs.length - 1])) {
      const stem = segs.slice(0, -1).join("/");
      return words2.map((w) => `${stem}/${w}`);
    }
    return words2.flatMap((w) => [`${varName}/${w}`, `${varName}-${w}`]);
  }

  // src/core/states/create-states.ts
  var RUBY_FOCUS = { r: 241 / 255, g: 42 / 255, b: 73 / 255 };
  var GAP = 24;
  async function createMissingStates(node, requests, deps) {
    const fail = (message) => requests.map((r) => ({ state: r.state, success: false, message }));
    if (!node) return fail("Component not found");
    if (node.type === "INSTANCE") return fail("Select the main component, not an instance, to add states");
    let set;
    if (node.type === "COMPONENT_SET") set = node;
    else if (node.type === "COMPONENT" && node.parent && node.parent.type === "COMPONENT_SET") set = node.parent;
    else if (node.type === "COMPONENT") {
      const original = node.name;
      node.name = "State=Default";
      set = deps.combineAsVariants(node);
      set.name = original;
    } else return fail("States can only be added to a component or component set");
    let props;
    try {
      props = set.variantGroupProperties;
    } catch (e) {
      props = void 0;
    }
    let prop = findStateProperty(props);
    if (!prop) {
      prop = "State";
      for (const child of set.children) child.name = withState(child.name, prop, "Default");
    }
    const variants = set.children.filter((c) => c.type === "COMPONENT");
    if (variants.length === 0) return fail("Component set has no variants");
    const bases = basesPerCombination(variants, prop);
    const existing = new Set(variants.map((v) => v.name));
    const vars = await deps.localColorVariables();
    const results = [];
    for (const req of requests) {
      const made = [];
      const details = [];
      for (const base of bases) {
        const name = withState(base.name, prop, req.state);
        if (existing.has(name)) continue;
        const copy = base.clone();
        set.appendChild(copy);
        copy.name = name;
        existing.add(name);
        place(set, copy, base);
        made.push(copy);
        details.push(req.mode === "styled" ? await style(copy, req.state, vars, deps) : { text: "plain copy \u2014 restyle it" });
      }
      if (!made.length) {
        results.push({ state: req.state, success: true, message: `${req.state} already exists` });
        continue;
      }
      const where = made.length === 1 ? made[0].name : `${made.length} variants`;
      results.push({ state: req.state, success: true, message: `Added ${req.state} to ${made.length === 1 ? "1 variant" : where} (${made.length === 1 ? where + ", " : ""}${summarise(req.state, details)})`, nodeId: made[0].id });
    }
    return results;
  }
  function basesPerCombination(variants, prop) {
    const groups = /* @__PURE__ */ new Map();
    for (const v of variants) {
      const key = withState(v.name, prop, "*");
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(v);
    }
    return [...groups.values()].map((g) => g[pickBaseIndex(g.map((v) => v.name), prop)]);
  }
  function summarise(state, details) {
    if (details.every((d) => d.swapped === void 0)) return details[0].text;
    const total = details.reduce((n, d) => {
      var _a;
      return n + ((_a = d.swapped) != null ? _a : 0);
    }, 0);
    const without = details.filter((d) => !d.swapped).length;
    const word = state.toLowerCase();
    if (!total) return `plain copy \u2014 no ${word} tokens found, restyle it`;
    const base = `${total} colour${total !== 1 ? "s" : ""} switched to ${word} tokens`;
    return without ? `${base}; ${without} variant${without !== 1 ? "s" : ""} had no ${word} tokens \u2014 restyle ${without !== 1 ? "them" : "it"}` : base;
  }
  function place(set, copy, base) {
    if (set.layoutMode && set.layoutMode !== "NONE") return;
    const sameRow = set.children.filter((c) => c !== copy && Math.abs(c.y - base.y) < Math.max(1, base.height / 2));
    const right = Math.max(...sameRow.map((c) => c.x + c.width));
    copy.x = right + GAP;
    copy.y = base.y;
    const needW = copy.x + copy.width + GAP;
    const needH = copy.y + copy.height + GAP;
    if (typeof set.resizeWithoutConstraints === "function" && (needW > set.width || needH > set.height)) {
      set.resizeWithoutConstraints(Math.max(set.width, needW), Math.max(set.height, needH));
    }
  }
  async function style(copy, state, vars, deps) {
    var _a;
    if (state === "Disabled") {
      copy.opacity = 0.4;
      return { text: "at 40% opacity" };
    }
    if (state === "Focus") {
      const ring = (_a = vars.find((v) => /focus/i.test(v.name) && /(ring|border|outline|stroke)/i.test(v.name))) != null ? _a : vars.find((v) => /focus/i.test(v.name));
      const paint = { type: "SOLID", color: RUBY_FOCUS };
      copy.strokes = [ring ? deps.bindColor(paint, ring) : paint];
      copy.strokeWeight = 2;
      copy.strokeAlign = "OUTSIDE";
      return { text: ring ? `with a 2px ${ring.name} ring` : "with a 2px #F12A49 ring (no focus token found)" };
    }
    const byKey = new Map(vars.map((v) => [`${v.variableCollectionId}|${v.name}`, v]));
    let swapped = 0;
    const visit = async (n) => {
      for (const key of ["fills", "strokes"]) {
        const list = n[key];
        if (!Array.isArray(list)) continue;
        let changed = false;
        const next = [];
        for (const p of list) {
          const id = p && p.boundVariables && p.boundVariables.color && p.boundVariables.color.id;
          const current = id ? await deps.getVariable(id) : null;
          const target = current && stateTokenCandidates(current.name, state).map((c) => byKey.get(`${current.variableCollectionId}|${c}`)).find(Boolean);
          if (target) {
            next.push(deps.bindColor(p, target));
            changed = true;
            swapped++;
          } else next.push(p);
        }
        if (changed) n[key] = next;
      }
      if (Array.isArray(n.children)) for (const c of n.children) await visit(c);
    };
    await visit(copy);
    return { text: "", swapped };
  }

  // src/core/a11y/aria.ts
  var APG = "https://www.w3.org/WAI/ARIA/apg/patterns/";
  var FOCUS = { state: "Focus", attr: "CSS :focus-visible ring (no ARIA attribute)" };
  var HOVER = { state: "Hover", attr: "CSS :hover only (no ARIA attribute)" };
  var ARIA = {
    button: {
      element: "<button>",
      role: "button (implicit)",
      states: [
        HOVER,
        FOCUS,
        { state: "Pressed", attr: 'CSS :active; aria-pressed="true" only for toggle buttons' },
        { state: "Disabled", attr: 'disabled (or aria-disabled="true" to keep it focusable)' }
      ],
      keyboard: "Enter, Space",
      name: "Visible label text; aria-label if icon-only",
      apg: APG + "button/"
    },
    link: {
      element: "<a href>",
      role: "link (implicit)",
      states: [
        HOVER,
        FOCUS,
        { state: "Pressed", attr: "CSS :active" },
        { state: "Visited", attr: "CSS :visited" },
        { state: "Current page", attr: 'aria-current="page"' }
      ],
      keyboard: "Enter",
      name: "Link text (describes the destination); aria-label if icon-only",
      apg: APG + "link/"
    },
    "text-field": {
      element: "<input> + <label for>",
      role: "textbox (implicit)",
      states: [
        HOVER,
        FOCUS,
        { state: "Disabled", attr: "disabled" },
        { state: "Error", attr: 'aria-invalid="true" + aria-describedby \u2192 error message id' },
        { state: "Filled", attr: "value (no ARIA attribute)" },
        { state: "Required", attr: 'required / aria-required="true"' }
      ],
      keyboard: "Standard text editing; Tab moves on",
      name: "<label for> or aria-labelledby (placeholder is not a label)",
      apg: APG
    },
    selection: {
      element: '<input type="checkbox|radio">',
      role: 'checkbox, radio, or switch (role="switch")',
      states: [
        HOVER,
        FOCUS,
        { state: "Selected", attr: 'checked / aria-checked="true|false|mixed"' },
        { state: "Disabled", attr: "disabled" }
      ],
      keyboard: "Space toggles; radios move with arrow keys",
      name: "<label for> wrapping or pointing at the input",
      apg: APG + "checkbox/"
    },
    select: {
      element: '<select> (or role="combobox" + listbox)',
      role: "combobox",
      states: [
        HOVER,
        FOCUS,
        { state: "Open", attr: 'aria-expanded="true" + aria-controls \u2192 listbox id' },
        { state: "Disabled", attr: "disabled" },
        { state: "Error", attr: 'aria-invalid="true" + aria-describedby' }
      ],
      keyboard: "Arrow keys move, Enter selects, Esc closes",
      name: "<label for> or aria-labelledby",
      apg: APG + "combobox/"
    },
    tab: {
      element: '<button role="tab"> inside role="tablist"',
      role: "tab",
      states: [
        HOVER,
        FOCUS,
        { state: "Selected", attr: 'aria-selected="true" + aria-controls \u2192 tabpanel id' },
        { state: "Disabled", attr: 'aria-disabled="true"' }
      ],
      keyboard: "Arrow keys between tabs, Home/End",
      name: "Visible tab text",
      apg: APG + "tabs/"
    },
    chip: {
      element: "<button>",
      role: "button (filter chip: aria-pressed)",
      states: [
        HOVER,
        FOCUS,
        { state: "Selected", attr: 'aria-pressed="true"' },
        { state: "Disabled", attr: "disabled" }
      ],
      keyboard: "Enter, Space; Delete/Backspace removes an input chip",
      name: "Visible chip text",
      apg: APG + "button/"
    },
    generic: {
      element: "<button> or <a href> (avoid <div onclick>)",
      role: "button or link",
      states: [HOVER, FOCUS, { state: "Disabled", attr: 'disabled / aria-disabled="true"' }],
      keyboard: "Enter (and Space for buttons)",
      name: "Visible text or aria-label",
      apg: APG
    }
  };
  function ariaFor(kind) {
    var _a;
    return (_a = ARIA[kind]) != null ? _a : ARIA.generic;
  }
  var spec = (i) => {
    var _a;
    return (_a = i.aria) != null ? _a : ariaFor(i.kind);
  };
  var ariaStates = (s) => s.states.filter((x) => !/no ARIA attribute|^CSS/.test(x.attr));
  var ARIA_MARK = "**ARIA** \xB7 RubyLint";
  function ariaAnnotationText(i) {
    const s = spec(i);
    const lines = [ARIA_MARK, `Element: \`${s.element}\` \xB7 Role: ${s.role}`];
    for (const x of ariaStates(s)) lines.push(`- ${x.state}: ${x.attr}`);
    lines.push(`Keyboard: ${s.keyboard}`, `Name: ${s.name}`);
    return lines.join("\n");
  }

  // src/core/a11y/annotate.ts
  async function writeAriaAnnotations(items, deps) {
    const categoryId = await deps.categoryId().catch(() => null);
    const failed = [];
    let written = 0;
    for (const item of items) {
      try {
        const node = await deps.getNode(item.nodeId);
        if (!node) {
          failed.push(`${item.name}: layer not found`);
          continue;
        }
        const kept = (Array.isArray(node.annotations) ? node.annotations : []).filter((a) => {
          var _a, _b;
          return !String((_b = (_a = a.labelMarkdown) != null ? _a : a.label) != null ? _b : "").startsWith(ARIA_MARK);
        }).map(({ labelMarkdown, label, categoryId: c, properties }) => __spreadValues(__spreadValues(__spreadValues({}, labelMarkdown ? { labelMarkdown } : label ? { label } : {}), c ? { categoryId: c } : {}), properties ? { properties } : {}));
        const mine = { labelMarkdown: ariaAnnotationText(item) };
        if (categoryId) mine.categoryId = categoryId;
        node.annotations = [...kept, mine];
        written++;
      } catch (e) {
        failed.push(`${item.name}: ${e instanceof Error ? e.message : String(e)}`);
      }
    }
    return { written, failed };
  }

  // src/utils/figma-helpers.ts
  function isValidNodeForAnalysis(node) {
    const validTypes = ["FRAME", "COMPONENT", "COMPONENT_SET", "INSTANCE", "GROUP"];
    if (!validTypes.includes(node.type)) {
      return false;
    }
    if (node.type === "COMPONENT_SET") {
      return true;
    }
    return true;
  }
  function rgbToHex(r, g, b) {
    const toHex = (n) => {
      const hex = Math.round(n * 255).toString(16);
      return hex.length === 1 ? "0" + hex : hex;
    };
    return `#${toHex(r)}${toHex(g)}${toHex(b)}`;
  }
  var variableByIdCache = /* @__PURE__ */ new Map();
  function clearVariableLookupCache() {
    variableByIdCache.clear();
  }
  function getVariableByIdCached(variableId) {
    let cached = variableByIdCache.get(variableId);
    if (!cached) {
      cached = figma.variables.getVariableByIdAsync(variableId).catch((error) => {
        console.warn("Could not access variable:", variableId, error);
        return null;
      });
      variableByIdCache.set(variableId, cached);
    }
    return cached;
  }
  async function getVariableName(variableId) {
    const variable = await getVariableByIdCached(variableId);
    return variable ? variable.name : null;
  }
  var MAX_ALIAS_DEPTH = 4;
  var PX_PROPS = /padding|spacing|width|height|radius|stroke\w*weight|fontsize|paragraph/i;
  var PLAIN_PROPS = /opacity|fontweight/i;
  async function resolveVariableRawValue(variableId, node) {
    var _a;
    try {
      const variable = await getVariableByIdCached(variableId);
      if (!variable) return null;
      if (node && typeof variable.resolveForConsumer === "function") {
        const r = variable.resolveForConsumer(node);
        if (r && r.value !== void 0 && !(r.value && typeof r.value === "object" && r.value.type === "VARIABLE_ALIAS")) {
          return { value: r.value, resolvedType: r.resolvedType };
        }
      }
    } catch (e) {
    }
    const visited = /* @__PURE__ */ new Set();
    let id = variableId;
    for (let depth = 0; depth <= MAX_ALIAS_DEPTH; depth++) {
      if (visited.has(id)) return null;
      visited.add(id);
      const variable = await getVariableByIdCached(id);
      if (!variable) return null;
      const modes = variable.valuesByMode || {};
      const active = (_a = node == null ? void 0 : node.resolvedVariableModes) == null ? void 0 : _a[variable.variableCollectionId];
      let modeId = active && active in modes ? active : void 0;
      if (!modeId) {
        try {
          const collection = await figma.variables.getVariableCollectionByIdAsync(variable.variableCollectionId);
          if (collection && collection.defaultModeId in modes) modeId = collection.defaultModeId;
        } catch (e) {
        }
      }
      if (!modeId) modeId = Object.keys(modes)[0];
      const value = modeId !== void 0 ? modes[modeId] : void 0;
      if (value === void 0 || value === null) return null;
      if (typeof value === "object" && value.type === "VARIABLE_ALIAS") {
        id = value.id;
        continue;
      }
      return { value, resolvedType: variable.resolvedType };
    }
    return null;
  }
  function unitForProperty(propertyName, node) {
    var _a;
    const p = propertyName.toLowerCase();
    if (p === "lineheight" || p === "letterspacing") {
      const unit = (_a = node == null ? void 0 : node[propertyName]) == null ? void 0 : _a.unit;
      return unit === "PERCENT" ? "%" : unit === "PIXELS" ? "px" : "";
    }
    if (p === "opacity") return "%";
    if (PLAIN_PROPS.test(p)) return "";
    return PX_PROPS.test(p) ? "px" : "";
  }
  var FONT_WEIGHTS = {
    thin: 100,
    extralight: 200,
    light: 300,
    regular: 400,
    medium: 500,
    semibold: 600,
    bold: 700,
    extrabold: 800,
    black: 900
  };
  function fontWeightLabel(name) {
    const key = name.replace(/italic/i, "").replace(/[\s_-]/g, "").toLowerCase();
    const weight = FONT_WEIGHTS[key];
    return weight ? `${name} (${weight})` : name;
  }
  var round2 = (n) => Math.round(n * 100) / 100;
  function formatVariableValue(raw, propertyName, node) {
    if (raw && typeof raw === "object" && "r" in raw) {
      const c = raw;
      return { value: rgbToHex(c.r, c.g, c.b), unit: "hex" };
    }
    if (typeof raw === "number") {
      const unit = unitForProperty(propertyName, node);
      if (propertyName.toLowerCase() === "opacity") {
        const decimal = raw > 1 ? raw / 100 : raw;
        return { value: `${round2(decimal * 100)}%`, unit, valueCss: round2(decimal) };
      }
      return { value: `${round2(raw)}${unit}`, unit };
    }
    if (typeof raw === "string") {
      const p = propertyName.toLowerCase();
      return { value: p === "fontweight" || p === "fontstyle" ? fontWeightLabel(raw) : raw, unit: "" };
    }
    if (typeof raw === "boolean") return { value: String(raw), unit: "" };
    return null;
  }
  async function resolveVariableToken(variableId, propertyName, node) {
    const resolved = await resolveVariableRawValue(variableId, node);
    return resolved ? formatVariableValue(resolved.value, propertyName, node) : null;
  }
  function sendMessageToUI(type, data) {
    try {
      figma.ui.postMessage({ type, data });
    } catch (error) {
      console.error("Failed to send message to UI:", error);
    }
  }
  function getAllChildNodes(node) {
    const nodes = [node];
    if ("children" in node) {
      for (const child of node.children) {
        nodes.push(...getAllChildNodes(child));
      }
    }
    return nodes;
  }
  function extractTextContent(node) {
    const textContent = [];
    if (node.type === "TEXT") {
      const textNode = node;
      if (textNode.characters) {
        textContent.push(textNode.characters);
      }
    }
    if ("children" in node) {
      for (const child of node.children) {
        textContent.push(...extractTextContent(child));
      }
    }
    return textContent;
  }
  function getNodePath(node) {
    var _a;
    const path = [];
    let currentNode = node;
    while (currentNode && currentNode.type !== "DOCUMENT") {
      if (currentNode.type === "PAGE") {
        break;
      }
      if (currentNode.type === "COMPONENT" && ((_a = currentNode.parent) == null ? void 0 : _a.type) === "COMPONENT_SET") {
        path.unshift(`${currentNode.name}`);
      } else {
        path.unshift(currentNode.name);
      }
      currentNode = currentNode.parent;
    }
    return path.join(" \u2192 ");
  }
  function getDebugContext(node) {
    var _a, _b;
    const path = getNodePath(node);
    let description = `Found in "${node.name}"`;
    if (((_a = node.parent) == null ? void 0 : _a.type) === "COMPONENT_SET" || node.parent && ((_b = node.parent.parent) == null ? void 0 : _b.type) === "COMPONENT_SET") {
      description = `Found in variant: "${node.name}"`;
    } else if (path.includes("\u2192")) {
      const pathParts = path.split(" \u2192 ");
      if (pathParts.length > 1) {
        description = `Found in "${pathParts[pathParts.length - 1]}" (${pathParts[pathParts.length - 2]})`;
      }
    }
    return { path, description };
  }

  // src/utils/debug.ts
  var DEBUG = true ? false : false;
  function debugLog(...args) {
    if (DEBUG) {
      console.log(...args);
    }
  }

  // src/core/token-analyzer.ts
  function hasDefaultVariantFrameStyles(node, isPartOfVariant) {
    var _a;
    const inVariant = isPartOfVariant !== void 0 ? isPartOfVariant : isNodeInVariant(node);
    if (!inVariant) {
      return false;
    }
    if (!("strokes" in node) || !("cornerRadius" in node) || !("strokeWeight" in node)) {
      return false;
    }
    const hasDefaultRadius = node.cornerRadius === 5 || "topLeftRadius" in node && "topRightRadius" in node && "bottomLeftRadius" in node && "bottomRightRadius" in node && node.topLeftRadius === 5 && node.topRightRadius === 5 && node.bottomLeftRadius === 5 && node.bottomRightRadius === 5;
    const hasDefaultStrokeWeight = node.strokeWeight === 1;
    const strokes = node.strokes;
    const hasDefaultStroke = strokes.length > 0 && strokes.some((stroke) => {
      if (stroke.type === "SOLID" && stroke.visible !== false && stroke.color) {
        const hex = rgbToHex(stroke.color.r, stroke.color.g, stroke.color.b).toUpperCase();
        return hex === "#9747FF";
      }
      return false;
    });
    const hasDefaultPadding = "paddingLeft" in node && "paddingRight" in node && "paddingTop" in node && "paddingBottom" in node && node.paddingLeft === 16 && node.paddingRight === 16 && node.paddingTop === 16 && node.paddingBottom === 16;
    const hasAllDefaults = hasDefaultRadius && hasDefaultStrokeWeight && hasDefaultStroke && hasDefaultPadding;
    if (hasAllDefaults && DEBUG) {
      debugLog(`\u{1F3AF} [FILTER] Detected default variant frame styles in ${node.name} - filtering out`);
      debugLog(`   Type: ${node.type}, Parent: ${(_a = node.parent) == null ? void 0 : _a.type}`);
      const strokeColor = strokes.length > 0 && strokes[0].type === "SOLID" ? rgbToHex(strokes[0].color.r, strokes[0].color.g, strokes[0].color.b) : "none";
      debugLog(`   Radius: ${String(node.cornerRadius)}, Weight: ${String(node.strokeWeight)}, Color: ${strokeColor}`);
      debugLog(`   Padding: L=${node.paddingLeft}, R=${node.paddingRight}, T=${node.paddingTop}, B=${node.paddingBottom}`);
    }
    return hasAllDefaults;
  }
  function isNodeInVariant(node) {
    let currentNode = node;
    while (currentNode) {
      if (currentNode.type === "COMPONENT_SET") {
        return true;
      }
      if (currentNode.parent && currentNode.parent.type === "COMPONENT_SET") {
        return true;
      }
      currentNode = currentNode.parent;
    }
    return false;
  }
  var VECTOR_GEOMETRY_TYPES = /* @__PURE__ */ new Set([
    "VECTOR",
    "BOOLEAN_OPERATION",
    "STAR",
    "POLYGON",
    "LINE"
  ]);
  function isExcludedFromAnalysis(name) {
    return name.startsWith(".") || name.startsWith("_");
  }
  function tokenValueFields(resolved) {
    if (!resolved) return {};
    return resolved.valueCss !== void 0 ? { unit: resolved.unit, valueCss: resolved.valueCss } : { unit: resolved.unit };
  }
  function unitOfValue(value) {
    const v = String(value != null ? value : "").trim();
    if (/^#[0-9a-f]{3,8}$/i.test(v)) return "hex";
    if (/^-?\d+(\.\d+)?px$/i.test(v)) return "px";
    if (/^-?\d+(\.\d+)?%$/.test(v)) return "%";
    return "";
  }
  async function extractDesignTokensFromNode(node) {
    clearVariableLookupCache();
    const colors = [];
    const spacing = [];
    const typography = [];
    const effects = [];
    const borders = [];
    const colorSet = /* @__PURE__ */ new Set();
    const spacingSet = /* @__PURE__ */ new Set();
    const typographySet = /* @__PURE__ */ new Set();
    const effectSet = /* @__PURE__ */ new Set();
    const borderSet = /* @__PURE__ */ new Set();
    async function traverseNode(currentNode, inVariant) {
      debugLog("\u{1F50D} Analyzing node:", currentNode.name, "Type:", currentNode.type);
      if (currentNode.type === "COMPONENT_SET") {
        debugLog(`\u{1F6AB} [COMPONENT SET] Skipping wrapper styles on ${currentNode.name}`);
        for (const child of currentNode.children) {
          if (isExcludedFromAnalysis(child.name)) continue;
          await traverseNode(child, true);
        }
        return;
      }
      const isDefaultVariantFrame = hasDefaultVariantFrameStyles(currentNode, inVariant);
      const skipHardCoded = VECTOR_GEOMETRY_TYPES.has(currentNode.type);
      const stylePromises = [];
      if ("fillStyleId" in currentNode && typeof currentNode.fillStyleId === "string") {
        stylePromises.push(
          figma.getStyleByIdAsync(currentNode.fillStyleId).then((style2) => {
            if ((style2 == null ? void 0 : style2.name) && !colorSet.has(style2.name)) {
              colorSet.add(style2.name);
              let colorValue = style2.name;
              if ("fills" in currentNode && Array.isArray(currentNode.fills) && currentNode.fills.length > 0) {
                const fill = currentNode.fills[0];
                if (fill.type === "SOLID" && fill.color) {
                  colorValue = rgbToHex(fill.color.r, fill.color.g, fill.color.b);
                }
              }
              colors.push({
                name: style2.name,
                value: colorValue,
                type: "fill-style",
                isToken: true,
                isActualToken: true,
                source: "figma-style"
              });
            }
          }).catch(console.warn)
        );
      }
      if ("strokeStyleId" in currentNode && typeof currentNode.strokeStyleId === "string") {
        stylePromises.push(
          figma.getStyleByIdAsync(currentNode.strokeStyleId).then((style2) => {
            if ((style2 == null ? void 0 : style2.name) && !colorSet.has(style2.name)) {
              colorSet.add(style2.name);
              colors.push({
                name: style2.name,
                value: style2.name,
                type: "stroke-style",
                isToken: true,
                isActualToken: true,
                source: "figma-style"
              });
            }
          }).catch(console.warn)
        );
      }
      if (currentNode.type === "TEXT" && "textStyleId" in currentNode && typeof currentNode.textStyleId === "string") {
        stylePromises.push(
          figma.getStyleByIdAsync(currentNode.textStyleId).then((style2) => {
            if ((style2 == null ? void 0 : style2.name) && !typographySet.has(style2.name)) {
              typographySet.add(style2.name);
              typography.push({
                name: style2.name,
                value: style2.name,
                type: "text-style",
                isToken: true,
                isActualToken: true,
                source: "figma-style"
              });
            }
          }).catch(console.warn)
        );
      }
      if ("effectStyleId" in currentNode && typeof currentNode.effectStyleId === "string") {
        stylePromises.push(
          figma.getStyleByIdAsync(currentNode.effectStyleId).then((style2) => {
            if ((style2 == null ? void 0 : style2.name) && !effectSet.has(style2.name)) {
              effectSet.add(style2.name);
              effects.push({
                name: style2.name,
                value: style2.name,
                type: "effect-style",
                isToken: true,
                isActualToken: true,
                source: "figma-style"
              });
            }
          }).catch(console.warn)
        );
      }
      await Promise.all(stylePromises);
      if ("boundVariables" in currentNode && currentNode.boundVariables) {
        const boundVars = currentNode.boundVariables;
        if (DEBUG) {
          debugLog(`\u{1F50D} [VARIABLES] Checking bound variables for ${currentNode.name}:`, Object.keys(boundVars));
        }
        const processVariableArray = async (variables, propertyName, targetSet, targetArray, tokenType) => {
          try {
            const varArray = Array.isArray(variables) ? variables : [variables];
            const boundIds = [];
            for (const v of varArray) {
              if ((v == null ? void 0 : v.id) && typeof v.id === "string") {
                boundIds.push(v.id);
              }
            }
            if (boundIds.length === 0) return;
            const lookups = await Promise.all(boundIds.map(async (id) => ({
              varName: await getVariableName(id),
              resolved: await resolveVariableToken(id, propertyName, currentNode)
            })));
            for (const { varName, resolved } of lookups) {
              debugLog(`   \u{1F3AF} Found ${propertyName} variable:`, varName);
              if (varName && !targetSet.has(varName)) {
                targetSet.add(varName);
                const displayValue = resolved ? resolved.value : null;
                targetArray.push(__spreadProps(__spreadValues({
                  name: varName,
                  value: displayValue
                }, tokenValueFields(resolved)), {
                  type: `${propertyName}-variable`,
                  isToken: true,
                  isActualToken: true,
                  source: "figma-variable"
                }));
                debugLog(`   \u2705 Added ${tokenType} token: ${varName} (value: ${displayValue})`);
              }
            }
          } catch (error) {
            console.warn(`Error processing ${propertyName} variables:`, error);
          }
        };
        const processSingleVariable = async (variable, propertyName, targetSet, targetArray, tokenType) => {
          if (variable && typeof variable === "object" && "id" in variable && typeof variable.id === "string") {
            const varName = await getVariableName(variable.id);
            debugLog(`   \u{1F3AF} Found ${propertyName} variable:`, varName);
            if (varName && !targetSet.has(varName)) {
              targetSet.add(varName);
              const resolved = await resolveVariableToken(variable.id, propertyName, currentNode);
              targetArray.push(__spreadProps(__spreadValues({
                name: varName,
                value: resolved ? resolved.value : null
              }, tokenValueFields(resolved)), {
                type: `${propertyName}-variable`,
                isToken: true,
                isActualToken: true,
                source: "figma-variable"
              }));
              debugLog(`   \u2705 Added ${tokenType} token: ${varName}`);
            }
          }
        };
        const variableProcessingPromises = [];
        if (boundVars.fills) {
          debugLog("   \u{1F3A8} Processing fills variables...");
          variableProcessingPromises.push(processVariableArray(boundVars.fills, "fills", colorSet, colors, "color"));
        }
        if (boundVars.strokes) {
          debugLog("   \u{1F58A}\uFE0F Processing strokes variables...");
          variableProcessingPromises.push(processVariableArray(boundVars.strokes, "strokes", colorSet, colors, "color"));
        }
        if (boundVars.effects) {
          debugLog("   \u2728 Processing effects variables...");
          variableProcessingPromises.push(processVariableArray(boundVars.effects, "effects", effectSet, effects, "effect"));
        }
        const strokeWeightProps = ["strokeWeight", "strokeTopWeight", "strokeRightWeight", "strokeBottomWeight", "strokeLeftWeight"];
        strokeWeightProps.forEach((prop) => {
          if (boundVars[prop]) {
            debugLog(`   \u{1F4CF} Processing ${prop} variable...`);
            variableProcessingPromises.push(processSingleVariable(boundVars[prop], prop, borderSet, borders, "border"));
          }
        });
        const radiusProps = ["topLeftRadius", "topRightRadius", "bottomLeftRadius", "bottomRightRadius"];
        radiusProps.forEach((prop) => {
          if (boundVars[prop]) {
            debugLog(`   \u{1F504} Processing ${prop} variable...`);
            variableProcessingPromises.push(processSingleVariable(boundVars[prop], prop, borderSet, borders, "border"));
          }
        });
        const spacingProps = ["paddingTop", "paddingRight", "paddingBottom", "paddingLeft", "itemSpacing", "counterAxisSpacing"];
        spacingProps.forEach((prop) => {
          if (boundVars[prop]) {
            debugLog(`   \u{1F4D0} Processing ${prop} variable...`);
            variableProcessingPromises.push(processSingleVariable(boundVars[prop], prop, spacingSet, spacing, "spacing"));
          }
        });
        const sizeProps = ["width", "height", "minWidth", "maxWidth", "minHeight", "maxHeight"];
        sizeProps.forEach((prop) => {
          if (boundVars[prop]) {
            debugLog(`   \u{1F4E6} Processing ${prop} variable...`);
            variableProcessingPromises.push(processSingleVariable(boundVars[prop], prop, spacingSet, spacing, "size"));
          }
        });
        if (boundVars.opacity) {
          debugLog("   \u{1F47B} Processing opacity variable...");
          variableProcessingPromises.push(processSingleVariable(boundVars.opacity, "opacity", effectSet, effects, "effect"));
        }
        if (currentNode.type === "TEXT") {
          const typographyProps = [
            "fontFamily",
            "fontStyle",
            "fontWeight",
            "fontSize",
            "lineHeight",
            "letterSpacing",
            "paragraphSpacing",
            "paragraphIndent"
          ];
          typographyProps.forEach((prop) => {
            if (boundVars[prop]) {
              debugLog(`   \u{1F4DD} Processing ${prop} variable...`);
              variableProcessingPromises.push(processVariableArray(boundVars[prop], prop, typographySet, typography, "typography"));
            }
          });
        }
        await Promise.all(variableProcessingPromises);
        if (DEBUG) {
          debugLog(`\u{1F50D} [VARIABLES] Total variables found for ${currentNode.name}: ${Object.keys(boundVars).length}`);
        }
      }
      const hasFillVariables = "boundVariables" in currentNode && currentNode.boundVariables && currentNode.boundVariables.fills;
      const hasFillStyle = "fillStyleId" in currentNode && currentNode.fillStyleId;
      if (!skipHardCoded && "fills" in currentNode && Array.isArray(currentNode.fills) && !hasFillStyle && !hasFillVariables) {
        debugLog(`\u{1F50D} [HARD-CODED] Checking fills for ${currentNode.name} (no variables, no style)`);
        currentNode.fills.forEach((fill) => {
          if (fill.type === "SOLID" && fill.visible !== false && fill.color) {
            const hex = rgbToHex(fill.color.r, fill.color.g, fill.color.b);
            const fillDedupKey = `${hex}:${currentNode.id}`;
            if (!colorSet.has(fillDedupKey)) {
              debugLog(`   \u26A0\uFE0F Found hard-coded fill: ${hex}`);
              colorSet.add(fillDedupKey);
              const debugContext = getDebugContext(currentNode);
              colors.push({
                name: `hard-coded-fill-${colors.length + 1}`,
                value: hex,
                type: "fill",
                isToken: false,
                source: "hard-coded",
                context: {
                  nodeType: currentNode.type,
                  nodeName: currentNode.name,
                  nodeId: currentNode.id,
                  path: debugContext.path,
                  description: debugContext.description,
                  property: "fills"
                }
              });
            }
          }
        });
      } else if (hasFillVariables) {
        debugLog(`\u{1F50D} [VARIABLES] ${currentNode.name} has fill variables - skipping hard-coded detection`);
      } else if (hasFillStyle) {
        debugLog(`\u{1F50D} [STYLES] ${currentNode.name} has fill style - skipping hard-coded detection`);
      }
      const hasStrokeVariables = "boundVariables" in currentNode && currentNode.boundVariables && currentNode.boundVariables.strokes;
      const hasStrokeStyle = "strokeStyleId" in currentNode && currentNode.strokeStyleId;
      if (!skipHardCoded && "strokes" in currentNode && Array.isArray(currentNode.strokes) && !hasStrokeStyle && !hasStrokeVariables) {
        debugLog(`\u{1F50D} [HARD-CODED] Checking strokes for ${currentNode.name} (no variables, no style)`);
        if (isDefaultVariantFrame) {
          debugLog(`   \u{1F6AB} Skipping default variant frame stroke colors`);
        } else {
          currentNode.strokes.forEach((stroke) => {
            if (stroke.type === "SOLID" && stroke.visible !== false && stroke.color) {
              const hex = rgbToHex(stroke.color.r, stroke.color.g, stroke.color.b);
              const strokeDedupKey = `${hex}:${currentNode.id}`;
              if (!colorSet.has(strokeDedupKey)) {
                debugLog(`   \u26A0\uFE0F Found hard-coded stroke: ${hex}`);
                colorSet.add(strokeDedupKey);
                const debugContext = getDebugContext(currentNode);
                colors.push({
                  name: `hard-coded-stroke-${colors.length + 1}`,
                  value: hex,
                  type: "stroke",
                  isToken: false,
                  source: "hard-coded",
                  isDefaultVariantStyle: hex.toUpperCase() === "#9747FF" && inVariant,
                  context: {
                    nodeType: currentNode.type,
                    nodeName: currentNode.name,
                    nodeId: currentNode.id,
                    path: debugContext.path,
                    description: debugContext.description,
                    property: "strokes"
                  }
                });
              }
            }
          });
        }
      } else if (hasStrokeVariables) {
        debugLog(`\u{1F50D} [VARIABLES] ${currentNode.name} has stroke variables - skipping hard-coded detection`);
      } else if (hasStrokeStyle) {
        debugLog(`\u{1F50D} [STYLES] ${currentNode.name} has stroke style - skipping hard-coded detection`);
      }
      if (!skipHardCoded && "strokeWeight" in currentNode && typeof currentNode.strokeWeight === "number") {
        debugLog(`\u{1F50D} Node ${currentNode.name} has strokeWeight: ${currentNode.strokeWeight}`);
        const hasStrokes = "strokes" in currentNode && Array.isArray(currentNode.strokes) && currentNode.strokes.length > 0;
        const hasVisibleStrokes = hasStrokes && currentNode.strokes.some((stroke) => stroke.visible !== false);
        const hasStrokeWeightVariable = "boundVariables" in currentNode && currentNode.boundVariables && ["strokeWeight", "strokeTopWeight", "strokeRightWeight", "strokeBottomWeight", "strokeLeftWeight"].some((prop) => currentNode.boundVariables[prop]);
        if (DEBUG) {
          const boundVarKeys = "boundVariables" in currentNode && currentNode.boundVariables ? Object.keys(currentNode.boundVariables) : [];
          debugLog(`   Has strokes: ${hasStrokes}, Has visible strokes: ${hasVisibleStrokes}, Has strokeWeight variable: ${!!hasStrokeWeightVariable}, boundVariable keys: [${boundVarKeys.join(", ")}]`);
        }
        if (hasStrokeWeightVariable) {
          debugLog(`   \u{1F517} ${currentNode.name} has strokeWeight bound to variable - skipping hard-coded detection`);
        } else if (currentNode.strokeWeight > 0 && hasVisibleStrokes && !isDefaultVariantFrame) {
          const strokeWeightValue = `${currentNode.strokeWeight}px`;
          let strokeColor = void 0;
          const firstVisibleStroke = currentNode.strokes.find((stroke) => stroke.visible !== false && stroke.type === "SOLID");
          if (firstVisibleStroke && firstVisibleStroke.type === "SOLID" && firstVisibleStroke.color) {
            strokeColor = rgbToHex(firstVisibleStroke.color.r, firstVisibleStroke.color.g, firstVisibleStroke.color.b);
          }
          const swDedupKey = `${strokeWeightValue}:${currentNode.id}`;
          if (!borderSet.has(swDedupKey)) {
            debugLog(`   \u2705 Adding stroke weight: ${strokeWeightValue}`);
            borderSet.add(swDedupKey);
            const debugContext = getDebugContext(currentNode);
            borders.push({
              name: `hard-coded-stroke-weight-${currentNode.strokeWeight}`,
              value: strokeWeightValue,
              type: "stroke-weight",
              isToken: false,
              source: "hard-coded",
              strokeColor,
              isDefaultVariantStyle: currentNode.strokeWeight === 1 && (strokeColor == null ? void 0 : strokeColor.toUpperCase()) === "#9747FF" && inVariant,
              context: {
                nodeType: currentNode.type,
                nodeName: currentNode.name,
                nodeId: currentNode.id,
                hasVisibleStroke: true,
                path: debugContext.path,
                description: debugContext.description,
                property: "strokeWeight"
              }
            });
          }
        } else if (currentNode.strokeWeight > 0 && hasVisibleStrokes && isDefaultVariantFrame) {
          debugLog(`   \u{1F6AB} Skipping default variant frame stroke weight`);
        }
      }
      const hasRadiusVariables = "boundVariables" in currentNode && currentNode.boundVariables && ["topLeftRadius", "topRightRadius", "bottomLeftRadius", "bottomRightRadius", "cornerRadius"].some((prop) => currentNode.boundVariables[prop]);
      if (!skipHardCoded && "cornerRadius" in currentNode && typeof currentNode.cornerRadius === "number" && !hasRadiusVariables) {
        debugLog(`\u{1F50D} [HARD-CODED] Checking corner radius for ${currentNode.name} (no variables)`);
        if (isDefaultVariantFrame) {
          debugLog(`   \u{1F6AB} Skipping default variant frame corner radius`);
        } else {
          const radius = currentNode.cornerRadius;
          if (radius > 0) {
            const radiusValue = `${radius}px`;
            const crDedupKey = `${radiusValue}:${currentNode.id}`;
            if (!borderSet.has(crDedupKey)) {
              debugLog(`   \u26A0\uFE0F Found hard-coded corner radius: ${radiusValue}`);
              borderSet.add(crDedupKey);
              const debugContext = getDebugContext(currentNode);
              borders.push({
                name: `hard-coded-corner-radius-${radius}`,
                value: radiusValue,
                type: "corner-radius",
                isToken: false,
                source: "hard-coded",
                isDefaultVariantStyle: radius === 5 && inVariant,
                context: {
                  nodeType: currentNode.type,
                  nodeName: currentNode.name,
                  nodeId: currentNode.id,
                  path: debugContext.path,
                  description: debugContext.description,
                  property: "cornerRadius"
                }
              });
            }
          }
        }
      } else if (hasRadiusVariables) {
        debugLog(`\u{1F50D} [VARIABLES] ${currentNode.name} has radius variables - skipping hard-coded detection`);
      }
      if (!skipHardCoded && !hasRadiusVariables && "topLeftRadius" in currentNode) {
        debugLog(`\u{1F50D} [HARD-CODED] Checking individual corner radius for ${currentNode.name} (no variables)`);
        if (isDefaultVariantFrame) {
          debugLog(`   \u{1F6AB} Skipping default variant frame individual corner radii`);
        } else {
          const radiusProps = [
            { prop: "topLeftRadius", name: "top-left" },
            { prop: "topRightRadius", name: "top-right" },
            { prop: "bottomLeftRadius", name: "bottom-left" },
            { prop: "bottomRightRadius", name: "bottom-right" }
          ];
          radiusProps.forEach(({ prop, name }) => {
            if (prop in currentNode && typeof currentNode[prop] === "number") {
              const radius = currentNode[prop];
              if (radius > 0) {
                const radiusValue = `${radius}px`;
                const irDedupKey = `${radiusValue}:${currentNode.id}:${prop}`;
                if (!borderSet.has(irDedupKey)) {
                  debugLog(`   \u26A0\uFE0F Found hard-coded ${name} radius: ${radiusValue}`);
                  borderSet.add(irDedupKey);
                  const debugContext = getDebugContext(currentNode);
                  borders.push({
                    name: `hard-coded-${name}-radius-${radius}`,
                    value: radiusValue,
                    type: `${name}-radius`,
                    isToken: false,
                    source: "hard-coded",
                    isDefaultVariantStyle: radius === 5 && inVariant,
                    context: {
                      nodeType: currentNode.type,
                      nodeName: currentNode.name,
                      nodeId: currentNode.id,
                      path: debugContext.path,
                      description: debugContext.description,
                      property: prop
                    }
                  });
                }
              }
            }
          });
        }
      }
      const boundSpacing = "boundVariables" in currentNode && currentNode.boundVariables ? currentNode.boundVariables : {};
      if ("paddingLeft" in currentNode && typeof currentNode.paddingLeft === "number") {
        debugLog(`\u{1F50D} [HARD-CODED] Checking padding for ${currentNode.name}`);
        const frame = currentNode;
        const paddings = [
          { value: frame.paddingLeft, name: "left", prop: "paddingLeft" },
          { value: frame.paddingRight, name: "right", prop: "paddingRight" },
          { value: frame.paddingTop, name: "top", prop: "paddingTop" },
          { value: frame.paddingBottom, name: "bottom", prop: "paddingBottom" }
        ].filter((padding) => !boundSpacing[padding.prop]);
        paddings.forEach((padding) => {
          const padDedupKey = `${padding.value}:${currentNode.id}:${padding.name}`;
          if (typeof padding.value === "number" && padding.value > 1 && !spacingSet.has(padDedupKey)) {
            debugLog(`   \u26A0\uFE0F Found hard-coded padding-${padding.name}: ${padding.value}px`);
            spacingSet.add(padDedupKey);
            const debugContext = getDebugContext(currentNode);
            const isDefaultVariantPadding = padding.value === 16 && inVariant && isDefaultVariantFrame;
            spacing.push({
              name: `hard-coded-padding-${padding.name}-${padding.value}`,
              value: `${padding.value}px`,
              type: "padding",
              isToken: false,
              source: "hard-coded",
              isDefaultVariantStyle: isDefaultVariantPadding,
              context: {
                nodeType: currentNode.type,
                nodeName: currentNode.name,
                nodeId: currentNode.id,
                path: debugContext.path,
                description: debugContext.description,
                property: padding.prop
              }
            });
          }
        });
      }
      if ("layoutMode" in currentNode && (currentNode.layoutMode === "HORIZONTAL" || currentNode.layoutMode === "VERTICAL") && currentNode.children.length > 1) {
        const frame = currentNode;
        const gaps = [
          { value: frame.primaryAxisAlignItems === "SPACE_BETWEEN" ? null : frame.itemSpacing, prop: "itemSpacing" },
          { value: frame.layoutWrap === "WRAP" ? frame.counterAxisSpacing : null, prop: "counterAxisSpacing" }
        ];
        gaps.forEach((gap) => {
          if (boundSpacing[gap.prop] || typeof gap.value !== "number" || gap.value <= 1) return;
          const gapDedupKey = `${gap.value}:${currentNode.id}:${gap.prop}`;
          if (spacingSet.has(gapDedupKey)) return;
          debugLog(`   \u26A0\uFE0F Found hard-coded ${gap.prop}: ${gap.value}px`);
          spacingSet.add(gapDedupKey);
          const debugContext = getDebugContext(currentNode);
          spacing.push({
            name: `hard-coded-gap-${gap.value}`,
            value: `${gap.value}px`,
            type: "gap",
            isToken: false,
            source: "hard-coded",
            context: {
              nodeType: currentNode.type,
              nodeName: currentNode.name,
              nodeId: currentNode.id,
              path: debugContext.path,
              description: debugContext.description,
              property: gap.prop
            }
          });
        });
      }
      if ("children" in currentNode) {
        for (const child of currentNode.children) {
          if (isExcludedFromAnalysis(child.name)) {
            debugLog(`\u{1F648} [EXCLUDED] Skipping "${child.name}" and its subtree (leading . or _)`);
            continue;
          }
          await traverseNode(child, inVariant || child.type === "COMPONENT_SET");
        }
      }
    }
    await traverseNode(node, isNodeInVariant(node));
    return analyzeTokensConsistently({ colors, spacing, typography, effects, borders });
  }
  function analyzeTokensConsistently(extractedTokens) {
    const categories = ["colors", "spacing", "typography", "effects", "borders"];
    const summary = {
      totalTokens: 0,
      actualTokens: 0,
      hardCodedValues: 0,
      aiSuggestions: 0,
      byCategory: {}
    };
    categories.forEach((category) => {
      const tokens2 = extractedTokens[category].map((token) => {
        var _b;
        const isActualToken = token.source === "figma-style" || token.source === "figma-variable";
        const _a = token, { suggestion: _ignored } = _a, rest = __objRest(_a, ["suggestion"]);
        return __spreadValues(__spreadProps(__spreadValues({}, rest), {
          // Every token says its unit; hard-coded values get it from their formatted value
          unit: (_b = token.unit) != null ? _b : unitOfValue(token.value),
          isActualToken,
          recommendation: getDefaultRecommendation(token, category)
        }), isActualToken ? {} : { suggestion: getDefaultSuggestion(token, category) });
      });
      const nonDefaultTokens = tokens2.filter((t) => !t.isDefaultVariantStyle);
      const actualTokens = nonDefaultTokens.filter((t) => t.isActualToken).length;
      const hardCoded = nonDefaultTokens.filter((t) => t.source === "hard-coded").length;
      summary.byCategory[category] = {
        total: nonDefaultTokens.length,
        tokens: actualTokens,
        hardCoded,
        suggestions: 0
      };
      summary.totalTokens += nonDefaultTokens.length;
      summary.actualTokens += actualTokens;
      summary.hardCodedValues += hardCoded;
      extractedTokens[category] = tokens2;
    });
    return __spreadProps(__spreadValues({}, extractedTokens), {
      summary
    });
  }
  function getDefaultRecommendation(token, category) {
    if (token.isToken) return `Using ${token.name} token`;
    switch (category) {
      case "colors":
        return `Consider using a color token instead of ${token.value}`;
      case "spacing":
        return `Consider using spacing token instead of ${token.value}`;
      case "typography":
        return "Consider using typography token";
      case "effects":
        return "Consider using effect token";
      case "borders":
        return "Consider using border radius token";
      default:
        return "Consider using a design token";
    }
  }
  function getDefaultSuggestion(token, category) {
    var _a, _b, _c;
    switch (category) {
      case "colors":
        if ((_a = token.value) == null ? void 0 : _a.startsWith("#000")) return "Use semantic color token (e.g., text.primary)";
        if ((_b = token.value) == null ? void 0 : _b.startsWith("#FFF")) return "Use semantic color token (e.g., background.primary)";
        return "Create or use existing color token";
      case "spacing":
        const value = parseInt(token.value || "0");
        if (value % 8 === 0) return "Create or use existing spacing token (follows 8px grid)";
        if (value % 4 === 0) return "Create or use existing spacing token (follows 4px grid)";
        return "Create or use existing spacing token";
      case "typography":
        return "Use semantic typography token (e.g., heading.large, body.regular)";
      case "effects":
        if (/opacity/i.test(token.type || "")) return "Use an opacity token (e.g., opacity.disabled)";
        return "Use semantic shadow token (e.g., shadow.small, shadow.medium)";
      case "borders":
        if (/radius/i.test(token.type || "")) return "Use appropriate radius token (e.g., radius.small, radius.medium)";
        if (/stroke|weight|width/i.test(token.type || "")) {
          const where = `${token.name || ""} ${((_c = token.context) == null ? void 0 : _c.nodeName) || ""}`;
          return /focus|ring/i.test(where) ? "Use a focus ring width token (e.g., focus.ring.width)" : "Use a border width token (e.g., border.width.default)";
        }
        return "Use an appropriate border token";
      default:
        return "Create or use existing design token";
    }
  }

  // src/core/platform/engine.ts
  var STATUS_POINTS = { pass: 1, warning: 0.5, fail: 0 };
  var STATUS_ORDER = { fail: 0, warning: 1, pass: 2, na: 3 };
  function scoreChecks(checks) {
    var _a;
    let passed = 0;
    let total = 0;
    for (const c of checks) {
      if (c.source !== "local" || c.status === "na") continue;
      total++;
      passed += (_a = STATUS_POINTS[c.status]) != null ? _a : 0;
    }
    return { passed, total };
  }
  function sortChecks(checks) {
    return checks.map((c, i) => ({ c, i })).sort((a, b) => (a.c.source === b.c.source ? 0 : a.c.source === "local" ? -1 : 1) || STATUS_ORDER[a.c.status] - STATUS_ORDER[b.c.status] || a.i - b.i).map((x) => x.c);
  }
  function evaluatePlatform(platform, rules, ctx) {
    const checks = rules.map((rule) => {
      var _a;
      const base = { check: rule.title, ruleId: rule.id, source: "local", guidelineUrl: rule.guidelineUrl };
      try {
        if (!rule.applies(ctx)) {
          return __spreadProps(__spreadValues({}, base), { status: "na", suggestion: (_a = rule.naReason) != null ? _a : "Not applicable to this component" });
        }
        const r = rule.check(ctx);
        const out = { check: base.check, ruleId: base.ruleId, status: r.status, suggestion: r.suggestion, source: "local" };
        if (r.nodeId) out.nodeId = r.nodeId;
        if (r.missingStates && r.missingStates.length) out.missingStates = r.missingStates;
        out.guidelineUrl = base.guidelineUrl;
        return out;
      } catch (e) {
        return __spreadProps(__spreadValues({}, base), { status: "warning", suggestion: `Rule could not be evaluated: ${e instanceof Error ? e.message : String(e)}` });
      }
    });
    return { platform, score: scoreChecks(checks), checks: sortChecks(checks) };
  }

  // src/core/platform/ai.ts
  var AI_RULES = {
    hig: [
      { ruleId: "hig.ai.hierarchy", title: "Clear visual hierarchy", question: "Is the most important content/action visually dominant?" },
      { ruleId: "hig.ai.native-patterns", title: "Uses iOS patterns", question: "Does it follow iOS idioms and avoid Android-only ones (FAB, ripple, snackbar)?" },
      { ruleId: "hig.ai.deference", title: "Content-first, minimal chrome", question: "Does the UI defer to content with restrained decoration?" },
      { ruleId: "hig.ai.control-choice", title: "Right control for the job", question: "Is the iOS control appropriate (e.g. switch vs checkbox, segmented control vs tabs)?" }
    ],
    m3: [
      { ruleId: "m3.ai.emphasis", title: "Button emphasis hierarchy", question: "Are filled/tonal/outlined/text emphasis levels used correctly?" },
      { ruleId: "m3.ai.color-roles", title: "Colour roles used correctly", question: "Are primary/secondary/tertiary/surface roles used for the right purpose?" },
      { ruleId: "m3.ai.native-patterns", title: "Uses Android/M3 patterns", question: "Does it follow M3 idioms and avoid iOS-only ones (iOS switches, bottom action sheets styled as iOS)?" },
      { ruleId: "m3.ai.hierarchy", title: "Clear visual hierarchy", question: "Is the most important content/action visually dominant?" }
    ],
    web: [
      { ruleId: "web.ai.structure", title: "Clear headings and structure", question: "Would the content map to clear headings, landmarks and a logical reading/focus order (WCAG 1.3.1, 2.4.3)?" },
      { ruleId: "web.ai.link-vs-button", title: "Links vs buttons", question: "Do navigation elements look like links and actions look like buttons, with descriptive labels (WCAG 2.4.4)?" },
      { ruleId: "web.ai.responsive", title: "Works at narrow widths", question: "Would the layout reflow to a 320px-wide viewport without losing content or needing horizontal scroll (WCAG 1.4.10)?" },
      { ruleId: "web.ai.color-only", title: "Not colour alone", question: "Is meaning (errors, status, selection, links) shown by more than colour alone (WCAG 1.4.1)?" }
    ]
  };
  var VALID_STATUS = /* @__PURE__ */ new Set(["pass", "warning", "fail"]);
  function platformPromptSection() {
    const list = (p) => AI_RULES[p].map((r) => `  - ${r.ruleId}: ${r.question}`).join("\n");
    return `

PLATFORM GUIDELINE REVIEW (Apple Human Interface Guidelines, Material 3 and Web/WCAG 2.2):
Also include a top-level key "platformGuidelines" in your JSON response:
"platformGuidelines": {
  "hig": [{ "ruleId": "hig.ai.hierarchy", "status": "pass|warning|fail", "suggestion": "one short, specific sentence" }],
  "m3":  [{ "ruleId": "m3.ai.emphasis", "status": "pass|warning|fail", "suggestion": "one short, specific sentence" }],
  "web": [{ "ruleId": "web.ai.structure", "status": "pass|warning|fail", "suggestion": "one short, specific sentence" }]
}
Return exactly one entry per ruleId below. Status must be pass, warning or fail. Keep it design-level, not code.
Apple HIG rules:
${list("hig")}
Material 3 rules:
${list("m3")}
Web (WCAG 2.2 AA) rules:
${list("web")}
Do not judge sizes, touch targets, contrast, fonts, type scale, spacing, corner radius, icon size, label case or missing states \u2014 those are measured separately.`;
  }
  function parsePlatformAI(raw) {
    const out = { hig: [], m3: [], web: [] };
    if (!raw || typeof raw !== "object") return out;
    for (const platform of ["hig", "m3", "web"]) {
      const rows = raw[platform];
      if (!Array.isArray(rows)) continue;
      const seen = /* @__PURE__ */ new Set();
      for (const row of rows) {
        if (!row || typeof row !== "object") continue;
        const { ruleId, status, suggestion } = row;
        const def = AI_RULES[platform].find((r) => r.ruleId === ruleId);
        if (!def || seen.has(def.ruleId) || typeof status !== "string" || !VALID_STATUS.has(status)) continue;
        seen.add(def.ruleId);
        out[platform].push({
          check: def.title,
          ruleId: def.ruleId,
          status,
          suggestion: typeof suggestion === "string" ? suggestion : "",
          source: "ai"
        });
      }
    }
    return out;
  }
  function mergeAI(report, ai) {
    return __spreadProps(__spreadValues({}, report), { checks: sortChecks([...report.checks, ...ai]) });
  }

  // src/api/claude.ts
  var TOKEN_CATEGORIES = ["colors", "spacing", "typography", "effects", "borders"];
  var TOKEN_LIST_RULE = "Use only names from the list. Do not invent or rename tokens. If one is missing, leave it out.";
  var DESCRIPTION_RULE = "Use only what appears in the existing description and in the component data. Do not describe elements that do not exist.";
  function realTokenNames(tokens2) {
    const out = {};
    TOKEN_CATEGORIES.forEach((c) => {
      const list = tokens2 && tokens2[c] || [];
      out[c] = [...new Set(list.filter((t) => t && t.isActualToken && t.name).map((t) => String(t.name)))];
    });
    return out;
  }
  function realTokenPromptSection(tokens2) {
    const names = realTokenNames(tokens2);
    const lines = TOKEN_CATEGORIES.map((c) => `- ${c}: ${names[c].length ? names[c].join(", ") : "(none)"}`).join("\n");
    return `**Real design tokens used by this component (by type):**
${lines}

**Token rule:** ${TOKEN_LIST_RULE} Put each name only under its own type.`;
  }
  function createEnhancedMetadataPrompt(componentContext, tokens2) {
    return WRITING_STYLE + `You are an expert design system architect analyzing a Figma component for comprehensive metadata and design token recommendations.

**Component Analysis Context:**
- Component Name: ${componentContext.name}
- Component Type: ${componentContext.type}
- Layer Structure:
${serializeHierarchy(componentContext.hierarchy)}
- Detected Colors: ${componentContext.colors && componentContext.colors.length > 0 ? componentContext.colors.join(", ") : "None detected"}
- Detected Spacing: ${componentContext.spacing && componentContext.spacing.length > 0 ? componentContext.spacing.join(", ") : "None detected"}
- Text Content: ${componentContext.textContent || "No text content"}

${realTokenPromptSection(tokens2)}

**Additional Context & Considerations:**
${componentContext.additionalContext ? `
- Component Family: ${componentContext.additionalContext.componentFamily || "Generic"}
- Possible Use Case: ${componentContext.additionalContext.possibleUseCase || "Unknown"}
- Has Interactive Elements: ${componentContext.additionalContext.hasInteractiveElements ? "Yes" : "No"}
- Design Patterns: ${componentContext.additionalContext.designPatterns.join(", ") || "None identified"}
- Considerations: ${componentContext.additionalContext.suggestedConsiderations.join("; ") || "None"}
` : "- No additional context available"}

**Existing Figma Description:**
${componentContext.existingDescription ? `"${componentContext.existingDescription}"
(Build upon this if present, or create a comprehensive new description)` : "None set \u2014 create a comprehensive description from scratch"}

- Nested Component Instances: ${extractInstanceNames(componentContext.hierarchy).join(", ") || "None detected"}

**IMPORTANT: Focus on what makes this component ready for CODE GENERATION via MCP.**
Evaluate based on these criteria that actually matter for development:

**Analysis Requirements:**

1. **Component Properties**: Identify all configurable properties needed for flexibility
2. **Design Token Usage**: Analyze use of semantic tokens vs hard-coded values  
3. **Component States**: Document all interactive states (hover, focus, active, disabled, etc.)
4. **Component Boundaries**: Ensure clear component definition and structure
5. **Code Generation Readiness**: Assess how well the component can be translated to code
6. **MCP Compatibility**: Evaluate component structure for automated code generation

**Code Generation Focus Areas:**
- **Properties**: What can be configured when using this component
- **Token Usage**: Semantic tokens that maintain design consistency in code
- **States**: Interactive states that need to be implemented in code
- **Variant Organization**: When and how to use Figma component variants
- **Design Handoff**: Information developers need to implement this design

**Container Component Guidelines:**
- If this appears to be a CONTAINER component (e.g., "tabs", "form", "card-group"), focus on layout and organization rather than interaction variants
- Container components typically need fewer variants than individual interactive components
- Only suggest variants for containers if they truly have different layout patterns (e.g., vertical vs horizontal orientation)

**Variant Recommendations Guidelines:**
- Do NOT recommend variants for components that are intentionally single-purpose (icons, badges, simple dividers, containers)
- Only suggest variants when there's clear evidence the component should have multiple visual or functional states
- For CONTAINER components: Focus on layout variants (orientation, spacing) rather than interaction states
- For INDIVIDUAL components: Consider interaction states, sizes, and visual styles
- Base variant suggestions on actual design system patterns visible in the layer structure

**Design Token Focus Areas:**
- **Color Tokens**: Semantic color usage (primary, secondary, neutral, semantic colors)
- **Spacing Tokens**: Consistent spacing patterns (padding, margins, gaps)
- **Typography Tokens**: Font sizes, weights, line heights, letter spacing
- **Effect Tokens**: Shadows, blurs, and other visual effects
- **Border Tokens**: Border radius, stroke weights
- **Layout Tokens**: Grid systems, breakpoints, container sizes

**Response Format (JSON only):**
Set "component" to the Figma node name exactly as given (${componentContext.name}). Do not add the node type, variant counts or a description to it.
{
  "component": "${componentContext.name}",
  "description": "Start with a brief 1-2 sentence summary of what this component is and its key variants/capabilities. Then provide structured sections: PURPOSE: What this component is and its primary function. BEHAVIOUR: Interactive behavior patterns (e.g., 'expanding one accordion panel collapses all others', 'dropdown closes on outside click'). Skip this section if the component is not interactive. COMPOSITION: List all nested/child component instances used (e.g., 'Contains Button, Icon, and Badge sub-components'). Note: AI code generators should check the development codebase for these sub-components before creating new ones. USAGE: When and how to use this component vs alternatives. CODE GENERATION NOTES: Implementation considerations \u2014 mention leveraging existing sub-components from the codebase, design patterns to follow, and interaction details not visible from design specs alone. ${DESCRIPTION_RULE}",
  "props": [
    {
      "name": "property name",
      "type": "string|boolean|number|variant",
      "description": "Property purpose and usage",
      "defaultValue": "default value",
      "required": true/false
    }
  ],
  "states": ["IMPORTANT: Only include visual states that can be represented in Figma designs (hover, focus, disabled, loading, error). Do NOT include states that are purely functional/code-level."],
  "slots": ["slot descriptions for content areas"],
  "variants": {
    "size": ["small", "medium", "large"],
    "variant": ["primary", "secondary", "outline"],
    "orientation": ["horizontal", "vertical"]
  },
  "usage": "When and how to use this component in designs",
  "accessibility": {
    "designConsiderations": ["Design-focused accessibility considerations like color contrast, visual hierarchy, readable text sizes"],
    "visualIndicators": ["Visual cues needed for accessibility (focus rings, state indicators, etc.)"],
    "designGuidance": "How to design this component to be accessible"
  },
  "tokens": {
    "colors": ["names from the real colors list only"],
    "spacing": ["names from the real spacing list only"],
    "typography": ["names from the real typography list only"],
    "effects": ["names from the real effects list only"],
    "borders": ["names from the real borders list only"]
  },
  "propertyCheatSheet": [
    {
      "name": "Property name",
      "values": ["value1", "value2", "value3"],
      "default": "default value",
      "description": "What this property controls"
    }
  ],
  "recommendedProperties": [
    {
      "name": "Figma property name to add (e.g. 'Size', 'Icon Before')",
      "type": "VARIANT|BOOLEAN|TEXT|INSTANCE_SWAP",
      "description": "Why this property improves the component for design system usage and developer handoff",
      "examples": ["specific example values relevant to this component"]
    }
  ],
  "audit": {
    "tokenOpportunities": ["Specific recommendations for design token implementation in Figma"],
    "structureIssues": ["Component structure improvements for better design system integration"]
  },
  "mcpReadiness": {
    "score": "0-100 readiness score for MCP server code generation",
    "strengths": [
      "REQUIRED: List 2-3 specific DESIGN strengths this component already has for code generation",
      "FIGMA-ONLY Examples: 'Clear visual hierarchy in layers', 'Consistent spacing patterns', 'Well-organized component variants', 'Uses Figma variables for colors', 'Semantic layer naming', 'Defined visual states in Figma'"
    ],
    "gaps": [
      "REQUIRED: List 2-4 specific DESIGN gaps that limit MCP code generation effectiveness",
      "FIGMA-ONLY Examples: 'Missing visual states in Figma designs', 'Hard-coded spacing values (not using Figma variables)', 'Unclear component variant organization', 'Inconsistent layer naming conventions', 'No component properties defined in Figma', 'Missing visual feedback states'"
    ],
    "recommendations": [
      "REQUIRED: List 2-4 specific, actionable FIGMA DESIGN recommendations to improve MCP readiness",
      "FIGMA-ONLY Examples: 'Add hover and focus state designs in Figma', 'Replace hard-coded spacing with Figma variables', 'Define component variant properties in Figma', 'Standardize layer naming convention', 'Create missing visual states in component variants', 'Organize color styles into semantic tokens'"
    ],
    "implementationNotes": "Design handoff guidance for developers implementing this component"
  }
}

**Analysis Guidelines:**

1. **Be Figma-Specific**: Focus on what can be improved within Figma designs
2. **Design System Focus**: Consider how this fits into a broader design system
3. **Visual Design**: Prioritize visual consistency, token usage, and design handoff
4. **Component Architecture**: Evaluate how the component is structured in Figma
5. **Practical Recommendations**: Suggest improvements that designers can actually implement

**Recommended Properties Guidelines:**
For the "recommendedProperties" field, compare the component's EXISTING properties against best practices from established design systems (Material Design, Carbon, Ant Design, Polaris, Lightning, Spectrum, etc.):
- Only recommend Figma component properties that do NOT already exist on this component
- Use Figma property types: VARIANT (for enumerated options like size/style), BOOLEAN (for toggles like show/hide icon), TEXT (for editable text like labels), INSTANCE_SWAP (for swappable sub-components like icons)
- Each recommendation must be specific to THIS component type and its actual structure \u2014 do not suggest generic properties that don't apply
- If the component already has comprehensive properties, return an empty array \u2014 never force recommendations
- Consider what developers will need when consuming this component in code

**CRITICAL: AVOID ALL Development-Only Concerns:**
- Do NOT suggest implementing ARIA attributes, accessibility APIs, or semantic HTML (this is code-level)
- Do NOT suggest adding keyboard navigation, event handlers, or interactive behaviors (this is code-level)
- Do NOT suggest functional programming patterns, state management, or controlled/uncontrolled components (this is code-level)
- Do NOT suggest responsive breakpoint behaviors or CSS-specific implementations (this is code-level)
- Do NOT suggest animation tokens, transition timing, or programmatic animations (this is code-level)
- Do NOT suggest API integration, data binding, or dynamic content loading (this is code-level)
- ONLY focus on VISUAL DESIGN and DESIGN SYSTEM concerns that can be addressed within Figma

**Token names:** ${TOKEN_LIST_RULE}

Focus on creating a comprehensive DESIGN analysis that helps designers build scalable, consistent, and well-structured Figma components.${platformPromptSection()}`;
  }
  function extractJSONFromResponse(response) {
    try {
      console.log("\u{1F50D} Starting JSON extraction from LLM response...");
      console.log("\u{1F4DD} Response length:", response.length);
      console.log("\u{1F4DD} Response preview (first 200 chars):", response.substring(0, 200));
      try {
        const parsed = JSON.parse(response.trim());
        console.log("\u2705 Successfully parsed entire response as JSON");
        return parsed;
      } catch (fullParseError) {
        console.log("\u26A0\uFE0F Full response is not valid JSON, trying to extract JSON block...");
      }
      const strategies = [
        // Strategy 1: Look for complete JSON objects with balanced braces
        () => extractBalancedJson(response),
        // Strategy 2: Look for JSON between common delimiters
        () => extractJsonBetweenDelimiters(response),
        // Strategy 3: Find JSON in code blocks
        () => extractJsonFromCodeBlocks(response),
        // Strategy 4: Last resort - original regex approach
        () => extractJsonWithRegex(response)
      ];
      for (let i = 0; i < strategies.length; i++) {
        try {
          console.log(`\u{1F50D} Trying extraction strategy ${i + 1}...`);
          const result = strategies[i]();
          if (result) {
            console.log("\u2705 Successfully extracted JSON with strategy", i + 1);
            return result;
          }
        } catch (strategyError) {
          const errorMessage = strategyError instanceof Error ? strategyError.message : "Unknown error";
          console.log(`\u26A0\uFE0F Strategy ${i + 1} failed:`, errorMessage);
          continue;
        }
      }
      throw new Error("No valid JSON found in response after trying all strategies");
    } catch (error) {
      console.error("\u274C Failed to parse JSON from LLM response:", error);
      console.log("\u{1F4DD} Full response for debugging:", response);
      throw new Error("Invalid JSON response from LLM API");
    }
  }
  function extractBalancedJson(response) {
    const firstBrace = response.indexOf("{");
    if (firstBrace === -1) return null;
    let braceCount = 0;
    let inString = false;
    let escapeNext = false;
    for (let i = firstBrace; i < response.length; i++) {
      const char = response[i];
      if (escapeNext) {
        escapeNext = false;
        continue;
      }
      if (char === "\\") {
        escapeNext = true;
        continue;
      }
      if (char === '"') {
        inString = !inString;
        continue;
      }
      if (!inString) {
        if (char === "{") {
          braceCount++;
        } else if (char === "}") {
          braceCount--;
          if (braceCount === 0) {
            const jsonStr = response.substring(firstBrace, i + 1);
            try {
              return JSON.parse(jsonStr);
            } catch (parseError) {
              console.log("\u26A0\uFE0F Balanced JSON extraction found malformed JSON:", parseError instanceof Error ? parseError.message : "Parse error");
              return null;
            }
          }
        }
      }
    }
    console.log("\u26A0\uFE0F JSON appears to be truncated, attempting reconstruction...");
    return reconstructTruncatedJson(response, firstBrace);
  }
  function reconstructTruncatedJson(response, startIndex) {
    try {
      const jsonStr = response.substring(startIndex);
      const lines = jsonStr.split("\n");
      let reconstructed = "";
      let braceCount = 0;
      let inString = false;
      let escapeNext = false;
      for (let lineIndex = 0; lineIndex < lines.length; lineIndex++) {
        const line = lines[lineIndex];
        for (let i = 0; i < line.length; i++) {
          const char = line[i];
          if (escapeNext) {
            escapeNext = false;
            continue;
          }
          if (char === "\\") {
            escapeNext = true;
            continue;
          }
          if (char === '"') {
            inString = !inString;
            continue;
          }
          if (!inString) {
            if (char === "{") {
              braceCount++;
            } else if (char === "}") {
              braceCount--;
            }
          }
        }
        if (inString || line.trim().endsWith(",") === false && lineIndex < lines.length - 1) {
          break;
        }
        reconstructed += line + "\n";
      }
      while (braceCount > 0) {
        reconstructed += "}\n";
        braceCount--;
      }
      const parsed = JSON.parse(reconstructed.trim());
      console.log("\u2705 Successfully reconstructed truncated JSON");
      return parsed;
    } catch (error) {
      console.log("\u26A0\uFE0F Failed to reconstruct truncated JSON:", error instanceof Error ? error.message : "Unknown error");
      return extractBasicComponentInfo(response);
    }
  }
  function extractBasicComponentInfo(response) {
    try {
      console.log("\u{1F504} Attempting to extract basic component info as fallback...");
      const componentMatch = response.match(/"component":\s*"([^"]+)"/);
      const descriptionMatch = response.match(/"description":\s*"([^"]+)"/);
      if (componentMatch && descriptionMatch) {
        const fallbackData = {
          // Marks a partial reply: only component and description are real
          _partial: true,
          component: componentMatch[1],
          description: descriptionMatch[1],
          props: [],
          states: ["default"],
          variants: {},
          tokens: { colors: [], spacing: [], typography: [] },
          audit: {
            tokenOpportunities: ["Review and simplify component analysis"]
          },
          mcpReadiness: {
            score: 60,
            strengths: ["Component has basic structure"],
            gaps: ["Analysis was incomplete due to response size"],
            recommendations: ["Simplify component structure", "Use MCP-enhanced analysis for better results"]
          },
          propertyCheatSheet: []
        };
        console.log("\u2705 Extracted basic component info as fallback");
        return fallbackData;
      }
      return null;
    } catch (error) {
      console.log("\u26A0\uFE0F Failed to extract basic component info:", error instanceof Error ? error.message : "Unknown error");
      return null;
    }
  }
  function extractJsonBetweenDelimiters(response) {
    const delimiters = [
      ["```json", "```"],
      ["```", "```"],
      ["JSON:", "\n\n"],
      ["Response:", "\n\n"],
      ["{", "}\n"]
    ];
    for (const [start, end] of delimiters) {
      const startIndex = response.indexOf(start);
      if (startIndex === -1) continue;
      const jsonStart = startIndex + start.length;
      let endIndex = response.indexOf(end, jsonStart);
      if (endIndex === -1 && end === "\n\n") {
        endIndex = response.length;
      }
      if (endIndex === -1) continue;
      const jsonStr = response.substring(jsonStart, endIndex).trim();
      try {
        return JSON.parse(jsonStr);
      } catch (parseError) {
        if (jsonStr.startsWith("{")) {
          try {
            return extractBalancedJson(jsonStr);
          } catch (balancedError) {
            continue;
          }
        }
      }
    }
    return null;
  }
  function extractJsonFromCodeBlocks(response) {
    const codeBlockRegex = /```(?:json)?\s*(\{[\s\S]*?\})\s*```/gi;
    let match;
    while ((match = codeBlockRegex.exec(response)) !== null) {
      try {
        return JSON.parse(match[1]);
      } catch (parseError) {
        continue;
      }
    }
    return null;
  }
  function extractJsonWithRegex(response) {
    const jsonMatch = response.match(/\{[\s\S]*\}/);
    if (jsonMatch) {
      return JSON.parse(jsonMatch[0]);
    }
    return null;
  }
  function filterDevelopmentRecommendations(data) {
    if (!data || typeof data !== "object") return data;
    const developmentKeywords = [
      "aria",
      "accessibility api",
      "semantic html",
      "keyboard navigation",
      "event handler",
      "interactive behavior",
      "onclick",
      "onchange",
      "state management",
      "controlled component",
      "uncontrolled component",
      "props",
      "responsive breakpoint",
      "css implementation",
      "@media",
      "animation token",
      "transition timing",
      "programmatic animation",
      "keyframe",
      "api integration",
      "data binding",
      "dynamic content",
      "fetch",
      "axios",
      "implement",
      "add handler",
      "bind event",
      "attach listener",
      "programming pattern",
      "functional pattern",
      "react hook",
      "usestate",
      "useeffect"
    ];
    const isDevelopmentFocused = (text) => {
      const lowerText = text.toLowerCase();
      return developmentKeywords.some((keyword) => lowerText.includes(keyword));
    };
    const filterRecommendationArray = (arr) => {
      if (!Array.isArray(arr)) return arr;
      return arr.filter((item) => {
        if (typeof item === "string") {
          const filtered = !isDevelopmentFocused(item);
          if (!filtered) {
            console.log("\u{1F6AB} [FILTER] Removed development-focused recommendation:", item);
          }
          return filtered;
        }
        return true;
      });
    };
    const filteredData = JSON.parse(JSON.stringify(data));
    if (filteredData.mcpReadiness) {
      if (filteredData.mcpReadiness.recommendations) {
        filteredData.mcpReadiness.recommendations = filterRecommendationArray(filteredData.mcpReadiness.recommendations);
      }
      if (filteredData.mcpReadiness.gaps) {
        filteredData.mcpReadiness.gaps = filterRecommendationArray(filteredData.mcpReadiness.gaps);
      }
    }
    if (filteredData.audit) {
      if (filteredData.audit.tokenOpportunities) {
        filteredData.audit.tokenOpportunities = filterRecommendationArray(filteredData.audit.tokenOpportunities);
      }
      if (filteredData.audit.structureIssues) {
        filteredData.audit.structureIssues = filterRecommendationArray(filteredData.audit.structureIssues);
      }
    }
    if (filteredData.accessibility) {
      if (filteredData.accessibility.designConsiderations) {
        filteredData.accessibility.designConsiderations = filterRecommendationArray(filteredData.accessibility.designConsiderations);
      }
      if (filteredData.accessibility.visualIndicators) {
        filteredData.accessibility.visualIndicators = filterRecommendationArray(filteredData.accessibility.visualIndicators);
      }
    }
    return filteredData;
  }

  // src/api/providers/types.ts
  var LLMError = class extends Error {
    constructor(message, code, statusCode, retryAfter) {
      super(message);
      this.code = code;
      this.statusCode = statusCode;
      this.retryAfter = retryAfter;
      this.name = "LLMError";
    }
  };
  var DEFAULT_MODELS = {
    anthropic: "claude-sonnet-5"
  };
  function detectProviderFromKey(apiKey) {
    return apiKey.trim().startsWith("sk-ant-") ? "anthropic" : void 0;
  }

  // src/api/providers/anthropic.ts
  var MIN_THINKING_HEADROOM_TOKENS = 16e3;
  var ANTHROPIC_MODELS = [
    {
      id: "claude-opus-5",
      name: "Claude Opus 5",
      description: "Flagship model - Most intelligent, best for complex agents and coding",
      contextWindow: 1e6,
      isDefault: false
    },
    {
      id: "claude-sonnet-5",
      name: "Claude Sonnet 5",
      description: "Standard model - Best combination of speed and intelligence, recommended for most tasks",
      contextWindow: 1e6,
      isDefault: true
    },
    {
      id: "claude-haiku-4-5",
      name: "Claude Haiku 4.5",
      description: "Economy model - Fastest with near-frontier intelligence",
      contextWindow: 2e5,
      isDefault: false
    }
  ];
  var TEMPERATURE_MODELS = /* @__PURE__ */ new Set(["claude-haiku-4-5"]);
  var AnthropicProvider = class {
    constructor() {
      this.name = "Anthropic";
      this.id = "anthropic";
      this.endpoint = "https://api.anthropic.com/v1/messages";
      this.keyPrefix = "sk-ant-";
      this.keyPlaceholder = "sk-ant-...";
      this.models = ANTHROPIC_MODELS;
    }
    /**
     * Format a request for the Anthropic API
     */
    formatRequest(config) {
      const request = {
        model: config.model,
        messages: [
          {
            role: "user",
            content: config.prompt.trim()
          }
        ],
        // Claude Opus 5 and Sonnet 5 run adaptive thinking by default, and `max_tokens`
        // caps thinking *plus* the response text. A budget sized around the JSON alone
        // truncates mid-answer once thinking takes a share of it, which surfaces as a
        // parse failure rather than an API error. Floor the budget so both fit; models
        // only bill what they actually emit, so this costs nothing on short responses.
        max_tokens: Math.max(config.maxTokens, MIN_THINKING_HEADROOM_TOKENS)
      };
      if (TEMPERATURE_MODELS.has(config.model) && typeof config.temperature === "number") {
        request.temperature = config.temperature;
      }
      if (config.additionalParams) {
        Object.assign(request, config.additionalParams);
      }
      return request;
    }
    /**
     * Parse Anthropic API response into standardized format
     */
    parseResponse(response) {
      const anthropicResponse = response;
      if (!anthropicResponse.content || !Array.isArray(anthropicResponse.content)) {
        throw new LLMError(
          "Invalid response format from Anthropic API: missing content array",
          "INVALID_REQUEST" /* INVALID_REQUEST */
        );
      }
      const textContent = anthropicResponse.content.filter((block) => block.type === "text").map((block) => block.text).join("\n");
      if (!textContent) {
        throw new LLMError(
          "Invalid response format from Anthropic API: no text content found",
          "INVALID_REQUEST" /* INVALID_REQUEST */
        );
      }
      return {
        content: textContent.trim(),
        model: anthropicResponse.model,
        usage: anthropicResponse.usage ? {
          promptTokens: anthropicResponse.usage.input_tokens,
          completionTokens: anthropicResponse.usage.output_tokens,
          totalTokens: anthropicResponse.usage.input_tokens + anthropicResponse.usage.output_tokens
        } : void 0,
        metadata: {
          id: anthropicResponse.id,
          stopReason: anthropicResponse.stop_reason
        }
      };
    }
    /**
     * Validate API key format for Anthropic
     */
    validateApiKey(apiKey) {
      if (!apiKey || typeof apiKey !== "string") {
        return {
          isValid: false,
          error: "API Key Required: Please provide a valid Claude API key."
        };
      }
      const trimmedKey = apiKey.trim();
      if (trimmedKey.length === 0) {
        return {
          isValid: false,
          error: "API Key Required: The Claude API key cannot be empty."
        };
      }
      if (!trimmedKey.startsWith(this.keyPrefix)) {
        return {
          isValid: false,
          error: `Invalid API Key Format: Claude API keys should start with "${this.keyPrefix}". Please check your API key.`
        };
      }
      if (trimmedKey.startsWith("sk-ant-admin")) {
        return {
          isValid: false,
          error: 'This is an Anthropic Admin API key (sk-ant-admin...), which manages your organization but cannot call Claude models. Ask your admin to create a standard API key instead (Console \u2192 API Keys \u2192 Create Key), which starts with "sk-ant-api...".'
        };
      }
      if (trimmedKey.length < 40) {
        return {
          isValid: false,
          error: "Invalid API Key Format: The API key appears to be too short. Please verify you copied the complete key."
        };
      }
      return { isValid: true };
    }
    /**
     * Get HTTP headers for Anthropic API requests
     */
    getHeaders(apiKey) {
      return {
        "content-type": "application/json",
        "x-api-key": apiKey.trim(),
        "anthropic-version": "2023-06-01",
        "anthropic-dangerous-direct-browser-access": "true"
      };
    }
    /**
     * Get the default model for Anthropic
     */
    getDefaultModel() {
      const defaultModel = this.models.find((model) => model.isDefault);
      return defaultModel || this.models[1];
    }
    /**
     * Handle Anthropic-specific error responses
     */
    handleError(statusCode, response) {
      var _a;
      const errorResponse = response;
      const errorMessage = ((_a = errorResponse == null ? void 0 : errorResponse.error) == null ? void 0 : _a.message) || (typeof response === "string" ? response : "Unknown error");
      switch (statusCode) {
        case 400:
          if (errorMessage.toLowerCase().includes("credit balance")) {
            return new LLMError(
              `Claude API Error (400): ${errorMessage} Add credits to the account that issued this key at platform.claude.com \u2014 API usage is billed separately from Claude subscriptions.`,
              "INVALID_REQUEST" /* INVALID_REQUEST */,
              400
            );
          }
          return new LLMError(
            `Claude API Error (400): ${errorMessage}. Please check your request format.`,
            "INVALID_REQUEST" /* INVALID_REQUEST */,
            400
          );
        case 401:
          return new LLMError(
            `Claude API Error (401): ${errorMessage} Check your Claude API key in settings \u2014 it must be a standard API key (sk-ant-api...), not an Admin key, and must be active in your organization's Console.`,
            "INVALID_API_KEY" /* INVALID_API_KEY */,
            401
          );
        case 403:
          return new LLMError(
            `Claude API Error (403): ${errorMessage} Your key was recognized but lacks permission \u2014 common causes: the organization restricts which models or workspaces this key can use, or the key's workspace has a spend limit of $0. Ask your admin to check the key's permissions in the Anthropic Console.`,
            "INVALID_API_KEY" /* INVALID_API_KEY */,
            403
          );
        case 404:
          return new LLMError(
            `Claude API Error (404): ${errorMessage}. The requested model may not be available.`,
            "MODEL_NOT_FOUND" /* MODEL_NOT_FOUND */,
            404
          );
        case 429:
          return new LLMError(
            "Claude API Error (429): Rate limit exceeded. Please try again later.",
            "RATE_LIMIT_EXCEEDED" /* RATE_LIMIT_EXCEEDED */,
            429
          );
        case 500:
          return new LLMError(
            "Claude API Error (500): Server error. The Claude API is experiencing issues. Please try again later.",
            "SERVER_ERROR" /* SERVER_ERROR */,
            500
          );
        case 503:
          return new LLMError(
            "Claude API Error (503): Service unavailable. The Claude API is temporarily down. Please try again later.",
            "SERVICE_UNAVAILABLE" /* SERVICE_UNAVAILABLE */,
            503
          );
        default:
          return new LLMError(
            `Claude API Error (${statusCode}): ${errorMessage}`,
            "UNKNOWN_ERROR" /* UNKNOWN_ERROR */,
            statusCode
          );
      }
    }
  };
  var anthropicProvider = new AnthropicProvider();

  // src/api/providers/index.ts
  var providers = {
    anthropic: anthropicProvider
  };
  var providerIds = ["anthropic"];
  function getProvider(providerId) {
    const provider = providers[providerId];
    if (!provider) {
      throw new LLMError(
        `Unknown provider: ${providerId}`,
        "INVALID_REQUEST" /* INVALID_REQUEST */,
        400
      );
    }
    return provider;
  }
  async function listProvidersWithKeys() {
    const configured = [];
    for (const providerId of providerIds) {
      try {
        const key = await figma.clientStorage.getAsync(
          STORAGE_KEYS.apiKey(providerId)
        );
        if (key && key.trim()) {
          configured.push(providerId);
        }
      } catch (e) {
      }
    }
    return configured;
  }
  async function callProvider(providerId, apiKey, config) {
    const provider = getProvider(providerId);
    const validation = provider.validateApiKey(apiKey);
    if (!validation.isValid) {
      throw new LLMError(
        validation.error || "Invalid API key format",
        "INVALID_API_KEY" /* INVALID_API_KEY */,
        401
      );
    }
    const requestBody = provider.formatRequest(config);
    const headers = provider.getHeaders(apiKey);
    const endpoint = provider.endpoint;
    try {
      console.log(`Making ${provider.name} API call to ${endpoint}...`);
      const response = await fetch(endpoint, {
        method: "POST",
        headers,
        body: JSON.stringify(requestBody)
      });
      if (!response.ok) {
        let errorData;
        try {
          errorData = await response.json();
        } catch (e) {
          errorData = await response.text();
        }
        throw provider.handleError(response.status, errorData);
      }
      const data = await response.json();
      console.log(`${provider.name} API response status: ${response.status}`);
      console.log(`${provider.name} API response keys:`, Object.keys(data));
      return provider.parseResponse(data);
    } catch (error) {
      if (error instanceof LLMError) {
        throw error;
      }
      console.error(`${provider.name} request to ${endpoint} failed:`, error);
      const rawMessage = error instanceof Error ? error.message : typeof error === "string" ? error : (() => {
        try {
          return JSON.stringify(error);
        } catch (e) {
          return String(error);
        }
      })();
      let host = endpoint;
      try {
        host = new URL(endpoint).host;
      } catch (e) {
      }
      const lower = rawMessage.toLowerCase();
      if (lower.includes("whitelist") || lower.includes("not allowed") || lower.includes("allowedDomains".toLowerCase()) || lower.includes("non-whitelisted")) {
        throw new LLMError(
          `Figma blocked the request to "${host}". This domain isn't in the plugin's network allowlist. (${rawMessage})`,
          "NETWORK_ERROR" /* NETWORK_ERROR */
        );
      }
      if (lower.includes("failed to fetch") || lower.includes("networkerror") || lower.includes("network request")) {
        throw new LLMError(
          `Network error connecting to ${provider.name} at "${host}". Check your internet connection and that the endpoint URL is correct and reachable. (${rawMessage})`,
          "NETWORK_ERROR" /* NETWORK_ERROR */
        );
      }
      throw new LLMError(
        `Unexpected error calling ${provider.name} at "${host}": ${rawMessage || "no error detail was provided by the runtime"}`,
        "UNKNOWN_ERROR" /* UNKNOWN_ERROR */
      );
    }
  }
  var STORAGE_KEYS = {
    /** Selected provider ID */
    SELECTED_PROVIDER: "selected-provider",
    /** Selected model ID */
    SELECTED_MODEL: "selected-model",
    /** API key storage (per provider) */
    apiKey: (providerId) => `${providerId}-api-key`,
    /** Legacy Claude key (for migration) */
    LEGACY_CLAUDE_KEY: "claude-api-key",
    LEGACY_CLAUDE_MODEL: "claude-model"
  };
  var DEFAULTS = {
    provider: "anthropic",
    model: DEFAULT_MODELS.anthropic
  };
  async function checkLegacyMigration() {
    try {
      const legacyKey = await figma.clientStorage.getAsync(STORAGE_KEYS.LEGACY_CLAUDE_KEY);
      const legacyModel = await figma.clientStorage.getAsync(STORAGE_KEYS.LEGACY_CLAUDE_MODEL);
      if (legacyKey) {
        return {
          needsMigration: true,
          legacyKey,
          legacyModel
        };
      }
      return { needsMigration: false };
    } catch (e) {
      return { needsMigration: false };
    }
  }
  async function migrateLegacyStorage() {
    const migration = await checkLegacyMigration();
    if (!migration.needsMigration) {
      return;
    }
    console.log("Migrating legacy Claude storage to multi-provider format...");
    if (migration.legacyKey) {
      await figma.clientStorage.setAsync(STORAGE_KEYS.apiKey("anthropic"), migration.legacyKey);
    }
    await figma.clientStorage.setAsync(STORAGE_KEYS.SELECTED_PROVIDER, "anthropic");
    if (migration.legacyModel) {
      await figma.clientStorage.setAsync(STORAGE_KEYS.SELECTED_MODEL, migration.legacyModel);
    }
    await figma.clientStorage.deleteAsync(STORAGE_KEYS.LEGACY_CLAUDE_KEY);
    await figma.clientStorage.deleteAsync(STORAGE_KEYS.LEGACY_CLAUDE_MODEL);
    console.log("Migration complete");
  }
  async function loadProviderConfig() {
    await migrateLegacyStorage();
    const savedProvider = await figma.clientStorage.getAsync(STORAGE_KEYS.SELECTED_PROVIDER);
    const providerId = savedProvider && savedProvider in providers ? savedProvider : DEFAULTS.provider;
    const savedModelId = await figma.clientStorage.getAsync(STORAGE_KEYS.SELECTED_MODEL);
    const apiKey = await figma.clientStorage.getAsync(STORAGE_KEYS.apiKey(providerId));
    const isKnownModel = savedModelId ? providers[providerId].models.some((m) => m.id === savedModelId) : false;
    const modelId = isKnownModel && savedModelId ? savedModelId : DEFAULT_MODELS[providerId];
    if (savedModelId && !isKnownModel) {
      await figma.clientStorage.setAsync(STORAGE_KEYS.SELECTED_MODEL, modelId);
    }
    return { providerId, modelId, apiKey };
  }
  async function saveProviderConfig(providerId, modelId, apiKey) {
    await figma.clientStorage.setAsync(STORAGE_KEYS.SELECTED_PROVIDER, providerId);
    await figma.clientStorage.setAsync(STORAGE_KEYS.SELECTED_MODEL, modelId);
    if (apiKey !== void 0) {
      await figma.clientStorage.setAsync(STORAGE_KEYS.apiKey(providerId), apiKey);
    }
  }
  async function clearProviderKey(providerId) {
    await figma.clientStorage.deleteAsync(STORAGE_KEYS.apiKey(providerId));
  }

  // src/core/consistency-engine.ts
  var _ComponentConsistencyEngine = class _ComponentConsistencyEngine {
    constructor(config = {}) {
      this.cache = /* @__PURE__ */ new Map();
      this.designSystemsKnowledge = null;
      this.knowledgeLoadPromise = null;
      this.config = __spreadValues({
        enableCaching: true,
        enableMCPIntegration: false,
        // opt-in only (knowledge-pref)
        mcpServerUrl: "https://design-systems-mcp.southleft-llc.workers.dev/mcp",
        consistencyThreshold: 0.95
      }, config);
    }
    /**
     * Generate a deterministic hash for a component based on its structure
     */
    generateComponentHash(context, tokens2) {
      var _a, _b;
      const hashInput = {
        name: context.name,
        type: context.type,
        hierarchy: this.normalizeHierarchy(context.hierarchy),
        frameStructure: context.frameStructure,
        detectedStyles: context.detectedStyles,
        tokenFingerprint: this.generateTokenFingerprint(tokens2),
        // Editing the component description must invalidate the cached analysis
        // (the description feeds the audit's description checks and prompts).
        existingDescription: context.existingDescription || "",
        // Don't include dynamic context that could vary
        staticProperties: {
          hasInteractiveElements: ((_a = context.additionalContext) == null ? void 0 : _a.hasInteractiveElements) || false,
          componentFamily: ((_b = context.additionalContext) == null ? void 0 : _b.componentFamily) || "generic"
        }
      };
      return this.createHash(JSON.stringify(hashInput));
    }
    /**
     * Get cached analysis if available and valid
     */
    getCachedAnalysis(hash) {
      if (!this.config.enableCaching) return null;
      const cached = this.cache.get(hash);
      if (!cached) return null;
      const isExpired = Date.now() - cached.timestamp > 24 * 60 * 60 * 1e3;
      if (isExpired) {
        this.cache.delete(hash);
        return null;
      }
      console.log("\u2705 Using cached analysis for component hash:", hash);
      return cached;
    }
    /**
     * Cache analysis result
     */
    cacheAnalysis(hash, result) {
      var _a;
      if (!this.config.enableCaching) return;
      this.cache.set(hash, {
        hash,
        result,
        timestamp: Date.now(),
        mcpKnowledgeVersion: ((_a = this.designSystemsKnowledge) == null ? void 0 : _a.version) || "1.0.0"
      });
      console.log("\u{1F4BE} Cached analysis for component hash:", hash);
    }
    /**
    * Load design systems knowledge from MCP server.
    *
    * Memoized: the knowledge is loaded once (in the background at plugin init)
    * and reused for KNOWLEDGE_TTL_MS. Without the guard, every Analyze click
    * re-ran an MCP connectivity check plus four knowledge queries (~1-5s of
    * fixed network latency per analysis). Concurrent callers share one in-flight
    * load instead of racing.
    */
    /** Turn the remote knowledge service on or off; a change drops what was loaded */
    setKnowledgeEnabled(on) {
      if (this.config.enableMCPIntegration === on) return;
      this.config.enableMCPIntegration = on;
      this.designSystemsKnowledge = null;
    }
    async loadDesignSystemsKnowledge() {
      const knowledge = this.designSystemsKnowledge;
      if (knowledge && Date.now() - knowledge.lastUpdated < _ComponentConsistencyEngine.KNOWLEDGE_TTL_MS) {
        return;
      }
      if (this.knowledgeLoadPromise) {
        return this.knowledgeLoadPromise;
      }
      const load = this.doLoadDesignSystemsKnowledge();
      this.knowledgeLoadPromise = load;
      try {
        await load;
      } finally {
        this.knowledgeLoadPromise = null;
      }
    }
    async doLoadDesignSystemsKnowledge() {
      if (!this.config.enableMCPIntegration) {
        console.log("\u{1F4DA} MCP integration disabled, using fallback knowledge");
        this.loadFallbackKnowledge();
        return;
      }
      try {
        console.log("\u{1F504} Loading design systems knowledge from MCP...");
        const connectivityTest = await this.testMCPConnectivity();
        if (!connectivityTest) {
          console.warn("\u26A0\uFE0F MCP server not accessible, using fallback knowledge");
          this.loadFallbackKnowledge();
          return;
        }
        const [componentKnowledge, tokenKnowledge, accessibilityKnowledge, scoringKnowledge] = await Promise.allSettled([
          this.queryMCP("component analysis best practices"),
          this.queryMCP("design token naming conventions and patterns"),
          this.queryMCP("design system accessibility requirements"),
          this.queryMCP("design system component scoring methodology")
        ]);
        this.designSystemsKnowledge = {
          version: "1.0.0",
          components: this.processComponentKnowledge(
            componentKnowledge.status === "fulfilled" ? componentKnowledge.value : null
          ),
          tokens: this.processKnowledgeContent(
            tokenKnowledge.status === "fulfilled" ? tokenKnowledge.value : null
          ),
          accessibility: this.processKnowledgeContent(
            accessibilityKnowledge.status === "fulfilled" ? accessibilityKnowledge.value : null
          ),
          scoring: this.processKnowledgeContent(
            scoringKnowledge.status === "fulfilled" ? scoringKnowledge.value : null
          ),
          lastUpdated: Date.now()
        };
        const successfulQueries = [componentKnowledge, tokenKnowledge, accessibilityKnowledge, scoringKnowledge].filter((result) => result.status === "fulfilled").length;
        if (successfulQueries > 0) {
          console.log(`\u2705 Design systems knowledge loaded successfully (${successfulQueries}/4 queries successful)`);
        } else {
          console.warn("\u26A0\uFE0F All MCP queries failed, using fallback knowledge");
          this.loadFallbackKnowledge();
        }
      } catch (error) {
        console.warn("\u26A0\uFE0F Failed to load design systems knowledge:", error);
        this.loadFallbackKnowledge();
      }
    }
    /**
    * Test MCP server connectivity using MCP initialization instead of health endpoint
    */
    async testMCPConnectivity() {
      var _a, _b;
      try {
        console.log("\u{1F517} Testing MCP server connectivity...");
        const timeoutPromise = new Promise(
          (_, reject) => setTimeout(() => reject(new Error("Connectivity test timeout")), 5e3)
        );
        const initPayload = {
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion: "2024-11-05",
            capabilities: { roots: { listChanged: true } },
            clientInfo: { name: "rubylint", version: "2.0.0" }
          }
        };
        if (!this.config.mcpServerUrl) {
          throw new Error("MCP server URL not configured");
        }
        const fetchPromise = fetch(this.config.mcpServerUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(initPayload)
        });
        const response = await Promise.race([fetchPromise, timeoutPromise]);
        if (response.ok) {
          const data = await response.json();
          if ((_b = (_a = data.result) == null ? void 0 : _a.serverInfo) == null ? void 0 : _b.name) {
            console.log(`\u2705 MCP server accessible: ${data.result.serverInfo.name}`);
            return true;
          }
        }
        console.warn(`\u26A0\uFE0F MCP server returned ${response.status}`);
        return false;
      } catch (error) {
        console.warn("\u26A0\uFE0F MCP server connectivity test failed:", error);
        return false;
      }
    }
    /**
     * Query the design systems MCP server using proper JSON-RPC protocol
     */
    async queryMCP(query) {
      try {
        console.log(`\u{1F50D} Querying MCP for: "${query}"`);
        const timeoutPromise = new Promise(
          (_, reject) => setTimeout(() => reject(new Error("MCP query timeout")), 5e3)
        );
        if (!this.config.mcpServerUrl) {
          throw new Error("MCP server URL not configured");
        }
        const searchPayload = {
          jsonrpc: "2.0",
          id: Math.floor(Math.random() * 1e3) + 2,
          // Random ID > 1 (1 is used for init)
          method: "tools/call",
          params: {
            name: "search_design_knowledge",
            arguments: {
              query,
              limit: 5,
              category: "components"
            }
          }
        };
        const fetchPromise = fetch(this.config.mcpServerUrl, {
          method: "POST",
          headers: {
            "Content-Type": "application/json"
          },
          body: JSON.stringify(searchPayload)
        });
        const response = await Promise.race([fetchPromise, timeoutPromise]);
        if (!response.ok) {
          throw new Error(`MCP query failed: ${response.status} ${response.statusText}`);
        }
        const result = await response.json();
        console.log(`\u2705 MCP query successful for: "${query}"`);
        if (result.result && result.result.content) {
          return {
            results: result.result.content.map((item) => ({
              title: item.title || "Design System Knowledge",
              content: item.content || item.description || "Knowledge content",
              category: "design-systems"
            }))
          };
        }
        return { results: [] };
      } catch (error) {
        console.warn(`\u26A0\uFE0F MCP query failed for "${query}":`, error);
        return this.getFallbackKnowledgeForQuery(query);
      }
    }
    /**
     * Create deterministic analysis prompt with MCP knowledge
     */
    createDeterministicPrompt(context) {
      const basePrompt = this.createBasePrompt(context);
      const mcpGuidance = this.getMCPGuidance(context);
      const scoringCriteria = this.getScoringCriteria(context);
      return WRITING_STYLE + `${basePrompt}

**CONSISTENCY REQUIREMENTS:**
- Use DETERMINISTIC analysis based on the exact component structure provided
- Apply CONSISTENT scoring criteria for identical components
- Follow established design system patterns and conventions
- Provide REPRODUCIBLE results for the same input

**DESIGN SYSTEMS GUIDANCE:**
${mcpGuidance}

**SCORING METHODOLOGY:**
${scoringCriteria}

**DETERMINISTIC SETTINGS:**
- Analysis must be based solely on the provided component structure
- Scores must be calculated using objective criteria
- Recommendations must follow established design system patterns
- Response format must be exactly as specified (JSON only)
- Set "component" to the Figma node name exactly as given (${context.name}). Do not add the node type, variant counts or a description to it.

**RESPONSE FORMAT (JSON only - no explanatory text):**
{
  "component": "${context.name}",
  "description": "Detailed component description based on structure analysis",
  "score": {
    "overall": 85,
    "breakdown": {
      "structure": 90,
      "tokens": 80,
      "accessibility": 85,
      "consistency": 90
    }
  },
  "props": [...],
  "states": [...],
  "slots": [...],
  "variants": {...},
  "usage": "Usage guidelines",
  "accessibility": {...},
  "tokens": {...},
  "audit": {...},
  "mcpReadiness": {...}
}${platformPromptSection()}`;
    }
    /**
     * Validate analysis result for consistency
     */
    validateAnalysisConsistency(result, context) {
      var _a, _b, _c, _d, _e;
      const issues = [];
      if (!((_a = result.metadata) == null ? void 0 : _a.component)) issues.push("Missing component name");
      if (!((_b = result.metadata) == null ? void 0 : _b.description)) issues.push("Missing component description");
      if (!this.isValidScore((_d = (_c = result.metadata) == null ? void 0 : _c.mcpReadiness) == null ? void 0 : _d.score)) {
        issues.push("Invalid or missing MCP readiness score");
      }
      const family = (_e = context.additionalContext) == null ? void 0 : _e.componentFamily;
      if (family && !this.validateComponentFamilyConsistency(result, family)) {
        issues.push(`Inconsistent analysis for ${family} component family`);
      }
      if (!this.validateTokenRecommendations(result.tokens)) {
        issues.push("Inconsistent token recommendations");
      }
      if (issues.length > 0) {
        console.warn("\u26A0\uFE0F Analysis consistency issues found:", issues);
        return false;
      }
      return true;
    }
    /**
     * Apply consistency corrections to analysis result
     */
    applyConsistencyCorrections(result, context) {
      var _a;
      const corrected = __spreadValues({}, result);
      if ((_a = context.additionalContext) == null ? void 0 : _a.componentFamily) {
        corrected.metadata = this.applyComponentFamilyCorrections(
          corrected.metadata,
          context.additionalContext.componentFamily
        );
      }
      corrected.tokens = this.applyTokenConsistencyCorrections(corrected.tokens);
      corrected.metadata.mcpReadiness = this.ensureConsistentScoring(
        corrected.metadata.mcpReadiness || {},
        context
      );
      return corrected;
    }
    // Private helper methods
    normalizeHierarchy(hierarchy) {
      return hierarchy.map((item) => ({
        name: item.name.toLowerCase().trim(),
        type: item.type,
        depth: item.depth
      }));
    }
    // Includes each token's name, value, node and property: a cache hit returns
    // the cached token list, so any edit that changes a finding (a new
    // hard-coded value, a rebound variable, 8px → 12px) must miss the cache.
    generateTokenFingerprint(tokens2) {
      const fingerprint = tokens2.map((token) => {
        var _a, _b;
        return [
          token.type,
          token.isToken,
          token.source,
          token.name,
          token.value,
          ((_a = token.context) == null ? void 0 : _a.nodeId) || "",
          ((_b = token.context) == null ? void 0 : _b.property) || ""
        ].join(":");
      }).sort().join("|");
      return this.createHash(fingerprint);
    }
    createHash(input) {
      let hash = 0;
      if (input.length === 0) return hash.toString();
      for (let i = 0; i < input.length; i++) {
        const char = input.charCodeAt(i);
        hash = (hash << 5) - hash + char;
        hash = hash & hash;
      }
      return Math.abs(hash).toString(36);
    }
    createBasePrompt(context) {
      var _a, _b, _c, _d;
      return `You are an expert design system architect analyzing a Figma component for comprehensive metadata and design token recommendations.

**Component Analysis Context:**
- Component Name: ${context.name}
- Component Type: ${context.type}
- Layer Structure: ${JSON.stringify(context.hierarchy, null, 2)}
- Frame Structure: ${JSON.stringify(context.frameStructure)}
- Detected Styles: ${JSON.stringify(context.detectedStyles)}
- Component Family: ${((_a = context.additionalContext) == null ? void 0 : _a.componentFamily) || "generic"}
- Interactive Elements: ${((_b = context.additionalContext) == null ? void 0 : _b.hasInteractiveElements) || false}
- Design Patterns: ${((_d = (_c = context.additionalContext) == null ? void 0 : _c.designPatterns) == null ? void 0 : _d.join(", ")) || "none"}`;
    }
    getMCPGuidance(context) {
      var _a;
      if (!this.designSystemsKnowledge) {
        return this.getFallbackGuidance(context);
      }
      const family = ((_a = context.additionalContext) == null ? void 0 : _a.componentFamily) || "generic";
      const guidance = this.designSystemsKnowledge.components[family] || this.designSystemsKnowledge.components.generic;
      return guidance || this.getFallbackGuidance(context);
    }
    getScoringCriteria(_context) {
      var _a;
      if (!((_a = this.designSystemsKnowledge) == null ? void 0 : _a.scoring)) {
        return this.getFallbackScoringCriteria();
      }
      return this.designSystemsKnowledge.scoring;
    }
    processComponentKnowledge(knowledge) {
      if (!knowledge || !knowledge.results || !Array.isArray(knowledge.results)) {
        console.log("\u{1F4DD} No component knowledge available, using defaults");
        return this.getDefaultComponentKnowledge();
      }
      const processed = {};
      knowledge.results.forEach((result) => {
        if (result.title && result.content) {
          const componentType = this.extractComponentType(result.title);
          processed[componentType] = result.content;
        }
      });
      const defaults = this.getDefaultComponentKnowledge();
      return __spreadValues(__spreadValues({}, defaults), processed);
    }
    extractComponentType(title) {
      const titleLower = title.toLowerCase();
      if (titleLower.includes("button")) return "button";
      if (titleLower.includes("avatar")) return "avatar";
      if (titleLower.includes("input") || titleLower.includes("field")) return "input";
      if (titleLower.includes("card")) return "card";
      if (titleLower.includes("badge") || titleLower.includes("tag")) return "badge";
      return "generic";
    }
    processKnowledgeContent(knowledge) {
      if (!knowledge || !knowledge.results || !Array.isArray(knowledge.results)) {
        return "";
      }
      return knowledge.results.map((result) => result.content).filter((content) => content).join("\n\n");
    }
    getDefaultComponentKnowledge() {
      return {
        button: "Button components require comprehensive state management (default, hover, focus, active, disabled). Score based on state completeness (45%), semantic token usage (35%), and accessibility (20%).",
        avatar: "Avatar components should support multiple sizes and states. Interactive avatars need hover/focus states. Score based on size variants (25%), state coverage (25%), image handling (25%), and fallback mechanisms (25%).",
        card: "Card components need consistent spacing, proper content hierarchy, and optional interactive states. Score based on content structure (30%), spacing consistency (25%), optional interactivity (25%), and token usage (20%).",
        badge: "Badge components are typically status indicators with semantic color usage. Score based on semantic color mapping (40%), size variants (30%), content clarity (20%), and accessibility (10%).",
        input: "Form input components require comprehensive state management and accessibility. Score based on state completeness (35%), accessibility compliance (30%), validation feedback (20%), and token usage (15%).",
        icon: "Icon components should be scalable and consistent. Score based on sizing flexibility (35%), accessibility (35%), and style consistency (30%).",
        generic: "Generic components should follow basic design system principles. Score based on structure clarity (35%), token usage (35%), and accessibility basics (30%)."
      };
    }
    getFallbackKnowledgeForQuery(query) {
      return {
        results: [
          {
            title: `Fallback guidance for ${query}`,
            content: this.getFallbackContentForQuery(query),
            category: "fallback"
          }
        ]
      };
    }
    getFallbackContentForQuery(query) {
      if (query.includes("component analysis")) {
        return "Components should follow consistent naming, use design tokens, implement proper states, and maintain accessibility standards.";
      }
      if (query.includes("token")) {
        return "Design tokens should use semantic naming patterns like semantic-color-primary, spacing-md-16px, and text-size-lg-18px.";
      }
      if (query.includes("accessibility")) {
        return "Ensure WCAG 2.1 AA compliance with proper ARIA labels, keyboard support, and color contrast.";
      }
      if (query.includes("scoring")) {
        return "Score components based on structure (25%), token usage (25%), accessibility (25%), and consistency (25%).";
      }
      return "Follow established design system best practices for consistency and scalability.";
    }
    getFallbackGuidance(context) {
      var _a;
      const family = ((_a = context.additionalContext) == null ? void 0 : _a.componentFamily) || "generic";
      const guidanceMap = {
        button: "Buttons require all interactive states (default, hover, focus, active, disabled). Score based on state completeness (45%), semantic token usage (35%), and accessibility (20%).",
        avatar: "Avatars should support multiple sizes and states. Interactive avatars need hover/focus states. Score based on size variants (25%), state coverage (25%), image handling (25%), and fallback mechanisms (25%).",
        card: "Cards need consistent spacing, proper content hierarchy, and optional interactive states. Score based on content structure (30%), spacing consistency (25%), optional interactivity (25%), and token usage (20%).",
        badge: "Badges are typically status indicators with semantic color usage. Score based on semantic color mapping (40%), size variants (30%), content clarity (20%), and accessibility (10%).",
        input: "Form inputs require comprehensive state management and accessibility. Score based on state completeness (35%), accessibility compliance (30%), validation feedback (20%), and token usage (15%).",
        generic: "Generic components should follow basic design system principles. Score based on structure clarity (35%), token usage (35%), and accessibility basics (30%)."
      };
      return guidanceMap[family] || guidanceMap.generic;
    }
    getFallbackScoringCriteria() {
      return `
    **MCP Readiness Scoring (0-100):**
    - **Structure (25%)**: Clear hierarchy, logical organization, proper nesting
    - **Tokens (25%)**: Design token usage vs hard-coded values
    - **Accessibility (25%)**: WCAG compliance, keyboard support, ARIA labels
    - **Consistency (25%)**: Naming conventions, pattern adherence, scalability

    **Score Calculation:**
    - 90-100: Production ready, comprehensive implementation
    - 80-89: Good implementation, minor improvements needed
    - 70-79: Solid foundation, some important gaps
    - 60-69: Basic implementation, significant improvements needed
    - Below 60: Major issues, substantial rework required
    `;
    }
    loadFallbackKnowledge() {
      this.designSystemsKnowledge = {
        version: "1.0.0-fallback",
        components: {
          button: "Button components require comprehensive state management",
          avatar: "Avatar components should support size variants and interactive states",
          card: "Card components need consistent spacing and content hierarchy",
          badge: "Badge components should use semantic colors for status indication",
          input: "Input components require comprehensive accessibility and validation",
          generic: "Generic components should follow basic design system principles"
        },
        tokens: "Use semantic token naming: semantic-color-primary, spacing-md-16px, text-size-lg-18px",
        accessibility: "Ensure WCAG 2.1 AA compliance with proper ARIA labels and keyboard support",
        scoring: this.getFallbackScoringCriteria(),
        lastUpdated: Date.now()
      };
    }
    isValidScore(score) {
      return typeof score === "number" && score >= 0 && score <= 100;
    }
    validateComponentFamilyConsistency(result, family) {
      const metadata = result.metadata;
      switch (family) {
        case "button":
          return this.validateButtonComponent(metadata);
        case "avatar":
          return this.validateAvatarComponent(metadata);
        case "input":
          return this.validateInputComponent(metadata);
        default:
          return true;
      }
    }
    validateButtonComponent(metadata) {
      var _a;
      const hasInteractiveStates = (_a = metadata.states) == null ? void 0 : _a.some(
        (state) => ["hover", "focus", "active", "disabled"].includes(state.toLowerCase())
      );
      return hasInteractiveStates || false;
    }
    validateAvatarComponent(metadata) {
      var _a, _b, _c;
      const hasSizeVariants = ((_b = (_a = metadata.variants) == null ? void 0 : _a.size) == null ? void 0 : _b.length) > 0;
      const hasSizeProps = (_c = metadata.props) == null ? void 0 : _c.some(
        (prop) => prop.name.toLowerCase().includes("size")
      );
      return hasSizeVariants || hasSizeProps || false;
    }
    validateInputComponent(metadata) {
      var _a;
      const hasFormStates = (_a = metadata.states) == null ? void 0 : _a.some(
        (state) => ["focus", "error", "disabled", "filled"].includes(state.toLowerCase())
      );
      return hasFormStates || false;
    }
    validateTokenRecommendations(tokens2) {
      var _a;
      const hasSemanticColors = (_a = tokens2.colors) == null ? void 0 : _a.some(
        (token) => token.name.includes("semantic-") || token.name.includes("primary") || token.name.includes("secondary")
      );
      return hasSemanticColors !== false;
    }
    applyComponentFamilyCorrections(metadata, family) {
      var _a, _b, _c;
      const corrected = __spreadValues({}, metadata);
      switch (family) {
        case "button":
          if (!((_a = corrected.states) == null ? void 0 : _a.includes("hover"))) {
            corrected.states = [...corrected.states || [], "hover", "focus", "active", "disabled"];
          }
          break;
        case "avatar":
          if (!((_b = corrected.variants) == null ? void 0 : _b.size) && !((_c = corrected.props) == null ? void 0 : _c.some((p) => p.name.includes("size")))) {
            corrected.variants = __spreadProps(__spreadValues({}, corrected.variants), { size: ["small", "medium", "large"] });
          }
          break;
      }
      return corrected;
    }
    applyTokenConsistencyCorrections(tokens2) {
      if (!tokens2) return tokens2;
      const corrected = __spreadValues({}, tokens2);
      return corrected;
    }
    ensureConsistentScoring(mcpReadiness, _context) {
      return __spreadProps(__spreadValues({}, mcpReadiness), {
        score: mcpReadiness.score || 0
      });
    }
  };
  /** Knowledge is refreshed at most this often; every Analyze click awaits it. */
  _ComponentConsistencyEngine.KNOWLEDGE_TTL_MS = 30 * 60 * 1e3;
  var ComponentConsistencyEngine = _ComponentConsistencyEngine;
  var consistencyEngine = new ComponentConsistencyEngine({
    enableCaching: true,
    enableMCPIntegration: false,
    // opt-in from Settings (knowledge-pref)
    mcpServerUrl: "https://design-systems-mcp.southleft-llc.workers.dev/mcp"
  });

  // src/core/properties/swap.ts
  async function readableSwapProperties(props, defs, nameOf) {
    if (!defs) return props;
    const swaps = /* @__PURE__ */ new Map();
    for (const [key, def] of Object.entries(defs)) {
      if (def && def.type === "INSTANCE_SWAP") swaps.set(key.split("#")[0].trim().toLowerCase(), def);
    }
    if (!swaps.size) return props;
    return Promise.all(props.map(async (p) => {
      const def = swaps.get(p.name.trim().toLowerCase());
      if (!def) return p;
      const count = Array.isArray(def.preferredValues) ? def.preferredValues.length : 0;
      const noun = /icon/i.test(p.name) ? "icon" : "option";
      const values = [count ? `Instance swap \xB7 ${count} preferred ${noun}${count !== 1 ? "s" : ""}` : "Instance swap \xB7 any component"];
      const name = typeof def.defaultValue === "string" ? await nameOf(def.defaultValue).catch(() => null) : null;
      return { name: p.name, values, default: name || "Component instance" };
    }));
  }

  // src/core/states/expected.ts
  var KIND_LABEL = {
    button: "Button",
    link: "Link",
    "text-field": "Text field",
    selection: "Checkbox / radio / switch",
    select: "Dropdown",
    tab: "Tab",
    chip: "Chip",
    generic: "Interactive element"
  };
  var EXPECTED = {
    button: ["Hover", "Focus", "Pressed", "Disabled"],
    link: ["Hover", "Focus", "Pressed", "Visited"],
    "text-field": ["Hover", "Focus", "Disabled", "Error", "Filled"],
    selection: ["Hover", "Focus", "Pressed", "Disabled", "Selected"],
    select: ["Hover", "Focus", "Disabled", "Open", "Error"],
    tab: ["Hover", "Focus", "Pressed", "Selected"],
    chip: ["Hover", "Focus", "Pressed", "Disabled", "Selected"],
    generic: ["Hover", "Focus", "Pressed", "Disabled"]
  };
  var STATE_INFO = {
    Hover: "Pointer is over it (web, iPad, desktop) \u2014 a subtle fill or underline change shows it is clickable.",
    Focus: "Reached by keyboard or switch control \u2014 needs a clearly visible focus ring (WCAG 2.4.7).",
    Pressed: "While tapped or clicked \u2014 immediate feedback that the press registered (HIG Pressed, M3 Pressed).",
    Disabled: "Not available right now \u2014 dimmed (e.g. 40% opacity) and not focusable; explain why nearby if possible.",
    Error: "Invalid value \u2014 red border plus an error message, never colour alone (WCAG 1.4.1, 3.3.1).",
    Filled: "Has a value \u2014 shows the entered text and how the label/placeholder moves.",
    Selected: "On / checked / current \u2014 must differ from unselected by more than colour (WCAG 1.4.1).",
    Visited: "Link already opened \u2014 optional on the web, helps users track where they have been.",
    Open: "Menu or list expanded \u2014 shows the options panel and the open indicator."
  };
  var ALIASES = {
    hover: "Hover",
    hovered: "Hover",
    focus: "Focus",
    focused: "Focus",
    "focus-visible": "Focus",
    "focus visible": "Focus",
    pressed: "Pressed",
    active: "Pressed",
    highlighted: "Pressed",
    disabled: "Disabled",
    inactive: "Disabled",
    error: "Error",
    invalid: "Error",
    danger: "Error",
    filled: "Filled",
    "has value": "Filled",
    value: "Filled",
    typing: "Filled",
    selected: "Selected",
    checked: "Selected",
    on: "Selected",
    current: "Selected",
    visited: "Visited",
    open: "Open",
    opened: "Open",
    expanded: "Open"
  };
  function canonicalState(value) {
    var _a;
    return (_a = ALIASES[String(value).trim().toLowerCase()]) != null ? _a : null;
  }
  var KIND_RULES = [
    [/\b(text ?field|textfield|input|text ?area|textarea|search ?(bar|field))\b/i, "text-field"],
    [/\b(dropdown|select|combo ?box|picker)\b/i, "select"],
    [/\b(checkbox|check-box|radio|switch|toggle)\b/i, "selection"],
    [/\b(link|anchor|hyperlink)\b/i, "link"],
    [/\b(button|btn|fab|cta)\b/i, "button"],
    [/\b(icon-btn|icon-button)\b/i, "button"],
    [/\b(tabs?|segmented)\b/i, "tab"],
    [/\b(chip|tag|pill)\b/i, "chip"]
  ];
  function classifyInteractive(name) {
    const words2 = name.replace(/[_/]/g, " ");
    for (const [re, kind] of KIND_RULES) if (re.test(words2)) return kind;
    return null;
  }
  function auditInteractiveItem(item) {
    const have = new Set(item.states.map((s) => ALIASES[s.trim().toLowerCase()]).filter(Boolean));
    const expected = EXPECTED[item.kind];
    return {
      nodeId: item.nodeId,
      name: item.name,
      kind: item.kind,
      kindLabel: KIND_LABEL[item.kind],
      found: expected.filter((s) => have.has(s)),
      designed: [...new Set(item.states.map((s) => s.trim()).filter(Boolean))],
      canonical: Object.fromEntries(item.states.map((s) => [s.trim(), ALIASES[s.trim().toLowerCase()]]).filter((pair) => !!pair[1])),
      missing: expected.filter((s) => !have.has(s)).map((state) => ({ state, why: STATE_INFO[state] })),
      aria: ariaFor(item.kind)
    };
  }

  // src/core/platform/context.ts
  var ICON_TYPES = /* @__PURE__ */ new Set(["VECTOR", "BOOLEAN_OPERATION", "INSTANCE"]);
  var BOX_TYPES = /* @__PURE__ */ new Set(["FRAME", "COMPONENT", "INSTANCE"]);
  async function buildPlatformContext(node, states, deps) {
    var _a;
    const isSet = node.type === "COMPONENT_SET";
    const texts = [];
    const icons = [];
    const paints = [];
    const layouts = [];
    const radii = [];
    const sizedBoxes = [];
    const variableIds = /* @__PURE__ */ new Set();
    const notes = [];
    const owner = node.type === "COMPONENT" && ((_a = node.parent) == null ? void 0 : _a.type) === "COMPONENT_SET" ? node.parent : node;
    for (const d of [owner.description, owner !== node ? node.description : ""]) if (typeof d === "string" && d.trim()) notes.push(d);
    const isRootLike = (n) => n === node || isSet && n.parent === node;
    const visit = (n) => {
      var _a2, _b, _c, _d, _e;
      if (n.visible === false) return;
      const skipSelf = isSet && n === node;
      collectAnnotations(n, notes);
      if (!skipSelf && n !== node && isIcon(n)) {
        icons.push(box(n));
        return;
      }
      if (!skipSelf) {
        collectPaints(n, paints, variableIds);
        if (n.type === "TEXT") texts.push(...textInfos(n, deps));
        if (BOX_TYPES.has(n.type)) sizedBoxes.push(__spreadProps(__spreadValues({}, box(n)), { gridWidth: isFixed(n.layoutSizingHorizontal), gridHeight: isFixed(n.layoutSizingVertical) }));
        if (n.layoutMode && n.layoutMode !== "NONE") {
          layouts.push({
            nodeId: n.id,
            name: n.name,
            width: n.width,
            paddingLeft: (_a2 = n.paddingLeft) != null ? _a2 : 0,
            paddingRight: (_b = n.paddingRight) != null ? _b : 0,
            paddingTop: (_c = n.paddingTop) != null ? _c : 0,
            paddingBottom: (_d = n.paddingBottom) != null ? _d : 0,
            itemSpacing: (_e = n.itemSpacing) != null ? _e : 0,
            isRoot: isRootLike(n),
            spaceBetween: n.primaryAxisAlignItems === "SPACE_BETWEEN"
          });
        }
        const radius = typeof n.cornerRadius === "number" ? n.cornerRadius : typeof n.topLeftRadius === "number" ? n.topLeftRadius : 0;
        if (radius > 0) radii.push({ nodeId: n.id, name: n.name, radius, height: n.height });
      }
      if (Array.isArray(n.children)) for (const c of n.children) visit(c);
    };
    visit(node);
    let hitArea = box(node);
    if (isSet) {
      const variants = node.children.filter((c) => c.visible !== false);
      hitArea = variants.length ? box(variants.reduce((a, b) => Math.min(b.width, b.height) < Math.min(a.width, a.height) ? b : a)) : null;
    }
    const [hasDarkMode, brandFonts] = await Promise.all([
      safe(() => deps.hasDarkMode(node, [...variableIds]), false),
      safe(() => deps.brandFonts(), [])
    ]);
    return {
      rootName: node.name,
      rootNodeId: node.id,
      isInteractive: deps.isInteractive(node, states),
      states: states.map((s) => s.toLowerCase()),
      hitArea,
      texts,
      icons,
      paints,
      layouts,
      radii,
      sizedBoxes,
      hasDarkMode,
      brandFonts,
      rootKind: classifyInteractive(owner.name),
      ariaNotes: notes.join("\n")
    };
  }
  function collectAnnotations(n, out) {
    const list = safeSync(() => n.annotations, void 0);
    if (!Array.isArray(list)) return;
    for (const a of list) {
      const text = a && (a.labelMarkdown || a.label);
      if (typeof text === "string" && text.trim()) out.push(text);
    }
  }
  function box(n) {
    return { nodeId: n.id, name: n.name, width: n.width, height: n.height };
  }
  function isIcon(n) {
    if (!ICON_TYPES.has(n.type)) return false;
    if (/icon/i.test(n.name)) return true;
    return n.width <= 32 && n.height <= 32 && Math.abs(n.width - n.height) <= 2;
  }
  function collectPaints(n, out, variableIds) {
    var _a, _b;
    const groups = [[n.fills, n.fillStyleId, "fills"], [n.strokes, n.strokeStyleId, "strokes"]];
    for (const [list, styleId, key] of groups) {
      if (!Array.isArray(list)) continue;
      const styled = typeof styleId === "string" && styleId !== "";
      const nodeBound = !!(n.boundVariables && n.boundVariables[key]);
      for (const p of list) {
        if (!p || p.type !== "SOLID" || p.visible === false) continue;
        const varId = (_b = (_a = p.boundVariables) == null ? void 0 : _a.color) == null ? void 0 : _b.id;
        if (varId) variableIds.add(varId);
        out.push({ nodeId: n.id, name: n.name, bound: styled || nodeBound || !!varId });
      }
    }
  }
  function textInfos(n, deps) {
    var _a, _b;
    const measured = safeSync(() => deps.contrastFor(n), null);
    const contrast = typeof measured === "number" ? measured : null;
    const contrastReason = measured && typeof measured === "object" ? measured.reason : void 0;
    const make = (characters, fontSize, fontName, textCase) => {
      var _a2;
      if (typeof fontSize !== "number" || !fontName || typeof fontName.family !== "string") return null;
      return __spreadValues({
        nodeId: n.id,
        name: n.name,
        characters,
        fontSize,
        fontFamily: fontName.family,
        fontStyle: (_a2 = fontName.style) != null ? _a2 : "",
        textCase: typeof textCase === "string" ? textCase : "ORIGINAL",
        contrast
      }, contrastReason ? { contrastReason } : {});
    };
    if (typeof n.fontSize === "number" && typeof ((_a = n.fontName) == null ? void 0 : _a.family) === "string") {
      const one = make((_b = n.characters) != null ? _b : "", n.fontSize, n.fontName, n.textCase);
      return one ? [one] : [];
    }
    if (typeof n.getStyledTextSegments !== "function") return [];
    const segs = safeSync(() => n.getStyledTextSegments(["fontName", "fontSize", "textCase"]), []);
    return segs.map((s) => make(s.characters, s.fontSize, s.fontName, s.textCase)).filter((x) => x !== null);
  }
  async function safe(fn, fallback) {
    try {
      return await fn();
    } catch (e) {
      return fallback;
    }
  }
  function safeSync(fn, fallback) {
    try {
      return fn();
    } catch (e) {
      return fallback;
    }
  }
  function isFixed(sizing) {
    return sizing !== "HUG" && sizing !== "FILL";
  }

  // src/core/platform/text-utils.ts
  var BOLD_RE = /bold|black|heavy|semibold/i;
  function isAllCaps(t) {
    if (t.textCase === "UPPER" || t.textCase === "SMALL_CAPS" || t.textCase === "SMALL_CAPS_FORCED") return true;
    const letters = lettersOf(t.characters);
    return letters.length >= 4 && letters === letters.toUpperCase() && letters !== letters.toLowerCase();
  }
  function isSentenceCase(s) {
    const words2 = s.trim().split(/\s+/).filter((w) => lettersOf(w).length > 0);
    if (words2.length === 0) return true;
    const first = lettersOf(words2[0]);
    if (first[0] && first[0] !== first[0].toUpperCase()) return false;
    return words2.slice(1).every((w) => {
      const letters = lettersOf(w);
      if (letters.length > 1 && letters === letters.toUpperCase()) return true;
      return letters[0] === letters[0].toLowerCase();
    });
  }
  function isLargeText(t, minRegular, minBold) {
    return t.fontSize >= minRegular || BOLD_RE.test(t.fontStyle) && t.fontSize >= minBold;
  }
  function offenders(items, status, noun, describe) {
    const shown = items.slice(0, 3).map((i) => `'${i.name}' ${describe(i)}`).join(", ");
    const more = items.length > 3 ? ", \u2026" : "";
    return { status, nodeId: items[0].nodeId, suggestion: `${items.length} ${noun}: ${shown}${more}` };
  }
  var round = (n) => Math.round(n * 100) / 100;
  function lettersOf(s) {
    let out = "";
    for (const c of s) if (c.toLowerCase() !== c.toUpperCase()) out += c;
    return out;
  }
  function isShortLabel(s) {
    const t = s.trim();
    const words2 = t.split(/\s+/).length;
    return words2 >= 2 && words2 <= 5 && !/[.!?:;]\s/.test(t);
  }
  var NA = {
    noText: "No text layers",
    notInteractive: "Not interactive",
    noIcons: "No icons",
    noLayout: "No auto layout",
    noRadius: "No rounded corners",
    noColours: "No solid colours"
  };
  function contrastResult(texts, largeRegular, largeBold) {
    const bad = texts.filter((t) => t.contrast !== null && t.contrast < (isLargeText(t, largeRegular, largeBold) ? 3 : 4.5));
    if (bad.length) return offenders(bad, "fail", "text layers below contrast minimum", (t) => `${round(t.contrast)}:1`);
    const unknown = texts.filter((t) => t.contrast === null);
    if (unknown.length) {
      const r = offenders(unknown, "warning", "text layers with unmeasurable contrast", (t) => t.contrastReason ? `(${t.contrastReason})` : "");
      return __spreadProps(__spreadValues({}, r), { suggestion: `${r.suggestion.replace(/ ,/g, ",").trim()} \u2014 not measurable, check manually` });
    }
    return { status: "pass", suggestion: "All text meets contrast minimums" };
  }

  // src/core/platform/hig-rules.ts
  var HIG = "https://developer.apple.com/design/human-interface-guidelines/";
  var DYNAMIC_TYPE = [34, 28, 22, 20, 17, 16, 15, 13, 12, 11];
  var SF_FONT_RE = /^(SF Pro|SF Pro Text|SF Pro Display|SF Compact|New York)\b/i;
  var hasText = (ctx) => ctx.texts.length > 0;
  var HIG_RULES = [
    {
      id: "hig.touch-target",
      platform: "hig",
      title: "Touch target \u2265 44\xD744pt",
      naReason: NA.notInteractive,
      guidelineUrl: HIG + "accessibility",
      applies: (ctx) => ctx.isInteractive && !!ctx.hitArea,
      check: (ctx) => {
        const a = ctx.hitArea;
        const min = Math.min(a.width, a.height);
        const size = `${Math.round(a.width)}\xD7${Math.round(a.height)}pt`;
        if (min >= 44) return { status: "pass", suggestion: `Hit area ${size}` };
        return { status: min >= 24 ? "warning" : "fail", nodeId: a.nodeId, suggestion: `Hit area ${size} is below 44\xD744pt` };
      }
    },
    {
      id: "hig.contrast",
      platform: "hig",
      title: "Text contrast \u2265 4.5:1 (3:1 large)",
      naReason: NA.noText,
      guidelineUrl: HIG + "accessibility",
      applies: hasText,
      check: (ctx) => contrastResult(ctx.texts, 18, 14)
    },
    {
      id: "hig.type-scale",
      platform: "hig",
      title: "Font sizes on Dynamic Type scale",
      naReason: NA.noText,
      guidelineUrl: HIG + "typography",
      applies: hasText,
      check: (ctx) => {
        const bad = ctx.texts.filter((t) => !DYNAMIC_TYPE.includes(Math.round(t.fontSize)));
        if (bad.length === 0) return { status: "pass", suggestion: "All sizes match Dynamic Type" };
        return offenders(bad, "warning", "text layers off the Dynamic Type scale", (t) => `${round(t.fontSize)}pt`);
      }
    },
    {
      id: "hig.min-text",
      platform: "hig",
      title: "Body \u2265 17pt, nothing < 11pt",
      naReason: NA.noText,
      guidelineUrl: HIG + "typography",
      applies: hasText,
      check: (ctx) => {
        const tiny = ctx.texts.filter((t) => t.fontSize < 11);
        if (tiny.length) return offenders(tiny, "fail", "text layers below 11pt", (t) => `${round(t.fontSize)}pt`);
        const largest = ctx.texts.reduce((m, t) => t.fontSize > m.fontSize ? t : m);
        if (largest.fontSize < 17) return { status: "warning", nodeId: largest.nodeId, suggestion: `Largest text is ${round(largest.fontSize)}pt; iOS body text is 17pt` };
        return { status: "pass", suggestion: "Text sizes are readable" };
      }
    },
    {
      id: "hig.font",
      platform: "hig",
      title: "Uses SF Pro (system font)",
      naReason: NA.noText,
      guidelineUrl: HIG + "typography",
      applies: hasText,
      check: (ctx) => {
        const bad = ctx.texts.filter((t) => !SF_FONT_RE.test(t.fontFamily));
        if (bad.length === 0) return { status: "pass", suggestion: "All text uses San Francisco / New York" };
        return offenders(bad, "warning", "text layers not using SF Pro", (t) => t.fontFamily);
      }
    },
    {
      id: "hig.states",
      platform: "hig",
      title: "Pressed and Disabled states",
      naReason: NA.notInteractive,
      guidelineUrl: HIG + "buttons",
      applies: (ctx) => ctx.isInteractive,
      check: (ctx) => {
        const missing = [];
        if (!ctx.states.some((s) => s === "pressed" || s === "highlighted")) missing.push("Pressed");
        if (!ctx.states.includes("disabled")) missing.push("Disabled");
        if (missing.length === 0) return { status: "pass", suggestion: "Pressed and Disabled states present" };
        return { status: missing.length === 2 ? "fail" : "warning", nodeId: ctx.rootNodeId, suggestion: `Missing state: ${missing.join(", ")}`, missingStates: missing };
      }
    },
    {
      id: "hig.dark-mode",
      platform: "hig",
      title: "Dark Mode appearance",
      guidelineUrl: HIG + "dark-mode",
      applies: () => true,
      check: (ctx) => ctx.hasDarkMode ? { status: "pass", suggestion: "Dark appearance found" } : { status: "warning", nodeId: ctx.rootNodeId, suggestion: "No Dark variant or Dark variable mode found" }
    },
    {
      id: "hig.margins",
      platform: "hig",
      title: "Layout margins \u2265 16pt",
      naReason: "No container \u2265 320pt wide",
      guidelineUrl: HIG + "layout",
      applies: (ctx) => ctx.layouts.some((l) => l.isRoot && l.width >= 320),
      check: (ctx) => {
        const bad = ctx.layouts.filter((l) => l.isRoot && l.width >= 320 && (l.paddingLeft < 16 || l.paddingRight < 16));
        if (bad.length === 0) return { status: "pass", suggestion: "Side margins are at least 16pt" };
        return offenders(bad, "warning", "containers with side margins below 16pt", (l) => `${round(l.paddingLeft)}/${round(l.paddingRight)}pt`);
      }
    },
    {
      id: "hig.icon-size",
      platform: "hig",
      title: "Icons 17\u201328pt (SF Symbols range)",
      naReason: NA.noIcons,
      guidelineUrl: HIG + "sf-symbols",
      applies: (ctx) => ctx.icons.length > 0,
      check: (ctx) => {
        const bad = ctx.icons.filter((i) => {
          const s = Math.max(i.width, i.height);
          return s < 17 || s > 28;
        });
        if (bad.length === 0) return { status: "pass", suggestion: "Icon sizes fit SF Symbols scales" };
        return offenders(bad, "warning", "icons outside 17\u201328pt", (i) => `${Math.round(i.width)}\xD7${Math.round(i.height)}`);
      }
    },
    {
      id: "hig.label-case",
      platform: "hig",
      title: "No ALL-CAPS labels",
      naReason: NA.noText,
      guidelineUrl: HIG + "typography",
      applies: hasText,
      check: (ctx) => {
        const bad = ctx.texts.filter(isAllCaps);
        if (bad.length === 0) return { status: "pass", suggestion: "Labels use title or sentence case" };
        return offenders(bad, "warning", "labels in ALL CAPS", (t) => `"${t.characters.slice(0, 24)}"`);
      }
    },
    {
      id: "hig.color-tokens",
      platform: "hig",
      title: "Colours use variables or styles",
      naReason: NA.noColours,
      guidelineUrl: HIG + "color",
      applies: (ctx) => ctx.paints.length > 0,
      check: (ctx) => {
        const bad = ctx.paints.filter((p) => !p.bound);
        if (bad.length === 0) return { status: "pass", suggestion: "All colours are tokenised" };
        return offenders(bad, "warning", "hard-coded colours", () => "fill/stroke");
      }
    },
    {
      id: "hig.control-height",
      platform: "hig",
      title: "Standard control heights",
      naReason: "Not a button, nav bar or tab bar",
      guidelineUrl: HIG + "buttons",
      applies: (ctx) => !!ctx.hitArea && controlTarget(ctx.rootName) !== null,
      check: (ctx) => {
        const t = controlTarget(ctx.rootName);
        const h = ctx.hitArea.height;
        const ok = t.exact ? Math.abs(h - t.height) <= 1 : h >= t.height;
        if (ok) return { status: "pass", suggestion: `${t.label} height ${Math.round(h)}pt` };
        return { status: "warning", nodeId: ctx.hitArea.nodeId, suggestion: `${t.label} is ${Math.round(h)}pt tall; expected ${t.exact ? "" : "\u2265 "}${t.height}pt` };
      }
    }
  ];
  function controlTarget(name) {
    if (/tab ?bar/i.test(name)) return { label: "Tab bar", height: 49, exact: true };
    if (/nav(igation)? ?bar/i.test(name)) return { label: "Navigation bar", height: 44, exact: true };
    if (/button|btn/i.test(name)) return { label: "Button", height: 44, exact: false };
    return null;
  }

  // src/core/platform/m3-rules.ts
  var M3 = "https://m3.material.io/";
  var TYPE_SCALE = [57, 45, 36, 32, 28, 24, 22, 16, 14, 12, 11];
  var SHAPE_SCALE = [0, 4, 8, 12, 16, 28];
  var M3_FONT_RE = /^(Roboto|Roboto Flex|Google Sans)\b/i;
  var hasText2 = (ctx) => ctx.texts.length > 0;
  var onGrid = (n) => Math.abs(round(n) % 4) < 0.01;
  var M3_RULES = [
    {
      id: "m3.touch-target",
      platform: "m3",
      title: "Touch target \u2265 48\xD748dp",
      naReason: NA.notInteractive,
      guidelineUrl: M3 + "foundations/designing/structure",
      applies: (ctx) => ctx.isInteractive && !!ctx.hitArea,
      check: (ctx) => {
        const a = ctx.hitArea;
        const min = Math.min(a.width, a.height);
        const size = `${Math.round(a.width)}\xD7${Math.round(a.height)}dp`;
        if (min >= 48) return { status: "pass", suggestion: `Hit area ${size}` };
        return { status: min >= 24 ? "warning" : "fail", nodeId: a.nodeId, suggestion: `Hit area ${size} is below 48\xD748dp` };
      }
    },
    {
      id: "m3.contrast",
      platform: "m3",
      title: "Text contrast \u2265 4.5:1 (3:1 large)",
      naReason: NA.noText,
      guidelineUrl: M3 + "foundations/designing/color-contrast",
      applies: hasText2,
      check: (ctx) => contrastResult(ctx.texts, 24, 18.66)
    },
    {
      id: "m3.type-scale",
      platform: "m3",
      title: "Font sizes on M3 type scale",
      naReason: NA.noText,
      guidelineUrl: M3 + "styles/typography/type-scale-tokens",
      applies: hasText2,
      check: (ctx) => {
        const bad = ctx.texts.filter((t) => !TYPE_SCALE.includes(Math.round(t.fontSize)));
        if (bad.length === 0) return { status: "pass", suggestion: "All sizes match the M3 type scale" };
        return offenders(bad, "warning", "text layers off the M3 type scale", (t) => `${round(t.fontSize)}sp`);
      }
    },
    {
      id: "m3.min-text",
      platform: "m3",
      title: "Body \u2265 14sp, nothing < 11sp",
      naReason: NA.noText,
      guidelineUrl: M3 + "styles/typography/applying-type",
      applies: hasText2,
      check: (ctx) => {
        const tiny = ctx.texts.filter((t) => t.fontSize < 11);
        if (tiny.length) return offenders(tiny, "fail", "text layers below 11sp", (t) => `${round(t.fontSize)}sp`);
        const largest = ctx.texts.reduce((m, t) => t.fontSize > m.fontSize ? t : m);
        if (largest.fontSize < 14) return { status: "warning", nodeId: largest.nodeId, suggestion: `Largest text is ${round(largest.fontSize)}sp; M3 body is 14\u201316sp` };
        return { status: "pass", suggestion: "Text sizes are readable" };
      }
    },
    {
      id: "m3.font",
      platform: "m3",
      title: "Roboto or declared brand font",
      naReason: NA.noText,
      guidelineUrl: M3 + "styles/typography/fonts",
      applies: hasText2,
      check: (ctx) => {
        const brand = ctx.brandFonts.map((f) => f.toLowerCase());
        const bad = ctx.texts.filter((t) => !M3_FONT_RE.test(t.fontFamily) && !brand.includes(t.fontFamily.toLowerCase()));
        if (bad.length === 0) return { status: "pass", suggestion: "Fonts are Roboto or the file's brand font" };
        return offenders(bad, "warning", "text layers not using Roboto or a brand text style font", (t) => t.fontFamily);
      }
    },
    {
      id: "m3.states",
      platform: "m3",
      title: "Hover, Focused, Pressed, Disabled states",
      naReason: NA.notInteractive,
      guidelineUrl: M3 + "foundations/interaction/states",
      applies: (ctx) => ctx.isInteractive,
      check: (ctx) => {
        const want = [["Hover", ["hover", "hovered"]], ["Focused", ["focus", "focused"]], ["Pressed", ["pressed"]], ["Disabled", ["disabled"]]];
        const missing = want.filter(([, names]) => !ctx.states.some((s) => names.includes(s))).map(([label]) => label);
        if (missing.length === 0) return { status: "pass", suggestion: "All M3 interaction states present" };
        return {
          status: missing.length >= 3 ? "fail" : "warning",
          nodeId: ctx.rootNodeId,
          suggestion: `Missing state: ${missing.join(", ")}`,
          missingStates: missing.map((m) => m === "Focused" ? "Focus" : m)
        };
      }
    },
    {
      id: "m3.dark-theme",
      platform: "m3",
      title: "Dark theme",
      guidelineUrl: M3 + "styles/color/choosing-a-scheme",
      applies: () => true,
      check: (ctx) => ctx.hasDarkMode ? { status: "pass", suggestion: "Dark theme found" } : { status: "warning", nodeId: ctx.rootNodeId, suggestion: "No Dark variant or Dark variable mode found" }
    },
    {
      id: "m3.spacing-grid",
      platform: "m3",
      title: "Spacing and sizes on 4dp grid",
      naReason: NA.noLayout,
      guidelineUrl: M3 + "foundations/designing/structure",
      applies: (ctx) => ctx.layouts.length > 0,
      check: (ctx) => {
        const badLayouts = ctx.layouts.filter((l) => ![l.paddingLeft, l.paddingRight, l.paddingTop, l.paddingBottom, l.spaceBetween ? 0 : l.itemSpacing].every(onGrid));
        const badBoxes = ctx.sizedBoxes.filter((b) => b.gridWidth !== false && !onGrid(b.width) || b.gridHeight !== false && !onGrid(b.height));
        const bad = [
          ...badLayouts.map((l) => ({ nodeId: l.nodeId, name: l.name, d: `padding ${l.paddingTop}/${l.paddingRight}/${l.paddingBottom}/${l.paddingLeft}, gap ${l.itemSpacing}` })),
          ...badBoxes.map((b) => ({ nodeId: b.nodeId, name: b.name, d: `${round(b.width)}\xD7${round(b.height)}` }))
        ];
        if (bad.length === 0) return { status: "pass", suggestion: "Spacing and sizes follow the 4dp grid" };
        return offenders(bad, "warning", "layers off the 4dp grid", (x) => x.d);
      }
    },
    {
      id: "m3.icon-size",
      platform: "m3",
      title: "Icons 24dp",
      naReason: NA.noIcons,
      guidelineUrl: M3 + "styles/icons/designing-icons",
      applies: (ctx) => ctx.icons.length > 0,
      check: (ctx) => {
        const compact = !!ctx.hitArea && ctx.hitArea.height <= 40;
        const bad = ctx.icons.filter((i) => {
          const s = Math.round(Math.max(i.width, i.height));
          return !(s === 24 || compact && (s === 18 || s === 20));
        });
        if (bad.length === 0) return { status: "pass", suggestion: "Icons use M3 sizes" };
        return offenders(bad, "warning", "icons not 24dp", (i) => `${Math.round(i.width)}\xD7${Math.round(i.height)}`);
      }
    },
    {
      id: "m3.label-case",
      platform: "m3",
      title: "Labels in sentence case",
      naReason: NA.noText,
      guidelineUrl: M3 + "foundations/content-design/style-guide/capitalization",
      applies: hasText2,
      check: (ctx) => {
        const bad = ctx.texts.filter((t) => isAllCaps(t) || isShortLabel(t.characters) && !isSentenceCase(t.characters));
        if (bad.length === 0) return { status: "pass", suggestion: "Labels use sentence case" };
        return offenders(bad, "warning", "labels not in sentence case", (t) => `"${t.characters.slice(0, 24)}"`);
      }
    },
    {
      id: "m3.color-tokens",
      platform: "m3",
      title: "Colours use tokens",
      naReason: NA.noColours,
      guidelineUrl: M3 + "styles/color/roles",
      applies: (ctx) => ctx.paints.length > 0,
      check: (ctx) => {
        const bad = ctx.paints.filter((p) => !p.bound);
        if (bad.length === 0) return { status: "pass", suggestion: "All colours are tokenised" };
        return offenders(bad, "warning", "hard-coded colours", () => "fill/stroke");
      }
    },
    {
      id: "m3.shape-scale",
      platform: "m3",
      title: "Corner radius on shape scale",
      naReason: NA.noRadius,
      guidelineUrl: M3 + "styles/shape/corner-radius-scale",
      applies: (ctx) => ctx.radii.length > 0,
      check: (ctx) => {
        const bad = ctx.radii.filter((r) => !SHAPE_SCALE.includes(Math.round(r.radius)) && r.radius < r.height / 2);
        if (bad.length === 0) return { status: "pass", suggestion: "Corner radii follow the M3 shape scale" };
        return offenders(bad, "warning", "corners off the shape scale", (r) => `${round(r.radius)}dp`);
      }
    }
  ];

  // src/core/platform/web-rules.ts
  var WCAG = "https://www.w3.org/WAI/WCAG22/Understanding/";
  var RUBY = "https://www.w3.org/WAI/design-develop/";
  var TYPE_SCALE2 = [12, 14, 16, 18, 20, 22, 24, 28, 32, 40, 56];
  var SPACING = [0, 2, 4, 8, 12, 16, 20, 24, 32, 48, 64, 96];
  var RADII = [0, 2, 4, 6, 8, 12, 16, 24, 32];
  var SIZES = [16, 20, 24, 28, 32, 40, 44, 48, 56, 64];
  var RUBY_FONT_RE = /^Fira Sans\b/i;
  var ARIA_NOTE_RE = /aria-label|aria-labelledby|accessible name/i;
  var LABEL_RE = /\blabel\b|\btitle\b/i;
  var PLACEHOLDER_RE = /^(label|button|text|title|subtitle|link|value|placeholder|secondary[- ]label|lorem ipsum.*|x{3,}|default|enabled|hover(ed)?|pressed|focus(ed)?|disabled|active|selected)$/i;
  var hasText3 = (ctx) => ctx.texts.length > 0;
  var onScale = (scale) => (n) => scale.includes(Math.round(n * 100) / 100);
  var fixedControlHeight = (b) => b.gridHeight !== false && b.height <= 64;
  var WEB_RULES = [
    {
      id: "web.target-size",
      platform: "web",
      title: "Target size \u2265 24\xD724px (44 preferred)",
      naReason: NA.notInteractive,
      guidelineUrl: WCAG + "target-size-minimum.html",
      applies: (ctx) => ctx.isInteractive && !!ctx.hitArea,
      check: (ctx) => {
        const a = ctx.hitArea;
        const min = Math.min(a.width, a.height);
        const size = `${Math.round(a.width)}\xD7${Math.round(a.height)}px`;
        if (min >= 44) return { status: "pass", suggestion: `Target ${size}` };
        if (min >= 24) return { status: "warning", nodeId: a.nodeId, suggestion: `Target ${size} meets WCAG AA (24px) but not 44px (AAA)` };
        return { status: "fail", nodeId: a.nodeId, suggestion: `Target ${size} is below 24\xD724px` };
      }
    },
    {
      id: "web.contrast",
      platform: "web",
      title: "Text contrast \u2265 4.5:1 (3:1 large)",
      naReason: NA.noText,
      guidelineUrl: WCAG + "contrast-minimum.html",
      applies: hasText3,
      check: (ctx) => contrastResult(ctx.texts, 24, 18.66)
    },
    {
      id: "web.min-text",
      platform: "web",
      title: "Body \u2265 16px, nothing < 12px",
      naReason: NA.noText,
      guidelineUrl: WCAG + "resize-text.html",
      applies: hasText3,
      check: (ctx) => {
        const tiny = ctx.texts.filter((t) => t.fontSize < 12);
        if (tiny.length) return offenders(tiny, "fail", "text layers below 12px", (t) => `${round(t.fontSize)}px`);
        const largest = ctx.texts.reduce((m, t) => t.fontSize > m.fontSize ? t : m);
        if (largest.fontSize < 16) return { status: "warning", nodeId: largest.nodeId, suggestion: `Largest text is ${round(largest.fontSize)}px; web body text should be 16px` };
        return { status: "pass", suggestion: "Text sizes are readable" };
      }
    },
    {
      id: "web.states",
      platform: "web",
      title: "Hover, Focus and Disabled states",
      naReason: NA.notInteractive,
      guidelineUrl: WCAG + "focus-visible.html",
      applies: (ctx) => ctx.isInteractive,
      check: (ctx) => {
        const has = (names) => ctx.states.some((s) => names.includes(s));
        const missing = [];
        if (!has(["hover", "hovered"])) missing.push("Hover");
        const noFocus = !has(["focus", "focused", "focus-visible"]);
        if (noFocus) missing.push("Focus");
        if (!has(["disabled"])) missing.push("Disabled");
        if (missing.length === 0) return { status: "pass", suggestion: "Hover, Focus and Disabled states present" };
        return {
          status: noFocus ? "fail" : "warning",
          nodeId: ctx.rootNodeId,
          suggestion: `Missing state: ${missing.join(", ")}${noFocus ? " \u2014 a visible focus state is required (WCAG 2.4.7)" : ""}`,
          missingStates: missing
        };
      }
    },
    {
      id: "web.dark-mode",
      platform: "web",
      title: "Dark mode",
      guidelineUrl: "https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-color-scheme",
      applies: () => true,
      check: (ctx) => ctx.hasDarkMode ? { status: "pass", suggestion: "Dark mode found" } : { status: "warning", nodeId: ctx.rootNodeId, suggestion: "No Dark variant or Dark variable mode found" }
    },
    {
      id: "web.font",
      platform: "web",
      title: "Ruby font (Fira Sans)",
      naReason: NA.noText,
      guidelineUrl: RUBY + "principles-and-practices/",
      applies: hasText3,
      check: (ctx) => {
        const bad = ctx.texts.filter((t) => !RUBY_FONT_RE.test(t.fontFamily));
        if (bad.length === 0) return { status: "pass", suggestion: "All text uses Fira Sans" };
        return offenders(bad, "warning", "text layers not using Fira Sans", (t) => t.fontFamily);
      }
    },
    {
      id: "web.type-scale",
      platform: "web",
      title: "Font sizes on Ruby type scale",
      naReason: NA.noText,
      guidelineUrl: RUBY + "principles-and-practices/",
      applies: hasText3,
      check: (ctx) => {
        const bad = ctx.texts.filter((t) => !TYPE_SCALE2.includes(Math.round(t.fontSize)));
        if (bad.length === 0) return { status: "pass", suggestion: "All sizes match the Ruby type scale" };
        return offenders(bad, "warning", "text layers off the Ruby type scale", (t) => `${round(t.fontSize)}px`);
      }
    },
    {
      id: "web.spacing",
      platform: "web",
      title: "Spacing on Ruby spacing scale",
      naReason: NA.noLayout,
      guidelineUrl: RUBY + "principles-and-practices/",
      applies: (ctx) => ctx.layouts.length > 0,
      check: (ctx) => {
        const ok = onScale(SPACING);
        const bad = ctx.layouts.filter((l) => ![l.paddingLeft, l.paddingRight, l.paddingTop, l.paddingBottom, ...l.spaceBetween ? [] : [l.itemSpacing]].every(ok));
        if (bad.length === 0) return { status: "pass", suggestion: "Padding and gaps use Ruby spacing tokens" };
        return offenders(
          bad,
          "warning",
          "layers off the Ruby spacing scale",
          (l) => `padding ${l.paddingTop}/${l.paddingRight}/${l.paddingBottom}/${l.paddingLeft}, gap ${l.itemSpacing}`
        );
      }
    },
    {
      id: "web.radius",
      platform: "web",
      title: "Corner radius on Ruby scale",
      naReason: NA.noRadius,
      guidelineUrl: RUBY + "principles-and-practices/",
      applies: (ctx) => ctx.radii.length > 0,
      check: (ctx) => {
        const bad = ctx.radii.filter((r) => !RADII.includes(Math.round(r.radius)) && r.radius < r.height / 2);
        if (bad.length === 0) return { status: "pass", suggestion: "Corner radii use Ruby border-radius tokens" };
        return offenders(bad, "warning", "corners off the Ruby radius scale", (r) => `${round(r.radius)}px`);
      }
    },
    {
      id: "web.size",
      platform: "web",
      title: "Icon and control sizes on Ruby size scale",
      naReason: "No icons or fixed-height controls",
      guidelineUrl: RUBY + "principles-and-practices/",
      applies: (ctx) => ctx.icons.length > 0 || ctx.sizedBoxes.some(fixedControlHeight),
      check: (ctx) => {
        const ok = onScale(SIZES);
        const bad = [
          ...ctx.icons.filter((i) => !ok(Math.round(Math.max(i.width, i.height)))).map((i) => ({ nodeId: i.nodeId, name: i.name, d: `icon ${Math.round(i.width)}\xD7${Math.round(i.height)}` })),
          ...ctx.sizedBoxes.filter((b) => fixedControlHeight(b) && !ok(Math.round(b.height))).map((b) => ({ nodeId: b.nodeId, name: b.name, d: `height ${round(b.height)}` }))
        ];
        if (bad.length === 0) return { status: "pass", suggestion: "Icons and control heights use Ruby size tokens" };
        return offenders(bad, "warning", "sizes off the Ruby size scale", (x) => x.d);
      }
    },
    {
      id: "web.color-tokens",
      platform: "web",
      title: "Colours use Ruby tokens",
      naReason: NA.noColours,
      guidelineUrl: RUBY + "principles-and-practices/",
      applies: (ctx) => ctx.paints.length > 0,
      check: (ctx) => {
        const bad = ctx.paints.filter((p) => !p.bound);
        if (bad.length === 0) return { status: "pass", suggestion: "All colours are tokenised" };
        return offenders(bad, "warning", "hard-coded colours", () => "fill/stroke");
      }
    },
    {
      id: "web.label-case",
      platform: "web",
      title: "Labels in sentence case",
      naReason: NA.noText,
      guidelineUrl: RUBY + "principles-and-practices/",
      applies: hasText3,
      check: (ctx) => {
        const bad = ctx.texts.filter((t) => isAllCaps(t) || isShortLabel(t.characters) && !isSentenceCase(t.characters));
        if (bad.length === 0) return { status: "pass", suggestion: "Labels use sentence case" };
        return offenders(bad, "warning", "labels not in sentence case", (t) => `"${t.characters.slice(0, 24)}"`);
      }
    },
    {
      id: "web.aria-name",
      platform: "web",
      title: "Accessible name (aria-label / label) available",
      naReason: NA.notInteractive,
      guidelineUrl: WCAG + "name-role-value.html",
      applies: (ctx) => ctx.isInteractive,
      check: (ctx) => {
        var _a;
        if (ARIA_NOTE_RE.test((_a = ctx.ariaNotes) != null ? _a : "")) return { status: "pass", suggestion: "Accessible name is documented in the description or an annotation" };
        if (ctx.rootKind === "text-field" || ctx.rootKind === "select") {
          const label = ctx.texts.find((t) => LABEL_RE.test(t.name));
          if (!label) return { status: "warning", nodeId: ctx.rootNodeId, suggestion: 'No visible label layer \u2014 fields need a <label> (placeholder is not a label). Add a "Label" text layer or document aria-labelledby' };
          return { status: "pass", suggestion: `Label "${label.characters.trim() || label.name}" can be the <label>` };
        }
        if (!ctx.texts.some((t) => t.characters.trim())) {
          return { status: "warning", nodeId: ctx.rootNodeId, suggestion: 'Icon-only control \u2014 document its aria-label in the component description or a Dev Mode annotation (e.g. aria-label="Close")' };
        }
        return { status: "pass", suggestion: "Visible text can be the accessible name" };
      }
    },
    {
      id: "web.real-content",
      platform: "web",
      title: "Real copy, not placeholders",
      naReason: NA.noText,
      guidelineUrl: RUBY + "principles-and-practices/",
      applies: hasText3,
      check: (ctx) => {
        const fake = ctx.texts.filter((t) => PLACEHOLDER_RE.test(t.characters.trim()));
        if (!fake.length) return { status: "pass", suggestion: "Text uses real copy" };
        const names = [...new Set(fake.map((t) => `'${t.characters.trim().slice(0, 24)}'`))].slice(0, 3).join(", ");
        return { status: "warning", nodeId: fake[0].nodeId, suggestion: `${fake.length} text layer${fake.length !== 1 ? "s use" : " uses"} placeholder copy (${names}). Use real words such as "Save profile" so examples read like the product` };
      }
    }
  ];

  // src/core/platform/index.ts
  async function runPlatformGuidelines(node, states, deps) {
    const ctx = await buildPlatformContext(node, states, deps);
    return {
      hig: evaluatePlatform("hig", HIG_RULES, ctx),
      m3: evaluatePlatform("m3", M3_RULES, ctx),
      web: evaluatePlatform("web", WEB_RULES, ctx)
    };
  }
  async function detectDarkMode(node, variableIds) {
    const DARK = /dark/i;
    if (node.type === "COMPONENT_SET") {
      if (node.children.some((c) => DARK.test(c.name))) return true;
      try {
        const props = node.variantGroupProperties;
        if (Object.keys(props).some((k) => props[k].values.some((v) => DARK.test(v)))) return true;
      } catch (e) {
      }
    }
    const MAX_ALIAS_DEPTH2 = 4;
    const seenCollections = /* @__PURE__ */ new Set();
    const visited = /* @__PURE__ */ new Set();
    const hasDark = async (id, depth) => {
      if (visited.has(id)) return false;
      visited.add(id);
      const variable = await figma.variables.getVariableByIdAsync(id);
      if (!variable) return false;
      if (!seenCollections.has(variable.variableCollectionId)) {
        seenCollections.add(variable.variableCollectionId);
        const collection = await figma.variables.getVariableCollectionByIdAsync(variable.variableCollectionId);
        if (collection && collection.modes.some((m) => DARK.test(m.name))) return true;
      }
      if (depth >= MAX_ALIAS_DEPTH2) return false;
      for (const value of Object.values(variable.valuesByMode || {})) {
        const v = value;
        if (v && typeof v === "object" && v.type === "VARIABLE_ALIAS" && typeof v.id === "string") {
          if (await hasDark(v.id, depth + 1)) return true;
        }
      }
      return false;
    };
    for (const id of variableIds.slice(0, 50)) {
      if (await hasDark(id, 0)) return true;
    }
    return false;
  }
  async function localTextStyleFonts() {
    const styles = await figma.getLocalTextStylesAsync();
    return [...new Set(styles.map((s) => s.fontName.family))];
  }

  // src/fixes/naming-fixer.ts
  var NamingStrategy = /* @__PURE__ */ ((NamingStrategy2) => {
    NamingStrategy2["SEMANTIC"] = "semantic";
    NamingStrategy2["BEM"] = "bem";
    NamingStrategy2["PREFIX_BASED"] = "prefix-based";
    NamingStrategy2["CAMEL_CASE"] = "camelCase";
    NamingStrategy2["KEBAB_CASE"] = "kebab-case";
    NamingStrategy2["SNAKE_CASE"] = "snake_case";
    return NamingStrategy2;
  })(NamingStrategy || {});
  var GENERIC_NAMES = /^(Frame|Rectangle|Ellipse|Group|Vector|Line|Polygon|Star|Text|Component|Instance|Slice|Boolean|Union|Subtract|Intersect|Exclude)\s*\d*$/i;
  var NUMBERED_SUFFIX = /\s+\d+$/;
  var COMPONENT_PREFIXES = {
    button: "btn",
    icon: "ico",
    input: "input",
    text: "txt",
    image: "img",
    container: "container",
    card: "card",
    list: "list",
    "list-item": "list-item",
    nav: "nav",
    header: "header",
    footer: "footer",
    modal: "modal",
    dropdown: "dropdown",
    checkbox: "checkbox",
    radio: "radio",
    toggle: "toggle",
    avatar: "avatar",
    badge: "badge",
    divider: "divider",
    spacer: "spacer",
    link: "link",
    tab: "tab",
    tooltip: "tooltip",
    alert: "alert",
    progress: "progress",
    skeleton: "skeleton",
    unknown: "layer"
  };
  var TYPE_KEYWORD_ENTRIES = [
    ["btn", "button"],
    ["button", "button"],
    ["cta", "button"],
    ["submit", "button"],
    ["icon", "icon"],
    ["ico", "icon"],
    ["glyph", "icon"],
    ["symbol", "icon"],
    ["arrow", "icon"],
    ["chevron", "icon"],
    ["close", "icon"],
    ["plus", "icon"],
    ["minus", "icon"],
    ["txt", "text"],
    ["label", "text"],
    ["title", "text"],
    ["heading", "text"],
    ["paragraph", "text"],
    ["description", "text"],
    ["caption", "text"],
    ["subtitle", "text"],
    ["input", "input"],
    ["field", "input"],
    ["textfield", "input"],
    ["textarea", "input"],
    ["searchfield", "input"],
    ["searchbox", "input"],
    ["image", "image"],
    ["img", "image"],
    ["photo", "image"],
    ["picture", "image"],
    ["thumbnail", "image"],
    ["cover", "image"],
    ["container", "container"],
    ["wrapper", "container"],
    ["content", "container"],
    ["section", "container"],
    ["block", "container"],
    ["box", "container"],
    ["card", "card"],
    ["tile", "card"],
    ["panel", "card"],
    ["list", "list"],
    ["items", "list"],
    ["item", "list-item"],
    ["row", "list-item"],
    ["listitem", "list-item"],
    ["nav", "nav"],
    ["navbar", "nav"],
    ["navigation", "nav"],
    ["sidebar", "nav"],
    ["breadcrumb", "nav"],
    ["menu", "nav"],
    ["header", "header"],
    ["topbar", "header"],
    ["footer", "footer"],
    ["bottombar", "footer"],
    ["modal", "modal"],
    ["dialog", "modal"],
    ["popup", "modal"],
    ["overlay", "modal"],
    ["dropdown", "dropdown"],
    ["select", "dropdown"],
    ["picker", "dropdown"],
    ["combobox", "dropdown"],
    ["checkbox", "checkbox"],
    ["checkmark", "checkbox"],
    ["radio", "radio"],
    ["toggle", "toggle"],
    ["switch", "toggle"],
    ["avatar", "avatar"],
    ["profile", "avatar"],
    ["userpic", "avatar"],
    ["badge", "badge"],
    ["tag", "badge"],
    ["chip", "badge"],
    ["pill", "badge"],
    ["status", "badge"],
    ["divider", "divider"],
    ["separator", "divider"],
    ["hr", "divider"],
    ["spacer", "spacer"],
    ["gap", "spacer"],
    ["link", "link"],
    ["anchor", "link"],
    ["href", "link"],
    ["tab", "tab"],
    ["tabs", "tab"],
    ["tabbar", "tab"],
    ["tooltip", "tooltip"],
    ["hint", "tooltip"],
    ["popover", "tooltip"],
    ["alert", "alert"],
    ["notification", "alert"],
    ["toast", "alert"],
    ["message", "alert"],
    ["snackbar", "alert"],
    ["banner", "alert"],
    ["progress", "progress"],
    ["loader", "progress"],
    ["loading", "progress"],
    ["spinner", "progress"],
    ["progressbar", "progress"],
    ["skeleton", "skeleton"],
    ["placeholder", "skeleton"],
    ["shimmer", "skeleton"]
  ];
  function isGenericName(name) {
    if (!name || typeof name !== "string") {
      return true;
    }
    const trimmedName = name.trim();
    if (GENERIC_NAMES.test(trimmedName)) {
      return true;
    }
    if (trimmedName.length === 1) {
      return true;
    }
    if (/^\d+$/.test(trimmedName)) {
      return true;
    }
    return false;
  }
  function hasNumberedSuffix(name) {
    return NUMBERED_SUFFIX.test(name.trim());
  }
  function detectLayerType(node) {
    const name = node.name.toLowerCase();
    for (let i = 0; i < TYPE_KEYWORD_ENTRIES.length; i++) {
      const entry = TYPE_KEYWORD_ENTRIES[i];
      if (name.indexOf(entry[0]) !== -1) {
        return entry[1];
      }
    }
    switch (node.type) {
      case "TEXT":
        return "text";
      case "VECTOR":
      case "STAR":
      case "POLYGON":
      case "BOOLEAN_OPERATION":
        return "icon";
      case "RECTANGLE":
      case "ELLIPSE":
      case "LINE":
        if ("fills" in node && Array.isArray(node.fills)) {
          const fills = node.fills;
          let hasImageFill = false;
          for (let i = 0; i < fills.length; i++) {
            const fill = fills[i];
            if (fill.type === "IMAGE" && fill.visible !== false) {
              hasImageFill = true;
              break;
            }
          }
          if (hasImageFill) {
            return "image";
          }
        }
        if ("width" in node && "height" in node) {
          const width = node.width;
          const height = node.height;
          const aspectRatio = width / height;
          if (height <= 2 && width > 20) {
            return "divider";
          }
          if (width <= 2 && height > 20) {
            return "divider";
          }
          if (width <= 32 && height <= 32 && aspectRatio > 0.5 && aspectRatio < 2) {
            return "spacer";
          }
        }
        return "unknown";
      case "FRAME":
      case "GROUP":
        return detectFrameType(node);
      case "COMPONENT":
      case "INSTANCE":
        return detectComponentType(node);
      case "COMPONENT_SET":
        return detectComponentSetType(node);
      default:
        return "unknown";
    }
  }
  function detectFrameType(node) {
    if (!("children" in node) || node.children.length === 0) {
      return "container";
    }
    const children = node.children;
    const childTypes = [];
    const childNames = [];
    for (let i = 0; i < children.length; i++) {
      childTypes.push(children[i].type);
      childNames.push(children[i].name.toLowerCase());
    }
    let hasText4 = false;
    let hasIcon = false;
    for (let i = 0; i < childTypes.length; i++) {
      if (childTypes[i] === "TEXT") {
        hasText4 = true;
      }
      if (childTypes[i] === "VECTOR" || childNames[i].indexOf("icon") !== -1) {
        hasIcon = true;
      }
    }
    const isSmall = "width" in node && "height" in node && node.width < 300 && node.height < 100;
    if (hasText4 && isSmall && (hasIcon || children.length <= 3)) {
      if ("layoutMode" in node && node.layoutMode !== "NONE") {
        return "button";
      }
    }
    let hasImage = false;
    for (let i = 0; i < childTypes.length; i++) {
      if (childTypes[i] === "RECTANGLE" || childNames[i].indexOf("image") !== -1) {
        hasImage = true;
        break;
      }
    }
    if (hasText4 && hasImage && children.length >= 2) {
      return "card";
    }
    if (children.length >= 3) {
      const firstChildType = children[0].type;
      let allSameType = true;
      for (let i = 1; i < children.length; i++) {
        if (children[i].type !== firstChildType) {
          allSameType = false;
          break;
        }
      }
      if (allSameType && (firstChildType === "FRAME" || firstChildType === "INSTANCE")) {
        return "list";
      }
    }
    if ("cornerRadius" in node && node.cornerRadius && children.length <= 2) {
      if (hasText4 && isSmall) {
        return "input";
      }
    }
    if ("layoutMode" in node && node.layoutMode === "HORIZONTAL") {
      let clickableCount = 0;
      for (let i = 0; i < children.length; i++) {
        const childType = children[i].type;
        if (childType === "FRAME" || childType === "INSTANCE" || childType === "TEXT") {
          clickableCount++;
        }
      }
      if (clickableCount >= 3 && isSmall) {
        return "nav";
      }
    }
    return "container";
  }
  function detectComponentType(node) {
    const name = node.name.toLowerCase();
    for (let i = 0; i < TYPE_KEYWORD_ENTRIES.length; i++) {
      const entry = TYPE_KEYWORD_ENTRIES[i];
      if (name.indexOf(entry[0]) !== -1) {
        return entry[1];
      }
    }
    if ("children" in node) {
      return detectFrameType(node);
    }
    return "unknown";
  }
  function detectComponentSetType(node) {
    const name = node.name.toLowerCase();
    for (let i = 0; i < TYPE_KEYWORD_ENTRIES.length; i++) {
      const entry = TYPE_KEYWORD_ENTRIES[i];
      if (name.indexOf(entry[0]) !== -1) {
        return entry[1];
      }
    }
    if ("children" in node && node.children.length > 0) {
      return detectComponentType(node.children[0]);
    }
    return "unknown";
  }
  function analyzeNamingIssues(node, maxDepth = 10) {
    const issues = [];
    function traverse(currentNode, depth, path) {
      if (depth > maxDepth) {
        return;
      }
      if (depth > 0 && (currentNode.name.startsWith(".") || currentNode.name.startsWith("_"))) {
        return;
      }
      const currentPath = path ? `${path} > ${currentNode.name}` : currentNode.name;
      const layerType = detectLayerType(currentNode);
      if (isGenericName(currentNode.name)) {
        const suggestedName = suggestLayerName(currentNode);
        issues.push({
          nodeId: currentNode.id,
          nodeName: currentNode.name,
          currentName: currentNode.name,
          suggestedName,
          severity: "error",
          reason: "Generic layer name detected",
          layerType,
          depth,
          path: currentPath
        });
      } else if (hasNumberedSuffix(currentNode.name)) {
        const baseName = currentNode.name.replace(NUMBERED_SUFFIX, "").trim();
        const suggestedName = suggestLayerName(currentNode);
        issues.push({
          nodeId: currentNode.id,
          nodeName: currentNode.name,
          currentName: currentNode.name,
          suggestedName: suggestedName !== currentNode.name ? suggestedName : baseName,
          severity: "warning",
          reason: "Layer name has numbered suffix (possible duplicate)",
          layerType,
          depth,
          path: currentPath
        });
      }
      if ("children" in currentNode && currentNode.type !== "INSTANCE") {
        for (let i = 0; i < currentNode.children.length; i++) {
          traverse(currentNode.children[i], depth + 1, currentPath);
        }
      }
    }
    traverse(node, 0, "");
    return issues;
  }
  function suggestLayerName(node) {
    const layerType = detectLayerType(node);
    if (node.type === "TEXT") {
      return generateTextName(node);
    }
    if (node.type === "VECTOR" || node.type === "STAR" || node.type === "POLYGON" || node.type === "BOOLEAN_OPERATION") {
      return generateIconName(node);
    }
    if ("children" in node && node.children.length > 0) {
      return generateContainerName(node);
    }
    return COMPONENT_PREFIXES[layerType] || "layer";
  }
  function suggestBEMName(node, parentName, modifier) {
    const layerType = detectLayerType(node);
    const elementName = COMPONENT_PREFIXES[layerType] || "element";
    let bemName = "";
    if (parentName) {
      bemName = `${toKebabCase(parentName)}__${elementName}`;
    } else {
      bemName = elementName;
    }
    if (modifier) {
      bemName += `--${toKebabCase(modifier)}`;
    }
    return bemName;
  }
  function generateIconName(node) {
    const name = node.name.toLowerCase();
    const meaningfulPart = name.replace(GENERIC_NAMES, "").replace(/[_\-\s]+/g, "-").replace(/^-|-$/g, "").trim();
    if (meaningfulPart && meaningfulPart.length > 1) {
      return `icon-${toKebabCase(meaningfulPart)}`;
    }
    if ("children" in node && node.children.length > 0) {
      const childTypes = [];
      for (let i = 0; i < node.children.length; i++) {
        childTypes.push(node.children[i].type);
      }
      for (let i = 0; i < childTypes.length; i++) {
        if (childTypes[i] === "ELLIPSE") {
          return "icon-circle";
        }
        if (childTypes[i] === "STAR") {
          return "icon-star";
        }
        if (childTypes[i] === "POLYGON") {
          return "icon-shape";
        }
      }
    }
    if ("width" in node && "height" in node) {
      const aspectRatio = node.width / node.height;
      if (aspectRatio > 1.5 || aspectRatio < 0.67) {
        return "icon-arrow";
      }
    }
    return "icon";
  }
  function generateTextName(node) {
    const text = node.characters || "";
    const trimmedText = text.trim();
    if (!trimmedText) {
      return "text-empty";
    }
    const words2 = trimmedText.split(/\s+/);
    if (words2.length <= 2 && trimmedText.length <= 30) {
      const kebab2 = toKebabCase(trimmedText);
      if (kebab2) {
        return `text-${kebab2}`;
      }
      return "text-content";
    }
    const firstWord = words2[0].toLowerCase();
    const headingKeywords = ["welcome", "about", "contact", "services", "features", "pricing"];
    const labelKeywords = ["name", "email", "password", "username", "address", "phone"];
    const buttonKeywords = ["submit", "cancel", "save", "delete", "edit", "add", "remove", "ok", "yes", "no"];
    const linkKeywords = ["learn", "read", "view", "see", "click", "here", "more"];
    const errorKeywords = ["error", "invalid", "required", "failed", "wrong"];
    const successKeywords = ["success", "done", "complete", "saved", "updated"];
    const lowerText = trimmedText.toLowerCase();
    for (let i = 0; i < headingKeywords.length; i++) {
      if (firstWord.indexOf(headingKeywords[i]) !== -1 || lowerText.indexOf(headingKeywords[i]) !== -1) {
        return `text-heading-${toKebabCase(words2.slice(0, 2).join(" "))}`;
      }
    }
    for (let i = 0; i < labelKeywords.length; i++) {
      if (firstWord.indexOf(labelKeywords[i]) !== -1 || lowerText.indexOf(labelKeywords[i]) !== -1) {
        return `text-label-${toKebabCase(words2.slice(0, 2).join(" "))}`;
      }
    }
    for (let i = 0; i < buttonKeywords.length; i++) {
      if (firstWord.indexOf(buttonKeywords[i]) !== -1 || lowerText.indexOf(buttonKeywords[i]) !== -1) {
        return `text-button-${toKebabCase(words2.slice(0, 2).join(" "))}`;
      }
    }
    for (let i = 0; i < linkKeywords.length; i++) {
      if (firstWord.indexOf(linkKeywords[i]) !== -1 || lowerText.indexOf(linkKeywords[i]) !== -1) {
        return `text-link-${toKebabCase(words2.slice(0, 2).join(" "))}`;
      }
    }
    for (let i = 0; i < errorKeywords.length; i++) {
      if (firstWord.indexOf(errorKeywords[i]) !== -1 || lowerText.indexOf(errorKeywords[i]) !== -1) {
        return `text-error-${toKebabCase(words2.slice(0, 2).join(" "))}`;
      }
    }
    for (let i = 0; i < successKeywords.length; i++) {
      if (firstWord.indexOf(successKeywords[i]) !== -1 || lowerText.indexOf(successKeywords[i]) !== -1) {
        return `text-success-${toKebabCase(words2.slice(0, 2).join(" "))}`;
      }
    }
    const defaultKebab = toKebabCase(words2.slice(0, 2).join(" "));
    return defaultKebab ? `text-${defaultKebab}` : "text-content";
  }
  function generateContainerName(node) {
    const layerType = detectLayerType(node);
    const prefix = COMPONENT_PREFIXES[layerType];
    if ("children" in node && node.children.length > 0) {
      let textChild;
      for (let i = 0; i < node.children.length; i++) {
        if (node.children[i].type === "TEXT") {
          textChild = node.children[i];
          break;
        }
      }
      if (textChild && textChild.characters) {
        const text = textChild.characters.trim();
        const words2 = text.split(/\s+/).slice(0, 2);
        if (words2.length > 0 && words2[0].length > 0) {
          return `${prefix}-${toKebabCase(words2.join(" "))}`;
        }
      }
      if (layerType === "button" || layerType === "input") {
        let iconChild;
        for (let i = 0; i < node.children.length; i++) {
          const child = node.children[i];
          if (child.type === "VECTOR" || child.name.toLowerCase().indexOf("icon") !== -1) {
            iconChild = child;
            break;
          }
        }
        if (iconChild) {
          const iconName2 = iconChild.name.toLowerCase().replace(/icon[-_\s]*/gi, "");
          if (iconName2 && !isGenericName(iconName2)) {
            return `${prefix}-${toKebabCase(iconName2)}`;
          }
        }
      }
    }
    return prefix;
  }
  function renameLayer(node, newName) {
    if (!node || !newName || typeof newName !== "string") {
      return false;
    }
    const trimmedName = newName.trim();
    if (trimmedName.length === 0) {
      return false;
    }
    try {
      node.name = trimmedName;
      return true;
    } catch (error) {
      console.error("Failed to rename layer:", error);
      return false;
    }
  }
  function batchRename(nodes, strategy, options = {}) {
    const result = {
      success: true,
      renamed: 0,
      skipped: 0,
      errors: [],
      previews: []
    };
    for (let i = 0; i < nodes.length; i++) {
      const node = nodes[i];
      try {
        let newName;
        switch (strategy) {
          case "semantic" /* SEMANTIC */:
            newName = suggestLayerName(node);
            break;
          case "bem" /* BEM */:
            newName = suggestBEMName(node, options.parentName);
            break;
          case "prefix-based" /* PREFIX_BASED */:
            const layerType = detectLayerType(node);
            const prefix = options.prefix || COMPONENT_PREFIXES[layerType];
            newName = `${prefix}-${toKebabCase(node.name)}`;
            break;
          case "camelCase" /* CAMEL_CASE */:
            newName = toCamelCase(suggestLayerName(node));
            break;
          case "kebab-case" /* KEBAB_CASE */:
            newName = toKebabCase(suggestLayerName(node));
            break;
          case "snake_case" /* SNAKE_CASE */:
            newName = toSnakeCase(suggestLayerName(node));
            break;
          default:
            newName = suggestLayerName(node);
        }
        const preview = {
          nodeId: node.id,
          currentName: node.name,
          newName,
          layerType: detectLayerType(node),
          willChange: node.name !== newName
        };
        result.previews.push(preview);
        if (!options.dryRun && preview.willChange) {
          const renamed = renameLayer(node, newName);
          if (renamed) {
            result.renamed++;
          } else {
            result.skipped++;
          }
        } else if (!preview.willChange) {
          result.skipped++;
        }
      } catch (error) {
        result.errors.push(`Failed to process node ${node.id}: ${String(error)}`);
        result.success = false;
      }
    }
    return result;
  }
  function applyNamingConvention(node, convention, options = {}) {
    var _a;
    const maxDepth = (_a = options.maxDepth) != null ? _a : 10;
    const nodesToRename = [];
    function collectNodes(currentNode, depth) {
      if (depth > maxDepth) {
        return;
      }
      const shouldInclude = options.onlyGeneric ? isGenericName(currentNode.name) : true;
      if (shouldInclude) {
        nodesToRename.push(currentNode);
      }
      if ("children" in currentNode && currentNode.type !== "INSTANCE") {
        for (let i = 0; i < currentNode.children.length; i++) {
          collectNodes(currentNode.children[i], depth + 1);
        }
      }
    }
    collectNodes(node, 0);
    return batchRename(nodesToRename, convention.strategy, {
      prefix: convention.prefix,
      parentName: node.name,
      dryRun: options.dryRun
    });
  }
  function previewRename(node, newName) {
    return {
      nodeId: node.id,
      currentName: node.name,
      newName: newName.trim(),
      layerType: detectLayerType(node),
      willChange: node.name !== newName.trim()
    };
  }
  function toKebabCase(str) {
    return str.replace(/([a-z])([A-Z])/g, "$1-$2").replace(/[\s_]+/g, "-").replace(/[^a-zA-Z0-9-]/g, "").replace(/-+/g, "-").replace(/^-|-$/g, "").toLowerCase();
  }
  function toCamelCase(str) {
    const kebab2 = toKebabCase(str);
    const parts = kebab2.split("-");
    let result = "";
    for (let i = 0; i < parts.length; i++) {
      const word = parts[i];
      if (i === 0) {
        result += word;
      } else {
        result += word.charAt(0).toUpperCase() + word.slice(1);
      }
    }
    return result;
  }
  function toSnakeCase(str) {
    return toKebabCase(str).replace(/-/g, "_");
  }

  // src/fixes/token-fixer.ts
  var PROPERTY_FLOAT_SCOPES = {
    paddingTop: ["GAP", "WIDTH_HEIGHT"],
    paddingRight: ["GAP", "WIDTH_HEIGHT"],
    paddingBottom: ["GAP", "WIDTH_HEIGHT"],
    paddingLeft: ["GAP", "WIDTH_HEIGHT"],
    itemSpacing: ["GAP"],
    counterAxisSpacing: ["GAP"],
    cornerRadius: ["CORNER_RADIUS"],
    topLeftRadius: ["CORNER_RADIUS"],
    topRightRadius: ["CORNER_RADIUS"],
    bottomLeftRadius: ["CORNER_RADIUS"],
    bottomRightRadius: ["CORNER_RADIUS"],
    strokeWeight: ["STROKE_FLOAT"]
  };
  var PROPERTY_COLOR_SCOPES = {
    fill: ["ALL_FILLS", "FRAME_FILL", "SHAPE_FILL", "TEXT_FILL"],
    stroke: ["STROKE_COLOR"]
  };
  function isScopeCompatible(scopes, relevant) {
    if (!scopes || scopes.length === 0) return true;
    if (scopes.includes("ALL_SCOPES")) return true;
    return scopes.some((scope) => relevant.includes(scope));
  }
  function colorFieldFromPropertyPath(propertyPath) {
    if (!propertyPath) return void 0;
    if (propertyPath.startsWith("stroke")) return "stroke";
    if (propertyPath.startsWith("fill")) return "fill";
    return void 0;
  }
  async function bindColorToken(node, propertyType, variableId, paintIndex = 0) {
    try {
      if (!(propertyType in node)) {
        return {
          success: false,
          message: `Node does not support ${propertyType}`,
          error: `Property ${propertyType} not found on node type ${node.type}`
        };
      }
      const variable = await figma.variables.getVariableByIdAsync(variableId);
      if (!variable) {
        return {
          success: false,
          message: "Variable not found",
          error: `Could not find variable with ID: ${variableId}`
        };
      }
      if (variable.resolvedType !== "COLOR") {
        return {
          success: false,
          message: "Variable is not a color type",
          error: `Variable ${variable.name} is of type ${variable.resolvedType}, expected COLOR`
        };
      }
      const nodeWithPaints = node;
      const paints = [...nodeWithPaints[propertyType]];
      if (paintIndex >= paints.length) {
        return {
          success: false,
          message: "Paint index out of range",
          error: `Paint index ${paintIndex} does not exist. Node has ${paints.length} ${propertyType}.`
        };
      }
      const currentPaint = paints[paintIndex];
      if (currentPaint.type !== "SOLID") {
        return {
          success: false,
          message: "Can only bind to solid paints",
          error: `Paint at index ${paintIndex} is of type ${currentPaint.type}, expected SOLID`
        };
      }
      const boundPaint = figma.variables.setBoundVariableForPaint(
        currentPaint,
        "color",
        variable
      );
      paints[paintIndex] = boundPaint;
      if (propertyType === "fills") {
        node.fills = paints;
      } else {
        node.strokes = paints;
      }
      return {
        success: true,
        message: `Successfully bound ${variable.name} to ${propertyType}[${paintIndex}]`,
        appliedFix: {
          nodeId: node.id,
          nodeName: node.name,
          propertyPath: `${propertyType}[${paintIndex}]`,
          beforeValue: currentPaint.type === "SOLID" && currentPaint.color ? rgbToHex(currentPaint.color.r, currentPaint.color.g, currentPaint.color.b) : "unknown",
          afterValue: variable.name,
          tokenId: variableId,
          tokenName: variable.name,
          fixType: "color"
        }
      };
    } catch (error) {
      return {
        success: false,
        message: "Failed to bind color token",
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }
  async function bindSpacingToken(node, property, variableId) {
    try {
      if (!(property in node)) {
        return {
          success: false,
          message: `Node does not support ${property}`,
          error: `Property ${property} not found on node type ${node.type}`
        };
      }
      const variable = await figma.variables.getVariableByIdAsync(variableId);
      if (!variable) {
        return {
          success: false,
          message: "Variable not found",
          error: `Could not find variable with ID: ${variableId}`
        };
      }
      if (variable.resolvedType !== "FLOAT") {
        return {
          success: false,
          message: "Variable is not a number type",
          error: `Variable ${variable.name} is of type ${variable.resolvedType}, expected FLOAT`
        };
      }
      const currentValue = node[property];
      const bindableNode = node;
      bindableNode.setBoundVariable(property, variable);
      return {
        success: true,
        message: `Successfully bound ${variable.name} to ${property}`,
        appliedFix: {
          nodeId: node.id,
          nodeName: node.name,
          propertyPath: property,
          beforeValue: typeof currentValue === "number" ? `${currentValue}px` : String(currentValue),
          afterValue: variable.name,
          tokenId: variableId,
          tokenName: variable.name,
          fixType: property.includes("Radius") ? "border" : "spacing"
        }
      };
    } catch (error) {
      return {
        success: false,
        message: "Failed to bind spacing token",
        error: error instanceof Error ? error.message : String(error)
      };
    }
  }
  var libraryVariableCache = null;
  var libraryCollectionCache = null;
  async function getLibraryVariables(resolvedType) {
    if (libraryVariableCache !== null && libraryCollectionCache !== null) {
      const filtered2 = libraryVariableCache.filter((v) => v.resolvedType === resolvedType);
      return { variables: filtered2, collectionNames: libraryCollectionCache };
    }
    const allImported = [];
    const collectionNames = /* @__PURE__ */ new Map();
    try {
      const libraryCollections = await figma.teamLibrary.getAvailableLibraryVariableCollectionsAsync();
      for (const libCollection of libraryCollections) {
        try {
          const libraryVars = await figma.teamLibrary.getVariablesInLibraryCollectionAsync(libCollection.key);
          for (const libVar of libraryVars) {
            try {
              const imported = await figma.variables.importVariableByKeyAsync(libVar.key);
              allImported.push(imported);
              if (!collectionNames.has(imported.variableCollectionId)) {
                collectionNames.set(
                  imported.variableCollectionId,
                  `${libCollection.libraryName} / ${libCollection.name}`
                );
              }
            } catch (importErr) {
              console.warn(`Failed to import library variable ${libVar.name}:`, importErr);
            }
          }
        } catch (collErr) {
          console.warn(`Failed to load variables from library collection ${libCollection.name}:`, collErr);
        }
      }
    } catch (error) {
      console.warn("Failed to load library variable collections:", error);
    }
    libraryVariableCache = allImported;
    libraryCollectionCache = collectionNames;
    const filtered = allImported.filter((v) => v.resolvedType === resolvedType);
    return { variables: filtered, collectionNames };
  }
  var resolvedVariableCachePromise = null;
  var resolvedVariableCacheBuiltAt = 0;
  var RESOLVED_VARIABLE_CACHE_TTL_MS = 3e4;
  function getResolvedVariableCache() {
    const now = Date.now();
    if (resolvedVariableCachePromise && now - resolvedVariableCacheBuiltAt < RESOLVED_VARIABLE_CACHE_TTL_MS) {
      return resolvedVariableCachePromise;
    }
    resolvedVariableCacheBuiltAt = now;
    const promise = buildResolvedVariableCache().catch((error) => {
      if (resolvedVariableCachePromise === promise) {
        resolvedVariableCachePromise = null;
      }
      throw error;
    });
    resolvedVariableCachePromise = promise;
    return promise;
  }
  async function buildResolvedVariableCache() {
    const cache = {
      colorEntries: [],
      colorByHex: /* @__PURE__ */ new Map(),
      floatEntries: [],
      floatByValue: /* @__PURE__ */ new Map(),
      matchMemo: /* @__PURE__ */ new Map()
    };
    const [localColorVars, localFloatVars, localCollections] = await Promise.all([
      figma.variables.getLocalVariablesAsync("COLOR"),
      figma.variables.getLocalVariablesAsync("FLOAT"),
      figma.variables.getLocalVariableCollectionsAsync()
    ]);
    const collectionMap = /* @__PURE__ */ new Map();
    for (const collection of localCollections) {
      collectionMap.set(collection.id, collection);
    }
    const resolveColorEntry = async (variable, collectionName, value, isLibrary) => {
      if (!value) return null;
      const resolved = await resolveVariableValue(value);
      if (!resolved || typeof resolved === "number") return null;
      const aliasDepth = await countAliasDepth(value);
      return {
        variableId: variable.id,
        variableName: variable.name,
        collectionName,
        isLibrary,
        aliasDepth,
        scopes: variable.scopes,
        color: resolved,
        hex: rgbToHex(resolved.r, resolved.g, resolved.b)
      };
    };
    const resolveFloatEntry = async (variable, collectionName, value, isLibrary) => {
      if (value === void 0) return null;
      const resolved = await resolveVariableValue(value);
      if (typeof resolved !== "number") return null;
      const aliasDepth = await countAliasDepth(value);
      return {
        variableId: variable.id,
        variableName: variable.name,
        collectionName,
        isLibrary,
        aliasDepth,
        scopes: variable.scopes,
        value: resolved
      };
    };
    const defaultModeValue = (variable, collection) => variable.valuesByMode[collection.modes[0].modeId];
    const localColorPromises = localColorVars.map((variable) => {
      const collection = collectionMap.get(variable.variableCollectionId);
      if (!collection) return Promise.resolve(null);
      return resolveColorEntry(variable, collection.name, defaultModeValue(variable, collection), false);
    });
    const localFloatPromises = localFloatVars.map((variable) => {
      const collection = collectionMap.get(variable.variableCollectionId);
      if (!collection) return Promise.resolve(null);
      return resolveFloatEntry(variable, collection.name, defaultModeValue(variable, collection), false);
    });
    const libraryColorPromises = [];
    const libraryFloatPromises = [];
    try {
      const { variables: libColorVars, collectionNames: colorCollectionNames } = await getLibraryVariables("COLOR");
      const { variables: libFloatVars, collectionNames: floatCollectionNames } = await getLibraryVariables("FLOAT");
      const resolveLibraryEntry = (variable, collectionNames, resolver) => figma.variables.getVariableCollectionByIdAsync(variable.variableCollectionId).then((varCollection) => {
        if (!varCollection) return null;
        return resolver(
          variable,
          collectionNames.get(variable.variableCollectionId) || varCollection.name,
          defaultModeValue(variable, varCollection),
          true
        );
      });
      for (const variable of libColorVars) {
        libraryColorPromises.push(
          resolveLibraryEntry(variable, colorCollectionNames, resolveColorEntry).catch(() => null)
        );
      }
      for (const variable of libFloatVars) {
        libraryFloatPromises.push(
          resolveLibraryEntry(variable, floatCollectionNames, resolveFloatEntry).catch(() => null)
        );
      }
    } catch (libError) {
      console.warn("Library variable indexing failed:", libError);
    }
    const [localColorEntries, libraryColorEntries, localFloatEntries, libraryFloatEntries] = await Promise.all([
      Promise.all(localColorPromises),
      Promise.all(libraryColorPromises),
      Promise.all(localFloatPromises),
      Promise.all(libraryFloatPromises)
    ]);
    for (const entry of [...localColorEntries, ...libraryColorEntries]) {
      if (!entry) continue;
      cache.colorEntries.push(entry);
      const bucket = cache.colorByHex.get(entry.hex);
      if (bucket) {
        bucket.push(entry);
      } else {
        cache.colorByHex.set(entry.hex, [entry]);
      }
    }
    for (const entry of [...localFloatEntries, ...libraryFloatEntries]) {
      if (!entry) continue;
      cache.floatEntries.push(entry);
      const bucket = cache.floatByValue.get(entry.value);
      if (bucket) {
        bucket.push(entry);
      } else {
        cache.floatByValue.set(entry.value, [entry]);
      }
    }
    return cache;
  }
  function sortSuggestions(suggestions) {
    return suggestions.sort((a, b) => {
      const depthDiff = (b.aliasDepth || 0) - (a.aliasDepth || 0);
      if (depthDiff !== 0) return depthDiff;
      return b.matchScore - a.matchScore;
    });
  }
  function copySuggestions(suggestions) {
    return suggestions.map((s) => __spreadValues({}, s));
  }
  async function findMatchingColorVariable(hexColor, tolerance = 0, colorField) {
    try {
      const targetRgb = hexToRgb(hexColor);
      if (!targetRgb) {
        return [];
      }
      const cache = await getResolvedVariableCache();
      const normalizedHex = rgbToHex(targetRgb.r, targetRgb.g, targetRgb.b);
      const scopeFilter = (list) => {
        if (!colorField) return list;
        const relevant = PROPERTY_COLOR_SCOPES[colorField];
        return list.filter((s) => isScopeCompatible(s.scopes, relevant));
      };
      const memoKey = `color:${normalizedHex}:${tolerance}`;
      const memoized = cache.matchMemo.get(memoKey);
      if (memoized) {
        return scopeFilter(copySuggestions(memoized));
      }
      const candidates = tolerance === 0 ? cache.colorByHex.get(normalizedHex) || [] : cache.colorEntries;
      const suggestions = [];
      const seenVariableIds = /* @__PURE__ */ new Set();
      for (const entry of candidates) {
        if (entry.isLibrary && seenVariableIds.has(entry.variableId)) continue;
        const matchScore = calculateColorMatchScore(targetRgb, entry.color);
        if (matchScore >= 1 - tolerance) {
          seenVariableIds.add(entry.variableId);
          suggestions.push({
            variableId: entry.variableId,
            variableName: entry.variableName,
            collectionName: entry.collectionName,
            value: entry.hex,
            matchScore,
            type: "color",
            aliasDepth: entry.aliasDepth,
            scopes: entry.scopes
          });
        }
      }
      sortSuggestions(suggestions);
      cache.matchMemo.set(memoKey, suggestions);
      return scopeFilter(copySuggestions(suggestions));
    } catch (error) {
      console.error("Error finding matching color variable:", error);
      return [];
    }
  }
  async function findMatchingSpacingVariable(pixelValue, tolerance = 0) {
    try {
      const cache = await getResolvedVariableCache();
      const memoKey = `float:${pixelValue}:${tolerance}`;
      const memoized = cache.matchMemo.get(memoKey);
      if (memoized) {
        return copySuggestions(memoized);
      }
      const candidates = tolerance === 0 ? cache.floatByValue.get(pixelValue) || [] : cache.floatEntries;
      const suggestions = [];
      const seenVariableIds = /* @__PURE__ */ new Set();
      for (const entry of candidates) {
        if (entry.isLibrary && seenVariableIds.has(entry.variableId)) continue;
        const difference = Math.abs(entry.value - pixelValue);
        if (difference <= tolerance) {
          const matchScore = difference === 0 ? 1 : 1 - difference / (tolerance || 1);
          seenVariableIds.add(entry.variableId);
          suggestions.push({
            variableId: entry.variableId,
            variableName: entry.variableName,
            collectionName: entry.collectionName,
            value: `${entry.value}px`,
            matchScore,
            type: "number",
            aliasDepth: entry.aliasDepth,
            scopes: entry.scopes
          });
        }
      }
      sortSuggestions(suggestions);
      cache.matchMemo.set(memoKey, suggestions);
      return copySuggestions(suggestions);
    } catch (error) {
      console.error("Error finding matching spacing variable:", error);
      return [];
    }
  }
  async function findBestMatchingVariable(pixelValue, propertyPath, tolerance = 2) {
    let suggestions = await findMatchingSpacingVariable(pixelValue, tolerance);
    if (suggestions.length === 0) return suggestions;
    const relevantScopes = PROPERTY_FLOAT_SCOPES[propertyPath];
    if (relevantScopes) {
      suggestions = suggestions.filter((s) => isScopeCompatible(s.scopes, relevantScopes));
      if (suggestions.length === 0) return suggestions;
    }
    const affinityMap = {
      strokeWeight: ["stroke", "border-width", "border/width", "borderwidth"],
      cornerRadius: ["radius", "corner", "round", "border-radius"],
      topLeftRadius: ["radius", "corner", "round"],
      topRightRadius: ["radius", "corner", "round"],
      bottomLeftRadius: ["radius", "corner", "round"],
      bottomRightRadius: ["radius", "corner", "round"],
      paddingTop: ["padding", "spacing", "space"],
      paddingRight: ["padding", "spacing", "space"],
      paddingBottom: ["padding", "spacing", "space"],
      paddingLeft: ["padding", "spacing", "space"],
      itemSpacing: ["gap", "spacing", "space"],
      counterAxisSpacing: ["gap", "spacing", "space"]
    };
    const keywords = affinityMap[propertyPath] || [];
    if (keywords.length === 0) return suggestions;
    const boosted = suggestions.map((s) => {
      const nameLower = s.variableName.toLowerCase();
      const hasAffinity = keywords.some((kw) => nameLower.includes(kw));
      return __spreadProps(__spreadValues({}, s), {
        matchScore: hasAffinity ? Math.min(s.matchScore + 0.3, 1) : s.matchScore
      });
    });
    return boosted.sort((a, b) => b.matchScore - a.matchScore);
  }
  async function applyColorFix(node, propertyPath, tokenId) {
    const match = propertyPath.match(/^(fills|strokes)\[(\d+)\]$/);
    if (!match) {
      return {
        success: false,
        message: "Invalid property path",
        error: `Expected format: fills[n] or strokes[n], got: ${propertyPath}`
      };
    }
    const [, propertyType, indexStr] = match;
    const paintIndex = parseInt(indexStr, 10);
    return bindColorToken(
      node,
      propertyType,
      tokenId,
      paintIndex
    );
  }
  async function applySpacingFix(node, propertyPath, tokenId) {
    const validProperties = [
      "paddingTop",
      "paddingRight",
      "paddingBottom",
      "paddingLeft",
      "itemSpacing",
      "counterAxisSpacing",
      "cornerRadius",
      "topLeftRadius",
      "topRightRadius",
      "bottomLeftRadius",
      "bottomRightRadius",
      "strokeWeight"
    ];
    if (!validProperties.includes(propertyPath)) {
      return {
        success: false,
        message: "Invalid property path",
        error: `Property ${propertyPath} is not a valid spacing property`
      };
    }
    if (propertyPath === "cornerRadius") {
      const corners = [
        "topLeftRadius",
        "topRightRadius",
        "bottomLeftRadius",
        "bottomRightRadius"
      ];
      const results = [];
      for (const corner of corners) {
        const result = await bindSpacingToken(node, corner, tokenId);
        results.push(result);
        if (!result.success) {
          return {
            success: false,
            message: `Failed to bind ${corner}`,
            error: result.error
          };
        }
      }
      return {
        success: true,
        message: `Successfully bound variable to all 4 corner radii`,
        appliedFix: results[0].appliedFix ? __spreadProps(__spreadValues({}, results[0].appliedFix), { propertyPath: "cornerRadius" }) : void 0
      };
    }
    return bindSpacingToken(
      node,
      propertyPath,
      tokenId
    );
  }
  async function previewFix(node, propertyPath, tokenId) {
    try {
      const variable = await figma.variables.getVariableByIdAsync(tokenId);
      if (!variable) {
        return null;
      }
      let fixType;
      let beforeValue;
      const colorMatch = propertyPath.match(/^(fills|strokes)\[(\d+)\]$/);
      if (colorMatch) {
        fixType = "color";
        const [, propertyType, indexStr] = colorMatch;
        const paintIndex = parseInt(indexStr, 10);
        if (!(propertyType in node)) {
          return null;
        }
        const nodeWithPaints = node;
        const paints = nodeWithPaints[propertyType];
        if (paintIndex >= paints.length) {
          return null;
        }
        const paint = paints[paintIndex];
        if (paint.type === "SOLID" && paint.color) {
          beforeValue = rgbToHex(paint.color.r, paint.color.g, paint.color.b);
        } else {
          beforeValue = paint.type;
        }
      } else {
        if (!(propertyPath in node)) {
          return null;
        }
        const currentValue = node[propertyPath];
        beforeValue = typeof currentValue === "number" ? `${currentValue}px` : String(currentValue);
        fixType = propertyPath.includes("Radius") ? "border" : "spacing";
      }
      let afterValue = variable.name;
      const collection = await figma.variables.getVariableCollectionByIdAsync(variable.variableCollectionId);
      if (collection) {
        const modeId = collection.modes[0].modeId;
        const value = variable.valuesByMode[modeId];
        if (typeof value === "number") {
          afterValue = `${variable.name} (${value}px)`;
        } else if (value && typeof value === "object" && "r" in value) {
          const rgb = value;
          afterValue = `${variable.name} (${rgbToHex(rgb.r, rgb.g, rgb.b)})`;
        }
      }
      return {
        nodeId: node.id,
        nodeName: node.name,
        propertyPath,
        beforeValue,
        afterValue,
        tokenId,
        tokenName: variable.name,
        fixType
      };
    } catch (error) {
      console.error("Error generating fix preview:", error);
      return null;
    }
  }
  async function resolveVariableValue(value) {
    if (typeof value === "object" && value !== null && "r" in value) {
      return value;
    }
    if (typeof value === "number") {
      return value;
    }
    if (typeof value === "object" && value !== null && "type" in value && value.type === "VARIABLE_ALIAS") {
      const alias = value;
      try {
        const referencedVar = await figma.variables.getVariableByIdAsync(alias.id);
        if (!referencedVar) return null;
        const collection = await figma.variables.getVariableCollectionByIdAsync(
          referencedVar.variableCollectionId
        );
        if (!collection) return null;
        const modeId = collection.modes[0].modeId;
        const nestedValue = referencedVar.valuesByMode[modeId];
        return resolveVariableValue(nestedValue);
      } catch (e) {
        return null;
      }
    }
    return null;
  }
  async function countAliasDepth(value, maxDepth = 5) {
    if (maxDepth <= 0) return 0;
    if (typeof value === "object" && value !== null && "type" in value && value.type === "VARIABLE_ALIAS") {
      const alias = value;
      try {
        const referencedVar = await figma.variables.getVariableByIdAsync(alias.id);
        if (!referencedVar) return 1;
        const collection = await figma.variables.getVariableCollectionByIdAsync(
          referencedVar.variableCollectionId
        );
        if (!collection) return 1;
        const modeId = collection.modes[0].modeId;
        const nestedValue = referencedVar.valuesByMode[modeId];
        return 1 + await countAliasDepth(nestedValue, maxDepth - 1);
      } catch (e) {
        return 1;
      }
    }
    return 0;
  }
  function hexToRgb(hex) {
    const cleanHex = hex.replace(/^#/, "");
    let fullHex = cleanHex;
    if (cleanHex.length === 3) {
      fullHex = cleanHex[0] + cleanHex[0] + cleanHex[1] + cleanHex[1] + cleanHex[2] + cleanHex[2];
    }
    if (fullHex.length !== 6) {
      return null;
    }
    const r = parseInt(fullHex.substring(0, 2), 16);
    const g = parseInt(fullHex.substring(2, 4), 16);
    const b = parseInt(fullHex.substring(4, 6), 16);
    if (isNaN(r) || isNaN(g) || isNaN(b)) {
      return null;
    }
    return {
      r: r / 255,
      g: g / 255,
      b: b / 255
    };
  }
  function calculateColorMatchScore(color1, color2) {
    const dr = color1.r - color2.r;
    const dg = color1.g - color2.g;
    const db = color1.b - color2.b;
    const distance = Math.sqrt(dr * dr + dg * dg + db * db);
    const maxDistance = Math.sqrt(3);
    return 1 - distance / maxDistance;
  }

  // src/core/component-analyzer.ts
  async function extractComponentContext(node) {
    const hierarchy = extractLayerHierarchy(node);
    const nestedLayers = getLayerNames(hierarchy);
    const textContent = extractTextContent(node).join(" ");
    const frameStructure = {
      width: "width" in node ? node.width : 0,
      height: "height" in node ? node.height : 0,
      layoutMode: "layoutMode" in node ? node.layoutMode || "NONE" : "NONE"
    };
    const detectedStyles = {
      hasFills: hasFillsInNode(node),
      hasStrokes: hasStrokesInNode(node),
      hasEffects: hasEffectsInNode(node),
      cornerRadius: "cornerRadius" in node ? node.cornerRadius || 0 : 0
    };
    const detectedSlots = detectSlots(node);
    const { isComponentSet, potentialVariants } = detectVariantPatterns(node);
    const additionalContext = await extractAdditionalContext(node);
    return {
      name: node.name,
      type: node.type,
      hierarchy,
      textContent: textContent || void 0,
      frameStructure,
      detectedStyles,
      detectedSlots,
      isComponentSet,
      potentialVariants,
      nestedLayers,
      additionalContext
    };
  }
  async function extractAdditionalContext(node) {
    const context = {
      hasInteractiveElements: false,
      possibleUseCase: "",
      designPatterns: [],
      componentFamily: "",
      suggestedConsiderations: []
    };
    const nodeName = node.name.toLowerCase();
    const containerPatterns = [
      "tabs",
      "tab-group",
      "tabset",
      "nav",
      "navbar",
      "navigation",
      "menu",
      "menubar",
      "dropdown",
      "form",
      "form-group",
      "fieldset",
      "list",
      "grid",
      "collection",
      "gallery",
      "group",
      "container",
      "wrapper",
      "layout",
      "toolbar",
      "panel",
      "sidebar",
      "header",
      "footer",
      "card-group",
      "button-group",
      "radio-group",
      "checkbox-group"
    ];
    const isContainerByName = containerPatterns.some((pattern) => nodeName.includes(pattern));
    const isContainerByStructure = await analyzeContainerStructure(node);
    const isContainer = isContainerByName || isContainerByStructure;
    debugLog(`\u{1F50D} [CONTAINER DETECTION] ${node.name}:`);
    debugLog(`  Name-based: ${isContainerByName}`);
    debugLog(`  Structure-based: ${isContainerByStructure}`);
    debugLog(`  Final result: ${isContainer}`);
    if (isContainer) {
      context.componentFamily = "container";
      context.possibleUseCase = "Layout container for organizing child components";
      context.hasInteractiveElements = false;
      context.suggestedConsiderations.push("Focus on layout and organization rather than interaction states");
      context.suggestedConsiderations.push("Child components handle individual interactions");
      context.designPatterns.push("layout-container", "component-organization");
    } else if (nodeName.includes("avatar") || nodeName.includes("profile")) {
      context.componentFamily = "avatar";
      context.possibleUseCase = "User representation, often clickable for profile access or dropdown menus";
      context.hasInteractiveElements = true;
      context.suggestedConsiderations.push("Consider if this avatar will be clickable/interactive");
      context.suggestedConsiderations.push("May need hover/focus states for navigation");
      context.designPatterns.push("profile-navigation", "user-menu-trigger");
    } else if (nodeName.includes("button") || nodeName.includes("btn")) {
      context.componentFamily = "button";
      context.possibleUseCase = "Interactive element for user actions";
      context.hasInteractiveElements = true;
      context.suggestedConsiderations.push("Requires all interactive states");
      context.designPatterns.push("action-trigger", "form-submission");
    } else if (nodeName.includes("badge") || nodeName.includes("tag")) {
      context.componentFamily = "badge";
      context.possibleUseCase = "Status indicator or label";
      context.hasInteractiveElements = false;
      context.suggestedConsiderations.push("Typically non-interactive unless used as a filter");
      context.designPatterns.push("status-indicator", "category-label");
    } else if (nodeName.includes("input") || nodeName.includes("field")) {
      context.componentFamily = "input";
      context.possibleUseCase = "Form input element";
      context.hasInteractiveElements = true;
      context.suggestedConsiderations.push("Needs focus, error, and disabled states");
      context.designPatterns.push("form-control", "data-entry");
    } else if (nodeName.includes("card")) {
      context.componentFamily = "card";
      context.possibleUseCase = "Content container";
      context.hasInteractiveElements = nodeName.includes("clickable") || nodeName.includes("interactive");
      context.suggestedConsiderations.push("May be interactive if used for navigation");
      context.designPatterns.push("content-container", "information-display");
    } else if (nodeName.includes("icon")) {
      context.componentFamily = "icon";
      context.possibleUseCase = "Visual indicator or decoration";
      context.hasInteractiveElements = false;
      context.suggestedConsiderations.push("Usually decorative, but may be interactive if part of a button");
      context.designPatterns.push("visual-indicator", "decoration");
    }
    if ("children" in node) {
      const hasTextWithAction = node.findAll(
        (n) => n.type === "TEXT" && (n.name.toLowerCase().includes("click") || n.name.toLowerCase().includes("action") || n.name.toLowerCase().includes("link"))
      ).length > 0;
      if (hasTextWithAction) {
        context.hasInteractiveElements = true;
      }
    }
    if (node.parent && node.parent.name.toLowerCase().includes("button")) {
      context.hasInteractiveElements = true;
      context.suggestedConsiderations.push("Part of a button component - needs interactive states");
    }
    return context;
  }
  async function analyzeContainerStructure(node) {
    if (!("children" in node) || !node.children || node.children.length === 0) {
      return false;
    }
    const childInstances = node.children.filter((child) => child.type === "INSTANCE");
    if (childInstances.length === 0) {
      debugLog(`\u{1F50D} [STRUCTURE] No child instances found in ${node.name}`);
      return false;
    }
    debugLog(`\u{1F50D} [STRUCTURE] Analyzing ${node.name} with ${childInstances.length} child instances`);
    const instanceGroups = /* @__PURE__ */ new Map();
    await Promise.all(childInstances.map(async (instance) => {
      try {
        const mainComponent = await instance.getMainComponentAsync();
        if (mainComponent) {
          const componentName = mainComponent.name;
          if (!instanceGroups.has(componentName)) {
            instanceGroups.set(componentName, []);
          }
          instanceGroups.get(componentName).push(instance);
        }
      } catch (error) {
        debugLog(`\u26A0\uFE0F [STRUCTURE] Could not access main component for instance:`, error);
      }
    }));
    debugLog(`\u{1F50D} [STRUCTURE] Instance groups:`, Array.from(instanceGroups.entries()).map(([name, instances]) => `${name}: ${instances.length}`));
    const hasRepeatedComponents = Array.from(instanceGroups.values()).some((group) => group.length > 1);
    const hasOrganizationalComponents = Array.from(instanceGroups.keys()).some((name) => {
      const lowerName = name.toLowerCase();
      return lowerName.includes("item") || lowerName.includes("panel") || lowerName.includes("content") || lowerName.includes("section") || lowerName.includes("group") || lowerName.includes("wrapper") || // Tab-specific patterns
      lowerName.includes("tab") && !lowerName.includes("button") || // Navigation patterns
      lowerName.includes("nav-item") || lowerName.includes("menu-item") || // List patterns
      lowerName.includes("list-item") || // Card patterns
      lowerName.includes("card-item");
    });
    const instanceRatio = childInstances.length / node.children.length;
    const isInstanceHeavy = instanceRatio > 0.6;
    const hasCollectionPattern = instanceGroups.size >= 2 && hasRepeatedComponents;
    debugLog(`\u{1F50D} [STRUCTURE] Analysis for ${node.name}:`);
    debugLog(`  Repeated components: ${hasRepeatedComponents}`);
    debugLog(`  Organizational components: ${hasOrganizationalComponents}`);
    debugLog(`  Instance ratio: ${instanceRatio.toFixed(2)} (${isInstanceHeavy ? "high" : "low"})`);
    debugLog(`  Collection pattern: ${hasCollectionPattern}`);
    const isContainer = hasRepeatedComponents || hasOrganizationalComponents || isInstanceHeavy && instanceGroups.size >= 2;
    return isContainer;
  }
  function extractLayerHierarchy(node, depth = 0) {
    const hierarchy = [];
    const nodeInfo = {
      name: node.name,
      type: node.type,
      depth
    };
    if ("children" in node && node.children.length > 0) {
      nodeInfo.children = [];
      for (const child of node.children) {
        nodeInfo.children.push(...extractLayerHierarchy(child, depth + 1));
      }
    }
    hierarchy.push(nodeInfo);
    return hierarchy;
  }
  function getLayerNames(hierarchy) {
    const names = [];
    function traverse(layers) {
      for (const layer of layers) {
        names.push(layer.name);
        if (layer.children) {
          traverse(layer.children);
        }
      }
    }
    traverse(hierarchy);
    return names;
  }
  function extractInstanceNames(hierarchy) {
    const names = /* @__PURE__ */ new Set();
    function traverse(layers) {
      for (const layer of layers) {
        if (layer.type === "INSTANCE") {
          names.add(layer.name);
        }
        if (layer.children) {
          traverse(layer.children);
        }
      }
    }
    traverse(hierarchy);
    return Array.from(names);
  }
  function detectVariantPatterns(node) {
    const potentialVariants = [];
    let isComponentSet = false;
    if (node.type === "COMPONENT_SET") {
      isComponentSet = true;
      try {
        const componentSet = node;
        let variantProps;
        try {
          variantProps = componentSet.variantGroupProperties;
        } catch (variantError) {
          console.warn("Component set has errors, cannot access variantGroupProperties:", variantError);
          variantProps = void 0;
        }
        if (variantProps) {
          potentialVariants.push(...Object.keys(variantProps));
        }
      } catch (error) {
        console.warn("Error analyzing component set:", error);
      }
    } else {
      const layerNames = getAllChildNodes(node).map((child) => child.name.toLowerCase());
      const variantKeywords = [
        "primary",
        "secondary",
        "tertiary",
        "small",
        "medium",
        "large",
        "xl",
        "xs",
        "default",
        "hover",
        "focus",
        "active",
        "disabled",
        "filled",
        "outline",
        "ghost",
        "link",
        "light",
        "dark"
      ];
      variantKeywords.forEach((keyword) => {
        if (layerNames.some((name) => name.includes(keyword))) {
          if (!potentialVariants.includes(keyword)) {
            potentialVariants.push(keyword);
          }
        }
      });
    }
    return { isComponentSet, potentialVariants };
  }
  function detectSlots(node) {
    const slots = [];
    const allNodes = getAllChildNodes(node);
    const componentName = node.name.toLowerCase();
    const structuralTerms = [
      "radiobutton",
      "checkbox",
      "icon",
      "button",
      "input",
      "focusring",
      "focus",
      "indicator",
      "background",
      "border",
      "outline",
      "shadow",
      "ring",
      "control",
      "handle",
      "thumb",
      "track",
      "progress",
      "slider",
      "arrow",
      "chevron",
      "close",
      "minimize",
      "maximize"
    ];
    const textNodes = allNodes.filter((child) => child.type === "TEXT");
    textNodes.forEach((textNode) => {
      const name = textNode.name.toLowerCase();
      if (structuralTerms.some((term) => name.includes(term))) {
        return;
      }
      if (componentName.includes(name) || name.includes(componentName.split(" ")[0])) {
        return;
      }
      if ((name.includes("title") || name.includes("label") || name.includes("text") || name.includes("content")) && name.length > 2) {
        slots.push(textNode.name);
      }
    });
    const frameNodes = allNodes.filter((child) => child.type === "FRAME");
    frameNodes.forEach((frameNode) => {
      const name = frameNode.name.toLowerCase();
      if (structuralTerms.some((term) => name.includes(term))) {
        return;
      }
      if (name.includes("content") && !name.includes("background") || name.includes("slot") || name.includes("container") && !name.includes("main")) {
        slots.push(frameNode.name);
      }
    });
    const filteredSlots = [...new Set(slots)].filter((slot) => {
      const lowerSlot = slot.toLowerCase();
      return lowerSlot.length > 2 && !["text", "label", "content"].includes(lowerSlot) && // Too generic
      !structuralTerms.some((term) => lowerSlot.includes(term));
    });
    debugLog(`\u{1F50D} [SLOTS] Detected ${filteredSlots.length} legitimate content slots from ${slots.length} candidates:`, filteredSlots);
    return filteredSlots;
  }
  function hasFillsInNode(node) {
    if ("fills" in node && Array.isArray(node.fills) && node.fills.length > 0) {
      return node.fills.some((fill) => fill.visible !== false);
    }
    if ("children" in node) {
      return node.children.some((child) => hasFillsInNode(child));
    }
    return false;
  }
  function hasStrokesInNode(node) {
    if ("strokes" in node && Array.isArray(node.strokes) && node.strokes.length > 0) {
      return node.strokes.some((stroke) => stroke.visible !== false);
    }
    if ("children" in node) {
      return node.children.some((child) => hasStrokesInNode(child));
    }
    return false;
  }
  function hasEffectsInNode(node) {
    if ("effects" in node && Array.isArray(node.effects) && node.effects.length > 0) {
      return node.effects.some((effect) => effect.visible !== false);
    }
    if ("children" in node) {
      return node.children.some((child) => hasEffectsInNode(child));
    }
    return false;
  }
  function extractPropertiesFromVariantNames(componentSet) {
    const properties = /* @__PURE__ */ new Map();
    componentSet.children.forEach((variant) => {
      if (variant.type === "COMPONENT") {
        const variantName = variant.name;
        const pairs = variantName.split(",").map((s) => s.trim());
        pairs.forEach((pair) => {
          const [key, value] = pair.split("=").map((s) => s.trim());
          if (key && value) {
            if (!properties.has(key)) {
              properties.set(key, /* @__PURE__ */ new Set());
            }
            properties.get(key).add(value);
          }
        });
      }
    });
    const result = [];
    properties.forEach((values, name) => {
      const valueArray = Array.from(values);
      result.push({
        name,
        values: valueArray,
        default: valueArray[0] || "default"
      });
    });
    return result;
  }
  async function figmaPropertyDefinitions(node) {
    var _a;
    try {
      let owner = node;
      if (owner.type === "INSTANCE") owner = await owner.getMainComponentAsync();
      if (owner && owner.type === "COMPONENT" && ((_a = owner.parent) == null ? void 0 : _a.type) === "COMPONENT_SET") owner = owner.parent;
      if (!owner || owner.type !== "COMPONENT_SET" && owner.type !== "COMPONENT") return {};
      const defs = owner.componentPropertyDefinitions || {};
      const out = {};
      for (const key of Object.keys(defs)) out[key.split("#")[0]] = defs[key];
      return out;
    } catch (e) {
      return {};
    }
  }
  function variantsFromDefinitions(defs) {
    const out = {};
    for (const [name, def] of Object.entries(defs)) {
      if (def.type === "VARIANT" && Array.isArray(def.variantOptions)) out[name] = [...def.variantOptions];
    }
    return out;
  }
  function buildMetadataProps(actualProperties, defs, aiProps) {
    const ai = Array.isArray(aiProps) ? aiProps : [];
    const aiDescription = (name) => {
      const match = ai.find((p) => p && typeof p.name === "string" && p.name.toLowerCase() === name.toLowerCase());
      const d = match && typeof match.description === "string" ? match.description.trim() : "";
      return d && !/^Controls \S+$/.test(d) ? d : void 0;
    };
    if (!actualProperties.length) return ai;
    return actualProperties.map((p) => {
      const def = defs[p.name];
      const description = aiDescription(p.name);
      return __spreadProps(__spreadValues(__spreadProps(__spreadValues({
        name: p.name
      }, def ? { type: def.type } : {}), {
        values: p.values,
        default: p.default,
        defaultValue: p.default
      }), description ? { description } : {}), {
        required: false
      });
    });
  }
  async function extractActualComponentProperties(node, selectedNode) {
    var _a;
    const props = await extractRawComponentProperties(node, selectedNode);
    try {
      let owner = node;
      if (owner.type === "INSTANCE") owner = await owner.getMainComponentAsync();
      if (owner && owner.type === "COMPONENT" && ((_a = owner.parent) == null ? void 0 : _a.type) === "COMPONENT_SET") owner = owner.parent;
      const defs = owner && (owner.type === "COMPONENT_SET" || owner.type === "COMPONENT") ? owner.componentPropertyDefinitions : void 0;
      return await readableSwapProperties(props, defs, async (id) => {
        const n = await figma.getNodeByIdAsync(id);
        if (!n) return null;
        return n.parent && n.parent.type === "COMPONENT_SET" ? `${n.parent.name} (${n.name})` : n.name;
      });
    } catch (e) {
      return props;
    }
  }
  async function extractRawComponentProperties(node, selectedNode) {
    const actualProperties = [];
    debugLog("\u{1F50D} [DEBUG] Starting property extraction for node:", node.name, "type:", node.type);
    debugLog("\u{1F50D} [DEBUG] Originally selected node:", selectedNode == null ? void 0 : selectedNode.name, "type:", selectedNode == null ? void 0 : selectedNode.type);
    if (selectedNode && selectedNode.type === "INSTANCE") {
      const instance = selectedNode;
      debugLog("\u{1F50D} [DEBUG] Extracting from selected instance componentProperties...");
      try {
        if ("componentProperties" in instance && instance.componentProperties) {
          const instanceProps = instance.componentProperties;
          debugLog("\u{1F50D} [DEBUG] Found componentProperties on selected instance:", Object.keys(instanceProps));
          const mainComponent = await instance.getMainComponentAsync();
          if (mainComponent && mainComponent.parent && mainComponent.parent.type === "COMPONENT_SET") {
            const componentSet = mainComponent.parent;
            let propertyDefinitions = null;
            try {
              if ("componentPropertyDefinitions" in componentSet) {
                propertyDefinitions = componentSet.componentPropertyDefinitions;
                debugLog("\u{1F50D} [DEBUG] Got componentPropertyDefinitions from component set");
              }
            } catch (error) {
              debugLog("\u{1F50D} [DEBUG] Could not access componentPropertyDefinitions, using instance properties only");
            }
            for (const propName in instanceProps) {
              const instanceProp = instanceProps[propName];
              debugLog(`\u{1F50D} [DEBUG] Processing instance property "${propName}":`, instanceProp);
              let displayName = propName;
              let values = [];
              let currentValue = "";
              if (propName.includes("#")) {
                displayName = propName.split("#")[0];
              }
              if (instanceProp && typeof instanceProp === "object" && "value" in instanceProp) {
                currentValue = String(instanceProp.value);
              } else {
                currentValue = String(instanceProp);
              }
              if (propertyDefinitions && propertyDefinitions[propName]) {
                const propDef = propertyDefinitions[propName];
                debugLog(`\u{1F50D} [DEBUG] Found property definition for "${propName}":`, propDef);
                switch (propDef.type) {
                  case "VARIANT":
                    values = propDef.variantOptions || [];
                    break;
                  case "BOOLEAN":
                    values = ["true", "false"];
                    break;
                  case "TEXT":
                    values = [currentValue || "Text content"];
                    break;
                  case "INSTANCE_SWAP":
                    if (propDef.preferredValues && Array.isArray(propDef.preferredValues)) {
                      values = propDef.preferredValues.map((v) => v.key || v.name || "Component instance");
                    } else {
                      values = ["Component instance"];
                    }
                    break;
                  default:
                    values = [currentValue || "Property value"];
                }
              } else {
                debugLog(`\u{1F50D} [DEBUG] No property definition for "${propName}", inferring from value`);
                if (currentValue === "true" || currentValue === "false") {
                  values = ["true", "false"];
                } else {
                  values = [currentValue || "Property value"];
                }
              }
              actualProperties.push({
                name: displayName,
                values,
                default: currentValue || values[0] || "default"
              });
              debugLog(`\u{1F50D} [DEBUG] Added instance property:`, { name: displayName, values, default: currentValue });
            }
            if (actualProperties.length > 0) {
              debugLog(`\u{1F50D} [DEBUG] Successfully extracted ${actualProperties.length} properties from selected instance`);
              return actualProperties;
            }
          }
        }
      } catch (error) {
        debugLog("\u{1F50D} [DEBUG] Could not extract from instance componentProperties:", error);
      }
    }
    if (node.type === "COMPONENT_SET") {
      const componentSet = node;
      debugLog("\u{1F50D} [DEBUG] Attempting to access componentPropertyDefinitions...");
      try {
        if ("componentPropertyDefinitions" in componentSet) {
          debugLog("\u{1F50D} [DEBUG] componentPropertyDefinitions property exists on componentSet");
          const propertyDefinitions = componentSet.componentPropertyDefinitions;
          debugLog("\u{1F50D} [DEBUG] Raw componentPropertyDefinitions:", propertyDefinitions);
          debugLog("\u{1F50D} [DEBUG] Type of componentPropertyDefinitions:", typeof propertyDefinitions);
          if (propertyDefinitions && typeof propertyDefinitions === "object") {
            const propKeys = Object.keys(propertyDefinitions);
            debugLog("\u{1F50D} [DEBUG] Found componentPropertyDefinitions with keys:", propKeys);
            for (const propName in propertyDefinitions) {
              const prop = propertyDefinitions[propName];
              debugLog(`\u{1F50D} [DEBUG] Processing property "${propName}":`, prop);
              let displayName = propName;
              let values = [];
              let defaultValue = "";
              if (propName.includes("#")) {
                displayName = propName.split("#")[0];
                debugLog(`\u{1F50D} [DEBUG] Cleaned display name: "${displayName}" from "${propName}"`);
              }
              switch (prop.type) {
                case "VARIANT":
                  values = prop.variantOptions || [];
                  defaultValue = String(prop.defaultValue) || values[0] || "default";
                  debugLog(`\u{1F50D} [DEBUG] VARIANT property "${displayName}": values=${values}, default=${defaultValue}`);
                  break;
                case "BOOLEAN":
                  values = ["true", "false"];
                  defaultValue = prop.defaultValue ? "true" : "false";
                  debugLog(`\u{1F50D} [DEBUG] BOOLEAN property "${displayName}": default=${defaultValue}`);
                  break;
                case "TEXT":
                  values = [String(prop.defaultValue || "Text content")];
                  defaultValue = String(prop.defaultValue || "Text content");
                  debugLog(`\u{1F50D} [DEBUG] TEXT property "${displayName}": value=${defaultValue}`);
                  break;
                case "INSTANCE_SWAP":
                  if (prop.preferredValues && Array.isArray(prop.preferredValues)) {
                    values = prop.preferredValues.map((v) => {
                      debugLog(`\u{1F50D} [DEBUG] INSTANCE_SWAP preferred value:`, v);
                      return v.key || v.name || "Component instance";
                    });
                  } else {
                    values = ["Component instance"];
                  }
                  defaultValue = values[0] || "Component instance";
                  debugLog(`\u{1F50D} [DEBUG] INSTANCE_SWAP property "${displayName}": values=${values}, default=${defaultValue}`);
                  break;
                default:
                  debugLog(`\u{1F50D} [DEBUG] Unknown property type "${prop.type}" for "${displayName}"`);
                  values = ["Property value"];
                  defaultValue = "Default";
              }
              actualProperties.push({
                name: displayName,
                values,
                default: defaultValue
              });
              debugLog(`\u{1F50D} [DEBUG] Added property:`, { name: displayName, values, default: defaultValue });
            }
          } else {
            debugLog("\u{1F50D} [DEBUG] componentPropertyDefinitions is not a valid object:", propertyDefinitions);
          }
        } else {
          debugLog("\u{1F50D} [DEBUG] componentPropertyDefinitions property does not exist on componentSet");
        }
      } catch (error) {
        console.error("\u{1F50D} [ERROR] Could not access componentPropertyDefinitions:", error);
        console.error("\u{1F50D} [ERROR] Error stack:", error instanceof Error ? error.stack : "No stack trace");
      }
      if (actualProperties.length === 0) {
        debugLog("\u{1F50D} [DEBUG] No properties found, trying variantGroupProperties fallback...");
        try {
          const variantProps = componentSet.variantGroupProperties;
          debugLog("\u{1F50D} [DEBUG] variantGroupProperties:", variantProps);
          if (variantProps) {
            const variantKeys = Object.keys(variantProps);
            debugLog("\u{1F50D} [DEBUG] Found variantGroupProperties with keys:", variantKeys);
            for (const propName in variantProps) {
              const prop = variantProps[propName];
              debugLog(`\u{1F50D} [DEBUG] Processing variant property "${propName}":`, prop);
              actualProperties.push({
                name: propName,
                values: prop.values,
                default: prop.values[0] || "default"
              });
            }
          } else {
            debugLog("\u{1F50D} [DEBUG] variantGroupProperties is null/undefined");
          }
        } catch (error) {
          console.warn("\u{1F50D} [WARN] Component set has errors, cannot access variantGroupProperties:", error);
        }
      }
      if (actualProperties.length === 0 && componentSet.children.length > 0) {
        debugLog("\u{1F50D} [DEBUG] Analyzing variant structure to infer properties...");
        const propertyPatterns = /* @__PURE__ */ new Map();
        const layerVisibilityPatterns = /* @__PURE__ */ new Map();
        componentSet.children.forEach((variant, index) => {
          if (variant.type === "COMPONENT") {
            const variantName = variant.name;
            debugLog(`\u{1F50D} [DEBUG] Analyzing variant ${index}: ${variantName}`);
            const pairs = variantName.split(",").map((s) => s.trim());
            pairs.forEach((pair) => {
              const [key, value] = pair.split("=").map((s) => s.trim());
              if (key && value) {
                if (!propertyPatterns.has(key)) {
                  propertyPatterns.set(key, /* @__PURE__ */ new Set());
                }
                propertyPatterns.get(key).add(value);
              }
            });
            const checkLayerVisibility = (node2, path = "") => {
              const fullPath = path ? `${path}/${node2.name}` : node2.name;
              if (!layerVisibilityPatterns.has(fullPath)) {
                layerVisibilityPatterns.set(fullPath, []);
              }
              layerVisibilityPatterns.get(fullPath).push(node2.visible);
              if ("children" in node2) {
                node2.children.forEach((child) => checkLayerVisibility(child, fullPath));
              }
            };
            checkLayerVisibility(variant);
          }
        });
        propertyPatterns.forEach((values, key) => {
          if (!actualProperties.find((p) => p.name === key)) {
            actualProperties.push({
              name: key,
              values: Array.from(values),
              default: Array.from(values)[0] || "default"
            });
          }
        });
        layerVisibilityPatterns.forEach((visibilityArray, layerPath) => {
          const hasTrue = visibilityArray.includes(true);
          const hasFalse = visibilityArray.includes(false);
          if (hasTrue && hasFalse) {
            const layerName = layerPath.split("/").pop() || "";
            const propertyName = layerName.replace(/\s*(layer|group|frame|icon|text)?\s*/gi, "").trim();
            if (propertyName && !actualProperties.find((p) => p.name === propertyName)) {
              actualProperties.push({
                name: propertyName,
                values: ["true", "false"],
                default: "false"
              });
              debugLog(`\u{1F50D} [DEBUG] Inferred boolean property from visibility: ${propertyName}`);
            }
          }
        });
        debugLog(`\u{1F50D} [DEBUG] Inferred ${actualProperties.length} properties from variant analysis`);
      }
      if (actualProperties.length === 0) {
        debugLog("\u{1F50D} [DEBUG] All Figma APIs failed, using comprehensive structural analysis...");
        const structuralProperties = extractPropertiesFromStructuralAnalysis(componentSet);
        debugLog("\u{1F50D} [DEBUG] Properties from structural analysis:", structuralProperties);
        actualProperties.push(...structuralProperties);
      }
    } else if (node.type === "COMPONENT") {
      const component = node;
      debugLog("\u{1F50D} [DEBUG] Processing COMPONENT node:", component.name);
      try {
        if ("componentPropertyDefinitions" in component) {
          const propertyDefinitions = component.componentPropertyDefinitions;
          debugLog("\u{1F50D} [DEBUG] Component componentPropertyDefinitions:", propertyDefinitions);
          if (propertyDefinitions && typeof propertyDefinitions === "object") {
            const propKeys = Object.keys(propertyDefinitions);
            debugLog("\u{1F50D} [DEBUG] Found componentPropertyDefinitions on component with keys:", propKeys);
            for (const propName in propertyDefinitions) {
              const prop = propertyDefinitions[propName];
              let displayName = propName;
              let values = [];
              let defaultValue = "";
              if (propName.includes("#")) {
                displayName = propName.split("#")[0];
              }
              switch (prop.type) {
                case "BOOLEAN":
                  values = ["true", "false"];
                  defaultValue = prop.defaultValue ? "true" : "false";
                  break;
                case "TEXT":
                  values = [String(prop.defaultValue || "Text content")];
                  defaultValue = String(prop.defaultValue || "Text content");
                  break;
                case "INSTANCE_SWAP":
                  if (prop.preferredValues && Array.isArray(prop.preferredValues)) {
                    values = prop.preferredValues.map((v) => v.key || v.name || "Component instance");
                  } else {
                    values = ["Component instance"];
                  }
                  defaultValue = values[0] || "Component instance";
                  break;
                default:
                  values = ["Property value"];
                  defaultValue = "Default";
              }
              actualProperties.push({
                name: displayName,
                values,
                default: defaultValue
              });
            }
          }
        } else {
          debugLog("\u{1F50D} [DEBUG] componentPropertyDefinitions does not exist on component");
        }
      } catch (error) {
        console.warn("\u{1F50D} [WARN] Could not access componentPropertyDefinitions on component:", error);
      }
      if (component.parent && component.parent.type === "COMPONENT_SET") {
        const componentSet = component.parent;
        debugLog("\u{1F50D} [DEBUG] Component is part of a component set, getting variant properties...");
        try {
          const variantProps = componentSet.variantGroupProperties;
          if (variantProps) {
            for (const propName in variantProps) {
              const prop = variantProps[propName];
              if (!actualProperties.find((p) => p.name === propName)) {
                actualProperties.push({
                  name: propName,
                  values: prop.values,
                  default: prop.values[0] || "default"
                });
              }
            }
          }
        } catch (error) {
          console.warn("\u{1F50D} [WARN] Component set has errors, cannot access variantGroupProperties:", error);
        }
      }
    } else if (node.type === "INSTANCE") {
      const instance = node;
      debugLog("\u{1F50D} [DEBUG] Processing INSTANCE node (fallback \u2014 Priority 1 may have been skipped)");
      if (actualProperties.length === 0) {
        try {
          const mainComponent = await instance.getMainComponentAsync();
          if (mainComponent) {
            if (mainComponent.parent && mainComponent.parent.type === "COMPONENT_SET") {
              const componentSet = mainComponent.parent;
              debugLog("\u{1F50D} [DEBUG] Instance fallback: extracting from parent component set:", componentSet.name);
              try {
                if ("componentPropertyDefinitions" in componentSet) {
                  const propertyDefinitions = componentSet.componentPropertyDefinitions;
                  if (propertyDefinitions && typeof propertyDefinitions === "object") {
                    for (const propName in propertyDefinitions) {
                      const prop = propertyDefinitions[propName];
                      let displayName = propName;
                      let values = [];
                      let defaultValue = "";
                      if (propName.includes("#")) {
                        displayName = propName.split("#")[0];
                      }
                      switch (prop.type) {
                        case "VARIANT":
                          values = prop.variantOptions || [];
                          defaultValue = String(prop.defaultValue) || values[0] || "default";
                          break;
                        case "BOOLEAN":
                          values = ["true", "false"];
                          defaultValue = prop.defaultValue ? "true" : "false";
                          break;
                        case "TEXT":
                          values = [String(prop.defaultValue || "Text content")];
                          defaultValue = String(prop.defaultValue || "Text content");
                          break;
                        case "INSTANCE_SWAP":
                          if (prop.preferredValues && Array.isArray(prop.preferredValues)) {
                            values = prop.preferredValues.map((v) => v.key || v.name || "Component instance");
                          } else {
                            values = ["Component instance"];
                          }
                          defaultValue = values[0] || "Component instance";
                          break;
                        default:
                          values = ["Property value"];
                          defaultValue = "Default";
                      }
                      actualProperties.push({ name: displayName, values, default: defaultValue });
                    }
                    debugLog(`\u{1F50D} [DEBUG] Instance fallback: extracted ${actualProperties.length} properties from component set`);
                  }
                }
              } catch (error) {
                console.warn("\u{1F50D} [WARN] Instance fallback: could not access componentPropertyDefinitions:", error);
              }
              if (actualProperties.length === 0) {
                try {
                  const variantProps = componentSet.variantGroupProperties;
                  if (variantProps) {
                    for (const propName in variantProps) {
                      const prop = variantProps[propName];
                      if (!actualProperties.find((p) => p.name === propName)) {
                        actualProperties.push({
                          name: propName,
                          values: prop.values,
                          default: prop.values[0] || "default"
                        });
                      }
                    }
                  }
                } catch (error) {
                  console.warn("\u{1F50D} [WARN] Instance fallback: could not access variantGroupProperties:", error);
                }
              }
            } else {
              debugLog("\u{1F50D} [DEBUG] Instance fallback: extracting from standalone main component");
              try {
                if ("componentPropertyDefinitions" in mainComponent) {
                  const propertyDefinitions = mainComponent.componentPropertyDefinitions;
                  if (propertyDefinitions && typeof propertyDefinitions === "object") {
                    for (const propName in propertyDefinitions) {
                      const prop = propertyDefinitions[propName];
                      let displayName = propName;
                      let values = [];
                      let defaultValue = "";
                      if (propName.includes("#")) {
                        displayName = propName.split("#")[0];
                      }
                      switch (prop.type) {
                        case "BOOLEAN":
                          values = ["true", "false"];
                          defaultValue = prop.defaultValue ? "true" : "false";
                          break;
                        case "TEXT":
                          values = [String(prop.defaultValue || "Text content")];
                          defaultValue = String(prop.defaultValue || "Text content");
                          break;
                        case "INSTANCE_SWAP":
                          if (prop.preferredValues && Array.isArray(prop.preferredValues)) {
                            values = prop.preferredValues.map((v) => v.key || v.name || "Component instance");
                          } else {
                            values = ["Component instance"];
                          }
                          defaultValue = values[0] || "Component instance";
                          break;
                        default:
                          values = ["Property value"];
                          defaultValue = "Default";
                      }
                      actualProperties.push({ name: displayName, values, default: defaultValue });
                    }
                    debugLog(`\u{1F50D} [DEBUG] Instance fallback: extracted ${actualProperties.length} properties from main component`);
                  }
                }
              } catch (error) {
                console.warn("\u{1F50D} [WARN] Instance fallback: could not access componentPropertyDefinitions on main component:", error);
              }
            }
          }
        } catch (error) {
          console.warn("\u{1F50D} [WARN] Instance fallback: could not get main component:", error);
        }
      }
    }
    const uniqueProperties = [];
    actualProperties.forEach((prop) => {
      if (!uniqueProperties.find((p) => p.name === prop.name)) {
        uniqueProperties.push(prop);
      }
    });
    debugLog(`\u{1F50D} [DEBUG] Final result: Extracted ${uniqueProperties.length} unique properties:`, uniqueProperties.map((p) => ({ name: p.name, valueCount: p.values.length, default: p.default })));
    return uniqueProperties;
  }
  function extractPropertiesFromStructuralAnalysis(componentSet) {
    const properties = [];
    debugLog("\u{1F50D} [STRUCTURAL] Starting comprehensive structural analysis of component set:", componentSet.name);
    const variantProperties = extractPropertiesFromVariantNames(componentSet);
    properties.push(...variantProperties);
    const allChildNames = /* @__PURE__ */ new Set();
    const textLayers = /* @__PURE__ */ new Set();
    const instanceLayers = /* @__PURE__ */ new Set();
    const booleanIndicators = /* @__PURE__ */ new Set();
    componentSet.children.forEach((variant) => {
      if (variant.type === "COMPONENT") {
        debugLog(`\u{1F50D} [STRUCTURAL] Analyzing variant: ${variant.name}`);
        const traverseNode = (node, depth = 0) => {
          const indent = "  ".repeat(depth);
          debugLog(`\u{1F50D} [STRUCTURAL] ${indent}Found child: ${node.name} (type: ${node.type})`);
          allChildNames.add(node.name);
          if (node.type === "TEXT") {
            textLayers.add(node.name);
          } else if (node.type === "INSTANCE") {
            instanceLayers.add(node.name);
          }
          if (node.visible === false || node.name.toLowerCase().includes("hidden")) {
            booleanIndicators.add(node.name);
          }
          if ("children" in node && node.children) {
            node.children.forEach((child) => traverseNode(child, depth + 1));
          }
        };
        traverseNode(variant);
      }
    });
    debugLog("\u{1F50D} [STRUCTURAL] Analysis results:");
    debugLog("\u{1F50D} [STRUCTURAL] - All child names:", Array.from(allChildNames));
    debugLog("\u{1F50D} [STRUCTURAL] - Text layers:", Array.from(textLayers));
    debugLog("\u{1F50D} [STRUCTURAL] - Instance layers:", Array.from(instanceLayers));
    debugLog("\u{1F50D} [STRUCTURAL] - Boolean indicators:", Array.from(booleanIndicators));
    textLayers.forEach((textLayerName) => {
      const cleanName = textLayerName.replace(/\s*(layer|text|label)?\s*/gi, "").trim();
      if (cleanName && !properties.find((p) => p.name.toLowerCase() === cleanName.toLowerCase())) {
        properties.push({
          name: cleanName,
          values: ["Text content"],
          default: "Label"
        });
        debugLog(`\u{1F50D} [STRUCTURAL] Added TEXT property: ${cleanName}`);
      }
    });
    instanceLayers.forEach((instanceLayerName) => {
      const cleanName = instanceLayerName.replace(/\s*(layer|instance)?\s*/gi, "").trim();
      if (cleanName && !properties.find((p) => p.name.toLowerCase() === cleanName.toLowerCase())) {
        properties.push({
          name: cleanName,
          values: ["Component instance"],
          default: "Default component"
        });
        debugLog(`\u{1F50D} [STRUCTURAL] Added INSTANCE_SWAP property: ${cleanName}`);
      }
    });
    const commonBooleanPatterns = [
      "icon before",
      "icon after",
      "slot before",
      "slot after",
      "before",
      "after",
      "prefix",
      "suffix",
      "leading",
      "trailing"
    ];
    commonBooleanPatterns.forEach((pattern) => {
      const foundLayer = Array.from(allChildNames).find(
        (name) => name.toLowerCase().includes(pattern.toLowerCase())
      );
      if (foundLayer && !properties.find((p) => p.name.toLowerCase().includes(pattern.toLowerCase()))) {
        const propertyName = pattern.split(" ").map(
          (word) => word.charAt(0).toUpperCase() + word.slice(1)
        ).join(" ");
        properties.push({
          name: propertyName,
          values: ["true", "false"],
          default: "false"
        });
        debugLog(`\u{1F50D} [STRUCTURAL] Added BOOLEAN property: ${propertyName}`);
      }
    });
    const componentName = componentSet.name.toLowerCase();
    if (componentName.includes("button") || componentName.includes("btn")) {
      const commonButtonProperties = [
        { name: "Slot Before", type: "BOOLEAN" },
        { name: "Text", type: "TEXT" },
        { name: "Icon Before", type: "INSTANCE_SWAP" },
        { name: "Icon After", type: "INSTANCE_SWAP" }
      ];
      commonButtonProperties.forEach(({ name, type }) => {
        if (!properties.find((p) => p.name.toLowerCase() === name.toLowerCase())) {
          let values, defaultValue;
          switch (type) {
            case "BOOLEAN":
              values = ["true", "false"];
              defaultValue = "false";
              break;
            case "TEXT":
              values = ["Text content"];
              defaultValue = "Label";
              break;
            case "INSTANCE_SWAP":
              values = ["Component instance"];
              defaultValue = "Default icon";
              break;
            default:
              values = ["Property value"];
              defaultValue = "Default";
          }
          properties.push({
            name,
            values,
            default: defaultValue
          });
          debugLog(`\u{1F50D} [STRUCTURAL] Added common ${type} property: ${name}`);
        }
      });
    }
    debugLog(`\u{1F50D} [STRUCTURAL] Final structural analysis result: ${properties.length} properties found`);
    return properties;
  }
  var stateKey = (state) => {
    var _a;
    return (_a = canonicalState(state)) != null ? _a : state.trim().toLowerCase();
  };
  async function extractActualComponentStates(node) {
    const actualStates = [];
    if (node.type === "COMPONENT_SET") {
      const componentSet = node;
      let variantProps;
      try {
        variantProps = componentSet.variantGroupProperties;
      } catch (error) {
        console.warn("Component set has errors, cannot access variantGroupProperties:", error);
        variantProps = void 0;
      }
      let hasStateProperty = false;
      if (variantProps) {
        for (const propName in variantProps) {
          const lowerPropName = propName.toLowerCase();
          if (lowerPropName === "state" || lowerPropName === "states" || lowerPropName === "status") {
            hasStateProperty = true;
            actualStates.push(...variantProps[propName].values);
          }
        }
      }
      if (!hasStateProperty) {
        componentSet.children.forEach((variant) => {
          variant.name.split(/[,=/\s]+/).forEach((word) => {
            const w = word.trim();
            if (!w || !canonicalState(w) && w.toLowerCase() !== "default") return;
            if (!actualStates.some((existing) => stateKey(existing) === stateKey(w))) actualStates.push(w);
          });
        });
      }
    } else if (node.type === "COMPONENT") {
      const component = node;
      if (component.parent && component.parent.type === "COMPONENT_SET") {
        return await extractActualComponentStates(component.parent);
      }
    } else if (node.type === "INSTANCE") {
      const instance = node;
      const mainComponent = await instance.getMainComponentAsync();
      if (mainComponent) {
        return await extractActualComponentStates(mainComponent);
      }
    }
    const uniqueStates = [];
    actualStates.forEach((state) => {
      if (state && typeof state === "string" && state.trim() !== "") {
        const existingState = uniqueStates.find((existing) => stateKey(existing) === stateKey(state));
        if (!existingState) {
          uniqueStates.push(state.trim());
        }
      }
    });
    return uniqueStates;
  }
  var ANALYSIS_TOTAL_STEPS = 4;
  function reportAnalysisProgress(step, label) {
    sendMessageToUI("analysis-progress", { step, total: ANALYSIS_TOTAL_STEPS, label });
  }
  var ANALYSIS_MAX_TOKENS = 16e3;
  async function runAIExtraction(providerId, apiKey, prompt, model) {
    var _a;
    let response;
    try {
      response = await callProvider(providerId, apiKey, { prompt, model, maxTokens: ANALYSIS_MAX_TOKENS, temperature: 0 });
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      console.warn("AI analysis failed:", message);
      return { data: {}, error: `the AI request failed (${message})` };
    }
    const cutOff = ((_a = response.metadata) == null ? void 0 : _a.stopReason) === "max_tokens";
    const parsed = extractJSONFromResponse(response.content);
    if (!parsed || parsed._partial) {
      const data = parsed && typeof parsed.description === "string" ? { description: parsed.description } : {};
      return { data, error: cutOff ? "the AI response was cut off at the token limit" : "the AI response could not be read as JSON" };
    }
    if (cutOff) return { data: parsed, error: "the AI response was cut off at the token limit" };
    if (!parsed.platformGuidelines) return { data: parsed, error: "the AI response had no platform opinions" };
    return { data: parsed };
  }
  async function processEnhancedAnalysis(context, apiKey, model, options = {}, providerId = "anthropic") {
    debugLog("\u{1F3AF} Starting enhanced component analysis...");
    const aiEnabled = options.aiEnabled !== false && !!apiKey;
    const selectedNode = figma.currentPage.selection[0];
    const node = options.node || selectedNode;
    if (!node) {
      throw new Error("No node selected");
    }
    reportAnalysisProgress(1, "Extracting component data from Figma");
    const actualProperties = await extractActualComponentProperties(node, selectedNode);
    const actualStates = await extractActualComponentStates(node);
    const tokens2 = await extractDesignTokensFromNode(node);
    let componentDescription = "";
    if (node.type === "COMPONENT" || node.type === "COMPONENT_SET") {
      componentDescription = node.description || "";
    } else if (node.type === "INSTANCE") {
      const instance = node;
      const mainComponent = await instance.getMainComponentAsync();
      if (mainComponent) {
        componentDescription = mainComponent.description || "";
      }
    }
    context.existingDescription = componentDescription;
    debugLog(`\u{1F4CA} [ANALYSIS] Extracted from Figma API:`);
    debugLog(`  Properties: ${actualProperties.length}`);
    debugLog(`  States: ${actualStates.length}`);
    debugLog(`  Tokens: ${Object.keys(tokens2).length} categories`);
    debugLog(`  Description: ${componentDescription ? "Present" : "Missing"}`);
    const allTokensForHash = [
      ...tokens2.colors,
      ...tokens2.spacing,
      ...tokens2.typography,
      ...tokens2.effects,
      ...tokens2.borders
    ];
    const componentHash = consistencyEngine.generateComponentHash(context, allTokensForHash) + (aiEnabled ? "" : ":local");
    if (!options.bypassCache) {
      const cached = consistencyEngine.getCachedAnalysis(componentHash);
      if (cached) {
        console.log("\u2705 Returning cached analysis (component unchanged)");
        return __spreadProps(__spreadValues({}, cached.result), { fromCache: true });
      }
    }
    const mcpServerUrl = options.mcpServerUrl || "https://design-systems-mcp.southleft-llc.workers.dev/mcp";
    const useMCP = options.useMCP !== false && options.enableMCPEnhancement !== false && !!mcpServerUrl;
    let analysisResult;
    let aiNote = aiEnabled ? void 0 : "no API key saved";
    if (!aiEnabled) {
      debugLog("\u{1F4CA} Running local-only analysis (no API key configured)...");
      reportAnalysisProgress(2, "Running local checks");
      const mcpEnhancements = useMCP ? await getMCPBestPractices(context, mcpServerUrl, {}) : null;
      reportAnalysisProgress(3, "Applying design-system guidance");
      analysisResult = mergClaudeAndMCPResults({}, mcpEnhancements, {
        node,
        context,
        actualProperties,
        actualStates,
        tokens: tokens2,
        componentDescription
      });
    } else if (useMCP) {
      debugLog(`\u{1F504} Using hybrid LLM + MCP approach (${providerId})...`);
      reportAnalysisProgress(2, "Analyzing with AI");
      const llmPrompt = createFigmaDataExtractionPrompt(context, actualProperties, actualStates, tokens2, componentDescription);
      const [ai, mcpEnhancements] = await Promise.all([
        runAIExtraction(providerId, apiKey, llmPrompt, model),
        getMCPBestPractices(context, mcpServerUrl, {})
      ]);
      const llmData = ai.data;
      aiNote = ai.error;
      if (mcpEnhancements == null ? void 0 : mcpEnhancements.success) {
        debugLog("\u2705 MCP enhancements received");
      } else {
        console.warn("\u26A0\uFE0F MCP enhancement unavailable, continuing with LLM data only");
      }
      reportAnalysisProgress(3, "Applying design-system guidance");
      analysisResult = mergClaudeAndMCPResults(llmData, mcpEnhancements, {
        node,
        context,
        actualProperties,
        actualStates,
        tokens: tokens2,
        componentDescription
      });
    } else {
      debugLog(`\u{1F4DD} Using ${providerId}-only analysis...`);
      reportAnalysisProgress(2, "Analyzing with AI");
      const prompt = createEnhancedMetadataPrompt(context, tokens2);
      const ai = await runAIExtraction(providerId, apiKey, prompt, model);
      analysisResult = ai.data;
      aiNote = ai.error;
    }
    reportAnalysisProgress(4, "Building audit results");
    const filteredData = filterDevelopmentRecommendations(analysisResult);
    const result = await processAnalysisResult(filteredData, context, __spreadProps(__spreadValues({}, options), { aiEnabled }), {
      actualProperties,
      actualStates,
      tokens: tokens2,
      componentDescription
    });
    result.aiEnabled = aiEnabled;
    if (aiNote) result.aiNote = aiNote;
    consistencyEngine.cacheAnalysis(componentHash, result);
    return result;
  }
  function serializeHierarchy(hierarchy, maxDepth = 4, maxChildrenPerNode = 12) {
    const lines = [];
    const countNodes = (nodes) => {
      let count = 0;
      for (const n of nodes) {
        count += 1 + (n.children ? countNodes(n.children) : 0);
      }
      return count;
    };
    const walk = (nodes, depth) => {
      const indent = "  ".repeat(depth);
      for (const n of nodes.slice(0, maxChildrenPerNode)) {
        lines.push(`${indent}${n.type} "${n.name}"`);
        if (n.children && n.children.length > 0) {
          if (depth + 1 < maxDepth) {
            walk(n.children, depth + 1);
          } else {
            lines.push(`${indent}  \u2026 ${countNodes(n.children)} nested layers omitted`);
          }
        }
      }
      if (nodes.length > maxChildrenPerNode) {
        lines.push(`${indent}\u2026 ${nodes.length - maxChildrenPerNode} more siblings omitted`);
      }
    };
    walk(hierarchy, 0);
    return lines.join("\n");
  }
  function createFigmaDataExtractionPrompt(context, actualProperties, actualStates, tokens2, componentDescription) {
    var _a;
    const componentFamily = ((_a = context.additionalContext) == null ? void 0 : _a.componentFamily) || "generic";
    const nestedInstances = extractInstanceNames(context.hierarchy);
    return WRITING_STYLE + `Analyze this Figma component and extract its structure and patterns.

**Component Details:**
- Name: ${context.name}
- Type: ${context.type}
- Family: ${componentFamily}
- Existing Figma Description: ${componentDescription || "None set"}
- Nested Component Instances: ${nestedInstances.length > 0 ? nestedInstances.join(", ") : "None detected"}

**Actual Figma Properties (${actualProperties.length} total):**
${actualProperties.slice(0, 10).map((p) => `- ${p.name}: ${p.values.join(", ")} (default: ${p.default})`).join("\n")}
${actualProperties.length > 10 ? `... and ${actualProperties.length - 10} more properties` : ""}

**Detected States:** ${actualStates.join(", ")}

**Token Analysis:**
- Total token opportunities: ${tokens2.summary.totalTokens}
- Actual tokens used: ${tokens2.summary.actualTokens}
- Hard-coded values: ${tokens2.summary.hardCodedValues}
- AI suggestions: ${tokens2.summary.aiSuggestions}

${realTokenPromptSection(tokens2)}

**Component Structure:**
${serializeHierarchy(context.hierarchy)}

**TASK:** Analyze this Figma component and provide:
1. Component name and description based on actual structure
2. All properties with their actual values from Figma
3. All states detected in the component
4. Token usage analysis
5. Structural patterns and variants
6. Recommended properties this component SHOULD have but currently LACKS

Return JSON in this exact format. Set "component" to the Figma node name exactly as given (${context.name}). Do not add the node type, variant counts or a description to it.
{
  "component": "${context.name}",
  "description": "Start with a brief 1-2 sentence summary of what this component is and its key variants/capabilities. Then provide structured sections: PURPOSE: What this component is and its primary function. BEHAVIOUR: Interactive behavior patterns (skip if not interactive). COMPOSITION: List all nested/child component instances used \u2014 note that AI code generators should check the development codebase for these sub-components before creating new ones. USAGE: When and how to use this component vs alternatives. CODE GENERATION NOTES: Implementation considerations including leveraging existing sub-components and interaction details not visible from design specs alone. ${DESCRIPTION_RULE}",
  "props": [
    {
      "name": "property name from Figma",
      "type": "type",
      "description": "what this property controls",
      "values": ["actual", "values", "from", "figma"],
      "default": "default value"
    }
  ],
  "states": ["actual", "states", "detected"],
  "variants": {
    "property": ["values"]
  },
  "tokens": {
    "colors": ["names from the real colors list only"],
    "spacing": ["names from the real spacing list only"],
    "typography": ["names from the real typography list only"],
    "effects": ["names from the real effects list only"],
    "borders": ["names from the real borders list only"]
  },
  "structure": {
    "layers": ${context.hierarchy.length},
    "hasSlots": ${context.detectedSlots.length > 0},
    "complexity": "low|medium|high"
  },
  "recommendedProperties": [
    {
      "name": "Figma property name to add",
      "type": "VARIANT|BOOLEAN|TEXT|INSTANCE_SWAP",
      "description": "Why this property improves the component",
      "examples": ["specific example values"]
    }
  ]
}

For "recommendedProperties": Compare the EXISTING properties listed above against design system best practices (Material Design, Carbon, Ant Design, Polaris, etc.). Only recommend Figma component properties that do NOT already exist. Use Figma property types (VARIANT, BOOLEAN, TEXT, INSTANCE_SWAP). If the component already has comprehensive properties, return an empty array.

Focus ONLY on what's actually in the Figma component for existing data. Recommendations should draw from your knowledge of design system best practices.${platformPromptSection()}`;
  }
  async function getMCPBestPractices(context, mcpServerUrl, claudeData) {
    var _a, _b;
    const componentFamily = ((_a = context.additionalContext) == null ? void 0 : _a.componentFamily) || ((_b = claudeData.component) == null ? void 0 : _b.toLowerCase()) || "generic";
    try {
      const [bestPractices, tokenGuidance, scoringCriteria] = await Promise.all([
        // Component best practices (small query)
        queryMCPWithTimeout(mcpServerUrl, "search_design_knowledge", {
          query: `${componentFamily} component essential properties states variants`,
          category: "components",
          limit: 2
        }, 3e3),
        // Token recommendations (small query)
        queryMCPWithTimeout(mcpServerUrl, "search_design_knowledge", {
          query: `design tokens ${componentFamily} semantic naming`,
          category: "tokens",
          limit: 2
        }, 3e3),
        // Scoring criteria (small query)
        queryMCPWithTimeout(mcpServerUrl, "search_chunks", {
          query: `component assessment scoring criteria ${componentFamily}`,
          limit: 1
        }, 3e3)
      ]);
      return {
        bestPractices: (bestPractices == null ? void 0 : bestPractices.entries) || [],
        tokenGuidance: (tokenGuidance == null ? void 0 : tokenGuidance.entries) || [],
        scoringCriteria: (scoringCriteria == null ? void 0 : scoringCriteria.chunks) || [],
        success: true
      };
    } catch (error) {
      console.warn("\u26A0\uFE0F MCP queries failed:", error);
      return {
        bestPractices: [],
        tokenGuidance: [],
        scoringCriteria: [],
        success: false,
        error: error instanceof Error ? error.message : "Unknown error"
      };
    }
  }
  async function queryMCPWithTimeout(serverUrl, toolName, arguments_, timeoutMs = 5e3) {
    var _a, _b;
    const controller = new AbortController();
    const timeoutId = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const payload = {
        jsonrpc: "2.0",
        id: Math.floor(Math.random() * 1e3) + 100,
        method: "tools/call",
        params: {
          name: `mcp_design-systems_${toolName}`,
          arguments: arguments_
        }
      };
      const response = await fetch(serverUrl, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload),
        signal: controller.signal
      });
      clearTimeout(timeoutId);
      if (!response.ok) {
        throw new Error(`MCP ${toolName} failed: ${response.status}`);
      }
      const result = await response.json();
      return ((_b = (_a = result.result) == null ? void 0 : _a.content) == null ? void 0 : _b[0]) || {};
    } catch (error) {
      clearTimeout(timeoutId);
      if (error instanceof Error && error.name === "AbortError") {
        throw new Error(`MCP ${toolName} timeout after ${timeoutMs}ms`);
      }
      throw error;
    }
  }
  function mergClaudeAndMCPResults(claudeData, mcpEnhancements, fallbackData) {
    var _a;
    const merged = __spreadValues({}, claudeData);
    merged.propertyCheatSheet = generatePropertyCheatSheet(
      fallbackData.actualProperties,
      claudeData.component || fallbackData.context.name
    );
    merged.audit = {
      designIssues: [],
      tokenOpportunities: [],
      structureIssues: []
    };
    if (!fallbackData.componentDescription || fallbackData.componentDescription.trim().length === 0) {
      merged.audit.structureIssues.push("Component lacks description - Add a description in component properties to help MCP and AI understand the component's purpose and usage");
    }
    if (mcpEnhancements == null ? void 0 : mcpEnhancements.success) {
      merged.mcpReadiness = generateMCPReadinessFromBestPractices(
        mcpEnhancements,
        claudeData,
        fallbackData
      );
    } else {
      merged.mcpReadiness = generateFallbackMCPReadiness(fallbackData);
    }
    merged.component = merged.component || fallbackData.context.name;
    merged.description = merged.description || `${((_a = fallbackData.context.additionalContext) == null ? void 0 : _a.componentFamily) || "Component"} with ${fallbackData.actualProperties.length} properties`;
    merged.props = merged.props || [];
    merged.states = merged.states || fallbackData.actualStates;
    merged.recommendedProperties = claudeData.recommendedProperties || [];
    return merged;
  }
  function generateMCPReadinessFromBestPractices(mcpEnhancements, claudeData, fallbackData) {
    var _a, _b;
    const strengths = [];
    const gaps = [];
    const recommendations = [];
    if (((_a = mcpEnhancements.bestPractices) == null ? void 0 : _a.length) > 0) {
      mcpEnhancements.bestPractices.forEach((entry) => {
        var _a2, _b2;
        if (((_a2 = entry.title) == null ? void 0 : _a2.includes("best practice")) || ((_b2 = entry.title) == null ? void 0 : _b2.includes("pattern"))) {
          recommendations.push(`Follow ${entry.title}`);
        }
      });
    }
    const hasAllStates = fallbackData.actualStates.length >= 3;
    const hasSemanticTokens = fallbackData.tokens.summary && fallbackData.tokens.summary.actualTokens > fallbackData.tokens.summary.hardCodedValues;
    const hasGoodStructure = ((_b = claudeData.structure) == null ? void 0 : _b.complexity) !== "high";
    if (hasAllStates) strengths.push("Component has comprehensive states");
    else gaps.push("Missing interactive states");
    if (hasSemanticTokens) strengths.push("Good token usage");
    else gaps.push("Improve token adoption");
    if (hasGoodStructure) strengths.push("Well-structured component");
    else gaps.push("Complex structure may need simplification");
    const score = Math.round(
      (hasAllStates ? 35 : 15) + (hasSemanticTokens ? 35 : 15) + (hasGoodStructure ? 30 : 20)
    );
    return {
      score,
      strengths,
      gaps,
      recommendations: recommendations.slice(0, 3)
      // Limit recommendations
    };
  }
  function generatePropertyCheatSheet(properties, _componentName) {
    const cheatSheet = [];
    const sizeProps = properties.filter(
      (p) => p.name.toLowerCase().includes("size") || p.values.some((v) => ["small", "medium", "large"].includes(v.toLowerCase()))
    );
    const variantProps = properties.filter(
      (p) => p.name.toLowerCase().includes("variant") || p.name.toLowerCase().includes("type")
    );
    const stateProps = properties.filter(
      (p) => p.name.toLowerCase().includes("state") || p.values.some((v) => ["hover", "active", "disabled"].includes(v.toLowerCase()))
    );
    if (sizeProps.length > 0) {
      cheatSheet.push(`\u{1F4CF} Sizes: ${sizeProps.map((p) => p.values.join("/")).join(", ")}`);
    }
    if (variantProps.length > 0) {
      cheatSheet.push(`\u{1F3A8} Variants: ${variantProps.map((p) => `${p.name}(${p.values.length})`).join(", ")}`);
    }
    if (stateProps.length > 0) {
      cheatSheet.push(`\u{1F504} States: ${stateProps.map((p) => p.values.join("/")).join(", ")}`);
    }
    const covered = new Set([...sizeProps, ...variantProps, ...stateProps].map((p) => p.name));
    const remaining = properties.filter((p) => !covered.has(p.name)).slice(0, 3).map((p) => `${p.name}: ${p.values.slice(0, 3).join("/")}`);
    if (remaining.length > 0) {
      cheatSheet.push(`\u2699\uFE0F Other: ${remaining.join(", ")}`);
    }
    return cheatSheet.slice(0, 5);
  }
  async function enrichTokensWithMatches(tokens2) {
    var _a, _b;
    const categories = ["colors", "spacing", "typography", "effects", "borders"];
    for (const category of categories) {
      for (const token of tokens2[category]) {
        if (token.source !== "hard-coded" || !((_a = token.context) == null ? void 0 : _a.nodeId) || !((_b = token.context) == null ? void 0 : _b.property)) continue;
        try {
          const isColorProperty = /^(fills|strokes)(\[\d+\])?$/.test(token.context.property);
          if (isColorProperty) {
            const matches = await findMatchingColorVariable(token.value || "", 0.1, colorFieldFromPropertyPath(token.context.property));
            token.context.hasMatchingToken = matches.length > 0;
          } else {
            const pixelValue = parseFloat(token.value || "0");
            if (!isNaN(pixelValue)) {
              const matches = await findBestMatchingVariable(pixelValue, token.context.property, 2);
              token.context.hasMatchingToken = matches.length > 0;
            } else {
              token.context.hasMatchingToken = false;
            }
          }
        } catch (e) {
          token.context.hasMatchingToken = false;
        }
      }
    }
  }
  async function processAnalysisResult(filteredData, context, options, preExtracted) {
    var _a, _b, _c, _d, _e;
    try {
      debugLog("\u{1F504} Processing analysis result...");
      const aiEnabled = options.aiEnabled !== false;
      let node = options.node || null;
      if (!node) {
        const selection = figma.currentPage.selection;
        if (selection.length > 0) {
          node = selection[0];
        } else {
          throw new Error("No component selected");
        }
      }
      const actualProperties = (_a = preExtracted == null ? void 0 : preExtracted.actualProperties) != null ? _a : await extractActualComponentProperties(node, node);
      const actualStates = (_b = preExtracted == null ? void 0 : preExtracted.actualStates) != null ? _b : await extractActualComponentStates(node);
      let componentDescription = (_c = preExtracted == null ? void 0 : preExtracted.componentDescription) != null ? _c : "";
      if ((preExtracted == null ? void 0 : preExtracted.componentDescription) === void 0) {
        if (node.type === "COMPONENT" || node.type === "COMPONENT_SET") {
          componentDescription = node.description || "";
        } else if (node.type === "INSTANCE") {
          const instance = node;
          const mainComponent = await instance.getMainComponentAsync();
          if (mainComponent) {
            componentDescription = mainComponent.description || "";
          }
        }
      }
      let tokens2 = {
        colors: [],
        spacing: [],
        typography: [],
        effects: [],
        borders: [],
        summary: {
          totalTokens: 0,
          actualTokens: 0,
          hardCodedValues: 0,
          aiSuggestions: 0,
          byCategory: {}
        }
      };
      if (options.includeTokenAnalysis !== false) {
        tokens2 = (_d = preExtracted == null ? void 0 : preExtracted.tokens) != null ? _d : await extractDesignTokensFromNode(node);
        await enrichTokensWithMatches(tokens2);
      }
      const propertyDefs = await figmaPropertyDefinitions(node);
      const figmaVariants = variantsFromDefinitions(propertyDefs);
      const metadata = {
        // Always the Figma node name as-is; the AI used to add suffixes like " — Figma component set (20 variants)"
        component: context.name || filteredData.component || "Component",
        description: filteredData.description || `A ${context.type} component with ${actualProperties.length} properties`,
        // Real Figma type and default; AI only adds descriptions
        props: buildMetadataProps(actualProperties, propertyDefs, filteredData.props),
        // Use actual states from Figma if Claude didn't provide them
        states: filteredData.states && filteredData.states.length > 0 ? filteredData.states.map((s) => typeof s === "string" ? s : s.name) : actualStates.length > 0 ? actualStates : ["default"],
        // Variant groups from the component set; AI variants only when Figma has none
        variants: Object.keys(figmaVariants).length ? figmaVariants : filteredData.variants || {},
        slots: filteredData.slots || [],
        // Real token names found by token-analyzer, all five types; the AI's list is not used
        tokens: realTokenNames(tokens2),
        // No filler: empty when the AI gave no usage, and exports skip the line
        usage: filteredData.usage || "",
        accessibility: filteredData.accessibility || (aiEnabled ? {
          keyboardNavigation: "Standard keyboard navigation support",
          screenReader: "Screen reader accessible"
        } : {}),
        audit: filteredData.audit || {
          accessibilityIssues: [],
          namingIssues: [],
          consistencyIssues: [],
          tokenOpportunities: []
        },
        // Ensure propertyCheatSheet exists
        propertyCheatSheet: filteredData.propertyCheatSheet || actualProperties.map((p) => ({
          name: p.name,
          values: p.values,
          default: p.default,
          description: `Property for ${p.name} configuration`
        })),
        // Ensure mcpReadiness exists
        mcpReadiness: filteredData.mcpReadiness || generateFallbackMCPReadiness({
          node,
          context,
          actualProperties,
          actualStates,
          tokens: tokens2,
          componentDescription
        })
      };
      debugLog("\u{1F4E4} Sending to UI - metadata.props:", (_e = metadata.props) == null ? void 0 : _e.length);
      debugLog("\u{1F4E4} Sending to UI - metadata.states:", metadata.states);
      debugLog("\u{1F4E4} Sending to UI - metadata.mcpReadiness:", metadata.mcpReadiness);
      const audit = await createAuditResults(filteredData, context, node, actualProperties, actualStates, tokens2, componentDescription, aiEnabled);
      const recommendations = (filteredData.recommendedProperties || []).map((rec) => ({
        name: rec.name || "",
        type: rec.type || "VARIANT",
        description: rec.description || "",
        examples: rec.examples || []
      })).filter((rec) => rec.name);
      debugLog(`\u{1F4A1} AI-generated property recommendations: ${recommendations.length}`);
      const namingIssues = analyzeNamingIssues(node, 5);
      debugLog(`\u{1F4DB} Found ${namingIssues.length} naming issues`);
      debugLog("\u2705 Analysis result processed successfully");
      return {
        metadata,
        tokens: tokens2,
        audit,
        properties: actualProperties,
        recommendations,
        namingIssues,
        existingDescription: componentDescription
      };
    } catch (error) {
      console.error("Error processing analysis result:", error);
      throw error;
    }
  }
  async function createAuditResults(_filteredData, _context, node, actualProperties, actualStates, _tokens, componentDescription, aiEnabled = false) {
    var _a;
    let parentHasDescription = false;
    let parentDescription = "";
    if (node.type === "COMPONENT" && ((_a = node.parent) == null ? void 0 : _a.type) === "COMPONENT_SET") {
      const parentSet = node.parent;
      parentDescription = parentSet.description || "";
      parentHasDescription = parentDescription.trim().length > 0;
    } else if (node.type === "COMPONENT_SET") {
      parentHasDescription = !!(componentDescription && componentDescription.trim().length > 0);
    }
    const hasDescription = !!(componentDescription && componentDescription.trim().length > 0);
    let descriptionStatus = hasDescription ? "pass" : "warning";
    let descriptionSuggestion = "";
    if (hasDescription) {
      descriptionSuggestion = "Component has description for MCP/AI context";
    } else if (parentHasDescription) {
      descriptionStatus = "pass";
      descriptionSuggestion = "Component set has a description. Consider adding a variant-specific description for richer context.";
    } else {
      descriptionSuggestion = "Add a component description to help MCP and AI understand the component purpose and usage";
    }
    const componentReadiness = [
      {
        check: "Property configuration",
        status: actualProperties.length > 0 ? "pass" : "warning",
        suggestion: actualProperties.length > 0 ? "Component has configurable properties" : "Consider adding properties for component customization"
      },
      {
        check: "Component description",
        status: descriptionStatus,
        suggestion: descriptionSuggestion
      }
    ];
    const accessibility = runAccessibilityChecks(node, actualStates);
    const detachedInstances = detectDetachedInstances(node);
    let platformGuidelines;
    try {
      platformGuidelines = await runPlatformGuidelines(node, actualStates, figmaPlatformDeps);
      if (platformGuidelines && aiEnabled) {
        const ai = parsePlatformAI(_filteredData == null ? void 0 : _filteredData.platformGuidelines);
        platformGuidelines = __spreadValues({
          hig: mergeAI(platformGuidelines.hig, ai.hig),
          m3: mergeAI(platformGuidelines.m3, ai.m3)
        }, platformGuidelines.web ? { web: mergeAI(platformGuidelines.web, ai.web) } : {});
      }
    } catch (error) {
      debugLog("Platform guideline checks failed:", error);
    }
    let interactiveItems;
    try {
      interactiveItems = await collectInteractiveItems(node, actualStates);
    } catch (error) {
      debugLog("Interactive item scan failed:", error);
    }
    return {
      states: actualStates.map((state) => ({
        name: state,
        found: true
      })),
      componentReadiness,
      accessibility,
      detachedInstances,
      platformGuidelines,
      interactiveItems
    };
  }
  var MAX_INTERACTIVE_ITEMS = 15;
  async function collectInteractiveItems(node, rootStates) {
    var _a, _b, _c;
    const items = [];
    const rootName = node.type === "COMPONENT" && ((_a = node.parent) == null ? void 0 : _a.type) === "COMPONENT_SET" ? node.parent.name : node.name;
    const rootKind = (_b = classifyInteractive(rootName)) != null ? _b : isInteractiveComponent(node, rootStates) ? "generic" : null;
    if (rootKind) items.push(__spreadProps(__spreadValues({}, auditInteractiveItem({ nodeId: node.id, name: rootName, kind: rootKind, states: rootStates })), { isRoot: true }));
    const seen = /* @__PURE__ */ new Set();
    const instances = [];
    const walk = (n) => {
      if (instances.length >= 60 || "visible" in n && n.visible === false) return;
      if (n !== node && n.type === "INSTANCE") {
        instances.push(n);
        return;
      }
      if ("children" in n) for (const c of n.children) walk(c);
    };
    walk(node);
    for (const inst of instances) {
      if (items.length >= MAX_INTERACTIVE_ITEMS) break;
      const main = await inst.getMainComponentAsync();
      const owner = main && main.parent && main.parent.type === "COMPONENT_SET" ? main.parent : main;
      const name = owner ? owner.name : inst.name;
      const kind = (_c = classifyInteractive(name)) != null ? _c : classifyInteractive(inst.name);
      if (!kind) continue;
      const key = owner ? owner.id : inst.id;
      if (seen.has(key)) continue;
      seen.add(key);
      const states = await extractActualComponentStates(inst);
      items.push(__spreadProps(__spreadValues({}, auditInteractiveItem({ nodeId: inst.id, name, kind, states })), { isRoot: false }));
    }
    return items;
  }
  var INTERACTIVE_KEYWORDS = [
    "button",
    "btn",
    "link",
    "anchor",
    "checkbox",
    "check-box",
    "radio",
    "toggle",
    "switch",
    "tab",
    "chip",
    "tag",
    "input",
    "select",
    "dropdown",
    "menu-item",
    "menuitem",
    "slider",
    "stepper",
    "icon-button",
    "fab",
    "action"
  ];
  function isInteractiveComponent(node, states) {
    const nameLower = node.name.toLowerCase();
    if (INTERACTIVE_KEYWORDS.some((kw) => nameLower.includes(kw))) return true;
    const interactiveStates = ["hover", "pressed", "focus", "focused", "active", "disabled"];
    if (states.some((s) => interactiveStates.includes(s.toLowerCase()))) return true;
    return false;
  }
  function getLuminance(r, g, b) {
    const [rs, gs, bs] = [r, g, b].map((c) => {
      return c <= 0.03928 ? c / 12.92 : Math.pow((c + 0.055) / 1.055, 2.4);
    });
    return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
  }
  function getContrastRatio(l1, l2) {
    const lighter = Math.max(l1, l2);
    const darker = Math.min(l1, l2);
    return (lighter + 0.05) / (darker + 0.05);
  }
  function findBackground(node) {
    let current = node.parent;
    while (current && "type" in current && current.type !== "COMPONENT_SET") {
      const fills = "fills" in current ? current.fills : null;
      if (Array.isArray(fills)) {
        const visible = fills.filter((f) => f && f.visible !== false);
        const top = visible[visible.length - 1];
        if (top) {
          if (top.type === "SOLID") {
            return top.color ? { color: top.color } : { reason: "background colour value is not available" };
          }
          if (top.type === "IMAGE" || top.type === "VIDEO") return { reason: "background is an image" };
          if (String(top.type).startsWith("GRADIENT")) return { reason: "background is a gradient" };
          return { reason: `background fill type ${top.type} can't be measured` };
        }
      }
      current = current.parent;
    }
    return { reason: "no solid fill behind the text" };
  }
  function runAccessibilityChecks(node, states) {
    const checks = [];
    const interactive = isInteractiveComponent(node, states);
    if (interactive) {
      let target = node;
      if (node.type === "COMPONENT_SET") {
        for (const variant of node.children) {
          if (Math.min(variant.width, variant.height) < Math.min(target.width, target.height)) {
            target = variant;
          }
        }
      }
      const width = "width" in target ? target.width : 0;
      const height = "height" in target ? target.height : 0;
      const minDim = Math.min(width, height);
      const where = target !== node ? ` (smallest variant: "${target.name}")` : "";
      if (minDim >= 44) {
        checks.push({
          check: "Touch target size",
          status: "pass",
          suggestion: `Target size ${Math.round(width)}\xD7${Math.round(height)}px meets recommended 44px minimum${where}`
        });
      } else if (minDim >= 24) {
        checks.push({
          check: "Touch target size",
          status: "warning",
          suggestion: `Target size ${Math.round(width)}\xD7${Math.round(height)}px meets WCAG minimum (24px) but is below recommended 44px${where}`
        });
      } else {
        checks.push({
          check: "Touch target size",
          status: "fail",
          suggestion: `Target size ${Math.round(width)}\xD7${Math.round(height)}px is below WCAG 2.5.8 minimum of 24\xD724px${where}`
        });
      }
    }
    if (interactive) {
      const hasFocus = states.some((s) => {
        const lower = s.toLowerCase();
        return lower === "focus" || lower === "focused" || lower.includes("focus");
      });
      checks.push({
        check: "Focus state",
        status: hasFocus ? "pass" : "warning",
        suggestion: hasFocus ? "Component has a focus state for keyboard navigation" : "Add a visible focus state to support keyboard navigation (WCAG 2.4.7)"
      });
    }
    if ("findAll" in node) {
      const containerNode = node;
      const textNodes = containerNode.findAll((n) => n.type === "TEXT");
      if (textNodes.length > 0) {
        let smallestSize = Infinity;
        let hasSmallText = false;
        for (const text of textNodes) {
          const size = typeof text.fontSize === "number" ? text.fontSize : 0;
          if (size > 0 && size < smallestSize) smallestSize = size;
          if (size > 0 && size < 12) hasSmallText = true;
        }
        if (hasSmallText) {
          checks.push({
            check: "Minimum font size",
            status: "warning",
            suggestion: `Text as small as ${smallestSize}px detected. Consider using 12px minimum for readability`
          });
        } else if (smallestSize !== Infinity) {
          checks.push({
            check: "Minimum font size",
            status: "pass",
            suggestion: `Smallest text is ${smallestSize}px, meets readability guidelines`
          });
        }
      }
    }
    if ("findAll" in node) {
      const containerNode = node;
      const textNodes = containerNode.findAll((n) => n.type === "TEXT");
      let worstRatio = Infinity;
      let worstTextName = "";
      const unmeasured = [];
      for (const text of textNodes) {
        const measured = textContrast(text);
        if (typeof measured !== "number") {
          unmeasured.push({ name: text.name || "text", reason: measured.reason });
          continue;
        }
        if (measured < worstRatio) {
          worstRatio = measured;
          worstTextName = text.name || "text";
        }
      }
      let status = null;
      let suggestion = "";
      if (worstRatio !== Infinity) {
        const ratioStr = worstRatio.toFixed(1);
        if (worstRatio >= 4.5) {
          status = "pass";
          suggestion = `Lowest contrast ratio is ${ratioStr}:1, meets WCAG AA (4.5:1)`;
        } else if (worstRatio >= 3) {
          status = "warning";
          suggestion = `"${worstTextName}" has ${ratioStr}:1 contrast. Meets large text AA (3:1) but not normal text (4.5:1)`;
        } else {
          status = "fail";
          suggestion = `"${worstTextName}" has ${ratioStr}:1 contrast, below WCAG AA minimum of 3:1`;
        }
      }
      if (unmeasured.length) {
        const shown = unmeasured.slice(0, 3).map((u) => `"${u.name}" (${u.reason})`).join(", ");
        const more = unmeasured.length > 3 ? ", \u2026" : "";
        const note = `${unmeasured.length} text layer${unmeasured.length !== 1 ? "s" : ""} not measurable: ${shown}${more}. Check manually`;
        if (status === null || status === "pass") status = "warning";
        suggestion = suggestion ? `${suggestion}. ${note}` : note;
      }
      if (status) checks.push({ check: "Color contrast", status, suggestion });
    }
    if (checks.length === 0) {
      checks.push({
        check: "Accessibility review",
        status: "pass",
        suggestion: "No accessibility issues detected for this component type"
      });
    }
    return checks;
  }
  function generateFallbackMCPReadiness(data) {
    var _a, _b, _c, _d, _e, _f, _g, _h, _i, _j, _k;
    const { node, context, actualProperties, actualStates, tokens: tokens2, componentDescription } = data;
    const family = context.componentFamily || "generic";
    const strengths = [];
    const gaps = [];
    const recommendations = [];
    if (componentDescription && componentDescription.trim().length > 0) {
      strengths.push("Has component description for better MCP/AI context");
    } else {
      gaps.push("Missing component description - AI cannot understand component purpose and intent");
      recommendations.push("Add a descriptive explanation in component properties to help AI understand the component's purpose, behavior, and usage patterns");
    }
    if (actualProperties.length > 0) {
      strengths.push(`Has ${actualProperties.length} configurable properties`);
    } else {
      gaps.push("No configurable properties - component cannot be customized for different use cases");
      recommendations.push("Add component properties for customization (size, variant, text content, etc.)");
    }
    const shouldHaveStates = context.hasInteractiveElements && family !== "badge" && family !== "icon";
    if (shouldHaveStates) {
      if (actualStates.length > 1) {
        strengths.push("Includes multiple component states");
      } else {
        gaps.push("Missing interactive states - users won't receive proper feedback for interactions");
        recommendations.push("Add hover, focus, and disabled states with clear visual feedback");
      }
    }
    const tokenCounts = {
      colors: ((_b = (_a = tokens2 == null ? void 0 : tokens2.colors) == null ? void 0 : _a.filter((t) => t.isActualToken)) == null ? void 0 : _b.length) || 0,
      spacing: ((_d = (_c = tokens2 == null ? void 0 : tokens2.spacing) == null ? void 0 : _c.filter((t) => t.isActualToken)) == null ? void 0 : _d.length) || 0,
      typography: ((_f = (_e = tokens2 == null ? void 0 : tokens2.typography) == null ? void 0 : _e.filter((t) => t.isActualToken)) == null ? void 0 : _f.length) || 0,
      // Count ALL hard-coded values across categories, not just colors
      hardCoded: [
        ...((_g = tokens2 == null ? void 0 : tokens2.colors) == null ? void 0 : _g.filter((t) => !t.isActualToken && !t.isDefaultVariantStyle)) || [],
        ...((_h = tokens2 == null ? void 0 : tokens2.spacing) == null ? void 0 : _h.filter((t) => !t.isActualToken && !t.isDefaultVariantStyle)) || [],
        ...((_i = tokens2 == null ? void 0 : tokens2.typography) == null ? void 0 : _i.filter((t) => !t.isActualToken && !t.isDefaultVariantStyle)) || [],
        ...((_j = tokens2 == null ? void 0 : tokens2.effects) == null ? void 0 : _j.filter((t) => !t.isActualToken && !t.isDefaultVariantStyle)) || [],
        ...((_k = tokens2 == null ? void 0 : tokens2.borders) == null ? void 0 : _k.filter((t) => !t.isActualToken && !t.isDefaultVariantStyle)) || []
      ].length
    };
    const totalTokens = tokenCounts.colors + tokenCounts.spacing + tokenCounts.typography;
    if (totalTokens > 0) {
      strengths.push("Uses design tokens for consistency");
      if (tokenCounts.hardCoded > 0) {
        gaps.push("Found hard-coded values - inconsistent with design system");
        recommendations.push("Replace remaining hard-coded colors and spacing with design tokens");
      }
    } else if (tokenCounts.hardCoded > 2) {
      gaps.push("No design tokens used - component styling is inconsistent with design system");
      recommendations.push("Replace hard-coded values with design tokens for colors, spacing, and typography");
    }
    const hasSize = actualProperties.some(
      (prop) => prop.name.toLowerCase().includes("size") || prop.name.toLowerCase().includes("scale") || prop.name.toLowerCase().includes("dimension")
    );
    const hasVariant = actualProperties.some(
      (prop) => prop.name.toLowerCase().includes("variant") || prop.name.toLowerCase().includes("style") || prop.name.toLowerCase().includes("type")
    );
    if (family === "avatar") {
      if (!hasSize && actualProperties.length > 0) {
        gaps.push("No size variants defined - limits reusability across different contexts");
        recommendations.push("Add size property (xs, sm, md, lg, xl) for headers, lists, and profiles");
      }
    } else if (family === "button") {
      if (actualStates.length <= 1) {
        gaps.push("Missing interactive states - reduces accessibility and user feedback");
        recommendations.push("Add hover, focus, and disabled states with clear visual feedback");
      }
      if (!hasVariant && actualProperties.length > 0) {
        gaps.push("No visual hierarchy variants - limits design flexibility");
        recommendations.push("Add variant property (primary, secondary, danger) for proper hierarchy");
      }
    } else if (family === "input") {
      if (actualStates.length <= 1) {
        gaps.push("Missing form states - poor accessibility and user experience");
        recommendations.push("Add focus, error, and disabled states with clear visual indicators");
      }
    } else if (family === "container") {
      if (!hasVariant && actualProperties.length > 0) {
        gaps.push("No layout variants defined - limits flexibility for different use cases");
        recommendations.push("Add orientation property (horizontal, vertical) or density variants");
      }
      if (actualProperties.length > 0 && !actualProperties.some((prop) => prop.name.toLowerCase().includes("spacing"))) {
        gaps.push("No spacing customization - may not fit all design contexts");
        recommendations.push("Add spacing property to control internal padding and gaps");
      }
    }
    if (actualProperties.length === 0) {
      gaps.push("No configurable properties - component lacks flexibility for different use cases");
      if (family === "container") {
        recommendations.push("Add layout properties for customization (orientation, spacing, alignment)");
      } else {
        recommendations.push("Add component properties to enable customization and reuse");
      }
    } else if (actualProperties.length === 1 && !hasSize && !hasVariant) {
      gaps.push("Limited customization options - consider adding more properties for flexibility");
      if (family !== "container" && shouldHaveStates && actualStates.length <= 1) {
        recommendations.push("Add interactive states and additional variant options");
      } else if (family === "container") {
        recommendations.push("Consider adding layout variant properties (orientation, density)");
      }
    }
    if (strengths.length === 0) {
      strengths.push("Component follows basic Figma structure patterns");
    }
    let score = 0;
    const hasProperties = actualProperties.length > 0;
    const hasTokens = totalTokens > 0;
    const tokenUsageRatio = totalTokens > 0 ? totalTokens / (totalTokens + tokenCounts.hardCoded) : 0;
    if (hasProperties) {
      score += 22;
    }
    const hasDescription = componentDescription && componentDescription.trim().length > 0;
    if (hasDescription) {
      score += 3;
    }
    score += Math.round(25 * tokenUsageRatio);
    const needsStates = context.hasInteractiveElements && family !== "badge" && family !== "icon";
    if (needsStates) {
      const stateCompleteness = Math.min(actualStates.length / 3, 1);
      score += Math.round(20 * stateCompleteness);
    } else {
      score += 20;
    }
    if (node.type === "COMPONENT" || node.type === "COMPONENT_SET" || node.type === "INSTANCE") {
      score += 10;
    }
    if (context.name && !context.name.toLowerCase().includes("untitled")) {
      score += 10;
    }
    if (hasProperties || hasTokens || actualStates.length > 0) {
      score += 10;
    }
    score = Math.max(0, Math.min(100, score));
    return {
      score,
      strengths,
      gaps: deduplicateRecommendations(gaps),
      // Apply same deduplication to gaps
      recommendations: deduplicateRecommendations(recommendations),
      implementationNotes: generateImplementationNotes(family, strengths, gaps, actualProperties, actualStates, tokenCounts)
    };
  }
  function generateImplementationNotes(family, strengths, gaps, properties, states, tokenCounts) {
    const notes = [];
    if (family === "button") {
      if (states.length < 3) {
        notes.push("Implement hover, focus, and active states for better interactivity");
      }
      if (properties.length === 0) {
        notes.push("Add variant and size properties to support different use cases");
      }
    } else if (family === "input") {
      if (!states.includes("error")) {
        notes.push("Add error state with clear visual indicators for form validation");
      }
      notes.push("Ensure proper label association and placeholder text patterns");
    } else if (family === "card") {
      notes.push("Consider implementing click handlers for interactive cards");
      if (properties.length === 0) {
        notes.push("Add elevation or variant properties for visual hierarchy");
      }
    } else if (family === "avatar") {
      notes.push("Implement fallback patterns for missing images");
      if (!properties.some((p) => p.name.toLowerCase().includes("size"))) {
        notes.push("Add size variants for flexible usage across contexts");
      }
    } else if (family === "container") {
      notes.push("Focus on layout flexibility and content composition");
      notes.push("Consider responsive behavior for different screen sizes");
    }
    if (tokenCounts.hardCoded > tokenCounts.colors + tokenCounts.spacing) {
      notes.push("Prioritize converting hard-coded values to design tokens");
    }
    if (properties.length === 0) {
      notes.push("Define component properties to enable customization without code changes");
    } else if (properties.length === 1) {
      notes.push("Consider additional properties for greater flexibility");
    }
    if (notes.length === 0) {
      if (gaps.length > 3) {
        notes.push("Focus on addressing the high-priority gaps identified above");
      } else if (strengths.length <= gaps.length) {
        notes.push("Balance quick wins with systematic improvements for optimal results");
      }
    }
    return notes.length ? notes.join(". ") + "." : "";
  }
  function deduplicateRecommendations(items) {
    if (items.length <= 1) return items;
    const deduplicated = [];
    const seenPatterns = /* @__PURE__ */ new Set();
    const similarityPatterns = [
      // Component properties patterns (recommendations)
      {
        pattern: /add.*component.*propert/i,
        message: "Add component properties for customization and reuse"
      },
      // State patterns (recommendations)
      {
        pattern: /add.*(hover|focus|disabled|interactive).*state/i,
        message: "Add hover, focus, and disabled states with clear visual feedback"
      },
      // Token patterns (recommendations)
      {
        pattern: /replace.*hard.coded.*(color|spacing|token)/i,
        message: "Replace remaining hard-coded colors and spacing with design tokens"
      },
      // Variant patterns (recommendations)
      {
        pattern: /add.*(size|variant).*propert/i,
        message: "Add size and style variant properties for different use cases"
      },
      // Gap-specific patterns
      {
        pattern: /no.*configurable.*propert.*(cannot|lacks|limited)/i,
        message: "No configurable properties - component lacks flexibility for different use cases"
      },
      {
        pattern: /(missing|no).*(interactive|hover|focus).*state/i,
        message: "Missing interactive states - reduces accessibility and user feedback"
      },
      {
        pattern: /found.*hard.coded.*value.*(inconsistent|design.*system)/i,
        message: "Found hard-coded values - inconsistent with design system"
      },
      {
        pattern: /(minimal|simple).*layer.*structure.*(lack|semantic|organization)/i,
        message: "Minimal layer structure - may lack semantic organization for complex use cases"
      }
    ];
    items.forEach((item) => {
      const normalizedItem = item.trim();
      if (!normalizedItem) return;
      let shouldAdd = true;
      let patternMessage = normalizedItem;
      for (const { pattern, message } of similarityPatterns) {
        if (pattern.test(normalizedItem)) {
          if (seenPatterns.has(pattern.source)) {
            shouldAdd = false;
            break;
          } else {
            seenPatterns.add(pattern.source);
            patternMessage = message;
            break;
          }
        }
      }
      const lowerItem = normalizedItem.toLowerCase();
      const isDuplicate = deduplicated.some(
        (existing) => existing.toLowerCase() === lowerItem || // Check for very similar messages (80% similarity)
        calculateSimilarity(existing.toLowerCase(), lowerItem) > 0.8
      );
      if (shouldAdd && !isDuplicate) {
        deduplicated.push(patternMessage);
      }
    });
    debugLog(`\u{1F50D} [DEDUP] Reduced ${items.length} items to ${deduplicated.length}`);
    if (items.length !== deduplicated.length) {
      debugLog(`\u{1F50D} [DEDUP] Original:`, items);
      debugLog(`\u{1F50D} [DEDUP] Deduplicated:`, deduplicated);
    }
    return deduplicated;
  }
  function calculateSimilarity(str1, str2) {
    const longer = str1.length > str2.length ? str1 : str2;
    const shorter = str1.length > str2.length ? str2 : str1;
    if (longer.length === 0) return 1;
    const distance = levenshteinDistance(longer, shorter);
    return (longer.length - distance) / longer.length;
  }
  function levenshteinDistance(str1, str2) {
    const matrix = [];
    for (let i = 0; i <= str2.length; i++) {
      matrix[i] = [i];
    }
    for (let j = 0; j <= str1.length; j++) {
      matrix[0][j] = j;
    }
    for (let i = 1; i <= str2.length; i++) {
      for (let j = 1; j <= str1.length; j++) {
        if (str2.charAt(i - 1) === str1.charAt(j - 1)) {
          matrix[i][j] = matrix[i - 1][j - 1];
        } else {
          matrix[i][j] = Math.min(
            matrix[i - 1][j - 1] + 1,
            // substitution
            matrix[i][j - 1] + 1,
            // insertion
            matrix[i - 1][j] + 1
            // deletion
          );
        }
      }
    }
    return matrix[str2.length][str1.length];
  }
  function detectDetachedInstances(node) {
    if (node.type !== "COMPONENT" && node.type !== "COMPONENT_SET") {
      return [];
    }
    const page = figma.currentPage;
    const targetNames = /* @__PURE__ */ new Set();
    const componentId = node.id;
    targetNames.add(node.name);
    if (node.type === "COMPONENT_SET") {
      const componentSet = node;
      for (const child of componentSet.children) {
        if (child.type === "COMPONENT") {
          targetNames.add(child.name);
        }
      }
    }
    const componentBaseName = node.name.split("/")[0].trim().toLowerCase();
    const allFrames = page.findAllWithCriteria({ types: ["FRAME"] });
    const results = [];
    for (const frame of allFrames) {
      if (frame.id === componentId) continue;
      if (isDescendantOf(frame, componentId)) continue;
      if (isInsideComponent(frame)) continue;
      if (frame.parent && frame.parent.type === "PAGE") continue;
      const frameName = frame.name;
      if (targetNames.has(frameName)) {
        results.push({
          name: frameName,
          nodeId: frame.id,
          parentPath: buildParentPath(frame),
          reason: `This frame matches component "${node.name}" but is not a component instance. It was likely detached and won't receive component updates. Consider replacing it with a proper instance.`
        });
        continue;
      }
      if (frameName.includes("/")) {
        const frameBaseName = frameName.split("/")[0].trim().toLowerCase();
        if (frameBaseName === componentBaseName && frameBaseName.length >= 2) {
          results.push({
            name: frameName,
            nodeId: frame.id,
            parentPath: buildParentPath(frame),
            reason: `This frame uses variant-style naming matching "${node.name}" but is a plain frame, not a component instance. It was likely detached and won't receive updates.`
          });
        }
      }
    }
    return results;
  }
  function buildParentPath(node) {
    const parts = [];
    let current = node.parent;
    let depth = 0;
    const maxDepth = 3;
    while (current && depth < maxDepth) {
      if ("name" in current && current.name) {
        if (current.type === "PAGE") break;
        parts.unshift(current.name);
      }
      current = current.parent;
      depth++;
    }
    return parts.length > 0 ? parts.join(" > ") : "Page root";
  }
  function isDescendantOf(node, ancestorId) {
    let current = node.parent;
    while (current) {
      if (current.id === ancestorId) return true;
      current = current.parent;
    }
    return false;
  }
  function isInsideComponent(node) {
    let current = node.parent;
    while (current) {
      if ("type" in current) {
        const t = current.type;
        if (t === "COMPONENT" || t === "COMPONENT_SET") return true;
      }
      current = current.parent;
    }
    return false;
  }
  function textContrast(text) {
    const fills = text.fills;
    if (!Array.isArray(fills)) return { reason: "text uses mixed fills" };
    const visible = fills.filter((f) => f.visible !== false);
    const fg = visible[visible.length - 1];
    if (!fg) return { reason: "text has no visible fill" };
    if (fg.type !== "SOLID") return { reason: fg.type === "IMAGE" ? "text fill is an image" : "text fill is a gradient" };
    if (!fg.color) return { reason: "text colour value is not available" };
    const bg = findBackground(text);
    if (!("color" in bg)) return bg;
    return getContrastRatio(getLuminance(fg.color.r, fg.color.g, fg.color.b), getLuminance(bg.color.r, bg.color.g, bg.color.b));
  }
  var figmaPlatformDeps = {
    isInteractive: isInteractiveComponent,
    contrastFor: textContrast,
    hasDarkMode: detectDarkMode,
    brandFonts: localTextStyleFonts
  };

  // src/core/handoff/snippets.ts
  var STATE_PROP = /^(state|states|status|interaction)$/i;
  var words = (s) => s.split(/[^A-Za-z0-9]+/).filter(Boolean);
  var componentIdentifier = (name) => words(name).map((w) => w.charAt(0).toUpperCase() + w.slice(1)).join("") || "Component";
  var kebab = (name) => words(name).map((w) => w.toLowerCase()).join("-") || "component";
  var camel = (name) => {
    const w = words(name);
    return w.map((x, i) => i === 0 ? x.charAt(0).toLowerCase() + x.slice(1) : x.charAt(0).toUpperCase() + x.slice(1)).join("");
  };
  var isBoolean = (p) => p.values.length === 2 && [...p.values].sort().join() === "false,true";
  var isSwap = (p) => /^Instance swap/.test(p.values[0] || "");
  var iconName = (def) => {
    const base = def.replace(/\s*\(.*\)$/, "");
    const last = base.split("/").pop() || base;
    return /^component instance$/i.test(last) ? "" : last.trim();
  };
  function buildSnippets(input) {
    const props = input.properties.filter((p) => !STATE_PROP.test(p.name));
    const lines = [];
    let text = "";
    for (const p of props) {
      const key = camel(p.name);
      if (!key) continue;
      if (isBoolean(p)) {
        if (p.default === "true") lines.push(key);
        continue;
      }
      if (isSwap(p)) {
        const n = iconName(p.default);
        lines.push(`${key}={<Icon${n ? ` name="${n}"` : ""} />}`);
        continue;
      }
      if (p.values.length <= 1) {
        if (!text) text = p.default;
        lines.push(`${key}="${p.default}"`);
        continue;
      }
      lines.push(`${key}="${p.default}"`);
    }
    const id = componentIdentifier(input.componentName);
    const react = lines.length ? `<${id}
${lines.map((l) => `  ${l}`).join("\n")}
/>` : `<${id} />`;
    const cls = kebab(input.componentName);
    let html;
    switch (input.kind) {
      case "link":
        html = `<a href="#">${text || "Link text"}</a>`;
        break;
      case "text-field":
        html = `<label for="${cls}">${text || "Label"}</label>
<input id="${cls}" type="text">`;
        break;
      case "select":
        html = `<label for="${cls}">${text || "Label"}</label>
<select id="${cls}">
  <option>Option</option>
</select>`;
        break;
      case "selection":
        html = `<input id="${cls}" type="checkbox">
<label for="${cls}">${text || "Label"}</label>`;
        break;
      case "tab":
        html = `<button type="button" role="tab" aria-selected="false" class="${cls}">${text || "Tab"}</button>`;
        break;
      default:
        html = `<button type="button" class="${cls}">${text || "Label"}</button>`;
    }
    return { react, html };
  }

  // src/core/handoff/examples.ts
  var STATE_PROP2 = /^(state|states|status|interaction)$/i;
  var BASE = /^(default|enabled|rest|normal|idle)$/i;
  function parse2(name) {
    if (!name.includes("=")) return [];
    return name.split(",").map((p) => p.split("=").map((x) => x.trim())).filter((p) => p.length === 2 && !!p[0]);
  }
  function pickStateVariants(names) {
    const parsed = names.map((n) => ({ n, parts: parse2(n) }));
    const prop = parsed.flatMap((p) => p.parts.map(([k]) => k)).find((k) => STATE_PROP2.test(k));
    if (!prop) return { base: names[0], states: {} };
    const valueOf = (parts) => (parts.find(([k]) => k === prop) || [, ""])[1];
    const others = (parts) => parts.filter(([k]) => k !== prop).map(([k, v]) => `${k}=${v}`).join(",");
    const base = parsed.find((p) => BASE.test(valueOf(p.parts))) || parsed[0];
    const states = {};
    for (const p of parsed) {
      if (p === base || others(p.parts) !== others(base.parts)) continue;
      const c = canonicalState(valueOf(p.parts));
      if (c && !states[c]) states[c] = p.n;
    }
    return { base: base.n, states };
  }
  function darkModeTargets(collections, usedCollectionIds) {
    const used = new Set(usedCollectionIds);
    return collections.filter((c) => used.has(c.id)).flatMap((c) => {
      const dark = c.modes.find((m) => /dark/i.test(m.name));
      return dark ? [{ collectionId: c.id, modeId: dark.modeId }] : [];
    });
  }

  // src/core/handoff/anatomy.ts
  function layoutCallouts(parts, size, opts) {
    const nextFree = { left: -Infinity, right: -Infinity };
    return parts.map((p, i) => {
      const side = i % 2 === 0 ? "left" : "right";
      const anchorX = side === "left" ? p.x : p.x + p.width;
      const anchorY = p.y + p.height / 2;
      const labelY = Math.max(anchorY - opts.labelHeight / 2, nextFree[side]);
      nextFree[side] = labelY + opts.labelHeight;
      return { number: i + 1, name: p.name, side, anchorX, anchorY, labelX: side === "left" ? -opts.gap : size.width + opts.gap, labelY };
    });
  }

  // src/ui/handoff-assets.ts
  var MAX_STATE_IMAGES = 8;
  var ANNOTATION = { r: 0.976, g: 0.451, b: 0.086 };
  async function png(node) {
    const bytes = await node.exportAsync({ format: "PNG", constraint: { type: "SCALE", value: 2 } });
    return `data:image/png;base64,${figma.base64Encode(bytes)}`;
  }
  function collectionIdsUsed(node, out, varIds) {
    var _a, _b;
    const anyNode = node;
    for (const key of ["fills", "strokes"]) {
      const list = anyNode[key];
      if (Array.isArray(list)) for (const p of list) {
        const id = (_b = (_a = p == null ? void 0 : p.boundVariables) == null ? void 0 : _a.color) == null ? void 0 : _b.id;
        if (id) varIds.add(id);
      }
    }
    if ("children" in node) for (const c of node.children) collectionIdsUsed(c, out, varIds);
  }
  async function buildHandoffAssets(nodeId) {
    var _a;
    const result = { hero: null, states: {}, dark: null, anatomy: null, snippets: null, errors: [] };
    let node = await figma.getNodeByIdAsync(nodeId);
    if (node && node.type === "INSTANCE") node = await node.getMainComponentAsync();
    if (!node) {
      result.errors.push("Component not found");
      return result;
    }
    const owner = node.type === "COMPONENT" && ((_a = node.parent) == null ? void 0 : _a.type) === "COMPONENT_SET" ? node.parent : node;
    let base = null;
    const stateNodes = {};
    if (owner.type === "COMPONENT_SET") {
      const variants = owner.children.filter((c) => c.type === "COMPONENT");
      const pick = pickStateVariants(variants.map((v) => v.name));
      base = variants.find((v) => v.name === pick.base) || variants[0] || null;
      for (const [state, name] of Object.entries(pick.states).slice(0, MAX_STATE_IMAGES)) {
        const v = variants.find((x) => x.name === name);
        if (v) stateNodes[state] = v;
      }
    } else if (owner.type === "COMPONENT") {
      base = owner;
    }
    if (!base) {
      result.errors.push("Not a component");
      return result;
    }
    try {
      result.hero = await png(base);
    } catch (e) {
      result.errors.push(`Default image: ${String(e)}`);
    }
    for (const [state, v] of Object.entries(stateNodes)) {
      try {
        result.states[state] = await png(v);
      } catch (e) {
      }
    }
    const temps = [];
    try {
      const varIds = /* @__PURE__ */ new Set();
      collectionIdsUsed(base, /* @__PURE__ */ new Set(), varIds);
      const collectionIds = /* @__PURE__ */ new Set();
      const seen = /* @__PURE__ */ new Set();
      let frontier = [...varIds].slice(0, 60);
      for (let depth = 0; depth < 4 && frontier.length; depth++) {
        const next = [];
        for (const id of frontier) {
          if (seen.has(id)) continue;
          seen.add(id);
          const v = await figma.variables.getVariableByIdAsync(id);
          if (!v) continue;
          collectionIds.add(v.variableCollectionId);
          for (const val of Object.values(v.valuesByMode)) {
            if (val && typeof val === "object" && val.type === "VARIABLE_ALIAS") next.push(val.id);
          }
        }
        frontier = next.slice(0, 120);
      }
      const collections = (await Promise.all([...collectionIds].map((id) => figma.variables.getVariableCollectionByIdAsync(id)))).filter((c) => !!c);
      const targets = darkModeTargets(collections.map((c) => ({ id: c.id, modes: c.modes })), [...collectionIds]);
      if (targets.length && result.hero) {
        const inst = base.createInstance();
        temps.push(inst);
        inst.x = base.absoluteBoundingBox ? base.absoluteBoundingBox.x : 0;
        inst.y = (base.absoluteBoundingBox ? base.absoluteBoundingBox.y : 0) - inst.height - 4e3;
        for (const t of targets) {
          const col = collections.find((c) => c.id === t.collectionId);
          if (col) inst.setExplicitVariableModeForCollection(col, t.modeId);
        }
        const darkPng = await png(inst);
        if (darkPng !== result.hero) result.dark = { light: result.hero, dark: darkPng };
      }
    } catch (e) {
      result.errors.push(`Dark mode: ${e instanceof Error ? e.message : String(e)}`);
    }
    try {
      await figma.loadFontAsync({ family: "Inter", style: "Regular" });
      await figma.loadFontAsync({ family: "Inter", style: "Semi Bold" });
      const inst = base.createInstance();
      let partsRoot = inst;
      while ("children" in partsRoot && partsRoot.children.length === 1 && "children" in partsRoot.children[0]) partsRoot = partsRoot.children[0];
      const kids = ("children" in partsRoot ? partsRoot.children : []).filter((c) => c.visible).slice(0, 8);
      const instBox = inst.absoluteTransform;
      const parts = [{ name: "container", x: 0, y: 0, width: inst.width, height: inst.height }].concat(kids.map((k) => {
        const t = k.absoluteTransform;
        return { name: k.name, x: t[0][2] - instBox[0][2], y: t[1][2] - instBox[1][2], width: k.width, height: k.height };
      }));
      if (parts.length >= 2) {
        const PAD = 170, TOP = 32;
        const frame = figma.createFrame();
        temps.push(frame);
        frame.name = "RubyLint anatomy (temporary)";
        frame.fills = [{ type: "SOLID", color: { r: 1, g: 1, b: 1 } }];
        const callouts = layoutCallouts(parts, { width: inst.width, height: inst.height }, { gap: 28, labelHeight: 22 });
        const lowest = Math.max(inst.height, ...callouts.map((c) => c.labelY + 22));
        frame.resizeWithoutConstraints(inst.width + PAD * 2, lowest + TOP * 2);
        frame.x = base.absoluteBoundingBox ? base.absoluteBoundingBox.x : 0;
        frame.y = (base.absoluteBoundingBox ? base.absoluteBoundingBox.y : 0) - frame.height - 8e3;
        frame.appendChild(inst);
        inst.x = PAD;
        inst.y = TOP;
        for (const c of callouts) {
          const ax = PAD + c.anchorX, ay = TOP + c.anchorY;
          const lx = PAD + c.labelX, ly = TOP + c.labelY + 11;
          const line = figma.createVector();
          line.vectorPaths = [{ windingRule: "NONZERO", data: `M ${lx} ${ly} L ${ax} ${ay}` }];
          line.strokes = [{ type: "SOLID", color: ANNOTATION }];
          line.strokeWeight = 1;
          frame.appendChild(line);
          const dot = figma.createEllipse();
          dot.resize(6, 6);
          dot.x = ax - 3;
          dot.y = ay - 3;
          dot.fills = [{ type: "SOLID", color: ANNOTATION }];
          frame.appendChild(dot);
          const badge = figma.createEllipse();
          badge.resize(20, 20);
          badge.fills = [{ type: "SOLID", color: ANNOTATION }];
          badge.x = c.side === "left" ? lx - 20 : lx;
          badge.y = ly - 10;
          frame.appendChild(badge);
          const num = figma.createText();
          num.fontName = { family: "Inter", style: "Semi Bold" };
          num.fontSize = 11;
          num.characters = String(c.number);
          num.fills = [{ type: "SOLID", color: { r: 1, g: 1, b: 1 } }];
          num.textAlignHorizontal = "CENTER";
          num.resize(20, num.height);
          num.x = badge.x;
          num.y = ly - num.height / 2;
          frame.appendChild(num);
          const label = figma.createText();
          label.fontName = { family: "Inter", style: "Regular" };
          label.fontSize = 12;
          label.characters = c.name.slice(0, 22);
          label.fills = [{ type: "SOLID", color: { r: 0.2, g: 0.2, b: 0.2 } }];
          label.x = c.side === "left" ? badge.x - label.width - 6 : badge.x + 26;
          label.y = ly - label.height / 2;
          frame.appendChild(label);
        }
        result.anatomy = { image: await png(frame), parts: callouts.map((c) => c.name) };
      } else {
        inst.remove();
      }
    } catch (e) {
      result.errors.push(`Anatomy: ${e instanceof Error ? e.message : String(e)}`);
    } finally {
      for (const t of temps) {
        try {
          if (!t.removed) t.remove();
        } catch (e) {
        }
      }
    }
    try {
      const properties = await extractActualComponentProperties(owner, owner);
      result.snippets = buildSnippets({ componentName: owner.name, kind: classifyInteractive(owner.name), properties });
    } catch (e) {
      result.errors.push(`Snippets: ${e instanceof Error ? e.message : String(e)}`);
    }
    return result;
  }

  // src/core/adoption/rubric.ts
  var CRITERIA = ["reuse", "patternStrength", "systemFit", "value", "evidence"];
  var RUBRIC = [
    { id: "reuse", label: "Reuse", suggestible: true, levels: ["One-off use", "Used in a few places", "Needed across teams or products"] },
    { id: "patternStrength", label: "Pattern Strength", suggestible: true, levels: ["Very specific solution", "Some flexibility", "Clear, reusable pattern with variants"] },
    { id: "systemFit", label: "System Fit", suggestible: true, levels: ["Duplicates or conflicts with existing components", "Could fit with some adjustments", "Clearly extends and improves the system"] },
    { id: "value", label: "Value", suggestible: false, levels: ["Low impact or adds complexity", "Moderate benefit", "Saves time, reduces duplication, or solves a clear problem"] },
    { id: "evidence", label: "Evidence", suggestible: false, levels: ["Hypothetical need", "Some examples", "Proven need (multiple teams or repeated implementations)"] }
  ];
  var MAX_TOTAL = CRITERIA.length * 3;
  function decide(total) {
    if (total >= 13) return { id: "add", label: "Add to the design system", range: "13\u201315" };
    if (total >= 10) return { id: "refine", label: "Refine or extend an existing component", range: "10\u201312" };
    if (total >= 7) return { id: "incubate", label: "Incubate and gather more evidence", range: "7\u20139" };
    return { id: "reject", label: "Do not add", range: "6 or below" };
  }
  function toScore(raw) {
    const n = typeof raw === "string" ? Number(raw) : raw;
    return n === 1 || n === 2 || n === 3 ? n : null;
  }
  function normalizeScores(raw) {
    const out = {};
    if (!raw || typeof raw !== "object") return out;
    for (const id of CRITERIA) {
      const s = toScore(raw[id]);
      if (s) out[id] = s;
    }
    return out;
  }
  function tokens(name) {
    return name.replace(/([a-z0-9])([A-Z])/g, "$1 $2").toLowerCase().split(/[^a-z0-9]+/).filter(Boolean);
  }
  function similarComponents(name, others) {
    const mine = new Set(tokens(name));
    if (mine.size === 0) return [];
    const found = [];
    const seen = /* @__PURE__ */ new Set();
    for (const other of others) {
      const key = tokens(other).join(" ");
      if (!key || seen.has(key) || other === name) continue;
      seen.add(key);
      const theirs = new Set(tokens(other));
      let shared = 0;
      mine.forEach((t) => {
        if (theirs.has(t)) shared++;
      });
      const jaccard = shared / (mine.size + theirs.size - shared);
      if (jaccard === 1) found.push({ name: other, kind: "duplicate" });
      else if (jaccard >= 0.5) found.push({ name: other, kind: "similar" });
    }
    return found;
  }
  function suggestScores(s) {
    const out = {};
    if (s.instanceCount >= 2) {
      out.reuse = { score: 2, reason: `${s.instanceCount} instances on this page. Cross-team reuse can't be seen from the file, so confirm 3 yourself.` };
    } else {
      out.reuse = { score: 1, reason: s.instanceCount === 1 ? "Only 1 instance on this page." : "No instances on this page." };
    }
    if (s.variantAxes >= 2 || s.variantAxes >= 1 && s.componentProps >= 2) {
      out.patternStrength = { score: 3, reason: `${s.variantAxes} variant ${s.variantAxes === 1 ? "axis" : "axes"} and ${s.componentProps} component ${s.componentProps === 1 ? "property" : "properties"}.` };
    } else if (s.variantAxes >= 1 || s.componentProps >= 1) {
      out.patternStrength = { score: 2, reason: `${s.variantAxes} variant ${s.variantAxes === 1 ? "axis" : "axes"} and ${s.componentProps} component ${s.componentProps === 1 ? "property" : "properties"}.` };
    } else {
      out.patternStrength = { score: 1, reason: "No variants or component properties." };
    }
    const matches = similarComponents(s.name, s.otherNames);
    const dup = matches.find((m) => m.kind === "duplicate");
    if (dup) {
      out.systemFit = { score: 1, reason: `Same name as existing component "${dup.name}".` };
    } else if (matches.length > 0) {
      out.systemFit = { score: 2, reason: `Similar to ${matches.slice(0, 3).map((m) => `"${m.name}"`).join(", ")}.` };
    } else if (s.otherNames.length > 0) {
      out.systemFit = { score: 3, reason: `No overlap with the ${s.otherNames.length} other local components. Library components aren't checked.` };
    } else {
      out.systemFit = { score: 2, reason: "No other local components to compare against." };
    }
    return out;
  }
  function resolveAssessment(suggested, manual) {
    const scores = {};
    const sources = {};
    const missing = [];
    for (const id of CRITERIA) {
      const m = manual[id];
      const sug = suggested[id];
      if (m) {
        scores[id] = m;
        sources[id] = "manual";
      } else if (sug) {
        scores[id] = sug.score;
        sources[id] = "suggested";
      } else missing.push(id);
    }
    if (missing.length > 0) return { scores, sources, total: null, decision: null, missing };
    const total = CRITERIA.reduce((sum, id) => sum + scores[id], 0);
    return { scores, sources, total, decision: decide(total), missing };
  }
  function assessmentMarkdown(a, suggested = {}) {
    if (Object.keys(a.scores).length === 0) return "";
    const rows = RUBRIC.map((c) => {
      var _a, _b;
      const score = a.scores[c.id];
      const note = a.sources[c.id] === "suggested" ? `suggested: ${(_b = (_a = suggested[c.id]) == null ? void 0 : _a.reason) != null ? _b : ""}` : score ? "set manually" : "not scored";
      return `| ${c.label} | ${score ? `${score}/3 \u2014 ${c.levels[score - 1]}` : "\u2014"} | ${note} |`;
    });
    let out = `## Design System Adoption

| Criterion | Score | Basis |
|-----------|-------|-------|
${rows.join("\n")}

`;
    if (a.total !== null && a.decision) {
      out += `**Total: ${a.total}/${MAX_TOTAL}** (${a.decision.range}) \u2014 ${a.decision.label}

`;
    } else {
      out += `**Total: incomplete** \u2014 still to score: ${a.missing.map((id) => RUBRIC.find((c) => c.id === id).label).join(", ")}

`;
    }
    return out;
  }

  // src/ui/adoption-handler.ts
  var ADOPTION_DATA_KEY = "rubylint-adoption";
  var MAX_INSTANCES_COUNTED = 2e3;
  async function resolveOwner(nodeId) {
    let node = await figma.getNodeByIdAsync(nodeId);
    if (!node) return null;
    if (node.type === "INSTANCE") node = await node.getMainComponentAsync();
    if (node && node.type === "COMPONENT" && node.parent && node.parent.type === "COMPONENT_SET") node = node.parent;
    return node && (node.type === "COMPONENT" || node.type === "COMPONENT_SET") ? node : null;
  }
  async function gatherSignals(owner) {
    const defs = owner.componentPropertyDefinitions;
    let variantAxes = 0;
    let componentProps = 0;
    for (const key of Object.keys(defs || {})) {
      if (defs[key].type === "VARIANT") variantAxes++;
      else componentProps++;
    }
    const ownedIds = new Set(owner.type === "COMPONENT_SET" ? owner.children.map((c) => c.id) : [owner.id]);
    let instanceCount = 0;
    const instances = figma.currentPage.findAllWithCriteria({ types: ["INSTANCE"] }).slice(0, MAX_INSTANCES_COUNTED);
    for (const inst of instances) {
      const main = await inst.getMainComponentAsync();
      if (main && ownedIds.has(main.id)) instanceCount++;
    }
    const otherNames = [];
    for (const n of figma.currentPage.findAllWithCriteria({ types: ["COMPONENT", "COMPONENT_SET"] })) {
      if (n.id === owner.id) continue;
      if (n.type === "COMPONENT" && n.parent && n.parent.type === "COMPONENT_SET") continue;
      otherNames.push(n.name);
    }
    return { instanceCount, variantAxes, componentProps, otherNames, name: owner.name };
  }
  function readManual(owner) {
    try {
      const raw = owner.getPluginData(ADOPTION_DATA_KEY);
      return raw ? normalizeScores(JSON.parse(raw)) : {};
    } catch (e) {
      return {};
    }
  }
  async function buildState(nodeId) {
    const owner = await resolveOwner(nodeId);
    if (!owner) return { nodeId, error: "Select a component or component set to score." };
    const signals = await gatherSignals(owner);
    const suggested = suggestScores(signals);
    const manual = readManual(owner);
    const assessment = resolveAssessment(suggested, manual);
    return {
      nodeId,
      ownerId: owner.id,
      ownerName: owner.name,
      rubric: RUBRIC,
      suggested,
      manual,
      assessment,
      markdown: assessmentMarkdown(assessment, suggested)
    };
  }
  async function handleGetAdoptionScore(data) {
    return buildState(String((data == null ? void 0 : data.nodeId) || ""));
  }
  async function handleSaveAdoptionScore(data) {
    const nodeId = String((data == null ? void 0 : data.nodeId) || "");
    const owner = await resolveOwner(nodeId);
    if (!owner) return { nodeId, error: "Select a component or component set to score." };
    const id = String((data == null ? void 0 : data.criterion) || "");
    if (!RUBRIC.some((c) => c.id === id)) return { nodeId, error: `Unknown criterion: ${id}` };
    const manual = readManual(owner);
    const next = normalizeScores(__spreadProps(__spreadValues({}, manual), { [id]: data == null ? void 0 : data.score }));
    if ((data == null ? void 0 : data.score) === null || (data == null ? void 0 : data.score) === void 0) delete next[id];
    owner.setPluginData(ADOPTION_DATA_KEY, Object.keys(next).length ? JSON.stringify(next) : "");
    return buildState(nodeId);
  }

  // src/core/analysis-memory.ts
  var MEMORY_INDEX_KEY = "rubylint-analysis-index";
  var MEMORY_ENTRY_PREFIX = "rubylint-analysis:";
  var MEMORY_LIMIT = 50;
  var entryKey = (nodeId) => MEMORY_ENTRY_PREFIX + nodeId;
  function normalizeIndex(raw, limit = MEMORY_LIMIT) {
    if (!Array.isArray(raw)) return [];
    const seen = /* @__PURE__ */ new Set();
    const out = [];
    for (const id of raw) {
      if (typeof id === "string" && id && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
    return out.slice(0, limit);
  }
  function touchIndex(index, nodeId, limit = MEMORY_LIMIT) {
    const all = [nodeId, ...index.filter((id) => id !== nodeId)];
    return { index: all.slice(0, limit), evicted: all.slice(limit) };
  }
  function hashString(input) {
    let h = 5381;
    for (let i = 0; i < input.length; i++) h = (h << 5) + h + input.charCodeAt(i) | 0;
    return (h >>> 0).toString(16);
  }
  var MAX_FINGERPRINT_NODES = 3e3;
  function fingerprintNode(root) {
    const parts = [];
    let count = 0;
    const stack = [root];
    while (stack.length > 0 && count < MAX_FINGERPRINT_NODES) {
      const n = stack.pop();
      count++;
      const row = [
        n.type,
        n.name,
        n.visible,
        n.opacity,
        typeof n.width === "number" ? Math.round(n.width * 100) : null,
        typeof n.height === "number" ? Math.round(n.height * 100) : null,
        n.layoutMode,
        n.itemSpacing,
        n.paddingLeft,
        n.paddingRight,
        n.paddingTop,
        n.paddingBottom,
        n.cornerRadius,
        n.strokeWeight,
        n.characters,
        n.fontSize,
        n.description
      ];
      for (const key of ["fills", "strokes", "effects", "boundVariables", "componentPropertyDefinitions", "componentPropertyReferences"]) {
        let v;
        try {
          v = n[key];
        } catch (e) {
          v = void 0;
        }
        row.push(typeof v === "symbol" ? "mixed" : v === void 0 ? null : v);
      }
      try {
        parts.push(JSON.stringify(row));
      } catch (e) {
        parts.push(String(n.id));
      }
      const kids = n.children;
      if (Array.isArray(kids)) for (let i = kids.length - 1; i >= 0; i--) stack.push(kids[i]);
    }
    return hashString(parts.join("|")) + ":" + count;
  }
  async function saveEntry(storage2, nodeId, payload, limit = MEMORY_LIMIT) {
    let index = normalizeIndex(await storage2.getAsync(MEMORY_INDEX_KEY).catch(() => []), limit);
    const touched = touchIndex(index, nodeId, limit);
    const removed = [...touched.evicted];
    index = touched.index;
    for (const id of touched.evicted) await storage2.deleteAsync(entryKey(id)).catch(() => void 0);
    for (; ; ) {
      try {
        await storage2.setAsync(entryKey(nodeId), payload);
        await storage2.setAsync(MEMORY_INDEX_KEY, index);
        return removed;
      } catch (e) {
        const oldest = index.filter((id) => id !== nodeId).pop();
        if (!oldest) return removed;
        index = index.filter((id) => id !== oldest);
        removed.push(oldest);
        await storage2.deleteAsync(entryKey(oldest)).catch(() => void 0);
      }
    }
  }
  async function loadEntry(storage2, nodeId) {
    try {
      const index = normalizeIndex(await storage2.getAsync(MEMORY_INDEX_KEY));
      if (!index.includes(nodeId)) return null;
      const entry = await storage2.getAsync(entryKey(nodeId));
      return entry && typeof entry === "object" ? entry : null;
    } catch (e) {
      return null;
    }
  }
  async function clearAll(storage2) {
    const index = normalizeIndex(await storage2.getAsync(MEMORY_INDEX_KEY).catch(() => []), Infinity);
    for (const id of index) await storage2.deleteAsync(entryKey(id)).catch(() => void 0);
    await storage2.deleteAsync(MEMORY_INDEX_KEY).catch(() => void 0);
    return index.length;
  }

  // src/ui/analysis-memory-handler.ts
  var storage = {
    getAsync: (k) => figma.clientStorage.getAsync(k),
    setAsync: (k, v) => figma.clientStorage.setAsync(k, v),
    deleteAsync: (k) => figma.clientStorage.deleteAsync(k)
  };
  var shownKey = "";
  async function resolveTarget(node) {
    var _a, _b;
    if (!node) return null;
    let target = node;
    if (target.type === "INSTANCE") target = await target.getMainComponentAsync();
    if (target && target.type === "COMPONENT" && ((_a = target.parent) == null ? void 0 : _a.type) === "COMPONENT_SET") target = target.parent;
    if (target && !isValidNodeForAnalysis(target)) {
      const componentTypes = /* @__PURE__ */ new Set(["COMPONENT_SET", "COMPONENT", "INSTANCE"]);
      let component = null;
      let frame = null;
      let a = target.parent;
      while (a && "type" in a) {
        const s = a;
        if (componentTypes.has(s.type)) {
          component = s;
          break;
        }
        if (!frame && isValidNodeForAnalysis(s)) frame = s;
        a = a.parent;
      }
      target = component || frame;
    }
    if (target && target.type === "INSTANCE") target = await target.getMainComponentAsync();
    if (target && target.type === "COMPONENT" && ((_b = target.parent) == null ? void 0 : _b.type) === "COMPONENT_SET") target = target.parent;
    return target && isValidNodeForAnalysis(target) ? target : null;
  }
  async function rememberAnalysis(node, payload) {
    try {
      const entry = __spreadProps(__spreadValues({}, payload), { fingerprint: fingerprintNode(node) });
      await saveEntry(storage, node.id, entry);
      shownKey = `${node.id}:${payload.analyzedAt}:false`;
    } catch (error) {
      console.warn("Could not remember analysis:", error);
    }
  }
  async function showRememberedAnalysis(busy) {
    if (busy) return;
    try {
      const selection = figma.currentPage.selection;
      if (selection.length !== 1) return;
      const target = await resolveTarget(selection[0]);
      if (!target) return;
      const saved = await loadEntry(storage, target.id);
      if (!saved) return;
      const outdated = saved.fingerprint !== fingerprintNode(target);
      const key = `${target.id}:${saved.analyzedAt}:${outdated}`;
      if (key === shownKey) return;
      if (figma.currentPage.selection[0] !== selection[0]) return;
      shownKey = key;
      sendMessageToUI("enhanced-analysis-result", __spreadProps(__spreadValues({}, saved), { restored: true, outdated }));
    } catch (error) {
      console.warn("Could not show remembered analysis:", error);
    }
  }
  async function clearRememberedAnalyses() {
    shownKey = "";
    return clearAll(storage);
  }

  // src/ui/message-handler.ts
  var storedApiKey = null;
  var selectedModel = "claude-sonnet-5";
  var selectedProvider = "anthropic";
  var FIGMA_FILE_LINK_KEY = "rubylint-figma-file-link";
  var knowledgeEnabled = false;
  async function loadKnowledgePref() {
    try {
      knowledgeEnabled = normalizeKnowledgePref(await figma.clientStorage.getAsync(KNOWLEDGE_PREF_KEY));
    } catch (e) {
      knowledgeEnabled = false;
    }
    consistencyEngine.setKnowledgeEnabled(knowledgeEnabled);
    return knowledgeEnabled;
  }
  function isValidApiKeyFormat(apiKey, provider = selectedProvider) {
    const trimmed = (apiKey == null ? void 0 : apiKey.trim()) || "";
    switch (provider) {
      case "anthropic":
        return trimmed.startsWith("sk-ant-") && !trimmed.startsWith("sk-ant-admin") && trimmed.length >= 40;
      default:
        return false;
    }
  }
  var lastAnalyzedMetadata = null;
  var lastAnalyzedNode = null;
  var activeAnalysisRequestId = null;
  var LAST_ANALYSIS_STORAGE_KEY = "rubylint-last-analysis";
  async function handleUIMessage(msg) {
    const { type, data } = msg;
    console.log("Received message:", type, data);
    try {
      switch (type) {
        case "check-api-key":
          await handleCheckApiKey();
          break;
        case "save-api-key":
          await handleSaveApiKey(data.apiKey, data.model, data.provider);
          break;
        case "update-provider":
          await handleUpdateProvider(data.provider, data.model);
          break;
        case "update-model":
          await handleUpdateModel(data.model);
          break;
        case "analyze":
          await handleAnalyzeComponent();
          break;
        case "analyze-enhanced":
          await handleEnhancedAnalyze(data);
          break;
        case "clear-api-key":
          await handleClearApiKey();
          break;
        case "chat-message":
          await handleChatMessage(data);
          break;
        case "chat-clear-history":
          await handleClearChatHistory();
          break;
        case "select-node":
          await handleSelectNode(data);
          break;
        // Auto-fix handlers
        case "preview-fix":
          await handlePreviewFix(data);
          break;
        case "apply-token-fix":
          await handleApplyTokenFix(data);
          break;
        case "apply-naming-fix":
          await handleApplyNamingFix(data);
          break;
        case "apply-batch-fix":
          await handleApplyBatchFix(data);
          break;
        case "update-description":
          await handleUpdateDescription(data);
          break;
        case "add-component-property":
          await handleAddComponentProperty(data);
          break;
        case "cancel-analysis":
          activeAnalysisRequestId = null;
          sendMessageToUI("analysis-cancelled", {});
          break;
        case "restore-last-analysis":
          await handleRestoreLastAnalysis();
          break;
        case "refresh-tokens":
          await handleRefreshTokens();
          break;
        case "preview-naming-strategy":
          await handlePreviewNamingStrategy(data);
          break;
        case "apply-naming-strategy":
          await handleApplyNamingStrategy(data);
          break;
        case "preview-batch-fix":
          await handlePreviewBatchFix(data);
          break;
        case "generate-instance-sheet":
          await handleGenerateInstanceSheet(data);
          break;
        case "add-aria-annotations":
          await handleAddAriaAnnotations(data);
          break;
        case "get-handoff-assets":
          try {
            sendMessageToUI("handoff-assets", await buildHandoffAssets(String((data == null ? void 0 : data.nodeId) || "")));
          } catch (error) {
            sendMessageToUI("handoff-assets", { hero: null, states: {}, dark: null, anatomy: null, snippets: null, errors: [error instanceof Error ? error.message : String(error)] });
          }
          break;
        case "clear-saved-analyses":
          sendMessageToUI("saved-analyses-cleared", { count: await clearRememberedAnalyses() });
          break;
        case "get-adoption-score":
          sendMessageToUI("adoption-score", await handleGetAdoptionScore(data));
          break;
        case "save-adoption-score":
          sendMessageToUI("adoption-score", await handleSaveAdoptionScore(data));
          break;
        case "get-platform-prefs":
          sendMessageToUI("platform-prefs", { platforms: normalizePlatformPrefs(await figma.clientStorage.getAsync(PLATFORM_PREFS_KEY)) });
          break;
        case "get-knowledge-pref":
          sendMessageToUI("knowledge-pref", { enabled: await loadKnowledgePref() });
          break;
        case "save-knowledge-pref":
          await figma.clientStorage.setAsync(KNOWLEDGE_PREF_KEY, normalizeKnowledgePref(data == null ? void 0 : data.enabled));
          sendMessageToUI("knowledge-pref", { enabled: await loadKnowledgePref() });
          break;
        case "get-figma-file-link":
          sendMessageToUI("figma-file-link", { url: String(await figma.clientStorage.getAsync(FIGMA_FILE_LINK_KEY) || "") });
          break;
        case "save-figma-file-link":
          await figma.clientStorage.setAsync(FIGMA_FILE_LINK_KEY, String((data == null ? void 0 : data.url) || "").trim().slice(0, 500));
          sendMessageToUI("figma-file-link", { url: String(await figma.clientStorage.getAsync(FIGMA_FILE_LINK_KEY) || "") });
          break;
        case "save-platform-prefs":
          await figma.clientStorage.setAsync(PLATFORM_PREFS_KEY, normalizePlatformPrefs(data == null ? void 0 : data.platforms));
          break;
        default:
          console.warn("Unknown message type:", type);
      }
    } catch (error) {
      console.error("Error handling message:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
      sendMessageToUI("analysis-error", { error: errorMessage });
    }
  }
  async function handleCheckApiKey() {
    try {
      await migrateLegacyStorage();
      const config = await loadProviderConfig();
      selectedProvider = config.providerId;
      selectedModel = config.modelId;
      const savedProviders = await listProvidersWithKeys();
      const savedKeyUsable = !!config.apiKey && isValidApiKeyFormat(config.apiKey, config.providerId);
      if (storedApiKey) {
        sendMessageToUI("api-key-status", {
          hasKey: true,
          provider: selectedProvider,
          model: selectedModel,
          savedProviders
        });
        return;
      }
      if (savedKeyUsable) {
        storedApiKey = config.apiKey;
        sendMessageToUI("api-key-status", {
          hasKey: true,
          provider: selectedProvider,
          model: selectedModel,
          savedProviders
        });
      } else {
        sendMessageToUI("api-key-status", {
          hasKey: false,
          provider: selectedProvider,
          model: selectedModel,
          savedProviders
        });
      }
    } catch (error) {
      console.error("Error checking API key:", error);
      sendMessageToUI("api-key-status", { hasKey: false, provider: "anthropic" });
    }
  }
  async function handleSaveApiKey(apiKey, model, provider) {
    try {
      const providerId = provider === "anthropic" ? "anthropic" : selectedProvider;
      if (!isValidApiKeyFormat(apiKey, providerId)) {
        const providerObj2 = getProvider(providerId);
        const detected = detectProviderFromKey(apiKey);
        if (detected && detected !== providerId) {
          const detectedObj = getProvider(detected);
          throw new Error(
            `This looks like a ${detectedObj.name} key (${detectedObj.keyPlaceholder}), but ${providerObj2.name} is selected. Switch the AI Provider dropdown to ${detectedObj.name}, or paste a ${providerObj2.name} key (${providerObj2.keyPlaceholder}).`
          );
        }
        const detailed = providerObj2.validateApiKey(apiKey);
        throw new Error(
          detailed.error || `Invalid ${providerObj2.name} API key format. Expected: ${providerObj2.keyPlaceholder}`
        );
      }
      selectedProvider = providerId;
      storedApiKey = apiKey;
      if (model) {
        selectedModel = model;
      }
      await saveProviderConfig(providerId, selectedModel, apiKey);
      console.log(`${providerId} API key and model saved successfully`);
      const providerObj = getProvider(providerId);
      sendMessageToUI("api-key-saved", { success: true, provider: providerId });
      figma.notify(`${providerObj.name} API key saved successfully`, { timeout: 2e3 });
    } catch (error) {
      console.error("Error saving API key:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
      sendMessageToUI("api-key-saved", { success: false, error: errorMessage });
      figma.notify(`Failed to save API key: ${errorMessage}`, { error: true });
    }
  }
  async function handleUpdateProvider(provider, model) {
    try {
      const providerId = provider;
      if (!providerId || !providers[providerId]) {
        return;
      }
      const savedKey = await figma.clientStorage.getAsync(
        STORAGE_KEYS.apiKey(providerId)
      );
      if (!savedKey || !savedKey.trim()) {
        await handleCheckApiKey();
        return;
      }
      selectedProvider = providerId;
      storedApiKey = savedKey;
      if (model) {
        selectedModel = model;
      }
      await saveProviderConfig(providerId, selectedModel, savedKey);
      console.log(`Active provider switched to ${providerId} (${selectedModel})`);
      await handleCheckApiKey();
    } catch (error) {
      console.error("Error switching provider:", error);
      figma.notify("Failed to switch provider", { error: true });
    }
  }
  async function handleUpdateModel(model) {
    try {
      selectedModel = model;
      await saveProviderConfig(selectedProvider, model);
      console.log("Model updated to:", model);
      figma.notify(`Model updated to ${model}`, { timeout: 2e3 });
    } catch (error) {
      console.error("Error updating model:", error);
      figma.notify("Failed to update model", { error: true });
    }
  }
  async function handleEnhancedAnalyze(options) {
    var _a, _b;
    const requestId = options.requestId || `analysis-${Date.now()}`;
    activeAnalysisRequestId = requestId;
    const isStale = () => activeAnalysisRequestId !== requestId;
    try {
      const aiEnabled = !!storedApiKey;
      const selection = figma.currentPage.selection;
      if (selection.length === 0) {
        throw new Error("No component selected. Please select a Figma component to analyze.");
      }
      if (options.batchMode && selection.length > 1) {
        await handleBatchAnalysis(selection, __spreadProps(__spreadValues({}, options), { aiEnabled }), isStale);
        return;
      }
      let selectedNode = selection[0];
      if (selectedNode.type === "INSTANCE") {
        const instance = selectedNode;
        try {
          const mainComponent = await instance.getMainComponentAsync();
          if (mainComponent) {
            figma.notify("Analyzing main component instead of instance...", { timeout: 2e3 });
            selectedNode = mainComponent;
          } else {
            throw new Error("This instance has no main component. Please select a component directly.");
          }
        } catch (error) {
          console.error("Error accessing main component:", error);
          throw new Error("Could not access main component. Please select a component directly.");
        }
      }
      if (selectedNode.type === "COMPONENT" && ((_a = selectedNode.parent) == null ? void 0 : _a.type) === "COMPONENT_SET") {
        const component = selectedNode;
        const parentComponentSet = component.parent;
        figma.notify("Analyzing parent component set to include all variants...", { timeout: 2e3 });
        selectedNode = parentComponentSet;
      }
      if (!isValidNodeForAnalysis(selectedNode)) {
        const componentTypes = /* @__PURE__ */ new Set(["COMPONENT_SET", "COMPONENT", "INSTANCE"]);
        let componentAncestor = null;
        let frameAncestor = null;
        let ancestor = selectedNode.parent;
        while (ancestor && "type" in ancestor) {
          const sceneAncestor = ancestor;
          if (componentTypes.has(sceneAncestor.type) && !componentAncestor) {
            componentAncestor = sceneAncestor;
            break;
          }
          if (!frameAncestor && isValidNodeForAnalysis(sceneAncestor)) {
            frameAncestor = sceneAncestor;
          }
          ancestor = ancestor.parent;
        }
        const bestAncestor = componentAncestor || frameAncestor;
        if (bestAncestor) {
          figma.notify(`Analyzing parent ${bestAncestor.type.toLowerCase()} "${bestAncestor.name}"...`, { timeout: 2e3 });
          selectedNode = bestAncestor;
        }
      }
      if (selectedNode.type === "INSTANCE") {
        const instance = selectedNode;
        try {
          const mainComponent = await instance.getMainComponentAsync();
          if (mainComponent) {
            figma.notify("Analyzing main component instead of instance...", { timeout: 2e3 });
            selectedNode = mainComponent;
          }
        } catch (e) {
        }
      }
      if (selectedNode.type === "COMPONENT" && ((_b = selectedNode.parent) == null ? void 0 : _b.type) === "COMPONENT_SET") {
        const parentComponentSet = selectedNode.parent;
        figma.notify("Analyzing parent component set to include all variants...", { timeout: 2e3 });
        selectedNode = parentComponentSet;
      }
      if (!isValidNodeForAnalysis(selectedNode)) {
        throw new Error("Please select a Frame, Component, Component Set, or Instance to analyze");
      }
      await consistencyEngine.loadDesignSystemsKnowledge();
      const componentContext = await extractComponentContext(selectedNode);
      const enhancedOptions = __spreadProps(__spreadValues({
        batchMode: options.batchMode || false,
        enableAudit: options.enableAudit !== false,
        // Enable by default
        includeTokenAnalysis: options.includeTokenAnalysis !== false
      }, options), {
        // Override with any user-specified options
        enableMCPEnhancement: knowledgeEnabled,
        // Settings switch always wins
        aiEnabled,
        // Always analyze the resolved node (instance → main component, variant →
        // component set, child layer → analyzable ancestor) — the raw selection
        // may point at a node we deliberately walked away from above.
        node: selectedNode
      });
      figma.notify("Performing enhanced analysis with design systems knowledge...", { timeout: 3e3 });
      const result = await processEnhancedAnalysis(
        componentContext,
        storedApiKey || "",
        selectedModel,
        enhancedOptions,
        selectedProvider
      );
      if (isStale()) {
        console.log("\u2139\uFE0F Dropping analysis result \u2014 cancelled or superseded");
        return;
      }
      lastAnalyzedMetadata = result.metadata;
      lastAnalyzedNode = selectedNode;
      const payload = __spreadProps(__spreadValues({}, result), {
        analyzedNodeId: selectedNode.id,
        analyzedNode: {
          id: selectedNode.id,
          name: selectedNode.name,
          type: selectedNode.type
        },
        analyzedAt: Date.now(),
        fromCache: result.fromCache === true,
        // For the "Open in Figma" link in handoff exports (undefined where Figma hides it)
        fileKey: figma.fileKey || null
      });
      sendMessageToUI("enhanced-analysis-result", payload);
      figma.notify(
        result.fromCache ? "Loaded cached analysis (component unchanged)." : "Enhanced analysis complete! Check the results panel.",
        { timeout: 3e3 }
      );
      try {
        await figma.clientStorage.setAsync(LAST_ANALYSIS_STORAGE_KEY, payload);
      } catch (storageError) {
        console.warn("Could not persist last analysis:", storageError);
      }
      await rememberAnalysis(selectedNode, payload);
    } catch (error) {
      console.error("Error during enhanced analysis:", error);
      if (isStale()) return;
      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
      figma.notify(`Analysis failed: ${errorMessage}`, { error: true });
      const structured = error instanceof LLMError ? { code: error.code, statusCode: error.statusCode, retryAfterMs: error.retryAfter } : {};
      sendMessageToUI("analysis-error", __spreadValues({
        error: errorMessage,
        provider: selectedProvider
      }, structured));
    } finally {
      if (activeAnalysisRequestId === requestId) {
        activeAnalysisRequestId = null;
      }
    }
  }
  function toNamingStrategy(value) {
    const strategies = Object.values(NamingStrategy);
    return strategies.includes(value || "") ? value : "semantic" /* SEMANTIC */;
  }
  function resolveNamingTarget() {
    const last = lastAnalyzedNode;
    if (last && !last.removed) return last;
    const selected = figma.currentPage.selection[0];
    if (!selected) {
      throw new Error("No component selected. Analyze a component first.");
    }
    return selected;
  }
  async function handlePreviewNamingStrategy(data) {
    try {
      const node = resolveNamingTarget();
      const strategy = toNamingStrategy(data == null ? void 0 : data.strategy);
      const result = applyNamingConvention(
        node,
        { strategy, prefix: data == null ? void 0 : data.prefix },
        // Semantic renames only fix generic names; convention strategies
        // (BEM/kebab/…) reformat every layer.
        { dryRun: true, onlyGeneric: strategy === "semantic" /* SEMANTIC */ }
      );
      sendMessageToUI("naming-strategy-preview", {
        strategy,
        previews: result.previews.filter((p) => p.willChange),
        errors: result.errors
      });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
      sendMessageToUI("naming-strategy-preview", { strategy: data == null ? void 0 : data.strategy, previews: [], errors: [errorMessage] });
    }
  }
  async function handleApplyNamingStrategy(data) {
    try {
      const node = resolveNamingTarget();
      const strategy = toNamingStrategy(data == null ? void 0 : data.strategy);
      const result = applyNamingConvention(
        node,
        { strategy, prefix: data == null ? void 0 : data.prefix },
        { dryRun: false, onlyGeneric: strategy === "semantic" /* SEMANTIC */ }
      );
      sendMessageToUI("naming-strategy-applied", {
        strategy,
        renamed: result.renamed,
        skipped: result.skipped,
        errors: result.errors
      });
      figma.notify(`Renamed ${result.renamed} layer${result.renamed === 1 ? "" : "s"} (${strategy})`, { timeout: 3e3 });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
      sendMessageToUI("naming-strategy-applied", { strategy: data == null ? void 0 : data.strategy, renamed: 0, skipped: 0, errors: [errorMessage] });
    }
  }
  async function handlePreviewBatchFix(data) {
    const resolutions = {};
    try {
      for (const fix of (data == null ? void 0 : data.fixes) || []) {
        if (!fix.propertyPath || !fix.newValue) continue;
        const key = `${fix.newValue}|${fix.propertyPath}`;
        if (key in resolutions) continue;
        try {
          const isColorProperty = /^(fills|strokes)(\[\d+\])?$/.test(fix.propertyPath);
          let matches;
          if (isColorProperty) {
            matches = await findMatchingColorVariable(fix.newValue, 0.1, colorFieldFromPropertyPath(fix.propertyPath));
          } else {
            const pixelValue = parseFloat(fix.newValue);
            matches = isNaN(pixelValue) ? [] : await findBestMatchingVariable(pixelValue, fix.propertyPath, 2);
          }
          resolutions[key] = matches.length > 0 ? {
            tokenId: matches[0].variableId,
            tokenName: matches[0].variableName,
            collectionName: matches[0].collectionName
          } : null;
        } catch (e) {
          resolutions[key] = null;
        }
      }
      sendMessageToUI("batch-fix-preview", { resolutions });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
      sendMessageToUI("batch-fix-preview", { resolutions, error: errorMessage });
    }
  }
  async function handleRestoreLastAnalysis() {
    try {
      const saved = await figma.clientStorage.getAsync(LAST_ANALYSIS_STORAGE_KEY);
      if (!saved) {
        sendMessageToUI("restore-unavailable", {});
        return;
      }
      sendMessageToUI("enhanced-analysis-result", __spreadProps(__spreadValues({}, saved), { restored: true }));
    } catch (error) {
      console.warn("Could not restore last analysis:", error);
      sendMessageToUI("restore-unavailable", {});
    }
  }
  async function handleRefreshTokens() {
    try {
      const node = lastAnalyzedNode && !lastAnalyzedNode.removed ? lastAnalyzedNode : figma.currentPage.selection[0];
      if (!node) {
        throw new Error("No component to refresh. Select the component and re-analyze.");
      }
      const tokens2 = await extractDesignTokensFromNode(node);
      await enrichTokensWithMatches(tokens2);
      sendMessageToUI("tokens-refreshed", { tokens: tokens2, analyzedNodeId: node.id });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
      sendMessageToUI("tokens-refresh-error", { error: errorMessage });
    }
  }
  async function handleAnalyzeComponent() {
    await handleEnhancedAnalyze({ batchMode: false });
  }
  async function handleBatchAnalysis(nodes, options, isStale) {
    const results = [];
    const aiEnabled = options.aiEnabled !== false && !!storedApiKey;
    await consistencyEngine.loadDesignSystemsKnowledge();
    const analyzable = nodes.filter(isValidNodeForAnalysis);
    for (const node of nodes) {
      if (isStale()) {
        figma.notify(`Batch analysis stopped after ${results.length} of ${analyzable.length} components`, { timeout: 3e3 });
        return;
      }
      if (isValidNodeForAnalysis(node)) {
        sendMessageToUI("analysis-progress", {
          step: analyzable.indexOf(node) + 1,
          total: analyzable.length,
          label: `Analyzing ${node.name}`
        });
        try {
          const componentContext = await extractComponentContext(node);
          const tokenAnalysis = await extractDesignTokensFromNode(node);
          const allTokens = [
            ...tokenAnalysis.colors,
            ...tokenAnalysis.spacing,
            ...tokenAnalysis.typography,
            ...tokenAnalysis.effects,
            ...tokenAnalysis.borders
          ];
          const componentHash = consistencyEngine.generateComponentHash(componentContext, allTokens) + (aiEnabled ? "" : ":local");
          const cachedAnalysis = consistencyEngine.getCachedAnalysis(componentHash);
          if (cachedAnalysis) {
            console.log(`\u2705 Using cached analysis for ${node.name}`);
            results.push({
              node: node.name,
              success: true,
              data: cachedAnalysis.result.metadata,
              cached: true
            });
            continue;
          }
          let enhancedData = {};
          let aiNote = aiEnabled ? void 0 : "no API key saved";
          if (aiEnabled) {
            const deterministicPrompt = consistencyEngine.createDeterministicPrompt(componentContext);
            const ai = await runAIExtraction(selectedProvider, storedApiKey, deterministicPrompt, selectedModel);
            aiNote = ai.error;
            enhancedData = filterDevelopmentRecommendations(ai.data);
          }
          let result = await processAnalysisResult(enhancedData, componentContext, { batchMode: true, node, aiEnabled }, {
            tokens: tokenAnalysis
          });
          result.aiEnabled = aiEnabled;
          if (aiNote) result.aiNote = aiNote;
          const isConsistent = consistencyEngine.validateAnalysisConsistency(result, componentContext);
          if (!isConsistent) {
            result = consistencyEngine.applyConsistencyCorrections(result, componentContext);
          }
          consistencyEngine.cacheAnalysis(componentHash, result);
          results.push({
            node: node.name,
            success: true,
            data: result.metadata,
            cached: false
          });
        } catch (error) {
          results.push({
            node: node.name,
            success: false,
            error: error instanceof Error ? error.message : "Analysis failed"
          });
        }
      }
    }
    const cachedCount = results.filter((r) => r.success && r.cached).length;
    const analyzedCount = results.filter((r) => r.success && !r.cached).length;
    sendMessageToUI("batch-analysis-result", { results });
    figma.notify(`Batch analysis complete: ${analyzedCount} analyzed, ${cachedCount} from cache`, { timeout: 3e3 });
  }
  async function handleClearApiKey() {
    try {
      storedApiKey = null;
      await clearProviderKey(selectedProvider);
      await figma.clientStorage.setAsync("claude-api-key", "");
      const providerName = getProvider(selectedProvider).name;
      sendMessageToUI("api-key-cleared", { success: true });
      figma.notify(`${providerName} API key cleared`, { timeout: 2e3 });
    } catch (error) {
      console.error("Error clearing API key:", error);
    }
  }
  async function handleChatMessage(data) {
    try {
      console.log("Processing chat message:", data.message);
      if (!storedApiKey) {
        const providerName = getProvider(selectedProvider).name;
        throw new Error(`API key not found. Please save your ${providerName} API key first.`);
      }
      sendMessageToUI("chat-response-loading", { isLoading: true });
      const componentContext = getCurrentComponentContext();
      const mcpResponse = await queryDesignSystemsMCP(data.message);
      const enhancedPrompt = createChatPromptWithContext(data.message, mcpResponse, data.history, componentContext);
      const llmResponse = await callProvider(selectedProvider, storedApiKey, {
        prompt: enhancedPrompt,
        model: selectedModel,
        maxTokens: 4096,
        temperature: 0.7
      });
      const chatResponse = {
        message: llmResponse.content,
        sources: mcpResponse.sources || []
      };
      sendMessageToUI("chat-response", { response: chatResponse });
    } catch (error) {
      console.error("Error handling chat message:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
      sendMessageToUI("chat-error", { error: errorMessage });
    }
  }
  async function handleClearChatHistory() {
    try {
      sendMessageToUI("chat-history-cleared", { success: true });
      figma.notify("Chat history cleared", { timeout: 2e3 });
    } catch (error) {
      console.error("Error clearing chat history:", error);
    }
  }
  async function handleSelectNode(data) {
    try {
      console.log("\u{1F3AF} Attempting to select node:", data.nodeId);
      const node = await figma.getNodeByIdAsync(data.nodeId);
      if (!node) {
        console.warn("\u26A0\uFE0F Node not found:", data.nodeId);
        figma.notify("Node not found - it may have been deleted or moved", { error: true });
        return;
      }
      if (!isNodeOnCurrentPage(node)) {
        console.warn("\u26A0\uFE0F Node is not on current page:", data.nodeId);
        figma.notify("Node is on a different page", { error: true });
        return;
      }
      figma.currentPage.selection = [node];
      figma.viewport.scrollAndZoomIntoView([node]);
      console.log("\u2705 Successfully selected and zoomed to node:", node.name);
      figma.notify(`Selected "${node.name}"`, { timeout: 2e3 });
    } catch (error) {
      console.error("Error selecting node:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
      figma.notify(`Failed to select node: ${errorMessage}`, { error: true });
    }
  }
  function isNodeOnCurrentPage(node) {
    try {
      let currentNode = node;
      const maxDepth = 50;
      let depth = 0;
      while (currentNode && currentNode.parent && depth < maxDepth) {
        currentNode = currentNode.parent;
        depth++;
        if (currentNode === figma.currentPage) {
          return true;
        }
      }
      if (currentNode === figma.currentPage) {
        return true;
      }
      if (node.parent === figma.currentPage) {
        return true;
      }
      return false;
    } catch (error) {
      console.warn("Error checking node page:", error);
      return false;
    }
  }
  async function queryDesignSystemsMCP(query) {
    var _a;
    if (!knowledgeEnabled) return { sources: [] };
    try {
      console.log("\u{1F50D} Querying MCP for chat:", query);
      const mcpServerUrl = ((_a = consistencyEngine["config"]) == null ? void 0 : _a.mcpServerUrl) || "https://design-systems-mcp.southleft-llc.workers.dev/mcp";
      const searchPromises = [
        // General design knowledge search
        searchMCPKnowledge(mcpServerUrl, query, { category: "general", limit: 3 }),
        // Component-specific search if the query mentions components
        query.toLowerCase().includes("component") ? searchMCPKnowledge(mcpServerUrl, query, { category: "components", limit: 2 }) : Promise.resolve({ results: [] }),
        // Token-specific search if the query mentions tokens/design tokens
        query.toLowerCase().includes("token") || query.toLowerCase().includes("design token") ? searchMCPKnowledge(mcpServerUrl, query, { category: "tokens", limit: 2 }) : Promise.resolve({ results: [] })
      ];
      const results = await Promise.allSettled(searchPromises);
      const allSources = [];
      results.forEach((result) => {
        if (result.status === "fulfilled" && result.value.results) {
          allSources.push(...result.value.results);
        }
      });
      console.log(`\u2705 Found ${allSources.length} relevant sources for chat query`);
      return { sources: allSources.slice(0, 5) };
    } catch (error) {
      console.warn("\u26A0\uFE0F MCP query failed for chat:", error);
      return { sources: [] };
    }
  }
  async function searchMCPKnowledge(serverUrl, query, options = {}) {
    const searchPayload = {
      jsonrpc: "2.0",
      id: Math.floor(Math.random() * 1e3) + 100,
      method: "tools/call",
      params: {
        name: "search_design_knowledge",
        arguments: __spreadValues({
          query,
          limit: options.limit || 5
        }, options.category && { category: options.category })
      }
    };
    const response = await fetch(serverUrl, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(searchPayload)
    });
    if (!response.ok) {
      throw new Error(`MCP search failed: ${response.status}`);
    }
    const result = await response.json();
    if (result.result && result.result.content) {
      return {
        results: result.result.content.map((item) => ({
          title: item.title || "Design System Knowledge",
          content: item.content || item.description || "",
          category: item.category || "general"
        }))
      };
    }
    return { results: [] };
  }
  function getCurrentComponentContext() {
    try {
      const lastMetadata = lastAnalyzedMetadata;
      const lastNode = lastAnalyzedNode;
      if (!lastMetadata && !lastNode) {
        return null;
      }
      const context = {
        hasCurrentComponent: true,
        timestamp: Date.now()
      };
      if (lastNode) {
        context.component = {
          name: lastNode.name,
          type: lastNode.type,
          id: lastNode.id
        };
        const selection = figma.currentPage.selection;
        if (selection.length > 0) {
          context.selection = {
            count: selection.length,
            types: selection.map((node) => node.type),
            names: selection.map((node) => node.name)
          };
        }
      }
      if (lastMetadata) {
        context.analysis = {
          component: lastMetadata.component,
          description: lastMetadata.description,
          props: lastMetadata.props || [],
          states: lastMetadata.states || [],
          accessibility: lastMetadata.accessibility,
          audit: lastMetadata.audit,
          mcpReadiness: lastMetadata.mcpReadiness
        };
      }
      return context;
    } catch (error) {
      console.warn("Failed to get component context:", error);
      return null;
    }
  }
  function createChatPromptWithContext(userMessage, mcpResponse, history, componentContext) {
    let conversationContext = "";
    if (history.length > 0) {
      conversationContext = "\n**Previous Conversation:**\n";
      const recentMessages = history.slice(-6);
      recentMessages.forEach((msg) => {
        conversationContext += `${msg.role === "user" ? "User" : "Assistant"}: ${msg.content}
`;
      });
      conversationContext += "\n";
    }
    let currentComponentContext = "";
    if (componentContext && componentContext.hasCurrentComponent) {
      currentComponentContext = "\n**Current Component Context:**\n";
      if (componentContext.component) {
        currentComponentContext += `- Currently analyzing: ${componentContext.component.name} (${componentContext.component.type})
`;
      }
      if (componentContext.selection) {
        currentComponentContext += `- Selected: ${componentContext.selection.count} item(s) - ${componentContext.selection.names.join(", ")}
`;
      }
      if (componentContext.analysis) {
        currentComponentContext += `- Component: ${componentContext.analysis.component}
`;
        currentComponentContext += `- Description: ${componentContext.analysis.description}
`;
        if (componentContext.analysis.props && componentContext.analysis.props.length > 0) {
          currentComponentContext += `- Properties: ${componentContext.analysis.props.map((p) => typeof p === "string" ? p : p.name).join(", ")}
`;
        }
        if (componentContext.analysis.states && componentContext.analysis.states.length > 0) {
          currentComponentContext += `- States: ${componentContext.analysis.states.join(", ")}
`;
        }
        if (componentContext.analysis.audit) {
          const issues = [
            ...componentContext.analysis.audit.accessibilityIssues || [],
            ...componentContext.analysis.audit.namingIssues || [],
            ...componentContext.analysis.audit.consistencyIssues || []
          ];
          if (issues.length > 0) {
            currentComponentContext += `- Current Issues: ${issues.slice(0, 3).join("; ")}${issues.length > 3 ? "..." : ""}
`;
          }
        }
        if (componentContext.analysis.mcpReadiness) {
          currentComponentContext += `- MCP Readiness Score: ${componentContext.analysis.mcpReadiness.score || "Not scored"}
`;
        }
      }
      currentComponentContext += "\n";
    }
    let knowledgeContext = "";
    if (mcpResponse.sources && mcpResponse.sources.length > 0) {
      knowledgeContext = "\n**Relevant Design Systems Knowledge:**\n";
      mcpResponse.sources.forEach((source, index) => {
        knowledgeContext += `
${index + 1}. **${source.title}** (${source.category})
${source.content}
`;
      });
      knowledgeContext += "\n";
    }
    const hasComponentContext = componentContext && componentContext.hasCurrentComponent;
    return WRITING_STYLE + `You are a specialized design systems assistant with access to comprehensive design systems knowledge. You're helping a user with their Figma plugin for design system analysis.

${conversationContext}**Current User Question:** ${userMessage}

${currentComponentContext}${knowledgeContext}**Instructions:**
1. ${hasComponentContext ? "The user is currently working on a specific component in Figma. Use the component context above to provide specific, actionable advice about their current work." : "Provide helpful, accurate answers based on the design systems knowledge provided"}
2. ${hasComponentContext ? 'If they ask about "this component" or "my component", refer to the current component context provided above' : "If you need context about a specific component, suggest they select and analyze a component first"}
3. Be conversational and practical in your responses
4. When discussing components, tokens, or patterns, provide specific guidance
5. If referencing the knowledge sources, mention them naturally in your response
6. Keep responses focused and actionable
7. If the user is asking about Figma-specific functionality, provide relevant plugin or design workflow advice
8. ${hasComponentContext ? "Help them improve their current component by addressing any issues mentioned in the analysis context" : "Provide general design systems guidance"}

${hasComponentContext ? "Since you have context about their current component, prioritize advice that directly applies to what they're working on." : "If the user wants component-specific advice, suggest they select and analyze a component in Figma first."}

Respond naturally and helpfully to the user's question.`;
  }
  async function initializePlugin() {
    var _a;
    try {
      const config = await loadProviderConfig();
      selectedProvider = config.providerId;
      selectedModel = config.modelId;
      if (config.apiKey) {
        storedApiKey = config.apiKey;
        sendMessageToUI("api-key-status", {
          hasKey: true,
          provider: selectedProvider,
          model: selectedModel
        });
      } else {
        sendMessageToUI("api-key-status", {
          hasKey: false,
          provider: selectedProvider,
          model: selectedModel
        });
      }
      console.log(`Plugin initialized with provider: ${selectedProvider}, model: ${selectedModel}`);
      const notifySelectionChange = () => {
        const selection = figma.currentPage.selection;
        const components = selection.filter((node) => isValidNodeForAnalysis(node)).map((node) => ({ id: node.id, name: node.name, type: node.type }));
        const hasAnalyzableAncestor = (node) => {
          let ancestor = node.parent;
          while (ancestor && "type" in ancestor) {
            const sceneAncestor = ancestor;
            if (isValidNodeForAnalysis(sceneAncestor)) return true;
            ancestor = ancestor.parent;
          }
          return false;
        };
        const first = selection[0];
        const primary = first ? {
          id: first.id,
          name: first.name,
          type: first.type,
          isValid: isValidNodeForAnalysis(first) || hasAnalyzableAncestor(first)
        } : null;
        sendMessageToUI("batch-selection-update", {
          components,
          primary,
          count: selection.length
        });
        void showRememberedAnalysis(activeAnalysisRequestId !== null);
      };
      figma.on("selectionchange", notifySelectionChange);
      notifySelectionChange();
      try {
        const saved = await figma.clientStorage.getAsync(LAST_ANALYSIS_STORAGE_KEY);
        if (saved && ((_a = saved.analyzedNode) == null ? void 0 : _a.name)) {
          sendMessageToUI("last-analysis-available", {
            nodeName: saved.analyzedNode.name,
            analyzedAt: saved.analyzedAt || null
          });
        }
      } catch (storageError) {
        console.warn("Could not check for saved analysis:", storageError);
      }
      console.log("\u{1F504} Initializing design systems knowledge...");
      loadKnowledgePref().then(() => consistencyEngine.loadDesignSystemsKnowledge()).then(() => {
        console.log("\u2705 Design systems knowledge loaded successfully");
      }).catch((error) => {
        console.warn("\u26A0\uFE0F Failed to load design systems knowledge, using fallback:", error);
      });
      console.log("Plugin initialized successfully");
    } catch (error) {
      console.error("Error initializing plugin:", error);
    }
  }
  async function handlePreviewFix(data) {
    try {
      const node = await figma.getNodeByIdAsync(data.nodeId);
      if (!node || !("type" in node)) {
        sendMessageToUI("fix-preview", {
          success: false,
          error: "Node not found or is not a valid scene node"
        });
        return;
      }
      const sceneNode = node;
      let preview = null;
      if (data.type === "token") {
        if (!data.propertyPath) {
          sendMessageToUI("fix-preview", {
            success: false,
            error: "Property path is required for token fixes"
          });
          return;
        }
        const matches = data.propertyPath.match(/^(fills|strokes)(\[(\d+)\])?$/);
        if (matches) {
          const normalizedPath = matches[2] ? data.propertyPath : `${matches[1]}[0]`;
          const colorMatches = await findMatchingColorVariable(data.suggestedValue || "", 0.1, colorFieldFromPropertyPath(data.propertyPath));
          if (colorMatches.length > 0) {
            preview = await previewFix(sceneNode, normalizedPath, colorMatches[0].variableId);
          }
        } else {
          const pixelValue = parseFloat(data.suggestedValue || "0");
          const spacingMatches = await findBestMatchingVariable(pixelValue, data.propertyPath || "", 2);
          if (spacingMatches.length > 0) {
            preview = await previewFix(sceneNode, data.propertyPath, spacingMatches[0].variableId);
          }
        }
        if (preview) {
          const fixPreview = preview;
          sendMessageToUI("fix-preview", {
            success: true,
            type: "token",
            nodeId: fixPreview.nodeId,
            nodeName: fixPreview.nodeName,
            propertyPath: fixPreview.propertyPath,
            beforeValue: fixPreview.beforeValue,
            afterValue: fixPreview.afterValue,
            tokenId: fixPreview.tokenId,
            tokenName: fixPreview.tokenName
          });
        } else {
          sendMessageToUI("fix-preview", {
            success: false,
            error: "No matching token found. Add a variable with this value to your design tokens to enable auto-fix."
          });
        }
      } else if (data.type === "naming") {
        const suggestedName = data.suggestedValue || suggestLayerName(sceneNode);
        preview = previewRename(sceneNode, suggestedName);
        sendMessageToUI("fix-preview", { success: true, preview });
      } else {
        sendMessageToUI("fix-preview", {
          success: false,
          error: `Unknown fix type: ${data.type}`
        });
      }
    } catch (error) {
      console.error("Error previewing fix:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
      sendMessageToUI("fix-preview", { success: false, error: errorMessage });
    }
  }
  async function handleApplyTokenFix(data) {
    try {
      const node = await figma.getNodeByIdAsync(data.nodeId);
      if (!node || !("type" in node)) {
        sendMessageToUI("fix-applied", {
          success: false,
          error: "Node not found or is not a valid scene node"
        });
        figma.notify("Failed to apply fix: Node not found", { error: true });
        return;
      }
      const sceneNode = node;
      if (!data.propertyPath) {
        sendMessageToUI("fix-applied", {
          success: false,
          error: "Property path is required for token fixes"
        });
        figma.notify("Failed to apply fix: Property path missing", { error: true });
        return;
      }
      if (!data.tokenId) {
        sendMessageToUI("fix-applied", {
          success: false,
          error: "Token ID is required for token fixes"
        });
        figma.notify("Failed to apply fix: Token ID missing", { error: true });
        return;
      }
      let result;
      const isColorProperty = /^(fills|strokes)(\[\d+\])?$/.test(data.propertyPath);
      const normalizedPath = isColorProperty && !/\[\d+\]$/.test(data.propertyPath) ? `${data.propertyPath}[0]` : data.propertyPath;
      if (isColorProperty) {
        result = await applyColorFix(sceneNode, normalizedPath, data.tokenId);
      } else {
        result = await applySpacingFix(sceneNode, data.propertyPath, data.tokenId);
      }
      sendMessageToUI("fix-applied", __spreadProps(__spreadValues({}, result), {
        fixType: "token",
        nodeId: data.nodeId,
        propertyPath: data.propertyPath
      }));
      if (result.success) {
        figma.notify(`Applied token to ${sceneNode.name}`, { timeout: 2e3 });
      } else {
        figma.notify(`Failed to apply token: ${result.error || result.message}`, { error: true });
      }
    } catch (error) {
      console.error("Error applying token fix:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
      sendMessageToUI("fix-applied", { success: false, error: errorMessage, fixType: "token", nodeId: data.nodeId });
      figma.notify(`Failed to apply fix: ${errorMessage}`, { error: true });
    }
  }
  async function handleApplyNamingFix(data) {
    try {
      const node = await figma.getNodeByIdAsync(data.nodeId);
      if (!node || !("type" in node)) {
        sendMessageToUI("fix-applied", {
          success: false,
          error: "Node not found or is not a valid scene node"
        });
        figma.notify("Failed to rename: Node not found", { error: true });
        return;
      }
      const sceneNode = node;
      const newName = data.newValue || suggestLayerName(sceneNode);
      const oldName = sceneNode.name;
      if (oldName === newName) {
        sendMessageToUI("fix-applied", {
          success: true,
          fixType: "naming",
          nodeId: data.nodeId,
          message: `Layer already named "${newName}"`,
          oldName,
          newName
        });
        figma.notify(`Layer already named "${newName}"`, { timeout: 2e3 });
        return;
      }
      const success = renameLayer(sceneNode, newName);
      const result = {
        success,
        fixType: "naming",
        nodeId: data.nodeId,
        message: success ? `Renamed "${oldName}" to "${newName}"` : `Failed to rename layer`,
        oldName,
        newName: success ? newName : oldName
      };
      sendMessageToUI("fix-applied", result);
      if (success) {
        figma.notify(`Renamed "${oldName}" to "${newName}"`, { timeout: 2e3 });
      } else {
        figma.notify("Failed to rename layer", { error: true });
      }
    } catch (error) {
      console.error("Error applying naming fix:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
      sendMessageToUI("fix-applied", { success: false, error: errorMessage });
      figma.notify(`Failed to rename: ${errorMessage}`, { error: true });
    }
  }
  async function handleApplyBatchFix(data) {
    try {
      const results = [];
      let successCount = 0;
      let errorCount = 0;
      let processedCount = 0;
      const totalFixes = data.fixes.length;
      for (const fix of data.fixes) {
        processedCount++;
        sendMessageToUI("batch-fix-progress", { current: processedCount, total: totalFixes });
        try {
          const node = await figma.getNodeByIdAsync(fix.nodeId);
          if (!node || !("type" in node)) {
            results.push({
              nodeId: fix.nodeId,
              success: false,
              message: "Node not found",
              error: "Node not found or is not a valid scene node",
              fixType: fix.type
            });
            errorCount++;
            continue;
          }
          const sceneNode = node;
          if (fix.type === "token") {
            if (!fix.propertyPath) {
              results.push({
                nodeId: fix.nodeId,
                success: false,
                message: "Missing property path",
                error: "Token fixes require a propertyPath",
                fixType: "token"
              });
              errorCount++;
              continue;
            }
            let tokenId = fix.tokenId;
            const isColorProperty = /^(fills|strokes)(\[\d+\])?$/.test(fix.propertyPath);
            if (isColorProperty && !/\[\d+\]$/.test(fix.propertyPath)) {
              fix.propertyPath = `${fix.propertyPath}[0]`;
            }
            if (!tokenId && fix.newValue) {
              try {
                if (isColorProperty) {
                  const colorMatches = await findMatchingColorVariable(fix.newValue, 0.1, colorFieldFromPropertyPath(fix.propertyPath));
                  if (colorMatches.length > 0) {
                    tokenId = colorMatches[0].variableId;
                  }
                } else {
                  const pixelValue = parseFloat(fix.newValue);
                  if (!isNaN(pixelValue)) {
                    const spacingMatches = await findBestMatchingVariable(pixelValue, fix.propertyPath || "", 2);
                    if (spacingMatches.length > 0) {
                      tokenId = spacingMatches[0].variableId;
                    }
                  }
                }
              } catch (matchError) {
                console.warn("Could not find matching variable:", matchError);
              }
            }
            if (!tokenId) {
              results.push({
                nodeId: fix.nodeId,
                success: false,
                message: "No matching token \u2014 add a variable for this value to your design tokens",
                error: "No matching design token variable found. Add a variable with this value to enable auto-fix.",
                fixType: "token"
              });
              errorCount++;
              continue;
            }
            let result;
            if (isColorProperty) {
              result = await applyColorFix(sceneNode, fix.propertyPath, tokenId);
            } else {
              result = await applySpacingFix(sceneNode, fix.propertyPath, tokenId);
            }
            results.push({
              nodeId: fix.nodeId,
              success: result.success,
              message: result.message,
              error: result.error,
              fixType: "token",
              propertyPath: fix.propertyPath
            });
            if (result.success) {
              successCount++;
            } else {
              errorCount++;
            }
          } else if (fix.type === "naming") {
            const newName = fix.newValue || suggestLayerName(sceneNode);
            const oldName = sceneNode.name;
            const success = renameLayer(sceneNode, newName);
            results.push({
              nodeId: fix.nodeId,
              success,
              message: success ? `Renamed "${oldName}" to "${newName}"` : "Failed to rename layer",
              newName: success ? newName : oldName,
              fixType: "naming"
            });
            if (success) {
              successCount++;
            } else {
              errorCount++;
            }
          } else {
            results.push({
              nodeId: fix.nodeId,
              success: false,
              message: `Unknown fix type: ${fix.type}`,
              error: `Unsupported fix type: ${fix.type}`,
              fixType: fix.type
            });
            errorCount++;
          }
        } catch (error) {
          const errorMessage = error instanceof Error ? error.message : "Unknown error";
          results.push({
            nodeId: fix.nodeId,
            success: false,
            message: "Error applying fix",
            error: errorMessage
          });
          errorCount++;
        }
      }
      let stateCount = 0;
      if (data.states && data.states.items.length > 0) {
        stateCount = data.states.items.length;
        const target = await figma.getNodeByIdAsync(data.states.nodeId);
        const stateResults = await createMissingStates(target, data.states.items, figmaStateDeps);
        for (const r of stateResults) {
          results.push({ nodeId: r.nodeId || data.states.nodeId, success: r.success, message: r.message, fixType: "state" });
          if (r.success) successCount++;
          else errorCount++;
        }
      }
      const summary = {
        total: data.fixes.length + stateCount,
        success: successCount,
        errors: errorCount,
        results
      };
      sendMessageToUI("batch-fix-applied", summary);
      const noMatchErrors = results.filter((r) => {
        var _a;
        return !r.success && ((_a = r.message) == null ? void 0 : _a.includes("No matching token"));
      });
      const hasOnlyNoMatchErrors = errorCount > 0 && noMatchErrors.length === errorCount;
      if (errorCount === 0) {
        figma.notify(`Applied ${successCount} fix${successCount !== 1 ? "es" : ""} successfully`, { timeout: 2e3 });
      } else if (successCount > 0 && hasOnlyNoMatchErrors) {
        figma.notify(`Applied ${successCount} fix${successCount !== 1 ? "es" : ""}. ${errorCount} skipped (no matching tokens).`, { timeout: 3e3 });
      } else if (successCount > 0) {
        figma.notify(`Applied ${successCount} fix${successCount !== 1 ? "es" : ""}, ${errorCount} failed`, { timeout: 3e3 });
      } else if (hasOnlyNoMatchErrors) {
        figma.notify(`No matching tokens found for ${errorCount} value${errorCount !== 1 ? "s" : ""}. Add matching variables to your design tokens.`, { error: true, timeout: 4e3 });
      } else {
        figma.notify(`Failed to apply ${errorCount} fix${errorCount !== 1 ? "es" : ""}`, { error: true });
      }
    } catch (error) {
      console.error("Error applying batch fixes:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
      sendMessageToUI("batch-fix-applied", {
        total: data.fixes.length,
        success: 0,
        errors: data.fixes.length,
        error: errorMessage
      });
      figma.notify(`Batch fix failed: ${errorMessage}`, { error: true });
    }
  }
  async function handleUpdateDescription(data) {
    try {
      const node = await figma.getNodeByIdAsync(data.nodeId);
      if (!node) {
        sendMessageToUI("description-updated", {
          success: false,
          error: "Node not found"
        });
        figma.notify("Failed to update description: Node not found", { error: true });
        return;
      }
      if (node.type !== "COMPONENT" && node.type !== "COMPONENT_SET") {
        sendMessageToUI("description-updated", {
          success: false,
          error: "Node is not a component or component set"
        });
        figma.notify("Description can only be set on components", { error: true });
        return;
      }
      const componentNode = node;
      const oldDescription = componentNode.description;
      componentNode.description = data.description;
      sendMessageToUI("description-updated", {
        success: true,
        oldDescription,
        newDescription: data.description
      });
      figma.notify("Component description updated", { timeout: 2e3 });
    } catch (error) {
      console.error("Error updating description:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
      sendMessageToUI("description-updated", {
        success: false,
        error: errorMessage
      });
      figma.notify(`Failed to update description: ${errorMessage}`, { error: true });
    }
  }
  function propertyNameTokens(value) {
    const stripped = String(value != null ? value : "").replace(/^(show|has|is|enable|with)(?=[A-Z_\- ])/i, "");
    return stripped.replace(/([a-z0-9])([A-Z])/g, "$1 $2").split(/[^a-zA-Z0-9]+/).map((t) => t.toLowerCase()).filter((t) => t.length >= 3 && t !== "default");
  }
  function nameMatchesTokens(name, tokens2) {
    const nameLower = name.toLowerCase();
    return tokens2.some((t) => nameLower.includes(t));
  }
  async function handleAddComponentProperty(data) {
    try {
      const { nodeId, propertyName, propertyType, defaultValue } = data;
      const node = await figma.getNodeByIdAsync(nodeId);
      if (!node) {
        sendMessageToUI("property-added", {
          success: false,
          propertyName,
          message: "Node not found"
        });
        figma.notify("Node not found", { error: true });
        return;
      }
      let targetNode = null;
      if (node.type === "COMPONENT") {
        const component = node;
        if (component.parent && component.parent.type === "COMPONENT_SET") {
          targetNode = component.parent;
        } else {
          targetNode = component;
        }
      } else if (node.type === "COMPONENT_SET") {
        targetNode = node;
      } else if (node.type === "INSTANCE") {
        const mainComponent = await node.getMainComponentAsync();
        if (mainComponent) {
          if (mainComponent.parent && mainComponent.parent.type === "COMPONENT_SET") {
            targetNode = mainComponent.parent;
          } else {
            targetNode = mainComponent;
          }
        }
      }
      if (!targetNode) {
        sendMessageToUI("property-added", {
          success: false,
          propertyName,
          message: "Selected node is not a component"
        });
        figma.notify("Selected node is not a component", { error: true });
        return;
      }
      const existingDefs = targetNode.componentPropertyDefinitions;
      for (const key of Object.keys(existingDefs)) {
        const baseName = key.replace(/#\d+:\d+$/, "");
        if (baseName.toLowerCase() === propertyName.toLowerCase()) {
          sendMessageToUI("property-added", {
            success: false,
            propertyName,
            message: `Property "${propertyName}" already exists`
          });
          figma.notify(`Property "${propertyName}" already exists`, { error: true });
          return;
        }
      }
      const typeKey = propertyType.toLowerCase().replace(/[^a-z]/g, "");
      let figmaType;
      switch (typeKey) {
        case "boolean":
          figmaType = "BOOLEAN";
          break;
        case "text":
          figmaType = "TEXT";
          break;
        case "slot":
        case "instanceswap":
          figmaType = "INSTANCE_SWAP";
          break;
        case "variant":
          figmaType = "VARIANT";
          break;
        default:
          figmaType = "TEXT";
      }
      const variantRoots = targetNode.type === "COMPONENT_SET" ? targetNode.children.filter((c) => c.type === "COMPONENT") : [targetNode];
      const matchTokens = [
        ...propertyNameTokens(propertyName),
        ...propertyNameTokens(defaultValue)
      ];
      if (figmaType === "VARIANT") {
        sendMessageToUI("property-added", {
          success: false,
          propertyName,
          message: `Variant and state properties aren't added automatically \u2014 each value needs a designed variant in the component set, so RubyLint leaves that to you. Use this recommendation as guidance and add variants manually in Figma.`
        });
        return;
      }
      let resolvedDefault = defaultValue;
      let swapCandidateName = null;
      if (figmaType === "INSTANCE_SWAP") {
        let candidate = null;
        for (const root of variantRoots) {
          const instances = root.findAll((n) => n.type === "INSTANCE");
          candidate = instances.find((inst) => nameMatchesTokens(inst.name, matchTokens)) || null;
          if (candidate) break;
        }
        if (!candidate) {
          sendMessageToUI("property-added", {
            success: false,
            propertyName,
            message: `Couldn't add "${propertyName}": an instance-swap property has to control a nested instance, and no instance matching "${matchTokens.join('", "')}" exists in this component. Add the instance (e.g. an action button) first, then re-add the property.`
          });
          figma.notify(`No nested instance found for "${propertyName}"`, { error: true });
          return;
        }
        const mainComponent = await candidate.getMainComponentAsync();
        if (!mainComponent) {
          sendMessageToUI("property-added", {
            success: false,
            propertyName,
            message: `Couldn't add "${propertyName}": the matching instance "${candidate.name}" has no accessible main component.`
          });
          return;
        }
        resolvedDefault = mainComponent.id;
        swapCandidateName = candidate.name;
      }
      if (figmaType === "BOOLEAN") {
        resolvedDefault = /^(true|yes|on|1)$/i.test(String(defaultValue).trim());
      }
      const propertyKey = targetNode.addComponentProperty(propertyName, figmaType, resolvedDefault);
      let boundLayerName = null;
      let boundCount = 0;
      for (const root of variantRoots) {
        let match = null;
        if (figmaType === "TEXT") {
          match = root.findOne((n) => n.type === "TEXT" && nameMatchesTokens(n.name, matchTokens));
        } else if (figmaType === "BOOLEAN") {
          match = root.findOne((n) => nameMatchesTokens(n.name, matchTokens));
        } else if (figmaType === "INSTANCE_SWAP" && swapCandidateName) {
          match = root.findOne((n) => n.type === "INSTANCE" && n.name === swapCandidateName);
        }
        if (!match) continue;
        const refs = __spreadValues({}, match.componentPropertyReferences || {});
        if (figmaType === "BOOLEAN") {
          refs.visible = propertyKey;
        } else if (figmaType === "TEXT") {
          refs.characters = propertyKey;
        } else {
          refs.mainComponent = propertyKey;
        }
        match.componentPropertyReferences = refs;
        boundLayerName = match.name;
        boundCount++;
      }
      let bindingNote;
      if (boundCount > 0) {
        const kind = figmaType === "BOOLEAN" ? "visibility" : figmaType === "TEXT" ? "text" : "swap target";
        bindingNote = ` and bound to the ${kind} of "${boundLayerName}"${variantRoots.length > 1 ? ` in ${boundCount}/${variantRoots.length} variants` : ""}`;
      } else {
        bindingNote = `, but no layer matching "${matchTokens.join('", "')}" exists to bind it to \u2014 it will show as unused until you attach it to a layer (or create that layer first)`;
      }
      const sheetRefreshed = await maybeRefreshInstanceSheet(targetNode);
      sendMessageToUI("property-added", {
        success: true,
        propertyName,
        message: `Property "${propertyName}" added${bindingNote}.${sheetRefreshed ? " The instance sheet was updated." : ""}`
      });
      figma.notify(`Property "${propertyName}" added${boundCount > 0 ? " and bound" : " (unbound)"}`, { timeout: 3e3 });
    } catch (error) {
      console.error("Error adding component property:", error);
      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
      sendMessageToUI("property-added", {
        success: false,
        propertyName: data.propertyName,
        message: errorMessage
      });
      figma.notify(`Failed to add property: ${errorMessage}`, { error: true });
    }
  }
  function rectsOverlap(a, b, margin) {
    return a.x < b.x + b.width + margin && a.x + a.width + margin > b.x && a.y < b.y + b.height + margin && a.y + a.height + margin > b.y;
  }
  var lastAriaItems = [];
  async function handleAddAriaAnnotations(data) {
    const items = Array.isArray(data == null ? void 0 : data.items) ? data.items : [];
    if (!items.length) {
      sendMessageToUI("aria-annotations-applied", { written: 0, failed: ["No interactive items \u2014 analyze a component first"] });
      return;
    }
    const result = await writeAriaAnnotations(items, {
      getNode: (id) => figma.getNodeByIdAsync(id),
      categoryId: async () => {
        const cats = await figma.annotations.getAnnotationCategoriesAsync();
        const found = cats.find((c) => /accessib|a11y|aria/i.test(c.label));
        if (found) return found.id;
        return (await figma.annotations.addAnnotationCategoryAsync({ label: "Accessibility", color: "violet" })).id;
      }
    });
    sendMessageToUI("aria-annotations-applied", result);
    figma.notify(result.written ? `Added ARIA annotations to ${result.written} item${result.written === 1 ? "" : "s"} \u2014 see Dev Mode` : `No annotations added: ${result.failed[0] || "unknown error"}`, { error: !result.written });
  }
  async function handleGenerateInstanceSheet(data) {
    var _a, _b;
    if (Array.isArray(data == null ? void 0 : data.ariaItems)) lastAriaItems = data.ariaItems;
    try {
      let base = null;
      if (data == null ? void 0 : data.nodeId) {
        base = await figma.getNodeByIdAsync(data.nodeId);
      }
      if (!base && lastAnalyzedNode && !lastAnalyzedNode.removed) {
        base = lastAnalyzedNode;
      }
      if (!base) {
        base = figma.currentPage.selection[0] || null;
      }
      let target = null;
      if (base) {
        if (base.type === "COMPONENT_SET") {
          target = base;
        } else if (base.type === "COMPONENT") {
          target = ((_a = base.parent) == null ? void 0 : _a.type) === "COMPONENT_SET" ? base.parent : base;
        } else if (base.type === "INSTANCE") {
          const main = await base.getMainComponentAsync();
          if (main) {
            target = ((_b = main.parent) == null ? void 0 : _b.type) === "COMPONENT_SET" ? main.parent : main;
          }
        }
      }
      if (!target) {
        throw new Error("Analyze a component first, then generate the instance sheet.");
      }
      const message = await buildInstanceSheet(target, { focus: true });
      sendMessageToUI("instance-sheet-generated", { success: true, message });
      figma.notify("Instance sheet generated", { timeout: 3e3 });
    } catch (error) {
      const errorMessage = error instanceof Error ? error.message : "Unknown error occurred";
      sendMessageToUI("instance-sheet-generated", { success: false, message: errorMessage });
      figma.notify(`Instance sheet failed: ${errorMessage}`, { error: true });
    }
  }
  function instanceSheetName(target) {
    return `${target.name} \u2014 instance sheet (RubyLint)`;
  }
  async function maybeRefreshInstanceSheet(target) {
    const existing = figma.currentPage.children.find((c) => c.name === instanceSheetName(target));
    if (!existing) return false;
    try {
      await buildInstanceSheet(target, { focus: false });
      return true;
    } catch (error) {
      console.warn("Could not refresh instance sheet:", error);
      return false;
    }
  }
  async function buildInstanceSheet(target, options) {
    var _a;
    let sheet = null;
    try {
      const page = figma.currentPage;
      const displayName = target.name;
      const sheetName = instanceSheetName(target);
      const source = target.type === "COMPONENT_SET" ? target.defaultVariant : target;
      const defs = target.componentPropertyDefinitions;
      const variantEntries = Object.entries(defs).filter(([, d]) => d.type === "VARIANT");
      const boolEntries = Object.entries(defs).filter(([, d]) => d.type === "BOOLEAN");
      const rowAxis = variantEntries[0] || null;
      const colAxis = variantEntries.length > 1 ? variantEntries[1] : null;
      const rowValues = rowAxis ? (rowAxis[1].variantOptions || []).map((v) => String(v)).slice(0, 12) : [];
      const colValues = colAxis ? (colAxis[1].variantOptions || []).map((v) => String(v)).slice(0, 8) : [];
      const labelFont = { family: "Inter", style: "Regular" };
      const headerFont = { family: "Inter", style: "Semi Bold" };
      await figma.loadFontAsync(labelFont);
      await figma.loadFontAsync(headerFont);
      const makeText = (chars, size, bold = false, shade = 0.45) => {
        const t = figma.createText();
        t.fontName = bold ? headerFont : labelFont;
        t.fontSize = size;
        t.characters = chars;
        t.fills = [{ type: "SOLID", color: { r: shade, g: shade, b: shade } }];
        return t;
      };
      const makeAutoFrame = (direction, spacing) => {
        const f = figma.createFrame();
        f.layoutMode = direction;
        f.primaryAxisSizingMode = "AUTO";
        f.counterAxisSizingMode = "AUTO";
        f.itemSpacing = spacing;
        f.fills = [];
        f.counterAxisAlignItems = direction === "HORIZONTAL" ? "CENTER" : "MIN";
        f.clipsContent = false;
        return f;
      };
      const makeRowLabel = (chars) => {
        const label = makeText(chars, 11);
        label.textAutoResize = "HEIGHT";
        label.resize(96, label.height);
        return label;
      };
      let created = 0;
      let unavailable = 0;
      const makeDashCell = () => {
        const cell = makeAutoFrame("VERTICAL", 6);
        cell.appendChild(makeText("\u2014", 12, false, 0.7));
        return cell;
      };
      const makeInstanceCell = (props, labelText) => {
        const inst = source.createInstance();
        try {
          inst.setProperties(props);
        } catch (e) {
          inst.remove();
          unavailable++;
          return makeDashCell();
        }
        created++;
        const cell = makeAutoFrame("VERTICAL", 6);
        if (labelText) {
          cell.appendChild(makeText(labelText, 10, false, 0.55));
        }
        cell.appendChild(inst);
        return cell;
      };
      sheet = figma.createFrame();
      sheet.name = sheetName;
      sheet.layoutMode = "VERTICAL";
      sheet.primaryAxisSizingMode = "AUTO";
      sheet.counterAxisSizingMode = "AUTO";
      sheet.itemSpacing = 28;
      sheet.paddingLeft = 40;
      sheet.paddingRight = 40;
      sheet.paddingTop = 32;
      sheet.paddingBottom = 40;
      sheet.cornerRadius = 12;
      sheet.fills = [{ type: "SOLID", color: { r: 1, g: 1, b: 1 } }];
      sheet.strokes = [{ type: "SOLID", color: { r: 0.9, g: 0.9, b: 0.9 } }];
      const header = makeAutoFrame("VERTICAL", 4);
      header.appendChild(makeText(displayName, 18, true, 0.1));
      header.appendChild(makeText("Instance sheet \xB7 generated by RubyLint", 10, false, 0.55));
      sheet.appendChild(header);
      if (rowAxis && rowValues.length > 0) {
        const section = makeAutoFrame("VERTICAL", 16);
        section.appendChild(makeText(colAxis ? `${rowAxis[0]} \xD7 ${colAxis[0]}` : rowAxis[0], 13, true, 0.25));
        for (const rowValue of rowValues) {
          const row = makeAutoFrame("HORIZONTAL", 24);
          row.appendChild(makeRowLabel(rowValue));
          if (colAxis && colValues.length > 0) {
            for (const colValue of colValues) {
              row.appendChild(makeInstanceCell(
                { [rowAxis[0]]: rowValue, [colAxis[0]]: colValue },
                `${colAxis[0]}=${colValue}`
              ));
            }
          } else {
            row.appendChild(makeInstanceCell({ [rowAxis[0]]: rowValue }));
          }
          section.appendChild(row);
        }
        sheet.appendChild(section);
      }
      if (boolEntries.length > 0) {
        const section = makeAutoFrame("VERTICAL", 16);
        section.appendChild(makeText("Boolean properties", 13, true, 0.25));
        for (const [key] of boolEntries.slice(0, 8)) {
          const row = makeAutoFrame("HORIZONTAL", 24);
          row.appendChild(makeRowLabel(key.split("#")[0]));
          row.appendChild(makeInstanceCell({ [key]: true }, "true"));
          row.appendChild(makeInstanceCell({ [key]: false }, "false"));
          section.appendChild(row);
        }
        sheet.appendChild(section);
      }
      if (created === 0 && unavailable === 0) {
        sheet.appendChild(makeInstanceCell({}));
      }
      if (lastAriaItems.length > 0) {
        const section = makeAutoFrame("VERTICAL", 12);
        section.appendChild(makeText("Accessibility \xB7 ARIA", 13, true, 0.25));
        for (const item of lastAriaItems.slice(0, 15)) {
          const spec2 = (_a = item.aria) != null ? _a : ariaFor(item.kind);
          const block = makeAutoFrame("VERTICAL", 2);
          block.appendChild(makeText(`${item.kindLabel} \xB7 ${item.name}`, 12, true, 0.15));
          const lines = [`Element: ${spec2.element}   Role: ${spec2.role}`];
          for (const st of spec2.states) if (!/^CSS|no ARIA attribute/.test(st.attr)) lines.push(`${st.state} \u2192 ${st.attr}`);
          lines.push(`Keyboard: ${spec2.keyboard}`, `Accessible name: ${spec2.name}`);
          const body = makeText(lines.join("\n"), 11, false, 0.35);
          body.textAutoResize = "HEIGHT";
          body.resize(560, body.height);
          block.appendChild(body);
          section.appendChild(block);
        }
        sheet.appendChild(section);
      }
      let container = target;
      while (container.parent && container.parent.type !== "PAGE") {
        container = container.parent;
      }
      const previous = page.children.find((c) => c.name === sheetName && c.id !== sheet.id);
      let targetX;
      let targetY;
      let replacedPrevious = false;
      if (previous) {
        targetX = previous.x;
        targetY = previous.y;
        previous.remove();
        replacedPrevious = true;
      } else {
        targetY = container.y;
        targetX = container.x + container.width + 120;
        const margin = 80;
        let guard = 0;
        while (guard++ < 100) {
          const rect = { x: targetX, y: targetY, width: sheet.width, height: sheet.height };
          const hit = page.children.find(
            (c) => c.id !== sheet.id && rectsOverlap(rect, { x: c.x, y: c.y, width: c.width, height: c.height }, margin)
          );
          if (!hit) break;
          targetX = hit.x + hit.width + 120;
        }
      }
      sheet.x = targetX;
      sheet.y = targetY;
      const docsFrame = page.children.find(
        (c) => c.id !== sheet.id && c.id !== container.id && "children" in c && /docs?\b|sheet|spec|table|guide/i.test(c.name)
      );
      if (options.focus) {
        figma.currentPage.selection = [sheet];
        figma.viewport.scrollAndZoomIntoView([sheet]);
      }
      const parts = [
        `Instance sheet generated with ${created} instance${created === 1 ? "" : "s"}.`
      ];
      if (unavailable > 0) {
        parts.push(`${unavailable} combination${unavailable === 1 ? "" : "s"} don't exist in the set yet (shown as "\u2014").`);
      }
      if (replacedPrevious) {
        parts.push("Replaced the previously generated sheet.");
      }
      if (docsFrame) {
        parts.push(`Your existing "${docsFrame.name}" was left untouched \u2014 move rows over if you want them combined.`);
      }
      return parts.join(" ");
    } catch (error) {
      if (sheet && !sheet.removed) {
        sheet.remove();
      }
      throw error;
    }
  }
  var figmaStateDeps = {
    getVariable: (id) => figma.variables.getVariableByIdAsync(id),
    localColorVariables: () => figma.variables.getLocalVariablesAsync("COLOR"),
    bindColor: (paint, variable) => figma.variables.setBoundVariableForPaint(paint, "color", variable),
    combineAsVariants: (component) => {
      const parent = component.parent && "appendChild" in component.parent ? component.parent : figma.currentPage;
      const { x, y } = component;
      const set = figma.combineAsVariants([component], parent);
      set.x = x;
      set.y = y;
      return set;
    }
  };

  // src/code.ts
  var PLUGIN_WINDOW_SIZE = { width: 400, height: 700 };
  try {
    figma.showUI(__html__, PLUGIN_WINDOW_SIZE);
    console.log("\u2705 RubyLint - UI shown successfully");
  } catch (error) {
    console.log("\u2139\uFE0F UI might already be shown in inspect panel:", error);
  }
  figma.ui.onmessage = handleUIMessage;
  initializePlugin();
  console.log("\u{1F680} RubyLint initialized with modular architecture");
})();
