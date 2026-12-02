/**
 * Sub-Store 终极完全体脚本 v16.0 (Full-Featured High-Speed Edition)
 * 满血保留全部核心能力 + 极速并发架构重构：
 * 1. 双线 DoH 竞速解析 (阿里 223.5.5.5 + Cloudflare 1.1.1.1 并行竞速) + 入口域名全局前置预查
 * 2. 3大 IP 库容灾兜底 (ip-api / ipwho.is / ip.sb) + 快速失败机制，绝不因死节点卡死整体进度
 * 3. 无阻塞滑动窗口并发池 + 独立入口/节点双维缓存 + 死节点短期退避冷却
 * 4. EWMA 历史平滑延迟评分 + 容差防抖切换 (Hysteresis) + 断流健康度降权 + 底层 UDP/TFO 调优
 * 5. 三网黑底字母徽章 (🅳电信 / 🅻联通 / 🆈移动) + 智能入口折叠（告别「未知入口」与重复国旗）
 * 6. 自动剥离中间随机编号 (-CA89AA-anytls) 与末尾流量/天数尾巴，完整保留 Pro/Plus/IEPL/家宽/原生 等高价值标签
 */

// ==================== 【自定义配置区：按需修改，亦可通过 URL #参数 覆盖】 ====================
const CONFIG = {
  // 1. 命名模板
  // 国内中转示例：「肆线」 🅳上海 → 🇺🇸 美国·洛杉矶 01 Pro · 原生
  // 境外/直连示例：「肆线」 🇺🇸 美国·洛杉矶 01 Pro · 原生
  nameTemplate: '{prefix}{in_label}{flag} {country}{city_tag} {index} {tags}',

  // 2. 前置机场名包裹格式
  prefixWrapLeft: '「',
  prefixWrapRight: '」 ',
  noWrapPrefix: false,         // true = 不加 「」 括号（亦可通过 #nowrap 开启）

  // 3. 垃圾信息节点过滤（命中直接丢弃）
  junkKeywords: ['剩余流量', '套餐到期', '距离下次重置', '官网', '网址', '导航', '防失联', 'TG群', '频道', '公告', '过期', '重置', '更新订阅', '时间', '流量'],

  // 4. 原节点保留等级关键词（自动规范大小写并去重）
  tierKeywords: ['Pro', 'Plus', 'Ultra', 'Max', 'Lite', 'Mini', 'VIP', 'SVIP', 'IEPL', 'IPLC', 'BGP', '家宽', '住宅', '原生', '游戏', '专线', '高级'],

  // 5. 国家/地区黑名单（填写中文国家名，如 ['印度', '巴基斯坦']）
  excludeCountries: [],

  // 6. 自动细分核心城市（解决美西 vs 美东延迟差异盲盒痛点）
  showCityCountries: ['US', 'CA', 'AU', 'RU'],

  // 7. 显示与标签开关（均可通过 URL 参数动态覆盖）
  airportPrefix: '',           // 全局机场名前缀（如 '肆线' 或 '🚀'，可通过 #name=传入）
  tagSeparator: ' · ',         // 末尾标签分隔符
  onlyCnEntry: true,           // true = 仅显示国内三网入口，自动折叠境外/未知入口
  showEntry: true,             // 是否显示入口信息（可通过 #noentry 关闭）
  showProto: false,            // 是否在末尾显示协议名（客户端左侧已有图标，默认关闭；可通过 #proto 开启）
  showSubTag: false,           // 多机场聚合时自动读取来源订阅名（可通过 #subtag 开启）
  showPing: false,             // 是否在末尾显示平滑实测延迟（可通过 #ping 开启）
  hideSingleIndex: true,       // 同组只有 1 个节点时自动隐藏 01 序号
  detectNativeIp: true,        // 自动识别住宅/ISP IP 并标注「原生」（内置云厂商黑名单防误判）
  nativeTag: '原生',
  hide1xRate: true,            // 隐藏 1x / 1.0x 倍率

  // 8. 择优合并与动态竞速引擎
  dedupByLandingIpOnly: false, // true = 只要落地 IP 相同就合并（可通过 #strict 开启）
  protoPriority: ['anytls', 'hysteria2', 'tuic', 'vless', 'trojan', 'vmess', 'ss', 'ssr'],
  countryOrder: ['香港', '台湾', '日本', '新加坡', '美国', '韩国', '英国', '德国', '荷兰', '加拿大', '澳大利亚'],
  switchThresholdMs: 15,       // 防抖动切换阈值（毫秒）
  ewmaAlpha: 0.6,              // 延迟平滑权重（本次 60% + 历史 40%）
  boostPerformance: false,     // 是否自动开启 UDP 和 TCP Fast Open（可通过 #boost 开启）
  safeProtoOnly: false,        // 是否过滤旧客户端不支持的协议（可通过 #safeproto 开启）

  // 9. 极速并发、超时与缓存设置
  concurrency: 8,              // 滑动窗口并发数（可通过 #bs=8 调整）
  firstTimeout: 2500,          // 首次无缓存探测超时毫秒（可通过 #timeout=2500 调整）
  retryCount: 1,               // 首次失败快速切换备用 IP 库次数
  cachedTimeout: 1200,         // 已有缓存时的轻量平滑测速超时毫秒（可通过 #cd=1200 调整，设为 0 则零延迟秒开）
  cacheHours: 48,              // 地理信息缓存有效期（小时）
  deadCooldownMins: 15,        // 失效/超时节点短期冷却分钟数（避免反复卡死）
  maxCacheEntries: 800,        // 最大缓存条数
  testUrl: 'http://1.1.1.1',

  // 10. 协议显示名称映射
  protoMap: {
    'anytls': 'AnyTLS',
    'vless': 'VLESS',
    'vmess': 'VMess',
    'trojan': 'Trojan',
    'ss': 'SS',
    'ssr': 'SSR',
    'hysteria2': 'Hy2',
    'hysteria': 'Hy1',
    'tuic': 'TUIC',
    'wireguard': 'WG'
  }
};
// =========================================================================================

