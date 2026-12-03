/**
 * Sub-Store 节点净化与出入口格式化脚本 (v6 完整交付版)
 * 适用链路：GitHub Raw 直链 -> Sub-Store 远程脚本 -> Loon 远程订阅
 *
 * 架构分层：
 *   1. Config Layer   : 配置定义、参数解析 ($arguments)、布尔/枚举校验
 *   2. Rules Layer    : 国家/地区、城市、线路品牌、运营商、等级、倍率、协议映射规则表
 *   3. Extractor Layer: 垃圾节点过滤、名称清洗、存量出入口解析、属性提取
 *   4. Probe Layer    : 入口 IP/GEO 查询 + HTTP META 真实出口探测（并发队列 + 超时控制）
 *   5. Pipeline Layer : 过滤 -> 探测 -> 去重 -> 排序 -> 分组编号 -> 格式化输出
 *
 * 支持参数 ($arguments / URL #参数):
 *   - name: 机场前缀名 (支持 URL Encode)
 *   - nowrap: true/false，前缀是否不使用「」包裹（默认 false）
 *   - mergeproto: true/false，同节点多协议去重合并（默认 false）
 *   - hyfirst: true/false，Hy2 优先于 AnyTLS（默认 false）
 *   - noproto: true/false，是否隐藏协议后缀（默认 true 隐藏）
 *   - city: true/false，是否显示城市名（默认 true）
 *   - probe: true/false，是否开启入口 GEO 与 HTTP META 出口探测（默认 true）
 *   - entrymode: full | entry | diff | off（默认 diff）
 *   - metaapi: 自定义 HTTP META 地址（可选）
 *   - emptyfallback: true/false，筛选后无节点时是否回退返回原始 proxies（默认 false 返回 []）
 */

// ============================================================================
// 1. Config Layer
// ============================================================================

const DEFAULT_CONFIG = Object.freeze({
  airportPrefix: '',
  prefixLeft: '「',
  prefixRight: '」 ',
  noWrap: false,
  allowedProtos: ['anytls', 'hysteria2'],
  mergeProto: false,
  hyFirst: false,
  showProto: false,
  showCity: true,
  enableProbe: true,
  entryMode: 'diff', // 'full' | 'entry' | 'diff' | 'off'
  metaApi: '',
  probeConcurrency: 6,
  probeTimeoutMs: 2600,
  maxGeoHosts: 80,
  citySeparator: '·',
  emptyFallback: false,
  hideSingleIndex: true,
  tagSeparator: ' · ',
  junkKeywords: [
    '剩余流量', '可用流量', '已用流量', '流量重置', '套餐到期', '到期时间',
    '距离下次重置', '重置时间', '官网', '网址', '导航', '防失联',
    'TG群', '频道', '公告', '过期', '更新订阅'
  ],
  tierList: [
    '家宽', '住宅', 'IEPL', 'IPLC', '专线', 'GIA', '软银', 'BGP',
    'Ultra', 'Max', 'Plus', 'Pro', 'VIP', 'SVIP', 'Lite', 'Mini'
  ],
  countryOrder: [
    '香港', '台湾', '日本', '新加坡', '美国', '韩国',
    '英国', '德国', '荷兰', '加拿大', '澳大利亚'
  ]
});

function parseBool(val, fallback = false) {
  if (val === undefined || val === null || val === '') return fallback;
  if (typeof val === 'boolean') return val;
  const s = String(val).trim().toLowerCase();
  if (['1', 'true', 'yes', 'on'].includes(s)) return true;
  if (['0', 'false', 'no', 'off'].includes(s)) return false;
  return fallback;
}

function parseConfig() {
  const args = (typeof $arguments !== 'undefined' && $arguments && typeof $arguments === 'object')
    ? $arguments
    : {};
  const cfg = Object.assign({}, DEFAULT_CONFIG);

  if (args.name !== undefined && args.name !== '') {
    try {
      cfg.airportPrefix = decodeURIComponent(String(args.name)).trim();
    } catch (e) {
      cfg.airportPrefix = String(args.name).trim();
    }
  }

  cfg.noWrap = parseBool(args.nowrap, cfg.noWrap);
  cfg.mergeProto = parseBool(args.mergeproto, cfg.mergeProto);
  cfg.hyFirst = parseBool(args.hyfirst, cfg.hyFirst);
  cfg.showCity = parseBool(args.city, cfg.showCity);
  cfg.enableProbe = parseBool(args.probe, cfg.enableProbe);
  cfg.emptyFallback = parseBool(args.emptyfallback, cfg.emptyFallback);

  if (args.entrymode !== undefined && args.entrymode !== '') {
    const mode = String(args.entrymode).trim().toLowerCase();
    if (['full', 'entry', 'diff', 'off'].includes(mode)) {
      cfg.entryMode = mode;
    }
  }

  if (args.metaapi !== undefined && args.metaapi !== '') {
    cfg.metaApi = String(args.metaapi).trim().replace(/\/+$/, '');
  }

  if (args.noproto !== undefined && args.noproto !== '') {
    cfg.showProto = !parseBool(args.noproto, true);
  }

  return cfg;
}

