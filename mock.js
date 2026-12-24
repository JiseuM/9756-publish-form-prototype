/* 三角洲行动·账号发布表单 —— 字段与演示数据（纯前端 mock） */

const GAME = {
  name: '三角洲行动',
  category: '账号',
  region: '全区 / 全服',
  operator: '苹果QQ',
  showRegion: true,
  showOperator: true,
  cover: 'linear-gradient(135deg, #1d2a3a 0%, #2f4358 45%, #6b4a2f 100%)',
  /* 后台配置：该运营商下的发布方式（按配置顺序展示，同一运营商最多 2 个） */
  publishWays: ['营地ID发布', '营地扫码发布'],
  /* 后台配置：允许跳过营地发布时，表单默认补一个【普通发布】入口 */
  allowSkipCamp: true
};

/* 发布方式库（后台可选配置项，表单内顺序取配置顺序） */
const PUBLISH_WAYS = [
  '普通发布', '新快捷发布', '营地ID发布', '营地扫码发布',
  '营地ID+小算渠道', '营地扫码+小算渠道', 'WeGame扫码发布'
];

/* 后台配置：各发布方式的说明文案（在发布方式选项卡内展示，可留空不展示） */
const PUBLISH_WAY_DESC = {
  '普通发布': '无需授权验号，手动填写账号信息后直接发布',
  '新快捷发布': '登录游戏完成扫码验证，平台自动获取账号信息并补图',
  '营地ID发布': '填写王者营地ID，平台查询角色信息后完成验号',
  '营地扫码发布': '使用微信扫码登录王者营地，完成验号后发布',
  '营地ID+小算渠道': '填写营地ID，经验号与小算渠道审核后发布',
  '营地扫码+小算渠道': '扫码登录王者营地，经验号与小算渠道审核后发布',
  'WeGame扫码发布': '使用 WeGame 扫码登录，平台自动验号后发布'
};
function publishWayDesc(way) {
  return (PUBLISH_WAY_DESC[way] || '').trim();
}

/* 需要授权验号的发布方式（授权后才能估价） */
const AUTH_REQUIRED_WAYS = ['新快捷发布', '营地ID发布', '营地扫码发布', '营地ID+小算渠道', '营地扫码+小算渠道', 'WeGame扫码发布'];

/* 表单展示规则：最多 2 个配置方式；允许跳过营地发布或已配置普通发布时补【普通发布】，合计最多 3 个 */
function formPublishWays() {
  const configured = (GAME.publishWays || []).slice(0, 2);
  const allowNormal = !!GAME.allowSkipCamp || configured.indexOf('普通发布') > -1;
  const list = configured.slice();
  if (allowNormal && list.indexOf('普通发布') === -1) list.push('普通发布');
  return list.slice(0, 3);
}

/* 当前游戏的默认发布方式配置（原型控制台可切到全部方式做极端演示） */
const DEFAULT_PUBLISH_WAYS = GAME.publishWays.slice();

const LEVELS = {
  3: ['1级', '2级', '3级'],
  4: ['1级', '2级', '3级', '4级'],
  6: ['1级', '2级', '3级', '4级', '5级', '6级'],
  7: ['1级', '2级', '3级', '4级', '5级', '6级', '7级']
};

