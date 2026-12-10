let coursesData = [];
let activeCourseId = "blii-011";

function getProgressMap() {
  try {
    return JSON.parse(localStorage.getItem("rajexams_clis_progress") || "{}");
  } catch {
    return {};
  }
}

async function initDashboard() {
  if (localStorage.getItem("rajexams_theme") === "dark") {
    document.body.classList.add("dark");
  }

  const res = await fetch("data/subjects.json");
  const data = await res.json();
  coursesData = data.courses || [];

  const savedTab = new URLSearchParams(window.location.search).get("course");
  if (savedTab && coursesData.some((c) => c.id === savedTab)) {
    activeCourseId = savedTab;
  }

  updateSummaryStats();
  renderTabs();
  renderLessons();
}

function updateSummaryStats() {
  const progress = getProgressMap();
  let availableCount = 0;

  coursesData.forEach((course) => {
    course.lessons.forEach((lesson) => {
      if (lesson.pyq && lesson.pyq.ready) availableCount++;
      if (lesson.most && lesson.most.ready) availableCount++;
    });
  });

  const entries = Object.values(progress);
  const completedCount = entries.length;
  const avgAcc =
    completedCount > 0
      ? Math.round(entries.reduce((sum, item) => sum + (item.accuracy || 0), 0) / completedCount)
      : 0;

  document.getElementById("totalCompleted").textContent = completedCount;
  document.getElementById("totalAvailable").textContent = availableCount;
  document.getElementById("avgAccuracy").textContent = `${avgAcc}%`;
}

function renderTabs() {
  const tabsWrap = document.getElementById("subjectTabs");
  tabsWrap.innerHTML = "";

  coursesData.forEach((course) => {
    const btn = document.createElement("button");
    btn.className = `tab-btn ${course.id === activeCourseId ? "active" : ""}`;
    btn.innerHTML = `<strong>${course.code}</strong><span>${course.shortTitle}</span>`;
    btn.addEventListener("click", () => {
      activeCourseId = course.id;
      document.getElementById("lessonSearch").value = "";
      renderTabs();
      renderLessons();
    });
    tabsWrap.appendChild(btn);
  });
}

function renderLessons() {
  const course = coursesData.find((c) => c.id === activeCourseId);
  if (!course) return;

  document.getElementById("activeCourseCode").textContent = course.code;
  document.getElementById("activeCourseTitle").textContent = course.title;

  const query = document.getElementById("lessonSearch").value.trim().toLowerCase();
  const listEl = document.getElementById("lessonsList");
  const progress = getProgressMap();
  listEl.innerHTML = "";

  const filtered = course.lessons.filter(
    (l) =>
      l.title.toLowerCase().includes(query) ||
      `इकाई ${l.unit}`.includes(query) ||
      `unit ${l.unit}`.includes(query)
  );

  filtered.forEach((lesson) => {
    const pyqStat = progress[lesson.pyq.file];
    const mostStat = progress[lesson.most.file];
    const isDone = pyqStat || mostStat;

    const pyqHref = `test.html?course=${course.id}&file=${encodeURIComponent(
      lesson.pyq.file
    )}&title=${encodeURIComponent(lesson.title)}&type=PYQ`;

    const mostHref = `test.html?course=${course.id}&file=${encodeURIComponent(
      lesson.most.file
    )}&title=${encodeURIComponent(lesson.title)}&type=MOST`;

    const card = document.createElement("article");
    card.className = "lesson-card";
    card.innerHTML = `
      <div class="lesson-head">
        <div>
          <span class="unit-tag">अध्याय ${lesson.unit}</span>
          <h3 class="lesson-title">${lesson.title}</h3>
        </div>
        ${
          isDone
            ? `<span class="status-pill">✓ हल किया गया</span>`
            : ""
        }
      </div>
      <div class="test-actions">
        <a href="${lesson.pyq.ready ? pyqHref : "#"}" class="test-link pyq ${
      lesson.pyq.ready ? "" : "disabled"
    }">
          <span>📜 विगत वर्षों के प्रश्न (PYQ)</span>
          <span class="q-count">${
            lesson.pyq.ready
              ? pyqStat
                ? `${pyqStat.score}/${pyqStat.total} (${pyqStat.accuracy}%)`
                : `${lesson.pyq.count} प्रश्न →`
              : "शीघ्र उपलब्ध"
          }</span>
        </a>
        <a href="${lesson.most.ready ? mostHref : "#"}" class="test-link most ${
      lesson.most.ready ? "" : "disabled"
    }">
          <span>⭐ अति महत्त्वपूर्ण प्रश्न</span>
          <span class="q-count">${
            lesson.most.ready
              ? mostStat
                ? `${mostStat.score}/${mostStat.total} (${mostStat.accuracy}%)`
                : `${lesson.most.count} प्रश्न →`
              : "शीघ्र उपलब्ध"
          }</span>
        </a>
      </div>
    `;
    listEl.appendChild(card);
  });
}

document.getElementById("lessonSearch").addEventListener("input", renderLessons);

document.getElementById("themeToggle").addEventListener("click", () => {
  document.body.classList.toggle("dark");
  localStorage.setItem(
    "rajexams_theme",
    document.body.classList.contains("dark") ? "dark" : "light"
  );
});

initDashboard();