// ============================================================================
// 2. Rules Layer
// ============================================================================

const COUNTRY_RULES = [
  { regex: /(?:^|[^a-z0-9])(?:hk|hong\s*kong)(?:[^a-z0-9]|$)|香港|狗妈|懒猫global/i, name: '香港', flag: '🇭🇰', short: '港' },
  { regex: /(?:^|[^a-z0-9])(?:tw|taiwan|taipei|kaohsiung)(?:[^a-z0-9]|$)|台湾|台北|高雄|hinet/i, name: '台湾', flag: '🇹🇼', short: '台' },
  { regex: /(?:^|[^a-z0-9])(?:jp|japan|tokyo|tyo|nrt|osaka|kix)(?:[^a-z0-9]|$)|日本|东京|大阪|软银/i, name: '日本', flag: '🇯🇵', short: '日' },
  { regex: /(?:^|[^a-z0-9])(?:sg|singapore|sin)(?:[^a-z0-9]|$)|新加坡|狮城/i, name: '新加坡', flag: '🇸🇬', short: '新' },
  { regex: /(?:^|[^a-z0-9])(?:us|usa|america|united\s*states|la|lax|los\s*angeles|sjc|san\s*jose|sea|seattle|nyc|new\s*york|ewr|dfw|dallas|texas|ord|chicago|iad|ashburn|virginia|mia|miami|phx|phoenix|slc|pdx|portland|atl|atlanta|sfo|silicon\s*valley|fremont|santa\s*clara|buffalo)(?:[^a-z0-9]|$)|美国|洛杉矶|圣何塞|硅谷|旧金山|弗里蒙特|圣克拉拉|西雅图|纽约|达拉斯|德州|芝加哥|阿什本|弗吉尼亚|迈阿密|凤凰城|盐湖城|波特兰|亚特兰大|水牛城/i, name: '美国', flag: '🇺🇸', short: '美' },
  { regex: /(?:^|[^a-z0-9])(?:kr|korea|seoul|icn)(?:[^a-z0-9]|$)|韩国|首尔|春川/i, name: '韩国', flag: '🇰🇷', short: '韩' },
  { regex: /(?:^|[^a-z0-9])(?:uk|gb|britain|united\s*kingdom|london|lhr|manchester)(?:[^a-z0-9]|$)|英国|伦敦|曼彻斯特/i, name: '英国', flag: '🇬🇧', short: '英' },
  { regex: /(?:^|[^a-z0-9])(?:de|germany|frankfurt|fra|berlin)(?:[^a-z0-9]|$)|德国|法兰克福|柏林/i, name: '德国', flag: '🇩🇪', short: '德' },
  { regex: /(?:^|[^a-z0-9])(?:nl|netherlands|amsterdam|ams)(?:[^a-z0-9]|$)|荷兰|阿姆斯特丹/i, name: '荷兰', flag: '🇳🇱', short: '荷' },
  { regex: /(?:^|[^a-z0-9])(?:ca|canada|toronto|yyz|vancouver|yvr|montreal)(?:[^a-z0-9]|$)|加拿大|多伦多|温哥华|蒙特利尔/i, name: '加拿大', flag: '🇨🇦', short: '加' },
  { regex: /(?:^|[^a-z0-9])(?:au|australia|sydney|syd|melbourne|mel)(?:[^a-z0-9]|$)|澳大利亚|悉尼|墨尔本/i, name: '澳大利亚', flag: '🇦🇺', short: '澳' },
  { regex: /(?:^|[^a-z0-9])(?:cn|china)(?:[^a-z0-9]|$)|中国|广州|深圳|上海|北京|东莞|佛山|杭州|成都|武汉|南京|苏州|厦门|福州|青岛|济南|郑州|长沙|重庆|天津/i, name: '中国', flag: '🇨🇳', short: '中' }
];

