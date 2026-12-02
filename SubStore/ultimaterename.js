/**
 * Sub-Store 终极完全体脚本 v10.1 (Grandmaster Pure Edition)
 * 专为高效、纯净、无冗余设计，整合全网顶级最佳实践：
 * 1. 双线 DoH 防污染 (阿里 223.5.5.5 + Cloudflare 1.1.1.1) + 3大 IP 库容灾 (ip-api / ipwho.is / ip.sb)
 * 2. 真实 RTT 测速 + EWMA 历史平滑延迟评分 + 容差防抖动切换 (Hysteresis) + 断流健康度降权
 * 3. 国内外/境外真实出入口精准识别 + 防虚假直连误判 + 跨国大国核心机房城市细分 (美西/美东等)
 * 4. 原生/家宽 IP 识别 + IPv6 出口识别 + 原节点倍率/等级 (Pro/Plus/IEPL等) 无损保留
 * 5. 垃圾信息节点免疫 + 单节点自动隐藏 01 序号 + 极端网络全灭熔断保护 + 底层 UDP/TFO 调优
 */

// ==================== 【自定义配置区：按需修改，亦可通过 URL #参数 覆盖】 ====================
const CONFIG = {
  // 1. 命名格式模板
  // 可用变量：{prefix}机场前缀, {in_label}入口, {flag}落地国旗, {country}落地国家, {city}城市, {index}序号, {sub}来源机场, {tier}等级, {native}原生, {rate}倍率, {ipv6}IPv6, {ping}延迟, {proto}协议
  nameTemplate: '{prefix}{in_label} → {flag} {country}{city_tag} {index} {sub} {tier} {native} {rate} {ipv6} {ping} [{proto}]',
  directTemplate: '{prefix}{in_label} {index} {sub} {tier} {native} {rate} {ipv6} {ping} [{proto}]',

  // 2. 前置垃圾信息节点过滤（命中直接丢弃，不浪费测速资源）
  junkKeywords: ['剩余流量', '套餐到期', '距离下次重置', '官网', '网址', '导航', '防失联', 'TG群', '频道', '公告', '过期', '重置', '更新订阅', '时间', '流量'],

  // 3. 原节点保留等级关键词（不区分大小写）
  tierKeywords: ['Pro', 'Plus', 'Ultra', 'Max', 'Lite', 'Mini', 'VIP', 'SVIP', 'IEPL', 'IPLC', 'BGP', '家宽', '住宅', '原生', '游戏', '专线', '高级'],

  // 4. 国家/地区黑名单（填写中文国家名可彻底屏蔽冷门地区，如 ['印度', '巴基斯坦']）
  excludeCountries: [],

  // 5. 国土辽阔国家自动细分核心城市（解决美西圣何塞 vs 美东纽约延迟差异盲盒痛点）
  showCityCountries: ['US', 'CA', 'AU', 'RU'],

  // 6. 显示与标签开关
  airportPrefix: '',        // 全局机场名前缀（如 '妙妙屋'），也可通过 #name=妙妙屋 传入
  showSubTag: false,        // 多机场聚合时是否显示来源订阅名（可通过 #subtag 开启）
  showPing: false,          // 是否在名称末尾显示平滑实测延迟（可通过 #ping 开启）
  hideSingleIndex: true,    // 某分组去重后只有 1 个节点时自动隐藏 01 序号
  detectNativeIp: true,     // 自动识别非机房(住宅/ISP)IP并标注 [原生]
  nativeTag: '[原生]',
  hide1xRate: true,         // 隐藏 1x / 1.0x 倍率
  showForeignEntryCity: false, // 境外入口是否显示具体城市（可通过 #incity 开启）

  // 7. 择优合并与动态竞速引擎
  dedupByLandingIpOnly: false, // false = 同入口+同落地+同等级才合并（可通过 #strict 改为 true）
  protoPriority: ['anytls', 'hysteria2', 'tuic', 'vless', 'trojan', 'vmess', 'ss', 'ssr'],
  countryOrder: ['香港', '台湾', '日本', '新加坡', '美国', '韩国', '英国', '德国', '荷兰', '加拿大', '澳大利亚'],
  switchThresholdMs: 15,    // 防抖动阈值：新复用节点必须比当前首选节点快至少 15ms 才触发切换
  ewmaAlpha: 0.6,           // 平滑权重：本次实测延迟占 60%，历史平均占 40%
  boostPerformance: false,  // 是否在底层为节点自动开启 UDP 和 TCP Fast Open（可通过 #boost 开启）
  safeProtoOnly: false,     // 是否过滤旧客户端不支持的 AnyTLS/Hy2/TUIC（可通过 #safeproto 开启）

  // 8. 超时、重试与缓存设置
  concurrency: 8,           // 并发批处理数（可通过 #bs=8 调整，iOS 建议 6~8，PC/Docker 建议 12~16）
  firstTimeout: 3000,       // 首次无缓存探测超时毫秒（可通过 #timeout=3000 调整）
  retryCount: 1,            // 首次探测失败重试次数（每次自动切换备用 IP 查询接口）
  cachedTimeout: 1500,      // 已有缓存时的轻量测速超时毫秒（可通过 #cd=1500 调整，设为 0 则秒读缓存）
  cacheHours: 48,           // 地理信息缓存有效期（小时）
  maxCacheEntries: 600,     // 最大缓存条数（防内存膨胀）
  testUrl: 'http://1.1.1.1',

  // 9. 协议显示名称映射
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

const CACHE_KEY = 'gm_node_route_cache_v10_1';
const WINNER_KEY = 'gm_node_winner_v10_1';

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

// 核心海外机房城市英译中映射（保障美西/美东等核心数据中心精准中文显示）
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

// 解析 URL # 参数（支持在 Sub-Store 链接后直接动态调参）
function parseUrlArgs() {
  const args = (typeof $arguments !== 'undefined' && $arguments) ? $arguments : {};
  const cfg = { ...CONFIG };

  if (args.name) cfg.airportPrefix = decodeURIComponent(String(args.name));
  if (args.timeout && !isNaN(Number(args.timeout))) cfg.firstTimeout = Number(args.timeout);
  if (args.cd !== undefined && !isNaN(Number(args.cd))) cfg.cachedTimeout = Number(args.cd);
  if (args.bs && !isNaN(Number(args.bs))) cfg.concurrency = Math.max(1, Math.min(20, Number(args.bs)));
  if (args.ping !== undefined) cfg.showPing = true;
  if (args.strict !== undefined) cfg.dedupByLandingIpOnly = true;
  if (args.incity !== undefined) cfg.showForeignEntryCity = true;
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

function isJunkNode(rawName, cfg) {
  if (!rawName) return true;
  return cfg.junkKeywords.some(kw => rawName.includes(kw));
}

function extractRate(rawName, cfg) {
  const match = rawName.match(/(?:(?:\[|\(|【|\s|^)([0-9]+(?:\.[0-9]+)?)\s*(?:x|X|倍)(?:\]|\)|】|\s|$))|(?:(?:x|X)([0-9]+(?:\.[0-9]+)?)(?:\]|\)|】|\s|$))/);
  if (!match) return '';
  const val = parseFloat(match[1] || match[2]);
  if (isNaN(val)) return '';
  if (cfg.hide1xRate && val === 1) return '';
  return `${val}x`;
}

