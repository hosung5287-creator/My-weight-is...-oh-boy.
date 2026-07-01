// 운동 기록 저장/조회, 기간별 칼로리 소모량 통계, PR 자동 감지, 오늘의 목표를 처리하는 스크립트

// 1. Supabase 연결 (URL/키는 config.js에서 가져옴)
const supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);

// Free Exercise DB (운동 이름 자동완성용, 직접 저장하지 않고 매번 불러옴)
const EXERCISE_DB_URL = 'https://cdn.jsdelivr.net/gh/yuhonas/free-exercise-db@main/dist/exercises.json';

const form = document.getElementById('log-form');
const formMessage = document.getElementById('form-message');
const exerciseList = document.getElementById('exercise-list');
const logTableBody = document.querySelector('#log-table tbody');
const calorieTableBody = document.querySelector('#calorie-table tbody');

const tabButtons = document.querySelectorAll('.main-tab');
const tabPanels = {
  log: document.getElementById('tab-log'),
  goals: document.getElementById('tab-goals'),
};

const periodButtons = document.querySelectorAll('.period-tab');
let currentPeriod = 'week';
let latestLogs = [];

const goalGroupForm = document.getElementById('goal-group-form');
const goalGroupTitleInput = document.getElementById('goal-group-title');
const goalGroupsContainer = document.getElementById('goal-groups');

const celebrateOverlay = document.getElementById('celebrate-overlay');
const celebrateQuote = document.getElementById('celebrate-quote');
const celebrateClose = document.getElementById('celebrate-close');