const CACHE_KEY = 'gm_node_route_cache_v16_0';
const ENTRY_CACHE_KEY = 'gm_entry_ip_cache_v16_0';
const WINNER_KEY = 'gm_node_winner_v16_0';
const DEAD_KEY = 'gm_node_dead_v16_0';

const COUNTRY_MAP = {
  'CN': { name: '中国', flag: '🇨🇳' },
  'US': { name: '美国', flag: '🇺🇸' },
  'HK': { name: '香港', flag: '🇭🇰' },
  'JP': { name: '日本', flag: '🇯🇵' },
  'SG': { name: '新加坡', flag: '🇸🇬' },
  'TW': { name: '台湾', flag: '🇹🇼' },
  'KR': { name: '韩国', flag: '🇰🇷' },
  'GB': { name: '英国', flag: '🇬🇧' },
  'DE': { name: '德国', flag: '🇩🇪' },
  'NL': { name: '荷兰', flag: '🇳🇱' },
  'CA': { name: '加拿大', flag: '🇨🇦' },
  'AU': { name: '澳大利亚', flag: '🇦🇺' },
  'FR': { name: '法国', flag: '🇫🇷' },
  'RU': { name: '俄罗斯', flag: '🇷🇺' },
  'IN': { name: '印度', flag: '🇮🇳' },
  'TR': { name: '土耳其', flag: '🇹🇷' },
  'AR': { name: '阿根廷', flag: '🇦🇷' },
  'BR': { name: '巴西', flag: '🇧🇷' },
  'MY': { name: '马来西亚', flag: '🇲🇾' },
  'TH': { name: '泰国', flag: '🇹🇭' },
  'VN': { name: '越南', flag: '🇻🇳' },
  'PH': { name: '菲律宾', flag: '🇵🇭' }
};