const CITY_RULES = [
  // 美国
  { regex: /(?:^|[^a-z0-9])(?:la|lax|los\s*angeles|el\s*segundo|ontario|walnut|covina|pasadena)(?:[^a-z0-9]|$)|洛杉矶/i, name: '洛杉矶', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:sjc|san\s*jose|silicon\s*valley|santa\s*clara|fremont|sunnyvale|milpitas)(?:[^a-z0-9]|$)|圣何塞|硅谷|弗里蒙特|圣克拉拉/i, name: '圣何塞', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:sfo|san\s*francisco|oakland)(?:[^a-z0-9]|$)|旧金山/i, name: '旧金山', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:sea|seattle|bellevue|tacoma)(?:[^a-z0-9]|$)|西雅图/i, name: '西雅图', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:nyc|new\s*york|ewr|newark|secaucus|jersey\s*city)(?:[^a-z0-9]|$)|纽约/i, name: '纽约', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:dfw|dallas|texas|houston|austin)(?:[^a-z0-9]|$)|达拉斯|德州|休斯顿/i, name: '达拉斯', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:ord|chicago|elk\s*grove)(?:[^a-z0-9]|$)|芝加哥/i, name: '芝加哥', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:iad|ashburn|virginia|manassas|reston)(?:[^a-z0-9]|$)|阿什本|弗吉尼亚/i, name: '阿什本', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:mia|miami|fort\s*lauderdale)(?:[^a-z0-9]|$)|迈阿密/i, name: '迈阿密', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:phx|phoenix|mesa|tempe)(?:[^a-z0-9]|$)|凤凰城/i, name: '凤凰城', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:slc|salt\s*lake)(?:[^a-z0-9]|$)|盐湖城/i, name: '盐湖城', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:pdx|portland|hillsboro)(?:[^a-z0-9]|$)|波特兰/i, name: '波特兰', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:atl|atlanta)(?:[^a-z0-9]|$)|亚特兰大/i, name: '亚特兰大', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:buf|buffalo)(?:[^a-z0-9]|$)|水牛城|布法罗/i, name: '水牛城', country: '美国' },
  // 亚太
  { regex: /(?:^|[^a-z0-9])(?:tokyo|tyo|nrt|chiba|saitama)(?:[^a-z0-9]|$)|东京/i, name: '东京', country: '日本' },
  { regex: /(?:^|[^a-z0-9])(?:osaka|kix)(?:[^a-z0-9]|$)|大阪/i, name: '大阪', country: '日本' },
  { regex: /(?:^|[^a-z0-9])(?:taipei|tpe|new\s*taipei)(?:[^a-z0-9]|$)|台北|新北/i, name: '台北', country: '台湾' },
  { regex: /(?:^|[^a-z0-9])(?:kaohsiung|khh)(?:[^a-z0-9]|$)|高雄/i, name: '高雄', country: '台湾' },
  { regex: /(?:^|[^a-z0-9])(?:seoul|icn|incheon)(?:[^a-z0-9]|$)|首尔|仁川/i, name: '首尔', country: '韩国' },
  { regex: /春川|chuncheon/i, name: '春川', country: '韩国' },
  // 欧洲
  { regex: /(?:^|[^a-z0-9])(?:london|lhr)(?:[^a-z0-9]|$)|伦敦/i, name: '伦敦', country: '英国' },
  { regex: /(?:^|[^a-z0-9])(?:frankfurt|fra)(?:[^a-z0-9]|$)|法兰克福/i, name: '法兰克福', country: '德国' },
  { regex: /(?:^|[^a-z0-9])(?:amsterdam|ams)(?:[^a-z0-9]|$)|阿姆斯特丹/i, name: '阿姆斯特丹', country: '荷兰' },
  // 加澳
  { regex: /(?:^|[^a-z0-9])(?:toronto|yyz)(?:[^a-z0-9]|$)|多伦多/i, name: '多伦多', country: '加拿大' },
  { regex: /(?:^|[^a-z0-9])(?:vancouver|yvr)(?:[^a-z0-9]|$)|温哥华/i, name: '温哥华', country: '加拿大' },
  { regex: /(?:^|[^a-z0-9])(?:sydney|syd)(?:[^a-z0-9]|$)|悉尼/i, name: '悉尼', country: '澳大利亚' },
  { regex: /(?:^|[^a-z0-9])(?:melbourne|mel)(?:[^a-z0-9]|$)|墨尔本/i, name: '墨尔本', country: '澳大利亚' },
  // 国内常见入口城市
  { regex: /guangzhou|广州/i, name: '广州', country: '中国' },
  { regex: /shenzhen|深圳/i, name: '深圳', country: '中国' },
  { regex: /shanghai|上海/i, name: '上海', country: '中国' },
  { regex: /beijing|北京/i, name: '北京', country: '中国' },
  { regex: /dongguan|东莞/i, name: '东莞', country: '中国' },
  { regex: /foshan|佛山/i, name: '佛山', country: '中国' },
  { regex: /hangzhou|杭州/i, name: '杭州', country: '中国' },
  { regex: /chengdu|成都/i, name: '成都', country: '中国' },
  { regex: /wuhan|武汉/i, name: '武汉', country: '中国' },
  { regex: /nanjing|南京/i, name: '南京', country: '中国' },
  { regex: /suzhou|苏州/i, name: '苏州', country: '中国' },
  { regex: /xiamen|厦门/i, name: '厦门', country: '中国' }
];