function extractTier(rawName, cfg) {
  const found = [];
  for (const kw of cfg.tierKeywords) {
    const isAscii = /^[a-zA-Z0-9]+$/.test(kw);
    const regex = isAscii
      ? new RegExp(`(?:^|[^a-zA-Z])${kw}(?:[^a-zA-Z]|$)`, 'i')
      : new RegExp(kw, 'i');
    if (regex.test(rawName)) found.push(kw);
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
  if (/chinanet|telecom|ctcc|4134|4809|23764/.test(ispStr)) return '电信';
  if (/unicom|cncgroup|4837|9929|10099/.test(ispStr)) return '联通';
  if (/mobile|cmnet|9808|58453/.test(ispStr)) return '移动';
  if (/edu|cernet/.test(ispStr)) return '教育网';
  return 'BGP';
}

// 双线 DoH 解析入口域名（优先阿里 DoH 获取国内真实中转 IP，防止海外 VPS DNS 偏移）
async function resolveEntryDomain($, domain, timeout) {
  if (isIpAddress(domain)) return domain;
  const dohEndpoints = [
    `https://223.5.5.5/resolve?name=${encodeURIComponent(domain)}&type=A`,
    `https://1.1.1.1/dns-query?name=${encodeURIComponent(domain)}&type=A`
  ];
  for (const url of dohEndpoints) {
    try {
      const res = await $.http.get({
        url,
        headers: { 'Accept': 'application/dns-json' },
        timeout: Math.min(timeout, 1800)
      });
      const json = JSON.parse(res.body);
      if (json && Array.isArray(json.Answer)) {
        const aRecord = json.Answer.find(r => r.type === 1 && r.data);
        if (aRecord) return aRecord.data;
      }
    } catch (e) {}
  }
  return domain;
}

// 3 大 IP 归属地接口自动容灾（ip-api -> ipwho.is -> ip.sb）+ 真实 RTT 延迟测量
async function queryIpWithFallback($, targetServer, proxyNode, timeout, retryCount) {
  const apis = [
    async () => {
      const target = targetServer ? encodeURIComponent(targetServer) : '';
      const t0 = Date.now();
      const res = await $.http.get({
        url: `http://ip-api.com/json/${target}?fields=status,country,countryCode,city,isp,org,as,hosting,query&lang=zh-CN`,
        node: proxyNode,
        timeout
      });
      const rtt = Date.now() - t0;
      const d = JSON.parse(res.body);
      if (d && d.status === 'success' && d.query) return { ...d, rtt };
      throw new Error('ip-api fail');
    },
    async () => {
      const target = targetServer ? encodeURIComponent(targetServer) : '';
      const t0 = Date.now();
      const res = await $.http.get({
        url: `http://ipwho.is/${target}`,
        node: proxyNode,
        timeout
      });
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
      const res = await $.http.get({
        url: 'https://api.ip.sb/geoip',
        node: proxyNode,
        timeout
      });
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

  for (let attempt = 0; attempt <= retryCount; attempt++) {
    const fn = apis[attempt % apis.length];
    try {
      return await fn();
    } catch (e) {}
  }
  return null;
}

// 严谨路由判定：防止把跨境中转节点误判为直连
function buildRouteInfo(inData, outData, rawName, cfg) {
  const outCInfo = COUNTRY_MAP[outData.countryCode] || { name: outData.country || '未知', flag: '🌐' };
  const hasRelayHint = /中转|relay|iepl|iplc|隧道|专线/i.test(rawName);
  const isSameIp = inData && inData.query && (inData.query === outData.query);

  if (isSameIp && !hasRelayHint) {
    return { isDirect: true, inLabel: `${outCInfo.flag} ${outCInfo.name}直连`, outCInfo };
  }
  if (!inData || !inData.query) {
    return { isDirect: false, inLabel: '未知入口', outCInfo };
  }
  if (inData.countryCode === 'CN') {
    const isp = getCnIsp(inData);
    const city = (inData.city || '').replace(/市$/, '');
    return { isDirect: false, inLabel: `${isp}${city}`, outCInfo };
  }
  const inCInfo = COUNTRY_MAP[inData.countryCode] || { name: inData.country || '境外', flag: '🌐' };
  const formattedInCity = formatCityName(inData.city);
  const fCity = (cfg.showForeignEntryCity && formattedInCity && formattedInCity !== inCInfo.name)
    ? `·${formattedInCity}`
    : '';
  return { isDirect: false, inLabel: `${inCInfo.flag}${inCInfo.name}${fCity}`, outCInfo };
}

// 底层性能满血调优（可选开启）
function applyPerformanceBoost(proxy) {
  const type = (proxy.type || '').toLowerCase();
  if (['vmess', 'vless', 'trojan', 'ss', 'ssr', 'anytls'].includes(type)) {
    if (proxy.udp === undefined) proxy.udp = true;
    if (proxy.tfo === undefined) proxy.tfo = true;
  }
}

async function operator(proxies) {
  const $ = $substore;
  const cfg = parseUrlArgs();
  const startTime = Date.now();
  const now = startTime;
  const cacheTTL = cfg.cacheHours * 3600 * 1000;

  // 1. 过滤垃圾公告节点与不兼容新协议（如果开启了 safeproto）
  const legacyAllowed = ['ss', 'ssr', 'vmess', 'vless', 'trojan'];
  const cleanProxies = proxies.filter(p => {
    if (isJunkNode(p.name, cfg)) return false;
    if (cfg.safeProtoOnly && !legacyAllowed.includes((p.type || '').toLowerCase())) return false;
    return true;
  });

  if (cleanProxies.length === 0) return proxies;

  // 2. 读取与清理缓存
  let routeCache = {};
  let winnerHistory = {};
  if (!cfg.forceRefresh) {
    try {
      const raw = $.read(CACHE_KEY);
      if (raw) routeCache = JSON.parse(raw);
      const rawWin = $.read(WINNER_KEY);
      if (rawWin) winnerHistory = JSON.parse(rawWin);
    } catch (e) {
      routeCache = {};
      winnerHistory = {};
    }
  }

  const validCacheKeys = Object.keys(routeCache).filter(k => routeCache[k].ts && (now - routeCache[k].ts <= cacheTTL));
  if (validCacheKeys.length > cfg.maxCacheEntries) {
    validCacheKeys.sort((a, b) => routeCache[b].ts - routeCache[a].ts);
    validCacheKeys.slice(cfg.maxCacheEntries).forEach(k => delete routeCache[k]);
  }
  for (const k of Object.keys(routeCache)) {
    if (!validCacheKeys.includes(k)) delete routeCache[k];
  }

  // 3. 入口查询并发锁 + DoH 解析
  const entryPromises = new Map();
  function getEntryInfo(server) {
    if (!entryPromises.has(server)) {
      entryPromises.set(server, (async () => {
        const resolvedIp = await resolveEntryDomain($, server, cfg.firstTimeout);
        return await queryIpWithFallback($, resolvedIp, undefined, cfg.firstTimeout, cfg.retryCount);
      })());
    }
    return entryPromises.get(server);
  }

  // 4. 分批并发探测、测速与健康度评估
  const validResults = [];
  let cacheUpdated = cfg.forceRefresh;

  for (let i = 0; i < cleanProxies.length; i += cfg.concurrency) {
    const batch = cleanProxies.slice(i, i + cfg.concurrency);
    const promises = batch.map(async (proxy) => {
      const fp = getProxyFingerprint(proxy);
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
            // 历史断流惩罚衰减
            failCount = Math.max(0, failCount - 0.5);
            cached.ewmaPing = currentPing;
            cached.failCount = failCount;
            cacheUpdated = true;
          } catch (e) {
            cached.failCount = failCount + 1;
            cacheUpdated = true;
            return null;
          }
        }

        const effectiveScorePing = currentPing + (failCount * 40);
        return {
          fp,
          proxy,
          inData: cached.inData,
          outData: cached.outData,
          ping: currentPing,
          scorePing: effectiveScorePing,
          rate: extractRate(proxy.name || '', cfg),
          tier: extractTier(proxy.name || '', cfg)
        };
      }

      const outData = await queryIpWithFallback($, '', proxy, cfg.firstTimeout, cfg.retryCount);
      if (!outData) return null;

      const inData = await getEntryInfo(proxy.server);
      const initPing = outData.rtt || 500;
      routeCache[fp] = { inData, outData, ewmaPing: initPing, failCount: 0, ts: now };
      cacheUpdated = true;

      return {
        fp,
        proxy,
        inData,
        outData,
        ping: initPing,
        scorePing: initPing,
        rate: extractRate(proxy.name || '', cfg),
        tier: extractTier(proxy.name || '', cfg)
      };
    });

    const batchRes = await Promise.all(promises);
    validResults.push(...batchRes.filter(Boolean));
  }

  // 全灭熔断保护（极端网络下防空列表崩溃）
  if (validResults.length === 0) {
    if (typeof $.notify === 'function') {
      $.notify('Sub-Store 熔断保护', '所有节点探测超时，已原样保留节点列表防断网。');
    }
    return cleanProxies.map(p => {
      p.name = `[离线保护] ${p.name}`;
      return p;
    });
  }

  // 5. 同质化复用节点动态竞速 + 容差防抖动合并去重
  const groups = new Map();
  for (const item of validResults) {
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
      $.write(JSON.stringify(winnerHistory), WINNER_KEY);
    } catch (e) {}
  }

  // 6. 结构化信息与智能排序（国家权重 -> 专线优先 -> 入口归属 -> 综合延迟）
  const enriched = deduped.map((item) => {
    const route = buildRouteInfo(item.inData, item.outData, item.proxy.name || '', cfg);
    const formattedOutCity = formatCityName(item.outData.city);
    const showCity = cfg.showCityCountries.includes(item.outData.countryCode) && formattedOutCity && formattedOutCity !== route.outCInfo.name;
    const cityTag = showCity ? `·${formattedOutCity}` : '';
    const isDedicated = /IEPL|IPLC|专线/i.test(item.tier);
    const groupKey = `${route.inLabel}_${route.outCInfo.name}${cityTag}_${item.tier}`;
    return { ...item, route, cityTag, isDedicated, groupKey };
  });

  enriched.sort((a, b) => {
    const cA = cfg.countryOrder.indexOf(a.route.outCInfo.name);
    const cB = cfg.countryOrder.indexOf(b.route.outCInfo.name);
    const rankA = cA === -1 ? 999 : cA;
    const rankB = cB === -1 ? 999 : cB;
    if (rankA !== rankB) return rankA - rankB;
    if (a.isDedicated !== b.isDedicated) return a.isDedicated ? -1 : 1;
    if (a.route.inLabel !== b.route.inLabel) {
      return a.route.inLabel.localeCompare(b.route.inLabel, 'zh-CN');
    }
    return a.scorePing - b.scorePing;
  });

  // 7. 统计分组总数（用于单节点隐藏 01 序号）
  const groupTotals = {};
  for (const item of enriched) {
    groupTotals[item.groupKey] = (groupTotals[item.groupKey] || 0) + 1;
  }

  // 8. 最终模块化重组命名与性能调优
  const counters = {};
  const finalProxies = enriched.map(({ proxy, outData, ping, rate, tier, route, cityTag, groupKey }) => {
    if (cfg.boostPerformance) applyPerformanceBoost(proxy);

    const rawProto = (proxy.type || '').toLowerCase();
    const proto = cfg.protoMap[rawProto] || rawProto.toUpperCase();

    const prefixStr = cfg.airportPrefix ? `${cfg.airportPrefix} | ` : '';
    const subStr = (cfg.showSubTag && proxy._subName) ? `[${proxy._subName}]` : '';
    const tierStr = tier ? `[${tier}]` : '';
    const rateStr = rate ? `[${rate}]` : '';
    const pingStr = (cfg.showPing && ping && ping < 999) ? `[${ping}ms]` : '';
    const ipv6Str = (outData.query && outData.query.includes(':')) ? '[IPv6]' : '';

    const isNative = cfg.detectNativeIp && outData.hosting === false && !/原生|家宽|住宅/.test(tier);
    const nativeStr = isNative ? cfg.nativeTag : '';

    counters[groupKey] = (counters[groupKey] || 0) + 1;
    const totalInGroup = groupTotals[groupKey];
    const index = (cfg.hideSingleIndex && totalInGroup === 1)
      ? ''
      : String(counters[groupKey]).padStart(2, '0');

    const tpl = route.isDirect ? cfg.directTemplate : cfg.nameTemplate;
    const newName = tpl
      .replace('{prefix}', prefixStr)
      .replace('{in_label}', route.inLabel)
      .replace('{flag}', route.outCInfo.flag)
      .replace('{country}', route.outCInfo.name)
      .replace('{city_tag}', cityTag)
      .replace('{index}', index)
      .replace('{sub}', subStr)
      .replace('{tier}', tierStr)
      .replace('{native}', nativeStr)
      .replace('{rate}', rateStr)
      .replace('{ipv6}', ipv6Str)
      .replace('{ping}', pingStr)
      .replace('{proto}', proto);

    proxy.name = newName.replace(/\s+/g, ' ').trim();
    return proxy;
  });

  // 9. 运行战报日志与系统通知
  const elapsed = ((Date.now() - startTime) / 1000).toFixed(1);
  const summary = `原 ${proxies.length} → 存活 ${validResults.length} → 合并去重后 ${finalProxies.length} 个（耗时 ${elapsed}s）`;
  console.log(`[NodeRename v10.1] ${summary}`);
  if (typeof $.notify === 'function') {
    $.notify('Sub-Store 节点净化完成', summary);
  }

  return finalProxies;
}