const CITY_CN_MAP = {
  'San Jose': '圣何塞',
  'Los Angeles': '洛杉矶',
  'Seattle': '西雅图',
  'Santa Clara': '圣克拉拉',
  'Fremont': '弗里蒙特',
  'Phoenix': '凤凰城',
  'Dallas': '达拉斯',
  'Chicago': '芝加哥',
  'New York': '纽约',
  'Ashburn': '阿什本',
  'Miami': '迈阿密',
  'Atlanta': '亚特兰大',
  'Denver': '丹佛',
  'Salt Lake City': '盐湖城',
  'Portland': '波特兰',
  'San Francisco': '旧金山',
  'Tokyo': '东京',
  'Osaka': '大阪',
  'Seoul': '首尔',
  'London': '伦敦',
  'Frankfurt': '法兰克福',
  'Amsterdam': '阿姆斯特丹',
  'Toronto': '多伦多',
  'Vancouver': '温哥华',
  'Sydney': '悉尼',
  'Melbourne': '墨尔本',
  'Moscow': '莫斯科'
};

// 主流云计算/IDC机房特征正则（防止非住宅IP被误判为「原生」）
const DATACENTER_REGEX = /amazon|aws|google|gcp|microsoft|azure|oracle|digitalocean|vultr|linode|akamai|ovh|hetzner|cloudflare|alibaba|aliyun|tencent|huawei|choopa|quadranet|psychz|multacom|zenlayer|sharktech|cogent|level3|gtt|telia|he\.net|leaseweb|contabo|scaleway|racknerd|cloudcone|bandwagon|it7|misaka|xtom|dmit/i;

function safeDecode(str) {
  try {
    return decodeURIComponent(str);
  } catch (e) {
    return str;
  }
}

function parseUrlArgs() {
  const args = (typeof $arguments !== 'undefined' && $arguments) ? $arguments : {};
  const cfg = { ...CONFIG };

  if (args.name !== undefined && args.name !== '') {
    cfg.airportPrefix = safeDecode(String(args.name)).trim();
  }
  if (args.nowrap !== undefined && args.nowrap !== false && args.nowrap !== 'false') cfg.noWrapPrefix = true;
  if (args.noentry !== undefined) cfg.showEntry = false;
  if (args.allentry !== undefined) cfg.onlyCnEntry = false;
  if (args.nocity !== undefined) cfg.showCityCountries = [];
  if (args.proto !== undefined) cfg.showProto = true;
  if (args.noproto !== undefined) cfg.showProto = false;
  if (args.nonative !== undefined) cfg.detectNativeIp = false;
  if (args.timeout && !isNaN(Number(args.timeout))) cfg.firstTimeout = Number(args.timeout);
  if (args.cd !== undefined && !isNaN(Number(args.cd))) cfg.cachedTimeout = Number(args.cd);
  if (args.bs && !isNaN(Number(args.bs))) cfg.concurrency = Math.max(1, Math.min(16, Number(args.bs)));
  if (args.ping !== undefined) cfg.showPing = true;
  if (args.strict !== undefined) cfg.dedupByLandingIpOnly = true;
  if (args.subtag !== undefined) cfg.showSubTag = true;
  if (args.boost !== undefined) cfg.boostPerformance = true;
  if (args.safeproto !== undefined) cfg.safeProtoOnly = true;
  cfg.forceRefresh = args.refresh !== undefined;

  return cfg;
}

function isIpAddress(str) {
  return /^(?:\d{1,3}\.){3}\d{1,3}$/.test(str) || str.includes(':');
}

function getProxyFingerprint(proxy) {
  return `${proxy.type}|${proxy.server}|${proxy.port}|${proxy.uuid || proxy.password || ''}|${proxy.servername || proxy.sni || ''}|${proxy.network || ''}`;
}

