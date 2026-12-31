const FALLBACK_VIDEOS = [
  {
    title: "Video 1",
    youtubeId: "IES7m_X6W0s",
  },
];
const BATCH_SIZE = 24;

let allPhotos = [];
let renderedCount = 0;
let currentIdx = 0;
let scale = 1;
let panX = 0,
  panY = 0;
let viewerToken = 0;
let viewerHistoryPushed = false;
const prefetched = new Set();

const viewer = document.getElementById("viewer");
const stage = document.getElementById("stage");
const stageImg = document.getElementById("stageImg");
const loader = document.getElementById("loader");

function isViewerOpen() {
  return viewer.classList.contains("open");
}

function switchTab(tab) {
  const isPhotos = tab === "photos";
  document.getElementById("tab-photos").classList.toggle("active", isPhotos);
  document.getElementById("tab-videos").classList.toggle("active", !isPhotos);
  document.getElementById("panel-photos").classList.toggle("active", isPhotos);
  document.getElementById("panel-videos").classList.toggle("active", !isPhotos);

  const countEl = document.getElementById("count");
  countEl.textContent = isPhotos
    ? `${allPhotos.length} Photos`
    : `${document.querySelectorAll(".video-card").length} Videos`;
}
const _origSwitchTab = switchTab;
switchTab = function (tab) {
  _origSwitchTab(tab);
  if (tab === "videos") {
    history.pushState({ tab: "videos", videoStage: 0 }, "", location.href);
  }
};

window.addEventListener("popstate", (e) => {
  // 1) Landscape fullscreen -> Video lightbox
  if (videoViewer?.classList.contains("open") && videoStateLevel === 2) {
    exitLandscapeFullscreen();
    return;
  }

  // 2) Video lightbox -> Videos tab
  if (videoViewer?.classList.contains("open") && videoStateLevel === 1) {
    closeVideoViewer();
    switchTab("videos");
    return;
  }

  // 3) Photo lightbox -> Photos grid + last photo scroll
  if (isViewerOpen()) {
    const lastIdx = currentIdx;
    viewer.classList.remove("open");
    viewerHistoryPushed = false;
    activePointers.clear();
    resetZoom();
    scrollToPhotoInGrid(lastIdx);
    return;
  }

  // 4) Videos tab -> Photos tab
  const videosActive = document
    .getElementById("panel-videos")
    ?.classList.contains("active");
  if (videosActive && (!e.state || e.state.tab !== "videos")) {
    switchTab("photos");
  }
});
fetch("./photos.json")
  .then((r) => r.json())
  .then((data) => {
    allPhotos = Array.isArray(data) ? data : [];
    document.getElementById("count").textContent = `${allPhotos.length} Photos`;
    loadNextBatch();
    setupInfiniteScroll();
  })
  .catch(() => {
    document.getElementById("sentinel").textContent =
      "photos.json लोड नहीं हो सका।";
  });

function loadNextBatch() {
  const grid = document.getElementById("grid");
  const nextSlice = allPhotos.slice(renderedCount, renderedCount + BATCH_SIZE);
  nextSlice.forEach((item, offset) => {
    const index = renderedCount + offset;
    const div = document.createElement("div");
    div.className = "card";
    div.innerHTML = `
            <img src="${item.thumb}" loading="lazy" alt="${item.filename || "Photo"}">
            <span class="card-num">#${index + 1}</span>
          `;
    div.onclick = () => openViewer(index);
    grid.appendChild(div);
  });
  renderedCount += nextSlice.length;
  if (renderedCount <= BATCH_SIZE * 2) {
    nextSlice.forEach((_, offset) => {
      const idx = renderedCount - nextSlice.length + offset;
      setTimeout(() => prefetchPhoto(idx), offset * 120);
    });
  }
  if (renderedCount >= allPhotos.length) {
    document.getElementById("sentinel").textContent = allPhotos.length
      ? "सभी फोटो लोड हो चुके हैं"
      : "";
  }
}

function setupInfiniteScroll() {
  const sentinel = document.getElementById("sentinel");
  if (!sentinel) return;
  const observer = new IntersectionObserver(
    (entries) => {
      if (entries[0].isIntersecting && renderedCount < allPhotos.length) {
        loadNextBatch();
      }
    },
    { rootMargin: "250px" },
  );
  observer.observe(sentinel);
}

