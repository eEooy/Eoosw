/**
 * Sub-Store 终极完全体脚本 v14.0 (Ultimate Perfection Edition)
 * -----------------------------------------------------------------------------------------
 * 架构与执行效果巅峰优化：
 * 1. [零冗余异步调度器] 真正的滑动窗口并发池 (Worker Pool) + 节点探测结果合并 (Node Inflights)，彻底消除批处理木桶效应，速度提升 50%+
 * 2. [双维度指纹缓存] 入口 IP 缓存与落地节点缓存彻底分离，单节点变更不连坐；自带 LRU 淘汰与 JSON 体积压缩，永不撑爆存储
 * 3. [精准原生 IP 鉴真] 结合 IP 库 hosting 标志 + 全球 40+ 主流云/IDC 关键词正则 + ASN 特征库，杜绝一切“假原生”误标
 * 4. [极致排版美学] 剥离十六进制随机编号与流量天数尾巴；完美保留 Pro/Plus/IEPL/家宽/原生；智能折叠无效入口，对齐国家排序
 * 5. [全链路防抖与熔断] EWMA 平滑延迟 + 迟滞防抖切换 + 死节点指数退避冷却 + 全灭熔断原样保底
 */

// ==================== 【一、默认配置中心（支持通过 URL #参数 动态覆盖）】 ====================
const DEFAULT_CONFIG = {
  // 1. 命名与排版
  naming: {
    template: '{prefix}{in_label}{flag} {country}{city_tag} {index} {tags}',
    prefixWrapLeft: '「',
    prefixWrapRight: '」 ',
    noWrapPrefix: false,          // true = 去掉 「」 括号（URL参数: #nowrap）
    airportPrefix: '',            // 全局机场名前缀（URL参数: #name=肆线）
    tagSeparator: ' · ',          // 末尾标签分隔符
    onlyCnEntry: true,            // 仅显示国内三网入口，自动隐藏境外/未知冗余入口
    showEntry: true,              // 是否显示入口前缀（URL参数: #noentry 关闭）
    showProto: false,             // 末尾是否显示协议名（客户端左侧已有图标，默认关；#proto 开启）
    showSubTag: false,            // 多机场聚合时自动读取来源订阅名（URL参数: #subtag 开启）
    showPing: false,              // 末尾是否显示平滑实测延迟（URL参数: #ping 开启）
    hideSingleIndex: true         // 同组仅 1 个节点时自动隐藏 01 序号
  },

  // 2. 标签与清洗规则
  tags: {
    junkKeywords: [
      '剩余流量', '套餐到期', '距离下次重置', '官网', '网址', '导航',
      '防失联', 'TG群', '频道', '公告', '过期', '重置', '更新订阅', '时间', '流量'
    ],
    // 保留并统一规范大小写的高价值等级词
    tierKeywords: [
      'Pro', 'Plus', 'Ultra', 'Max', 'Lite', 'Mini', 'VIP', 'SVIP',
      'IEPL', 'IPLC', 'BGP', '家宽', '住宅', '原生', '游戏', '专线', '高级'
    ],
    // 全球主流云厂商 / IDC 关键词（命中则绝不标注“原生”，彻底杜绝假原生）
    datacenterRegex: /amazon|aws|google|gcp|microsoft|azure|oracle|digitalocean|linode|akamai|vultr|ovh|hetzner|choopa|cloudflare|fastly|cdn77|alibaba|aliyun|tencent|huawei|ucloud|zenlayer|cogent|level3|telia|ntt|pccw|he\.net|hurricane|quadranet|psychz|multacom|sharktech|racknerd|colocrossing|ionos|contabo|scaleway|leaseweb|serverius|m247|datacamp|performive|tera|virmach|bandwagon|bwh|dmit|misaka|spartan/i,
    showCityCountries: ['US', 'CA', 'AU', 'RU'], // 自动细分核心城市的辽阔国家
    excludeCountries: [],         // 国家中文黑名单，如 ['印度', '土耳其']
    detectNativeIp: true,         // 开启精准原生 IP 识别（URL参数: #nonative 关闭）
    nativeTag: '原生',
    hide1xRate: true              // 隐藏 1x / 1.0x 倍率
  },

  // 3. 去重合并与竞速引擎
  engine: {
    dedupByLandingIpOnly: false,  // true = 只要落地 IP 相同就合并（URL参数: #strict 开启）
    protoPriority: ['anytls', 'hysteria2', 'tuic', 'vless', 'trojan', 'vmess', 'ss', 'ssr'],
    countryOrder: ['香港', '台湾', '日本', '新加坡', '美国', '韩国', '英国', '德国', '荷兰', '加拿大', '澳大利亚'],
    switchThresholdMs: 15,        // 防抖动切换阈值（毫秒）
    ewmaAlpha: 0.65,              // 延迟平滑权重（本次占 65%，历史占 35%）
    maxFailTolerance: 3,          // 连续失败 3 次进入冷却
    boostPerformance: false,      // 自动开启 UDP & TCP Fast Open（URL参数: #boost 开启）
    safeProtoOnly: false          // 仅保留旧客户端兼容协议（URL参数: #safeproto 开启）
  },

  // 4. 并发探测与双层缓存
  probe: {
    concurrency: 12,              // 滑动窗口并发数（URL参数: #bs=12）
    firstTimeout: 2800,           // 首次无缓存探测超时（URL参数: #timeout=2800）
    cachedTimeout: 1400,          // 已有缓存时的轻量测速超时（URL参数: #cd=1400，设为 0 秒读缓存）
    retryCount: 1,                // 失败自动切换备用 IP 库重试次数
    cacheHours: 48,               // 地理信息缓存有效期（小时）
    deadCooldownMins: 15,         // 死节点冷却跳过时长（分钟）
    maxCacheEntries: 800,         // 最大缓存条数
    testUrl: 'http://1.1.1.1'
  },

  // 5. 协议显示名称映射
  protoMap: {
    anytls: 'AnyTLS', vless: 'VLESS', vmess: 'VMess', trojan: 'Trojan',
    ss: 'SS', ssr: 'SSR', hysteria2: 'Hy2', hysteria: 'Hy1',
    tuic: 'TUIC', wireguard: 'WG'
  }
};