// 彻底剥离末尾流量/天数尾巴以及中间的随机十六进制编号（如 -CA89AA-anytls）
function cleanRawNodeName(rawName) {
  if (!rawName) return '';
  return rawName
    .replace(/\s*\d+(?:\.\d+)?\s*[KMGT]?B\s*📊.*$/i, '')
    .replace(/\s*\d+\s*天\s*⏳.*$/i, '')
    .replace(/[-_][0-9a-fA-F]{4,8}(?:[-_][a-zA-Z0-9]+)?/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function isJunkNode(rawName, cfg) {
  if (!rawName) return true;
  const cleaned = cleanRawNodeName(rawName);
  if (!cleaned) return true;
  return cfg.junkKeywords.some(kw => cleaned.includes(kw));
}

function extractRate(cleanedName, cfg) {
  const match = cleanedName.match(/(?:(?:\[|\(|【|\s|^)([0-9]+(?:\.[0-9]+)?)\s*(?:x|X|倍)(?:\]|\)|】|\s|$))|(?:(?:x|X)([0-9]+(?:\.[0-9]+)?)(?:\]|\)|】|\s|$))/);
  if (!match) return '';
  const val = parseFloat(match[1] || match[2]);
  if (isNaN(val)) return '';
  if (cfg.hide1xRate && val === 1) return '';
  return `${val}x`;
}

function extractTier(cleanedName, cfg) {
  const found = [];
  const seen = new Set();
  for (const kw of cfg.tierKeywords) {
    const isAscii = /^[a-zA-Z0-9]+$/.test(kw);
    const regex = isAscii
      ? new RegExp(`(?:^|[^a-zA-Z])${kw}(?:[^a-zA-Z]|$)`, 'i')
      : new RegExp(kw, 'i');
    if (regex.test(cleanedName)) {
      const norm = kw.toLowerCase();
      if (!seen.has(norm)) {
        seen.add(norm);
        found.push(kw);
      }
    }
  }
  return found.join(' ');
}

function formatCityName(rawCity) {
  if (!rawCity) return '';
  const cleaned = rawCity.trim();
  return CITY_CN_MAP[cleaned] || cleaned;
}

function getCnIsp(inData) {
  const ispStr = `${inData.isp || ''} ${inData.as || ''} ${inData.org || ''}`.toLowerCase();
  if (/chinanet|telecom|ctcc|4134|4809|23764/.test(ispStr)) return '🅳';
  if (/unicom|cncgroup|4837|9929|10099/.test(ispStr)) return '🅻';
  if (/mobile|cmnet|9808|58453/.test(ispStr)) return '🆈';
  if (/edu|cernet/.test(ispStr)) return '教育网';
  return 'BGP';
}

function checkIsNativeIp(outData) {
  if (!outData || outData.hosting === true) return false;
  const orgStr = `${outData.isp || ''} ${outData.org || ''} ${outData.as || ''}`;
  if (DATACENTER_REGEX.test(orgStr)) return false;
  return outData.hosting === false;
}

// 双线 DoH 竞速解析（阿里 + Cloudflare 并行，谁先返回有效 A 记录用谁）
async function resolveEntryDomainFast($, domain, timeout) {
  if (isIpAddress(domain)) return domain;
  const dohEndpoints = [
    `https://223.5.5.5/resolve?name=${encodeURIComponent(domain)}&type=A`,
    `https://1.1.1.1/dns-query?name=${encodeURIComponent(domain)}&type=A`
  ];
  const tasks = dohEndpoints.map(async (url) => {
    const res = await $.http.get({
      url,
      headers: { 'Accept': 'application/dns-json' },
      timeout: Math.min(timeout, 1500)
    });
    const json = JSON.parse(res.body);
    if (json && Array.isArray(json.Answer)) {
      const aRecord = json.Answer.find(r => r.type === 1 && r.data);
      if (aRecord) return aRecord.data;
    }
    throw new Error('no record');
  });

  try {
    return await Promise.any(tasks);
  } catch (e) {
    return domain;
  }
}