function renderVideos(videos) {
  const container = document.getElementById("video-grid");
  if (!videos || !videos.length) {
    container.innerHTML = `<p style="color:#fef3c7;"><code>FALLBACK_VIDEOS</code> mein YouTube IDs jodein.</p>`;
    return;
  }
  container.innerHTML = "";
  videos.forEach((v, i) => {
    const ytId = (v.youtubeId || "").trim();
    const title = v.title || `Video ${i + 1}`;
    const thumb = `https://i.ytimg.com/vi/${ytId}/hqdefault.jpg`;

    const card = document.createElement("article");
    card.className = "video-card";
    card.style.cursor = "pointer";
    card.innerHTML = `
      <div class="video-frame" style="position:relative;">
        <img src="${thumb}" alt="${title}" loading="lazy" style="width:100%;height:100%;object-fit:cover;display:block;">
        <span style="position:absolute;inset:0;display:flex;align-items:center;justify-content:center;background:rgba(0,0,0,0.28);font-size:44px;color:#fff;">▶</span>
      </div>
      <div class="video-meta">
        <span class="video-title">${title}</span>
      </div>
    `;
    card.onclick = () => openVideoViewer({ title, youtubeId: ytId });
    container.appendChild(card);
  });
}

fetch("./videos.json")
  .then((r) => (r.ok ? r.json() : Promise.reject()))
  .then((data) => renderVideos(Array.isArray(data) ? data : FALLBACK_VIDEOS))
  .catch(() => renderVideos(FALLBACK_VIDEOS));

function getHdUrls(item) {
  const fid = (item.drive_id || "").trim();
  if (!fid) return [item.full, item.thumb].filter(Boolean);
  return [
    `https://lh3.googleusercontent.com/d/${fid}=w1600`,
    `https://drive.google.com/thumbnail?id=${fid}&sz=w1600`,
    item.full || "",
  ].filter(Boolean);
}

function tryNextWithTimeout(candidates, token, index, onSuccess, onFail) {
  let attempt = 0;

  function run() {
    if (token !== viewerToken || !isViewerOpen() || currentIdx !== index)
      return;
    if (attempt >= candidates.length) {
      onFail();
      return;
    }

    const url = candidates[attempt++];
    const hiRes = new Image();
    let settled = false;

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      hiRes.src = "";
      run();
    }, 3500);

    hiRes.referrerPolicy = "no-referrer";
    hiRes.decoding = "async";
    hiRes.onload = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (token !== viewerToken || !isViewerOpen() || currentIdx !== index)
        return;
      onSuccess(url);
    };
    hiRes.onerror = () => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      run();
    };
    hiRes.src = url;
  }

  run();
}

function prefetchPhoto(index) {
  if (!allPhotos.length) return;
  const idx = (index + allPhotos.length) % allPhotos.length;
  const url = getHdUrls(allPhotos[idx])[0];
  if (!url || prefetched.has(url)) return;
  prefetched.add(url);
  const bg = new Image();
  bg.referrerPolicy = "no-referrer";
  bg.decoding = "async";
  bg.src = url;
}

function applyTransform() {
  if (scale <= 1) {
    scale = 1;
    panX = 0;
    panY = 0;
  } else {
    const maxPanX = (stageImg.clientWidth * (scale - 1)) / 2 + 120;
    const maxPanY = (stageImg.clientHeight * (scale - 1)) / 2 + 120;
    panX = Math.max(-maxPanX, Math.min(maxPanX, panX));
    panY = Math.max(-maxPanY, Math.min(maxPanY, panY));
  }
  stageImg.style.transform = `translate3d(${panX}px, ${panY}px, 0) scale(${scale})`;
}

function resetZoom() {
  scale = 1;
  panX = 0;
  panY = 0;
  applyTransform();
}

function zoomBy(d) {
  if (!isViewerOpen()) return;
  scale = Math.min(4, Math.max(1, Number((scale + d).toFixed(2))));
  applyTransform();
}