const FIELDS = {
  /* ---------- 发布方式 ---------- */
  publishWay: {
    id: 'publishWay', label: '发布方式', type: 'tabs', required: true,
    options: formPublishWays(),
    hint: '选择「新快捷发布」「营地ID发布」「营地扫码发布」等验号类方式时，平台验号将自动补充截图，无需您手动上传；可选项与顺序由该游戏后台配置，不同方式影响验号与上架流程'
  },
  /* ---------- 商品属性 ---------- */
  sellerTitle: {
    id: 'sellerTitle', label: '卖家说', type: 'title', maxlength: 200,
    placeholder: '补充账号亮点，如：全皮肤、可改密、秒换绑',
    hint: '后台可配置参与拼接的商品属性，填写后将拼接在留言后合并为商品标题'
  },
  totalAssets: { id: 'totalAssets', label: '总资产', type: 'number', required: true, unit: '万', placeholder: '请输入总资产（万）' },
  liquidAssets: { id: 'liquidAssets', label: '流动资产', type: 'number', unit: '万', placeholder: '请输入流动资产（万）' },
  hafCoin: { id: 'hafCoin', label: '哈夫币', type: 'number', required: true, unit: 'W', hint: '注意单位是万不是 k，1 万 = 10k', placeholder: '请输入哈夫币（万）' },
  actionLevel: { id: 'actionLevel', label: '行动等级', type: 'number', placeholder: '请输入行动等级' },
  warehouseLevel: { id: 'warehouseLevel', label: '仓库等级', type: 'tabs', required: true, options: LEVELS[7] },
  trainingLevel: { id: 'trainingLevel', label: '训练中心等级', type: 'tabs', required: true, options: LEVELS[4] },
  stamina: { id: 'stamina', label: '体力', type: 'number', placeholder: '请输入体力值' },
  rangeLevel: { id: 'rangeLevel', label: '靶场等级', type: 'tabs', required: true, options: LEVELS[3] },
  load: { id: 'load', label: '负重', type: 'number', placeholder: '请输入负重' },
  safeBox: { id: 'safeBox', label: '安全箱', type: 'tabs', required: true, options: LEVELS[6] },
  ammoMag: { id: 'ammoMag', label: '子弹弹匣', type: 'number', placeholder: '请输入 AW 子弹弹匣数量' },
  accountSource: {
    id: 'accountSource', label: '账号来源', type: 'tabs',
    options: ['一手自用', '二手购入', '工作室', '其他'],
    hint: '选择「二手购入」时需补充购入渠道与凭证'
  },
  sourceProof: {
    id: 'sourceProof', label: '购入凭证', type: 'text',
    placeholder: '请说明购入渠道与凭证，如交易平台、订单号',
    hint: '账号来源选择「二手购入」时展示，便于核验账号来源',
    showIf: { field: 'accountSource', values: ['二手购入'] }
  },
  buyChannel: {
    id: 'buyChannel', label: '购入渠道', type: 'tabs',
    options: ['交易平台', '个人卖家', '其他'],
    hint: '账号来源选择「二手购入」时展示',
    showIf: { field: 'accountSource', values: ['二手购入'] }
  },
  channelPlatform: {
    id: 'channelPlatform', label: '交易平台名称', type: 'tabs',
    options: ['闲鱼', '转转', '淘宝', '其他'],
    hint: '购入渠道选择「交易平台」时展示，用于核验账号来源',
    showIf: { field: 'buyChannel', values: ['交易平台'] }
  },
  divingLevel: { id: 'divingLevel', label: '潜水中心等级', type: 'tabs', options: LEVELS[3] },
  commandLevel: { id: 'commandLevel', label: '指挥中心', type: 'tabs', options: LEVELS[3] },
  collectionRoom: { id: 'collectionRoom', label: '收藏室', type: 'tabs', options: ['未解锁'].concat(LEVELS[3]) },
  cleaningRoom: { id: 'cleaningRoom', label: '洗消室', type: 'tabs', options: ['未解锁'].concat(LEVELS[3]) },
  safeBoxSkin: {
    id: 'safeBoxSkin', label: '安全箱皮肤', type: 'multi',
    options: ['无', '零号玩家', '蚀金花彩', '格赫罗斯的秘密', '守望者', '命运轮盘']
  },
  melee: {
    id: 'melee', label: '近战武器', type: 'multi', required: true,
    options: ['无', '黑伤', '赤枭', '怜悯', '影锋', '黑海', '北极星', '电锯惊魂', '信条', '龙牙', '暗星', '处刑者', '坠星者', '挽歌', '重塑']
  },
  operatorSkin: {
    id: 'operatorSkin', label: '干员皮肤', type: 'multi', required: true,
    options: ['无', '银翼-露雷之息', '牧羊人-安魂', '乌鲁鲁-狂怒', '威龙-凌霄戍卫', '红狼-蚀金玫瑰', '骇爪-维什戴尔', '蛊-能天使·午夜邮差', '露娜-黑·天际线', '骇爪-水墨云图', '威龙-飞虎', '威龙-壮志凌云', '蜂医-危险物质', '牧羊人-街头之王', '威龙-铁面判官', '威龙-蛟龙特战队', '乌鲁鲁-黑鹰坠落', '红狼-黑鹰坠落', '蜂医-黑鹰坠落', '无名-夜鹰', '深蓝-不破誓约', '蜂医-医生', '疾风-西部往事', '骇爪-骇客少女', '露娜-霜白之誓', '银翼-苍穹疾风', '乌鲁鲁-沙漠之狐', '蛊-幽灵行动', '疾风-雪原迷影', '深蓝-深海利刃']
  },
  collectionSkin: {
    id: 'collectionSkin', label: '典藏外观', type: 'multi',
    options: ['无', 'K437-王者', '腾龙-气象', 'AUG-气象', 'M4A1-棱镜', 'Vector-美杜莎', 'SCAR-H-电', 'K416-命运', 'QBZ95-1', 'M7-棱镜攻', 'M250-电玩', 'MP7-电玩高', 'KC17-造物', 'AS Val-悬', 'AKM-群星', 'MK4-疾光魅', 'M16A4-星空', 'ACE 31-赤焰', 'AKS-74-极地', 'PKM-钢铁咆哮', 'SR-25-猎鹰', 'M700-孤狼', 'R93-幽灵', 'M870-暗潮', 'S12K-雷鸣', 'QBZ95-3-青花', 'MP5-幻影', 'P90-蜂群', 'QC171-苍穹', 'JS9-深海']
  },
  /* 日期选择字段样式：输入框 + 日历图标，点击图标展开月历浮层，参考「月卡到期时间」 */
  monthCardExpire: {
    id: 'monthCardExpire', label: '月卡到期时间', type: 'date', required: true,
    placeholder: '请输入月卡到期时间',
    hint: '点击日历图标选择月卡到期日期，也可直接输入；到期时间影响买家对账号剩余价值的判断'
  },

  /* ---------- 交易信息 ---------- */
  price: {
    id: 'price', label: '卖多少钱', type: 'money', required: true, placeholder: '请设置价格',
    hint: '平台收取 5% 服务费，最低 ¥1',
    hintLink: { text: '查看服务费规则', href: 'https://www.7881.com' }
  },
  valueAddedService: {
    id: 'valueAddedService', label: '增值服务', type: 'multi',
    options: ['支持人脸包赔']
  },

  /* ---------- 账号信息 ---------- */
  gameAccount: {
    id: 'gameAccount', label: '游戏账号', type: 'text', required: true, placeholder: '请输入游戏账号',
    hint: '账号务必如实填写，虚假填写可能导致检测失败、影响上架',
    hintLink: { text: '查看账号发布规范', href: 'https://www.7881.com' }
  },
  gamePassword: { id: 'gamePassword', label: '游戏密码', type: 'password', required: true, placeholder: '请输入游戏密码', hint: '密码仅用于平台验号，全程加密存储' },
  campUserId: {
    id: 'campUserId', label: '营地ID', type: 'text', required: true, onlyMode: 'campId',
    placeholder: '请输入营地ID，如 88990011',
    hint: '用于查询该营地ID下的游戏角色，查询不到时请检查后修改'
  },

  /* ---------- 卖家信息 ---------- */
  phone: { id: 'phone', label: '联系手机', type: 'tel', required: true, placeholder: '请输入 11 位手机号' },
  qq: { id: 'qq', label: '联系 QQ', type: 'text', placeholder: '请输入 QQ 号' },
  tradeTime: {
    id: 'tradeTime', label: '方便交易时间', type: 'tabs', required: true, advanced: true,
    options: ['全天', '08:00-24:00', '09:00-22:00', '12:00-24:00', '10:00-次日1点', '08:00-20:00', '01:00-08:00', '自定义']
  },
  /* ---------- 更多信息 ---------- */
  designatedBuyer: {
    id: 'designatedBuyer', label: '指定买家购买', type: 'tabs', required: true, advanced: true,
    options: ['是', '否'],
    hint: '指定买家购买商品有效期为 30 分钟'
  },
  tradeSecret: {
    id: 'tradeSecret', label: '交易暗码', type: 'text', required: true, advanced: true,
    placeholder: '请输入交易暗码',
    hint: '指定买家购买选择「是」时需填写',
    showIf: { field: 'designatedBuyer', values: ['是'] }
  },
  acceptBargain: {
    id: 'acceptBargain', label: '是否接受议价', type: 'tabs', required: true, advanced: true,
    options: ['接受', '不接受'],
    hint: '开启议价，商品更容易出售哦~'
  },
  acceptRecycle: {
    id: 'acceptRecycle', label: '是否接受回收', type: 'tabs', required: true, advanced: true,
    options: ['是', '否']
  },
  validityPeriod: {
    id: 'validityPeriod', label: '商品有效期', type: 'select', required: true, advanced: true,
    options: ['1天', '3天', '7天', '15天', '20天', '30天']
  },
  publishScope: {
    id: 'publishScope', label: '发布范围', type: 'tabs', required: true, advanced: true,
    options: ['所有销售渠道', '仅本平台'],
    hint: '平台支持将您本次发布的商品信息同步到各个合作渠道进行出售，让您的商品更快成交。'
  },
  fundTransfer: {
    id: 'fundTransfer', label: '资金转移到', type: 'tabs', required: true, advanced: true,
    options: ['银行卡', '7881账户'],
    hint: '交易成功后，资金将自动转入您指定的账户'
  }
};