// 3大 IP 库容灾查询（支持节点代理探测与直连入口探测）
async function queryIpWithFallback($, targetServer, proxyNode, timeout, retryCount) {
  const apis = [
    async () => {
      const target = targetServer ? encodeURIComponent(targetServer) : '';
      const t0 = Date.now();
      const opts = {
        url: `http://ip-api.com/json/${target}?fields=status,country,countryCode,city,isp,org,as,hosting,query&lang=zh-CN`,
        timeout
      };
      if (proxyNode) opts.node = proxyNode;
      const res = await $.http.get(opts);
      const rtt = Date.now() - t0;
      const d = JSON.parse(res.body);
      if (d && d.status === 'success' && d.query) return { ...d, rtt };
      throw new Error('ip-api fail');
    },
    async () => {
      const target = targetServer ? encodeURIComponent(targetServer) : '';
      const t0 = Date.now();
      const opts = {
        url: `http://ipwho.is/${target}`,
        timeout
      };
      if (proxyNode) opts.node = proxyNode;
      const res = await $.http.get(opts);
      const rtt = Date.now() - t0;
      const d = JSON.parse(res.body);
      if (d && d.success && d.ip) {
        return {
          status: 'success',
          query: d.ip,
          country: d.country,
          countryCode: d.country_code,
          city: d.city || '',
          isp: d.connection?.isp || '',
          org: d.connection?.org || '',
          as: d.connection?.asn ? `AS${d.connection.asn}` : '',
          hosting: d.type === 'hosting',
          rtt
        };
      }
      throw new Error('ipwho fail');
    },
    async () => {
      if (targetServer) throw new Error('ip.sb no target');
      const t0 = Date.now();
      const opts = {
        url: 'https://api.ip.sb/geoip',
        timeout
      };
      if (proxyNode) opts.node = proxyNode;
      const res = await $.http.get(opts);
      const rtt = Date.now() - t0;
      const d = JSON.parse(res.body);
      if (d && d.ip) {
        return {
          status: 'success',
          query: d.ip,
          country: d.country,
          countryCode: d.country_code,
          city: d.city || '',
          isp: d.isp || d.organization || '',
          org: d.organization || '',
          as: d.asn ? `AS${d.asn}` : '',
          hosting: true,
          rtt
        };
      }
      throw new Error('ip.sb fail');
    }
  ];

  const maxTries = Math.min(apis.length, retryCount + 1);
  for (let attempt = 0; attempt < maxTries; attempt++) {
    try {
      return await apis[attempt]();
    } catch (e) {}
  }
  return null;
}

function buildRouteInfo(inData, outData, cfg) {
  const outCInfo = COUNTRY_MAP[outData.countryCode] || { name: outData.country || '未知', flag: '🌐' };

  if (!cfg.showEntry || !inData || !inData.query || inData.query === outData.query) {
    return { inLabel: '', groupEntryKey: 'direct', outCInfo };
  }

  if (inData.countryCode === 'CN') {
    const isp = getCnIsp(inData);
    const city = (inData.city || '').replace(/市$/, '');
    const label = `${isp}${city}`;
    return { inLabel: `${label} → `, groupEntryKey: label, outCInfo };
  }

  if (cfg.onlyCnEntry) {
    return { inLabel: '', groupEntryKey: 'overseas', outCInfo };
  }

  const inCInfo = COUNTRY_MAP[inData.countryCode] || { name: inData.country || '境外', flag: '🌐' };
  const label = `${inCInfo.flag} ${inCInfo.name}`;
  return { inLabel: `${label} → `, groupEntryKey: label, outCInfo };
}

function applyPerformanceBoost(proxy) {
  const type = (proxy.type || '').toLowerCase();
  if (['vmess', 'vless', 'trojan', 'ss', 'ssr', 'anytls'].includes(type)) {
    if (proxy.udp === undefined) proxy.udp = true;
    if (proxy.tfo === undefined) proxy.tfo = true;
  }
}

// 无阻塞滑动窗口并发调度器
async function runSlidingPool(items, concurrency, workerFn) {
  const results = new Array(items.length);
  let cursor = 0;
  const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (true) {
      const idx = cursor++;
      if (idx >= items.length) break;
      results[idx] = await workerFn(items[idx], idx);
    }
  });
  await Promise.all(workers);
  return results;
}