function openViewer(i) {
  if (!allPhotos.length) return;
  currentIdx = (i + allPhotos.length) % allPhotos.length;
  const token = ++viewerToken;

  activePointers.clear();
  resetZoom();

  const item = allPhotos[currentIdx];
  const fid = (item.drive_id || "").trim();

  stageImg.decoding = "async";
  stageImg.style.opacity = "0.75";
  stageImg.src = item.thumb;
  loader.style.display = "block";
  loader.textContent = "HD...";

  document.getElementById("imgTitle").textContent =
    `${currentIdx + 1} / ${allPhotos.length} • ${item.filename || ""}`;
  document.getElementById("dlBtn").href = fid
    ? `https://drive.google.com/uc?export=download&id=${fid}`
    : item.full || item.thumb;

  if (!viewer.classList.contains("open")) {
    viewer.classList.add("open");
    if (!viewerHistoryPushed) {
      history.pushState({ viewerOpen: true }, "", location.href);
      viewerHistoryPushed = true;
    }
  }

  tryNextWithTimeout(
    getHdUrls(item),
    token,
    currentIdx,
    (url) => {
      stageImg.src = url;
      stageImg.style.opacity = "1";
      loader.style.display = "none";
      prefetchPhoto(currentIdx + 1);
      prefetchPhoto(currentIdx - 1);
    },
    () => {
      loader.textContent = "Original के लिए Download दबाएँ";
    },
  );
}

function prevPhoto() {
  openViewer(currentIdx - 1);
}
function nextPhoto() {
  openViewer(currentIdx + 1);
}

function ensureCardRendered(index) {
  while (renderedCount <= index && renderedCount < allPhotos.length) {
    loadNextBatch();
  }
}

function scrollToPhotoInGrid(index) {
  ensureCardRendered(index);
  const target = document.querySelectorAll("#grid .card")[index];
  if (target) {
    target.scrollIntoView({ behavior: "instant", block: "center" });
    target.style.outline = "2px solid #facc15";
    setTimeout(() => {
      target.style.outline = "";
    }, 900);
  }
}

// Pointer Events: 2-finger pinch + 2-finger pan + 1-finger swipe
const activePointers = new Map();
let pinchStartDist = 0,
  pinchStartScale = 1;
let panStartX = 0,
  panStartY = 0,
  panOriginX = 0,
  panOriginY = 0;
let singleStartX = 0,
  singleStartY = 0,
  isDragging = false;

const dist = (p1, p2) => Math.hypot(p2.x - p1.x, p2.y - p1.y);
const mid = (p1, p2) => ({ x: (p1.x + p2.x) / 2, y: (p1.y + p2.y) / 2 });

stage.addEventListener(
  "wheel",
  (e) => {
    if (!isViewerOpen()) return;
    e.preventDefault();
    zoomBy(e.deltaY < 0 ? 0.25 : -0.25);
  },
  { passive: false },
);

stage.addEventListener("pointerdown", (e) => {
  if (!isViewerOpen()) return;
  stage.setPointerCapture?.(e.pointerId);
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (activePointers.size === 2) {
    const [p1, p2] = [...activePointers.values()];
    const m = mid(p1, p2);
    pinchStartDist = dist(p1, p2) || 1;
    pinchStartScale = scale;
    panStartX = m.x;
    panStartY = m.y;
    panOriginX = panX;
    panOriginY = panY;
    isDragging = false;
  } else if (activePointers.size === 1) {
    singleStartX = e.clientX;
    singleStartY = e.clientY;
    panStartX = e.clientX;
    panStartY = e.clientY;
    panOriginX = panX;
    panOriginY = panY;
    isDragging = scale > 1;
  }
});

stage.addEventListener("pointermove", (e) => {
  if (!isViewerOpen() || !activePointers.has(e.pointerId)) return;
  activePointers.set(e.pointerId, { x: e.clientX, y: e.clientY });

  if (activePointers.size === 2) {
    const [p1, p2] = [...activePointers.values()];
    const m = mid(p1, p2);
    scale = Math.min(
      4,
      Math.max(
        1,
        pinchStartScale * ((dist(p1, p2) || pinchStartDist) / pinchStartDist),
      ),
    );
    panX = panOriginX + (m.x - panStartX);
    panY = panOriginY + (m.y - panStartY);
    applyTransform();
  } else if (activePointers.size === 1 && isDragging && scale > 1) {
    panX = panOriginX + (e.clientX - panStartX);
    panY = panOriginY + (e.clientY - panStartY);
    applyTransform();
  }
});

