/**
 * Sub-Store 终极完全体脚本 v14.1 (Hotfix: Node Probe & Multi-Backend Edition)
 * 修复与优化：
 * 1. 【关键修复】还原最原汁原味的单参数传递 `node: proxy` 给 `$.http.get`，彻底解决部分 Sub-Store 后端（如 Node.js/Surge/Loon）因传入多余字段导致底层丢弃代理参数、直连超时并触发「离线保底」的 Bug！
 * 2. 【性能与稳定】保留滑动窗口高并发池 + 入口域名 DoH 共享解析，默认并发调优为 6、超时调优为 4000ms，防并发过高被本地代理客户端连接池拒接。
 * 3. 【完美输出】完整保留真实「国内三网入口 → 落地」显示、Pro/Plus/IEPL/家宽/原生 标签全显、多维防抖去重与末尾乱码清理。
 */

// ==================== 【配置中心：按需调整，亦可通过 URL #参数 覆盖】 ====================
const DEFAULT_CONFIG = {
  naming: {
    // 有效国内中转示例：「肆线」 🅳上海 → 🇺🇸 美国·洛杉矶 01 Pro · 原生
    // 境外/直连/未知入口示例：「肆线」 🇺🇸 美国·洛杉矶 01 Pro · 原生
    template: '{prefix}{in_label}{flag} {country}{city_tag} {index} {tags}',
    airportPrefix: '',           // 全局机场名前缀（可通过 #name=传入）
    prefixWrapLeft: '「',
    prefixWrapRight: '」 ',
    noWrapPrefix: false,         // true = 不加 「」 括号（#nowrap）
    onlyCnEntry: true,           // true = 仅显示国内三网入口，隐藏「未知入口」与境外冗余箭头
    showEntry: true,             // 是否显示入口信息（#noentry 关闭）
    showSubTag: false,           // 多机场聚合时自动读取来源订阅名（#subtag 开启）
    hideSingleIndex: true        // 同组只有 1 个节点时自动隐藏 01 序号
  },
  tags: {
    separator: ' · ',
    tierKeywords: ['Pro', 'Plus', 'Ultra', 'Max', 'Lite', 'Mini', 'VIP', 'SVIP', 'IEPL', 'IPLC', 'BGP', '家宽', '住宅', '原生', '游戏', '专线', '高级'],
    detectNativeIp: true,        // 自动识别住宅/ISP IP 并标注「原生」（#nonative 关闭）
    nativeTag: '原生',
    showProto: false,            // 是否在末尾显示协议名（客户端已有图标，默认关闭；#proto 开启）
    showPing: false,             // 是否在末尾显示实测延迟（#ping 开启）
    hide1xRate: true             // 隐藏 1x / 1.0x 倍率
  },
  engine: {
    junkKeywords: ['剩余流量', '套餐到期', '距离下次重置', '官网', '网址', '导航', '防失联', 'TG群', '频道', '公告', '过期', '重置', '更新订阅', '时间', '流量'],
    excludeCountries: [],        // 国家/地区黑名单（中文名，如 ['印度', '巴基斯坦']）
    showCityCountries: ['US', 'CA', 'AU', 'RU'], // 自动细分核心城市（#nocity 清空）
    dedupByLandingIpOnly: false, // true = 只要落地 IP 相同就合并（#strict 开启）
    switchThresholdMs: 15,       // 防抖动切换阈值（毫秒）
    ewmaAlpha: 0.6,              // 延迟平滑权重
    boostPerformance: false,     // 是否自动开启 UDP 和 TCP Fast Open（#boost 开启）
    safeProtoOnly: false,        // 是否过滤旧客户端不支持的协议（#safeproto 开启）
    protoPriority: ['anytls', 'hysteria2', 'tuic', 'vless', 'trojan', 'vmess', 'ss', 'ssr'],
    countryOrder: ['香港', '台湾', '日本', '新加坡', '美国', '韩国', '英国', '德国', '荷兰', '加拿大', '澳大利亚']
  },
  probe: {
    concurrency: 6,              // 滑动窗口并发数（适中并发，防止本地代理核心连接池拥塞）
    firstTimeout: 4000,          // 首次探测超时毫秒（#timeout=4000）
    cachedTimeout: 1800,         // 已有缓存时的轻量测速超时毫秒（#cd=1800，设为 0 秒读缓存）
    retryCount: 1,               // 失败重试次数（自动切换备用 IP 库）
    cacheHours: 48,              // 正常节点缓存有效期（小时）
    maxCacheEntries: 800,
    testUrl: 'http://1.1.1.1'
  },
  protoMap: {
    'anytls': 'AnyTLS', 'vless': 'VLESS', 'vmess': 'VMess', 'trojan': 'Trojan',
    'ss': 'SS', 'ssr': 'SSR', 'hysteria2': 'Hy2', 'hysteria': 'Hy1',
    'tuic': 'TUIC', 'wireguard': 'WG'
  }
};
// =========================================================================================