/* 后台配置：参与商品标题拼接的商品属性（label 为拼接展示名，unit 可选） */
const TITLE_FIELDS = [
  { id: 'operatorSkin', label: '干员皮肤' },
  { id: 'melee', label: '近战武器' },
  { id: 'totalAssets', label: '总资产', unit: '万' },
  { id: 'warehouseLevel', label: '仓库等级' }
];

/* 多选项的子选项：type 为 single（单选）或 multi（多选） */
const SUB_OPTIONS = {
  operatorSkin: {
    '红狼-蚀金玫瑰': {
      label: '红狼-蚀金玫瑰 · 款式', type: 'single', required: true,
      options: ['标准版', '典藏版', '典藏版 + 挂饰']
    },
    '骇爪-维什戴尔': {
      label: '骇爪-维什戴尔 · 附带部件', type: 'multi',
      options: ['挂饰', '名片', '喷漆', '专属动作']
    },
    '蛊-能天使·午夜邮差': {
      label: '蛊-能天使·午夜邮差 · 附带内容', type: 'multi',
      options: ['挂饰', '名片', '喷漆', '专属动作', '语音包', '待机动作', '终结动作', '姿势卡', '背景音乐', '头像框', '臂章', '武器挂饰', '降落伞皮肤', '表情包', '贴纸', '坠饰', '进场动画', '击杀图标']
    }
  },
  melee: {
    '怜悯': {
      label: '怜悯 · 磨损状态', type: 'single',
      options: ['崭新', '略有磨损']
    }
  },
  collectionSkin: {
    'M4A1-棱镜': {
      label: 'M4A1-棱镜 · 附加内容', type: 'multi',
      options: ['挂饰', '签名']
    }
  }
};