const LINE_BRANDS = [
  { regex: /(?:^|[^a-z0-9])(?:fron|blossom|sixtynet)(?:[^a-z0-9]|$)|家宽|住宅/i, label: '家宽', rank: 1 },
  { regex: /(?:^|[^a-z0-9])(?:bwh|bandwagon)(?:[^a-z0-9]|$)|瓦工/i, label: 'BWH瓦工', rank: 2 },
  { regex: /(?:^|[^a-z0-9])dmit(?:[^a-z0-9]|$)|大妈/i, label: 'DMIT大妈', rank: 3 },
  { regex: /(?:^|[^a-z0-9])(?:lightlayer|ll)(?:[^a-z0-9]|$)/i, label: 'LightLayer', rank: 4 },
  { regex: /(?:^|[^a-z0-9])(?:raksmart|rak)(?:[^a-z0-9]|$)/i, label: 'RakSmart·单向', rank: 5 },
  { regex: /(?:^|[^a-z0-9])4837(?:[^a-z0-9]|$)/i, label: '4837备用', rank: 9 }
];

const ISP_RULES = [
  { regex: /chinamobile|mobile|移动|cmnet/i, label: '移动' },
  { regex: /chinanet|telecom|电信|ctnet/i, label: '电信' },
  { regex: /unicom|联通|cncgroup/i, label: '联通' },
  { regex: /bgp/i, label: 'BGP' },
  { regex: /alibaba|aliyun|阿里/i, label: '阿里' },
  { regex: /tencent|腾讯/i, label: '腾讯' },
  { regex: /cloudflare/i, label: 'CF' },
  { regex: /amazon|aws/i, label: 'AWS' },
  { regex: /google/i, label: 'GCP' },
  { regex: /digitalocean/i, label: 'DO' },
  { regex: /bandwagon|it7/i, label: 'BWH' },
  { regex: /dmit/i, label: 'DMIT' }
];

const PROTO_MAP = {
  anytls: 'AnyTLS',
  hysteria2: 'Hy2'
};

// ============================================================================
// 3. Extractor Layer
// ============================================================================

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function isJunkNode(rawName, junkKeywords) {
  return junkKeywords.some(kw => rawName.includes(kw));
}

function cleanNodeName(raw) {
  if (!raw || typeof raw !== 'string') return '';
  return raw
    .replace(/\s*\d+(?:\.\d+)?\s*[KMGT]?B\s*📊.*$/i, '')
    .replace(/\s*\d+\s*天\s*⏳.*$/i, '')
    .replace(/\b[a-z][a-z0-9-]*(?:\.[a-z0-9-]+)+(?::\d{1,5})?\b/gi, ' ')
    .replace(/\b(Ultra|Max|Plus|Pro|VIP|SVIP|Lite|Mini|IEPL|IPLC|GIA|BGP)(?:[-_\s]+[A-Za-z0-9]+.*|\d+.*)$/i, '$1')
    .replace(/(?:[-_][A-Za-z0-9]{5,10})?(?:[-_](?:anytls|hy2|hysteria2|vless|trojan|vmess|ss|ssr))\b.*$/gi, '')
    .replace(/[\[\(【（]\s*[\)\]】）]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function parsePreExistingMeta(rawName, proxy) {
  let entry = '';
  let exitText = '';

  if (proxy && typeof proxy === 'object') {
    if (proxy._exitCity || proxy._exitCountry) {
      exitText = `${proxy._exitCountry || ''} ${proxy._exitCity || ''}`.trim();
    }
    if (proxy._entryCity || proxy._entryISP) {
      entry = `${proxy._entryCity || ''}${proxy._entryISP || ''}`.trim();
    }
  }

  const arrowMatch = rawName.match(/(?:入口|入)[:：]?\s*([^\]\)→>-]+?)\s*(?:->|→|>)\s*(?:出口|出|落地)[:：]?\s*([^\]\)]+)/i);
  if (arrowMatch) {
    if (!entry) entry = arrowMatch[1].trim();
    if (!exitText) exitText = arrowMatch[2].trim();
  } else {
    const exitOnly = rawName.match(/(?:出口|出|落地)[:：]\s*([^\]\)|]+)/i);
    if (exitOnly && !exitText) {
      exitText = exitOnly[1].trim();
    }
  }

  return { entry, exitText };
}

