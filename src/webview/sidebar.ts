import { DashboardData, DayDetail, ExtensionToWebview, WebviewToExtension } from './protocol';

interface VsCodeApi {
  postMessage(message: WebviewToExtension): void;
}

declare function acquireVsCodeApi(): VsCodeApi;
const vscode = acquireVsCodeApi();

let selectedDate = '';

function el<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  className?: string,
  text?: string
): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) {
    node.className = className;
  }
  if (text !== undefined) {
    node.textContent = text;
  }
  return node;
}

function formatMinutes(totalMinutes: number): string {
  const rounded = Math.round(totalMinutes);
  if (rounded < 60) {
    return `${rounded}m`;
  }
  const hours = Math.floor(rounded / 60);
  const minutes = rounded % 60;
  return minutes > 0 ? `${hours}h ${minutes}m` : `${hours}h`;
}

function formatDateTitle(dateKey: string): string {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  return date.toLocaleDateString(undefined, {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function actionButton(label: string, message: WebviewToExtension): HTMLButtonElement {
  const button = el('button', 'btn', label);
  button.addEventListener('click', () => vscode.postMessage(message));
  return button;
}

function renderDashboard(data: DashboardData): void {
  const app = document.getElementById('app');
  if (!app) {
    return;
  }
  app.replaceChildren();
  selectedDate = data.todayKey;

  const header = el('div', 'header');
  header.appendChild(el('h1', undefined, 'DevPulse'));
  header.appendChild(
    el(
      'p',
      'muted',
      `${formatMinutes(data.header.minutes)} coding, ${data.header.commits} commits, ${data.header.edits} edits in the last year`
    )
  );
  const streakText =
    data.streak.current > 0
      ? `Streak ${data.streak.current} day${data.streak.current === 1 ? '' : 's'} (best ${data.streak.longest})`
      : 'No active streak yet';
  header.appendChild(el('p', 'streak', streakText));

  const actions = el('div', 'actions');
  actions.appendChild(actionButton(data.paused ? 'Resume' : 'Pause', { type: 'togglePause' }));
  actions.appendChild(actionButton('Refresh', { type: 'refresh' }));
  actions.appendChild(actionButton('Sync now', { type: 'syncNow' }));
  header.appendChild(actions);

  const syncPill = el('p', 'sync-pill', data.syncLabel);
  header.appendChild(syncPill);
  app.appendChild(header);

  app.appendChild(renderHeatmap(data));
  app.appendChild(el('div', 'detail-slot'));
  app.appendChild(renderToday(data));

  if (data.topProjects.length > 0) {
    app.appendChild(renderTopProjects(data));
  }
  app.appendChild(renderRecentCommits(data));

  vscode.postMessage({ type: 'selectDay', date: data.todayKey });
}

function renderHeatmap(data: DashboardData): HTMLElement {
  const card = el('section', 'card');
  card.appendChild(el('h2', undefined, 'Contributions'));

  const monthRow = el('div', 'month-row');
  const totalColumns = data.weeks.length;
  for (const label of data.monthLabels) {
    const span = el('span', 'month-label', label.label);
    span.style.left = `${(label.columnIndex / Math.max(1, totalColumns)) * 100}%`;
    monthRow.appendChild(span);
  }
  card.appendChild(monthRow);

  const body = el('div', 'heatmap-body');
  const dayLabels = el('div', 'day-labels');
  const labelRows: Record<number, string> = { 1: 'Mon', 3: 'Wed', 5: 'Fri' };
  for (let row = 0; row < 7; row++) {
    dayLabels.appendChild(el('span', 'day-label', labelRows[row] ?? ''));
  }
  body.appendChild(dayLabels);

  const scroll = el('div', 'heatmap-scroll');
  const grid = el('div', 'heatmap-grid');
  grid.style.setProperty('--weeks', String(totalColumns));
  for (const week of data.weeks) {
    for (const cell of week) {
      const button = el('button', `cell level-${cell.level}${cell.future ? ' future' : ''}${cell.date === selectedDate ? ' selected' : ''}`);
      button.type = 'button';
      button.dataset.date = cell.date;
      button.title = `${cell.date}: ${cell.score} pts, ${formatMinutes(cell.minutes)}, ${cell.commits} commits`;
      button.setAttribute('aria-label', button.title);
      if (cell.future) {
        button.disabled = true;
      } else {
        button.addEventListener('click', () => selectDay(cell.date, button));
      }
      grid.appendChild(button);
    }
  }
  scroll.appendChild(grid);
  // Heatmap satu tahun jauh lebih lebar dari sidebar, jadi mulai dari minggu terbaru.
  requestAnimationFrame(() => {
    scroll.scrollLeft = scroll.scrollWidth;
  });
  body.appendChild(scroll);
  card.appendChild(body);

  const legend = el('div', 'legend');
  legend.appendChild(el('span', undefined, 'Less'));
  for (let level = 0; level <= 4; level++) {
    legend.appendChild(el('span', `cell level-${level} legend-cell`));
  }
  legend.appendChild(el('span', undefined, 'More'));
  card.appendChild(legend);

  return card;
}

function selectDay(date: string, button: HTMLButtonElement): void {
  selectedDate = date;
  document.querySelectorAll('.cell.selected').forEach((node) => node.classList.remove('selected'));
  button.classList.add('selected');
  vscode.postMessage({ type: 'selectDay', date });
}

function renderToday(data: DashboardData): HTMLElement {
  const card = el('section', 'card');
  card.appendChild(el('h2', undefined, 'Today'));
  const stats = el('div', 'stat-row');
  stats.appendChild(statTile(formatMinutes(data.today.minutes), 'coding'));
  stats.appendChild(statTile(String(data.today.commits), 'commits'));
  stats.appendChild(statTile(String(data.today.edits), 'edits'));
  stats.appendChild(statTile(formatMinutes(data.today.goalMinutes), 'goal'));
  card.appendChild(stats);
  return card;
}

function statTile(value: string, label: string): HTMLElement {
  const tile = el('div', 'stat-tile');
  tile.appendChild(el('strong', undefined, value));
  tile.appendChild(el('span', 'muted', label));
  return tile;
}

function renderTopProjects(data: DashboardData): HTMLElement {
  const card = el('section', 'card');
  card.appendChild(el('h2', undefined, 'Top projects this week'));
  const max = Math.max(...data.topProjects.map((project) => project.minutes), 1);
  for (const project of data.topProjects) {
    const row = el('div', 'project-row');
    row.appendChild(el('span', 'project-name', project.name));
    const bar = el('div', 'bar');
    const fill = el('div', 'bar-fill');
    fill.style.width = `${Math.max(4, (project.minutes / max) * 100)}%`;
    bar.appendChild(fill);
    row.appendChild(bar);
    row.appendChild(el('span', 'muted', formatMinutes(project.minutes)));
    card.appendChild(row);
  }
  return card;
}

function renderRecentCommits(data: DashboardData): HTMLElement {
  const card = el('section', 'card');
  card.appendChild(el('h2', undefined, 'Recent commits'));
  if (data.recentCommits.length === 0) {
    card.appendChild(el('p', 'muted', 'Belum ada commit yang tercatat.'));
    return card;
  }
  const list = el('ul', 'commit-list');
  for (const commit of data.recentCommits) {
    const item = el('li', 'commit-item');
    item.appendChild(el('span', 'commit-message', commit.message || commit.sha.slice(0, 7)));
    const meta = `${commit.project} · ${commit.timestamp.slice(0, 10)} · +${commit.insertions} -${commit.deletions}`;
    item.appendChild(el('span', 'muted commit-meta', meta));
    list.appendChild(item);
  }
  card.appendChild(list);
  return card;
}

function renderDayDetail(detail: DayDetail): void {
  const slot = document.querySelector('.detail-slot');
  if (!slot) {
    return;
  }
  slot.replaceChildren();

  const card = el('section', 'card detail-card');
  card.appendChild(el('h2', undefined, formatDateTitle(detail.date)));

  const stats = el('div', 'stat-row');
  stats.appendChild(statTile(String(detail.score), 'points'));
  stats.appendChild(statTile(formatMinutes(detail.minutes), 'coding'));
  stats.appendChild(statTile(String(detail.edits), 'edits'));
  stats.appendChild(statTile(String(detail.commits.length), 'commits'));
  card.appendChild(stats);

  if (detail.projects.length > 0) {
    card.appendChild(el('h3', undefined, 'Projects'));
    const list = el('ul', 'plain-list');
    for (const project of detail.projects) {
      const badges = `${formatMinutes(project.minutes)} · ${project.files} files · ${project.commits} commits`;
      const item = el('li');
      item.appendChild(el('span', 'project-name', project.name));
      item.appendChild(el('span', 'muted', ` ${badges}`));
      list.appendChild(item);
    }
    card.appendChild(list);
  }

  if (detail.languages.length > 0) {
    const chips = el('div', 'chips');
    for (const language of detail.languages.slice(0, 6)) {
      chips.appendChild(el('span', 'chip', `${language.name} ${formatMinutes(language.minutes)}`));
    }
    card.appendChild(chips);
  }

  const maxHour = Math.max(...detail.hours, 0);
  if (maxHour > 0) {
    card.appendChild(el('h3', undefined, 'Jam aktif'));
    const bars = el('div', 'hour-bars');
    detail.hours.forEach((minutes, hour) => {
      const column = el('div', 'hour-col');
      column.title = `${String(hour).padStart(2, '0')}:00 ${formatMinutes(minutes)}`;
      const fill = el('div', 'hour-fill');
      fill.style.height = `${maxHour > 0 ? Math.max(6, (minutes / maxHour) * 100) : 0}%`;
      column.appendChild(fill);
      bars.appendChild(column);
    });
    card.appendChild(bars);
  }

  if (detail.commits.length > 0) {
    card.appendChild(el('h3', undefined, 'Commits'));
    const list = el('ul', 'commit-list');
    for (const commit of detail.commits) {
      const item = el('li', 'commit-item');
      item.appendChild(el('span', 'commit-message', commit.message || commit.sha.slice(0, 7)));
      item.appendChild(el('span', 'muted commit-meta', `+${commit.insertions} -${commit.deletions} · ${commit.filesChanged} files`));
      list.appendChild(item);
    }
    card.appendChild(list);
  }

  slot.appendChild(card);
}

window.addEventListener('message', (event: MessageEvent<ExtensionToWebview>) => {
  const message = event.data;
  if (message.type === 'dashboard') {
    renderDashboard(message.data);
  } else if (message.type === 'dayDetail') {
    renderDayDetail(message.detail);
  }
});

vscode.postMessage({ type: 'ready' });