/* 后台配置：商品属性字段展示顺序（按 id 排列，卖家说默认在末位） */
const VERTICAL_ORDER = [
  'totalAssets', 'liquidAssets', 'hafCoin', 'actionLevel',
  'warehouseLevel', 'trainingLevel', 'stamina', 'rangeLevel',
  'load', 'safeBox', 'ammoMag', 'accountSource', 'buyChannel', 'channelPlatform', 'sourceProof',
  'divingLevel', 'commandLevel', 'collectionRoom', 'cleaningRoom',
  'safeBoxSkin', 'melee', 'operatorSkin', 'collectionSkin', 'monthCardExpire',
  'sellerTitle'
];

/* 分区模块展示顺序（按分区 key 排列）：前台固定设计，本期暂不支持后台配置修改 */
const SECTION_ORDER = ['publish', 'vertical', 'trade', 'account', 'seller'];

/* 后台配置：发布后的验号方式
   campId   营地ID查询角色 → 确认后发布
   xiaosuan 授权小算登录游戏，截图与商品属性 OCR 后回填
   direct   直接提交，无需查询/授权
   needXiaosuan：营地ID确认角色后是否仍需授权小算验号
   queryFail：原型控制台模拟「授权查询 / 营地ID查询失败」 */
const PUBLISH_FLOW = {
  mode: 'campId',
  needXiaosuan: true,
  queryFail: false,
  authFail: false
};

/* 后台配置：需要授权验号的发布方式（授权后可估价） */
const ESTIMATE_ENABLED = true; // 游戏维度：是否展示平台估价参考（与前置授权是否生效无关）
const ESTIMATE_VALUE = 3280;   // 原型 mock：单值参考估价

/* 原型 mock：卖家账户是否已绑定银行卡（false 用于演示「资金转移到银行卡」时的未设置提现账户提醒） */
const BANK_ACCOUNT_BOUND = false;

/* 营地ID查询到的角色（mock） */
const CAMP_ROLES = [
  { name: 'Jiseu', server: '苹果QQ区', level: '行动等级 60', lv: 'Lv.60' },
  { name: '三角洲老玩家', server: '苹果QQ区', level: '行动等级 42', lv: 'Lv.42' },
  { name: '摸金校尉', server: '安卓QQ区', level: '行动等级 18', lv: 'Lv.18' }
];

/* 后台配置：上传截图是否必填（仅由该开关决定，与发布方式是否自动补图无关） */
const MEDIA_UPLOAD_REQUIRED = true;

/* 后台配置：格式提示与示例参考提示文案（前台固定展示，不随场景变化） */
const MEDIA_FORMAT_HINT = '支持 JPG、JPEG、PNG，单张不超过 10M，最多 100 张';
const MEDIA_SAMPLE_HINT = '示例参考：请按以下示例拍摄，保证画面清晰、信息完整';

/* 后台配置：价格允许区间（前台价格输入框失焦即校验并即时提示） */
const PRICE_MIN = 1;
const PRICE_MAX = 1000000;