function detectCountry(text) {
  for (let i = 0; i < COUNTRY_RULES.length; i++) {
    if (COUNTRY_RULES[i].regex.test(text)) {
      return {
        name: COUNTRY_RULES[i].name,
        flag: COUNTRY_RULES[i].flag,
        short: COUNTRY_RULES[i].short
      };
    }
  }
  return { name: '其他', flag: '🌐', short: '其他' };
}

function detectCity(text, countryName) {
  for (let i = 0; i < CITY_RULES.length; i++) {
    const rule = CITY_RULES[i];
    if (rule.regex.test(text)) {
      if (countryName && countryName !== '其他' && rule.country && rule.country !== countryName) {
        continue;
      }
      return rule.name;
    }
  }
  return '';
}

function detectLineBrand(cleanName, hostText) {
  const text = `${cleanName} ${hostText || ''}`;
  for (let i = 0; i < LINE_BRANDS.length; i++) {
    if (LINE_BRANDS[i].regex.test(text)) {
      return LINE_BRANDS[i];
    }
  }
  return { label: '', rank: 6 };
}

function simplifyISP(ispRaw) {
  const s = String(ispRaw || '');
  if (!s) return '';
  for (let i = 0; i < ISP_RULES.length; i++) {
    if (ISP_RULES[i].regex.test(s)) return ISP_RULES[i].label;
  }
  return '';
}

function extractTiers(cleanName, tierList, brandLabel) {
  const found = [];
  for (let i = 0; i < tierList.length; i++) {
    const kw = tierList[i];
    const isAscii = /^[a-zA-Z0-9]+$/.test(kw);
    const re = isAscii
      ? new RegExp('(?:^|[^a-zA-Z0-9])' + escapeRegex(kw) + '(?:[^a-zA-Z0-9]|$)', 'i')
      : new RegExp(escapeRegex(kw), 'i');
    if (re.test(cleanName) && !found.includes(kw)) {
      found.push(kw);
    }
  }
  if (brandLabel === '家宽' && !found.includes('家宽')) {
    found.unshift('家宽');
  }
  return found;
}

function extractRate(cleanName) {
  const m = cleanName.match(/(?:^|[\s\[(|【-])([0-9]+(?:\.[0-9]+)?)\s*(?:x|X|倍)(?:$|[\s\])|】-])/);
  if (!m) return '';
  const val = parseFloat(m[1]);
  if (Number.isNaN(val) || val === 1) return '';
  return val + 'x';
}

function getTierRank(tiers) {
  if (!tiers || tiers.length === 0) return 50;
  const joined = tiers.join(' ');
  if (/家宽|住宅/i.test(joined)) return 1;
  if (/IEPL|IPLC|专线|GIA|软银/i.test(joined)) return 2;
  if (/Ultra/i.test(joined)) return 3;
  if (/Max/i.test(joined)) return 4;
  if (/Plus/i.test(joined)) return 5;
  if (/Pro/i.test(joined)) return 6;
  if (/VIP|SVIP/i.test(joined)) return 7;
  return 20;
}

function extractNodeContext(proxy, cfg) {
  const type = String(proxy.type || '').toLowerCase();
  if (!cfg.allowedProtos.includes(type)) return null;

  const rawName = String(proxy.name || '');
  if (isJunkNode(rawName, cfg.junkKeywords)) return null;

  const pre = parsePreExistingMeta(rawName, proxy);
  const clean = cleanNodeName(rawName);
  if (!clean && !pre.exitText) return null;

  const serverHost = String(proxy.server || '').trim();
  const sniHost = String(proxy.sni || proxy.servername || '').trim();
  const textSource = pre.exitText
    ? `${pre.exitText} ${clean} ${serverHost} ${sniHost}`
    : `${clean} ${serverHost} ${sniHost}`;

  const country = detectCountry(textSource);
  const city = cfg.showCity ? detectCity(textSource, country.name) : '';
  const brand = detectLineBrand(clean, `${serverHost} ${sniHost}`);
  const tiers = extractTiers(clean, cfg.tierList, brand.label);
  const rate = extractRate(clean);

  return {
    proxy,
    type,
    cleanName: clean,
    serverHost,
    sniHost,
    preExitText: pre.exitText,
    country,
    city,
    entryLabel: pre.entry || '',
    exitLabel: '',
    brand,
    tiers,
    rate,
    tierRank: getTierRank(tiers)
  };
}

