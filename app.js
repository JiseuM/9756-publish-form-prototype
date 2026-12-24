/* =========================================================
   7881 发布表单优化原型 · 交互
   方案 A：分区填写　方案 B：全部平铺
   ========================================================= */

const $ = function (sel, root) { return (root || document).querySelector(sel); };
const $$ = function (sel, root) {
  return Array.prototype.slice.call((root || document).querySelectorAll(sel));
};

const state = {
  scheme: 'D',
  values: JSON.parse(JSON.stringify(DEMO_VALUES)),
  media: DEMO_MEDIA.slice(),
  errors: {},
  showPwd: false,
  moreOpen: false,
  noticeConfigured: true,
  fieldTips: true,
  titleConcat: true,
  pop: null,
  roleIndex: 0,
  confirmedRole: null,
  page: 'form',
  manageTab: 'pending',
  listings: [],
  currentListingId: null,
  listingDone: false,
  /* 前置授权结果：done 为 true 表示已完成授权与估价 */
  auth: { done: false, way: '', estimate: 0 },
  /* 授权时机：pre 前置（进入表单先授权并估价）/ post 后置（提交时授权） */
  authMode: 'post',
  /* 顶部目录样式（方案 C / D）：当前采用 lite 极简；cap 胶囊 / tab 标签页 / step 分段可切换对比 */
  navStyle: 'lite',
  /* 是否已首次进入过发布表单 */
  formVisited: false,
  /* 是否已绑定银行卡（提现账户），初始取后台 mock 配置 */
  bankBound: typeof BANK_ACCOUNT_BOUND === 'undefined' ? true : !!BANK_ACCOUNT_BOUND
};

state.values.subs = state.values.subs || {};

/* 已填写超过该比例时，切换发布方式需二次确认 */
const WAY_SWITCH_CONFIRM_PERCENT = 20;
let pendingWay = null;
/* 已授权状态下通过「切换发布方式」打开确认弹窗 */
let pendingSwitchReauth = false;
/* 授权向导中临时选中的发布方式 */
let authWizWay = '';
/* 角色浮层来源：auth = 前置授权查询后 / submit = 提交时营地ID查询 */
let roleCtx = '';
/* 授权后只读的账号信息字段 */
const AUTH_ACCOUNT_FIELDS = ['campUserId'];

/* ---------------- 工具 ---------------- */

function esc(v) {
  return String(v == null ? '' : v)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function toast(msg, isError) {
  const el = $('#toast');
  el.textContent = msg;
  el.classList.toggle('error', !!isError);
  el.classList.add('show');
  clearTimeout(toast._t);
  toast._t = setTimeout(function () { el.classList.remove('show'); }, 2400);
}

/* ---------------- 页面切换：首页 / 游戏选择 / 商品管理 / 发布表单 ---------------- */

const VIEWS = { home: 'viewHome', games: 'viewGames', manage: 'viewManage', form: 'viewForm' };

function goPage(name) {
  if (!VIEWS[name]) return;
  state.page = name;
  Object.keys(VIEWS).forEach(function (k) {
    const el = document.getElementById(VIEWS[k]);
    if (el) el.hidden = k !== name;
  });
  const bar = document.getElementById('actionBar');
  if (bar) bar.hidden = name !== 'form';
  if (name === 'manage') renderManage();
  if (name === 'form') {
    const sticky = document.getElementById('stickyTop');
    if (sticky) document.documentElement.style.setProperty('--sticky-h', sticky.offsetHeight + 'px');
    syncAnchorActive();
    /* 初次进入默认选中第一个方式；后续仅当已选方式不在配置内时回落到第一个 */
    const ways = formPublishWays();
    if (!state.formVisited || ways.indexOf(state.values.publishWay) === -1) {
      state.values.publishWay = ways[0] || '';
      state.formVisited = true;
    }
    syncPublishFlow();
    render();
    /* 仅当第一个方式需要前置授权且尚未授权时弹窗 */
    if (preAuthOn() && !state.auth.done && AUTH_REQUIRED_WAYS.indexOf(state.values.publishWay) > -1) {
      openAuthWizard();
    }
  }
  window.scrollTo({ top: 0, behavior: 'auto' });
  syncActionBarDock();
}

/* ---------------- 商品管理列表（待审核 / 审核中） ---------------- */

let listingSeq = 0;

function nowStamp() {
  const d = new Date();
  const p = function (n) { return String(n).padStart(2, '0'); };
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) + ' ' +
    p(d.getHours()) + ':' + p(d.getMinutes()) + ':' + p(d.getSeconds());
}

function makeListing(status) {
  listingSeq += 1;
  const zone = [GAME.showRegion ? GAME.region : '', GAME.showOperator ? GAME.operator : '']
    .filter(function (v) { return !!v; }).join(' · ');
  return {
    id: String(453672 + listingSeq),
    title: finalTitle(),
    price: state.values.price || '0',
    status: status,
    createdAt: nowStamp(),
    game: GAME.name,
    zone: zone,
    account: state.values.gameAccount || state.values.campUserId || '—'
  };
}

/* 提交结果落到列表：暂不授权 → 待审核；完成授权 → 审核中 */
function setListingStatus(status) {
  if (state.listingDone && state.currentListingId) {
    state.listings.forEach(function (l) {
      if (l.id === state.currentListingId) l.status = status;
    });
  } else {
    const item = makeListing(status);
    state.listings.unshift(item);
    state.currentListingId = item.id;
    state.listingDone = true;
  }
  state.manageTab = status;
}

function listingHtml(item) {
  let actions;
  if (item.status === 'pending') {
    actions = '<button type="button" class="btn primary sm" data-act="list-auth" data-id="' + esc(item.id) + '">前往授权</button>' +
      '<button type="button" class="btn ghost sm" data-act="list-cancel" data-id="' + esc(item.id) + '">取消发布</button>';
  } else if (item.status === 'offline') {
    actions = '<button type="button" class="btn ghost sm" data-act="list-price" data-id="' + esc(item.id) + '">修改价格</button>' +
      '<button type="button" class="btn ghost sm" data-act="list-remove" data-id="' + esc(item.id) + '">删除</button>' +
      '<button type="button" class="btn ghost sm" data-act="list-reason" data-id="' + esc(item.id) + '">下架原因</button>';
  } else {
    actions = '<button type="button" class="btn ghost sm" data-act="list-progress" data-id="' + esc(item.id) + '">查看进度</button>' +
      '<button type="button" class="btn ghost sm" data-act="list-cancel" data-id="' + esc(item.id) + '">取消发布</button>';
  }
  return '<article class="m-item">' +
    '<div class="m-item-head">' +
      '<label class="m-check"><input type="checkbox" aria-label="选择该商品" /><span></span></label>' +
      '<span class="m-no">商品编号：<b>' + esc(item.id) + '</b></span>' +
      '<span class="m-time">创建时间：' + esc(item.createdAt) + '</span>' +
      '<span class="m-price">售价：<b>¥ ' + esc(item.price) + '</b></span>' +
    '</div>' +
    '<div class="m-item-body">' +
      '<span class="m-cover">三角洲</span>' +
      '<div class="m-info">' +
        '<p class="m-title"><i class="m-tag">找回包赔</i>' + esc(item.title) + '</p>' +
        '<p class="m-meta">' + esc(item.game) + ' / ' + esc(item.zone) + '　库存：0　账号：' + esc(item.account) + '</p>' +
      '</div>' +
      '<div class="m-ops">' + actions + '</div>' +
    '</div>' +
  '</article>';
}