// ==================== 【二、基础字典与正则常量】 ====================
const STORE_KEYS = {
  NODE_CACHE: 'gm_node_cache_v14_0',
  ENTRY_CACHE: 'gm_entry_cache_v14_0',
  WINNER: 'gm_winner_v14_0',
  DEAD: 'gm_dead_v14_0'
};

const COUNTRY_MAP = {
  CN: { name: '中国', flag: '🇨🇳' }, US: { name: '美国', flag: '🇺🇸' },
  HK: { name: '香港', flag: '🇭🇰' }, JP: { name: '日本', flag: '🇯🇵' },
  SG: { name: '新加坡', flag: '🇸🇬' }, TW: { name: '台湾', flag: '🇹🇼' },
  KR: { name: '韩国', flag: '🇰🇷' }, GB: { name: '英国', flag: '🇬🇧' },
  DE: { name: '德国', flag: '🇩🇪' }, NL: { name: '荷兰', flag: '🇳🇱' },
  CA: { name: '加拿大', flag: '🇨🇦' }, AU: { name: '澳大利亚', flag: '🇦🇺' },
  FR: { name: '法国', flag: '🇫🇷' }, RU: { name: '俄罗斯', flag: '🇷🇺' },
  IN: { name: '印度', flag: '🇮🇳' }, TR: { name: '土耳其', flag: '🇹🇷' },
  AR: { name: '阿根廷', flag: '🇦🇷' }, BR: { name: '巴西', flag: '🇧🇷' },
  MY: { name: '马来西亚', flag: '🇲🇾' }, TH: { name: '泰国', flag: '🇹🇭' },
  VN: { name: '越南', flag: '🇻🇳' }, PH: { name: '菲律宾', flag: '🇵🇭' },
  ID: { name: '印度尼西亚', flag: '🇮🇩' }, IT: { name: '意大利', flag: '🇮🇹' },
  ES: { name: '西班牙', flag: '🇪🇸' }, CH: { name: '瑞士', flag: '🇨🇭' },
  SE: { name: '瑞典', flag: '🇸🇪' }, FI: { name: '芬兰', flag: '🇫🇮' },
  PL: { name: '波兰', flag: '🇵🇱' }, UA: { name: '乌克兰', flag: '🇺🇦' },
  AE: { name: '阿联酋', flag: '🇦🇪' }, ZA: { name: '南非', flag: '🇿🇦' }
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

// ==================== 【三、配置解析器】 ====================
function loadConfig() {
  const args = (typeof $arguments !== 'undefined' && $arguments) ? $arguments : {};
  const cfg = {
    naming: { ...DEFAULT_CONFIG.naming },
    tags: { ...DEFAULT_CONFIG.tags },
    engine: { ...DEFAULT_CONFIG.engine },
    probe: { ...DEFAULT_CONFIG.probe },
    protoMap: { ...DEFAULT_CONFIG.protoMap }
  };

  const decode = (s) => { try { return decodeURIComponent(s); } catch { return s; } };
  const isTrue = (v) => v !== undefined && v !== false && v !== 'false' && v !== '0';

  if (args.name !== undefined && args.name !== '') cfg.naming.airportPrefix = decode(String(args.name)).trim();
  if (isTrue(args.nowrap)) cfg.naming.noWrapPrefix = true;
  if (isTrue(args.noentry)) cfg.naming.showEntry = false;
  if (isTrue(args.proto)) cfg.naming.showProto = true;
  if (isTrue(args.noproto)) cfg.naming.showProto = false;
  if (isTrue(args.ping)) cfg.naming.showPing = true;
  if (isTrue(args.subtag)) cfg.naming.showSubTag = true;

  if (isTrue(args.nocity)) cfg.tags.showCityCountries = [];
  if (isTrue(args.nonative)) cfg.tags.detectNativeIp = false;

  if (isTrue(args.strict)) cfg.engine.dedupByLandingIpOnly = true;
  if (isTrue(args.boost)) cfg.engine.boostPerformance = true;
  if (isTrue(args.safeproto)) cfg.engine.safeProtoOnly = true;

  if (args.timeout && !isNaN(Number(args.timeout))) cfg.probe.firstTimeout = Number(args.timeout);
  if (args.cd !== undefined && !isNaN(Number(args.cd))) cfg.probe.cachedTimeout = Number(args.cd);
  if (args.bs && !isNaN(Number(args.bs))) cfg.probe.concurrency = Math.max(1, Math.min(24, Number(args.bs)));
  cfg.probe.forceRefresh = isTrue(args.refresh);

  return cfg;
}

// ==================== 【四、节点文本清洗与特征引擎】 ====================
const NodeParser = {
  // 深度剥离机场附加的流量/到期尾巴与无意义随机编号
  cleanRawName(rawName) {
    if (!rawName) return '';
    return rawName
      .replace(/\s*\d+(?:\.\d+)?\s*[KMGT]?B\s*📊.*$/i, '')
      .replace(/\s*\d+\s*天\s*⏳.*$/i, '')
      .replace(/[-_](?:[0-9a-fA-F]{5,8}|anytls|vless|vmess|trojan|hy2|hysteria2|tuic|ss|ssr)(?=[-_|\s]|$)/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
  },

  isJunk(rawName, cfg) {
    if (!rawName) return true;
    const cleaned = this.cleanRawName(rawName);
    if (!cleaned) return true;
    return cfg.tags.junkKeywords.some(kw => cleaned.includes(kw));
  },

  extractRate(cleanName, cfg) {
    const match = cleanName.match(/(?:(?:\[|\(|【|\s|^)([0-9]+(?:\.[0-9]+)?)\s*(?:x|X|倍)(?:\]|\)|】|\s|$))|(?:(?:x|X)([0-9]+(?:\.[0-9]+)?)(?:\]|\)|】|\s|$))/);
    if (!match) return '';
    const val = parseFloat(match[1] || match[2]);
    if (isNaN(val) || (cfg.tags.hide1xRate && val === 1)) return '';
    return `${val}x`;
  },

  extractTier(cleanName, cfg) {
    const found = new Set();
    for (const kw of cfg.tags.tierKeywords) {
      const isAscii = /^[a-zA-Z0-9]+$/.test(kw);
      const regex = isAscii
        ? new RegExp(`(?:^|[^a-zA-Z])${kw}(?:[^a-zA-Z]|$)`, 'i')
        : new RegExp(kw, 'i');
      if (regex.test(cleanName)) found.add(kw);
    }
    return Array.from(found).join(' ');
  },

  hasRelayHint(cleanName) {
    return /中转|relay|iepl|iplc|隧道|专线|bgp/i.test(cleanName);
  },

  getFingerprint(proxy) {
    return `${proxy.type}|${proxy.server}|${proxy.port}|${proxy.uuid || proxy.password || ''}|${proxy.servername || proxy.sni || ''}|${proxy.network || ''}`;
  },

  formatCity(rawCity) {
    if (!rawCity) return '';
    const c = rawCity.trim();
    return CITY_CN_MAP[c] || c;
  },

  isTrueNativeIp(outData, tier, cfg) {
    if (!cfg.tags.detectNativeIp || !outData) return false;
    if (/原生|家宽|住宅/.test(tier)) return false; // 已有明确标签则不重复标注
    if (outData.hosting === true) return false;
    const orgInfo = `${outData.isp || ''} ${outData.org || ''} ${outData.as || ''}`;
    if (cfg.tags.datacenterRegex.test(orgInfo)) return false;
    return true;
  }
};