// ============================================================================
// 4. Probe Layer
// ============================================================================

async function httpRequestJson(options) {
  const { url, method = 'GET', headers = {}, body = null, timeoutMs = 2600 } = options;

  if (typeof fetch === 'function') {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => {
      if (controller) controller.abort();
    }, timeoutMs);
    try {
      const fetchOpts = {
        method,
        headers,
        signal: controller ? controller.signal : undefined
      };
      if (body !== null) {
        fetchOpts.body = typeof body === 'string' ? body : JSON.stringify(body);
      }
      const res = await fetch(url, fetchOpts);
      clearTimeout(timer);
      if (!res.ok) return null;
      return await res.json();
    } catch (e) {
      clearTimeout(timer);
      return null;
    }
  }

  if (typeof $httpClient !== 'undefined' && $httpClient) {
    const fn = method.toUpperCase() === 'POST' ? $httpClient.post : $httpClient.get;
    if (typeof fn === 'function') {
      return new Promise((resolve) => {
        let settled = false;
        const timer = setTimeout(() => {
          if (!settled) {
            settled = true;
            resolve(null);
          }
        }, timeoutMs);
        try {
          fn.call($httpClient, {
            url,
            headers,
            body: body !== null ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
            timeout: timeoutMs / 1000
          }, (err, resp, respBody) => {
            if (settled) return;
            settled = true;
            clearTimeout(timer);
            if (err || !respBody) return resolve(null);
            try {
              resolve(typeof respBody === 'string' ? JSON.parse(respBody) : respBody);
            } catch (e) {
              resolve(null);
            }
          });
        } catch (e) {
          if (!settled) {
            settled = true;
            clearTimeout(timer);
            resolve(null);
          }
        }
      });
    }
  }

  return null;
}

async function queryIpGeo(host, timeoutMs) {
  if (!host) return null;

  const d1 = await httpRequestJson({
    url: `http://ip-api.com/json/${encodeURIComponent(host)}?lang=zh-CN&fields=status,country,city,isp,query`,
    timeoutMs
  });
  if (d1 && d1.status === 'success') {
    return {
      ip: d1.query || host,
      country: d1.country || '',
      city: d1.city || '',
      isp: simplifyISP(d1.isp)
    };
  }

  const d2 = await httpRequestJson({
    url: `https://ipwho.is/${encodeURIComponent(host)}?fields=success,ip,country,city,connection`,
    timeoutMs
  });
  if (d2 && d2.success) {
    return {
      ip: d2.ip || host,
      country: d2.country || '',
      city: d2.city || '',
      isp: simplifyISP(d2.connection && d2.connection.isp)
    };
  }

  return null;
}

async function batchQueryEntryGeo(hosts, concurrency, timeoutMs, maxHosts) {
  const cache = new Map();
  const uniqueHosts = Array.from(new Set(hosts.filter(Boolean))).slice(0, maxHosts);
  if (uniqueHosts.length === 0) return cache;

  let idx = 0;
  const workers = Math.min(Math.max(1, concurrency), uniqueHosts.length);

  async function worker() {
    while (idx < uniqueHosts.length) {
      const h = uniqueHosts[idx++];
      const res = await queryIpGeo(h, timeoutMs);
      if (res) cache.set(h, res);
    }
  }

  await Promise.all(Array.from({ length: workers }, () => worker()));
  return cache;
}

async function detectMetaEndpoint(customApi, timeoutMs) {
  const candidates = [];
  if (customApi) candidates.push(customApi);
  if (typeof process !== 'undefined' && process.env && process.env.SUB_STORE_MMDB_API) {
    candidates.push(String(process.env.SUB_STORE_MMDB_API).replace(/\/+$/, ''));
  }
  candidates.push('http://127.0.0.1:9876');

  for (let i = 0; i < candidates.length; i++) {
    const base = candidates[i];
    const ping = await httpRequestJson({
      url: `${base}/version`,
      timeoutMs: Math.min(900, timeoutMs)
    });
    if (ping) return base;
  }
  return '';
}

async function probeRealExitViaMeta(metaBase, proxies, timeoutMs) {
  const exitMap = new Map();
  if (!metaBase || proxies.length === 0) return exitMap;

  const resp = await httpRequestJson({
    url: `${metaBase}/http-meta`,
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: {
      proxies,
      url: 'http://ip-api.com/json/?lang=zh-CN&fields=status,country,city,isp,query',
      timeout: timeoutMs
    },
    timeoutMs: Math.max(timeoutMs * 2, 5000)
  });

  if (!resp || !Array.isArray(resp.data)) return exitMap;

  for (let i = 0; i < resp.data.length; i++) {
    const row = resp.data[i];
    if (!row || !row.body) continue;
    try {
      const info = typeof row.body === 'string' ? JSON.parse(row.body) : row.body;
      if (info && info.status === 'success') {
        exitMap.set(i, {
          ip: info.query || '',
          country: info.country || '',
          city: info.city || '',
          isp: simplifyISP(info.isp)
        });
      }
    } catch (e) {
      // 忽略单条解析异常
    }
  }

  return exitMap;
}