// 2. 자주 쓰는 운동 이름의 한국어 표현 (구체적인 표현을 먼저 검사, 없으면 영문만 표시)
const EXERCISE_NAME_KO_PATTERNS = [
  [/incline bench press/i, '인클라인 벤치프레스'],
  [/decline bench press/i, '디클라인 벤치프레스'],
  [/bench press/i, '벤치프레스'],
  [/romanian deadlift/i, '루마니안 데드리프트'],
  [/sumo deadlift/i, '스모 데드리프트'],
  [/stiff.?leg deadlift/i, '스티프 레그 데드리프트'],
  [/deadlift/i, '데드리프트'],
  [/overhead press/i, '오버헤드프레스'],
  [/shoulder press/i, '숄더프레스'],
  [/leg press/i, '레그프레스'],
  [/leg curl/i, '레그컬'],
  [/leg extension/i, '레그익스텐션'],
  [/leg raise/i, '레그레이즈'],
  [/hammer curl/i, '해머컬'],
  [/preacher curl/i, '프리처컬'],
  [/bicep curl/i, '바이셉컬'],
  [/tricep(s)? extension/i, '트라이셉스 익스텐션'],
  [/tricep(s)? pushdown/i, '트라이셉스 푸시다운'],
  [/lat pulldown/i, '랫풀다운'],
  [/seated row/i, '시티드로우'],
  [/cable row/i, '케이블로우'],
  [/bent.?over row/i, '벤트오버로우'],
  [/dumbbell row/i, '덤벨로우'],
  [/face pull/i, '페이스풀'],
  [/lateral raise/i, '레터럴레이즈'],
  [/front raise/i, '프론트레이즈'],
  [/rear delt fly|reverse fly/i, '리버스 플라이'],
  [/chest fly|dumbbell fly/i, '체스트 플라이'],
  [/cable crossover/i, '케이블 크로스오버'],
  [/hip thrust/i, '힙쓰러스트'],
  [/calf raise/i, '카프레이즈'],
  [/good morning/i, '굿모닝'],
  [/russian twist/i, '러시안 트위스트'],
  [/mountain climber/i, '마운틴 클라이머'],
  [/jumping jack/i, '점핑잭'],
  [/box jump/i, '박스점프'],
  [/wall sit/i, '월싯'],
  [/step.?up/i, '스텝업'],
  [/farmer'?s walk/i, '파머스워크'],
  [/kettlebell swing/i, '케틀벨 스윙'],
  [/battle rope/i, '배틀로프'],
  [/hip abductor/i, '힙 어브덕터'],
  [/hip adductor/i, '힙 어덕터'],
  [/hyperextension/i, '하이퍼익스텐션'],
  [/push.?up/i, '푸쉬업'],
  [/pull.?up/i, '풀업'],
  [/chin.?up/i, '친업'],
  [/squat/i, '스쿼트'],
  [/plank/i, '플랭크'],
  [/lunge/i, '런지'],
  [/crunch/i, '크런치'],
  [/sit.?up/i, '싯업'],
  [/\bdip(s)?\b/i, '딥스'],
  [/clean/i, '클린'],
  [/snatch/i, '스내치'],
  [/burpee/i, '버피'],
  [/\bfly\b/i, '플라이'],
  [/\bpress\b/i, '프레스'],
  [/\bcurl\b/i, '컬'],
  [/\brow\b/i, '로우'],
  [/\braise\b/i, '레이즈'],
  [/extension/i, '익스텐션'],
];

function getKoreanName(englishName) {
  const match = EXERCISE_NAME_KO_PATTERNS.find(([pattern]) => pattern.test(englishName));
  return match ? match[1] : null;
}

// 3. Free Exercise DB에서 운동 이름 목록을 불러와 자동완성 채우기 (한글 병기)
async function loadExerciseNames() {
  try {
    const res = await fetch(EXERCISE_DB_URL);
    const exercises = await res.json();
    const names = [...new Set(exercises.map((e) => e.name))].sort();
    exerciseList.innerHTML = names
      .map((name) => {
        const ko = getKoreanName(name);
        const display = ko ? `${ko}(${name})` : name;
        return `<option value="${display}"></option>`;
      })
      .join('');
  } catch (err) {
    console.error('운동 목록 불러오기 실패', err);
  }
}

// 4. 기록 저장하기 (핵심 기능)
form.addEventListener('submit', async (e) => {
  e.preventDefault();

  const exercise_name = document.getElementById('exercise-name').value.trim();
  const weight = Number(document.getElementById('weight').value);
  const reps = Number(document.getElementById('reps').value);
  const sets = Number(document.getElementById('sets').value);

  if (!exercise_name) return;

  const { error } = await supabaseClient
    .from('workout_logs')
    .insert({ exercise_name, weight, reps, sets });

  if (error) {
    formMessage.textContent = '저장 실패: ' + error.message;
    return;
  }

  formMessage.textContent = '저장되었습니다.';
  form.reset();
  await loadLogs();
});

// 5. 기록 불러오기 (오래된 순으로 가져와서 PR/칼로리 계산에 사용)
async function loadLogs() {
  const { data, error } = await supabaseClient
    .from('workout_logs')
    .select('*')
    .order('created_at', { ascending: true });

  if (error) {
    console.error('기록 불러오기 실패', error);
    return;
  }

  latestLogs = data;
  renderLogTable(data);
  renderCalorieTable(data);
}

// 6. PR 자동 감지: 같은 운동에서 지금까지 나온 무게 중 최고 기록이면 PR로 표시
function renderLogTable(logs) {
  const maxWeightSoFar = {};

  const rows = logs.map((log) => {
    const prevMax = maxWeightSoFar[log.exercise_name] ?? 0;
    const isPr = log.weight > prevMax;
    if (isPr) maxWeightSoFar[log.exercise_name] = log.weight;

    const date = new Date(log.created_at).toLocaleDateString('ko-KR');
    return `
      <tr>
        <td>${date}</td>
        <td>${log.exercise_name}</td>
        <td>${log.weight}</td>
        <td>${log.reps}</td>
        <td>${log.sets}</td>
        <td>${isPr ? '<span class="badge-pr">PR</span>' : ''}</td>
      </tr>
    `;
  });

  // 최신 기록이 위로 오도록 뒤집어서 표시
  logTableBody.innerHTML = rows.reverse().join('');
}

// 7. 칼로리 계산 API: 세트/횟수/무게 기록으로 소모 칼로리 추정 (MET 공식)
// 실제 체중/운동 시간을 입력받지 않으므로 아래 가정값을 사용합니다.
// - MET 5 (웨이트 트레이닝 평균), 체중 70kg 가정, 1회당 3초 + 세트당 휴식 60초 가정
const CALORIE_ASSUMPTIONS = {
  met: 5,
  bodyWeightKg: 70,
  secondsPerRep: 3,
  restSecondsPerSet: 60,
};

function estimateCalories(log) {
  const secondsPerSet = log.reps * CALORIE_ASSUMPTIONS.secondsPerRep + CALORIE_ASSUMPTIONS.restSecondsPerSet;
  const totalMinutes = (secondsPerSet * log.sets) / 60;
  const caloriesPerMinute = (CALORIE_ASSUMPTIONS.met * 3.5 * CALORIE_ASSUMPTIONS.bodyWeightKg) / 200;
  return caloriesPerMinute * totalMinutes;
}

// 8. 기간별 집계 공통 함수: 기록 목록 히스토리를 주/월/달로 나눠 SUM
function getWeekStart(dateStr) {
  const d = new Date(dateStr);
  const day = (d.getDay() + 6) % 7; // 월요일 = 0
  d.setDate(d.getDate() - day);
  d.setHours(0, 0, 0, 0);
  return d;
}

function sumByKey(logs, getKey, getValue) {
  const totals = {};
  logs.forEach((log) => {
    const key = getKey(log);
    if (key === null) return;
    totals[key] = (totals[key] || 0) + getValue(log);
  });
  return totals;
}

function renderCalorieRows(totals, emptyMessage) {
  const entries = Object.entries(totals).sort((a, b) => b[0].localeCompare(a[0]));

  if (entries.length === 0) {
    calorieTableBody.innerHTML = `<tr><td colspan="2">${emptyMessage}</td></tr>`;
    return;
  }

  calorieTableBody.innerHTML = entries
    .map(
      ([label, kcal]) => `
      <tr>
        <td>${label}</td>
        <td class="figure">${Math.round(kcal).toLocaleString()} kcal</td>
      </tr>
    `
    )
    .join('');
}

// 주간 칼로리: 월요일 시작 주 단위로 SUM
function renderCalorieByWeek(logs) {
  const totals = sumByKey(logs, (log) => `${getWeekStart(log.created_at).toISOString().slice(0, 10)} 주`, estimateCalories);
  renderCalorieRows(totals, '기록이 없습니다.');
}

// 월간 칼로리: 연-월 단위로 SUM (전체 기간)
function renderCalorieByMonth(logs) {
  const totals = sumByKey(logs, (log) => new Date(log.created_at).toISOString().slice(0, 7), estimateCalories);
  renderCalorieRows(totals, '기록이 없습니다.');
}

// 달(이번 달) 칼로리: 이번 달만 날짜별로 SUM
function renderCalorieByDay(logs) {
  const thisMonth = todayStr().slice(0, 7);
  const totals = sumByKey(
    logs,
    (log) => {
      const dateStr = new Date(log.created_at).toISOString().slice(0, 10);
      return dateStr.startsWith(thisMonth) ? dateStr : null;
    },
    estimateCalories
  );
  renderCalorieRows(totals, '이번 달 기록이 없습니다.');
}

function renderCalorieTable(logs) {
  if (currentPeriod === 'week') return renderCalorieByWeek(logs);
  if (currentPeriod === 'month') return renderCalorieByMonth(logs);
  return renderCalorieByDay(logs);
}

// 9. 탭 전환 (기록 / 목표)
function switchTab(tab) {
  tabButtons.forEach((btn) => btn.classList.toggle('is-active', btn.dataset.tab === tab));
  Object.entries(tabPanels).forEach(([key, panel]) => {
    panel.hidden = key !== tab;
  });
}

tabButtons.forEach((btn) => {
  btn.addEventListener('click', () => switchTab(btn.dataset.tab));
});

// 9-1. 칼로리 기간 탭 전환 (주 / 월 / 달)
periodButtons.forEach((btn) => {
  btn.addEventListener('click', () => {
    currentPeriod = btn.dataset.period;
    periodButtons.forEach((b) => b.classList.toggle('is-active', b === btn));
    renderCalorieTable(latestLogs);
  });
});

// 10. 오늘 날짜 (로컬 기준 YYYY-MM-DD)
function todayStr() {
  const d = new Date();
  const offset = d.getTimezoneOffset() * 60000;
  return new Date(d.getTime() - offset).toISOString().slice(0, 10);
}

// 11. 새 목표 묶음 만들기 (제목만 정하면 바로 오늘의 목표에 카드로 추가됨)
goalGroupForm.addEventListener('submit', async (e) => {
  e.preventDefault();

  const title = goalGroupTitleInput.value.trim();
  if (!title) return;

  const { error } = await supabaseClient
    .from('workout_goal_groups')
    .insert({ title, goal_date: todayStr() });

  if (error) {
    console.error('묶음 생성 실패', error);
    return;
  }

  goalGroupForm.reset();
  await loadGoalGroups();
});

// 12. 각 묶음 카드 안의 "운동 추가" 입력 (카드마다 자기 자신의 묶음에만 추가됨)
goalGroupsContainer.addEventListener('submit', async (e) => {
  const itemForm = e.target.closest('.goal-item-inline-form');
  if (!itemForm) return;
  e.preventDefault();

  const input = itemForm.querySelector('.goal-item-input');
  const exercise_name = input.value.trim();
  if (!exercise_name) return;

  const { error } = await supabaseClient
    .from('workout_goal_items')
    .insert({ group_id: itemForm.dataset.groupId, exercise_name });

  if (error) {
    console.error('운동 추가 실패', error);
    return;
  }

  await loadGoalGroups();
});

// 13. 오늘의 목표 묶음 불러오기 (묶음 + 그 안의 운동들을 한 번에 조회)
async function loadGoalGroups() {
  const { data, error } = await supabaseClient
    .from('workout_goal_groups')
    .select('*, workout_goal_items(*)')
    .eq('goal_date', todayStr())
    .order('created_at', { ascending: true })
    .order('created_at', { ascending: true, foreignTable: 'workout_goal_items' });

  if (error) {
    console.error('목표 묶음 불러오기 실패', error);
    return;
  }

  renderGoalGroups(data);
}

function renderGoalGroups(groups) {
  if (groups.length === 0) {
    goalGroupsContainer.innerHTML = '<p class="goal-empty">아직 만든 묶음이 없습니다.</p>';
    return;
  }

  goalGroupsContainer.innerHTML = groups
    .map((group) => {
      const items = group.workout_goal_items || [];
      const chips = items.length
        ? items.map((item) => `<span class="goal-chip">${item.exercise_name}</span>`).join('')
        : '<span class="goal-empty-inline">아직 추가한 운동이 없습니다.</span>';
      const action = group.is_done
        ? '<span class="badge-pr">완료</span>'
        : `<button type="button" class="goal-done-btn" data-id="${group.id}">오운완</button>`;
      const itemForm = group.is_done
        ? ''
        : `
        <form class="goal-item-inline-form log-form" data-group-id="${group.id}">
          <input list="exercise-list" class="goal-item-input" placeholder="운동 이름" autocomplete="off" required>
          <button type="submit">추가</button>
        </form>
      `;

      return `
        <div class="goal-group-card ${group.is_done ? 'is-done' : ''}">
          <div class="goal-group-header">
            <span class="goal-group-title">${group.title}</span>
            ${action}
          </div>
          <div class="goal-group-items">${chips}</div>
          ${itemForm}
        </div>
      `;
    })
    .join('');

  goalGroupsContainer.querySelectorAll('.goal-done-btn').forEach((btn) => {
    btn.addEventListener('click', () => completeGoalGroup(btn.dataset.id));
  });
}

// 14. 묶음 단위 완료 처리 (완료되면 축하 이벤트 실행)
async function completeGoalGroup(id) {
  const { error } = await supabaseClient
    .from('workout_goal_groups')
    .update({ is_done: true })
    .eq('id', id);

  if (error) {
    console.error('묶음 완료 처리 실패', error);
    return;
  }

  celebrate();
  await loadGoalGroups();
}

// 15. 축하 이벤트: 명언 표시 + 색종이 애니메이션
const MOTIVATION_QUOTES = [
  '땀은 배신하지 않는다.',
  '오늘의 고통이 내일의 근육이 된다.',
  '포기하지 않는 한 실패는 없다.',
  '작은 진전도 진전이다.',
  '몸이 힘들 때 마음은 강해진다.',
  '오늘 흘린 땀이 내일의 자신감이 된다.',
  '한계는 내가 정하는 것이다.',
  '가장 큰 적은 어제의 나다.',
  '꾸준함이 재능을 이긴다.',
  '지금의 노력은 미래의 나에게 주는 선물이다.',
  '힘들다고 느껴질 때가 성장하는 순간이다.',
  '멈추지만 않으면 늦어도 도착한다.',
  '오늘 하루도 해냈다, 그걸로 충분하다.',
  '내일의 나는 오늘의 나에게 감사할 것이다.',
  '작심삼일도 열 번이면 한 달이다.',
];

// Audio 폴더의 mp3 중 하나를 랜덤으로 재생
const CELEBRATION_AUDIO_FILES = [
  'Audio/giga-chad-theme.mp3',
  'Audio/deg-deg_4M6Cojn.mp3',
  'Audio/youre-beautiful-groan-tube.mp3',
  'Audio/seonjang-caelrinji.mp3',
  'Audio/oiiaoiia.mp3',
];
let currentCelebrationAudio = null;

function playRandomCelebrationAudio() {
  const src = CELEBRATION_AUDIO_FILES[Math.floor(Math.random() * CELEBRATION_AUDIO_FILES.length)];
  currentCelebrationAudio = new Audio(src);
  currentCelebrationAudio.play().catch((err) => console.error('오디오 재생 실패', err));
}

function celebrate() {
  const quote = MOTIVATION_QUOTES[Math.floor(Math.random() * MOTIVATION_QUOTES.length)];
  celebrateQuote.textContent = quote;
  celebrateOverlay.hidden = false;
  spawnConfetti();
  playRandomCelebrationAudio();
}

function spawnConfetti() {
  const colors = ['#da291c', '#f6e500', '#ffffff'];
  for (let i = 0; i < 24; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.left = Math.random() * 100 + '%';
    piece.style.background = colors[i % colors.length];
    piece.style.animationDelay = Math.random() * 0.3 + 's';
    celebrateOverlay.appendChild(piece);
    setTimeout(() => piece.remove(), 1600);
  }
}

celebrateClose.addEventListener('click', () => {
  celebrateOverlay.hidden = true;
  celebrateOverlay.querySelectorAll('.confetti-piece').forEach((piece) => piece.remove());
  if (currentCelebrationAudio) {
    currentCelebrationAudio.pause();
    currentCelebrationAudio = null;
  }
});

// 16. 초기 실행
loadExerciseNames();
loadLogs();
loadGoalGroups();