const CACHE_KEY = 'gm_node_route_cache_v14_1';
const ENTRY_CACHE_KEY = 'gm_entry_cache_v14_1';
const WINNER_KEY = 'gm_node_winner_v14_1';

const COUNTRY_MAP = {
  'CN': { name: '中国', flag: '🇨🇳' }, 'US': { name: '美国', flag: '🇺🇸' },
  'HK': { name: '香港', flag: '🇭🇰' }, 'JP': { name: '日本', flag: '🇯🇵' },
  'SG': { name: '新加坡', flag: '🇸🇬' }, 'TW': { name: '台湾', flag: '🇹🇼' },
  'KR': { name: '韩国', flag: '🇰🇷' }, 'GB': { name: '英国', flag: '🇬🇧' },
  'DE': { name: '德国', flag: '🇩🇪' }, 'NL': { name: '荷兰', flag: '🇳🇱' },
  'CA': { name: '加拿大', flag: '🇨🇦' }, 'AU': { name: '澳大利亚', flag: '🇦🇺' },
  'FR': { name: '法国', flag: '🇫🇷' }, 'RU': { name: '俄罗斯', flag: '🇷🇺' },
  'IN': { name: '印度', flag: '🇮🇳' }, 'TR': { name: '土耳其', flag: '🇹🇷' },
  'AR': { name: '阿根廷', flag: '🇦🇷' }, 'BR': { name: '巴西', flag: '🇧🇷' },
  'MY': { name: '马来西亚', flag: '🇲🇾' }, 'TH': { name: '泰国', flag: '🇹🇭' },
  'VN': { name: '越南', flag: '🇻🇳' }, 'PH': { name: '菲律宾', flag: '🇵🇭' }
};

const CITY_CN_MAP = {
  'San Jose': '圣何塞', 'Los Angeles': '洛杉矶', 'Seattle': '西雅图',
  'Santa Clara': '圣克拉拉', 'Fremont': '弗里蒙特', 'Phoenix': '凤凰城',
  'Dallas': '达拉斯', 'Chicago': '芝加哥', 'New York': '纽约',
  'Ashburn': '阿什本', 'Miami': '迈阿密', 'Atlanta': '亚特兰大',
  'Denver': '丹佛', 'Salt Lake City': '盐湖城', 'Portland': '波特兰',
  'San Francisco': '旧金山', 'Tokyo': '东京', 'Osaka': '大阪',
  'Seoul': '首尔', 'London': '伦敦', 'Frankfurt': '法兰克福',
  'Amsterdam': '阿姆斯特丹', 'Toronto': '多伦多', 'Vancouver': '温哥华',
  'Sydney': '悉尼', 'Melbourne': '墨尔本', 'Moscow': '莫斯科'
};

const DATACENTER_REGEX = /amazon|aws|google|gcp|microsoft|azure|oracle|digitalocean|linode|akamai|vultr|ovh|hetzner|cloudflare|choopa|zenlayer|cogent|psychz|quadranet|datacamp|m247|leaseweb|hostinger|contabo|scaleway|upcloud|alibaba|aliyun|tencent|huawei|ucloud|kingsoft|equinix|racknerd|cloudcone|bandwagon|it7|misaka|dmit|spartan|melbicom|gcore|cdn77|fastly|layerstack/i;