function formatPointLabel(countryObj, cityStr, ispStr) {
  const cShort = countryObj && countryObj.name !== '其他' ? countryObj.short : '';
  const city = cityStr || '';
  const isp = ispStr || '';

  if (city && isp) return `${city}${isp}`;
  if (city && cShort && city !== countryObj.name) return `${cShort}·${city}`;
  if (city) return city;
  if (cShort && isp) return `${cShort}${isp}`;
  if (cShort) return cShort;
  return '';
}

async function enrichNodesWithProbe(items, cfg) {
  const stats = { entryHits: 0, realExitHits: 0 };
  if (!cfg.enableProbe || items.length === 0) return stats;

  const entryGeoMap = await batchQueryEntryGeo(
    items.map(x => x.serverHost),
    cfg.probeConcurrency,
    cfg.probeTimeoutMs,
    cfg.maxGeoHosts
  );

  const metaBase = await detectMetaEndpoint(cfg.metaApi, cfg.probeTimeoutMs);
  const realExitMap = metaBase
    ? await probeRealExitViaMeta(metaBase, items.map(x => x.proxy), cfg.probeTimeoutMs)
    : new Map();

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const eGeo = entryGeoMap.get(item.serverHost);
    let eCountry = { name: '其他', flag: '🌐', short: '' };
    let eCity = '';

    if (eGeo) {
      stats.entryHits++;
      eCountry = detectCountry(`${eGeo.country} ${eGeo.city}`);
      eCity = detectCity(`${eGeo.city} ${eGeo.country}`, eCountry.name) || eGeo.city || '';
      if (!item.entryLabel) {
        item.entryLabel = formatPointLabel(eCountry, eCity, eGeo.isp || '');
      }
    }

    const xGeo = realExitMap.get(i);
    if (xGeo && (xGeo.country || xGeo.city)) {
      stats.realExitHits++;
      const xCountry = detectCountry(`${xGeo.country} ${xGeo.city}`);
      const xCity = cfg.showCity
        ? (detectCity(`${xGeo.city} ${xGeo.country}`, xCountry.name) || xGeo.city || '')
        : '';

      if (xCountry.name !== '其他') item.country = xCountry;
      if (xCity) item.city = xCity;
      item.exitLabel = formatPointLabel(xCountry, xCity, xGeo.isp);
    } else {
      if (eCountry.name !== '其他' && item.country.name === '其他') {
        item.country = eCountry;
      }
      if (cfg.showCity && !item.city && eCity && (eCountry.name === item.country.name || item.country.name === '其他')) {
        item.city = eCity;
      }
      item.exitLabel = formatPointLabel(item.country, item.city, '');
    }
  }

  return stats;
}

// ============================================================================
// 5. Pipeline Layer (Dedup / Sort / Format)
// ============================================================================

function deduplicateNodes(items, cfg, protoOrder) {
  const dedupMap = new Map();

  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const host = item.serverHost.toLowerCase();
    const sni = item.sniHost.toLowerCase();
    const protoKey = cfg.mergeProto ? 'merged' : item.type;
    const tierKey = item.tiers.join('+');
    const fingerprint = [host, sni, item.country.name, protoKey, tierKey, item.rate].join('|');

    if (!dedupMap.has(fingerprint)) {
      dedupMap.set(fingerprint, item);
      continue;
    }

    const existing = dedupMap.get(fingerprint);
    const pNew = protoOrder.indexOf(item.type);
    const pOld = protoOrder.indexOf(existing.type);

    if (pNew !== pOld) {
      if (pNew < pOld) dedupMap.set(fingerprint, item);
    } else {
      const portNew = Number(item.proxy.port) || 99999;
      const portOld = Number(existing.proxy.port) || 99999;
      if (portNew < portOld) dedupMap.set(fingerprint, item);
    }
  }

  return Array.from(dedupMap.values());
}