function renderManage() {
  const listEl = $('#manageList');
  if (!listEl) return;
  const items = state.listings.filter(function (l) { return l.status === state.manageTab; });
  const pending = state.listings.filter(function (l) { return l.status === 'pending'; }).length;
  const reviewing = state.listings.filter(function (l) { return l.status === 'reviewing'; }).length;
  const offline = state.listings.filter(function (l) { return l.status === 'offline'; }).length;
  if ($('#mPendingCount')) $('#mPendingCount').textContent = pending;
  if ($('#mReviewCount')) $('#mReviewCount').textContent = reviewing;
  if ($('#mOfflineCount')) $('#mOfflineCount').textContent = offline;
  if ($('#mCountTip')) $('#mCountTip').textContent = '为您搜索到 ' + items.length + ' 条记录';
  $$('.m-tab').forEach(function (btn) {
    const on = btn.getAttribute('data-mtab') === state.manageTab;
    btn.classList.toggle('is-on', on);
    btn.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  if (!items.length) {
    const emptyName = { pending: '待审核', reviewing: '审核中', offline: '已下架' }[state.manageTab] || '待审核';
    listEl.innerHTML = '<div class="m-empty">暂无' + emptyName +
      '商品，去 <a href="#" data-page="games">发布商品</a> 吧</div>';
    return;
  }
  listEl.innerHTML = items.map(listingHtml).join('');
}

/* 取消发布时间：用于已下架列表的下架原因 */
function nowText() {
  const d = new Date();
  const p = function (n) { return (n < 10 ? '0' : '') + n; };
  return d.getFullYear() + '-' + p(d.getMonth() + 1) + '-' + p(d.getDate()) +
    ' ' + p(d.getHours()) + ':' + p(d.getMinutes());
}

/* 分区顺序由后台配置（SECTION_ORDER），未配置的分区按原顺序追加 */
function orderedGroups() {
  const order = typeof SECTION_ORDER === 'undefined' ? [] : SECTION_ORDER;
  const map = {};
  GROUPS.forEach(function (g) { map[g.key] = g; });
  const list = order.map(function (k) { return map[k]; }).filter(function (g) { return !!g; });
  GROUPS.forEach(function (g) { if (list.indexOf(g) === -1) list.push(g); });
  return list;
}

function allFields() {
  const arr = [];
  GROUPS.forEach(function (g) { g.fields.forEach(function (f) { arr.push(f); }); });
  return arr;
}

function findField(id) {
  return allFields().filter(function (f) { return f.id === id; })[0] || null;
}

/* 字段是否展示：onlyMode 字段只在对应发布方式下出现；showIf 为后台配置的联动展示条件 */
function fieldVisible(f) {
  if (f.onlyMode && (typeof PUBLISH_FLOW === 'undefined' || PUBLISH_FLOW.mode !== f.onlyMode)) return false;
  /* 营地ID类/营地扫码类前置授权已完成：表单内不再展示营地ID字段（使用授权时选定的角色） */
  if (f.id === 'campUserId' && authLocked()) return false;
  if (f.showIf) {
    const src = state.values[f.showIf.field];
    const want = f.showIf.values || [f.showIf.value];
    const picked = Array.isArray(src) ? src : [String(src == null ? '' : src)];
    const hit = picked.some(function (v) { return want.indexOf(v) > -1; });
    if (!hit) return false;
  }
  return true;
}

/* 某字段是否被其他字段的联动条件依赖 */
function hasDependents(id) {
  return allFields().some(function (f) { return f.showIf && f.showIf.field === id; });
}

/* 联动字段隐藏后清空其值与错误，避免隐藏字段参与提交；
   多级联动时逐层清理，直到没有字段再被隐藏 */
function pruneHiddenValues() {
  let changed = true;
  let guard = 0;
  while (changed && guard++ < 6) {
    changed = false;
    allFields().forEach(function (f) {
      if (!f.showIf || fieldVisible(f)) return;
      if (state.values[f.id] !== undefined) { delete state.values[f.id]; changed = true; }
      delete state.errors[f.id];
    });
  }
}

function visibleFields(g) {
  return g.fields.filter(fieldVisible);
}

function requiredFields() {
  return allFields().filter(function (f) { return f.required && fieldVisible(f); });
}

function isFilled(f) {
  const v = state.values[f.id];
  if (f.type === 'multi') return Array.isArray(v) && v.length > 0;
  return String(v == null ? '' : v).trim() !== '';
}

/* 验号类发布方式：平台验号时自动补充截图 */
function autoShot() {
  return PUBLISH_FLOW.mode === 'xiaosuan' || PUBLISH_FLOW.mode === 'campId';
}

/* 后台配置：上传截图是否必填（仅由必填开关决定，与发布方式无关） */
function mediaRequired() {
  return typeof MEDIA_UPLOAD_REQUIRED === 'undefined' ? true : MEDIA_UPLOAD_REQUIRED;
}

function mediaDone() {
  return state.media.length > 0 || !mediaRequired();
}

/* 表单填写进度（0-100）：按当前可见字段与上传截图统计 */
function formFillPercent() {
  let total = 1;
  let filled = mediaDone() ? 1 : 0;
  orderedGroups().forEach(function (g) {
    visibleFields(g).forEach(function (f) {
      total += 1;
      if (isFilled(f)) filled += 1;
    });
  });
  return Math.round(filled / total * 100);
}

function applyPublishWay(val) {
  state.values.publishWay = val;
  state.confirmedRole = null;
  syncPublishFlow();
  render();
  toast('发布方式已切换为「' + val + '」');
}

/* ---------------- 前置授权与估价 ---------------- */

/* 前置授权是否生效：仅由类目授权时机决定（后置模式不生效）；是否开启估价只影响估价参考是否展示 */
function preAuthOn() {
  return state.authMode !== 'post';
}

/* 是否处于「已授权」锁定态（前置授权且授权完成后） */
function authLocked() {
  return preAuthOn() && !!(state.auth && state.auth.done);
}

/* 授权向导弹窗：按游戏后台配置渲染可选发布方式 */
/* 授权是否需要营地ID：营地ID类方式 */
function wayNeedsCamp(way) {
  return way === '营地ID发布' || way === '营地ID+小算渠道';
}

/* 是否扫码类方式：展示扫码授权面板 */
function wayNeedsScan(way) {
  return way === '营地扫码发布' || way === '营地扫码+小算渠道' || way === 'WeGame扫码发布';
}

/* ---------- 扫码授权 ---------- */
let qrSeed = 20261221;
let qrTimer = null;
let qrRemain = 118;

/* 生成占位二维码（原型演示用，非真实可扫码） */
function qrDataUri() {
  const n = 25, cell = 8, size = n * cell;
  let s = qrSeed = (qrSeed * 1103515245 + 12345) & 0x7fffffff;
  const rand = function () {
    s = (s * 1103515245 + 12345) & 0x7fffffff;
    return s / 0x7fffffff;
  };
  let cells = '';
  for (let y = 0; y < n; y++) {
    for (let x = 0; x < n; x++) {
      const finderZone = (x < 8 && y < 8) || (x > n - 9 && y < 8) || (x < 8 && y > n - 9);
      if (finderZone) continue;
      if (rand() > 0.48) {
        cells += '<rect x="' + x * cell + '" y="' + y * cell + '" width="' + cell + '" height="' + cell + '"/>';
      }
    }
  }
  const finder = function (x, y) {
    return '<rect x="' + x * cell + '" y="' + y * cell + '" width="' + 7 * cell + '" height="' + 7 * cell + '"/>' +
      '<rect x="' + (x + 1) * cell + '" y="' + (y + 1) * cell + '" width="' + 5 * cell + '" height="' + 5 * cell + '" fill="#fff"/>' +
      '<rect x="' + (x + 2) * cell + '" y="' + (y + 2) * cell + '" width="' + 3 * cell + '" height="' + 3 * cell + '"/>';
  };
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="' + size + '" height="' + size + '" viewBox="0 0 ' + size + ' ' + size + '">' +
    '<rect width="100%" height="100%" fill="#fff"/><g fill="#111">' + cells +
    finder(0, 0) + finder(n - 7, 0) + finder(0, n - 7) + '</g></svg>';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function paintQrCountdown(prefix) {
  const el = $('#' + (prefix ? prefix + 'QrCountdown' : 'qrCountdown'));
  if (!el) return;
  const m = String(Math.floor(qrRemain / 60)).padStart(2, '0');
  const s = String(qrRemain % 60).padStart(2, '0');
  el.textContent = m + ':' + s;
}

function stopQrTimer() {
  if (qrTimer) { clearInterval(qrTimer); qrTimer = null; }
}

function startQrTimer(prefix) {
  stopQrTimer();
  qrRemain = 118;
  const img = $('#' + (prefix ? prefix + 'QrImg' : 'qrImg'));
  if (img) img.src = qrDataUri();
  paintQrCountdown(prefix);
  qrTimer = setInterval(function () {
    qrRemain -= 1;
    if (qrRemain <= 0) { qrRemain = 0; stopQrTimer(); }
    paintQrCountdown(prefix);
  }, 1000);
}

/* 根据当前授权方式切换「营地ID」与「扫码」两种面板 */
function syncAuthPanels() {
  const scan = wayNeedsScan(authWizWay);
  const cred = $('#authCredFields');
  if (cred) cred.hidden = scan || !wayNeedsCamp(authWizWay);
  const panel = $('#authScanPanel');
  if (panel) panel.hidden = !scan;
  const ok = $('#authOk');
  if (ok) ok.hidden = scan;
  if (scan) startQrTimer(); else stopQrTimer();
}

/* 营地扫码类方式：扫码成功后同样需要选择发布角色 */
function wayNeedsRole(way) {
  return way === '营地扫码发布' || way === '营地扫码+小算渠道';
}

/* 扫码授权成功：营地扫码类先返回角色列表，选角后完成授权（原型直接视为授权完成） */
function finishScanAuth() {
  stopQrTimer();
  state.values.publishWay = authWizWay;
  state.confirmedRole = null;
  if (wayNeedsRole(authWizWay)) {
    roleCtx = 'scan';
    state.roleIndex = 0;
    const lead = $('#roleLead');
    if (lead) lead.textContent = '扫码成功，该营地账号下查询到以下角色，请选择要发布的角色';
    renderRoleList();
    $('#authWizardModal').hidden = true;
    $('#roleModal').hidden = false;
    return;
  }
  completeScanAuth();
}

function completeScanAuth() {
  state.auth = { done: true, way: authWizWay, estimate: typeof ESTIMATE_VALUE !== 'undefined' ? ESTIMATE_VALUE : 0 };
  state.values.publishWay = authWizWay;
  /* 授权成功仅隐藏营地ID字段，账号密码保持为空且可编辑，不自动填充 */
  stopQrTimer();
  $('#authWizardModal').hidden = true;
  syncPublishFlow();
  render();
  toast('授权查询成功');
}

/* 从角色浮层返回：按来源回到授权向导 / 扫码授权弹窗 */
function returnFromRolePicker() {
  const ctx = roleCtx;
  roleCtx = '';
  if (ctx === 'aid') {
    openAidModal();
    toast(wayNeedsScan(state.values.publishWay) ? '请重新扫码授权' : '请修改营地ID后重新授权');
    return;
  }
  if (ctx === 'scan') {
    openAuthWizard();
    toast('请重新扫码授权');
    return;
  }
  if (ctx === 'auth') {
    openAuthWizard();
    const input = $('#authCampId');
    if (input) { input.focus(); input.select(); }
    toast('请修改营地ID后重新授权查询');
  }
}

function renderAuthWays() {
  const box = $('#authWays');
  if (!box) return;
  box.innerHTML = formPublishWays().map(function (w) {
    const on = w === authWizWay;
    const desc = publishWayDesc(w);
    return '<button type="button" class="tab" role="radio" aria-checked="' + on + '" data-auth-way="' + esc(w) + '">' +
      '<span class="tab-title">' + esc(w) + '</span>' +
      (desc ? '<span class="tab-desc">' + esc(desc) + '</span>' : '') +
      '</button>';
  }).join('');
}

/* 营地ID教程弹窗：图文 / 视频切换 */
function setCampGuideTab(tab) {
  $$('[data-guide-tab]').forEach(function (b) {
    const on = b.getAttribute('data-guide-tab') === tab;
    b.classList.toggle('is-on', on);
    b.setAttribute('aria-selected', on ? 'true' : 'false');
  });
  const pic = $('#guidePic');
  const vid = $('#guideVideo');
  if (pic) pic.hidden = tab !== 'pic';
  if (vid) vid.hidden = tab !== 'video';
}

/* 主按钮可用态：已选方式且必填项齐全 */
function updateAuthOkState() {
  const btn = $('#authOk');
  if (!btn) return;
  const camp = $('#authCampId');
  const needCamp = wayNeedsCamp(authWizWay);
  const ok = !!authWizWay && (!needCamp || String((camp && camp.value) || '').trim() !== '');
  btn.disabled = !ok;
}

function openAuthWizard() {
  /* 默认选中表单当前发布方式（初次进入即后台配置的第一个） */
  const list = formPublishWays();
  authWizWay = list.indexOf(state.values.publishWay) > -1 ? state.values.publishWay : (list[0] || '');
  renderAuthWays();
  const camp = $('#authCampId');
  if (camp) camp.value = state.values.campUserId || '';
  const campField = $('#authCampField');
  if (campField) campField.hidden = !wayNeedsCamp(authWizWay);
  updateAuthOkState();
  syncAuthPanels();
  $('#authWizardModal').hidden = false;
}

/* 授权向导内选择发布方式：普通发布免授权，直接进入表单 */
function pickAuthWay(way) {
  if (!way) return;
  authWizWay = way;
  if (way === '普通发布') {
    stopQrTimer();
    $('#authWizardModal').hidden = true;
    state.values.publishWay = way;
    state.confirmedRole = null;
    delete state.errors.publishWay;
    syncPublishFlow();
    render();
    return;
  }
  renderAuthWays();
  const campField = $('#authCampField');
  if (campField) campField.hidden = !wayNeedsCamp(way);
  updateAuthOkState();
  syncAuthPanels();
}

/* 授权向导内授权查询失败：统一以 toast 提示（营地ID / 扫码等文案区分），不再内嵌弹窗 */
function showAuthQueryFail(mode) {
  const msg = mode === 'scan'
    ? '扫码授权失败：未识别到营地登录态，请重新扫码授权'
    : (mode === 'camp'
      ? '授权查询失败：该营地ID下未查询到角色，请检查营地ID后重试'
      : '授权查询失败：账号或密码错误，游戏登录异常，请检查后重试');
  toast(msg, true);
}

/* 同意授权：写回账号信息并记录估价，模拟授权成功 */
function confirmAuthWizard() {
  const btn = $('#authOk');
  if (btn && btn.disabled) return;
  const way = authWizWay;
  if (!way || way === '普通发布') return;
  const needCamp = wayNeedsCamp(way);
  const camp = String($('#authCampId').value || '').trim();
  if (needCamp && !camp) { toast('请填写营地ID', true); return; }
  /* 授权查询失败（原型模拟）：toast 提示失败原因，可在弹窗内修改后重试 */
  if (PUBLISH_FLOW.queryFail) {
    showAuthQueryFail(needCamp ? 'camp' : 'account');
    return;
  }
  if (needCamp) state.values.campUserId = camp;
  state.values.publishWay = way;
  state.confirmedRole = null;
  delete state.errors.publishWay;
  syncPublishFlow();
  /* 营地ID类方式：授权查询后先返回角色列表，选择角色后再完成授权与估价 */
  if (needCamp) {
    roleCtx = 'auth';
    state.roleIndex = 0;
    const lead = $('#roleLead');
    if (lead) lead.textContent = '授权查询成功，该营地ID下查询到以下角色，请选择要发布的角色';
    renderRoleList();
    $('#authWizardModal').hidden = true;
    $('#roleModal').hidden = false;
    return;
  }
  state.auth = { done: true, way: way, estimate: ESTIMATE_VALUE };
  $('#authWizardModal').hidden = true;
  render();
  toast('授权查询成功');
}

/* 授权查询后选定角色：完成授权与估价 */
function finishAuthWithRole() {
  state.auth = { done: true, way: authWizWay, estimate: typeof ESTIMATE_VALUE !== 'undefined' ? ESTIMATE_VALUE : 0 };
  delete state.errors.publishWay;
  syncPublishFlow();
  render();
  toast('授权查询成功');
}

/* 切换发布方式：清理与旧方式相关的填写内容（截图、营地ID、授权与估价） */
function resetWayRelatedValues() {
  state.media = [];
  delete state.values.campUserId;
  delete state.errors.media;
  state.auth = { done: false, way: '', estimate: 0 };
}

/* 刚授权后切换发布方式：清空授权结果并重新走授权向导 */
function resetAuthState() {
  resetWayRelatedValues();
  state.values.publishWay = '';
  delete state.errors.publishWay;
  state.confirmedRole = null;
  if (typeof PUBLISH_FLOW !== 'undefined') PUBLISH_FLOW.mode = 'direct';
  syncPublishFlow();
}

function toggleSection(card) {
  if (!card) return;
  const collapsed = card.classList.toggle('is-collapsed');
  const btn = card.querySelector('.section-fold');
  if (btn) {
    btn.setAttribute('aria-expanded', collapsed ? 'false' : 'true');
    btn.setAttribute('aria-label', (collapsed ? '展开' : '收起') + (btn.getAttribute('aria-label') || '').replace(/^(展开|收起)/, ''));
  }
  syncAnchorActive();
}

function expandSection(card) {
  if (!card || !card.classList.contains('is-collapsed')) return;
  card.classList.remove('is-collapsed');
  const btn = card.querySelector('.section-fold');
  if (btn) {
    btn.setAttribute('aria-expanded', 'true');
    const nameEl = card.querySelector('.section-title h2');
    btn.setAttribute('aria-label', '收起' + (nameEl ? nameEl.textContent : '分区'));
  }
}

function completedCount() {
  let n = 0;
  if (mediaDone()) n++;
  requiredFields().forEach(function (f) { if (isFilled(f)) n++; });
  if (state.values.agreement) n++;
  return n;
}

function requiredCount() {
  return requiredFields().length + 2;
}

function errorText(f) {
  if (f.type === 'tabs' || f.type === 'multi' || f.type === 'select') return '请选择' + f.label;
  return '请填写' + f.label;
}

function resolvedTradeTime() {
  if (state.values.tradeTime === '自定义') {
    const s = state.values.tradeStart;
    const e = state.values.tradeEnd;
    if (!s || !e) return '自定义时间待完善';
    return s + '-' + (e <= s ? '次日' : '') + e;
  }
  return state.values.tradeTime || '待选择';
}

/* 顶部游戏信息：区服与运营商以「/」拼接，后台可分别隐藏 */
function syncGameMeta() {
  const el = $('#gameMeta');
  if (!el) return;
  const parts = [];
  if (GAME.showRegion && GAME.region) parts.push(GAME.region);
  if (GAME.showOperator && GAME.operator) parts.push(GAME.operator);
  if (!parts.length) { el.hidden = true; el.innerHTML = ''; return; }
  el.hidden = false;
  el.innerHTML = '区服信息　<b>' + esc(parts.join(' / ')) + '</b>';
}

/* 自定义时间的简要展示，跨天标记「次日」 */
function tradeTimeBrief() {
  if (state.values.tradeTime !== '自定义') return '';
  const s = state.values.tradeStart;
  const e = state.values.tradeEnd;
  if (!s || !e) return '';
  return s + '-' + (e <= s ? '次日' : '') + e;
}

/* 自定义时间已设置后的展示条：独立于选项卡，避免文字被截断 */
function tradeTimeSummaryHtml() {
  if (state.values.tradeTime !== '自定义') return '';
  const s = state.values.tradeStart;
  const e = state.values.tradeEnd;
  if (!s || !e) return '';
  return '<div class="time-summary">' +
    '<span class="ts-label">已设置</span>' +
    '<b class="ts-value">' + esc(s) + ' - ' + (e <= s ? '次日 ' : '') + esc(e) + '</b>' +
    '<button type="button" class="ts-edit" data-act="time-edit" data-field="tradeTime">修改</button>' +
  '</div>';
}

function timePopHtml() {
  return '<div class="sub-pop-head">' +
      '<b>自定义交易时间</b>' +
      '<span class="sub-pop-label">支持跨天，如 22:00 至 02:00</span>' +
    '</div>' +
    '<div class="custom-time">' +
      '<input type="time" class="time-input" data-act="time-draft" data-part="start" value="' + esc(state.values.tradeStart || '10:00') + '" aria-label="开始时间" />' +
      '<span class="time-sep">至</span>' +
      '<input type="time" class="time-input" data-act="time-draft" data-part="end" value="' + esc(state.values.tradeEnd || '22:00') + '" aria-label="结束时间" />' +
    '</div>' +
    '<div class="sub-pop-foot">' +
      '<button type="button" class="sub-clear" data-act="time-cancel">取消</button>' +
      '<button type="button" class="btn primary sm" data-act="time-ok">确认</button>' +
    '</div>';
}

function eyeSvg(hidden) {
  if (hidden) {
    return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
      '<path d="M3 3l18 18"/><path d="M10.6 6.2A9.7 9.7 0 0 1 12 6c5 0 9 6 9 6a17 17 0 0 1-2.2 2.9"/>' +
      '<path d="M6.1 8.3A16.6 16.6 0 0 0 3 12s4 6 9 6a9.4 9.4 0 0 0 3.7-.8"/>' +
      '<path d="M9.9 9.9a3 3 0 0 0 4.2 4.2"/></svg>';
  }
  return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M3 12s4-6 9-6 9 6 9 6-4 6-9 6-9-6-9-6z"/><circle cx="12" cy="12" r="3"/></svg>';
}

/* ---------------- 日期选择字段（如「月卡到期时间」） ---------------- */

function pad2(n) { return (n < 10 ? '0' : '') + n; }
function dateText(d) { return d.getFullYear() + '-' + pad2(d.getMonth() + 1) + '-' + pad2(d.getDate()); }

/* 解析 YYYY-MM-DD（月 / 日允许 1-2 位），非法日期（如 2027-02-30）返回 null */
function parseDateText(s) {
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(String(s == null ? '' : s).trim());
  if (!m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]);
  const d = Number(m[3]);
  const dt = new Date(y, mo - 1, d);
  if (dt.getFullYear() !== y || dt.getMonth() !== mo - 1 || dt.getDate() !== d) return null;
  return dt;
}

function dateCheckText(v) {
  const s = String(v == null ? '' : v).trim();
  if (!s) return '';
  if (!parseDateText(s)) return '请输入正确的日期，如 2027-01-31';
  return '';
}

/* 日历图标：与截图一致的「日历 + 当日日期数字」样式 */
function calendarSvg() {
  const day = new Date().getDate();
  return '<svg viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<rect x="3" y="4.5" width="18" height="17" rx="3"/>' +
    '<path d="M8 2.6v3.6M16 2.6v3.6M3 9.4h18"/>' +
    '<text x="12" y="18" text-anchor="middle" font-size="7" font-weight="700" fill="currentColor" stroke="none">' + day + '</text>' +
  '</svg>';
}

function datePopHtml() {
  const pop = state.pop;
  const y = pop.viewY;
  const m = pop.viewM;
  const firstDow = new Date(y, m, 1).getDay();
  const days = new Date(y, m + 1, 0).getDate();
  const cur = parseDateText(state.values[pop.fieldId]);
  const curText = cur ? dateText(cur) : '';
  const todayText = dateText(new Date());
  const rows = Math.ceil((firstDow + days) / 7);
  let cells = '';
  for (let i = 0; i < rows * 7; i++) {
    const d = new Date(y, m, i - firstDow + 1);
    const text = dateText(d);
    const cls = 'dp-day' + (d.getMonth() !== m ? ' is-outside' : '') +
      (text === todayText ? ' is-today' : '') + (text === curText ? ' is-sel' : '');
    cells += '<button type="button" class="' + cls + '" data-act="date-pick" data-field="' + pop.fieldId + '" data-date="' + text + '">' + d.getDate() + '</button>';
  }
  const week = ['日', '一', '二', '三', '四', '五', '六'].map(function (w) { return '<span>' + w + '</span>'; }).join('');
  return '<div class="dp-head">' +
      '<button type="button" class="dp-nav" data-act="date-prev" aria-label="上个月">&#8249;</button>' +
      '<b>' + y + '年' + (m + 1) + '月</b>' +
      '<button type="button" class="dp-nav" data-act="date-next" aria-label="下个月">&#8250;</button>' +
    '</div>' +
    '<div class="dp-week">' + week + '</div>' +
    '<div class="dp-grid">' + cells + '</div>' +
    '<div class="dp-foot">' +
      '<button type="button" class="dp-link is-brand" data-act="date-today">选择今天</button>' +
      '<button type="button" class="dp-link" data-act="date-clear">清空</button>' +
    '</div>';
}

function openDatePop(fieldId, anchorEl) {
  const f = findField(fieldId);
  if (!f) return;
  const cur = parseDateText(state.values[fieldId]);
  const base = cur || new Date();
  state.pop = { fieldId: fieldId, mode: 'date', anchor: anchorEl, viewY: base.getFullYear(), viewM: base.getMonth() };
  const pop = $('#subPop');
  pop.classList.add('is-date');
  pop.innerHTML = datePopHtml();
  pop.hidden = false;
  positionSubPop(anchorEl, pop);
}

function refreshDatePop() {
  if (!state.pop || state.pop.mode !== 'date') return;
  const pop = $('#subPop');
  pop.innerHTML = datePopHtml();
  positionSubPop(state.pop.anchor, pop);
}

/* 选中 / 清空日期后写回字段并收起浮层；沿用时间设置后的处理方式重新渲染 */
function applyDateValue(fieldId, text) {
  state.values[fieldId] = text;
  delete state.errors[fieldId];
  closeSubPop();
  render();
  const f = findField(fieldId);
  toast(f.label + (text ? '已设置为 ' + text : '已清空'));
}

/* ---------------- 渲染 ---------------- */

function render() {
  const root = $('#formRoot');
  closeSubPop();
  pruneHiddenValues();
  if (state.scheme === 'A') {
    root.innerHTML = renderLayoutA();
  } else if (state.scheme === 'C') {
    root.innerHTML = renderLayoutC();
  } else if (state.scheme === 'D') {
    root.innerHTML = renderLayoutD();
  } else {
    root.innerHTML = renderLayoutB();
  }
  updateChrome();
  initTabsWraps();
  syncPickedCountsAll();
  syncAnchorHeight();
  bindScrollSpy();
  syncActionBarDock();
}

/* ---------- 上传截图（发布方式下方） ---------- */

/* 示例截图（内联 SVG 占位，示意需拍摄的游戏页面） */
function sampleShotDataUri(label, accent) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="192" height="116" viewBox="0 0 192 116">' +
    '<rect width="192" height="116" fill="#161b24"/>' +
    '<rect x="0" y="0" width="192" height="18" fill="#222a36"/>' +
    '<rect x="8" y="6" width="42" height="6" rx="3" fill="' + accent + '"/>' +
    '<rect x="58" y="6" width="26" height="6" rx="3" fill="#3a4557"/>' +
    '<rect x="10" y="26" width="52" height="34" rx="4" fill="#2a3342"/>' +
    '<rect x="68" y="26" width="52" height="34" rx="4" fill="#2a3342"/>' +
    '<rect x="126" y="26" width="56" height="34" rx="4" fill="' + accent + '" opacity=".3"/>' +
    '<rect x="10" y="66" width="80" height="6" rx="3" fill="#3a4557"/>' +
    '<rect x="10" y="78" width="56" height="6" rx="3" fill="#3a4557"/>' +
    '<text x="10" y="104" font-size="11" fill="#9aa6b8" font-family="sans-serif">' + label + '</text>' +
    '</svg>';
  return 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg);
}