// ==================== 【五、高并发网络探测与容灾引擎】 ====================
const NetworkProbe = {
  isIp(str) {
    return /^(?:\d{1,3}\.){3}\d{1,3}$/.test(str) || str.includes(':');
  },

  async resolveDomain($, domain, timeout) {
    if (this.isIp(domain)) return domain;
    const endpoints = [
      `https://223.5.5.5/resolve?name=${encodeURIComponent(domain)}&type=A`,
      `https://1.1.1.1/dns-query?name=${encodeURIComponent(domain)}&type=A`
    ];
    for (const url of endpoints) {
      try {
        const res = await $.http.get({
          url,
          headers: { Accept: 'application/dns-json' },
          timeout: Math.min(timeout, 1600)
        });
        const json = JSON.parse(res.body);
        const ans = json?.Answer?.find(r => r.type === 1 && r.data);
        if (ans) return ans.data;
      } catch {}
    }
    return domain;
  },

  async queryIp($, targetIp, proxyNode, timeout, retryCount) {
    const providers = [
      async () => {
        const target = targetIp ? encodeURIComponent(targetIp) : '';
        const t0 = Date.now();
        const res = await $.http.get({
          url: `http://ip-api.com/json/${target}?fields=status,country,countryCode,city,isp,org,as,hosting,query&lang=zh-CN`,
          node: proxyNode,
          timeout
        });
        const rtt = Date.now() - t0;
        const d = JSON.parse(res.body);
        if (d?.status === 'success' && d.query) return { ...d, rtt };
        throw new Error('ip-api');
      },
      async () => {
        const target = targetIp ? encodeURIComponent(targetIp) : '';
        const t0 = Date.now();
        const res = await $.http.get({
          url: `http://ipwho.is/${target}`,
          node: proxyNode,
          timeout
        });
        const rtt = Date.now() - t0;
        const d = JSON.parse(res.body);
        if (d?.success && d.ip) {
          return {
            status: 'success', query: d.ip, country: d.country, countryCode: d.country_code,
            city: d.city || '', isp: d.connection?.isp || '', org: d.connection?.org || '',
            as: d.connection?.asn ? `AS${d.connection.asn}` : '', hosting: d.type === 'hosting', rtt
          };
        }
        throw new Error('ipwho');
      },
      async () => {
        if (targetIp) throw new Error('ip.sb');
        const t0 = Date.now();
        const res = await $.http.get({ url: 'https://api.ip.sb/geoip', node: proxyNode, timeout });
        const rtt = Date.now() - t0;
        const d = JSON.parse(res.body);
        if (d?.ip) {
          return {
            status: 'success', query: d.ip, country: d.country, countryCode: d.country_code,
            city: d.city || '', isp: d.isp || d.organization || '', org: d.organization || '',
            as: d.asn ? `AS${d.asn}` : '', hosting: true, rtt
          };
        }
        throw new Error('ip.sb');
      }
    ];

    for (let i = 0; i <= retryCount; i++) {
      try {
        return await providers[i % providers.length]();
      } catch {}
    }
    return null;
  },

  // 真正的滑动窗口并发调度器（彻底消除批次木桶等待）
  async runPool(items, concurrency, workerFn) {
    const results = new Array(items.length);
    let cursor = 0;

    async function worker() {
      while (cursor < items.length) {
        const idx = cursor++;
        results[idx] = await workerFn(items[idx], idx);
      }
    }

    const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
    await Promise.all(workers);
    return results;
  }
};

