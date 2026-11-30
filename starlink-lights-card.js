/**
 * Starlink-style Outdoor Lights Card for Home Assistant
 * Orchestrates Tuya (per-bulb DP 61), GE Cync (CyncLAN), and C-Tree in one dark UI.
 */

const BUILTIN_SHOWS = [
  {
    id: "warm_white",
    name: "Warm White",
    desc: "Architectural 2700K",
    swatch: ["#ffd9a0", "#ffe7c2", "#ffc978"],
    tuya: { mode: "white", kelvin: 2700, brightness: 255 },
    cync: { rgb_color: [255, 214, 155], brightness: 255 },
    tree: true,
  },
  {
    id: "christmas",
    name: "Christmas",
    desc: "Red · White · Green",
    swatch: ["#ff2d2d", "#ffffff", "#00d957"],
    tuya: {
      mode: "pattern",
      repeating: [
        [255, 0, 0],
        [255, 255, 255],
        [0, 255, 0],
      ],
    },
    cync: { effect: "Christmas", rgb_color: [255, 0, 0], brightness: 255 },
    tree: true,
  },
  {
    id: "candy_cane",
    name: "Candy Cane",
    desc: "Red · White Alternating",
    swatch: ["#ff2424", "#ffffff", "#ff2424"],
    tuya: {
      mode: "pattern",
      repeating: [
        [255, 0, 0],
        [255, 255, 255],
      ],
    },
    cync: { rgb_color: [255, 30, 30], brightness: 255 },
    tree: true,
  },
  {
    id: "halloween",
    name: "Halloween",
    desc: "Orange · Purple",
    swatch: ["#ff6b00", "#9b2cff", "#ff6b00"],
    tuya: {
      mode: "pattern",
      repeating: [
        [255, 95, 0],
        [155, 0, 255],
      ],
    },
    cync: { rgb_color: [255, 95, 0], brightness: 255 },
    tree: false,
  },
  {
    id: "ocean",
    name: "Ocean",
    desc: "Cyan · Deep Blue",
    swatch: ["#00e5ff", "#0066ff", "#00b8d4"],
    tuya: {
      mode: "pattern",
      repeating: [
        [0, 229, 255],
        [0, 90, 255],
      ],
    },
    cync: { rgb_color: [0, 180, 255], brightness: 255 },
    tree: true,
  },
  {
    id: "rainbow",
    name: "Rainbow",
    desc: "Dreamlight Animated",
    swatch: ["#ff3b30", "#ffcc00", "#34c759", "#007aff", "#af52de"],
    tuya: { mode: "effect", effect: "Rainbow" },
    cync: { effect: "Rainbow", rgb_color: [0, 200, 255], brightness: 255 },
    tree: true,
  },
  {
    id: "accent_every_3",
    name: "Accent Dots",
    desc: "Every 3rd Bulb Warm",
    swatch: ["#ffd28e", "#1a1e24", "#1a1e24"],
    tuya: {
      mode: "pattern",
      repeating: [
        [255, 205, 130],
        [0, 0, 0],
        [0, 0, 0],
      ],
    },
    cync: { rgb_color: [255, 205, 130], brightness: 180 },
    tree: false,
  },
];

function lerp(a, b, t) {
  return a + (b - a) * t;
}

function rgbToHex(rgb) {
  if (!Array.isArray(rgb) || rgb.length < 3) return "#ffd8a8";
  return (
    "#" +
    rgb
      .slice(0, 3)
      .map((v) => Math.max(0, Math.min(255, Math.round(v))).toString(16).padStart(2, "0"))
      .join("")
  );
}