function mediaSamplesHtml() {
  const list = [
    { label: '特勤处', accent: '#ff4d2a' },
    { label: '总资产', accent: '#1664ff' },
    { label: '仓库', accent: '#14a06b' },
    { label: '干员与皮肤', accent: '#8a5cff' }
  ];
  return '<div class="media-samples">' +
    '<p class="ms-title">' + esc(typeof MEDIA_SAMPLE_HINT === 'undefined' ? '示例参考：请按以下示例拍摄，保证画面清晰、信息完整' : MEDIA_SAMPLE_HINT) + '</p>' +
    '<div class="ms-list">' +
      list.map(function (s) {
        return '<div class="media-sample" data-act="sample-view" data-label="' + s.label + '" title="示例：' + s.label + '">' +
          '<img src="' + sampleShotDataUri(s.label, s.accent) + '" alt="' + s.label + '截图示例" />' +
          '<span>' + s.label + '</span></div>';
      }).join('') +
    '</div>' +
  '</div>';
}

function mediaHtml() {
  const required = mediaRequired();
  const items = state.media.map(function (m) {
    return '<div class="media-item">' +
      '<img src="' + m.src + '" alt="' + esc(m.name) + '" />' +
      '<span class="media-label">' + esc(m.name) + '</span>' +
      '<button type="button" class="media-del" data-act="media-del" data-id="' + esc(m.id) + '" aria-label="删除截图">×</button>' +
    '</div>';
  }).join('');

  const hint = typeof MEDIA_FORMAT_HINT === 'undefined' ? '支持 JPG、JPEG、PNG，单张不超过 10M，最多 100 张' : MEDIA_FORMAT_HINT;

  const selfBody =
    '<div class="media-grid">' + items +
      '<button type="button" class="media-add" data-act="media-add">' +
        '<span class="plus">+</span><span>上传截图</span></button>' +
    '</div>';

  const mediaErr = state.errors.media;
  const errHtml = required
    ? '<div class="media-error field-error' + (mediaErr ? ' show' : '') + '">' + esc(mediaErr || '请至少上传 1 张商品截图') + '</div>'
    : '';

  return '<div class="media-row" id="field-media">' +
    '<div class="field-row">' +
      '<div class="field-label">' + (required ? '<span class="req">*</span>' : '') + '上传截图</div>' +
      '<div class="field-ctrl">' +
        selfBody +
        '<div class="field-hint">' + hint + '</div>' +
        mediaSamplesHtml() + errHtml +
      '</div>' +
    '</div>' +
  '</div>';
}

/* ---------- 选项卡 ---------- */

function subConf(fieldId, parent) {
  const map = SUB_OPTIONS[fieldId];
  return (map && map[parent]) || null;
}

function subValueText(fieldId, parent) {
  const conf = subConf(fieldId, parent);
  if (!conf) return '';
  const store = state.values.subs[fieldId] || {};
  const cur = store[parent];
  if (conf.type === 'multi') return Array.isArray(cur) ? cur.join('、') : '';
  return cur || '';
}

function subErrorHtml(f) {
  let msg = '';
  Object.keys(state.errors).some(function (k) {
    if (k.indexOf('sub:' + f.id + ':') !== 0) return false;
    msg = state.errors[k];
    return true;
  });
  return msg ? '<div class="field-error show sub-error">' + esc(msg) + '</div>' : '';
}

function subExtrasHtml(f) {
  let html = subErrorHtml(f);
  /* 资金转移到选银行卡但未绑定提现账户：选项下方行内提醒 + 快捷绑定入口 */
  if (f.id === 'fundTransfer' && state.values.fundTransfer === '银行卡' && !state.bankBound) {
    html += '<div class="bank-tip" role="alert">' +
      '<span class="bank-tip-ic" aria-hidden="true">!</span>' +
      '<span class="bank-tip-text">您未设置提现账户，请先绑定银行卡</span>' +
      '<button type="button" class="bank-tip-link" data-act="bind-bank">去绑定银行卡</button>' +
    '</div>';
  }
  return html;
}

function subPopHtml(f, parent, conf) {
  const single = conf.type !== 'multi';
  const store = state.values.subs[f.id] || {};
  const cur = store[parent];
  const curArr = single ? [String(cur == null ? '' : cur)] : (Array.isArray(cur) ? cur : []);

  const btns = conf.options.map(function (o) {
    const on = curArr.indexOf(o) > -1;
    return '<button type="button" class="tab" role="' + (single ? 'radio' : 'checkbox') + '" ' +
      'aria-checked="' + on + '" data-act="sub" data-field="' + f.id + '" data-parent="' + esc(parent) + '" ' +
      'data-sub-type="' + (single ? 'single' : 'multi') + '" data-value="' + esc(o) + '">' + esc(o) + '</button>';
  }).join('');

  return '<div class="sub-pop-head">' +
      '<b>' + esc(conf.label) + '</b>' +
      '<span class="sub-pop-type">' + (single ? '单选' : '多选') + (conf.required ? ' · 必选' : '') + '</span>' +
    '</div>' +
    '<div class="tabs sub-pop-tabs" role="' + (single ? 'radiogroup' : 'group') + '" aria-label="' + esc(conf.label) + '">' + btns + '</div>' +
    '<div class="sub-pop-foot">' +
      '<button type="button" class="sub-clear" data-act="sub-clear" data-field="' + f.id + '" data-parent="' + esc(parent) + '">取消</button>' +
      '<button type="button" class="btn primary sm" data-act="sub-ok">确定</button>' +
    '</div>';
}

function openSubPop(fieldId, parent, anchorEl) {
  const f = findField(fieldId);
  const conf = subConf(fieldId, parent);
  if (!f || !conf) return;
  state.pop = { fieldId: fieldId, parent: parent, anchor: anchorEl };
  const pop = $('#subPop');
  pop.innerHTML = subPopHtml(f, parent, conf);
  pop.hidden = false;
  positionSubPop(anchorEl, pop);
}

function positionSubPop(anchorEl, pop) {
  if (!anchorEl || !document.body.contains(anchorEl)) { closeSubPop(); return; }
  const r = anchorEl.getBoundingClientRect();
  pop.style.top = '0px';
  pop.style.left = '0px';
  const pr = pop.getBoundingClientRect();
  const gap = 8;
  const margin = 12;
  const below = window.innerHeight - r.bottom;
  const above = r.top;
  const up = below < pr.height + gap + margin && above > below;
  let top = up ? r.top - pr.height - gap : r.bottom + gap;
  top = Math.max(margin, Math.min(top, window.innerHeight - pr.height - margin));
  const left = Math.max(margin, Math.min(r.left, window.innerWidth - pr.width - margin));
  pop.style.top = top + 'px';
  pop.style.left = left + 'px';
  pop.classList.toggle('is-up', up);
}

function closeSubPop() {
  const pop = $('#subPop');
  if (pop) { pop.hidden = true; pop.innerHTML = ''; pop.classList.remove('is-date'); }
  state.pop = null;
}

function closeNoticeDetail() {
  const panel = $('#noticeDetail');
  if (!panel || panel.hidden) return;
  panel.hidden = true;
  const btn = $('#noticeDetailBtn');
  if (btn) {
    btn.setAttribute('aria-expanded', 'false');
    btn.textContent = '详情';
  }
}

function refreshSubPop() {
  if (!state.pop) return;
  if (state.pop.mode === 'date') { refreshDatePop(); return; }
  const f = findField(state.pop.fieldId);
  const conf = subConf(state.pop.fieldId, state.pop.parent);
  if (!f || !conf) { closeSubPop(); return; }
  const pop = $('#subPop');
  pop.innerHTML = subPopHtml(f, state.pop.parent, conf);
  positionSubPop(state.pop.anchor, pop);
}

function refreshSubExtras(id) {
  const f = findField(id);
  if (!f) return;
  $$('[data-sub-extras="' + id + '"]').forEach(function (box) {
    box.innerHTML = subExtrasHtml(f);
  });
  const wrap = $('#field-' + id);
  if (wrap) {
    const hasSubErr = Object.keys(state.errors).some(function (k) {
      return k.indexOf('sub:' + id + ':') === 0;
    });
    wrap.classList.toggle('has-sub-error', hasSubErr);
  }
}

function tabsHtml(f) {
  const multi = f.type === 'multi';
  const val = state.values[f.id];
  const selected = multi ? (Array.isArray(val) ? val : []) : [String(val == null ? '' : val)];
  const subMap = SUB_OPTIONS[f.id] || {};
  /* 已授权后发布方式锁定：选项卡禁用，另提供「切换发布方式」入口 */
  const lockWay = f.id === 'publishWay' && authLocked();
  /* 发布方式取后台配置顺序（同一运营商最多 2 个，允许跳过营地发布时补普通发布） */
  const options = f.id === 'publishWay' ? formPublishWays() : f.options;
  const inner = '<div class="tabs" role="' + (multi ? 'group' : 'radiogroup') + '" aria-label="' + esc(f.label) + '">' +
    options.map(function (opt) {
      const picked = selected.indexOf(opt) > -1;
      const subText = picked ? subValueText(f.id, opt) : '';
      const on = picked && (!subMap[opt] || !!subText);
      return '<button type="button" class="tab' + (lockWay ? ' is-disabled' : '') + '" role="' + (multi ? 'checkbox' : 'radio') + '" ' +
        'aria-checked="' + on + '" data-act="' + (multi ? 'multi' : 'pick') + '" ' +
        'data-field="' + f.id + '" data-value="' + esc(opt) + '"' +
        (lockWay ? ' disabled aria-disabled="true"' : '') +
        (subText ? ' data-tip="已选：' + esc(subText) + '"' : '') + '>' +
        '<span class="tab-label">' + esc(opt) + '</span>' +
        (subMap[opt] ? '<span class="tab-caret" aria-hidden="true"></span>' : '') +
      '</button>';
    }).join('') +
  '</div>' +
  '<div class="sub-extras" data-sub-extras="' + f.id + '">' + subExtrasHtml(f) + '</div>';

  if (!multi) {
    return inner + (lockWay
      ? '<div class="way-switch-row"><button type="button" class="btn ghost sm" data-act="switch-way">切换发布方式</button></div>'
      : '');
  }

  return '<div class="tabs-wrap" data-tabs-wrap="' + f.id + '">' +
    '<input type="search" class="tabs-search" placeholder="搜索选项" data-act="search" data-field="' + f.id + '" hidden />' +
    inner +
    '<div class="tabs-empty" hidden>未找到匹配选项</div>' +
    '<div class="tabs-foot">' +
      '<button type="button" class="tabs-more" data-act="expand" data-field="' + f.id + '" hidden>展开全部</button>' +
    '</div>' +
  '</div>';
}

function syncPickedCount(id) {
  $$('[data-picked-for="' + id + '"]').forEach(function (el) {
    const v = state.values[id];
    const n = Array.isArray(v)
      ? v.filter(function (opt) { return !subConf(id, opt) || !!subValueText(id, opt); }).length
      : 0;
    el.textContent = n ? '已选(' + n + ')' : '';
  });
}

function syncPickedCountsAll() {
  $$('[data-picked-for]').forEach(function (el) {
    syncPickedCount(el.getAttribute('data-picked-for'));
  });
}

function initTabsWraps() {
  $$('.tabs-wrap').forEach(function (wrap) {
    const tabs = wrap.querySelector('.tabs');
    if (!tabs) return;
    const chip = tabs.querySelector('.tab');
    const chipH = chip ? chip.offsetHeight : 38;
    const limit = chipH * 3 + 16;
    const over = tabs.scrollHeight > limit + 2;
    wrap.setAttribute('data-over', over ? '1' : '0');
    wrap.classList.toggle('has-overflow', over);
    const search = wrap.querySelector('.tabs-search');
    if (search) search.hidden = !over;
    const more = wrap.querySelector('.tabs-more');
    if (more) { more.hidden = !over; more.textContent = '展开全部'; }
    const foot = wrap.querySelector('.tabs-foot');
    if (foot) foot.hidden = !over;
  });
}

function filterTabs(input) {
  const wrap = input.closest('.tabs-wrap');
  if (!wrap) return;
  const q = input.value.trim().toLowerCase();
  const id = wrap.getAttribute('data-tabs-wrap');
  const val = state.values[id];
  const picked = Array.isArray(val) ? val : [];
  let visible = 0;
  $$('.tabs .tab', wrap).forEach(function (btn) {
    const name = String(btn.getAttribute('data-value') || '').toLowerCase();
    const on = picked.indexOf(btn.getAttribute('data-value')) > -1;
    const hide = !!q && !on && name.indexOf(q) === -1;
    btn.classList.toggle('is-hidden', hide);
    if (!hide) visible++;
  });
  const empty = wrap.querySelector('.tabs-empty');
  if (empty) empty.hidden = !q || visible > 0;
}