function sortNodes(items, cfg, protoOrder) {
  return items.sort((a, b) => {
    const cA = cfg.countryOrder.indexOf(a.country.name);
    const cB = cfg.countryOrder.indexOf(b.country.name);
    const rankCA = cA === -1 ? 999 : cA;
    const rankCB = cB === -1 ? 999 : cB;
    if (rankCA !== rankCB) return rankCA - rankCB;

    if (a.brand.rank !== b.brand.rank) return a.brand.rank - b.brand.rank;
    if (a.tierRank !== b.tierRank) return a.tierRank - b.tierRank;

    if (a.city !== b.city) {
      if (!a.city) return 1;
      if (!b.city) return -1;
      return a.city.localeCompare(b.city, 'zh-Hans-CN');
    }

    const pA = protoOrder.indexOf(a.type);
    const pB = protoOrder.indexOf(b.type);
    if (pA !== pB) return pA - pB;

    return a.serverHost.localeCompare(b.serverHost);
  });
}

function buildRouteTag(item, entryMode) {
  if (entryMode === 'off') return '';
  const eTxt = item.entryLabel;
  const xTxt = item.exitLabel;

  if (entryMode === 'entry') {
    return eTxt ? `[入:${eTxt}]` : '';
  }
  if (entryMode === 'full') {
    if (eTxt && xTxt) return `[${eTxt}→${xTxt}]`;
    return eTxt ? `[入:${eTxt}]` : '';
  }
  // 默认 'diff'：仅当入口与出口不同（中转/跨境）时展示 [入→出]
  if (eTxt && xTxt && eTxt !== xTxt) return `[${eTxt}→${xTxt}]`;
  if (eTxt && !xTxt) return `[入:${eTxt}]`;
  return '';
}

function formatNodes(items, cfg) {
  const groupTotals = {};
  for (let i = 0; i < items.length; i++) {
    const item = items[i];
    const gKey = [
      item.country.name,
      item.brand.label,
      item.tiers.join('+'),
      item.rate,
      cfg.mergeProto ? 'merged' : item.type
    ].join('_');
    item._gKey = gKey;
    groupTotals[gKey] = (groupTotals[gKey] || 0) + 1;
  }

  const counters = {};
  let prefixStr = '';
  if (cfg.airportPrefix) {
    prefixStr = cfg.noWrap
      ? (cfg.airportPrefix + ' ')
      : (cfg.prefixLeft + cfg.airportPrefix + cfg.prefixRight);
  }

  return items.map((item) => {
    counters[item._gKey] = (counters[item._gKey] || 0) + 1;
    const total = groupTotals[item._gKey];
    const idxStr = (cfg.hideSingleIndex && total === 1)
      ? ''
      : String(counters[item._gKey]).padStart(2, '0');

    const regionStr = (cfg.showCity && item.city && item.city !== item.country.name)
      ? `${item.country.name}${cfg.citySeparator}${item.city}`
      : item.country.name;

    const brandTag = (item.brand.label && item.brand.label !== '家宽') ? item.brand.label : '';
    const protoTag = cfg.showProto ? (PROTO_MAP[item.type] || item.type.toUpperCase()) : '';
    const routeTag = buildRouteTag(item, cfg.entryMode);

    const tags = [brandTag, ...item.tiers, item.rate, routeTag, protoTag].filter(Boolean);
    const parts = [
      prefixStr + item.country.flag + ' ' + regionStr,
      idxStr,
      tags.join(cfg.tagSeparator)
    ].filter(Boolean);

    return {
      ...item.proxy,
      name: parts.join(' ').replace(/\s+/g, ' ').trim()
    };
  });
}

async function operator(proxies) {
  if (!Array.isArray(proxies) || proxies.length === 0) return proxies;

  const cfg = parseConfig();
  const protoOrder = cfg.hyFirst ? ['hysteria2', 'anytls'] : ['anytls', 'hysteria2'];

  const extracted = [];
  for (let i = 0; i < proxies.length; i++) {
    const p = proxies[i];
    if (!p || typeof p !== 'object') continue;
    const ctx = extractNodeContext(p, cfg);
    if (ctx) extracted.push(ctx);
  }

  if (extracted.length === 0) {
    return cfg.emptyFallback ? proxies : [];
  }

  const probeStats = await enrichNodesWithProbe(extracted, cfg);
  const deduped = deduplicateNodes(extracted, cfg, protoOrder);
  const sorted = sortNodes(deduped, cfg, protoOrder);
  const result = formatNodes(sorted, cfg);

  if (typeof $substore !== 'undefined' && typeof $substore.notify === 'function') {
    const statTip = cfg.enableProbe
      ? `（入口识别 ${probeStats.entryHits}｜真实出口 ${probeStats.realExitHits}）`
      : '';
    $substore.notify('节点净化完成', `原始 ${proxies.length} → 去重后 ${result.length} 个${statTip}`);
  }

  return result;
}