class StarlinkLightsCard extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: "open" });
    this._config = {};
    this._hass = null;
    this._drawer = null; // null | 'shows' | 'blocked'
    this._activeShowId = null;
    this._blockedDraft = "";
    this._rendered = false;
  }

  static getStubConfig() {
    return {
      title: "Outdoor Lights",
      tuya_entity: "light.smart_permanent_outdoor_lights",
      blocked_entity: "text.smart_permanent_outdoor_lights_blocked_bulbs",
      cync_entity: "",
      tree_entity: "",
      schedule_entity: "",
    };
  }

  setConfig(config) {
    if (!config || (!config.tuya_entity && !config.cync_entity)) {
      throw new Error("Configure at least tuya_entity or cync_entity");
    }
    this._config = {
      title: "Outdoor Lights",
      tuya_entity: "",
      blocked_entity: "",
      cync_entity: "",
      tree_entity: "",
      schedule_entity: "",
      shows: BUILTIN_SHOWS,
      ...config,
    };
    this._render();
  }

  set hass(hass) {
    this._hass = hass;
    this._render();
  }

  getCardSize() {
    return 8;
  }

  _st(entityId) {
    if (!entityId || !this._hass) return null;
    return this._hass.states[entityId] || null;
  }

  _isOn(st) {
    return !!st && st.state === "on";
  }

  _anyOn() {
    return (
      this._isOn(this._st(this._config.tuya_entity)) ||
      this._isOn(this._st(this._config.cync_entity)) ||
      this._isOn(this._st(this._config.tree_entity))
    );
  }

  _avgBrightnessPct() {
    const vals = [];
    for (const id of [this._config.tuya_entity, this._config.cync_entity]) {
      const s = this._st(id);
      if (this._isOn(s) && typeof s.attributes?.brightness === "number") {
        vals.push(Math.round((s.attributes.brightness / 255) * 100));
      }
    }
    if (!vals.length) return this._anyOn() ? 100 : 0;
    return Math.round(vals.reduce((a, b) => a + b, 0) / vals.length);
  }

  _openMoreInfo(entityId) {
    if (!entityId) return;
    const ev = new CustomEvent("hass-more-info", {
      bubbles: true,
      composed: true,
      detail: { entityId },
    });
    this.dispatchEvent(ev);
  }

  _toggleAll() {
    if (!this._hass) return;
    const turnOn = !this._anyOn();
    const svc = turnOn ? "turn_on" : "turn_off";
    for (const id of [
      this._config.tuya_entity,
      this._config.cync_entity,
      this._config.tree_entity,
    ]) {
      if (id && this._st(id)) {
        const domain = id.split(".")[0];
        this._hass.callService(domain, svc, { entity_id: id });
      }
    }
  }

  _setBrightness(pct) {
    if (!this._hass) return;
    const br = Math.max(3, Math.min(255, Math.round((pct / 100) * 255)));
    for (const id of [this._config.tuya_entity, this._config.cync_entity]) {
      if (id && this._st(id)) {
        this._hass.callService("light", "turn_on", { entity_id: id, brightness: br });
      }
    }
  }

  _runShow(show) {
    if (!this._hass) return;
    this._activeShowId = show.id;
    const tuyaId = this._config.tuya_entity;
    const cyncId = this._config.cync_entity;
    const treeId = this._config.tree_entity;

    if (tuyaId && this._st(tuyaId) && show.tuya) {
      if (show.tuya.mode === "pattern") {
        this._hass.callService("tuya_outdoor_lights", "set_pattern", {
          repeating: show.tuya.repeating,
        });
      } else if (show.tuya.mode === "effect") {
        this._hass.callService("light", "turn_on", {
          entity_id: tuyaId,
          effect: show.tuya.effect,
        });
      } else if (show.tuya.mode === "white") {
        this._hass.callService("light", "turn_on", {
          entity_id: tuyaId,
          color_temp_kelvin: show.tuya.kelvin || 2700,
          brightness: show.tuya.brightness || 255,
        });
      }
    }

    if (cyncId && this._st(cyncId) && show.cync) {
      const cSt = this._st(cyncId);
      const effects = cSt?.attributes?.effect_list || [];
      const payload = { entity_id: cyncId };
      if (show.cync.effect && effects.includes(show.cync.effect)) {
        payload.effect = show.cync.effect;
      } else if (show.cync.rgb_color) {
        payload.rgb_color = show.cync.rgb_color;
      }
      if (show.cync.brightness) payload.brightness = show.cync.brightness;
      this._hass.callService("light", "turn_on", payload);
    }

    if (treeId && this._st(treeId)) {
      const domain = treeId.split(".")[0];
      this._hass.callService(domain, show.tree ? "turn_on" : "turn_off", {
        entity_id: treeId,
      });
    }

    this._drawer = null;
    this._render();
  }

  _toggleSchedule() {
    const id = this._config.schedule_entity;
    if (!id || !this._hass || !this._st(id)) return;
    const domain = id.split(".")[0];
    this._hass.callService(domain, "toggle", { entity_id: id });
  }

  _saveBlockedBulbs() {
    const id = this._config.blocked_entity;
    if (!id || !this._hass) return;
    this._hass.callService("text", "set_value", {
      entity_id: id,
      value: this._blockedDraft.trim(),
    });
    this._drawer = null;
    this._render();
  }

  _buildIsometricHouseSvg() {
    const tuyaSt = this._st(this._config.tuya_entity);
    const cyncSt = this._st(this._config.cync_entity);
    const treeSt = this._st(this._config.tree_entity);

    const tuyaOn = this._isOn(tuyaSt);
    const cyncOn = this._isOn(cyncSt);
    const treeOn = this._isOn(treeSt);

    // Build Tuya bulb array along the North/West eaves (back-left -> top-peak -> back-right)
    const attrs = tuyaSt?.attributes || {};
    const bulbCount = attrs.bulb_count || 60;
    const blockedSet = new Set(attrs.blocked_bulbs || []);
    const rawColors = Array.isArray(attrs.bulb_colors) ? attrs.bulb_colors : [];
    const fallbackTuya = tuyaOn ? rgbToHex(attrs.rgb_color || [255, 224, 178]) : null;

    // 37 visual diodes (step ~2 across 76 bulbs — avoids mod-3 aliasing on holiday patterns)
    const visualN = 37;
    const tuyaDots = [];
    // Path along North-West eaves: P0(64, 148) -> P1(188, 86) -> P2(312, 130)
    for (let i = 0; i < visualN; i++) {
      const u = i / (visualN - 1);
      let x, y;
      if (u <= 0.5) {
        const t = u / 0.5;
        x = lerp(64, 188, t);
        y = lerp(148, 86, t);
      } else {
        const t = (u - 0.5) / 0.5;
        x = lerp(188, 312, t);
        y = lerp(86, 130, t);
      }
      const bulbIdx = Math.min(bulbCount, Math.max(1, Math.round(u * (bulbCount - 1)) + 1));
      const isBlocked = blockedSet.has(bulbIdx);
      const c =
        !tuyaOn || isBlocked
          ? null
          : rawColors.length >= bulbIdx
          ? rawColors[bulbIdx - 1]
          : fallbackTuya;

      if (isBlocked) {
        tuyaDots.push(
          `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.0" fill="#141820" stroke="rgba(255,255,255,0.28)" stroke-width="0.65" stroke-dasharray="1.2 1.2"/>`
        );
      } else if (c) {
        tuyaDots.push(
          `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6.8" fill="${c}" opacity="0.34" filter="url(#glow)"/>` +
            `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.3" fill="${c}"/>`
        );
      } else {
        tuyaDots.push(
          `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.7" fill="#2a323e"/>`
        );
      }
    }

    // GE Cync eaves along South-East front roofline: Q0(88, 174) -> Q1(212, 216) -> Q2(316, 162)
    const cyncColor = cyncOn
      ? rgbToHex(cyncSt?.attributes?.rgb_color || [255, 215, 160])
      : null;
    const cyncDots = [];
    for (let i = 0; i < 22; i++) {
      const u = i / 21;
      let x, y;
      if (u <= 0.55) {
        const t = u / 0.55;
        x = lerp(88, 212, t);
        y = lerp(174, 216, t);
      } else {
        const t = (u - 0.55) / 0.45;
        x = lerp(212, 316, t);
        y = lerp(216, 162, t);
      }
      if (cyncColor) {
        cyncDots.push(
          `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="6.2" fill="${cyncColor}" opacity="0.34" filter="url(#glow)"/>` +
            `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="2.2" fill="${cyncColor}"/>`
        );
      } else {
        cyncDots.push(
          `<circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="1.6" fill="#272f3a"/>`
        );
      }
    }

    // C-Tree at right-front yard (matching sketch)
    const treeGlow = treeOn
      ? `<circle cx="344" cy="180" r="24" fill="#32d74b" opacity="0.24" filter="url(#glow)"/>
         <circle cx="344" cy="148" r="4.0" fill="#ffe985" filter="url(#glow)"/>
         <circle cx="344" cy="148" r="2.0" fill="#ffffff"/>
         <circle cx="338" cy="166" r="1.9" fill="#ff453a"/>
         <circle cx="350" cy="173" r="1.9" fill="#ffd60a"/>
         <circle cx="336" cy="184" r="1.9" fill="#32d74b"/>
         <circle cx="351" cy="191" r="1.9" fill="#0a84ff"/>
         <circle cx="342" cy="196" r="1.9" fill="#ff9f0a"/>`
      : `<circle cx="344" cy="148" r="1.7" fill="#3a4352"/>`;

    return `
      <svg class="hero-svg" viewBox="0 0 390 250" xmlns="http://www.w3.org/2000/svg">
        <defs>
          <filter id="glow" x="-80%" y="-80%" width="260%" height="260%">
            <feGaussianBlur stdDeviation="3.4" result="blur"/>
          </filter>
          <linearGradient id="skyFade" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#05070a" stop-opacity="0.85"/>
            <stop offset="30%" stop-color="#0a0e14" stop-opacity="0.1"/>
            <stop offset="78%" stop-color="#000000" stop-opacity="0.55"/>
            <stop offset="100%" stop-color="#000000" stop-opacity="1"/>
          </linearGradient>
          <linearGradient id="beam" x1="0.8" y1="0" x2="0.45" y2="0.85">
            <stop offset="0%" stop-color="#ffffff" stop-opacity="0.24"/>
            <stop offset="100%" stop-color="#ffffff" stop-opacity="0"/>
          </linearGradient>
          <linearGradient id="roofTop" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0%" stop-color="#354050"/>
            <stop offset="100%" stop-color="#1d242e"/>
          </linearGradient>
          <linearGradient id="roofFront" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stop-color="#27303d"/>
            <stop offset="100%" stop-color="#161b23"/>
          </linearGradient>
        </defs>

        <!-- Low-poly Starlink-style dark terrain facets -->
        <g opacity="0.82">
          <polygon points="0,35 95,18 60,96 0,88" fill="#141a24"/>
          <polygon points="95,18 210,40 148,108 60,96" fill="#1b2431"/>
          <polygon points="210,40 318,16 286,98 148,108" fill="#212c3b"/>
          <polygon points="318,16 390,48 390,118 286,98" fill="#161d27"/>
          <polygon points="0,88 60,96 42,188 0,175" fill="#18202a"/>
          <polygon points="60,96 148,108 118,215 42,188" fill="#1f2836"/>
          <polygon points="148,108 286,98 258,220 118,215" fill="#161d27"/>
          <polygon points="286,98 390,118 390,205 258,220" fill="#1d2633"/>
          <polygon points="0,175 118,215 90,250 0,250" fill="#0d1117"/>
          <polygon points="118,215 258,220 275,250 90,250" fill="#10151c"/>
          <polygon points="258,220 390,205 390,250 275,250" fill="#0c1015"/>
        </g>

        <!-- Fade terrain smoothly into black BEFORE drawing house/lights -->
        <rect x="0" y="0" width="390" height="250" fill="url(#skyFade)" pointer-events="none"/>

        <!-- Subtle Starlink-style diagonal atmospheric highlight -->
        <polygon points="282,0 298,0 202,146 192,140" fill="url(#beam)"/>

        <!-- Ground shadow under house -->
        <polygon points="60,192 214,240 326,182 188,144" fill="#000000" opacity="0.72"/>

        <!-- House walls (isometric) -->
        <polygon points="88,174 212,216 212,233 88,191" fill="#151a22" stroke="rgba(255,255,255,0.14)" stroke-width="0.75"/>
        <polygon points="212,216 316,162 316,179 212,233" fill="#0f131a" stroke="rgba(255,255,255,0.11)" stroke-width="0.75"/>

        <!-- House roof planes -->
        <polygon points="64,148 188,86 312,130 192,188" fill="url(#roofTop)" stroke="rgba(255,255,255,0.22)" stroke-width="0.95"/>
        <polygon points="64,148 192,188 212,216 88,174" fill="url(#roofFront)" stroke="rgba(255,255,255,0.15)" stroke-width="0.85"/>
        <polygon points="192,188 312,130 316,162 212,216" fill="#1c2430" stroke="rgba(255,255,255,0.15)" stroke-width="0.85"/>

        <!-- Ridge highlight -->
        <line x1="188" y1="86" x2="192" y2="188" stroke="rgba(255,255,255,0.26)" stroke-width="0.9"/>

        <!-- Zone labels -->
        <text x="108" y="92" fill="rgba(255,255,255,0.58)" font-size="9.5" font-weight="600" letter-spacing="0.09em">TUYA</text>
        <text x="104" y="219" fill="rgba(255,255,255,0.52)" font-size="9.5" font-weight="600" letter-spacing="0.09em">CYNC</text>
        <text x="326" y="224" fill="rgba(255,255,255,0.52)" font-size="9" font-weight="600" letter-spacing="0.08em">C-TREE</text>

        <!-- Tuya per-bulb eaves -->
        <g>${tuyaDots.join("")}</g>

        <!-- GE Cync eaves -->
        <g>${cyncDots.join("")}</g>

        <!-- C-Tree minimalist wireframe -->
        <g>
          <polygon points="344,152 327,203 361,203" fill="${treeOn ? "#123120" : "#141922"}" stroke="${treeOn ? "rgba(80,255,150,0.55)" : "rgba(255,255,255,0.22)"}" stroke-width="1"/>
          <line x1="344" y1="203" x2="344" y2="211" stroke="rgba(255,255,255,0.3)" stroke-width="1.8"/>
          ${treeGlow}
        </g>
      </svg>
    `;
  }

  _render() {
    if (!this.shadowRoot || !this._config) return;

    const tuyaSt = this._st(this._config.tuya_entity);
    const cyncSt = this._st(this._config.cync_entity);
    const treeSt = this._st(this._config.tree_entity);
    const schedSt = this._st(this._config.schedule_entity);
    const blockedSt = this._st(this._config.blocked_entity);

    const anyOn = this._anyOn();
    const brightPct = this._avgBrightnessPct();
    const bulbCount = tuyaSt?.attributes?.bulb_count || 76;
    const blockedArr = tuyaSt?.attributes?.blocked_bulbs || [];
    const blockedSpec =
      blockedSt?.state && blockedSt.state !== "unknown"
        ? blockedSt.state
        : tuyaSt?.attributes?.blocked_bulbs_spec || "";

    const activeShow =
      (this._config.shows || BUILTIN_SHOWS).find((s) => s.id === this._activeShowId) || null;
    const showLabel = activeShow
      ? activeShow.name
      : tuyaSt?.attributes?.effect || (anyOn ? "Custom" : "Standby");

    const schedOn = this._isOn(schedSt);
    const schedLabel = schedSt ? (schedOn ? "Active" : "Paused") : "Not set";

    const tuyaSub = tuyaSt
      ? `${tuyaSt.state === "on" ? "On" : "Off"} · ${bulbCount} bulbs${
          blockedArr.length ? ` · ${blockedArr.length} blocked` : ""
        }`
      : "Entity not configured";
    const cyncSub = cyncSt
      ? `${cyncSt.state === "on" ? "On" : "Off"}${
          cyncSt.attributes?.effect ? ` · ${cyncSt.attributes.effect}` : ""
        }`
      : "Not linked";
    const treeSub = treeSt
      ? treeSt.state === "on"
        ? "On"
        : "Off"
      : "Physical remote (IR/RF pending)";

    const shows = this._config.shows || BUILTIN_SHOWS;

    this.shadowRoot.innerHTML = `
      <style>
        :host {
          display: block;
          font-family: -apple-system, BlinkMacSystemFont, "SF Pro Display", "Inter", "Roboto", sans-serif;
          color: #ffffff;
          --bg: #000000;
          --card: #15171c;
          --card-border: rgba(255, 255, 255, 0.08);
          --muted: rgba(255, 255, 255, 0.52);
          --green: #32d74b;
        }
        .shell {
          background: var(--bg);
          border-radius: 18px;
          overflow: hidden;
          border: 1px solid rgba(255, 255, 255, 0.08);
          padding-bottom: 8px;
        }
        .hero {
          position: relative;
          width: 100%;
          min-height: 220px;
          background: #000;
        }
        .hero-svg {
          display: block;
          width: 100%;
          height: auto;
        }
        .hero-header {
          position: absolute;
          top: 16px;
          left: 18px;
          right: 18px;
          display: flex;
          justify-content: space-between;
          align-items: flex-start;
          pointer-events: none;
        }
        .eyebrow {
          font-size: 11px;
          letter-spacing: 0.08em;
          text-transform: uppercase;
          color: var(--muted);
          margin-bottom: 4px;
        }
        .status-line {
          display: flex;
          align-items: center;
          gap: 9px;
          font-size: 26px;
          font-weight: 700;
          letter-spacing: -0.02em;
        }
        .dot {
          width: 9px;
          height: 9px;
          border-radius: 50%;
          background: ${anyOn ? "var(--green)" : "#5c6470"};
          box-shadow: ${anyOn ? "0 0 10px rgba(50, 215, 75, 0.8)" : "none"};
        }
        .pad {
          padding: 0 14px;
        }
        .control-bar {
          display: flex;
          align-items: center;
          gap: 10px;
          margin: 4px 0 12px;
        }
        .power-btn {
          width: 44px;
          height: 44px;
          flex-shrink: 0;
          border-radius: 12px;
          border: 1px solid ${anyOn ? "rgba(255,255,255,0.28)" : "var(--card-border)"};
          background: ${anyOn ? "#ffffff" : "var(--card)"};
          color: ${anyOn ? "#000000" : "#ffffff"};
          display: flex;
          align-items: center;
          justify-content: center;
          cursor: pointer;
          transition: transform 0.1s ease, background 0.15s ease;
        }
        .power-btn:active { transform: scale(0.95); }
        .slider-wrap {
          flex: 1;
          height: 44px;
          background: var(--card);
          border: 1px solid var(--card-border);
          border-radius: 12px;
          display: flex;
          align-items: center;
          padding: 0 14px;
          gap: 10px;
        }
        .slider-wrap span {
          font-size: 12px;
          font-weight: 600;
          color: var(--muted);
          min-width: 34px;
          text-align: right;
        }
        input[type="range"] {
          -webkit-appearance: none;
          appearance: none;
          width: 100%;
          height: 4px;
          border-radius: 2px;
          background: rgba(255, 255, 255, 0.16);
          outline: none;
        }
        input[type="range"]::-webkit-slider-thumb {
          -webkit-appearance: none;
          appearance: none;
          width: 16px;
          height: 16px;
          border-radius: 50%;
          background: #ffffff;
          cursor: pointer;
        }
        .twin-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 10px;
          margin-bottom: 12px;
        }
        .metric-card {
          background: var(--card);
          border: 1px solid var(--card-border);
          border-radius: 12px;
          padding: 13px 14px;
          cursor: pointer;
          transition: border-color 0.15s ease;
        }
        .metric-card:hover {
          border-color: rgba(255, 255, 255, 0.22);
        }
        .metric-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
          font-size: 13px;
          font-weight: 600;
          color: rgba(255, 255, 255, 0.85);
          margin-bottom: 10px;
        }
        .metric-val {
          font-size: 20px;
          font-weight: 700;
          letter-spacing: -0.01em;
          margin-bottom: 4px;
          white-space: nowrap;
          overflow: hidden;
          text-overflow: ellipsis;
        }
        .metric-sub {
          font-size: 11.5px;
          color: var(--muted);
        }
        .drawer {
          background: #101217;
          border: 1px solid rgba(255, 255, 255, 0.12);
          border-radius: 12px;
          padding: 12px;
          margin-bottom: 12px;
        }
        .drawer-title {
          font-size: 12px;
          font-weight: 600;
          text-transform: uppercase;
          letter-spacing: 0.06em;
          color: var(--muted);
          margin-bottom: 10px;
          display: flex;
          justify-content: space-between;
        }
        .show-grid {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 8px;
        }
        .show-pill {
          background: #181c23;
          border: 1px solid var(--card-border);
          border-radius: 10px;
          padding: 10px;
          cursor: pointer;
          text-align: left;
          color: #fff;
        }
        .show-pill.active {
          border-color: #ffffff;
        }
        .swatches {
          display: flex;
          gap: 4px;
          margin-bottom: 6px;
        }
        .sw {
          width: 10px;
          height: 10px;
          border-radius: 50%;
          border: 1px solid rgba(255, 255, 255, 0.18);
        }
        .show-name {
          font-size: 13px;
          font-weight: 600;
        }
        .show-desc {
          font-size: 11px;
          color: var(--muted);
          margin-top: 2px;
        }
        .blocked-row {
          display: flex;
          gap: 8px;
        }
        .blocked-input {
          flex: 1;
          background: #1a1e26;
          border: 1px solid rgba(255, 255, 255, 0.18);
          border-radius: 8px;
          color: #fff;
          padding: 8px 10px;
          font-size: 13px;
        }
        .save-btn {
          background: #ffffff;
          color: #000000;
          border: none;
          border-radius: 8px;
          padding: 0 14px;
          font-weight: 700;
          font-size: 13px;
          cursor: pointer;
        }
        .list {
          border-top: 1px solid rgba(255, 255, 255, 0.08);
          margin-top: 2px;
        }
        .row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          padding: 14px 4px;
          border-bottom: 1px solid rgba(255, 255, 255, 0.07);
          cursor: pointer;
        }
        .row:last-child { border-bottom: none; }
        .row-left {
          display: flex;
          align-items: center;
          gap: 13px;
        }
        .row-icon {
          width: 22px;
          height: 22px;
          color: rgba(255, 255, 255, 0.78);
          display: flex;
          align-items: center;
          justify-content: center;
        }
        .row-title {
          font-size: 14.5px;
          font-weight: 600;
          color: #ffffff;
        }
        .row-sub {
          font-size: 12px;
          color: var(--muted);
          margin-top: 2px;
        }
        .row.dim .row-title,
        .row.dim .row-icon {
          color: rgba(255, 255, 255, 0.42);
        }
        .chev {
          color: rgba(255, 255, 255, 0.35);
          font-size: 16px;
        }
      </style>

      <div class="shell">
        <div class="hero">
          ${this._buildIsometricHouseSvg()}
          <div class="hero-header">
            <div>
              <div class="eyebrow">${this._config.title}</div>
              <div class="status-line">
                <span>${anyOn ? "Online" : "Standby"}</span>
                <span class="dot"></span>
              </div>
            </div>
          </div>
        </div>

        <div class="pad">
          <div class="control-bar">
            <button class="power-btn" id="btn-power" title="Toggle All">
              <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round">
                <path d="M12 2v10"/>
                <path d="M18.36 6.64a9 9 0 1 1-12.73 0"/>
              </svg>
            </button>
            <div class="slider-wrap">
              <input id="rng-bright" type="range" min="1" max="100" value="${brightPct || 100}" />
              <span id="lbl-bright">${brightPct}%</span>
            </div>
          </div>

          <div class="twin-grid">
            <div class="metric-card" id="card-shows">
              <div class="metric-top">
                <span>Shows</span>
                <span class="chev">›</span>
              </div>
              <div class="metric-val">${showLabel}</div>
              <div class="metric-sub">Tuya + Cync + Tree</div>
            </div>
            <div class="metric-card" id="card-sched">
              <div class="metric-top">
                <span>Schedule</span>
                <span class="chev">›</span>
              </div>
              <div class="metric-val">${schedLabel}</div>
              <div class="metric-sub">${schedSt ? "Tap to toggle" : "Link automation"}</div>
            </div>
          </div>

          ${
            this._drawer === "shows"
              ? `
            <div class="drawer">
              <div class="drawer-title">
                <span>Unified Light Shows</span>
                <span id="close-drawer" style="cursor:pointer;">✕</span>
              </div>
              <div class="show-grid">
                ${shows
                  .map(
                    (s) => `
                  <button class="show-pill ${this._activeShowId === s.id ? "active" : ""}" data-show="${s.id}">
                    <div class="swatches">
                      ${(s.swatch || []).map((c) => `<span class="sw" style="background:${c}"></span>`).join("")}
                    </div>
                    <div class="show-name">${s.name}</div>
                    <div class="show-desc">${s.desc || ""}</div>
                  </button>`
                  )
                  .join("")}
              </div>
            </div>`
              : ""
          }

          ${
            this._drawer === "blocked"
              ? `
            <div class="drawer">
              <div class="drawer-title">
                <span>Disable Blocked Diodes (e.g. 14-28)</span>
                <span id="close-drawer" style="cursor:pointer;">✕</span>
              </div>
              <div class="blocked-row">
                <input class="blocked-input" id="inp-blocked" type="text" placeholder="14-28, 41-44" value="${this._blockedDraft || blockedSpec}" />
                <button class="save-btn" id="btn-save-blocked">Save</button>
              </div>
            </div>`
              : ""
          }

          <div class="list">
            <div class="row" id="row-tuya">
              <div class="row-left">
                <div class="row-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                    <path d="M3 10.5L12 3l9 7.5"/><path d="M5 12h14"/>
                  </svg>
                </div>
                <div>
                  <div class="row-title">Tuya Eaves</div>
                  <div class="row-sub">${tuyaSub}</div>
                </div>
              </div>
              <span class="chev">›</span>
            </div>

            <div class="row ${cyncSt ? "" : "dim"}" id="row-cync">
              <div class="row-left">
                <div class="row-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                    <circle cx="12" cy="12" r="4"/><path d="M12 2v3M12 19v3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M2 12h3M19 12h3"/>
                  </svg>
                </div>
                <div>
                  <div class="row-title">GE Cync Eaves</div>
                  <div class="row-sub">${cyncSub}</div>
                </div>
              </div>
              <span class="chev">›</span>
            </div>

            <div class="row ${treeSt ? "" : "dim"}" id="row-tree">
              <div class="row-left">
                <div class="row-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                    <polygon points="12 3 5 19 19 19"/><line x1="12" y1="19" x2="12" y2="22"/>
                  </svg>
                </div>
                <div>
                  <div class="row-title">Christmas Tree</div>
                  <div class="row-sub">${treeSub}</div>
                </div>
              </div>
              <span class="chev">›</span>
            </div>

            <div class="row" id="row-blocked">
              <div class="row-left">
                <div class="row-icon">
                  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8">
                    <circle cx="12" cy="12" r="9"/><line x1="5.6" y1="5.6" x2="18.4" y2="18.4"/>
                  </svg>
                </div>
                <div>
                  <div class="row-title">Blocked Diodes</div>
                  <div class="row-sub">${blockedSpec || "None masked"}</div>
                </div>
              </div>
              <span class="chev">›</span>
            </div>
          </div>
        </div>
      </div>
    `;

    // Bind events
    this.shadowRoot.getElementById("btn-power")?.addEventListener("click", () => this._toggleAll());
    const rng = this.shadowRoot.getElementById("rng-bright");
    const lbl = this.shadowRoot.getElementById("lbl-bright");
    rng?.addEventListener("input", (e) => {
      if (lbl) lbl.textContent = `${e.target.value}%`;
    });
    rng?.addEventListener("change", (e) => this._setBrightness(Number(e.target.value)));

    this.shadowRoot.getElementById("card-shows")?.addEventListener("click", () => {
      this._drawer = this._drawer === "shows" ? null : "shows";
      this._render();
    });
    this.shadowRoot.getElementById("card-sched")?.addEventListener("click", () => {
      if (this._config.schedule_entity) this._toggleSchedule();
    });
    this.shadowRoot.getElementById("close-drawer")?.addEventListener("click", () => {
      this._drawer = null;
      this._render();
    });
    this.shadowRoot.querySelectorAll("[data-show]").forEach((el) => {
      el.addEventListener("click", () => {
        const s = shows.find((x) => x.id === el.getAttribute("data-show"));
        if (s) this._runShow(s);
      });
    });

    this.shadowRoot.getElementById("row-tuya")?.addEventListener("click", () => {
      this._openMoreInfo(this._config.tuya_entity);
    });
    this.shadowRoot.getElementById("row-cync")?.addEventListener("click", () => {
      this._openMoreInfo(this._config.cync_entity);
    });
    this.shadowRoot.getElementById("row-tree")?.addEventListener("click", () => {
      this._openMoreInfo(this._config.tree_entity);
    });
    this.shadowRoot.getElementById("row-blocked")?.addEventListener("click", () => {
      this._blockedDraft = blockedSpec;
      this._drawer = this._drawer === "blocked" ? null : "blocked";
      this._render();
    });
    this.shadowRoot.getElementById("inp-blocked")?.addEventListener("input", (e) => {
      this._blockedDraft = e.target.value;
    });
    this.shadowRoot.getElementById("btn-save-blocked")?.addEventListener("click", () => {
      this._saveBlockedBulbs();
    });
  }
}

customElements.define("starlink-lights-card", StarlinkLightsCard);

window.customCards = window.customCards || [];
window.customCards.push({
  type: "starlink-lights-card",
  name: "Starlink Outdoor Lights Card",
  description: "Starlink-inspired dark UI for Tuya per-bulb eaves, GE Cync, and C-Tree.",
});