/* 卖家说：自动拼接商品属性作为标题前缀，卖家留言合并为完整商品标题 */
function titlePartText(c) {
  const v = state.values[c.id];
  if (v == null || v === '') return '';
  if (Array.isArray(v)) {
    const vals = v.filter(function (x) { return x !== '无'; });
    if (!vals.length) return '';
    return c.label + ' ' + vals.length + '个 ' + vals.join(',');
  }
  return c.label + ' ' + v + (c.unit || '');
}

function autoTitleBase() {
  if (!state.titleConcat) return '';
  const parts = (typeof TITLE_FIELDS === 'undefined' ? [] : TITLE_FIELDS)
    .map(titlePartText)
    .filter(function (t) { return !!t; });
  return parts.length ? '【 ' + parts.join(' ') + '】' : '';
}

function finalTitle() {
  const msg = String(state.values.sellerTitle || '').trim();
  const base = autoTitleBase();
  if (msg && base) return base + ' ' + msg;
  return msg || base;
}

function controlHtml(f) {
  /* 授权完成后账号信息只读（保留值，需切换发布方式重新授权才能修改） */
  const authReadonly = state.auth.done && AUTH_ACCOUNT_FIELDS.indexOf(f.id) > -1 ? ' readonly' : '';
  if (f.type === 'tabs' || f.type === 'multi') {
    return tabsHtml(f) + (f.id === 'tradeTime' ? tradeTimeSummaryHtml() : '');
  }

  if (f.type === 'title') {
    const msg = String(state.values[f.id] || '');
    const max = f.maxlength || 200;
    return '<div class="title-field">' +
      '<div class="title-input-wrap">' +
        '<textarea rows="3" data-act="input" data-field="' + f.id + '" maxlength="' + max + '" ' +
          'placeholder="' + esc(f.placeholder || '') + '">' + esc(msg) + '</textarea>' +
        '<span class="title-count"><i id="titleCount">' + msg.length + '</i>/' + max + '</span>' +
      '</div>' +
      '<div class="title-preview"><span class="title-preview-label">标题预览</span><b id="titlePreview">' + esc(finalTitle() || '待填写') + '</b></div>' +
    '</div>';
  }

  if (f.type === 'select') {
    const cur = String(state.values[f.id] || '');
    return '<div class="control select-control">' +
      '<select class="select-input" data-act="select" data-field="' + f.id + '">' +
        (f.options || []).map(function (o) {
          return '<option value="' + esc(o) + '"' + (o === cur ? ' selected' : '') + '>' + esc(o) + '</option>';
        }).join('') +
      '</select>' +
    '</div>';
  }

  if (f.type === 'password') {
    return '<div class="password-wrap">' +
      '<input type="' + (state.showPwd ? 'text' : 'password') + '" data-act="input" data-field="' + f.id + '" ' +
        'placeholder="' + esc(f.placeholder || '') + '" value="' + esc(state.values[f.id] || '') + '"' + authReadonly +
        ' autocomplete="new-password" />' +
      '<button type="button" class="pwd-toggle" data-act="toggle-pwd" aria-label="' + (state.showPwd ? '隐藏密码' : '显示密码') + '">' +
        eyeSvg(!state.showPwd) +
      '</button>' +
    '</div>';
  }

  if (f.type === 'money') {
    return '<div class="control money">' +
      '<span class="currency">¥</span>' +
      '<input type="text" inputmode="decimal" data-act="input" data-field="' + f.id + '" ' +
        'placeholder="' + esc(f.placeholder || '') + '" value="' + esc(state.values[f.id] || '') + '" />' +
    '</div>';
  }

  /* 日期选择：输入框 + 右侧日历图标，点击图标展开月历浮层；也可直接输入 YYYY-MM-DD */
  if (f.type === 'date') {
    return '<div class="control date-control">' +
      '<input type="text" data-act="input" data-field="' + f.id + '" placeholder="' + esc(f.placeholder || '') + '" ' +
        'value="' + esc(state.values[f.id] || '') + '" autocomplete="off" />' +
      '<button type="button" class="date-trigger" data-act="date-open" data-field="' + f.id + '" aria-label="选择' + esc(f.label) + '" title="选择日期">' +
        calendarSvg() +
      '</button>' +
    '</div>';
  }

  const unit = f.unit ? '<span class="unit">' + esc(f.unit) + '</span>' : '';
  const numeric = f.type === 'number';
  return '<div class="control' + (f.unit ? ' has-unit' : '') + '">' +
    '<input type="text" ' + (numeric ? 'inputmode="decimal" ' : (f.type === 'tel' ? 'inputmode="tel" ' : '')) +
      'data-act="input" data-field="' + f.id + '" placeholder="' + esc(f.placeholder || '') + '" ' +
      'value="' + esc(state.values[f.id] || '') + '"' + authReadonly + ' />' + unit +
  '</div>';
}

function fieldHtml(f, badge) {
  const err = state.errors[f.id];
  const hasSubErr = Object.keys(state.errors).some(function (k) {
    return k.indexOf('sub:' + f.id + ':') === 0;
  });
  const tipLink = f.hint && state.fieldTips && f.hintLink
    ? ' <a class="field-hint-link" href="' + esc(f.hintLink.href) + '" target="_blank" rel="noopener">' + esc(f.hintLink.text) + '</a>'
    : '';
  /* 已授权字段用授权提示替换原提示，避免多条提示堆叠；价格字段下方追加平台估价参考 */
  const hint = (state.auth.done && AUTH_ACCOUNT_FIELDS.indexOf(f.id) > -1
    ? '<div class="field-hint">已授权，需修改账号信息请切换发布方式重新授权</div>'
    : (f.hint && state.fieldTips ? '<div class="field-hint">' + f.hint + tipLink + '</div>' : '')) +
    (f.id === 'price' ? priceEstimateHtml() : '');
  const badgeHtml = badge ? '<span class="type-badge">' + badge + '</span>' : '';
  return '<div class="field' + (err ? ' has-error' : '') + (hasSubErr ? ' has-sub-error' : '') + '" data-field="' + f.id + '" id="field-' + f.id + '">' +
    '<div class="field-row">' +
      '<div class="field-label">' +
        (f.required ? '<span class="req">*</span>' : '') + esc(f.label) + badgeHtml +
        (f.type === 'multi' ? '<span class="picked-count" data-picked-for="' + f.id + '"></span>' : '') +
      '</div>' +
      '<div class="field-ctrl">' + controlHtml(f) + hint +
        '<div class="field-error" data-error-for="' + f.id + '">' + esc(err || errorText(f)) + '</div>' +
      '</div>' +
    '</div>' +
  '</div>';
}

/* 价格下方展示平台估价参考：仅该游戏开启估价、已授权且当前方式需要授权时展示，不自动填价 */
function priceEstimateHtml() {
  if (!state.auth.done) return '';
  if (typeof ESTIMATE_ENABLED === 'undefined' || !ESTIMATE_ENABLED) return '';
  if (typeof AUTH_REQUIRED_WAYS === 'undefined' || AUTH_REQUIRED_WAYS.indexOf(state.values.publishWay) === -1) return '';
  const n = Number(typeof ESTIMATE_VALUE === 'undefined' ? 0 : ESTIMATE_VALUE) || 0;
  const money = String(n).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return '<div class="price-estimate">平台估价参考：¥' + money + '<span class="pe-note">（基于授权获取的账号信息估算，仅供参考）</span></div>';
}

function groupFieldsHtml(g, badge) {
  return visibleFields(g).filter(function (f) { return !f.advanced; })
    .map(function (f) {
      const html = fieldHtml(f, badge);
      /* 价格计算条紧跟「卖多少钱」输入框下方 */
      if (f.id === 'price') return html + '<div class="price-calc" id="priceCalc">' + priceCalcBody() + '</div>';
      return html;
    }).join('');
}

function advancedFieldsHtml(g) {
  return visibleFields(g).filter(function (f) { return f.advanced; })
    .map(function (f) { return fieldHtml(f); }).join('');
}

function moreHtml(g) {
  const hasRequired = visibleFields(g).some(function (f) { return f.advanced && f.required; });
  return '<div class="more-wrap">' +
    '<button type="button" class="more-toggle" data-act="toggle-more" aria-expanded="' + (state.moreOpen ? 'true' : 'false') + '">' +
      '<span class="more-title">更多信息</span>' +
      (hasRequired ? '<span class="more-req">含必填</span>' : '') +
      '<span class="more-caret" aria-hidden="true"></span>' +
    '</button>' +
    '<div class="more-body"' + (state.moreOpen ? '' : ' hidden') + '>' + advancedFieldsHtml(g) + '</div>' +
  '</div>';
}

/* ---------- 费用试算 ---------- */

const FEE_RATE = 0.05;

function priceNumbers() {
  const price = Number(state.values.price || 0);
  if (!isFinite(price) || price <= 0) return null;
  const fee = Math.max(1, Math.round(price * FEE_RATE * 100) / 100);
  const income = Math.max(0, Math.round((price - fee) * 100) / 100);
  return { price: price, fee: fee, income: income };
}

function priceCalcBody() {
  const n = priceNumbers();
  if (!n) return '<span class="calc-empty">填写售价后自动计算服务费与预计到手</span>';
  return '<span class="calc-item">服务费（' + Math.round(FEE_RATE * 100) + '%）<b>¥' + n.fee.toFixed(2) + '</b></span>' +
    '<span class="calc-item is-key">预计到手<b>¥' + n.income.toFixed(2) + '</b></span>';
}

/* 价格校验文案：非数字、非正数或超出后台配置的允许区间时返回提示语，合规返回空串 */
function priceCheckText(v) {
  const s = String(v == null ? '' : v).trim();
  if (s === '') return '';
  const n = Number(s);
  if (!isFinite(n) || n <= 0) return '请输入大于 0 的商品价格';
  const min = typeof PRICE_MIN === 'undefined' ? null : PRICE_MIN;
  const max = typeof PRICE_MAX === 'undefined' ? null : PRICE_MAX;
  if (min != null && n < min) return '价格不能低于 ¥' + min;
  if (max != null && n > max) return '价格不能高于 ¥' + String(max).replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  return '';
}

/* ---------- 方案 A ---------- */

function anchorListHtml() {
  return orderedGroups().map(function (g) {
    if (g.key === 'publish') {
      const filled = (isFilled(FIELDS.publishWay) ? 1 : 0) + (mediaDone() ? 1 : 0);
      return { key: g.key, name: g.name, count: filled + '/2', title: '发布方式与上传截图，已填写 ' + filled + ' 项 / 共 2 项' };
    }
    const fs = visibleFields(g);
    const filled = fs.filter(isFilled).length;
    return { key: g.key, name: g.name, count: filled + '/' + fs.length, title: '已填写 ' + filled + ' 项 / 共 ' + fs.length + ' 项' };
  }).map(function (a, i) {
    return '<button type="button" class="anchor-link' + (i === 0 ? ' is-active' : '') + '" data-act="scroll" data-target="' + a.key + '" title="' + esc(a.title) + '">' +
      '<i></i><span>' + a.name + '</span><span class="cnt">' + a.count + '</span></button>';
  }).join('');
}

function sectionsHtml() {
  return orderedGroups().map(function (g, i) {
    const fs = visibleFields(g);
    const filled = fs.filter(isFilled).length;
    const isPublish = g.key === 'publish';
    const cnt = isPublish
      ? ((isFilled(FIELDS.publishWay) ? 1 : 0) + (mediaDone() ? 1 : 0)) + '/2'
      : filled + '/' + fs.length;
    const body = isPublish
      ? groupFieldsHtml(g) + mediaHtml()
      : groupFieldsHtml(g) + (g.key === 'seller' ? moreHtml(g) : '');
    return '<section class="section-card" data-anchor="' + g.key + '" id="section-' + g.key + '">' +
      '<div class="section-head">' +
        '<div class="section-title">' +
          '<span class="idx">' + (i + 1) + '</span><h2>' + g.name + '</h2>' +
          '<span class="section-meta">' +
            '<span class="cnt" title="已填写 ' + cnt + ' 项">' + cnt + '</span>' +
            '<button type="button" class="section-fold" data-act="fold" aria-expanded="true" aria-label="收起' + g.name + '">' +
              '<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="6 9 12 15 18 9"></polyline></svg>' +
            '</button>' +
          '</span>' +
        '</div>' +
      '</div>' +
      '<div class="section-body">' + body + '</div>' +
    '</section>';
  }).join('');
}

function renderLayoutA() {
  const anchorHtml = anchorListHtml();

  return '<div class="layout-a">' +
    '<aside class="anchor-nav" aria-label="分区导航">' +
      '<div class="anchor-title">填写进度（已填 / 全部）</div>' + anchorHtml +
    '</aside>' +
    '<div class="form-main">' + sectionsHtml() + '</div>' +
  '</div>';
}

/* ---------- 方案 C：目录置于表单上方，水平展示 ---------- */

function renderLayoutC() {
  return '<div class="layout-c nav-' + state.navStyle + '">' +
    '<div class="anchor-h">' +
      '<span class="anchor-h-label">填写进度</span>' +
      '<nav class="anchor-nav is-horizontal" aria-label="分区导航">' + anchorListHtml() + '</nav>' +
    '</div>' +
    '<div class="form-main">' + sectionsHtml() + '</div>' +
  '</div>';
}

/* ---------- 方案 D：顶部目录 + 平铺 ---------- */

/* 平铺分组（方案 B / D 共用）：分区名 + 字段连续排列 */
function flatGroupsHtml() {
  return orderedGroups().map(function (g) {
    const body = g.key === 'publish'
      ? groupFieldsHtml(g) + mediaHtml()
      : groupFieldsHtml(g) + (g.key === 'seller' ? moreHtml(g) : '');
    return '<div class="flat-group-head" data-anchor="' + g.key + '" id="section-' + g.key + '">' +
        '<span class="bar"></span>' + g.name +
      '</div>' + body;
  }).join('');
}

function renderLayoutD() {
  return '<div class="layout-c layout-d nav-' + state.navStyle + '">' +
    '<div class="anchor-h">' +
      '<span class="anchor-h-label">填写进度</span>' +
      '<nav class="anchor-nav is-horizontal" aria-label="分区导航">' + anchorListHtml() + '</nav>' +
    '</div>' +
    '<div class="form-main"><div class="flat-card">' + flatGroupsHtml() + '</div></div>' +
  '</div>';
}

/* ---------- 方案 B ---------- */

function renderLayoutB() {
  return '<div class="layout-b">' +
    '<aside class="anchor-nav" aria-label="分区导航">' +
      '<div class="anchor-title">填写进度（已填 / 全部）</div>' + anchorListHtml() +
    '</aside>' +
    '<div class="form-main"><div class="flat-card">' + flatGroupsHtml() + '</div></div>' +
  '</div>';
}

/* ---------------- 交互更新 ---------------- */

function clearError(id) {
  if (!state.errors[id]) return;
  delete state.errors[id];
  const wrap = $('#field-' + id);
  if (wrap) wrap.classList.remove('has-error');
  refreshChrome();
}

function updateTabsDom(id) {
  const f = findField(id);
  if (!f) return;
  const val = state.values[id];
  const selected = f.type === 'multi' ? (Array.isArray(val) ? val : []) : [String(val == null ? '' : val)];
  $$('.tab[data-field="' + id + '"][data-act="pick"], .tab[data-field="' + id + '"][data-act="multi"]').forEach(function (btn) {
    const opt = btn.getAttribute('data-value');
    const picked = selected.indexOf(opt) > -1;
    const text = picked ? subValueText(id, opt) : '';
    const on = picked && (!subConf(id, opt) || !!text);
    btn.setAttribute('aria-checked', on ? 'true' : 'false');
    if (!subConf(id, opt)) return;

    if (text) btn.setAttribute('data-tip', '已选：' + text);
    else btn.removeAttribute('data-tip');
  });
  refreshSubExtras(id);
  syncPickedCount(id);
}

function refreshChrome() {
  updateChrome();
}