const GROUPS = [
  {
    key: 'publish',
    name: '发布方式',
    short: '发布方式',
    desc: '选择本次商品的发布方式，选定后按该方式走验号与上架流程；可选项由该游戏后台配置。',
    fields: [FIELDS.publishWay]
  },
  {
    key: 'vertical',
    name: '商品属性',
    short: '商品属性',
    desc: '三角洲行动账号的游戏资产与养成进度，填写越完整越容易促成交易。',
    fields: VERTICAL_ORDER.map(function (id) { return FIELDS[id]; })
  },
  {
    key: 'trade',
    name: '交易信息',
    short: '价格',
    desc: '设置商品售价，价格与手续费在提交前会再次确认。',
    fields: [FIELDS.price, FIELDS.valueAddedService]
  },
  {
    key: 'account',
    name: '账号信息',
    short: '账号',
    desc: '用于平台验号与交付，请如实填写；密码默认隐藏。',
    fields: [FIELDS.gameAccount, FIELDS.gamePassword, FIELDS.campUserId]
  },
  {
    key: 'seller',
    name: '卖家信息',
    short: '卖家',
    desc: '用于交易联系与订单通知，仅对交易相关方展示。',
    fields: [
      FIELDS.phone, FIELDS.qq, FIELDS.tradeTime,
      FIELDS.designatedBuyer, FIELDS.tradeSecret, FIELDS.acceptBargain, FIELDS.acceptRecycle,
      FIELDS.validityPeriod, FIELDS.publishScope, FIELDS.fundTransfer
    ]
  }
];

const FIELD_GROUP = {};
GROUPS.forEach(function (g) {
  g.fields.forEach(function (f) { FIELD_GROUP[f.id] = g; });
});

/* 演示初始值：保留少量必填为空，便于查看校验效果 */
const DEMO_VALUES = {
  sellerTitle: '全皮肤，可改密，秒换绑',
  publishWay: '营地ID发布',
  totalAssets: '680',
  liquidAssets: '120',
  hafCoin: '320',
  actionLevel: '60',
  warehouseLevel: '7级',
  trainingLevel: '4级',
  stamina: '100',
  rangeLevel: '3级',
  load: '45',
  safeBox: '6级',
  ammoMag: '120',
  accountSource: '一手自用',
  divingLevel: '3级',
  commandLevel: '3级',
  collectionRoom: '3级',
  cleaningRoom: '2级',
  safeBoxSkin: ['零号玩家'],
  melee: ['怜悯', '信条'],
  operatorSkin: ['牧羊人-街头之王', '红狼-蚀金玫瑰'],
  collectionSkin: ['M4A1-棱镜'],
  subs: {
    operatorSkin: { '红狼-蚀金玫瑰': '典藏版' },
    melee: { '怜悯': '崭新' }
  },
  price: '1280',
  valueAddedService: [],
  phone: '17851102901',
  qq: '231213',
  tradeTime: '全天',
  tradeStart: '10:00',
  tradeEnd: '22:00',
  designatedBuyer: '否',
  acceptBargain: '接受',
  acceptRecycle: '是',
  validityPeriod: '20天',
  publishScope: '所有销售渠道',
  fundTransfer: '7881账户',
  gameAccount: '',
  gamePassword: '',
  campUserId: '88990011',
  agreement: false
};

/* 两张演示截图（内联 SVG，不依赖外网资源） */
function demoShot(title, from, to) {
  const svg = '<svg xmlns="http://www.w3.org/2000/svg" width="320" height="200">' +
    '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1">' +
    '<stop offset="0" stop-color="' + from + '"/><stop offset="1" stop-color="' + to + '"/>' +
    '</linearGradient></defs>' +
    '<rect width="320" height="200" fill="url(#g)"/>' +
    '<rect x="16" y="16" width="120" height="8" rx="4" fill="rgba(255,255,255,.35)"/>' +
    '<rect x="16" y="36" width="200" height="6" rx="3" fill="rgba(255,255,255,.18)"/>' +
    '<rect x="16" y="150" width="88" height="28" rx="6" fill="rgba(0,0,0,.35)"/>' +
    '<text x="28" y="169" font-size="13" fill="#fff" font-family="sans-serif">' + title + '</text>' +
    '</svg>';
  return 'data:image/svg+xml;charset=UTF-8,' + encodeURIComponent(svg);
}

const DEMO_MEDIA = [
  { id: 'm1', name: '资产总览', src: demoShot('资产总览', '#243447', '#4c6b8a') },
  { id: 'm2', name: '特勤处', src: demoShot('特勤处', '#3a2a38', '#8a5a3c') }
];