function onPointerEnd(e) {
  if (!activePointers.has(e.pointerId)) return;
  const wasTwoFinger = activePointers.size === 2;
  activePointers.delete(e.pointerId);

  if (activePointers.size === 1) {
    const [rem] = [...activePointers.values()];
    panStartX = rem.x;
    panStartY = rem.y;
    panOriginX = panX;
    panOriginY = panY;
    isDragging = scale > 1;
    return;
  }

  if (!wasTwoFinger && scale <= 1 && !isDragging) {
    const dx = e.clientX - singleStartX;
    const dy = e.clientY - singleStartY;
    if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy)) {
      dx < 0 ? nextPhoto() : prevPhoto();
    }
  }
  isDragging = false;
}

stage.addEventListener("pointerup", onPointerEnd);
stage.addEventListener("pointercancel", onPointerEnd);

stage.addEventListener("dblclick", () => {
  if (!isViewerOpen()) return;
  if (scale > 1) resetZoom();
  else {
    scale = 2;
    applyTransform();
  }
});
const videoViewer = document.getElementById("videoViewer");
const stageYtFrame = document.getElementById("stageYtFrame");
const videoTitle = document.getElementById("videoTitle");

let videoStateLevel = 0; // 0 = closed, 1 = lightbox, 2 = landscape fullscreen

function openVideoViewer(video) {
  const ytId = (video.youtubeId || "").trim();
  videoTitle.textContent = video.title || "Video";
  stageYtFrame.src =
    `https://www.youtube-nocookie.com/embed/${ytId}` +
    `?autoplay=1&rel=0&modestbranding=1&playsinline=1&iv_load_policy=3`;

  videoViewer.classList.add("open");
  videoViewer.classList.remove("is-landscape");
  videoStateLevel = 1;

  history.replaceState({ tab: "videos" }, "", location.href);
  history.pushState({ tab: "videos", videoStage: 1 }, "", location.href);
}

async function enterLandscapeFullscreen() {
  if (!videoViewer.classList.contains("open")) return;
  videoViewer.classList.add("is-landscape");
  videoStateLevel = 2;
  history.pushState({ tab: "videos", videoStage: 2 }, "", location.href);

  try {
    if (!document.fullscreenElement) {
      await videoViewer.requestFullscreen?.();
    }
    await screen.orientation?.lock?.("landscape");
  } catch {}
}

async function exitLandscapeFullscreen() {
  videoViewer.classList.remove("is-landscape");
  videoStateLevel = 1;
  try {
    screen.orientation?.unlock?.();
    if (document.fullscreenElement) {
      await document.exitFullscreen?.();
    }
  } catch {}
}

function closeVideoViewer() {
  stageYtFrame.src = ""; // video play band karne ke liye
  videoViewer.classList.remove("is-landscape", "open");
  videoStateLevel = 0;
}

// Phone/Browser Back Button -> Album + Last Photo Scroll
window.addEventListener("popstate", () => {
  if (!isViewerOpen()) return;
  const lastIdx = currentIdx;
  viewer.classList.remove("open");
  viewerHistoryPushed = false;
  activePointers.clear();
  resetZoom();
  scrollToPhotoInGrid(lastIdx);
});

document.addEventListener("keydown", (e) => {
  if (!isViewerOpen()) return;
  if (e.key === "ArrowRight") nextPhoto();
  if (e.key === "ArrowLeft") prevPhoto();
  if (e.key === "Escape") history.back();
});
const dlBtn = document.getElementById("dlBtn");

dlBtn.addEventListener("click", async (e) => {
  const url = dlBtn.href;
  const item = allPhotos[currentIdx];
  const filename = item?.filename || `photo_${currentIdx + 1}.jpg`;
  if (!url) return;

  e.preventDefault();
  const oldText = dlBtn.textContent;
  dlBtn.textContent = "⏳...";

  try {
    const res = await fetch(url, { mode: "cors", credentials: "omit" });
    if (!res.ok) throw new Error("HTTP");
    const ct = res.headers.get("content-type") || "";
    if (ct.includes("text/html")) throw new Error("Drive HTML gate");

    const blob = await res.blob();
    const blobUrl = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = blobUrl;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(blobUrl), 4000);
  } catch {
    window.open(url, "_blank", "noopener,noreferrer");
  } finally {
    dlBtn.textContent = oldText;
  }
});