function updateChrome() {
  const price = state.values.price || '0';
  const agree = $('#agreeCheck');
  if (agree) agree.checked = !!state.values.agreement;
  const barAgree = $('#barAgree');
  if (barAgree) barAgree.classList.toggle('is-error', !!state.errors.agreement);

  const titleCount = $('#titleCount');
  if (titleCount) titleCount.textContent = String(state.values.sellerTitle || '').length;
  const titlePreview = $('#titlePreview');
  if (titlePreview) titlePreview.textContent = finalTitle() || '待填写';

  const barPrice = $('#barPrice');
  if (barPrice) barPrice.textContent = price || '--';

  const calc = priceNumbers();
  const barFee = $('#barFee');
  if (barFee) barFee.textContent = calc ? '服务费 ¥' + calc.fee.toFixed(2) : '服务费 ¥0.00';
  const barIncome = $('#barIncome');
  if (barIncome) barIncome.textContent = calc ? '预计到手 ¥' + calc.income.toFixed(2) : '预计到手 ¥0.00';
  const priceCalc = $('#priceCalc');
  if (priceCalc) priceCalc.innerHTML = priceCalcBody();
}

/* ---------------- 校验 ---------------- */

function validate() {
  const errs = {};
  if (!mediaDone()) errs.media = '请至少上传 1 张商品截图';

  requiredFields().forEach(function (f) {
    if (!isFilled(f)) errs[f.id] = errorText(f);
  });

  /* 子选项必选校验 */
  allFields().forEach(function (f) {
    const map = SUB_OPTIONS[f.id];
    if (!map) return;
    const val = state.values[f.id];
    const selected = f.type === 'multi' ? (Array.isArray(val) ? val : []) : (val ? [String(val)] : []);
    const store = state.values.subs[f.id] || {};
    selected.forEach(function (opt) {
      const conf = map[opt];
      if (!conf || !conf.required) return;
      const cur = store[opt];
      const empty = conf.type === 'multi'
        ? !(Array.isArray(cur) && cur.length)
        : !String(cur == null ? '' : cur).trim();
      if (empty) errs['sub:' + f.id + ':' + opt] = '请选择' + conf.label;
    });
  });

  const priceErr = priceCheckText(state.values.price);
  if (priceErr) errs.price = priceErr;

  const phone = String(state.values.phone || '').trim();
  if (phone && !/^1\d{10}$/.test(phone)) errs.phone = '请输入正确的 11 位手机号';

  /* 日期字段：非空时校验日期格式（如 2027-02-30 这类不存在的日期同样拦截） */
  allFields().forEach(function (f) {
    if (f.type !== 'date') return;
    const dErr = dateCheckText(state.values[f.id]);
    if (dErr) errs[f.id] = dErr;
  });

  if (state.values.tradeTime === '自定义') {
    const s = state.values.tradeStart;
    const e = state.values.tradeEnd;
    if (!s || !e) errs.tradeTime = '请设置自定义交易时间的开始与结束';
    else if (s === e) errs.tradeTime = '开始与结束时间不能相同';
  }

  if (!state.values.agreement) errs.agreement = '请先阅读并同意《卖家出售协议》';

  state.errors = errs;
  render();

  if (errs.agreement) {
    const barAgree = $('#barAgree');
    if (barAgree) {
      barAgree.classList.remove('is-shake');
      void barAgree.offsetWidth;
      barAgree.classList.add('is-shake');
    }
  }

  const count = Object.keys(errs).length;
  if (count) {
    if (errs.agreement && count === 1) toast('请先勾选同意《卖家出售协议》', true);
    else toast('还有 ' + count + ' 项未完成，请检查标红字段', true);
    setTimeout(function () {
      let first = document.querySelector('.field.has-error, .field.has-sub-error, .media-error.show');
      if (!first) return;
      /* 错误字段在收起的分区内 → 先展开分区 */
      const card = first.closest('.section-card');
      if (card) expandSection(card);
      /* 错误字段在「更多信息」内 → 展开更多信息后重新定位 */
      const more = first.closest('.more-wrap');
      if (more && !state.moreOpen) {
        state.moreOpen = true;
        render();
        first = document.querySelector('.field.has-error, .field.has-sub-error, .media-error.show');
      }
      if (first) first.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }, 60);
    return false;
  }
  return true;
}

/* ---------------- 提交与发布后流程 ---------------- */

/* 发布方式 → 验号/提交流程（后台可配置）：direct 直接提交、campId 营地ID查询、xiaosuan 扫码/授权验号 */
const PUBLISH_WAY_FLOW = {
  '普通发布': 'direct',
  '新快捷发布': 'xiaosuan',
  '营地ID发布': 'campId',
  '营地扫码发布': 'xiaosuan',
  '营地ID+小算渠道': 'campId',
  '营地扫码+小算渠道': 'xiaosuan',
  'WeGame扫码发布': 'xiaosuan'
};

/* 表单内选择的发布方式决定后续流程与营地ID字段是否展示 */
function syncPublishFlow() {
  const way = state.values.publishWay;
  if (way && PUBLISH_WAY_FLOW[way] && typeof PUBLISH_FLOW !== 'undefined') {
    PUBLISH_FLOW.mode = PUBLISH_WAY_FLOW[way];
  }
}

function submit() {
  if (!validate()) return;
  if (state.listingDone) {
    state.currentListingId = null;
    state.listingDone = false;
  }
  if (typeof PUBLISH_FLOW !== 'undefined' && PUBLISH_FLOW.mode === 'campId') {
    /* 前置授权时已在授权查询环节选定角色，提交时不再重复查询 */
    if (authLocked() && state.confirmedRole) { finishSubmit('campId'); return; }
    queryCampRole();
    return;
  }
  if (typeof PUBLISH_FLOW !== 'undefined' && PUBLISH_FLOW.mode === 'xiaosuan') {
    openAidModal();
    return;
  }
  finishSubmit('direct');
}

/* 营地ID查询：成功与失败均以浮层反馈 */
function queryCampRole() {
  const id = String(state.values.campUserId || '').trim();
  if (PUBLISH_FLOW.queryFail || !id) {
    showQueryFail(id);
    return;
  }
  roleCtx = 'submit';
  const lead = $('#roleLead');
  if (lead) lead.textContent = '该营地ID下查询到以下角色，请选择要发布的角色';
  state.roleIndex = 0;
  renderRoleList();
  $('#roleModal').hidden = false;
}

function showQueryFail(id) {
  const el = $('#queryFailId');
  if (el) el.textContent = id || '—';
  $('#queryFailModal').hidden = false;
}

function focusCampId() {
  const f = $('#field-campUserId');
  if (!f) return;
  const card = f.closest('.section-card');
  if (card) expandSection(card);
  f.scrollIntoView({ behavior: 'smooth', block: 'center' });
  const input = f.querySelector('input');
  if (input) { input.focus(); input.select(); }
}

function renderRoleList() {
  const list = $('#roleList');
  if (!list) return;
  list.innerHTML = CAMP_ROLES.map(function (r, i) {
    const on = i === state.roleIndex;
    return '<button type="button" class="role-item' + (on ? ' is-on' : '') + '" data-act="role-pick" data-role="' + i + '" role="radio" aria-checked="' + on + '">' +
      '<span class="role-main">' +
        '<b>' + esc(r.name) + '</b>' +
        '<span>' + esc(r.server) + '　|　' + esc(r.level) + '　|　' + esc(r.lv) + '</span>' +
      '</span>' +
      '<span class="role-radio" aria-hidden="true"></span>' +
    '</button>';
  }).join('');
}

function openAidModal() {
  const way = state.values.publishWay;
  const title = $('#aidTitle');
  const lead = $('#aidLead');
  if (way === 'WeGame扫码发布') {
    if (title) title.textContent = 'WeGame 扫码授权验号';
    if (lead) lead.textContent = '发布前需使用 WeGame 扫码登录所售账号，平台自动完成截图与商品属性识别，结果回填到表单隐藏字段。';
  } else if (way === '营地扫码发布' || way === '营地扫码+小算渠道') {
    if (title) title.textContent = '扫码登录验号';
    if (lead) lead.textContent = '发布前需使用手机扫码登录所售账号，平台自动完成截图与商品属性识别，结果回填到表单隐藏字段。';
  } else if (way === '新快捷发布' || way === '营地ID+小算渠道') {
    if (title) title.textContent = '新快捷发布 · 授权验号';
    if (lead) lead.textContent = '新快捷发布需授权平台使用表单内填写的账号密码登录游戏，自动完成截图与商品属性识别，结果回填到表单隐藏字段。';
  } else {
    if (title) title.textContent = '授权小算完成验号';
    if (lead) lead.textContent = '发布前需授权小算（合作方）使用表单内填写的账号密码登录游戏，自动完成截图与商品属性识别，结果回填到表单隐藏字段。';
  }
  /* 扫码类方式：展示二维码面板，隐藏账号说明与「同意授权」 */
  const scan = wayNeedsScan(way);
  const scanPanel = $('#aidScanPanel');
  if (scanPanel) scanPanel.hidden = !scan;
  const aidList = document.querySelector('#aidModal .aid-list');
  if (aidList) aidList.hidden = scan;
  const aidOk = $('#aidOk');
  if (aidOk) aidOk.hidden = scan;
  if (scan) startQrTimer('aid'); else stopQrTimer();
  $('#aidModal').hidden = false;
}

/* 暂不授权：商品进入「待审核列表」，返回首页并提示 */
function skipAid() {
  stopQrTimer();
  $('#aidModal').hidden = true;
  setListingStatus('pending');
  goPage('home');
  toast('发布成功，商品已在待审核列表，随时可前往授权');
}

/* 待审核列表（原型演示）：列表内支持授权 */
function openPending() {
  const title = $('#pendTitle');
  if (title) title.textContent = finalTitle();
  const price = $('#pendPrice');
  if (price) price.textContent = '¥ ' + (state.values.price || 0);
  $('#pendingModal').hidden = false;
}

/* 授权失败：商品移入「审核失败列表」，展示重新授权入口 */
function showAuditFail() {
  const title = $('#failItemTitle');
  if (title) title.textContent = finalTitle();
  const price = $('#failItemPrice');
  if (price) price.textContent = '¥ ' + (state.values.price || 0);
  $('#failModal').hidden = false;
}

/* 绑定银行卡（提现账户）：原型内轻量流程 */
function openBindBank() {
  $('#bindBankName').value = '';
  $('#bindBankCard').value = '';
  const err = $('#bindBankError');
  err.hidden = true;
  err.textContent = '';
  $('#bindBankModal').hidden = false;
  setTimeout(function () { $('#bindBankName').focus(); }, 30);
}

function confirmBindBank() {
  const name = $('#bindBankName').value.trim();
  const card = $('#bindBankCard').value.replace(/\s+/g, '');
  const err = $('#bindBankError');
  let msg = '';
  if (!name) msg = '请填写持卡人姓名';
  else if (!/^\d{12,19}$/.test(card)) msg = '请输入正确的银行卡号';
  if (msg) {
    err.textContent = msg;
    err.hidden = false;
    return;
  }
  state.bankBound = true;
  $('#bindBankModal').hidden = true;
  render();
  toast('银行卡绑定成功');
}

function openReAuth() {
  $('#failModal').hidden = true;
  $('#reAuthAccount').value = state.values.gameAccount || '';
  $('#reAuthPassword').value = state.values.gamePassword || '';
  $('#reAuthPassword').type = 'password';
  $('#reAuthEye').innerHTML = eyeSvg(true);
  const needCamp = PUBLISH_FLOW.mode === 'campId';
  $('#reAuthCampField').hidden = !needCamp;
  $('#reAuthCamp').value = needCamp ? (state.values.campUserId || '') : '';
  const err = $('#reAuthError');
  err.hidden = true;
  err.textContent = '';
  $('#reAuthModal').hidden = false;
  setTimeout(function () { $('#reAuthAccount').focus(); }, 30);
}

function confirmReAuth() {
  const acc = $('#reAuthAccount').value.trim();
  const pwd = $('#reAuthPassword').value.trim();
  const needCamp = PUBLISH_FLOW.mode === 'campId';
  const camp = $('#reAuthCamp').value.trim();
  const err = $('#reAuthError');
  let msg = '';
  if (!acc) msg = '请填写游戏账号';
  else if (!pwd) msg = '请填写游戏密码';
  else if (needCamp && !camp) msg = '请填写营地ID';
  if (msg) {
    err.textContent = msg;
    err.hidden = false;
    return;
  }
  state.values.gameAccount = acc;
  state.values.gamePassword = pwd;
  if (needCamp) state.values.campUserId = camp;
  $('#reAuthModal').hidden = true;
  render();
  finishSubmit('reauth');
  toast('已更新账号信息并重新提交授权，商品回到审核中');
}

function finishSubmit(stage) {
  setListingStatus('reviewing');
  const role = state.confirmedRole;
  const copy = {
    campId: '角色信息已确认，商品已提交，审核通过后自动上架。',
    xiaosuan: '已授权小算验号，商品已提交，审核通过后自动上架。',
    reauth: '账号信息已更新，已重新提交验号并回到「审核中」，审核通过后自动上架。',
    direct: '商品已提交验号，验号通过后自动上架。'
  };
  const list = $('#successList');
  const rows = [];
  rows.push('<div><dt>商品标题</dt><dd>' + esc(finalTitle()) + '</dd></div>');
  if (role) {
    rows.push('<div><dt>发布角色</dt><dd>' + esc(role.name) + '（' + esc(role.server) + ' · ' + esc(role.lv) + '）</dd></div>');
  }
  rows.push('<div><dt>游戏信息</dt><dd>' + GAME.name +
    (GAME.showRegion ? ' · ' + esc(GAME.region) : '') +
    (GAME.showOperator ? ' · ' + esc(GAME.operator) : '') + '</dd></div>');
  rows.push('<div><dt>类目</dt><dd>' + GAME.category + '</dd></div>');
  rows.push('<div><dt>售价</dt><dd>¥ ' + esc(state.values.price) + '</dd></div>');
  rows.push('<div><dt>商品截图</dt><dd>' +
    (autoShot()
      ? '平台验号自动补充' + (state.media.length ? ' + 另传 ' + state.media.length + ' 张' : '')
      : state.media.length + ' 张') + '</dd></div>');
  rows.push('<div><dt>交易时间</dt><dd>' + esc(resolvedTradeTime()) + '</dd></div>');
  rows.push('<div><dt>联系手机</dt><dd>' + esc(state.values.phone) + '</dd></div>');
  rows.push('<div><dt>当前状态</dt><dd class="dd-accent">审核中</dd></div>');
  list.innerHTML = rows.join('');
  $('#successLead').textContent = copy[stage] || copy.direct;
  $('#successModal').hidden = false;
  if (state.page === 'manage') renderManage();
}

/* ---------------- 事件 ---------------- */

function stickyHeight() {
  const sticky = $('#stickyTop');
  return sticky ? sticky.offsetHeight : 112;
}

let spyBound = false;

function syncAnchorHeight() {
  const hNav = $('.anchor-h');
  if (hNav) {
    document.documentElement.style.setProperty('--anchor-h', hNav.offsetHeight + 'px');
  } else {
    document.documentElement.style.removeProperty('--anchor-h');
  }
}

function syncAnchorActive() {
  const links = $$('.anchor-link');
  const secs = $$('[data-anchor]');
  if (!links.length || !secs.length) return;
  // 判定线取吸顶区底部，滚动时以「已越过判定线的最后一个分区」为准
  const hNav = $('.anchor-h');
  const line = stickyHeight() + (hNav ? hNav.offsetHeight : 0) + 60;
  let key = secs[0].getAttribute('data-anchor');
  secs.forEach(function (s) {
    if (s.getBoundingClientRect().top <= line) key = s.getAttribute('data-anchor');
  });
  // 滚到页面底部时，末尾分区往往到不了判定线，直接选中最后一项
  if (window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 2) {
    key = secs[secs.length - 1].getAttribute('data-anchor');
  }
  links.forEach(function (l) {
    l.classList.toggle('is-active', l.getAttribute('data-target') === key);
  });
}