function buildConfig() {
  const args = (typeof $arguments !== 'undefined' && $arguments) ? $arguments : {};
  const cfg = {
    naming: { ...DEFAULT_CONFIG.naming },
    tags: { ...DEFAULT_CONFIG.tags },
    engine: { ...DEFAULT_CONFIG.engine },
    probe: { ...DEFAULT_CONFIG.probe },
    protoMap: { ...DEFAULT_CONFIG.protoMap },
    forceRefresh: args.refresh !== undefined
  };

  if (args.name !== undefined && args.name !== '') {
    try { cfg.naming.airportPrefix = decodeURIComponent(String(args.name)).trim(); }
    catch (e) { cfg.naming.airportPrefix = String(args.name).trim(); }
  }
  if (args.nowrap !== undefined && args.nowrap !== false && args.nowrap !== 'false') cfg.naming.noWrapPrefix = true;
  if (args.noentry !== undefined) cfg.naming.showEntry = false;
  if (args.allentry !== undefined) cfg.naming.onlyCnEntry = false;
  if (args.subtag !== undefined) cfg.naming.showSubTag = true;

  if (args.proto !== undefined) cfg.tags.showProto = true;
  if (args.noproto !== undefined) cfg.tags.showProto = false;
  if (args.ping !== undefined) cfg.tags.showPing = true;
  if (args.nonative !== undefined) cfg.tags.detectNativeIp = false;

  if (args.nocity !== undefined) cfg.engine.showCityCountries = [];
  if (args.strict !== undefined) cfg.engine.dedupByLandingIpOnly = true;
  if (args.boost !== undefined) cfg.engine.boostPerformance = true;
  if (args.safeproto !== undefined) cfg.engine.safeProtoOnly = true;

  if (args.timeout && !isNaN(Number(args.timeout))) cfg.probe.firstTimeout = Number(args.timeout);
  if (args.cd !== undefined && !isNaN(Number(args.cd))) cfg.probe.cachedTimeout = Number(args.cd);
  if (args.bs && !isNaN(Number(args.bs))) cfg.probe.concurrency = Math.max(1, Math.min(16, Number(args.bs)));

  return cfg;
}

const NodeParser = {
  isIp(str) {
    return /^(?:\d{1,3}\.){3}\d{1,3}$/.test(str) || str.includes(':');
  },
  getFingerprint(proxy) {
    return `${proxy.type}|${proxy.server}|${proxy.port}|${proxy.uuid || proxy.password || ''}|${proxy.servername || proxy.sni || ''}|${proxy.network || ''}`;
  },
  cleanRawName(rawName) {
    if (!rawName) return '';
    return rawName
      .replace(/\s*\d+(?:\.\d+)?\s*[KMGT]?B\s*📊.*$/i, '')
      .replace(/\s*\d+\s*天\s*⏳.*$/i, '')
      .replace(/[-_]([0-9a-fA-F]{4,8}|anytls|vless|vmess|trojan|hy2|hysteria2|tuic|ss|ssr)(?=[-_|\s]|$)/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
  },
  isJunk(rawName, cfg) {
    if (!rawName) return true;
    const cleaned = this.cleanRawName(rawName);
    if (!cleaned) return true;
    return cfg.engine.junkKeywords.some(kw => cleaned.includes(kw));
  },
  extractRate(cleanName, cfg) {
    const match = cleanName.match(/(?:(?:\[|\(|【|\s|^)([0-9]+(?:\.[0-9]+)?)\s*(?:x|X|倍)(?:\]|\)|】|\s|$))|(?:(?:x|X)([0-9]+(?:\.[0-9]+)?)(?:\]|\)|】|\s|$))/);
    if (!match) return '';
    const val = parseFloat(match[1] || match[2]);
    if (isNaN(val) || (cfg.tags.hide1xRate && val === 1)) return '';
    return `${val}x`;
  },
  extractTier(cleanName, cfg) {
    const found = [];
    const seen = new Set();
    for (const kw of cfg.tags.tierKeywords) {
      const isAscii = /^[a-zA-Z0-9]+$/.test(kw);
      const regex = isAscii
        ? new RegExp(`(?:^|[^a-zA-Z0-9])${kw}(?:[^a-zA-Z0-9]|$)`, 'i')
        : new RegExp(kw, 'i');
      if (regex.test(cleanName)) {
        const normKey = kw.toLowerCase();
        if (!seen.has(normKey)) {
          seen.add(normKey);
          found.push(kw);
        }
      }
    }
    return found.join(' ');
  },
  isTrueNative(outData, tier) {
    if (/原生|家宽|住宅/.test(tier)) return false;
    if (outData.hosting === true) return false;
    const orgInfo = `${outData.isp || ''} ${outData.org || ''} ${outData.as || ''}`;
    if (DATACENTER_REGEX.test(orgInfo)) return false;
    return outData.hosting === false;
  },
  formatCity(rawCity) {
    if (!rawCity) return '';
    const cleaned = rawCity.trim();
    return CITY_CN_MAP[cleaned] || cleaned;
  },
  getCnIsp(inData) {
    const ispStr = `${inData.isp || ''} ${inData.as || ''} ${inData.org || ''}`.toLowerCase();
    if (/chinanet|telecom|ctcc|4134|4809|23764/.test(ispStr)) return '🅳';
    if (/unicom|cncgroup|4837|9929|10099/.test(ispStr)) return '🅻';
    if (/mobile|cmnet|9808|58453/.test(ispStr)) return '🆈';
    if (/edu|cernet/.test(ispStr)) return '教育网';
    return 'BGP';
  }
};