async function operator(proxies) {
  const $ = $substore;
  const cfg = parseUrlArgs();
  const startTime = Date.now();
  const now = startTime;
  const cacheTTL = cfg.cacheHours * 3600 * 1000;
  const deadTTL = cfg.deadCooldownMins * 60 * 1000;

  const legacyAllowed = ['ss', 'ssr', 'vmess', 'vless', 'trojan'];
  const cleanProxies = proxies.filter(p => {
    if (isJunkNode(p.name, cfg)) return false;
    if (cfg.safeProtoOnly && !legacyAllowed.includes((p.type || '').toLowerCase())) return false;
    return true;
  });

  if (cleanProxies.length === 0) return proxies;

  let routeCache = {};
  let entryCache = {};
  let winnerHistory = {};
  let deadCache = {};

  if (!cfg.forceRefresh) {
    try {
      const raw = $.read(CACHE_KEY);
      if (raw) routeCache = JSON.parse(raw);
      const rawEntry = $.read(ENTRY_CACHE_KEY);
      if (rawEntry) entryCache = JSON.parse(rawEntry);
      const rawWin = $.read(WINNER_KEY);
      if (rawWin) winnerHistory = JSON.parse(rawWin);
      const rawDead = $.read(DEAD_KEY);
      if (rawDead) deadCache = JSON.parse(rawDead);
    } catch (e) {
      routeCache = {};
      entryCache = {};
      winnerHistory = {};
      deadCache = {};
    }
  }

  // 清理过期缓存与 LRU 淘汰
  const pruneCache = (obj, ttl, maxEntries) => {
    const validKeys = Object.keys(obj).filter(k => obj[k]?.ts && (now - obj[k].ts <= ttl));
    if (validKeys.length > maxEntries) {
      validKeys.sort((a, b) => obj[b].ts - obj[a].ts);
      validKeys.slice(maxEntries).forEach(k => delete obj[k]);
    }
    for (const k of Object.keys(obj)) {
      if (!validKeys.includes(k)) delete obj[k];
    }
  };
  pruneCache(routeCache, cacheTTL, cfg.maxCacheEntries);
  pruneCache(entryCache, cacheTTL, 300);
  for (const k of Object.keys(deadCache)) {
    if (!deadCache[k] || now - deadCache[k] > deadTTL) delete deadCache[k];
  }

  let cacheUpdated = cfg.forceRefresh;

  // 第一阶段：全局前置并发预查所有唯一入口域名（仅需 0.3~0.8 秒）
  const uniqueServers = [...new Set(cleanProxies.map(p => p.server).filter(Boolean))];
  const uncachedServers = uniqueServers.filter(s => !entryCache[s]);
  if (uncachedServers.length > 0) {
    await runSlidingPool(uncachedServers, Math.min(8, uncachedServers.length), async (server) => {
      const resolvedIp = await resolveEntryDomainFast($, server, cfg.firstTimeout);
      const info = await queryIpWithFallback($, resolvedIp, null, cfg.firstTimeout, cfg.retryCount);
      if (info) {
        entryCache[server] = { data: info, ts: now };
        cacheUpdated = true;
      }
    });
  }

  // 第二阶段：滑动窗口并发探测落地节点（支持同指纹请求合并与死节点冷却跳过）
  const inflightMap = new Map();
  const validResults = await runSlidingPool(cleanProxies, cfg.concurrency, async (proxy) => {
    const fp = getProxyFingerprint(proxy);
    if (!cfg.forceRefresh && deadCache[fp]) return null;

    const cleanedName = cleanRawNodeName(proxy.name || '');
    const rate = extractRate(cleanedName, cfg);
    const tier = extractTier(cleanedName, cfg);
    const inData = entryCache[proxy.server]?.data || null;

    const cached = routeCache[fp];
    if (cached && cached.outData) {
      let currentPing = cached.ewmaPing || cached.outData.rtt || 500;
      let failCount = cached.failCount || 0;

      if (cfg.cachedTimeout > 0) {
        try {
          const t0 = Date.now();
          await $.http.get({ url: cfg.testUrl, node: proxy, timeout: cfg.cachedTimeout });
          const livePing = Date.now() - t0;
          const prevPing = cached.ewmaPing || livePing;
          currentPing = Math.round(cfg.ewmaAlpha * livePing + (1 - cfg.ewmaAlpha) * prevPing);
          failCount = Math.max(0, failCount - 0.5);
          cached.ewmaPing = currentPing;
          cached.failCount = failCount;
          cacheUpdated = true;
        } catch (e) {
          cached.failCount = failCount + 1;
          if (cached.failCount >= 3) {
            deadCache[fp] = now;
            delete routeCache[fp];
          }
          cacheUpdated = true;
          return null;
        }
      }

      return {
        fp,
        proxy,
        inData,
        outData: cached.outData,
        ping: currentPing,
        scorePing: currentPing + (failCount * 40),
        rate,
        tier
      };
    }

    // 首次无缓存探测（同指纹并发请求合并）
    if (!inflightMap.has(fp)) {
      inflightMap.set(fp, queryIpWithFallback($, '', proxy, cfg.firstTimeout, cfg.retryCount));
    }
    const outData = await inflightMap.get(fp);
    if (!outData) {
      deadCache[fp] = now;
      cacheUpdated = true;
      return null;
    }

    const initPing = outData.rtt || 500;
    routeCache[fp] = { outData, ewmaPing: initPing, failCount: 0, ts: now };
    cacheUpdated = true;

    return {
      fp,
      proxy,
      inData,
      outData,
      ping: initPing,
      scorePing: initPing,
      rate,
      tier
    };
  });

  const aliveList = validResults.filter(Boolean);

  // 极端网络全灭熔断保护
  if (aliveList.length === 0) {
    if (typeof $.notify === 'function') {
      $.notify('Sub-Store 熔断保护', '所有节点探测超时，已自动清理后缀并原样保留节点列表防断网。');
    }
    return cleanProxies.map(p => {
      p.name = `离线保底 · ${cleanRawNodeName(p.name)}`;
      return p;
    });
  }

  // 第三阶段：多维去重与防抖动竞速择优
  const groups = new Map();
  for (const item of aliveList) {
    const { inData, outData, rate, tier } = item;
    const outCInfo = COUNTRY_MAP[outData.countryCode] || { name: outData.country || '未知', flag: '🌐' };
    if (cfg.excludeCountries.includes(outCInfo.name)) continue;

    const inKey = inData && inData.query ? inData.query : item.proxy.server;
    const baseKey = cfg.dedupByLandingIpOnly ? outData.query : `${inKey}->${outData.query}`;
    const dedupKey = `${baseKey}|${tier}|${rate}`;

    if (!groups.has(dedupKey)) groups.set(dedupKey, []);
    groups.get(dedupKey).push(item);
  }

  const deduped = [];
  for (const [dedupKey, candidates] of groups.entries()) {
    candidates.sort((a, b) => {
      const pA = cfg.protoPriority.indexOf((a.proxy.type || '').toLowerCase());
      const pB = cfg.protoPriority.indexOf((b.proxy.type || '').toLowerCase());
      const scoreA = pA === -1 ? 999 : pA;
      const scoreB = pB === -1 ? 999 : pB;
      if (scoreA !== scoreB) return scoreA - scoreB;
      return a.scorePing - b.scorePing;
    });

    let chosen = candidates[0];
    const lastWinnerFp = winnerHistory[dedupKey];

    if (lastWinnerFp && chosen.fp !== lastWinnerFp) {
      const incumbent = candidates.find(c => c.fp === lastWinnerFp);
      if (incumbent && incumbent.proxy.type === chosen.proxy.type) {
        if ((incumbent.scorePing - chosen.scorePing) < cfg.switchThresholdMs) {
          chosen = incumbent;
        }
      }
    }

    winnerHistory[dedupKey] = chosen.fp;
    deduped.push(chosen);
  }

  if (cacheUpdated) {
    try {
      $.write(JSON.stringify(routeCache), CACHE_KEY);
      $.write(JSON.stringify(entryCache), ENTRY_CACHE_KEY);
      $.write(JSON.stringify(winnerHistory), WINNER_KEY);
      $.write(JSON.stringify(deadCache), DEAD_KEY);
    } catch (e) {}
  }

  // 第四阶段：排序与排版格式化
  const enriched = deduped.map((item) => {
    const route = buildRouteInfo(item.inData, item.outData, cfg);
    const formattedOutCity = formatCityName(item.outData.city);
    const showCity = cfg.showCityCountries.includes(item.outData.countryCode) && formattedOutCity && formattedOutCity !== route.outCInfo.name;
    const cityTag = showCity ? `·${formattedOutCity}` : '';
    const isDedicated = /IEPL|IPLC|专线/i.test(item.tier);
    const groupKey = `${route.groupEntryKey}_${route.outCInfo.name}${cityTag}_${item.tier}`;
    return { ...item, route, cityTag, isDedicated, groupKey };
  });

  enriched.sort((a, b) => {
    const cA = cfg.countryOrder.indexOf(a.route.outCInfo.name);
    const cB = cfg.countryOrder.indexOf(b.route.outCInfo.name);
    const rankA = cA === -1 ? 999 : cA;
    const rankB = cB === -1 ? 999 : cB;
    if (rankA !== rankB) return rankA - rankB;
    if (a.isDedicated !== b.isDedicated) return a.isDedicated ? -1 : 1;
    if (a.route.groupEntryKey !== b.route.groupEntryKey) {
      return a.route.groupEntryKey.localeCompare(b.route.groupEntryKey, 'zh-CN');
    }
    return a.scorePing - b.scorePing;
  });

  const groupTotals = {};
  for (const item of enriched) {
    groupTotals[item.groupKey] = (groupTotals[item.groupKey] || 0) + 1;
  }

  const counters = {};
  const finalProxies = enriched.map(({ proxy, outData, ping, rate, tier, route, cityTag, groupKey }) => {
    if (cfg.boostPerformance) applyPerformanceBoost(proxy);

    const rawProto = (proxy.type || '').toLowerCase();
    const proto = cfg.protoMap[rawProto] || rawProto.toUpperCase();

    const rawAirportName = cfg.airportPrefix || ((cfg.showSubTag && proxy._subName) ? proxy._subName : '');
    let prefixStr = '';
    if (rawAirportName) {
      prefixStr = cfg.noWrapPrefix
        ? `${rawAirportName} `
        : `${cfg.prefixWrapLeft}${rawAirportName}${cfg.prefixWrapRight}`;
    }

    const isNative = cfg.detectNativeIp && checkIsNativeIp(outData) && !/原生|家宽|住宅/.test(tier);
    const nativeStr = isNative ? cfg.nativeTag : '';
    const ipv6Str = (outData.query && outData.query.includes(':')) ? 'IPv6' : '';
    const pingStr = (cfg.showPing && ping && ping < 999) ? `${ping}ms` : '';
    const protoStr = cfg.showProto ? proto : '';

    const tagList = [tier, nativeStr, rate, ipv6Str, pingStr, protoStr].filter(Boolean);
    const tagsStr = tagList.join(cfg.tagSeparator);

    counters[groupKey] = (counters[groupKey] || 0) + 1;
    const totalInGroup = groupTotals[groupKey];
    const index = (cfg.hideSingleIndex && totalInGroup === 1)
      ? ''
      : String(counters[groupKey]).padStart(2, '0');

    const newName = cfg.nameTemplate
      .replace('{prefix}', prefixStr)
      .replace('{in_label}', route.inLabel)
      .replace('{flag}', route.outCInfo.flag)
      .replace('{country}', route.outCInfo.name)
      .replace('{city_tag}', cityTag)
      .replace('{index}', index)
      .replace('{tags}', tagsStr);

    proxy.name = newName.replace(/\s+/g, ' ').trim();
    return proxy;
  });

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  const summary = `原 ${proxies.length} → 存活 ${aliveList.length} → 去重后 ${finalProxies.length} 个（耗时 ${elapsed}s）`;
  console.log(`[NodeRename v16.0] ${summary}`);
  if (typeof $.notify === 'function') {
    $.notify('Sub-Store 节点净化完成', summary);
  }

  return finalProxies;
}