function bindScrollSpy() {
  if (!$$('.anchor-link').length) return;
  syncAnchorActive();
  if (spyBound) return;
  spyBound = true;
  let ticking = false;
  window.addEventListener('scroll', function () {
    if (ticking) return;
    ticking = true;
    requestAnimationFrame(function () {
      ticking = false;
      syncAnchorActive();
    });
  }, { passive: true });
  window.addEventListener('resize', function () {
    syncAnchorHeight();
    syncAnchorActive();
  });
  // 刷新时浏览器会恢复滚动位置，load 后再校准一次高亮
  window.addEventListener('load', syncAnchorActive);
}

/* 底部操作栏：表单末尾进入视口时取消吸底，落到表单底部并与页脚顺排 */
function syncActionBarDock() {
  const bar = $('#actionBar');
  const form = $('#viewForm');
  if (!bar || !form) return;
  let docked = false;
  if (state.page === 'form' && !bar.hidden) {
    docked = form.getBoundingClientRect().bottom <= window.innerHeight;
  }
  bar.classList.toggle('is-docked', docked);
  document.body.classList.toggle('is-bar-docked', docked);
}

function bindSticky() {
  const sticky = $('#stickyTop');
  if (!sticky) return;
  const syncH = function () {
    document.documentElement.style.setProperty('--sticky-h', sticky.offsetHeight + 'px');
  };
  syncH();
  if (window.ResizeObserver) {
    new ResizeObserver(syncH).observe(sticky);
  } else {
    window.addEventListener('resize', syncH);
  }
  const onScroll = function () {
    sticky.classList.toggle('is-stuck', sticky.getBoundingClientRect().top <= 0.5);
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  window.addEventListener('scroll', syncActionBarDock, { passive: true });
  window.addEventListener('scroll', function () {
    if (state.pop) closeSubPop();
    hideTabTip();
  }, { passive: true });
  window.addEventListener('resize', function () {
    if (state.pop) closeSubPop();
    syncActionBarDock();
  });
  onScroll();
  syncActionBarDock();
}

function showTabTip(el, text) {
  const tip = $('#tabTip');
  text = text || el.getAttribute('data-tip');
  if (!tip || !text) return;
  tip.textContent = text;
  tip.hidden = false;
  const r = el.getBoundingClientRect();
  const tr = tip.getBoundingClientRect();
  const gap = 8;
  let top = r.top - tr.height - gap;
  if (top < 8) top = Math.min(window.innerHeight - tr.height - 8, r.bottom + gap);
  const left = Math.max(8, Math.min(r.left + r.width / 2 - tr.width / 2, window.innerWidth - tr.width - 8));
  tip.style.top = Math.max(8, top) + 'px';
  tip.style.left = left + 'px';
}

function hideTabTip() {
  const tip = $('#tabTip');
  if (tip) tip.hidden = true;
}

document.addEventListener('mouseover', function (e) {
  /* 选项文字被省略号截断时，悬停选项任意区域都展示全名 */
  const btn = e.target.closest('.tab');
  const label = btn && btn.querySelector('.tab-label');
  if (label && label.scrollWidth > label.clientWidth + 1) {
    const extra = btn.getAttribute('data-tip');
    showTabTip(btn, label.textContent + (extra ? ' · ' + extra : ''));
    return;
  }
  const el = e.target.closest('[data-tip]');
  if (!el || el.contains(e.relatedTarget)) return;
  showTabTip(el);
});

document.addEventListener('mouseout', function (e) {
  const btn = e.target.closest('.tab');
  if (btn && !btn.contains(e.relatedTarget)) {
    hideTabTip();
    return;
  }
  const el = e.target.closest('[data-tip]');
  if (!el || el.contains(e.relatedTarget)) return;
  hideTabTip();
});

/* ---------------- 我要卖：选择游戏（对齐线上：历史记录 / 猜你喜欢 / TAB / 字母 / 宫格 / 四级联动） ---------------- */

const gameFilter = { tab: 'all', alpha: 'all', q: '' };

/* 四级联动：游戏 → 区服 → 商品类型 → 运营商 */
const PICK_DATA = {
  '三角洲行动': { regions: ['游戏官方'], types: ['账号', '哈夫币租售'], operators: ['QQ', '微信', 'steam国服'], tip: true },
  '魔兽世界正式服': { regions: ['正式服'], types: ['账号', '金币', '代练'], operators: ['网易'] },
  '魔兽世界时光服': { regions: ['时光服'], types: ['账号', '金币'], operators: ['网易'] },
  '魔兽世界无限': { regions: ['亚服'], types: ['账号', '金币'], operators: ['网易'] },
  '王者荣耀': { regions: ['安卓QQ区', '安卓微信区', 'iOS QQ区', 'iOS 微信区'], types: ['账号'], operators: ['QQ', '微信'] },
  '英雄联盟': { regions: ['艾欧尼亚', '黑色玫瑰', '祖安', '诺克萨斯'], types: ['账号'], operators: ['QQ'] },
  '穿越火线': { regions: ['南部战区', '北部战区', '东部战区'], types: ['账号', '武器'], operators: ['QQ'] },
  '地下城与勇士': { regions: ['跨五', '跨六', '跨七'], types: ['账号', '游戏币'], operators: ['QQ'] },
  '命运方舟': { regions: ['卢特兰', '阿克拉西亚'], types: ['账号', '游戏币'], operators: ['steam国服'] },
  '和平精英': { regions: ['QQ区', '微信区'], types: ['账号'], operators: ['QQ', '微信'] },
  '原神': { regions: ['天空岛', '世界树'], types: ['账号'], operators: ['米哈游'] },
  '冒险岛怀旧服': { regions: ['蓝蜗牛', '祖母绿'], types: ['账号', '游戏币'], operators: ['盛趣'] },
  '永恒之塔2国际服': { regions: ['国际服'], types: ['账号', '基纳'], operators: ['NCSoft'] },
  '诛仙世界': { regions: ['剑指苍穹', '青云志'], types: ['账号', '游戏币'], operators: ['完美世界'] },
  '逆水寒畅玩服': { regions: ['畅玩服'], types: ['账号', '游戏币'], operators: ['网易'] },
  '无畏契约': { regions: ['国服'], types: ['账号'], operators: ['QQ', '微信'] },
  '剑侠世界4:无限': { regions: ['剑侠一区'], types: ['账号'], operators: ['西山居'] },
  '疯狂水世界': { regions: ['官方服'], types: ['账号'], operators: ['官方'] }
};
const PICK_FALLBACK = { regions: ['游戏官方'], types: ['账号', '游戏币'], operators: ['QQ', '微信'] };

const pick = { game: '', region: '', type: '', operator: '', q: { game: '', region: '', type: '', operator: '' } };

function pickData(name) { return PICK_DATA[name] || PICK_FALLBACK; }

function cpFilter(items, col) {
  const q = pick.q[col].trim().toLowerCase();
  return q ? items.filter(function (v) { return v.toLowerCase().indexOf(q) !== -1; }) : items;
}

function cpListHtml(items, selected, col) {
  if (!items.length) return '<li class="cp-item">无匹配选项</li>';
  return items.map(function (v) {
    return '<li class="cp-item' + (v === selected ? ' is-on' : '') + '" data-col="' + col +
      '" data-val="' + esc(v) + '">' + esc(v) + '</li>';
  }).join('');
}

function updatePickFoot() {
  const ready = !!(pick.game && pick.region && pick.type && pick.operator);
  const foot = $('#pickFoot');
  if (foot) foot.classList.toggle('is-ready', ready);
  const btn = $('#pickNext');
  if (btn) {
    btn.disabled = !ready;
    btn.textContent = ready ? '立即发布' : '下一步，填写商品信息';
  }
}

function renderPick() {
  const data = pickData(pick.game);
  const setHead = function (sel, val, prompt) {
    const el = $(sel);
    if (!el) return;
    el.textContent = val || prompt;
    el.classList.toggle('is-empty', !val);
  };
  setHead('#cpGameValue', pick.game, '请选择游戏');
  setHead('#cpRegionValue', pick.region, '请选择区服');
  setHead('#cpTypeValue', pick.type, '请选择商品类型');
  setHead('#cpOperatorValue', pick.operator, '请选择运营商');
  $('#cpListGame').innerHTML = cpListHtml(cpFilter(GAMES_ALL, 'game'), pick.game, 'game');
  $('#cpListRegion').innerHTML = cpListHtml(cpFilter(data.regions, 'region'), pick.region, 'region');
  $('#cpListType').innerHTML = cpListHtml(cpFilter(data.types, 'type'), pick.type, 'type');
  $('#cpListOperator').innerHTML = cpListHtml(cpFilter(data.operators, 'operator'), pick.operator, 'operator');
  const tip = $('#cpTip');
  if (tip) tip.hidden = !(pick.operator && data.tip);
  updatePickFoot();
}

const GAMES_ALL = $$('#gamesGrid .game-card').map(function (c) { return c.getAttribute('data-name'); });

/* 选中游戏 → 宫格收起，展开四级联动面板 */
function openCascade(name) {
  if (!name) return;
  const data = pickData(name);
  pick.game = name;
  pick.region = data.regions.length === 1 ? data.regions[0] : '';
  pick.type = '';
  pick.operator = '';
  pick.q = { game: '', region: '', type: '', operator: '' };
  $$('.cp-search input').forEach(function (i) { i.value = ''; });
  const filter = $('#gamesFilter');
  if (filter) filter.hidden = true;
  const grid = $('#gamesGrid');
  if (grid) grid.hidden = true;
  const empty = $('#gamesEmpty');
  if (empty) empty.hidden = true;
  const cascade = $('#cascade');
  if (cascade) cascade.hidden = false;
  const foot = $('#pickFoot');
  if (foot) foot.hidden = false;
  $$('#gamesGrid .game-card').forEach(function (c) {
    c.classList.toggle('is-on', c.getAttribute('data-name') === name);
  });
  renderPick();
  if (cascade && cascade.scrollIntoView) cascade.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
}

/* 返回宫格（切换分类时） */
function closeCascade() {
  pick.game = '';
  pick.region = '';
  pick.type = '';
  pick.operator = '';
  const cascade = $('#cascade');
  if (cascade) cascade.hidden = true;
  const filter = $('#gamesFilter');
  if (filter) filter.hidden = false;
  const grid = $('#gamesGrid');
  if (grid) grid.hidden = false;
  const foot = $('#pickFoot');
  if (foot) foot.hidden = true;
  $$('#gamesGrid .game-card').forEach(function (c) { c.classList.remove('is-on'); });
  updatePickFoot();
  applyGameFilter();
}

/* 宫格过滤：TAB × 热门/首字母 × 关键词；有关键词时跨 TAB 展示全部结果 */
function applyGameFilter() {
  const q = gameFilter.q.trim().toLowerCase();
  let shown = 0;
  $$('#gamesGrid .game-card').forEach(function (card) {
    const name = card.getAttribute('data-name') || '';
    const kind = card.getAttribute('data-kind');
    const tabHit = gameFilter.tab === 'all' ||
      (gameFilter.tab === 'wow' ? name.indexOf('魔兽') !== -1 : kind === gameFilter.tab);
    const hitTab = q ? true : tabHit;
    const hitAlpha = q
      ? true
      : gameFilter.alpha === 'all'
        ? card.getAttribute('data-hot') === '1'
        : card.getAttribute('data-alpha') === gameFilter.alpha;
    const hitQ = !q || name.toLowerCase().indexOf(q) !== -1;
    const show = hitTab && hitAlpha && hitQ;
    card.hidden = !show;
    if (show) shown++;
  });
  const empty = $('#gamesEmpty');
  if (empty) empty.hidden = shown > 0;
}

document.addEventListener('click', function (e) {
  const t = e.target;
  hideTabTip();

  /* 我要卖：历史发布记录 展开/收起 */
  const histToggle = t.closest('#histToggle');
  if (histToggle) {
    e.preventDefault();
    const list = $('#histList');
    const text = $('#histToggleText');
    const open = list ? list.hidden : false;
    if (list) list.hidden = !open;
    const bar = $('#histBar');
    if (bar) bar.classList.toggle('is-open', open);
    if (text) text.textContent = open ? '收起记录 ⌃' : '展开记录 ⌄';
    histToggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    return;
  }
  const histItem = t.closest('.hist-item');
  if (histItem) {
    e.preventDefault();
    openCascade(histItem.getAttribute('data-game'));
    pick.region = histItem.getAttribute('data-region');
    pick.type = histItem.getAttribute('data-type');
    pick.operator = histItem.getAttribute('data-operator');
    renderPick();
    toast('已按历史记录带入：' + pick.game);
    return;
  }

  /* 我要卖：猜你喜欢 / 宫格选游戏 */
  const guessItem = t.closest('.guess-item');
  if (guessItem) {
    e.preventDefault();
    openCascade(guessItem.getAttribute('data-game'));
    return;
  }
  const gameCard = t.closest('#gamesGrid .game-card');
  if (gameCard) {
    e.preventDefault();
    openCascade(gameCard.getAttribute('data-name'));
    return;
  }

  /* 我要卖：四级联动选项 */
  const cpItem = t.closest('.cp-item');
  if (cpItem) {
    e.preventDefault();
    const col = cpItem.getAttribute('data-col');
    const val = cpItem.getAttribute('data-val');
    if (!col || val == null) return;
    if (col === 'game') {
      openCascade(val);
      return;
    }
    pick[col] = val;
    if (col === 'region') { pick.type = ''; pick.operator = ''; }
    if (col === 'type') { pick.operator = ''; }
    renderPick();
    return;
  }

  const gtab = t.closest('[data-gtab]');
  if (gtab) {
    e.preventDefault();
    gameFilter.tab = gtab.getAttribute('data-gtab');
    $$('[data-gtab]').forEach(function (a) {
      const on = a === gtab;
      a.classList.toggle('is-on', on);
      a.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    closeCascade();
    return;
  }
  const galpha = t.closest('.ga-alpha [data-alpha]');
  if (galpha) {
    e.preventDefault();
    gameFilter.alpha = galpha.getAttribute('data-alpha');
    $$('.ga-alpha [data-alpha]').forEach(function (a) {
      a.classList.toggle('is-on', a === galpha);
    });
    const gs = $('#gameSearch');
    if (gs) gs.value = '';
    gameFilter.q = '';
    applyGameFilter();
    return;
  }

  const pickNext = t.closest('#pickNext');
  if (pickNext) {
    if (pickNext.disabled) return;
    if (pick.game !== GAME.name) toast('原型仅提供「' + GAME.name + '」发布表单，其余游戏仅演示选择流程');
    goPage('form');
    return;
  }

  const pageEl = t.closest('[data-page]');
  if (pageEl) {
    e.preventDefault();
    goPage(pageEl.getAttribute('data-page'));
    return;
  }

  const toastEl = t.closest('[data-toast]');
  if (toastEl) {
    e.preventDefault();
    toast(toastEl.getAttribute('data-toast'));
    return;
  }

  if (t.closest('.link')) {
    e.preventDefault();
    e.stopPropagation();
    toast('协议内容为原型演示');
    return;
  }

  const side = t.closest('[data-side]');
  if (side) {
    toast(side.getAttribute('data-side') + '（原型演示）');
    return;
  }

  const sfLink = t.closest('.sf-nav a');
  if (sfLink) {
    e.preventDefault();
    toast(sfLink.textContent + '（原型演示）');
    return;
  }

  if (state.pop && !t.closest('#subPop')) closeSubPop();

  const fold = t.closest('[data-act="fold"]');
  if (fold) {
    toggleSection(fold.closest('.section-card'));
    return;
  }

  const head = t.closest('.section-head');
  if (head) {
    toggleSection(head.closest('.section-card'));
    return;
  }

  if (t.closest('#dockToggle')) {
    const body = $('#dockBody');
    body.hidden = !body.hidden;
    t.closest('#dockToggle').setAttribute('aria-expanded', body.hidden ? 'false' : 'true');
    if (!body.hidden) {
      const doc = $('#docBody');
      if (doc) doc.hidden = true;
      const dt = $('#docToggle');
      if (dt) dt.setAttribute('aria-expanded', 'false');
    }
    return;
  }

  if (t.closest('#docToggle')) {
    const doc = $('#docBody');
    doc.hidden = !doc.hidden;
    t.closest('#docToggle').setAttribute('aria-expanded', doc.hidden ? 'false' : 'true');
    if (!doc.hidden) {
      const panel = $('#dockBody');
      if (panel) panel.hidden = true;
      const dt = $('#dockToggle');
      if (dt) dt.setAttribute('aria-expanded', 'false');
    }
    return;
  }

  if (t.closest('#docClose')) {
    $('#docBody').hidden = true;
    const dt = $('#docToggle');
    if (dt) dt.setAttribute('aria-expanded', 'false');
    return;
  }

  const schemeBtn = t.closest('.scheme-btn[data-scheme]');
  if (schemeBtn) {
    const s = schemeBtn.getAttribute('data-scheme');
    if (s === state.scheme) return;
    state.scheme = s;
    $$('.scheme-btn[data-scheme]').forEach(function (b) {
      const on = b.getAttribute('data-scheme') === s;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    state.errors = {};
    render();
    toast('已切换为' + (s === 'A' ? '方案 A · 分区填写' : s === 'C' ? '方案 C · 顶部目录' : s === 'D' ? '方案 D · 顶部目录 + 平铺' : '方案 B · 全部平铺'));
    return;
  }

  /* 顶部目录样式（方案 C / D）：实时切换胶囊 / 标签页 / 分段 / 极简 */
  const navStyleBtn = t.closest('[data-navstyle]');
  if (navStyleBtn) {
    const ns = navStyleBtn.getAttribute('data-navstyle');
    if (ns === state.navStyle) return;
    state.navStyle = ns;
    $$('[data-navstyle]').forEach(function (b) {
      const on = b.getAttribute('data-navstyle') === ns;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    const root = $('#formRoot .layout-c');
    if (root) {
      root.className = root.className.replace(/\bnav-\w+\b/g, '').trim() + ' nav-' + ns;
      syncAnchorHeight();
    }
    toast('顶部目录已切换为「' + ({ cap: '胶囊', tab: '标签页', step: '分段', lite: '极简' })[ns] + '」风格');
    return;
  }

  /* 扫码授权面板：刷新二维码 / 模拟扫码成功 */
  if (t.id === 'qrRefresh') {
    qrSeed += 17;
    startQrTimer();
    toast('二维码已刷新');
    return;
  }
  if (t.id === 'qrDone') {
    if (PUBLISH_FLOW.queryFail) {
      showAuthQueryFail('scan');
      return;
    }
    finishScanAuth();
    return;
  }
  if (t.id === 'aidQrRefresh') {
    qrSeed += 17;
    startQrTimer('aid');
    const aidFailBox = $('#aidQueryFail');
    if (aidFailBox) aidFailBox.hidden = true;
    toast('二维码已刷新');
    return;
  }
  if (t.id === 'aidQueryFailRetry') {
    const aidFailRetryBox = $('#aidQueryFail');
    if (aidFailRetryBox) aidFailRetryBox.hidden = true;
    qrSeed += 17;
    startQrTimer('aid');
    toast('二维码已刷新');
    return;
  }
  if (t.id === 'aidQrDone') {
    const aidFail = $('#aidQueryFail');
    if (PUBLISH_FLOW.queryFail) {
      if (aidFail) aidFail.hidden = false;
      return;
    }
    if (aidFail) aidFail.hidden = true;
    $('#aidModal').hidden = true;
    stopQrTimer();
    /* 营地扫码类：扫码成功后同样先选择发布角色 */
    if (wayNeedsRole(state.values.publishWay)) {
      roleCtx = 'aid';
      state.roleIndex = 0;
      const lead = $('#roleLead');
      if (lead) lead.textContent = '扫码成功，该营地账号下查询到以下角色，请选择要发布的角色';
      renderRoleList();
      $('#roleModal').hidden = false;
      return;
    }
    if (PUBLISH_FLOW.authFail) { showAuditFail(); return; }
    finishSubmit(state.confirmedRole ? 'campId' : 'xiaosuan');
    return;
  }

  /* 原型控制台：切换授权时机 */
  const authModeBtn = t.closest('[data-authmode]');
  if (authModeBtn) {
    const mode = authModeBtn.getAttribute('data-authmode');
    if (mode === state.authMode) return;
    state.authMode = mode;
    $$('[data-authmode]').forEach(function (b) {
      const on = b.getAttribute('data-authmode') === mode;
      b.classList.toggle('is-active', on);
      b.setAttribute('aria-selected', on ? 'true' : 'false');
    });
    $('#authWizardModal').hidden = true;
    $('#waySwitchModal').hidden = true;
    pendingWay = null;
    pendingSwitchReauth = false;
    if (mode === 'post') {
      stopQrTimer();
      state.auth = { done: false, way: '', estimate: 0 };
      state.media = [];
      delete state.values.campUserId;
      render();
      toast('已切换为后置授权：提交时授权，表单内可直接切换发布方式');
    } else {
      state.auth = { done: false, way: '', estimate: 0 };
      state.confirmedRole = null;
      const firstWay = formPublishWays()[0] || '';
      state.values.publishWay = firstWay;
      delete state.errors.publishWay;
      syncPublishFlow();
      render();
      if (state.page === 'form' && AUTH_REQUIRED_WAYS.indexOf(firstWay) > -1) openAuthWizard();
      toast('已切换为前置授权：进入表单需先授权并估价');
    }
    return;
  }

  const scrollBtn = t.closest('[data-act="scroll"]');
  if (scrollBtn) {
    const key = scrollBtn.getAttribute('data-target');
    const target = document.querySelector('[data-anchor="' + key + '"]');
    if (target) {
      $$('.anchor-link').forEach(function (l) {
        l.classList.toggle('is-active', l.getAttribute('data-target') === key);
      });
      expandSection(target);
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
    return;
  }

  const expandBtn = t.closest('[data-act="expand"]');
  if (expandBtn) {
    const wrap = expandBtn.closest('.tabs-wrap');
    if (wrap) {
      const expanded = wrap.classList.toggle('is-expanded');
      expandBtn.textContent = expanded ? '收起' : '展开全部';
    }
    return;
  }

  const timeEdit = t.closest('[data-act="time-edit"]');
  if (timeEdit) {
    state.pop = { fieldId: 'tradeTime', parent: '自定义', anchor: timeEdit, mode: 'time' };
    const pop = $('#subPop');
    pop.innerHTML = timePopHtml();
    pop.hidden = false;
    positionSubPop(timeEdit, pop);
    return;
  }

  /* 前置授权向导：选择发布方式 / 同意授权 */
  const authWayBtn = t.closest('[data-auth-way]');
  if (authWayBtn) {
    pickAuthWay(authWayBtn.getAttribute('data-auth-way'));
    return;
  }

  if (t.closest('#authOk')) { confirmAuthWizard(); return; }

  /* 营地ID提示语里的图文 / 视频教程 */
  const guideBtn = t.closest('[data-camp-guide]');
  if (guideBtn) {
    setCampGuideTab(guideBtn.getAttribute('data-camp-guide'));
    const gm = $('#campGuideModal');
    if (gm) gm.hidden = false;
    return;
  }
  const guideTab = t.closest('[data-guide-tab]');
  if (guideTab) {
    setCampGuideTab(guideTab.getAttribute('data-guide-tab'));
    return;
  }
  if (t.id === 'campGuideClose' || t.id === 'campGuideCancel' || t.id === 'campGuideOk') {
    const gm = $('#campGuideModal');
    if (gm) gm.hidden = true;
    return;
  }

  /* 已授权后切换发布方式：已填超过 20% 才弹确认，否则直接进入重新授权 */
  if (t.closest('[data-act="switch-way"]')) {
    pendingWay = null;
    if (formFillPercent() <= WAY_SWITCH_CONFIRM_PERCENT) {
      pendingSwitchReauth = false;
      resetAuthState();
      render();
      openAuthWizard();
      return;
    }
    pendingSwitchReauth = true;
    const tip = $('#waySwitchTip');
    if (tip) tip.textContent = '切换后需要重新授权，当前授权结果与估价将失效';
    const pts = $('#waySwitchPoints');
    if (pts) {
      pts.innerHTML = '<li>需要重新完成授权与估价后才能继续发布</li>' +
        '<li>营地ID 等与方式相关的内容将清空</li>';
    }
    $('#waySwitchModal').hidden = false;
    return;
  }

  const bindBankLink = t.closest('[data-act="bind-bank"]');
  if (bindBankLink) { openBindBank(); return; }

  if (t.closest('#bindBankOk')) { confirmBindBank(); return; }

  if (t.closest('#bindBankCancel') || t.closest('#bindBankClose') || t.id === 'bindBankModal') {
    $('#bindBankModal').hidden = true;
    return;
  }

  const pickBtn = t.closest('[data-act="pick"]');
  if (pickBtn) {
    const id = pickBtn.getAttribute('data-field');
    const val = pickBtn.getAttribute('data-value');

    if (id === 'tradeTime' && val === '自定义') {
      state.pop = { fieldId: id, parent: val, anchor: pickBtn, mode: 'time' };
      const pop = $('#subPop');
      pop.innerHTML = timePopHtml();
      pop.hidden = false;
      positionSubPop(pickBtn, pop);
      return;
    }

    if (id === 'publishWay') {
      /* 启用估价但尚未授权时，选择需要授权的方式必须先完成授权 */
      if (preAuthOn() && !state.auth.done &&
          typeof AUTH_REQUIRED_WAYS !== 'undefined' && AUTH_REQUIRED_WAYS.indexOf(val) > -1) {
        openAuthWizard();
        pickAuthWay(val);
        return;
      }
      const current = state.values.publishWay;
      const pct = formFillPercent();
      if (current && current !== val && pct > WAY_SWITCH_CONFIRM_PERCENT) {
        pendingWay = val;
        pendingSwitchReauth = false;
        const tip = $('#waySwitchTip');
        if (tip) tip.textContent = '切换后将清空与发布方式相关的内容';
        const pts = $('#waySwitchPoints');
        if (pts) {
          pts.innerHTML = '<li>营地ID 等与方式相关的内容将清空</li>' +
            '<li>标题、价格、属性等其余已填内容会保留</li>';
        }
        $('#waySwitchModal').hidden = false;
        return;
      }
      delete state.errors[id];
      applyPublishWay(val);
      return;
    }

    state.values[id] = val;
    delete state.errors[id];
    if (hasDependents(id)) { render(); return; }
    updateTabsDom(id);
    updateChrome();
    if (subConf(id, val)) { openSubPop(id, val, pickBtn); return; }
    if (id === 'tradeTime') render();
    return;
  }

  const multi = t.closest('[data-act="multi"]');
  if (multi) {
    const id = multi.getAttribute('data-field');
    const val = multi.getAttribute('data-value');
    let arr = Array.isArray(state.values[id]) ? state.values[id].slice() : [];

    if (subConf(id, val)) {
      /* 有子选项：先打开浮层，确认后再记录父选项，未选子选项前不显示选中态 */
      openSubPop(id, val, multi);
      return;
    }

    if (val === '无') {
      arr = arr.indexOf('无') > -1 ? [] : ['无'];
    } else {
      arr = arr.filter(function (v) { return v !== '无'; });
      const i = arr.indexOf(val);
      if (i > -1) arr.splice(i, 1); else arr.push(val);
    }
    state.values[id] = arr;
    delete state.errors[id];
    if (hasDependents(id)) { render(); return; }
    updateTabsDom(id);
    updateChrome();
    return;
  }

  if (t.closest('#backBtn')) {
    goPage('games');
    return;
  }

  if (t.closest('[data-act="sub-ok"]')) {
    const pop = state.pop;
    if (pop && pop.fieldId && pop.mode !== 'time') {
      const id = pop.fieldId;
      const parent = pop.parent;
      const conf = subConf(id, parent);
      const hasSub = !!subValueText(id, parent);
      if (conf && conf.required && !hasSub) {
        toast('请选择' + conf.label, true);
        return;
      }
      const f = findField(id);
      if (f) {
        if (f.type === 'multi') {
          let arr = Array.isArray(state.values[id]) ? state.values[id].slice() : [];
          arr = arr.filter(function (v) { return v !== '无'; });
          if (arr.indexOf(parent) === -1) arr.push(parent);
          state.values[id] = arr;
        } else {
          state.values[id] = parent;
        }
        delete state.errors[id];
        updateTabsDom(id);
        updateChrome();
      }
    }
    closeSubPop();
    return;
  }

  if (t.closest('[data-act="time-cancel"]')) {
    closeSubPop();
    return;
  }

  if (t.closest('[data-act="time-ok"]')) {
    const pop = $('#subPop');
    const s = pop.querySelector('[data-part="start"]').value;
    const e = pop.querySelector('[data-part="end"]').value;
    if (!s || !e) { toast('请设置开始与结束时间', true); return; }
    if (s === e) { toast('开始与结束时间不能相同', true); return; }
    state.values.tradeTime = '自定义';
    state.values.tradeStart = s;
    state.values.tradeEnd = e;
    delete state.errors.tradeTime;
    closeSubPop();
    render();
    toast('交易时间已设置为 ' + tradeTimeBrief());
    return;
  }

  /* 日期选择字段：日历图标展开月历浮层 */
  const dateOpen = t.closest('[data-act="date-open"]');
  if (dateOpen) {
    openDatePop(dateOpen.getAttribute('data-field'), dateOpen.closest('.date-control'));
    return;
  }

  const dateNav = t.closest('[data-act="date-prev"]') || t.closest('[data-act="date-next"]');
  if (dateNav) {
    if (state.pop && state.pop.mode === 'date') {
      const step = dateNav.getAttribute('data-act') === 'date-prev' ? -1 : 1;
      const view = new Date(state.pop.viewY, state.pop.viewM + step, 1);
      state.pop.viewY = view.getFullYear();
      state.pop.viewM = view.getMonth();
      refreshDatePop();
    }
    return;
  }

  const datePick = t.closest('[data-act="date-pick"]');
  if (datePick) {
    applyDateValue(datePick.getAttribute('data-field'), datePick.getAttribute('data-date'));
    return;
  }

  if (t.closest('[data-act="date-today"]')) {
    if (state.pop && state.pop.mode === 'date') applyDateValue(state.pop.fieldId, dateText(new Date()));
    return;
  }

  if (t.closest('[data-act="date-clear"]')) {
    if (state.pop && state.pop.mode === 'date') applyDateValue(state.pop.fieldId, '');
    return;
  }

  const subClear = t.closest('[data-act="sub-clear"]');
  if (subClear) {
    const id = subClear.getAttribute('data-field');
    const parent = subClear.getAttribute('data-parent');
    const v = state.values[id];
    if (Array.isArray(v)) {
      state.values[id] = v.filter(function (x) { return x !== parent; });
    } else if (v === parent) {
      state.values[id] = '';
    }
    if (state.values.subs[id]) delete state.values.subs[id][parent];
    delete state.errors['sub:' + id + ':' + parent];
    closeSubPop();
    updateTabsDom(id);
    updateChrome();
    return;
  }

  const sub = t.closest('[data-act="sub"]');
  if (sub) {
    const id = sub.getAttribute('data-field');
    const parent = sub.getAttribute('data-parent');
    const type = sub.getAttribute('data-sub-type');
    const val = sub.getAttribute('data-value');
    const store = state.values.subs[id] || (state.values.subs[id] = {});
    const cur = store[parent];

    if (type === 'single') {
      store[parent] = cur === val ? '' : val;
    } else {
      const arr = Array.isArray(cur) ? cur.slice() : [];
      const i = arr.indexOf(val);
      if (i > -1) arr.splice(i, 1); else arr.push(val);
      store[parent] = arr;
    }

    delete state.errors['sub:' + id + ':' + parent];
    refreshSubPop();
    updateTabsDom(id);
    updateChrome();
    return;
  }

  if (t.closest('[data-act="toggle-more"]')) {
    state.moreOpen = !state.moreOpen;
    render();
    return;
  }

  if (t.closest('[data-act="toggle-pwd"]')) {
    state.showPwd = !state.showPwd;
    render();
    return;
  }

  if (t.closest('[data-act="media-add"]')) {
    $('#fileInput').click();
    return;
  }

  const del = t.closest('[data-act="media-del"]');
  if (del) {
    const id = del.getAttribute('data-id');
    state.media = state.media.filter(function (m) { return m.id !== id; });
    delete state.errors.media;
    render();
    return;
  }

  /* 点击示例图查看大图 */
  const sample = t.closest('[data-act="sample-view"]');
  if (sample) {
    const img = sample.querySelector('img');
    const viewer = $('#imgViewer');
    if (img && viewer) {
      $('#imgViewerImg').src = img.src;
      $('#imgViewerImg').alt = img.alt;
      $('#imgViewerCap').textContent = '示例：' + (sample.getAttribute('data-label') || '');
      viewer.hidden = false;
    }
    return;
  }

  if (t.closest('#imgViewerClose') || t.id === 'imgViewer') {
    $('#imgViewer').hidden = true;
    return;
  }

  if (t.closest('#noticeDetailBtn')) {
    const panel = $('#noticeDetail');
    const btn = t.closest('#noticeDetailBtn');
    panel.hidden = !panel.hidden;
    btn.setAttribute('aria-expanded', panel.hidden ? 'false' : 'true');
    btn.textContent = panel.hidden ? '详情' : '收起';
    return;
  }

  if (t.closest('#toggleCompare')) {
    const panel = $('#comparePanel');
    panel.hidden = !panel.hidden;
    t.closest('#toggleCompare').setAttribute('aria-expanded', panel.hidden ? 'false' : 'true');
    return;
  }

  if (t.closest('#demoValidate')) {
    state.values.gameAccount = '';
    state.values.gamePassword = '';
    state.values.agreement = false;
    state.values.melee = [];
    state.values.subs.operatorSkin = {};
    state.media = [];
    state.errors = {};
    render();
    setTimeout(validate, 30);
    return;
  }

  if (t.closest('#submitBtn')) { submit(); return; }

  /* 商品管理列表：切标签与行内操作 */
  const mtab = t.closest('.m-tab');
  if (mtab) {
    state.manageTab = mtab.getAttribute('data-mtab');
    renderManage();
    return;
  }

  if (t.closest('[data-act="list-auth"]')) { openAidModal(); return; }

  if (t.closest('[data-act="list-price"]')) {
    const id = t.closest('[data-act="list-price"]').getAttribute('data-id');
    const item = state.listings.filter(function (l) { return l.id === id; })[0];
    state.offlineId = id;
    $('#priceEdit').value = item ? item.price : '';
    $('#priceModal').hidden = false;
    return;
  }

  if (t.closest('[data-act="list-reason"]')) {
    const id = t.closest('[data-act="list-reason"]').getAttribute('data-id');
    const item = state.listings.filter(function (l) { return l.id === id; })[0];
    $('#reasonNo').textContent = id;
    $('#reasonTime').textContent = (item && item.offlineAt) || '—';
    $('#reasonModal').hidden = false;
    return;
  }

  if (t.closest('[data-act="list-cancel"]')) {
    const id = t.closest('[data-act="list-cancel"]').getAttribute('data-id');
    state.listings.forEach(function (l) {
      if (l.id !== id) return;
      l.status = 'offline';
      l.offlineAt = nowText();
    });
    if (state.currentListingId === id) {
      state.currentListingId = null;
      state.listingDone = false;
    }
    renderManage();
    toast('已取消发布，商品已移至已下架列表');
    return;
  }

  if (t.closest('[data-act="list-remove"]')) {
    const id = t.closest('[data-act="list-remove"]').getAttribute('data-id');
    state.listings = state.listings.filter(function (l) { return l.id !== id; });
    if (state.currentListingId === id) {
      state.currentListingId = null;
      state.listingDone = false;
    }
    renderManage();
    toast('已删除该商品（原型演示）');
    return;
  }

  if (t.closest('[data-act="list-progress"]')) {
    toast('商品审核中，审核结果将通过平台消息、短信或电话通知');
    return;
  }

  if (t.closest('#successManage')) {
    $('#successModal').hidden = true;
    goPage('manage');
    return;
  }

  /* 我的角色（营地ID查询结果） */
  if (t.closest('#queryFailEdit')) {
    $('#queryFailModal').hidden = true;
    focusCampId();
    toast('请修改营地ID后重新发布');
    return;
  }

  if (t.closest('#queryFailCancel') || t.id === 'queryFailModal') {
    $('#queryFailModal').hidden = true;
    return;
  }

  const rolePick = t.closest('[data-act="role-pick"]');
  if (rolePick) {
    state.roleIndex = Number(rolePick.getAttribute('data-role')) || 0;
    renderRoleList();
    return;
  }

  if (t.closest('#roleRetry')) {
    $('#roleModal').hidden = true;
    if (roleCtx) { returnFromRolePicker(); return; }
    focusCampId();
    toast('请修改营地ID后重新发布');
    return;
  }

  if (t.closest('#roleOk')) {
    state.confirmedRole = CAMP_ROLES[state.roleIndex] || null;
    $('#roleModal').hidden = true;
    if (roleCtx === 'auth') {
      roleCtx = '';
      finishAuthWithRole();
      return;
    }
    if (roleCtx === 'scan') {
      roleCtx = '';
      completeScanAuth();
      return;
    }
    if (roleCtx === 'aid') {
      roleCtx = '';
      if (PUBLISH_FLOW.authFail) { showAuditFail(); return; }
      finishSubmit('campId');
      return;
    }
    roleCtx = '';
    if (PUBLISH_FLOW.needXiaosuan) openAidModal();
    else finishSubmit('campId');
    return;
  }

  if (t.id === 'roleModal') {
    $('#roleModal').hidden = true;
    if (roleCtx) returnFromRolePicker();
    return;
  }

  /* 授权小算验号 */
  if (t.closest('#aidOk')) {
    $('#aidModal').hidden = true;
    if (PUBLISH_FLOW.authFail) { showAuditFail(); return; }
    finishSubmit(state.confirmedRole ? 'campId' : 'xiaosuan');
    return;
  }

  if (t.closest('#aidCancel')) { skipAid(); return; }

  if (t.closest('#aidClose') || t.id === 'aidModal') {
    $('#aidModal').hidden = true;
    return;
  }

  /* 待审核列表：列表内授权 */
  if (t.closest('#openPending')) { openPending(); return; }
  if (t.closest('#pendingAuth')) {
    $('#pendingModal').hidden = true;
    openAidModal();
    return;
  }
  if (t.closest('#pendingClose') || t.closest('#pendingCancel') || t.id === 'pendingModal') {
    $('#pendingModal').hidden = true;
    return;
  }

  /* 已下架：修改价格 */
  if (t.closest('#priceOk')) {
    const val = String($('#priceEdit').value || '').trim();
    if (!val || Number(val) <= 0) { toast('请输入有效的价格', true); return; }
    state.listings.forEach(function (l) {
      if (l.id === state.offlineId) l.price = val;
    });
    $('#priceModal').hidden = true;
    renderManage();
    toast('价格已修改为 ¥' + val);
    return;
  }
  if (t.closest('#priceCancel') || t.closest('#priceClose') || t.id === 'priceModal') {
    $('#priceModal').hidden = true;
    return;
  }

  /* 已下架：下架原因 */
  if (t.closest('#reasonCloseBtn') || t.closest('#reasonClose') || t.id === 'reasonModal') {
    $('#reasonModal').hidden = true;
    return;
  }

  /* 审核失败 → 重新授权浮层 */
  if (t.closest('#reAuthBtn')) { openReAuth(); return; }

  if (t.closest('#failOk') || t.closest('#failClose') || t.id === 'failModal') {
    $('#failModal').hidden = true;
    return;
  }

  if (t.closest('#reAuthOk')) { confirmReAuth(); return; }

  if (t.closest('#reAuthCancel') || t.closest('#reAuthClose') || t.id === 'reAuthModal') {
    $('#reAuthModal').hidden = true;
    return;
  }

  if (t.closest('#reAuthEye')) {
    const pwd = $('#reAuthPassword');
    const hidden = pwd.type === 'password';
    pwd.type = hidden ? 'text' : 'password';
    $('#reAuthEye').innerHTML = eyeSvg(!hidden);
    $('#reAuthEye').setAttribute('aria-label', hidden ? '隐藏密码' : '显示密码');
    return;
  }

  if (t.closest('#waySwitchOk')) {
    $('#waySwitchModal').hidden = true;
    if (pendingSwitchReauth) {
      /* 已授权后切换：清空授权结果与估价，重新进入授权向导 */
      pendingSwitchReauth = false;
      pendingWay = null;
      resetAuthState();
      render();
      openAuthWizard();
      return;
    }
    const val = pendingWay;
    pendingWay = null;
    if (val) {
      delete state.errors.publishWay;
      resetWayRelatedValues();
      applyPublishWay(val);
    }
    return;
  }

  if (t.closest('#waySwitchCancel') || t.closest('#waySwitchClose') || t.id === 'waySwitchModal') {
    pendingWay = null;
    pendingSwitchReauth = false;
    $('#waySwitchModal').hidden = true;
    return;
  }

  if (t.closest('#modalOk')) {
    $('#successModal').hidden = true;
    goPage('home');
    toast('发布成功，商品已进入审核中，可在「商品管理」查看进度');
    return;
  }

  if (t.closest('#modalClose') || t.id === 'successModal') {
    $('#successModal').hidden = true;
    return;
  }
});

document.addEventListener('input', function (e) {
  /* 授权向导内输入：同步主按钮可用态 */
  if (e.target.closest('#authWizardModal')) {
    updateAuthOkState();
    return;
  }

  const search = e.target.closest('[data-act="search"]');
  if (search) {
    filterTabs(search);
    return;
  }

  const input = e.target.closest('[data-act="input"]');
  if (!input) return;
  const id = input.getAttribute('data-field');
  state.values[id] = input.value;
  if (state.errors[id]) clearError(id);
  updateChrome();
});

/* 价格失焦校验：不符合后台配置的允许区间时，字段下方即时提示 */
document.addEventListener('focusout', function (e) {
  /* 营地ID失焦自检：清除数字以外的字符，仅保留数字 */
  if (e.target && e.target.id === 'authCampId') {
    const cleaned = String(e.target.value || '').replace(/\D+/g, '');
    if (cleaned !== e.target.value) e.target.value = cleaned;
    updateAuthOkState();
    return;
  }
  /* 日期字段失焦：合法的日期自动规范为 YYYY-MM-DD，非法输入保留原样交由提交校验提示 */
  const dateInput = e.target.closest ? e.target.closest('.date-control input[data-act="input"]') : null;
  if (dateInput) {
    const dateId = dateInput.getAttribute('data-field');
    const dt = parseDateText(dateInput.value);
    if (dt) {
      const norm = dateText(dt);
      dateInput.value = norm;
      state.values[dateId] = norm;
      clearError(dateId);
    }
    return;
  }
  const input = e.target.closest ? e.target.closest('[data-act="input"][data-field="price"]') : null;
  if (!input) return;
  state.values.price = input.value;
  const msg = priceCheckText(input.value);
  if (msg) state.errors.price = msg; else delete state.errors.price;
  const field = $('#field-price');
  if (!field) return;
  field.classList.toggle('has-error', !!msg);
  const errEl = field.querySelector('.field-error');
  if (errEl) errEl.textContent = msg || errorText(findField('price'));
});

document.addEventListener('change', function (e) {
  /* 下拉字段：写回值并清除错误 */
  if (e.target && e.target.getAttribute && e.target.getAttribute('data-act') === 'select') {
    const fieldId = e.target.getAttribute('data-field');
    state.values[fieldId] = e.target.value;
    delete state.errors[fieldId];
    clearError(fieldId);
    updateChrome();
    return;
  }

  if (e.target.id === 'noticeConfig') {
    state.noticeConfigured = e.target.checked;
    $('#noticeBox').hidden = !e.target.checked;
    if (!e.target.checked) closeNoticeDetail();
    toast(e.target.checked ? '后台已配置发布提示，正常展示' : '后台未配置发布提示，模块已隐藏');
    return;
  }

  if (e.target.id === 'tipConfig') {
    state.fieldTips = e.target.checked;
    render();
    toast(e.target.checked ? '后台已配置字段提示语，正常展示' : '后台未配置字段提示语，已全部隐藏');
    return;
  }

  if (e.target.id === 'allWays') {
    /* 控制是否允许跳过营地发布：开启时表单补【普通发布】，关闭时只保留后台配置的 2 个方式 */
    GAME.allowSkipCamp = e.target.checked;
    const list = formPublishWays();
    FIELDS.publishWay.options = list;
    if (list.indexOf(state.values.publishWay) === -1) {
      state.values.publishWay = list[0] || '';
      state.confirmedRole = null;
    }
    syncPublishFlow();
    render();
    if (preAuthOn() && !state.auth.done && AUTH_REQUIRED_WAYS.indexOf(state.values.publishWay) > -1) {
      openAuthWizard();
    }
    toast(e.target.checked ? '已允许跳过营地发布，表单展示【普通发布】' : '已关闭跳过营地发布，仅展示后台配置方式');
    return;
  }

  if (e.target.id === 'queryFail') {
    PUBLISH_FLOW.queryFail = e.target.checked;
    toast(e.target.checked ? '营地ID查询将模拟失败' : '营地ID查询将正常返回角色');
    return;
  }

  if (e.target.id === 'authFail') {
    PUBLISH_FLOW.authFail = e.target.checked;
    toast(e.target.checked ? '授权将模拟失败，商品进入审核失败列表' : '授权将正常通过');
    return;
  }

  if (e.target.id === 'titleConcat') {
    state.titleConcat = e.target.checked;
    updateChrome();
    toast(e.target.checked ? '后台已配置商品属性拼接标题' : '后台已关闭商品属性拼接，标题只展示卖家留言');
    return;
  }

  if (e.target.id === 'hideRegion' || e.target.id === 'hideOperator') {
    const hideRegion = e.target.id === 'hideRegion';
    const checked = e.target.checked;
    if (hideRegion) GAME.showRegion = !checked;
    else GAME.showOperator = !checked;
    syncGameMeta();
    toast((hideRegion ? '区服' : '运营商') + (checked ? '已隐藏，顶部不展示' : '已展示'));
    return;
  }

  const input = e.target.closest('[data-act="agree"]');
  if (input) {
    state.values.agreement = input.checked;
    clearError('agreement');
    const barAgree = $('#barAgree');
    if (barAgree) barAgree.classList.remove('is-error');
  }
});

$('#fileInput').addEventListener('change', function (e) {
  const files = Array.prototype.slice.call(e.target.files || []);
  files.forEach(function (file) {
    if (!/^image\//.test(file.type)) return;
    state.media.push({
      id: 'up' + Date.now() + Math.random().toString(16).slice(2, 6),
      name: file.name.replace(/\.[^.]+$/, ''),
      src: URL.createObjectURL(file)
    });
  });
  e.target.value = '';
  delete state.errors.media;
  render();
  if (files.length) toast('已添加 ' + files.length + ' 张截图');
});

/* ---------------- 初始化 ---------------- */

/* 我要卖：游戏名称关键词搜索 */
const gameSearch = $('#gameSearch');
if (gameSearch) {
  gameSearch.addEventListener('input', function () {
    gameFilter.q = gameSearch.value;
    applyGameFilter();
  });
}

/* 我要卖：联动面板内各列关键词过滤 */
$$('.cp-search input').forEach(function (input) {
  input.addEventListener('input', function () {
    const col = input.getAttribute('data-col');
    if (!col) return;
    pick.q[col] = input.value;
    renderPick();
  });
});

applyGameFilter();
updatePickFoot();

syncGameMeta();
syncPublishFlow();
render();
bindSticky();
state.listings.push(makeListing('reviewing'));
goPage('form');