const NetworkProbe = {
  async runPool(items, concurrency, worker) {
    const results = new Array(items.length);
    let cursor = 0;
    const workers = Array.from({ length: Math.min(concurrency, items.length) }, async () => {
      while (cursor < items.length) {
        const idx = cursor++;
        results[idx] = await worker(items[idx], idx);
      }
    });
    await Promise.all(workers);
    return results;
  },

  async resolveDomain($, domain, timeout) {
    if (NodeParser.isIp(domain)) return domain;
    const endpoints = [
      `https://223.5.5.5/resolve?name=${encodeURIComponent(domain)}&type=A`,
      `https://1.1.1.1/dns-query?name=${encodeURIComponent(domain)}&type=A`
    ];
    for (const url of endpoints) {
      try {
        const res = await $.http.get({
          url,
          headers: { 'Accept': 'application/dns-json' },
          timeout: Math.min(timeout, 2000)
        });
        const json = JSON.parse(res.body);
        if (json && Array.isArray(json.Answer)) {
          const rec = json.Answer.find(r => r.type === 1 && r.data);
          if (rec) return rec.data;
        }
      } catch (e) {}
    }
    return domain;
  },

  // 【核心修复】严格保持标准单参数传递 node: proxyNode，确保所有 Sub-Store 后端均能正确走代理探测
  async queryIp($, targetServer, proxyNode, timeout, retryCount) {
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
};

const RouteFormatter = {
  buildRoute(inData, outData, cfg) {
    const outCInfo = COUNTRY_MAP[outData.countryCode] || { name: outData.country || '未知', flag: '🌐' };
    if (!cfg.naming.showEntry || !inData || !inData.query || inData.query === outData.query) {
      return { inLabel: '', groupEntryKey: 'direct', outCInfo };
    }
    if (inData.countryCode === 'CN') {
      const isp = NodeParser.getCnIsp(inData);
      const city = (inData.city || '').replace(/市$/, '');
      const label = `${isp}${city}`;
      return { inLabel: `${label} → `, groupEntryKey: label, outCInfo };
    }
    if (cfg.naming.onlyCnEntry) {
      return { inLabel: '', groupEntryKey: 'overseas', outCInfo };
    }
    const inCInfo = COUNTRY_MAP[inData.countryCode] || { name: inData.country || '境外', flag: '🌐' };
    const label = `${inCInfo.flag} ${inCInfo.name}`;
    return { inLabel: `${label} → `, groupEntryKey: label, outCInfo };
  },

  boostProxy(proxy) {
    const type = (proxy.type || '').toLowerCase();
    if (['vmess', 'vless', 'trojan', 'ss', 'ssr', 'anytls'].includes(type)) {
      if (proxy.udp === undefined) proxy.udp = true;
      if (proxy.tfo === undefined) proxy.tfo = true;
    }
  }
};

async function operator(proxies) {
  const $ = $substore;
  const cfg = buildConfig();
  const startTime = Date.now();
  const now = startTime;
  const cacheTTL = cfg.probe.cacheHours * 3600 * 1000;

  const legacyAllowed = ['ss', 'ssr', 'vmess', 'vless', 'trojan'];
  const cleanProxies = proxies.filter(p => {
    if (NodeParser.isJunk(p.name, cfg)) return false;
    if (cfg.engine.safeProtoOnly && !legacyAllowed.includes((p.type || '').toLowerCase())) return false;
    return true;
  });

  if (cleanProxies.length === 0) return proxies;

  let routeCache = {};
  let entryCache = {};
  let winnerHistory = {};

  if (!cfg.forceRefresh) {
    try {
      const rawRoute = $.read(CACHE_KEY);
      if (rawRoute) routeCache = JSON.parse(rawRoute);
      const rawEntry = $.read(ENTRY_CACHE_KEY);
      if (rawEntry) entryCache = JSON.parse(rawEntry);
      const rawWin = $.read(WINNER_KEY);
      if (rawWin) winnerHistory = JSON.parse(rawWin);
    } catch (e) {
      routeCache = {};
      entryCache = {};
      winnerHistory = {};
    }
  }

  const pruneCache = (obj) => {
    const keys = Object.keys(obj).filter(k => obj[k].ts && (now - obj[k].ts <= cacheTTL));
    if (keys.length > cfg.probe.maxCacheEntries) {
      keys.sort((a, b) => obj[b].ts - obj[a].ts);
      keys.slice(cfg.probe.maxCacheEntries).forEach(k => delete obj[k]);
    }
    for (const k of Object.keys(obj)) {
      if (!keys.includes(k)) delete obj[k];
    }
  };
  pruneCache(routeCache);
  pruneCache(entryCache);

  const dnsInflights = new Map();
  const entryInflights = new Map();
  let cacheUpdated = cfg.forceRefresh;

  function getEntryInfo(server) {
    if (entryCache[server] && (now - entryCache[server].ts <= cacheTTL)) {
      return Promise.resolve(entryCache[server].data);
    }
    if (!entryInflights.has(server)) {
      entryInflights.set(server, (async () => {
        if (!dnsInflights.has(server)) {
          dnsInflights.set(server, NetworkProbe.resolveDomain($, server, cfg.probe.firstTimeout));
        }
        const resolvedIp = await dnsInflights.get(server);
        const info = await NetworkProbe.queryIp($, resolvedIp, undefined, cfg.probe.firstTimeout, cfg.probe.retryCount);
        if (info) {
          entryCache[server] = { data: info, ts: now };
          cacheUpdated = true;
        }
        return info;
      })());
    }
    return entryInflights.get(server);
  }

  const probeResults = await NetworkProbe.runPool(cleanProxies, cfg.probe.concurrency, async (proxy) => {
    const fp = NodeParser.getFingerprint(proxy);
    const cached = routeCache[fp];
    const cleanRaw = NodeParser.cleanRawName(proxy.name || '');

    if (cached && cached.outData) {
      let currentPing = cached.ewmaPing || cached.outData.rtt || 500;
      let failCount = cached.failCount || 0;

      if (cfg.probe.cachedTimeout > 0) {
        try {
          const t0 = Date.now();
          await $.http.get({ url: cfg.probe.testUrl, node: proxy, timeout: cfg.probe.cachedTimeout });
          const livePing = Date.now() - t0;
          const prevPing = cached.ewmaPing || livePing;
          currentPing = Math.round(cfg.engine.ewmaAlpha * livePing + (1 - cfg.engine.ewmaAlpha) * prevPing);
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

      const freshInData = (entryCache[proxy.server] && entryCache[proxy.server].data) || cached.inData;
      return {
        fp, proxy,
        inData: freshInData,
        outData: cached.outData,
        ping: currentPing,
        scorePing: currentPing + (failCount * 40),
        rate: NodeParser.extractRate(cleanRaw, cfg),
        tier: NodeParser.extractTier(cleanRaw, cfg)
      };
    }

    const outData = await NetworkProbe.queryIp($, '', proxy, cfg.probe.firstTimeout, cfg.probe.retryCount);
    if (!outData) return null;

    const inData = await getEntryInfo(proxy.server);
    const initPing = outData.rtt || 500;
    routeCache[fp] = { inData, outData, ewmaPing: initPing, failCount: 0, ts: now };
    cacheUpdated = true;

    return {
      fp, proxy, inData, outData,
      ping: initPing,
      scorePing: initPing,
      rate: NodeParser.extractRate(cleanRaw, cfg),
      tier: NodeParser.extractTier(cleanRaw, cfg)
    };
  });

  const validResults = probeResults.filter(Boolean);

  if (validResults.length === 0) {
    if (typeof $.notify === 'function') {
      $.notify('Sub-Store 熔断保护', '所有节点探测超时，已原样保留节点列表防断网。');
    }
    return cleanProxies.map(p => {
      p.name = `离线保底 · ${NodeParser.cleanRawName(p.name)}`;
      return p;
    });
  }

  const groups = new Map();
  for (const item of validResults) {
    const { inData, outData, rate, tier } = item;
    const outCInfo = COUNTRY_MAP[outData.countryCode] || { name: outData.country || '未知', flag: '🌐' };
    if (cfg.engine.excludeCountries.includes(outCInfo.name)) continue;

    const inKey = inData && inData.query ? inData.query : item.proxy.server;
    const baseKey = cfg.engine.dedupByLandingIpOnly ? outData.query : `${inKey}->${outData.query}`;
    const dedupKey = `${baseKey}|${tier}|${rate}`;

    if (!groups.has(dedupKey)) groups.set(dedupKey, []);
    groups.get(dedupKey).push(item);
  }

  const deduped = [];
  for (const [dedupKey, candidates] of groups.entries()) {
    candidates.sort((a, b) => {
      const pA = cfg.engine.protoPriority.indexOf((a.proxy.type || '').toLowerCase());
      const pB = cfg.engine.protoPriority.indexOf((b.proxy.type || '').toLowerCase());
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
        if ((incumbent.scorePing - chosen.scorePing) < cfg.engine.switchThresholdMs) {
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
    } catch (e) {}
  }

  const enriched = deduped.map((item) => {
    const route = RouteFormatter.buildRoute(item.inData, item.outData, cfg);
    const formattedOutCity = NodeParser.formatCity(item.outData.city);
    const showCity = cfg.engine.showCityCountries.includes(item.outData.countryCode) && formattedOutCity && formattedOutCity !== route.outCInfo.name;
    const cityTag = showCity ? `·${formattedOutCity}` : '';
    const isDedicated = /IEPL|IPLC|专线/i.test(item.tier);
    const groupKey = `${route.groupEntryKey}_${route.outCInfo.name}${cityTag}_${item.tier}`;
    return { ...item, route, cityTag, isDedicated, groupKey };
  });

  enriched.sort((a, b) => {
    const cA = cfg.engine.countryOrder.indexOf(a.route.outCInfo.name);
    const cB = cfg.engine.countryOrder.indexOf(b.route.outCInfo.name);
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
    if (cfg.engine.boostPerformance) RouteFormatter.boostProxy(proxy);

    const rawProto = (proxy.type || '').toLowerCase();
    const proto = cfg.protoMap[rawProto] || rawProto.toUpperCase();

    const rawAirportName = cfg.naming.airportPrefix || ((cfg.naming.showSubTag && proxy._subName) ? proxy._subName : '');
    let prefixStr = '';
    if (rawAirportName) {
      prefixStr = cfg.naming.noWrapPrefix
        ? `${rawAirportName} `
        : `${cfg.naming.prefixWrapLeft}${rawAirportName}${cfg.naming.prefixWrapRight}`;
    }

    const isNative = cfg.tags.detectNativeIp && NodeParser.isTrueNative(outData, tier);
    const nativeStr = isNative ? cfg.tags.nativeTag : '';
    const ipv6Str = (outData.query && outData.query.includes(':')) ? 'IPv6' : '';
    const pingStr = (cfg.tags.showPing && ping && ping < 999) ? `${ping}ms` : '';
    const protoStr = cfg.tags.showProto ? proto : '';

    const tagList = [tier, nativeStr, rate, ipv6Str, pingStr, protoStr].filter(Boolean);
    const tagsStr = tagList.join(cfg.tags.separator);

    counters[groupKey] = (counters[groupKey] || 0) + 1;
    const totalInGroup = groupTotals[groupKey];
    const index = (cfg.naming.hideSingleIndex && totalInGroup === 1)
      ? ''
      : String(counters[groupKey]).padStart(2, '0');

    const newName = cfg.naming.template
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
  const summary = `原 ${proxies.length} → 存活 ${validResults.length} → 合并去重后 ${finalProxies.length} 个（耗时 ${elapsed}s）`;
  console.log(`[NodeRename v14.1] ${summary}`);
  if (typeof $.notify === 'function') {
    $.notify('Sub-Store 节点净化完成', summary);
  }

  return finalProxies;
}