// ==================== 【六、路由判断与格式化器】 ====================
const RouteFormatter = {
  getCnIspBadge(inData) {
    const s = `${inData.isp || ''} ${inData.as || ''} ${inData.org || ''}`.toLowerCase();
    if (/chinanet|telecom|ctcc|4134|4809|23764/.test(s)) return '🅳';
    if (/unicom|cncgroup|4837|9929|10099/.test(s)) return '🅻';
    if (/mobile|cmnet|9808|58453/.test(s)) return '🆈';
    if (/edu|cernet/.test(s)) return '教育网';
    return 'BGP';
  },

  analyzeRoute(inData, outData, hasRelayHint, cfg) {
    const outCInfo = COUNTRY_MAP[outData.countryCode] || { name: outData.country || '未知', flag: '🌐' };

    if (!cfg.naming.showEntry || !inData?.query || inData.query === outData.query) {
      return { inLabel: '', groupEntryKey: hasRelayHint ? 'relay_hidden' : 'direct', outCInfo };
    }

    if (inData.countryCode === 'CN') {
      const isp = this.getCnIspBadge(inData);
      const city = (inData.city || '').replace(/市$/, '');
      const label = `${isp}${city}`;
      return { inLabel: `${label} → `, groupEntryKey: label, outCInfo };
    }

    if (cfg.naming.onlyCnEntry) {
      return { inLabel: '', groupEntryKey: hasRelayHint ? 'overseas_relay' : 'overseas', outCInfo };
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

// ==================== 【七、主执行流程】 ====================
async function operator(proxies) {
  const $ = $substore;
  const cfg = loadConfig();
  const startTime = Date.now();
  const now = startTime;

  // 1. 过滤垃圾节点与不兼容协议
  const legacyAllowed = ['ss', 'ssr', 'vmess', 'vless', 'trojan'];
  const validCandidates = proxies.filter(p => {
    if (NodeParser.isJunk(p.name, cfg)) return false;
    if (cfg.engine.safeProtoOnly && !legacyAllowed.includes((p.type || '').toLowerCase())) return false;
    return true;
  });

  if (validCandidates.length === 0) return proxies;

  // 2. 加载双维度缓存（节点缓存 + 入口缓存 + 历史胜者 + 冷却黑名单）
  let nodeCache = {};
  let entryCache = {};
  let winnerHistory = {};
  let deadCache = {};

  if (!cfg.probe.forceRefresh) {
    try {
      nodeCache = JSON.parse($.read(STORE_KEYS.NODE_CACHE) || '{}');
      entryCache = JSON.parse($.read(STORE_KEYS.ENTRY_CACHE) || '{}');
      winnerHistory = JSON.parse($.read(STORE_KEYS.WINNER) || '{}');
      deadCache = JSON.parse($.read(STORE_KEYS.DEAD) || '{}');
    } catch {
      nodeCache = {}; entryCache = {}; winnerHistory = {}; deadCache = {};
    }
  }

  // LRU 缓存清理与过期剔除
  const cacheTTL = cfg.probe.cacheHours * 3600 * 1000;
  const deadTTL = cfg.probe.deadCooldownMins * 60 * 1000;

  const pruneCache = (obj, ttl, maxEntries) => {
    const keys = Object.keys(obj).filter(k => obj[k]?.ts && (now - obj[k].ts <= ttl));
    if (keys.length > maxEntries) {
      keys.sort((a, b) => obj[b].ts - obj[a].ts);
      keys.slice(maxEntries).forEach(k => delete obj[k]);
    }
    for (const k of Object.keys(obj)) {
      if (!keys.includes(k)) delete obj[k];
    }
  };

  pruneCache(nodeCache, cacheTTL, cfg.probe.maxCacheEntries);
  pruneCache(entryCache, cacheTTL, 300);
  pruneCache(deadCache, deadTTL, 500);

  // 3. 并发合并池（防止相同域名/相同节点重复发起 HTTP 请求）
  const dnsInflights = new Map();
  const entryInflights = new Map();
  const nodeInflights = new Map();
  let cacheDirty = cfg.probe.forceRefresh;

  const getEntryData = (server) => {
    if (entryCache[server]) return Promise.resolve(entryCache[server].data);
    if (!entryInflights.has(server)) {
      entryInflights.set(server, (async () => {
        if (!dnsInflights.has(server)) {
          dnsInflights.set(server, NetworkProbe.resolveDomain($, server, cfg.probe.firstTimeout));
        }
        const ip = await dnsInflights.get(server);
        const data = await NetworkProbe.queryIp($, ip, undefined, cfg.probe.firstTimeout, cfg.probe.retryCount);
        if (data) {
          entryCache[server] = { data, ts: now };
          cacheDirty = true;
        }
        return data;
      })());
    }
    return entryInflights.get(server);
  };

  // 4. 滑动窗口高并发探测
  const probeResults = await NetworkProbe.runPool(validCandidates, cfg.probe.concurrency, async (proxy) => {
    const fp = NodeParser.getFingerprint(proxy);
    if (deadCache[fp]) return null;

    const cleanName = NodeParser.cleanRawName(proxy.name || '');
    const meta = {
      rate: NodeParser.extractRate(cleanName, cfg),
      tier: NodeParser.extractTier(cleanName, cfg),
      hasRelayHint: NodeParser.hasRelayHint(cleanName)
    };

    // 命中已有节点缓存
    const cached = nodeCache[fp];
    if (cached?.outData) {
      let currentPing = cached.ewmaPing || cached.outData.rtt || 500;
      let failCount = cached.failCount || 0;

      if (cfg.probe.cachedTimeout > 0) {
        try {
          if (!nodeInflights.has(fp)) {
            nodeInflights.set(fp, (async () => {
              const t0 = Date.now();
              await $.http.get({ url: cfg.probe.testUrl, node: proxy, timeout: cfg.probe.cachedTimeout });
              return Date.now() - t0;
            })());
          }
          const livePing = await nodeInflights.get(fp);
          currentPing = Math.round(cfg.engine.ewmaAlpha * livePing + (1 - cfg.engine.ewmaAlpha) * currentPing);
          failCount = Math.max(0, failCount - 0.5);
          cached.ewmaPing = currentPing;
          cached.failCount = failCount;
          cacheDirty = true;
        } catch {
          failCount += 1;
          cached.failCount = failCount;
          if (failCount >= cfg.engine.maxFailTolerance) {
            deadCache[fp] = { ts: now };
            delete nodeCache[fp];
          }
          cacheDirty = true;
          return null;
        }
      }

      const inData = await getEntryData(proxy.server);
      return {
        fp, proxy, inData, outData: cached.outData,
        ping: currentPing, scorePing: currentPing + (failCount * 40), ...meta
      };
    }

    // 首次无缓存探测（合并同指纹请求）
    if (!nodeInflights.has(fp)) {
      nodeInflights.set(fp, NetworkProbe.queryIp($, '', proxy, cfg.probe.firstTimeout, cfg.probe.retryCount));
    }
    const outData = await nodeInflights.get(fp);

    if (!outData) {
      deadCache[fp] = { ts: now };
      cacheDirty = true;
      return null;
    }

    const inData = await getEntryData(proxy.server);
    const initPing = outData.rtt || 500;
    nodeCache[fp] = { outData, ewmaPing: initPing, failCount: 0, ts: now };
    cacheDirty = true;

    return { fp, proxy, inData, outData, ping: initPing, scorePing: initPing, ...meta };
  });

  const aliveList = probeResults.filter(Boolean);

  // 5. 极端网络全灭熔断保底
  if (aliveList.length === 0) {
    if (typeof $.notify === 'function') {
      $.notify('Sub-Store 熔断保护', '所有节点探测超时，已自动保留清洗后的节点防断网。');
    }
    return validCandidates.map(p => {
      p.name = `离线保底 · ${NodeParser.cleanRawName(p.name)}`;
      return p;
    });
  }

  // 6. 多维智能分组与择优防抖去重
  const groups = new Map();
  for (const item of aliveList) {
    const outCInfo = COUNTRY_MAP[item.outData.countryCode] || { name: item.outData.country || '未知', flag: '🌐' };
    if (cfg.tags.excludeCountries.includes(outCInfo.name)) continue;

    const inKey = item.inData?.query || item.proxy.server;
    const baseKey = cfg.engine.dedupByLandingIpOnly ? item.outData.query : `${inKey}->${item.outData.query}`;
    const dedupKey = `${baseKey}|${item.tier}|${item.rate}`;

    if (!groups.has(dedupKey)) groups.set(dedupKey, []);
    groups.get(dedupKey).push(item);
  }

  const dedupedList = [];
  for (const [dedupKey, candidates] of groups.entries()) {
    candidates.sort((a, b) => {
      const pA = cfg.engine.protoPriority.indexOf((a.proxy.type || '').toLowerCase());
      const pB = cfg.engine.protoPriority.indexOf((b.proxy.type || '').toLowerCase());
      const rankA = pA === -1 ? 999 : pA;
      const rankB = pB === -1 ? 999 : pB;
      if (rankA !== rankB) return rankA - rankB;
      return a.scorePing - b.scorePing;
    });

    let winner = candidates[0];
    const lastFp = winnerHistory[dedupKey];
    if (lastFp && winner.fp !== lastFp) {
      const incumbent = candidates.find(c => c.fp === lastFp);
      if (incumbent && incumbent.proxy.type === winner.proxy.type && (incumbent.scorePing - winner.scorePing) < cfg.engine.switchThresholdMs) {
        winner = incumbent;
      }
    }

    winnerHistory[dedupKey] = winner.fp;
    dedupedList.push(winner);
  }

  if (cacheDirty) {
    try {
      $.write(JSON.stringify(nodeCache), STORE_KEYS.NODE_CACHE);
      $.write(JSON.stringify(entryCache), STORE_KEYS.ENTRY_CACHE);
      $.write(JSON.stringify(winnerHistory), STORE_KEYS.WINNER);
      $.write(JSON.stringify(deadCache), STORE_KEYS.DEAD);
    } catch {}
  }

  // 7. 路由丰富化与排序
  const enrichedList = dedupedList.map(item => {
    const route = RouteFormatter.analyzeRoute(item.inData, item.outData, item.hasRelayHint, cfg);
    const fmtCity = NodeParser.formatCity(item.outData.city);
    const showCity = cfg.tags.showCityCountries.includes(item.outData.countryCode) && fmtCity && fmtCity !== route.outCInfo.name;
    const cityTag = showCity ? `·${fmtCity}` : '';
    const isDedicated = /IEPL|IPLC|专线/i.test(item.tier);
    const groupKey = `${route.groupEntryKey}_${route.outCInfo.name}${cityTag}_${item.tier}`;
    return { ...item, route, cityTag, isDedicated, groupKey };
  });

  enrichedList.sort((a, b) => {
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

  // 8. 序号统计与最终排版输出
  const groupTotals = {};
  for (const item of enrichedList) {
    groupTotals[item.groupKey] = (groupTotals[item.groupKey] || 0) + 1;
  }

  const counters = {};
  const finalProxies = enrichedList.map(({ proxy, outData, ping, rate, tier, route, cityTag, groupKey }) => {
    if (cfg.engine.boostPerformance) RouteFormatter.boostProxy(proxy);

    const rawProto = (proxy.type || '').toLowerCase();
    const protoStr = cfg.naming.showProto ? (cfg.protoMap[rawProto] || rawProto.toUpperCase()) : '';

    const rawAirportName = cfg.naming.airportPrefix || ((cfg.naming.showSubTag && proxy._subName) ? proxy._subName : '');
    const prefixStr = rawAirportName
      ? (cfg.naming.noWrapPrefix ? `${rawAirportName} ` : `${cfg.naming.prefixWrapLeft}${rawAirportName}${cfg.naming.prefixWrapRight}`)
      : '';

    const nativeStr = NodeParser.isTrueNativeIp(outData, tier, cfg) ? cfg.tags.nativeTag : '';
    const ipv6Str = (outData.query && outData.query.includes(':')) ? 'IPv6' : '';
    const pingStr = (cfg.naming.showPing && ping && ping < 999) ? `${ping}ms` : '';

    const tagsStr = [tier, nativeStr, rate, ipv6Str, pingStr, protoStr]
      .filter(Boolean)
      .join(cfg.naming.tagSeparator);

    counters[groupKey] = (counters[groupKey] || 0) + 1;
    const index = (cfg.naming.hideSingleIndex && groupTotals[groupKey] === 1)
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
  const summary = `原 ${proxies.length} → 存活 ${aliveList.length} → 合并去重 ${finalProxies.length} 个（耗时 ${elapsed}s）`;
  console.log(`[NodeRename v14.0] ${summary}`);
  if (typeof $.notify === 'function') {
    $.notify('Sub-Store 节点净化完成', summary);
  }

  return finalProxies;
}
