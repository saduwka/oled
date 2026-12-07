(() => {
  // =========================================================================
  // DOM element cache + module-wide state
  // =========================================================================
  const $ = (id) => document.getElementById(id);

  const els = {
    stage: $("stage"),
    powerOff: $("power-off"),
    scrollBanner: $("scroll-banner"),
    scrollText: $("scroll-text"),
    city: $("city"),
    weatherScene: $("weatherScene"),
    weatherLottie: $("weatherLottie"),
    cond: $("cond"),
    clockTime: $("clockTime"),
    temp: $("temp"),
    humidity: $("humidity"),
    wind: $("wind"),
    cpuVal: $("cpuVal"),
    cpuBar: $("cpuBar"),
    ramVal: $("ramVal"),
    ramBar: $("ramBar"),
    fanVal: $("fanVal"),
    fanRow: $("fanRow"),
    tempVal: $("tempVal"),
    tempItem: $("tempItem"),
    ipVal: $("ipVal"),
    ipValBack: $("ipValBack"),
    jiraTitleBack: $("jiraTitleBack"),
    sprintNameBack: $("sprintNameBack"),
    jiraDayBack: $("jiraDayBack"),
    jiraWeekBack: $("jiraWeekBack"),
    jiraMonthBack: $("jiraMonthBack"),
    jiraMonthPeriod: $("jiraMonthPeriod"),
    jiraMonthPeriodBack: $("jiraMonthPeriodBack"),
    jiraTitle: $("jiraTitle"),
    sprintName: $("sprintName"),
    jiraTodo: $("jiraTodo"),
    jiraWip: $("jiraWip"),
    jiraWeek: $("jiraWeek"),
    jiraMonth: $("jiraMonth"),
    jiraDay: $("jiraDay"),
    todoLabel: $("todoLabel"),
    wipLabel: $("wipLabel"),
    todoList: $("todoList"),
    wipList: $("wipList"),
    issueList: $("issueList"),
    blockChat: $("block-chat"),
    blockSystem: $("block-system"),
    blockJira: $("block-jira"),
    blockOffice: $("block-office"),
    officeSummary: $("officeSummary"),
    officeSummaryBack: $("officeSummaryBack"),
    officeFrontList: $("officeFrontList"),
    officeError: $("officeError"),
    officeErrorBack: $("officeErrorBack"),
    officeHost: $("officeHost"),
    officeHostFront: $("officeHostFront"),
    officeHostStats: $("officeHostStats"),
    officeHostChips: $("officeHostChips"),
    officeCpuVal: $("officeCpuVal"),
    officeCpuBar: $("officeCpuBar"),
    officeRamVal: $("officeRamVal"),
    officeRamBar: $("officeRamBar"),
    officeDiskVal: $("officeDiskVal"),
    officeDiskBar: $("officeDiskBar"),
    officeGpuRow: $("officeGpuRow"),
    officeGpuLabel: $("officeGpuLabel"),
    officeGpuVal: $("officeGpuVal"),
    officeGpuBar: $("officeGpuBar"),
    officeStats: $("officeStats"),
    officeMode: $("officeMode"),
    officeList: $("officeList"),
    officeActions: $("officeActions"),
    officeEnv: $("officeEnv"),
    officeEnvTitle: $("officeEnvTitle"),
    officeEnvPath: $("officeEnvPath"),
    officeEnvEditor: $("officeEnvEditor"),
    officeEnvMsg: $("officeEnvMsg"),
    officeEnvClose: $("officeEnvClose"),
    officeEnvSave: $("officeEnvSave"),
    officeEnvSaveRestart: $("officeEnvSaveRestart"),
    systemDetail: $("systemDetail"),
    systemDetailGrid: $("systemDetailGrid"),
    procTableBody: $("procTableBody"),
    jiraBoardFull: $("jiraBoardFull"),
    askThread: $("askThread"),
    askImages: $("askImages"),
    askToolstrip: $("askToolstrip"),
    askLightbox: $("askLightbox"),
    askLightboxImg: $("askLightboxImg"),
    askLightboxClose: $("askLightboxClose"),
    chatFace: document.querySelector(".face-front--chat"),
    chatInput: $("chatInput"),
    chatSend: $("chatSend"),
    chatClear: $("chatClear"),
    chatSettingsBtn: $("chatSettingsBtn"),
    chatSettings: $("chatSettings"),
    chatModelSeg: $("chatModelSeg"),
    chatModelMeta: $("chatModelMeta"),
    chatFontSeg: $("chatFontSeg"),
    chatError: $("chatError"),
    chatThinking: $("chatThinking"),
    chatThinkingLabel: $("chatThinkingLabel"),
    chatThinkingSub: $("chatThinkingSub"),
    chatThinkingBar: $("chatThinkingBar"),
    assistantOrb: $("assistantOrb"),
    askActions: $("askActions"),
    keepAwakeVideo: $("keepAwakeVideo"),
    chatFab: $("chatFab"),
    chatBackdrop: $("chatBackdrop"),
    dash: $("dash"),
  };

  const CHAT_FS_KEY = "sadu-chat-fs";
  const CHAT_FS_MAP = { "12": "12px", "16": "16px", "20": "20px", "24": "24px" };
  const CHAT_FS_LEGACY = { S: "12", M: "16", L: "20" };
  let chatFs = "16";
  let chatSettingsOpen = false;
  let llmInfo = { id: null, label: "—", ready: false, switching: false };
  let llmBusy = false;
  let llmPollTimer = null;
  let llmStatusTimer = null;

  const BAR_WARN = 70;
  const BAR_BAD = 90;

  function thresholdClass(kind, value) {
    const n = Number(value) || 0;
    if (kind === "cpu") {
      if (n > 85) return "is-bad";
      if (n >= 60) return "is-warn";
      return "is-ok";
    }
    if (kind === "ram") {
      if (n > 90) return "is-bad";
      if (n >= 70) return "is-warn";
      return "is-ok";
    }
    if (kind === "temp") {
      if (n > 75) return "is-bad";
      if (n >= 60) return "is-warn";
      return "is-ok";
    }
    if (kind === "disk") {
      if (n > 90) return "is-bad";
      if (n >= 75) return "is-warn";
      return "is-ok";
    }
    return "";
  }

  function barToneClass(value) {
    const n = Number(value) || 0;
    if (n >= BAR_BAD) return "is-bad";
    if (n >= BAR_WARN) return "is-warn";
    return "";
  }

  function setBarFill(el, value) {
    if (!el) return;
    const n = Math.max(0, Math.min(100, Number(value) || 0));
    el.style.width = `${n}%`;
    el.classList.remove("is-warn", "is-bad");
    const tone = barToneClass(n);
    if (tone) el.classList.add(tone);
  }

  function setMetricTone(el, kind, value) {
    if (!el) return;
    el.classList.remove("is-ok", "is-warn", "is-bad");
    const tone = thresholdClass(kind, value);
    if (tone) el.classList.add(tone);
  }

  function statusRank(status) {
    const s = status || "down";
    if (s === "down" || s === "error") return 0;
    if (s === "building") return 1;
    if (s === "up") return 2;
    return 3;
  }

  function statusMark(status) {
    const s = status || "down";
    if (s === "up") return "✓";
    if (s === "building") return "…";
    return "✕";
  }

  // -- timing constants ------------------------------------------------------
  const POLL_MS = 1000;
  const CLOCK_MS = 15000;
  const SHIFT_MS = 60000;
  const SHIFT_PX = 6;
  const WAKE_REFRESH_MS = 60000;
  const DAYS = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];

  // -- poll / clock / anti-burn-in state --------------------------------------
  let lastScroll = "";
  let scrollAckTimer = null;
  let pollTimer = null;
  let clockTimer = null;
  let shiftTimer = null;
  let wakeRefreshTimer = null;
  let wakeLock = null;
  let videoFallbackOn = false;
  let polling = false;
  let orbitIdx = 0;
  let lastCpu = null;
  let lastRam = null;

  let expandMode = null;
  let lastStatus = null;
  let lastJiraBoardSig = "";
  let expandAnimTimer = null;
  let expandBusy = false;

  let chatLoading = false;
  let chatErrorTimer = null;
  let faceTalkTimer = null;
  let chatAbort = null;
  let chatThinkingTimer = null;
  let chatStatusPhase = "idle";
  let chatStreamSeen = false;


  // -- clock/timezone state -----------------------------------------------------
  let clockState = {
    timezone: "Asia/Almaty",
    city: "",
  };

  // -- anti-burn-in pixel-shift orbit points ------------------------------------
  const ORBIT = (() => {
    const pts = [];
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * Math.PI * 2;
      pts.push({
        x: Math.round(Math.cos(a) * SHIFT_PX),
        y: Math.round(Math.sin(a) * SHIFT_PX),
      });
    }
    return pts;
  })();

  // =========================================================================
  // Clock, weather, anti-burn-in pixel shift
  // =========================================================================
  function applyPixelShift() {
    const p = ORBIT[orbitIdx % ORBIT.length];
    els.stage.style.setProperty("--sx", `${p.x}px`);
    els.stage.style.setProperty("--sy", `${p.y}px`);
    orbitIdx = (orbitIdx + 1) % ORBIT.length;
  }

  function formatInTz(date, timezone) {
    try {
      const fmt = new Intl.DateTimeFormat("en-GB", {
        timeZone: timezone,
        hour: "2-digit",
        minute: "2-digit",
        second: "2-digit",
        day: "2-digit",
        month: "2-digit",
        weekday: "short",
        hour12: false,
      });
      const parts = Object.fromEntries(fmt.formatToParts(date).map((p) => [p.type, p.value]));
      return {
        time: `${parts.hour}:${parts.minute}:${parts.second}`,
        date: `${parts.day}.${parts.month}`,
        weekday: parts.weekday || DAYS[date.getDay()],
      };
    } catch (_) {
      const pad = (n) => String(n).padStart(2, "0");
      return {
        time: `${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`,
        date: `${pad(date.getDate())}.${pad(date.getMonth() + 1)}`,
        weekday: DAYS[date.getDay()],
      };
    }
  }

  function paintClock() {
    const wall = formatInTz(new Date(), clockState.timezone);
    els.clockTime.textContent = wall.time.slice(0, 5);
    if (clockState.city) {
      els.city.textContent = `${wall.weekday} ${wall.date} · ${clockState.city}`;
    }
  }

  function setTempClass(celsius) {
    setMetricTone(els.tempVal, "temp", celsius);
    if (!els.tempItem) return;
    els.tempItem.classList.remove("temp-ok", "temp-warn", "temp-hot");
    const tone = thresholdClass("temp", celsius);
    if (tone === "is-bad") els.tempItem.classList.add("temp-hot");
    else if (tone === "is-warn") els.tempItem.classList.add("temp-warn");
    else els.tempItem.classList.add("temp-ok");
  }

  function fmtTime(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const m = Math.floor(s / 60);
    const r = s % 60;
    return `${m}:${String(r).padStart(2, "0")}`;
  }

  function weatherModeOf(w) {
    const main = String((w && w.main) || "").toLowerCase();
    const desc = String((w && w.desc) || "").toLowerCase();
    const text = `${main} ${desc}`;
    if (text.includes("thunder")) return "storm";
    if (text.includes("snow") || text.includes("sleet") || text.includes("blizzard")) return "snow";
    if (text.includes("rain") || text.includes("drizzle") || text.includes("shower")) return "rain";
    if (text.includes("mist") || text.includes("fog") || text.includes("haze") || text.includes("smoke")) return "mist";
    if (text.includes("cloud")) return "clouds";
    if (text.includes("clear") || text.includes("sun")) return "clear";
    return "fallback";
  }

  const WEATHER_LOTTIE_SLUGS = {
    clear: "clear-day",
    clouds: "cloudy",
    rain: "rain",
    snow: "snow",
    storm: "thunderstorms-day-rain",
    mist: "mist",
  };

  let weatherLottieAnim = null;
  let weatherLottieMode = null;
  let weatherLottieJob = 0;
  let weatherLottieRuntimePromise = null;
  const weatherLottieJsonCache = new Map();

  function stopWeatherLottie() {
    if (els.weatherLottie) els.weatherLottie.classList.remove("is-visible");
    if (els.weatherScene) els.weatherScene.classList.remove("is-lottie");
    if (weatherLottieAnim) {
      try {
        weatherLottieAnim.stop();
      } catch (_) {}
      try {
        weatherLottieAnim.destroy();
      } catch (_) {}
    }
    weatherLottieAnim = null;
    weatherLottieMode = null;
  }

  function ensureLottieRuntime() {
    if (window.lottie && typeof window.lottie.loadAnimation === "function") {
      return Promise.resolve(window.lottie);
    }
    if (weatherLottieRuntimePromise) return weatherLottieRuntimePromise;
    weatherLottieRuntimePromise = new Promise((resolve, reject) => {
      const s = document.createElement("script");
      s.src = "/lottie.min.js";
      s.async = true;
      s.onload = () => {
        if (window.lottie && typeof window.lottie.loadAnimation === "function") {
          resolve(window.lottie);
          return;
        }
        reject(new Error("Lottie runtime not available"));
      };
      s.onerror = () => reject(new Error("Failed to load Lottie runtime"));
      document.head.appendChild(s);
    });
    return weatherLottieRuntimePromise;
  }

  async function getWeatherLottieJson(mode) {
    if (weatherLottieJsonCache.has(mode)) return weatherLottieJsonCache.get(mode);
    const slug = WEATHER_LOTTIE_SLUGS[mode];
    if (!slug) throw new Error(`No lottie slug for mode=${mode}`);
    const path = `/weather/lottie/${slug}.json`;
    const res = await fetch(path, { cache: "force-cache" });
    if (!res.ok) throw new Error(`Failed to load weather lottie json: ${path} (${res.status})`);
    const json = await res.json();
    weatherLottieJsonCache.set(mode, json);
    return json;
  }

  function startOrSwitchWeatherLottie(mode) {
    weatherLottieJob += 1;
    const jobId = weatherLottieJob;
    if (!els.weatherLottie) return;

    if (mode === weatherLottieMode && weatherLottieAnim) {
      try {
        weatherLottieAnim.stop();
        weatherLottieAnim.play();
      } catch (_) {}
      els.weatherLottie.classList.add("is-visible");
      if (els.weatherScene) els.weatherScene.classList.add("is-lottie");
      return;
    }

    (async () => {
      try {
        const lottie = await ensureLottieRuntime();
        const json = await getWeatherLottieJson(mode);
        if (jobId !== weatherLottieJob) return;

        if (weatherLottieAnim) {
          try {
            weatherLottieAnim.destroy();
          } catch (_) {}
        }

        els.weatherLottie.innerHTML = "";
        els.weatherLottie.classList.remove("is-visible");
        const anim = lottie.loadAnimation({
          container: els.weatherLottie,
          renderer: "svg",
          loop: true,
          autoplay: false,
          animationData: json,
        });
        weatherLottieAnim = anim;
        weatherLottieMode = mode;

        anim.goToAndPlay(0, true);
        els.weatherLottie.classList.add("is-visible");
        if (els.weatherScene) els.weatherScene.classList.add("is-lottie");
      } catch (_) {
        if (jobId !== weatherLottieJob) return;
        stopWeatherLottie();
      }
    })();
  }

  function renderWeatherScene(w) {
    if (!els.weatherScene) return;
    const mode = weatherModeOf(w);
    els.weatherScene.className = `weather-scene mode-${mode}`;
    const label = [w && w.desc, w && w.main, w && w.temp != null ? `${w.temp}°` : ""]
      .filter(Boolean)
      .join(" · ") || "Погода";
    els.weatherScene.setAttribute("aria-label", label);

    const reduced = prefersReducedMotion();
    const canUse = !reduced && mode !== "fallback" && !!els.weatherLottie;
    if (!canUse) {
      stopWeatherLottie();
      return;
    }
    startOrSwitchWeatherLottie(mode);
  }

  async function startVideoFallback() {
    if (!els.keepAwakeVideo || videoFallbackOn) return;
    try {
      els.keepAwakeVideo.muted = true;
      els.keepAwakeVideo.playsInline = true;
      await els.keepAwakeVideo.play();
      videoFallbackOn = true;
    } catch (_) {
      videoFallbackOn = false;
    }
  }

  // =========================================================================
  // Wake lock / keep-awake handling
  // =========================================================================
  function stopVideoFallback() {
    if (!els.keepAwakeVideo) return;
    try {
      els.keepAwakeVideo.pause();
    } catch (_) {}
    videoFallbackOn = false;
  }

  async function requestWakeLock() {
    if (document.visibilityState !== "visible") return;
    if (!navigator.wakeLock) {
      await startVideoFallback();
      return;
    }
    try {
      if (wakeLock && !wakeLock.released) return;
      wakeLock = await navigator.wakeLock.request("screen");
      wakeLock.addEventListener("release", () => {
        wakeLock = null;
        if (document.visibilityState === "visible") {
          requestWakeLock();
        }
      });
      stopVideoFallback();
    } catch (_) {
      await startVideoFallback();
    }
  }

  function scheduleWakeRefresh() {
    if (wakeRefreshTimer) clearInterval(wakeRefreshTimer);
    wakeRefreshTimer = setInterval(() => {
      if (document.visibilityState === "visible") requestWakeLock();
    }, WAKE_REFRESH_MS);
  }

  function enableKeepAwakeFromGesture() {
    requestWakeLock();
  }


  function fmtUptime(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    const d = Math.floor(s / 86400);
    const h = Math.floor((s % 86400) / 3600);
    const m = Math.floor((s % 3600) / 60);
    if (d > 0) return `${d}d ${h}h`;
    if (h > 0) return `${h}h ${m}m`;
    return `${m}m`;
  }

  function prefersReducedMotion() {
    try {
      return window.matchMedia && window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    } catch (_) {
      return false;
    }
  }

  function panelForExpand(name) {
    if (name === "system") return els.blockSystem;
    if (name === "jira") return els.blockJira;
    if (name === "chat") return els.blockChat;
    if (name === "office") return els.blockOffice;
    return null;
  }

  const MORPH_MS = 350;

  function clearExpandAnim() {
    if (expandAnimTimer) {
      clearTimeout(expandAnimTimer);
      expandAnimTimer = null;
    }
    [els.blockSystem, els.blockJira, els.blockChat, els.blockOffice].forEach((p) => {
      if (!p) return;
      p.classList.remove("is-flipping-in", "is-flipping-out", "is-morphing");
      p.style.transition = "";
      p.style.transform = "";
    });
  }

  function morphPanel(panel, applyLayout, done) {
    if (!panel) {
      applyLayout();
      if (done) done();
      return;
    }
    if (prefersReducedMotion()) {
      applyLayout();
      if (done) done();
      return;
    }
    const first = panel.getBoundingClientRect();
    applyLayout();
    const last = panel.getBoundingClientRect();
    const sx = first.width && last.width ? first.width / last.width : 1;
    const sy = first.height && last.height ? first.height / last.height : 1;
    const dx = first.left - last.left;
    const dy = first.top - last.top;
    if (
      Math.abs(dx) < 1 &&
      Math.abs(dy) < 1 &&
      Math.abs(sx - 1) < 0.02 &&
      Math.abs(sy - 1) < 0.02
    ) {
      if (done) done();
      return;
    }
    panel.classList.add("is-morphing");
    panel.style.transition = "none";
    panel.style.transform = `translate(${dx}px, ${dy}px) scale(${sx}, ${sy})`;
    requestAnimationFrame(() => {
      requestAnimationFrame(() => {
        panel.style.transition = `transform ${MORPH_MS}ms ease`;
        panel.style.transform = "none";
      });
    });
    expandAnimTimer = setTimeout(() => {
      panel.classList.remove("is-morphing");
      panel.style.transition = "";
      panel.style.transform = "";
      expandAnimTimer = null;
      if (done) done();
    }, MORPH_MS + 40);
  }

  function applyExpandLayout(name) {
    expandMode = name;
    els.stage.classList.remove("expand-system", "expand-jira", "expand-chat", "expand-office");
    els.stage.classList.add(`expand-${name}`);
    const panel = panelForExpand(name);
    if (panel && (name === "system" || name === "jira" || name === "office")) {
      panel.classList.add("is-flipped");
    }
    if (lastStatus) {
      if (name === "system") renderSystemDetail(lastStatus.system || {});
      if (name === "jira") {
        lastJiraBoardSig = "";
        renderJiraBoard(lastStatus.jira || {});
      }
      if (name === "office") renderOffice(lastStatus.office || {});
    }
  }

  const chatMq = window.matchMedia("(max-width: 900px), (orientation: portrait)");
  let chatDrawerOpen = false;

  function isMobileChat() {
    return chatMq.matches;
  }

  function openChatDrawer() {
    if (!els.blockChat) return;
    chatDrawerOpen = true;
    document.body.classList.add("chat-drawer-open");
    if (els.chatBackdrop) {
      els.chatBackdrop.classList.remove("hidden");
      els.chatBackdrop.setAttribute("aria-hidden", "false");
    }
    if (els.chatFab) els.chatFab.setAttribute("aria-expanded", "true");
    els.blockChat.setAttribute("aria-hidden", "false");
    if (els.chatInput) {
      setTimeout(() => els.chatInput.focus(), 220);
    }
  }

  function closeChatDrawer() {
    chatDrawerOpen = false;
    document.body.classList.remove("chat-drawer-open");
    if (els.chatBackdrop) {
      els.chatBackdrop.classList.add("hidden");
      els.chatBackdrop.setAttribute("aria-hidden", "true");
    }
    if (els.chatFab) els.chatFab.setAttribute("aria-expanded", "false");
    if (els.blockChat) els.blockChat.setAttribute("aria-hidden", isMobileChat() ? "true" : "false");
    if (els.chatInput) els.chatInput.blur();
  }

  function syncChatShellMode() {
    if (!isMobileChat()) {
      closeChatDrawer();
      if (els.blockChat) els.blockChat.setAttribute("aria-hidden", "false");
      return;
    }
    if (!chatDrawerOpen && els.blockChat) {
      els.blockChat.setAttribute("aria-hidden", "true");
    }
  }

  function openExpand(name) {
    if (!name || !els.stage || expandBusy) return;
    if (name === "chat" && isMobileChat()) {
      openChatDrawer();
      return;
    }
    if (expandMode === name) return;
    clearExpandAnim();
    const prev = expandMode;
    if (prev) {
      const prevPanel = panelForExpand(prev);
      if (prevPanel) {
        prevPanel.classList.remove("is-flipped", "is-expanded", "is-morphing");
        prevPanel.style.transition = "";
        prevPanel.style.transform = "";
      }
      els.stage.classList.remove("expand-system", "expand-jira", "expand-chat", "expand-office");
      expandMode = null;
    }
    const panel = panelForExpand(name);
    if (!panel) {
      applyExpandLayout(name);
      return;
    }
    expandBusy = true;
    morphPanel(
      panel,
      () => applyExpandLayout(name),
      () => {
        expandBusy = false;
      }
    );
  }

  function closeExpand() {
    if (!els.stage || expandBusy) return;
    closeOfficeEnv();
    const name = expandMode;
    if (!name) {
      els.stage.classList.remove("expand-system", "expand-jira", "expand-chat", "expand-office");
      return;
    }
    clearExpandAnim();
    const panel = panelForExpand(name);
    const finish = () => {
      expandMode = null;
      lastJiraBoardSig = "";
      els.stage.classList.remove("expand-system", "expand-jira", "expand-chat", "expand-office");
      if (panel) {
        panel.classList.remove("is-flipped", "is-expanded", "is-flipping-out", "is-flipping-in", "is-morphing");
        panel.style.transition = "";
        panel.style.transform = "";
      }
      expandBusy = false;
      expandAnimTimer = null;
    };
    if (!panel || prefersReducedMotion()) {
      finish();
      return;
    }
    expandBusy = true;
    morphPanel(
      panel,
      () => {
        if (panel) panel.classList.remove("is-flipped", "is-expanded");
        els.stage.classList.remove("expand-system", "expand-jira", "expand-chat", "expand-office");
        expandMode = null;
        lastJiraBoardSig = "";
      },
      () => {
        if (panel) {
          panel.classList.remove("is-morphing", "is-flipping-out", "is-flipping-in");
          panel.style.transition = "";
          panel.style.transform = "";
        }
        expandBusy = false;
        expandAnimTimer = null;
      }
    );
  }

  let officeBusy = false;
  let legacyMarkups = true;
  let officeEnvAppId = "";

  function officeCounts(apps) {
    const c = { up: 0, building: 0, down: 0, error: 0 };
    apps.forEach((a) => {
      const s = a.status || "down";
      if (c[s] != null) c[s] += 1;
      else c.down += 1;
    });
    return c;
  }

  function syncLegacyModeUi() {
    if (!els.officeMode) return;
    els.officeMode.querySelectorAll("[data-legacy-mode]").forEach((btn) => {
      const on = btn.getAttribute("data-legacy-mode") === (legacyMarkups ? "markups" : "remote");
      btn.classList.toggle("is-active", on);
    });
  }

  function shortGpuName(name) {
    return String(name || "")
      .replace(/^NVIDIA\s+/i, "")
      .replace(/^GeForce\s+/i, "")
      .trim();
  }

  function renderOfficeHostStats(office) {
    const hs = (office && office.host_stats) || {};
    const offline = office && office.ok === false;
    const cpu = offline ? 0 : Number(hs.cpu || 0);
    const ram = offline ? 0 : Number(hs.ram || 0);
    const disk = offline ? 0 : Number(hs.disk || 0);
    const gpuName = offline ? "" : String(hs.gpu_name || "").trim();
    const gpuShort = shortGpuName(gpuName);
    const gpuUtil = offline ? 0 : Number(hs.gpu_util || 0);
    const gpuMem = offline ? 0 : Number(hs.gpu_mem || 0);
    const gpuTemp = offline ? 0 : Number(hs.gpu_temp || 0);
    const gpuUsedMb = offline ? 0 : Number(hs.gpu_mem_used_mb || 0);
    const gpuTotalMb = offline ? 0 : Number(hs.gpu_mem_total_mb || 0);
    if (els.officeCpuVal) els.officeCpuVal.textContent = `${cpu}%`;
    setBarFill(els.officeCpuBar, cpu);
    if (els.officeRamVal) {
      const used = hs.ram_used_mb != null ? `${hs.ram_used_mb}/${hs.ram_total_mb || 0} · ${ram}%` : `${ram}%`;
      els.officeRamVal.textContent = offline ? "—" : used;
    }
    setBarFill(els.officeRamBar, ram);
    if (els.officeDiskVal) {
      const used = hs.disk_used_gb != null ? `${hs.disk_used_gb}/${hs.disk_total_gb || 0} GB · ${disk}%` : `${disk}%`;
      els.officeDiskVal.textContent = offline ? "—" : used;
    }
    setBarFill(els.officeDiskBar, disk);
    if (els.officeGpuRow) {
      if (!gpuName) {
        els.officeGpuRow.classList.add("hidden");
      } else {
        els.officeGpuRow.classList.remove("hidden");
        if (els.officeGpuLabel) els.officeGpuLabel.textContent = `${gpuShort || "GPU"} · util`;
        const usedGb = (gpuUsedMb / 1024).toFixed(1);
        const totalGb = (gpuTotalMb / 1024).toFixed(1);
        if (els.officeGpuVal) {
          els.officeGpuVal.textContent = `${gpuUtil}% · VRAM ${usedGb}/${totalGb} GB · ${gpuTemp}°C`;
        }
        setBarFill(els.officeGpuBar, gpuUtil);
      }
    }
    if (els.officeHostChips) {
      els.officeHostChips.innerHTML = "";
      const chips = offline
        ? [["Load", "—"], ["Uptime", "—"]]
        : [
            ["Load", `${hs.load_1 ?? 0} / ${hs.load_5 ?? 0} / ${hs.load_15 ?? 0}`],
            ["Uptime", fmtUptime(hs.uptime_sec)],
          ];
      chips.forEach(([label, value]) => {
        const chip = document.createElement("div");
        chip.className = "office-host-chip";
        chip.innerHTML = `<div class="meta-label">${label}</div><div class="meta-value">${value}</div>`;
        els.officeHostChips.appendChild(chip);
      });
    }
    let line = offline ? "sadu offline" : `cpu ${cpu}% · ram ${ram}% · disk ${disk}%`;
    if (!offline && gpuName) {
      const usedGb = (gpuUsedMb / 1024).toFixed(1);
      const totalGb = (gpuTotalMb / 1024).toFixed(1);
      line = `${gpuShort} · gpu ${gpuUtil}% · ${usedGb}/${totalGb} GB · ${gpuTemp}°C`;
    }
    if (els.officeHostFront) els.officeHostFront.textContent = line;
  }

  function renderOffice(office) {
    const apps = Array.isArray(office && office.apps) ? office.apps : [];
    const counts = officeCounts(apps);
    const offline = office && office.ok === false;
    if (office && typeof office.legacy_markups === "boolean") {
      legacyMarkups = office.legacy_markups;
    } else if (office && office.legacy_mode) {
      legacyMarkups = office.legacy_mode !== "remote";
    }
    syncLegacyModeUi();
    const downTotal = counts.down + counts.error;
    let summary = offline ? (office.error || "sadu unreachable") : "all up";
    let summaryTone = offline ? "is-muted" : "is-ok";
    if (!offline && downTotal > 0) {
      summary = `${downTotal} down`;
      summaryTone = "is-bad";
    } else if (!offline && counts.building > 0 && counts.up === 0) {
      summary = `${counts.building} build`;
      summaryTone = "is-muted";
    }
    if (els.officeSummary) {
      els.officeSummary.textContent = summary;
      els.officeSummary.classList.remove("is-ok", "is-bad", "is-muted");
      els.officeSummary.classList.add(summaryTone);
    }
    if (els.officeSummaryBack) {
      els.officeSummaryBack.textContent = offline
        ? summary
        : `${counts.up} up · ${counts.building} build · ${counts.down} down` +
          (counts.error ? ` · ${counts.error} err` : "");
    }
    const err = offline ? (office.error || "sadu unreachable") : "";
    if (els.officeError) {
      els.officeError.textContent = err;
      els.officeError.classList.toggle("hidden", !err);
    }
    if (els.officeErrorBack) {
      els.officeErrorBack.textContent = err;
      els.officeErrorBack.classList.toggle("hidden", !err);
    }
    if (els.officeHost) {
      const host = (office && (office.hostname || office.host)) || "sadu";
      const projects = (office && office.projects) || "";
      els.officeHost.textContent = projects ? `${host} · ${projects}` : host;
    }
    renderOfficeHostStats(office || {});
    if (els.officeStats) {
      els.officeStats.innerHTML = "";
      [
        ["up", "Up", counts.up],
        ["building", "Build", counts.building],
        ["down", "Down", counts.down],
        ["error", "Error", counts.error],
      ].forEach(([key, label, value]) => {
        const chip = document.createElement("div");
        const zero = Number(value) === 0;
        chip.className = `office-stat ${key}${zero ? " is-zero" : ""}`;
        chip.innerHTML = `<div class="office-stat-label">${label}</div><div class="office-stat-value">${value}</div>`;
        els.officeStats.appendChild(chip);
      });
    }
    if (els.officeFrontList) {
      els.officeFrontList.innerHTML = "";
      const ordered = apps.slice().sort((a, b) => {
        const d = statusRank(a.status) - statusRank(b.status);
        if (d !== 0) return d;
        return String(a.id || "").localeCompare(String(b.id || ""));
      });
      ordered.forEach((app) => {
        const status = app.status || "down";
        const li = document.createElement("li");
        li.className = `office-front-item ${status}`;
        const name = document.createElement("span");
        name.className = "office-front-name";
        name.textContent = app.id || "app";
        const mark = document.createElement("span");
        mark.className = "office-front-mark";
        mark.textContent = statusMark(status);
        li.appendChild(name);
        li.appendChild(mark);
        els.officeFrontList.appendChild(li);
      });
    }
    if (!els.officeList) return;
    els.officeList.innerHTML = "";
    const orderedApps = apps.slice().sort((a, b) => {
      const d = statusRank(a.status) - statusRank(b.status);
      if (d !== 0) return d;
      return String(a.id || "").localeCompare(String(b.id || ""));
    });
    orderedApps.forEach((app) => {
      const status = app.status || "down";
      const pids = Array.isArray(app.pids) ? app.pids : [];
      const li = document.createElement("li");
      li.className = "office-row";
      li.dataset.status = status;

      const top = document.createElement("div");
      top.className = "office-row-top";

      const statusDot = document.createElement("span");
      statusDot.className = "office-row-status";
      statusDot.setAttribute("aria-hidden", "true");

      const main = document.createElement("div");
      main.className = "office-row-main";
      const title = document.createElement("div");
      title.className = "office-row-title";
      title.textContent = app.id;
      const meta = document.createElement("div");
      meta.className = "office-row-meta";
      const bits = [];
      if (app.port != null) bits.push(`:${app.port}`);
      if (app.detail) bits.push(app.detail);
      else if (app.id === "legacy") bits.push(legacyMarkups ? "markups" : "remote");
      if (app.mode && app.id === "legacy" && !(app.detail || "").includes(app.mode)) bits.push(app.mode);
      if (pids.length) bits.push(`pid ${pids.join(",")}`);
      meta.textContent = bits.join(" · ") || "—";
      main.appendChild(title);
      main.appendChild(meta);

      const badge = document.createElement("span");
      badge.className = `office-badge ${status}`;
      badge.textContent = status;

      top.appendChild(statusDot);
      top.appendChild(main);
      top.appendChild(badge);

      const btns = document.createElement("div");
      btns.className = "office-row-btns";
      const actions =
        status === "up" || status === "building"
          ? [
              ["restart", "Restart"],
              ["stop", "Stop"],
            ]
          : [
              ["start", "Start"],
              ["restart", "Restart"],
            ];
      actions.forEach(([action, label]) => {
        const b = document.createElement("button");
        b.type = "button";
        b.textContent = label;
        b.dataset.officeAction = action;
        b.dataset.officeId = app.id;
        if (officeBusy) b.disabled = true;
        btns.appendChild(b);
      });
      const envBtn = document.createElement("button");
      envBtn.type = "button";
      envBtn.textContent = "Env";
      envBtn.dataset.officeEnv = app.id;
      if (app.id === "legacy") {
        envBtn.disabled = true;
        envBtn.title = "legacy uses .config.v.json";
      } else if (officeBusy) {
        envBtn.disabled = true;
      }
      btns.appendChild(envBtn);

      li.appendChild(top);
      li.appendChild(btns);
      els.officeList.appendChild(li);
    });

    if (els.officeActions) {
      els.officeActions.querySelectorAll("button").forEach((b) => {
        b.disabled = officeBusy;
      });
    }
    if (els.officeMode) {
      els.officeMode.querySelectorAll("button").forEach((b) => {
        b.disabled = officeBusy;
      });
    }
  }

  function officePayloadFromAction(data) {
    const prev = (lastStatus && lastStatus.office) || {};
    return {
      ok: !!data.ok,
      error: data.error || "",
      apps: data.apps || prev.apps || [],
      host: data.hostname || data.host || prev.hostname || prev.host || "",
      hostname: data.hostname || data.host || prev.hostname || prev.host || "",
      projects: data.projects || prev.projects || "",
      host_stats: data.host_stats || prev.host_stats || {},
      legacy_markups: typeof data.legacy_markups === "boolean" ? data.legacy_markups : prev.legacy_markups,
      legacy_mode: data.legacy_mode || prev.legacy_mode,
    };
  }

  function setOfficeEnvMsg(text, isError) {
    if (!els.officeEnvMsg) return;
    els.officeEnvMsg.textContent = text || "";
    els.officeEnvMsg.classList.toggle("hidden", !text);
    els.officeEnvMsg.classList.toggle("is-error", !!isError);
  }

  function closeOfficeEnv() {
    officeEnvAppId = "";
    if (els.officeEnv) {
      els.officeEnv.classList.add("hidden");
      els.officeEnv.setAttribute("aria-hidden", "true");
    }
    if (els.officeEnvEditor) els.officeEnvEditor.value = "";
    setOfficeEnvMsg("", false);
  }

  function openOfficeEnvShell(id, path, content, exists) {
    officeEnvAppId = id || "";
    if (els.officeEnvTitle) els.officeEnvTitle.textContent = `${id} · .env`;
    if (els.officeEnvPath) {
      els.officeEnvPath.textContent = path || (exists === false ? "(new file)" : "—");
    }
    if (els.officeEnvEditor) els.officeEnvEditor.value = content || "";
    setOfficeEnvMsg(exists === false ? "File missing — Save will create .env" : "", false);
    if (els.officeEnv) {
      els.officeEnv.classList.remove("hidden");
      els.officeEnv.setAttribute("aria-hidden", "false");
    }
    if (els.officeEnvEditor) els.officeEnvEditor.focus();
  }

  async function officeAction(action, id, extra) {
    if (officeBusy) return null;
    officeBusy = true;
    if (els.officeActions) {
      els.officeActions.querySelectorAll("button").forEach((b) => {
        b.disabled = true;
      });
    }
    if (els.officeMode) {
      els.officeMode.querySelectorAll("button").forEach((b) => {
        b.disabled = true;
      });
    }
    if (els.officeList) {
      els.officeList.querySelectorAll("button").forEach((b) => {
        b.disabled = true;
      });
    }
    if (els.officeEnvSave) els.officeEnvSave.disabled = true;
    if (els.officeEnvSaveRestart) els.officeEnvSaveRestart.disabled = true;
    let data = null;
    try {
      const body = Object.assign(
        { action, id: id || "all", legacy_markups: legacyMarkups },
        extra || {}
      );
      const res = await fetch("/api/office", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      data = await res.json().catch(() => ({}));
      if (data && data.apps) {
        const next = officePayloadFromAction(data);
        if (lastStatus) lastStatus.office = next;
        officeBusy = false;
        if (action !== "get-env") renderOffice(next);
      } else if (action !== "get-env") {
        officeBusy = false;
        await fetchStatus();
      }
    } catch (_) {
      data = { ok: false, error: "request failed" };
    } finally {
      officeBusy = false;
      if (els.officeActions) {
        els.officeActions.querySelectorAll("button").forEach((b) => {
          b.disabled = false;
        });
      }
      if (els.officeMode) {
        els.officeMode.querySelectorAll("button").forEach((b) => {
          b.disabled = false;
        });
      }
      if (els.officeList) {
        els.officeList.querySelectorAll("button").forEach((b) => {
          b.disabled = false;
        });
      }
      if (els.officeEnvSave) els.officeEnvSave.disabled = false;
      if (els.officeEnvSaveRestart) els.officeEnvSaveRestart.disabled = false;
    }
    return data;
  }

  async function openOfficeEnv(id) {
    if (!id || id === "legacy") {
      openOfficeEnvShell("legacy", "", "", false);
      setOfficeEnvMsg("legacy uses .config.v.json — no .env", true);
      if (els.officeEnvEditor) els.officeEnvEditor.disabled = true;
      if (els.officeEnvSave) els.officeEnvSave.disabled = true;
      if (els.officeEnvSaveRestart) els.officeEnvSaveRestart.disabled = true;
      return;
    }
    if (els.officeEnvEditor) els.officeEnvEditor.disabled = false;
    const data = await officeAction("get-env", id);
    if (!data || !data.ok) {
      openOfficeEnvShell(id, "", "", false);
      setOfficeEnvMsg((data && (data.error || data.detail)) || "failed to load .env", true);
      return;
    }
    openOfficeEnvShell(id, data.path || "", data.content || "", !!data.exists);
  }

  async function saveOfficeEnv(restart) {
    if (!officeEnvAppId || officeEnvAppId === "legacy") return;
    const content = els.officeEnvEditor ? els.officeEnvEditor.value : "";
    const action = restart ? "set-env-restart" : "set-env";
    setOfficeEnvMsg(restart ? "Saving & restarting…" : "Saving…", false);
    const data = await officeAction(action, officeEnvAppId, { content });
    if (!data || !data.ok) {
      setOfficeEnvMsg((data && (data.error || data.detail)) || "save failed", true);
      return;
    }
    setOfficeEnvMsg(restart ? "Saved & restarted" : "Saved", false);
    if (els.officeEnvPath && data.path) els.officeEnvPath.textContent = data.path;
  }

  // =========================================================================
  // System detail panel (expanded view: top processes, meta chips)
  // =========================================================================
  function renderSystemDetail(s) {
    if (!els.systemDetailGrid) return;
    const chips = [
      ["CPU", `${s.cpu ?? 0}%`],
      ["RAM", `${s.ram_used_mb ?? 0}/${s.ram_total_mb ?? 0} · ${s.ram ?? 0}%`],
      ["Swap", `${s.swap_used_mb ?? 0}/${s.swap_total_mb ?? 0} · ${s.swap ?? 0}%`],
      ["Disk", `${s.disk_used_gb ?? 0}/${s.disk_total_gb ?? 0} GB · ${s.disk ?? 0}%`],
      ["Temp", `${s.temp ?? 0}°C`],
      ["Fan", `${s.fan ?? 0}%`],
      ["Load", `${s.load_1 ?? 0} / ${s.load_5 ?? 0} / ${s.load_15 ?? 0}`],
      ["Uptime", fmtUptime(s.uptime_sec)],
      ["IP", s.ip || "—"],
    ];
    els.systemDetailGrid.innerHTML = chips
      .map(
        ([label, value]) =>
          `<div class="detail-chip"><div class="meta-label">${label}</div><div class="meta-value">${value}</div></div>`
      )
      .join("");
    const procs = Array.isArray(s.top_procs) ? s.top_procs : [];
    if (els.procTableBody) {
      els.procTableBody.innerHTML = procs.length
        ? procs
            .map(
              (p) =>
                `<tr><td>${p.pid ?? ""}</td><td>${p.name || "—"}</td><td>${p.cpu ?? 0}%</td><td>${p.mem ?? 0}%</td></tr>`
            )
            .join("")
        : `<tr><td colspan="4">no processes</td></tr>`;
    }
  }


  // =========================================================================
  // Jira board rendering (compact + expanded views)
  // =========================================================================
  function captureJiraExpandScroll() {
    const board = els.jiraBoardFull;
    if (!board) return null;
    return {
      left: board.scrollLeft,
      cols: Array.from(board.querySelectorAll(".issue-list")).map((ul) => ul.scrollTop),
      childCount: board.children.length,
      firstKey: (board.querySelector(".issue-key") || {}).textContent || "",
    };
  }

  function restoreJiraExpandScroll(snap) {
    const board = els.jiraBoardFull;
    if (!board || !snap) return;
    board.scrollLeft = snap.left || 0;
    const lists = board.querySelectorAll(".issue-list");
    (snap.cols || []).forEach((top, i) => {
      if (lists[i]) lists[i].scrollTop = top || 0;
    });
  }

  function jiraBoardSig(j) {
    const cols = Array.isArray(j && j.columns) && j.columns.length
      ? j.columns
      : [
          { name: (j && j.todo_label) || "To Do", count: j && j.todo, issues: (j && j.todo_issues) || [] },
          { name: (j && j.wip_label) || "WIP", count: j && j.in_progress, issues: (j && j.wip_issues) || [] },
        ];
    return JSON.stringify(
      cols.map((c) => [
        c.name || "",
        c.count ?? ((c.issues || []).length),
        (c.issues || []).map((i) => [i.key || "", i.summary || ""]),
      ])
    );
  }

  function renderJiraBoard(j) {
    if (!els.jiraBoardFull) return;
    const cols = Array.isArray(j.columns) && j.columns.length
      ? j.columns
      : [
          { name: j.todo_label || "To Do", count: j.todo, issues: j.todo_issues || [] },
          { name: j.wip_label || "WIP", count: j.in_progress, issues: j.wip_issues || [] },
        ];
    const sig = jiraBoardSig(j);
    const hasDom = els.jiraBoardFull.children.length > 0;
    if (hasDom && sig === lastJiraBoardSig) return;
    lastJiraBoardSig = sig;
    els.jiraBoardFull.innerHTML = "";
    cols.forEach((col) => {
      const wrap = document.createElement("div");
      wrap.className = "jira-col-full";
      const head = document.createElement("div");
      head.className = "issue-col-head";
      head.innerHTML = `<span>${col.name || "—"}</span><span class="issue-count">${col.count ?? (col.issues || []).length}</span>`;
      const ul = document.createElement("ul");
      ul.className = "issue-list";
      renderIssueList(ul, col.issues || [], {
        kind: "todo",
        browseBase: j.browse_base || "",
      });
      wrap.appendChild(head);
      wrap.appendChild(ul);
      els.jiraBoardFull.appendChild(wrap);
    });
  }

  function showChatError(msg) {
    if (!els.chatError) return;
    els.chatError.textContent = msg || "Ask error";
    els.chatError.classList.remove("hidden");
    if (chatErrorTimer) clearTimeout(chatErrorTimer);
    chatErrorTimer = setTimeout(() => {
      els.chatError.classList.add("hidden");
    }, 4000);
  }

  function setOrbState(state) {
    if (!els.assistantOrb) return;
    els.assistantOrb.classList.remove("idle", "thinking", "talking");
    els.assistantOrb.classList.add(state || "idle");
  }

  function setAskControlsDisabled(on) {
    if (els.chatSend) els.chatSend.disabled = on || llmBusy;
    if (els.chatClear) els.chatClear.disabled = false;
    if (els.askActions) {
      els.askActions.querySelectorAll("[data-ask-mode]").forEach((btn) => {
        btn.disabled = on || llmBusy;
      });
    }
    syncLlmSegDisabled();
  }

  function syncLlmSegDisabled() {
    if (!els.chatModelSeg) return;
    els.chatModelSeg.querySelectorAll("[data-llm]").forEach((btn) => {
      btn.disabled = llmBusy || chatLoading;
    });
  }

  function normalizeChatFont(size) {
    const raw = String(size || "").trim();
    if (CHAT_FS_MAP[raw]) return raw;
    if (CHAT_FS_LEGACY[raw]) return CHAT_FS_LEGACY[raw];
    return "16";
  }

  function applyChatFont(size) {
    const key = normalizeChatFont(size);
    chatFs = key;
    if (els.blockChat) els.blockChat.style.setProperty("--chat-fs", CHAT_FS_MAP[key]);
    try {
      localStorage.setItem(CHAT_FS_KEY, key);
    } catch (_) {}
    if (els.chatFontSeg) {
      els.chatFontSeg.querySelectorAll("[data-fs]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.getAttribute("data-fs") === key);
      });
    }
  }

  function loadChatFont() {
    let saved = "16";
    try {
      saved = localStorage.getItem(CHAT_FS_KEY) || "16";
    } catch (_) {}
    applyChatFont(saved);
  }

  function clearLlmStatusTimer() {
    if (llmStatusTimer) {
      clearTimeout(llmStatusTimer);
      llmStatusTimer = null;
    }
  }

  function showLlmStatus(text, sticky) {
    clearLlmStatusTimer();
    setAskStatus(text || "Меняю модель…");
    if (els.chatThinking) els.chatThinking.classList.remove("hidden");
    if (!sticky) {
      llmStatusTimer = setTimeout(() => {
        if (!chatLoading && !llmBusy && els.chatThinking) {
          els.chatThinking.classList.add("hidden");
        }
        llmStatusTimer = null;
      }, 2000);
    }
  }

  function hideLlmStatus() {
    clearLlmStatusTimer();
    if (!chatLoading && els.chatThinking) {
      els.chatThinking.classList.add("hidden");
    }
  }

  function setChatSettingsOpen(open) {
    chatSettingsOpen = !!open;
    if (els.chatSettings) els.chatSettings.classList.toggle("hidden", !chatSettingsOpen);
    if (els.chatSettingsBtn) {
      els.chatSettingsBtn.classList.toggle("is-open", chatSettingsOpen);
      els.chatSettingsBtn.setAttribute("aria-expanded", chatSettingsOpen ? "true" : "false");
    }
    if (chatSettingsOpen) refreshLlmInfo();
  }

  function renderLlmInfo(info) {
    llmInfo = info || llmInfo;
    const id = llmInfo.id || null;
    if (els.chatModelSeg) {
      els.chatModelSeg.querySelectorAll("[data-llm]").forEach((btn) => {
        btn.classList.toggle("is-active", btn.getAttribute("data-llm") === id);
      });
    }
    if (els.chatModelMeta) {
      const label = llmInfo.label || (id ? id.toUpperCase() : "—");
      let status = "недоступно";
      if (llmInfo.switching) status = "переключаю…";
      else if (llmInfo.ready) status = "ready";
      else if (llmInfo.active) status = "загрузка…";
      els.chatModelMeta.textContent = `${label} · ${status}`;
    }
    syncLlmSegDisabled();
  }

  async function refreshLlmInfo() {
    try {
      const res = await fetch("/api/office", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "get-llm" }),
        cache: "no-store",
      });
      const data = await res.json().catch(() => ({}));
      if (data && data.ok) {
        renderLlmInfo(data);
        return data;
      }
      renderLlmInfo({
        id: null,
        label: "—",
        ready: false,
        switching: false,
        active: false,
      });
      if (els.chatModelMeta) {
        els.chatModelMeta.textContent = (data && data.error) || "sadu unreachable";
      }
      return data;
    } catch (_) {
      if (els.chatModelMeta) els.chatModelMeta.textContent = "sadu unreachable";
      return null;
    }
  }

  function stopLlmPoll() {
    if (llmPollTimer) {
      clearInterval(llmPollTimer);
      llmPollTimer = null;
    }
  }

  function startLlmPoll(expectId, label) {
    stopLlmPoll();
    const started = Date.now();
    llmPollTimer = setInterval(async () => {
      const data = await refreshLlmInfo();
      const ready =
        data &&
        data.ok &&
        data.ready &&
        (!expectId || data.id === expectId) &&
        !data.switching;
      if (ready || Date.now() - started > 120000) {
        stopLlmPoll();
        llmBusy = false;
        setAskControlsDisabled(chatLoading);
        if (ready) {
          const readyLabel = (data && data.label) || label || expectId;
          showLlmStatus("Модель готова: " + readyLabel, false);
        } else {
          if (els.chatModelMeta) {
            els.chatModelMeta.textContent =
              (data && data.label ? data.label + " · " : "") + "timeout";
          }
          showLlmStatus("Не удалось сменить модель", false);
        }
      }
    }, 2000);
  }

  async function switchLlm(modelId) {
    const id = String(modelId || "").toLowerCase();
    if (!id || llmBusy || chatLoading) return;
    if (llmInfo.id === id && llmInfo.ready) return;
    const label = id === "4b" ? "Qwen3.5 4B" : id === "9b" ? "Qwen3.5 9B" : id;
    llmBusy = true;
    setAskControlsDisabled(chatLoading);
    showLlmStatus("Меняю модель на " + label + "…", true);
    if (els.chatModelMeta) els.chatModelMeta.textContent = label + " · переключаю…";
    try {
      const res = await fetch("/api/office", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "set-llm", id }),
      });
      const data = await res.json().catch(() => ({}));
      if (!data || !data.ok) {
        llmBusy = false;
        setAskControlsDisabled(chatLoading);
        if (els.chatModelMeta) {
          els.chatModelMeta.textContent = (data && data.error) || "switch failed";
        }
        showLlmStatus((data && data.error) || "Не удалось сменить модель", false);
        await refreshLlmInfo();
        return;
      }
      renderLlmInfo(Object.assign({}, data, { switching: true, ready: false }));
      startLlmPoll(id, label);
    } catch (_) {
      llmBusy = false;
      setAskControlsDisabled(chatLoading);
      if (els.chatModelMeta) els.chatModelMeta.textContent = "switch failed";
      showLlmStatus("Не удалось сменить модель", false);
    }
  }

  function setAskStatus(text) {
    if (!els.chatThinking) return;
    const value = typeof text === "object" && text ? text : { label: text };
    const label = String(value.label || "").trim() || "Думаю...";
    const sub = String(value.sub || "").trim();
    const phase = String(value.phase || chatStatusPhase || "thinking");
    chatStatusPhase = phase;
    if (els.chatThinkingLabel) els.chatThinkingLabel.textContent = label;
    if (els.chatThinkingSub) {
      els.chatThinkingSub.textContent = sub || (
        phase === "tooling" ? "Выполняю шаги" :
        phase === "streaming" ? "Ответ уже приходит" :
        phase === "error" ? "Что-то пошло не так" :
        "Готовлю ответ"
      );
    }
    if (els.chatThinkingBar) els.chatThinkingBar.dataset.phase = phase;
    els.chatThinking.dataset.phase = phase;
    els.chatThinking.classList.remove("hidden");
  }

  function clearAskThinkingTimer() {
    if (chatThinkingTimer) {
      clearTimeout(chatThinkingTimer);
      chatThinkingTimer = null;
    }
  }

  function scheduleAskThinkingProgress() {
    clearAskThinkingTimer();
    if (!chatLoading || chatStatusPhase === "streaming") return;
    chatThinkingTimer = setTimeout(() => {
      if (!chatLoading || chatStatusPhase === "streaming") return;
      setAskStatus({ label: "Собираю ответ...", sub: "Проверяю контекст", phase: "thinking" });
      chatThinkingTimer = setTimeout(() => {
        if (!chatLoading || chatStatusPhase === "streaming") return;
        setAskStatus({ label: "Ещё работаю...", sub: "Ответ может быть длинным", phase: "thinking" });
      }, 14000);
    }, 6000);
  }

  function setAskLoading(on) {
    chatLoading = !!on;
    chatStreamSeen = false;
    clearAskThinkingTimer();
    if (els.chatThinking) {
      if (chatLoading) {
        setAskStatus({ label: "Думаю...", sub: "Готовлю ответ", phase: "thinking" });
        scheduleAskThinkingProgress();
      } else if (!llmBusy) {
        els.chatThinking.classList.add("hidden");
        if (els.chatThinkingLabel) els.chatThinkingLabel.textContent = "Думаю...";
        if (els.chatThinkingSub) els.chatThinkingSub.textContent = "Готовлю ответ";
        delete els.chatThinking.dataset.phase;
      }
    }
    setAskControlsDisabled(chatLoading);
    if (chatLoading) {
      if (faceTalkTimer) {
        clearTimeout(faceTalkTimer);
        faceTalkTimer = null;
      }
      setOrbState("thinking");
    } else if (!faceTalkTimer) {
      setOrbState("idle");
    }
  }

  function playOrbTalk() {
    if (!els.assistantOrb) return;
    if (faceTalkTimer) clearTimeout(faceTalkTimer);
    setOrbState("talking");
    faceTalkTimer = setTimeout(() => {
      faceTalkTimer = null;
      if (!chatLoading) setOrbState("idle");
    }, 850);
  }

  function escapeHtml(text) {
    return String(text)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function formatInlineMd(text) {
    let html = escapeHtml(text);
    html = html.replace(/`([^`]+)`/g, "<code>$1</code>");
    html = html.replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>");
    html = html.replace(/(^|[^*\n])\*([^*\n]+)\*(?!\*)/g, "$1<em>$2</em>");
    return html;
  }

  function renderMarkdown(text) {
    const lines = String(text || "").replace(/\r\n/g, "\n").split("\n");
    const out = [];
    let listType = null;

    const closeList = () => {
      if (!listType) return;
      out.push(listType === "ol" ? "</ol>" : "</ul>");
      listType = null;
    };

    lines.forEach((raw) => {
      const line = raw.replace(/\s+$/g, "");
      if (!line.trim()) {
        closeList();
        return;
      }
      const heading = line.match(/^(#{1,3})\s+(.+)$/);
      if (heading) {
        closeList();
        const level = heading[1].length;
        out.push(`<h${level}>${formatInlineMd(heading[2].trim())}</h${level}>`);
        return;
      }
      const ul = line.match(/^\s*[-*•]\s+(.+)$/);
      if (ul) {
        if (listType !== "ul") {
          closeList();
          out.push("<ul>");
          listType = "ul";
        }
        out.push(`<li>${formatInlineMd(ul[1].trim())}</li>`);
        return;
      }
      const ol = line.match(/^\s*(\d+)[.)]\s+(.+)$/);
      if (ol) {
        if (listType !== "ol") {
          closeList();
          out.push("<ol>");
          listType = "ol";
        }
        out.push(`<li>${formatInlineMd(ol[2].trim())}</li>`);
        return;
      }
      closeList();
      out.push(`<p>${formatInlineMd(line)}</p>`);
    });
    closeList();
    return out.join("");
  }

  function syncHasImagesClass() {
    if (!els.chatFace) return;
    const live = !!(els.askImages && els.askImages.querySelector("img"));
    const threaded = !!(els.askThread && els.askThread.querySelector(".ask-msg img.ask-shot"));
    els.chatFace.classList.toggle("has-images", live || threaded);
  }

  function scrollAskThreadBottom() {
    if (!els.askThread) return;
    els.askThread.scrollTop = els.askThread.scrollHeight;
  }

  let streamingMsg = null;
  let activeAskChoices = null;

  function syncAskThreadEmpty() {
    if (!els.askThread) return;
    const has = !!els.askThread.querySelector(".ask-msg");
    els.askThread.classList.toggle("empty", !has);
  }

  function clearAskThread() {
    if (!els.askThread) return;
    els.askThread.innerHTML = "";
    streamingMsg = null;
    activeAskChoices = null;
    syncAskThreadEmpty();
    syncHasImagesClass();
  }

  function clearAskChoices() {
    if (activeAskChoices && activeAskChoices.isConnected) {
      activeAskChoices.remove();
    }
    activeAskChoices = null;
  }

  function normalizeAskOptions(raw) {
    if (!Array.isArray(raw)) return [];
    const out = [];
    const seen = {};
    raw.forEach((item) => {
      if (typeof item !== "string") return;
      const label = item.replace(/\s+/g, " ").trim();
      if (!label) return;
      const key = label.toLowerCase();
      if (seen[key]) return;
      seen[key] = true;
      out.push(label);
    });
    return out.slice(0, 4);
  }

  function submitAskChoice(label) {
    const text = String(label || "").trim();
    if (!text || chatLoading || llmBusy) return;
    clearAskChoices();
    sendAsk("ask", text);
  }

  function renderAskChoices(options, hostMsg) {
    clearAskChoices();
    const list = normalizeAskOptions(options);
    if (!list.length || !els.askThread) return null;
    const wrap = document.createElement("div");
    wrap.className = "ask-choices";
    list.forEach((label) => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "ask-choice";
      btn.textContent = label;
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        submitAskChoice(label);
      });
      wrap.appendChild(btn);
    });
    const row = document.createElement("div");
    row.className = "ask-choice-custom-row";
    const input = document.createElement("input");
    input.type = "text";
    input.className = "ask-choice-custom";
    input.placeholder = "Свой вариант";
    input.autocomplete = "off";
    const sendBtn = document.createElement("button");
    sendBtn.type = "button";
    sendBtn.className = "ask-choice-send";
    sendBtn.textContent = "OK";
    const submitCustom = () => {
      submitAskChoice(input.value);
    };
    sendBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      submitCustom();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Enter") {
        e.preventDefault();
        e.stopPropagation();
        submitCustom();
      }
    });
    input.addEventListener("click", (e) => e.stopPropagation());
    input.addEventListener("pointerdown", (e) => e.stopPropagation());
    row.appendChild(input);
    row.appendChild(sendBtn);
    wrap.appendChild(row);
    wrap.addEventListener("click", (e) => e.stopPropagation());
    wrap.addEventListener("pointerdown", (e) => e.stopPropagation());
    if (hostMsg && hostMsg.isConnected) {
      hostMsg.appendChild(wrap);
    } else {
      els.askThread.appendChild(wrap);
    }
    activeAskChoices = wrap;
    scrollAskIfNeeded(true);
    try {
      input.focus();
    } catch (_) {}
    return wrap;
  }

  function isAskNearBottom(threshold) {
    if (!els.askThread) return true;
    const gap = els.askThread.scrollHeight - els.askThread.scrollTop - els.askThread.clientHeight;
    return gap <= (threshold == null ? 80 : threshold);
  }

  function scrollAskIfNeeded(force) {
    if (!els.askThread) return;
    if (force || isAskNearBottom()) {
      els.askThread.scrollTop = els.askThread.scrollHeight;
    }
  }

  function ensureStreamingBubble(kind) {
    if (streamingMsg && streamingMsg.isConnected) {
      if (kind === "ask") streamingMsg.classList.add("clarify");
      else streamingMsg.classList.remove("clarify");
      return streamingMsg;
    }
    if (!els.askThread) return null;
    const msg = document.createElement("div");
    msg.className = "ask-msg assistant streaming";
    if (kind === "ask") msg.classList.add("clarify");
    const body = document.createElement("div");
    body.className = "ask-msg-body";
    msg.appendChild(body);
    els.askThread.appendChild(msg);
    streamingMsg = msg;
    syncAskThreadEmpty();
    scrollAskIfNeeded(true);
    return msg;
  }

  function updateStreamingBubble(text, kind) {
    const msg = ensureStreamingBubble(kind);
    if (!msg) return;
    const body = msg.querySelector(".ask-msg-body");
    if (body) body.textContent = String(text || "");
    if (els.chatThinking) els.chatThinking.classList.add("hidden");
    setOrbState("talking");
    scrollAskIfNeeded(false);
  }

  function removeStreamingBubble() {
    if (streamingMsg && streamingMsg.isConnected) {
      streamingMsg.remove();
    }
    streamingMsg = null;
    syncAskThreadEmpty();
  }

  function finalizeStreamingBubble(reply, options) {
    const opts = options && typeof options === "object" ? options : {};
    const text = String(reply || "").trim();
    const msg = streamingMsg && streamingMsg.isConnected ? streamingMsg : ensureStreamingBubble(opts.kind);
    streamingMsg = null;
    if (!msg) {
      return appendAskMessage("assistant", text, opts);
    }
    msg.classList.remove("streaming");
    if (opts.kind === "ask") msg.classList.add("clarify");
    else msg.classList.remove("clarify");
    const body = msg.querySelector(".ask-msg-body") || document.createElement("div");
    body.className = "ask-msg-body";
    if (!body.parentNode) msg.appendChild(body);
    body.innerHTML = renderMarkdown(text);
    let wrap = msg.querySelector(".ask-msg-images");
    if (wrap) wrap.remove();
    const images = Array.isArray(opts.images) ? opts.images : [];
    if (images.length) {
      wrap = document.createElement("div");
      wrap.className = "ask-msg-images";
      images.forEach((item) => {
        if (!item || typeof item !== "object") return;
        const url = String(item.url || "").trim();
        if (!url) return;
        const img = document.createElement("img");
        img.className = "ask-shot";
        img.src = url;
        img.alt = String(item.summary || "screenshot");
        img.dataset.url = url;
        img.addEventListener("click", () => openAskLightbox(url));
        wrap.appendChild(img);
      });
      msg.appendChild(wrap);
    }
    syncAskThreadEmpty();
    syncHasImagesClass();
    scrollAskIfNeeded(true);
    return msg;
  }

  function collectLiveAskImages() {
    if (!els.askImages) return [];
    return Array.prototype.map
      .call(els.askImages.querySelectorAll("img.ask-shot"), (img) => ({
        url: String(img.dataset.url || "").trim(),
        summary: String(img.alt || "screenshot"),
      }))
      .filter((item) => item.url);
  }

  function appendAskMessage(role, content, options) {
    if (!els.askThread) return null;
    const opts = options && typeof options === "object" ? options : {};
    const text = String(content || "").trim();
    if (!text && !(Array.isArray(opts.images) && opts.images.length)) return null;
    const msg = document.createElement("div");
    msg.className = "ask-msg " + (role === "user" ? "user" : "assistant");
    if (opts.kind === "ask") msg.classList.add("clarify");
    if (role === "user") {
      const body = document.createElement("div");
      body.className = "ask-msg-body";
      body.textContent = text;
      msg.appendChild(body);
    } else {
      const body = document.createElement("div");
      body.className = "ask-msg-body";
      body.innerHTML = renderMarkdown(text);
      msg.appendChild(body);
      const images = Array.isArray(opts.images) ? opts.images : [];
      if (images.length) {
        const wrap = document.createElement("div");
        wrap.className = "ask-msg-images";
        images.forEach((item) => {
          if (!item || typeof item !== "object") return;
          const url = String(item.url || "").trim();
          if (!url) return;
          const img = document.createElement("img");
          img.className = "ask-shot";
          img.src = url + (url.includes("?") ? "&" : "?") + "t=" + Date.now();
          img.alt = String(item.summary || "screenshot");
          img.loading = "lazy";
          img.dataset.url = url;
          img.tabIndex = 0;
          img.setAttribute("role", "button");
          img.addEventListener("click", (e) => {
            e.preventDefault();
            e.stopPropagation();
            openAskLightbox(url);
          });
          img.addEventListener("keydown", (e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              openAskLightbox(url);
            }
          });
          wrap.appendChild(img);
        });
        if (wrap.childNodes.length) msg.appendChild(wrap);
      }
    }
    els.askThread.appendChild(msg);
    syncAskThreadEmpty();
    syncHasImagesClass();
    scrollAskThreadBottom();
    return msg;
  }

  function renderAskHistory(messages) {
    clearAskThread();
    const list = Array.isArray(messages) ? messages : [];
    list.forEach((item) => {
      if (!item || typeof item !== "object") return;
      const role = item.role === "user" ? "user" : "assistant";
      const content = String(item.content || "").trim();
      if (!content) return;
      appendAskMessage(role, content);
    });
    syncAskThreadEmpty();
    scrollAskThreadBottom();
  }

  async function loadChatHistory() {
    try {
      const res = await fetch("/api/chat/history", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json().catch(() => null);
      if (!data || !data.ok || !Array.isArray(data.messages)) return;
      renderAskHistory(data.messages);
    } catch (_) {}
  }

  function closeAskLightbox() {
    if (!els.askLightbox) return;
    els.askLightbox.classList.add("hidden");
    els.askLightbox.setAttribute("aria-hidden", "true");
    if (els.askLightboxImg) {
      els.askLightboxImg.removeAttribute("src");
    }
  }

  function openAskLightbox(url) {
    if (!els.askLightbox || !els.askLightboxImg || !url) return;
    els.askLightboxImg.src = url;
    els.askLightbox.classList.remove("hidden");
    els.askLightbox.setAttribute("aria-hidden", "false");
  }

  function clearAskImages() {
    if (!els.askImages) return;
    els.askImages.innerHTML = "";
    els.askImages.classList.add("hidden");
    syncHasImagesClass();
    closeAskLightbox();
  }

  function appendAskImage(item) {
    if (!els.askImages || !item || typeof item !== "object") return;
    const url = String(item.url || "").trim();
    if (!url) return;
    const exists = Array.prototype.some.call(
      els.askImages.querySelectorAll("img.ask-shot"),
      (img) => img.dataset.url === url
    );
    if (exists) return;
    const img = document.createElement("img");
    img.className = "ask-shot";
    img.src = url + (url.includes("?") ? "&" : "?") + "t=" + Date.now();
    img.alt = String(item.summary || "screenshot");
    img.loading = "lazy";
    img.dataset.url = url;
    img.tabIndex = 0;
    img.setAttribute("role", "button");
    img.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openAskLightbox(url);
    });
    img.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        openAskLightbox(url);
      }
    });
    els.askImages.appendChild(img);
    els.askImages.classList.remove("hidden");
    syncHasImagesClass();
  }

  function setAskImages(images) {
    clearAskImages();
    const list = Array.isArray(images) ? images : [];
    list.forEach((item) => appendAskImage(item));
  }

  function appendAskAction(item) {
    if (!els.askToolstrip || !item || typeof item !== "object") return;
    const chip = document.createElement("span");
    chip.className = "ask-toolchip" + (item.ok === false ? " err" : "");
    chip.textContent = String(item.summary || item.tool || "tool").trim();
    els.askToolstrip.appendChild(chip);
    els.askToolstrip.classList.remove("hidden");
    if (chatLoading && !chatStreamSeen) {
      setAskStatus({
        label: item.ok === false ? "Что-то не сработало" : "Выполняю шаг...",
        sub: String(item.summary || item.tool || "Обрабатываю действие").trim(),
        phase: item.ok === false ? "error" : "tooling",
      });
    }
  }

  function setAskToolstrip(actions) {
    if (!els.askToolstrip) return;
    const list = Array.isArray(actions) ? actions : [];
    els.askToolstrip.innerHTML = "";
    if (!list.length) {
      els.askToolstrip.classList.add("hidden");
      return;
    }
    list.forEach((item) => appendAskAction(item));
  }

  async function readChatSse(res, handlers) {
    if (!res.body || !res.body.getReader) {
      const data = await res.json().catch(() => ({}));
      if (data && data.ok && typeof data.reply === "string") {
        handlers.onDone && handlers.onDone(data);
        return;
      }
      throw new Error((data && data.error) || "Не удалось выполнить запрос.");
    }
    const reader = res.body.getReader();
    const decoder = new TextDecoder();
    let buffer = "";
    let eventName = "message";
    let dataLines = [];
    let terminal = false;

    const flush = () => {
      if (!dataLines.length) {
        eventName = "message";
        return;
      }
      const raw = dataLines.join("\n");
      dataLines = [];
      const name = eventName || "message";
      eventName = "message";
      let data = {};
      try {
        data = JSON.parse(raw);
      } catch (_) {
        data = { text: raw };
      }
      if (name === "status" && handlers.onStatus) handlers.onStatus(data);
      else if (name === "action" && handlers.onAction) handlers.onAction(data);
      else if (name === "image" && handlers.onImage) handlers.onImage(data);
      else if (name === "delta" && handlers.onDelta) handlers.onDelta(data);
      else if (name === "done" && handlers.onDone) {
        handlers.onDone(data);
        terminal = true;
      } else if (name === "error" && handlers.onError) {
        handlers.onError(data);
        terminal = true;
      }
    };

    try {
      while (!terminal) {
        const { value, done } = await reader.read();
        if (done) break;
        buffer += decoder.decode(value, { stream: true });
        buffer = buffer.replace(/\r\n/g, "\n");
        let idx;
        while (!terminal && (idx = buffer.indexOf("\n")) >= 0) {
          const line = buffer.slice(0, idx);
          buffer = buffer.slice(idx + 1);
          if (!line) {
            flush();
            continue;
          }
          if (line.startsWith(":")) continue;
          if (line.startsWith("event:")) {
            eventName = line.slice(6).trim();
            continue;
          }
          if (line.startsWith("data:")) {
            dataLines.push(line.slice(5).trimStart());
          }
        }
      }
      if (!terminal && buffer.trim()) {
        const line = buffer.trim();
        if (line.startsWith("event:")) eventName = line.slice(6).trim();
        else if (line.startsWith("data:")) dataLines.push(line.slice(5).trimStart());
        flush();
      }
    } finally {
      try {
        await reader.cancel();
      } catch (_) {}
    }
  }

  async function clearAsk() {
    if (chatAbort) {
      try {
        chatAbort.abort();
      } catch (_) {}
      chatAbort = null;
    }
    setAskLoading(false);
    if (els.chatError) els.chatError.classList.add("hidden");
    if (els.chatInput) {
      els.chatInput.value = "";
      els.chatInput.focus();
    }
    clearAskThread();
    clearAskChoices();
    setAskToolstrip([]);
    clearAskImages();
    setOrbState("idle");
    try {
      await fetch("/api/chat/clear", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: "{}",
        cache: "no-store",
      });
    } catch (_) {}
  }

  async function sendAsk(mode, textOverride) {
    if (chatLoading || llmBusy) return;
    const askMode = mode || "ask";
    let text = "";
    if (askMode === "ask") {
      text = String(textOverride != null ? textOverride : (els.chatInput && els.chatInput.value) || "").trim();
      if (!text) return;
      if (els.chatInput) {
        els.chatInput.value = "";
        els.chatInput.focus();
      }
    }
    enableKeepAwakeFromGesture();
    if (chatAbort) {
      try {
        chatAbort.abort();
      } catch (_) {}
    }
    chatAbort = new AbortController();
    const abortSignal = chatAbort.signal;
    const queryLabel =
      askMode === "ask"
        ? text
        : askMode === "brief"
          ? "Brief"
          : askMode === "jira"
            ? "Jira"
            : askMode === "system"
              ? "System"
              : askMode;
    clearAskChoices();
    appendAskMessage("user", queryLabel);
    scrollAskIfNeeded(true);
    setAskLoading(true);
    setAskToolstrip([]);
    clearAskImages();
    removeStreamingBubble();
    if (els.chatError) els.chatError.classList.add("hidden");
    const payload = { mode: askMode };
    if (askMode === "ask") payload.text = text;
    let finished = false;
    try {
      const res = await fetch("/api/chat", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Accept: "text/event-stream",
        },
        body: JSON.stringify(payload),
        cache: "no-store",
        signal: abortSignal,
      });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error((data && data.error) || "Не удалось выполнить запрос.");
      }
      await readChatSse(res, {
        onStatus: (data) => {
          if (streamingMsg && streamingMsg.isConnected) return;
          setAskStatus({
            label: (data && data.text) || "Думаю...",
            sub: chatStatusPhase === "streaming" ? "Ответ уже приходит" : "Готовлю ответ",
            phase: chatStatusPhase === "streaming" ? "streaming" : "thinking",
          });
        },
        onAction: (data) => {
          appendAskAction(data);
          if (data && typeof data.url === "string" && data.url.trim()) {
            appendAskImage({ url: data.url.trim(), summary: data.summary || data.tool });
          }
          scrollAskIfNeeded(false);
        },
        onImage: (data) => {
          appendAskImage(data);
          scrollAskIfNeeded(false);
        },
        onDelta: (data) => {
          chatStreamSeen = true;
          setAskStatus({
            label: "Пишу ответ...",
            sub: (data && data.kind === "ask") ? "Уточняю формулировку" : "Ответ уже приходит",
            phase: "streaming",
          });
          updateStreamingBubble(
            (data && data.text) || "",
            data && data.kind === "ask" ? "ask" : "final"
          );
        },
        onDone: (data) => {
          finished = true;
          setAskLoading(false);
          setAskToolstrip([]);
          if (!data || !data.ok || typeof data.reply !== "string" || !data.reply.trim()) {
            removeStreamingBubble();
            showChatError((data && data.error) || "Не удалось выполнить запрос.");
            if (askMode === "ask" && els.chatInput) els.chatInput.value = text;
            return;
          }
          let images = Array.isArray(data.images) ? data.images.slice() : [];
          if (!images.length && Array.isArray(data.actions)) {
            data.actions.forEach((item) => {
              if (item && typeof item.url === "string" && item.url.trim()) {
                images.push({ url: item.url.trim(), summary: item.summary || item.tool });
              }
            });
          }
          if (!images.length) images = collectLiveAskImages();
          clearAskImages();
          const msg = finalizeStreamingBubble(data.reply.trim(), {
            kind: data.kind,
            images,
          });
          if (data.kind === "ask") {
            renderAskChoices(data.options, msg);
          }
          playOrbTalk();
        },
        onError: (data) => {
          finished = true;
          setAskLoading(false);
          removeStreamingBubble();
          clearAskChoices();
          setAskToolstrip([]);
          showChatError((data && data.error) || "Не удалось выполнить запрос.");
          if (askMode === "ask" && els.chatInput) els.chatInput.value = text;
          if (data && Array.isArray(data.images) && data.images.length) {
            setAskImages(data.images);
          }
        },
      });
      if (!finished && !abortSignal.aborted) {
        removeStreamingBubble();
        clearAskChoices();
        setAskToolstrip([]);
        showChatError("Не удалось выполнить запрос.");
        if (askMode === "ask" && els.chatInput) els.chatInput.value = text;
      }
    } catch (err) {
      removeStreamingBubble();
      clearAskChoices();
      setAskToolstrip([]);
      if (!(err && err.name === "AbortError")) {
        showChatError("Не удалось выполнить запрос.");
        if (askMode === "ask" && els.chatInput) els.chatInput.value = text;
      }
    } finally {
      if (chatAbort && chatAbort.signal === abortSignal) chatAbort = null;
      setAskLoading(false);
      if (els.chatInput) els.chatInput.focus();
    }
  }


  function renderIssueList(ul, issues, opts) {
    if (!ul) return;
    ul.innerHTML = "";
    const list = Array.isArray(issues) ? issues : [];
    const kind = (opts && opts.kind) || "todo";
    const browseBase = (opts && opts.browseBase) || "";
    if (!list.length) {
      if (opts && opts.skipEmpty) return;
      const li = document.createElement("li");
      li.className = "issue-empty";
      li.textContent = "no issues";
      ul.appendChild(li);
      return;
    }
    list.forEach((issue) => {
      const li = document.createElement("li");
      li.className = `issue-item ${kind}`;
      const dot = document.createElement("span");
      dot.className = "issue-dot";
      const keyText = issue.key || "—";
      let key;
      if (browseBase && issue.key) {
        key = document.createElement("a");
        key.href = `${browseBase.replace(/\/$/, "")}/${encodeURIComponent(issue.key)}`;
        key.target = "_blank";
        key.rel = "noopener noreferrer";
      } else {
        key = document.createElement("span");
      }
      key.className = "issue-key";
      key.textContent = keyText;
      const summary = document.createElement("span");
      summary.className = "issue-summary";
      summary.textContent = issue.summary || "—";
      summary.title = issue.summary || "";
      li.appendChild(dot);
      li.appendChild(key);
      li.appendChild(summary);
      ul.appendChild(li);
    });
  }

  function renderUnifiedIssues(jira) {
    if (!els.issueList) return;
    const browseBase = (jira && jira.browse_base) || "";
    const wip = Array.isArray(jira && jira.wip_issues) ? jira.wip_issues : [];
    const todo = Array.isArray(jira && jira.todo_issues) ? jira.todo_issues : [];
    els.issueList.innerHTML = "";
    if (!wip.length && !todo.length) {
      const li = document.createElement("li");
      li.className = "issue-empty";
      li.textContent = "no issues";
      els.issueList.appendChild(li);
      return;
    }
    const append = (issues, kind) => {
      issues.forEach((issue) => {
        const li = document.createElement("li");
        li.className = `issue-item ${kind}`;
        const dot = document.createElement("span");
        dot.className = "issue-dot";
        let key;
        if (browseBase && issue.key) {
          key = document.createElement("a");
          key.href = `${browseBase.replace(/\/$/, "")}/${encodeURIComponent(issue.key)}`;
          key.target = "_blank";
          key.rel = "noopener noreferrer";
        } else {
          key = document.createElement("span");
        }
        key.className = "issue-key";
        key.textContent = issue.key || "—";
        const summary = document.createElement("span");
        summary.className = "issue-summary";
        summary.textContent = issue.summary || "—";
        summary.title = issue.summary || "";
        li.appendChild(dot);
        li.appendChild(key);
        li.appendChild(summary);
        els.issueList.appendChild(li);
      });
    };
    append(wip, "wip");
    append(todo, "todo");
  }

  // =========================================================================
  // Top-level render: applies a /api/status snapshot to the whole page
  // =========================================================================
  function render(data, opts = {}) {
    lastStatus = data;
    const powerOn = (data.power || "on") !== "off";
    els.powerOff.classList.toggle("hidden", powerOn);
    els.powerOff.setAttribute("aria-hidden", powerOn ? "true" : "false");

    const scroll = (data.scrolling_text || "").trim();
    if (scroll) {
      els.scrollBanner.classList.remove("hidden");
      if (scroll !== lastScroll) {
        els.scrollText.textContent = scroll;
        lastScroll = scroll;
        if (scrollAckTimer) clearTimeout(scrollAckTimer);
        scrollAckTimer = setTimeout(() => {
          fetch("/api/scroll/ack", { cache: "no-store" }).catch(() => {});
        }, 14000);
      }
    } else {
      els.scrollBanner.classList.add("hidden");
      lastScroll = "";
    }

    clockState.timezone = data.timezone || clockState.timezone || "Asia/Almaty";
    clockState.city = data.city || clockState.city || "";
    paintClock();

    const w = data.weather || {};
    els.cond.textContent = w.desc || w.main || "—";
    els.temp.textContent = `${w.temp ?? "—"}°`;
    els.humidity.textContent = `Hum ${w.hum ?? "—"}%`;
    els.wind.textContent = `${w.wind ?? "—"} m/s`;
    renderWeatherScene(w);

    const s = data.system || {};
    const cpu = Number(s.cpu) || 0;
    const ram = Number(s.ram) || 0;
    const sysTemp = Number(s.temp) || 0;
    els.cpuVal.textContent = `${cpu}%`;
    setMetricTone(els.cpuVal, "cpu", cpu);
    if (cpu !== lastCpu) {
      setBarFill(els.cpuBar, cpu);
      lastCpu = cpu;
    } else {
      setBarFill(els.cpuBar, cpu);
    }
    els.ramVal.textContent = `${ram}%`;
    els.ramVal.title = `${s.ram_used_mb ?? 0}/${s.ram_total_mb ?? 0} MB`;
    setMetricTone(els.ramVal, "ram", ram);
    if (ram !== lastRam) {
      setBarFill(els.ramBar, ram);
      lastRam = ram;
    } else {
      setBarFill(els.ramBar, ram);
    }
    const fan = Number(s.fan) || 0;
    els.fanVal.textContent = `${fan}%`;
    if (els.fanRow) els.fanRow.classList.remove("hidden");
    els.tempVal.textContent = `${sysTemp}°C`;
    setTempClass(sysTemp);
    els.ipVal.textContent = s.ip || "—";
    if (els.ipValBack) els.ipValBack.textContent = s.ip || "—";

    const j = data.jira || {};
    const scrollBefore = expandMode === "jira" ? captureJiraExpandScroll() : null;
    els.jiraTitle.textContent = j.ok ? "Eng" : "Eng Err";
    els.jiraTitle.classList.toggle("err", !j.ok);
    els.sprintName.textContent = j.sprint_name || "";
    if (els.jiraTitleBack) {
      els.jiraTitleBack.textContent = els.jiraTitle.textContent;
      els.jiraTitleBack.classList.toggle("err", !j.ok);
    }
    if (els.sprintNameBack) els.sprintNameBack.textContent = j.sprint_name || "";
    if (els.jiraWeekBack) els.jiraWeekBack.textContent = j.week_h ?? "—";
    if (els.jiraMonthBack) els.jiraMonthBack.textContent = j.month_h ?? "—";
    if (els.jiraDayBack) els.jiraDayBack.textContent = j.day_h ?? "—";
    if (els.todoLabel) els.todoLabel.textContent = "To Do";
    if (els.wipLabel) els.wipLabel.textContent = "In Progress";
    if (els.jiraTodo) els.jiraTodo.textContent = j.todo ?? "—";
    if (els.jiraWip) els.jiraWip.textContent = j.in_progress ?? "—";
    els.jiraWeek.textContent = j.week_h ?? "—";
    els.jiraMonth.textContent = j.month_h ?? "—";
    els.jiraDay.textContent = j.day_h ?? "—";
    const monthPeriod = j.month_period || "";
    if (els.jiraMonthPeriod) els.jiraMonthPeriod.textContent = monthPeriod;
    if (els.jiraMonthPeriodBack) els.jiraMonthPeriodBack.textContent = monthPeriod;
    if (expandMode !== "jira") {
      renderUnifiedIssues(j);
    }
    if (expandMode === "system") renderSystemDetail((data.system) || {});
    if (expandMode === "jira") {
      renderJiraBoard((data.jira) || {});
      restoreJiraExpandScroll(scrollBefore);
    }
    renderOffice(data.office || {});
  }

  async function fetchStatus() {
    if (polling) return;
    polling = true;
    try {
      const res = await fetch("/api/status", { cache: "no-store" });
      if (!res.ok) return;
      const data = await res.json();
      render(data);
    } catch (_) {
    } finally {
      polling = false;
    }
  }

  // =========================================================================
  // Polling loop, SSE live updates, visibility-driven resume
  // =========================================================================
  function schedulePoll(delay) {
    if (pollTimer) clearTimeout(pollTimer);
    pollTimer = setTimeout(async () => {
      await fetchStatus();
      schedulePoll(POLL_MS);
    }, delay);
  }

  function scheduleClock() {
    if (clockTimer) clearTimeout(clockTimer);
    const delay = Math.max(50, 1000 - (Date.now() % 1000));
    clockTimer = setTimeout(function tick() {
      paintClock();
      clockTimer = setTimeout(tick, CLOCK_MS);
    }, delay);
  }

  function scheduleShift() {
    if (shiftTimer) clearTimeout(shiftTimer);
    shiftTimer = setTimeout(() => {
      applyPixelShift();
      scheduleShift();
    }, SHIFT_MS);
  }


  function resumeLive() {
    fetchStatus();
    schedulePoll(POLL_MS);
    scheduleClock();
    requestWakeLock();
    scheduleWakeRefresh();
  }

  // =========================================================================
  // Event wiring: visibility/lifecycle, pointer gestures, buttons, init
  // =========================================================================
  document.addEventListener("visibilitychange", () => {
    if (document.visibilityState === "visible") resumeLive();
  });
  window.addEventListener("pageshow", resumeLive);
  window.addEventListener("online", resumeLive);
  window.addEventListener("focus", resumeLive);

  document.addEventListener(
    "pointerdown",
    () => {
      enableKeepAwakeFromGesture();
    },
    { once: false, passive: true }
  );

  const brand = $("brandReload") || document.querySelector(".brand-pill");
  if (brand) {
    const hardReload = () => {
      location.replace(location.pathname + "?r=" + Date.now());
    };
    brand.addEventListener("click", hardReload);
    brand.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        hardReload();
      }
    });
  }

  document.querySelectorAll("[data-expand]").forEach((panel) => {
    panel.addEventListener("click", (e) => {
      if (e.target.closest("[data-close]")) {
        e.stopPropagation();
        if (chatDrawerOpen && panel.id === "block-chat") {
          closeChatDrawer();
        } else {
          closeExpand();
        }
        return;
      }
      const name = panel.getAttribute("data-expand");
      if (!name) return;
      if (name === "chat" && isMobileChat()) {
        if (e.target.closest(".chat-dock, .ask-thread, .ask-images, .ask-actions, .ask-quick, .ask-orb, .chat-identity, .chat-settings, .chat-head-actions, .ask-choices, button, textarea, input, a, .ask-shot, .panel-close")) {
          return;
        }
        openChatDrawer();
        return;
      }
      if (expandMode === name) return;
      if (name === "chat" && e.target.closest(".chat-dock, .ask-thread, .ask-images, .ask-actions, .ask-quick, .ask-orb, .chat-identity, .chat-settings, .chat-head-actions, .ask-choices, button, textarea, input, a, .ask-shot")) {
        return;
      }
      if (name === "office" && e.target.closest(".office-actions, .office-list, .office-stats, .office-host, .office-host-stats, .office-mode, .office-bottom, .office-env, button, textarea")) {
        return;
      }
      if (e.target.closest("button, input, textarea, a")) return;
      openExpand(name);
    });
  });
  document.querySelectorAll("[data-close]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.stopPropagation();
      if (chatDrawerOpen && btn.closest("#block-chat")) {
        closeChatDrawer();
        return;
      }
      closeExpand();
    });
  });
  if (els.chatFab) {
    els.chatFab.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      openChatDrawer();
    });
  }
  if (els.chatBackdrop) {
    els.chatBackdrop.addEventListener("click", (e) => {
      e.preventDefault();
      closeChatDrawer();
    });
  }
  const onChatMq = () => syncChatShellMode();
  if (chatMq.addEventListener) chatMq.addEventListener("change", onChatMq);
  else if (chatMq.addListener) chatMq.addListener(onChatMq);
  syncChatShellMode();
  document.addEventListener("click", (e) => {
    if (e.target.closest("#officeEnvClose")) {
      e.preventDefault();
      e.stopPropagation();
      closeOfficeEnv();
      return;
    }
    if (e.target.closest("#officeEnvSave")) {
      e.preventDefault();
      e.stopPropagation();
      saveOfficeEnv(false);
      return;
    }
    if (e.target.closest("#officeEnvSaveRestart")) {
      e.preventDefault();
      e.stopPropagation();
      saveOfficeEnv(true);
      return;
    }
    const envBtn = e.target.closest("[data-office-env]");
    if (envBtn) {
      e.preventDefault();
      e.stopPropagation();
      openOfficeEnv(envBtn.getAttribute("data-office-env") || "");
      return;
    }
    const modeBtn = e.target.closest("[data-legacy-mode]");
    if (modeBtn) {
      e.preventDefault();
      e.stopPropagation();
      const mode = modeBtn.getAttribute("data-legacy-mode");
      const next = mode !== "remote";
      if (next === legacyMarkups && !officeBusy) {
        syncLegacyModeUi();
        return;
      }
      legacyMarkups = next;
      syncLegacyModeUi();
      officeAction("set-legacy-mode", "legacy", { legacy_markups: legacyMarkups });
      return;
    }
    const btn = e.target.closest("[data-office-action]");
    if (!btn) return;
    e.preventDefault();
    e.stopPropagation();
    officeAction(btn.getAttribute("data-office-action"), btn.getAttribute("data-office-id") || "all");
  });
  document.addEventListener("keydown", (e) => {
    if (e.key === "Escape") {
      if (els.askLightbox && !els.askLightbox.classList.contains("hidden")) {
        closeAskLightbox();
        return;
      }
      if (chatSettingsOpen) {
        setChatSettingsOpen(false);
        return;
      }
      if (chatDrawerOpen) {
        closeChatDrawer();
        return;
      }
      closeExpand();
    }
  });
  document.addEventListener("pointerdown", (e) => {
    if (!chatSettingsOpen) return;
    if (e.target.closest("#chatSettings") || e.target.closest("#chatSettingsBtn")) return;
    setChatSettingsOpen(false);
  });
  if (els.askLightbox) {
    els.askLightbox.addEventListener("click", (e) => {
      if (e.target === els.askLightbox || e.target === els.askLightboxClose) {
        closeAskLightbox();
      }
    });
  }
  if (els.askLightboxClose) {
    els.askLightboxClose.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      closeAskLightbox();
    });
  }
  document.querySelectorAll("#block-chat button, #block-chat textarea").forEach((el) => {
    if (el.closest("#chatSettings") || el.classList.contains("chat-seg-btn")) return;
    el.addEventListener("click", (e) => e.stopPropagation());
    el.addEventListener("pointerdown", (e) => e.stopPropagation());
  });

  if (els.chatSend) els.chatSend.addEventListener("click", () => sendAsk("ask"));
  if (els.chatClear) els.chatClear.addEventListener("click", clearAsk);
  if (els.chatSettingsBtn) {
    els.chatSettingsBtn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      setChatSettingsOpen(!chatSettingsOpen);
    });
  }
  if (els.chatFontSeg) {
    els.chatFontSeg.querySelectorAll("[data-fs]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        applyChatFont(btn.getAttribute("data-fs"));
      });
      btn.addEventListener("pointerdown", (e) => e.stopPropagation());
    });
  }
  if (els.chatModelSeg) {
    els.chatModelSeg.querySelectorAll("[data-llm]").forEach((btn) => {
      btn.addEventListener("click", (e) => {
        e.preventDefault();
        e.stopPropagation();
        switchLlm(btn.getAttribute("data-llm"));
      });
      btn.addEventListener("pointerdown", (e) => e.stopPropagation());
    });
  }
  if (els.chatSettings) {
    els.chatSettings.addEventListener("click", (e) => e.stopPropagation());
    els.chatSettings.addEventListener("pointerdown", (e) => e.stopPropagation());
  }
  if (els.chatInput) {
    els.chatInput.addEventListener("keydown", (e) => {
      if (e.key === "Enter" && !e.shiftKey) {
        e.preventDefault();
        sendAsk("ask");
      }
    });
  }
  if (els.askActions) {
    els.askActions.querySelectorAll("[data-ask-mode]").forEach((btn) => {
      btn.addEventListener("click", () => {
        sendAsk(btn.getAttribute("data-ask-mode"));
      });
    });
  }
  document.querySelectorAll("[data-ask-quick]").forEach((btn) => {
    btn.addEventListener("click", (e) => {
      e.preventDefault();
      e.stopPropagation();
      const text = btn.getAttribute("data-ask-quick");
      if (!text || chatLoading || llmBusy) return;
      sendAsk("ask", text);
    });
    btn.addEventListener("pointerdown", (e) => e.stopPropagation());
  });

  if (els.stage) {
    els.stage.style.setProperty("--sx", "0px");
    els.stage.style.setProperty("--sy", "0px");
  }
  loadChatFont();
  clearAskThread();
  setOrbState("idle");
  loadChatHistory();
  refreshLlmInfo();
  resumeLive();
})();
