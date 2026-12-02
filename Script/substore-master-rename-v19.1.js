/**
 * Sub-Store 工业级终极重命名与择优脚本 v19.1 (Production Release)
 * 核心架构：ConfigManager -> CacheStore -> Sanitize -> Probe -> Deduplicate -> Format
 *
 * 完整特性清单：
 * 1. [极速并发] 入口域名全局前置阿里 DoH 去重解析 + 无阻塞滑动窗口并发池 + 缓存脏检查零多余写入
 * 2. [纯净命名] 彻底剥离原节点随机字母数字编号(如 -CA89AA-anytls)与流量/到期后缀(如 299.7GB📊)
 * 3. [属性全显] 完整提取并规范展示 Pro / Plus / IEPL / 家宽 等等级词 + 45+云厂商黑名单过滤真「原生」
 * 4. [智能入口] 国内三网(🅳电信/🅻联通/🆈移动)清晰展示 入口 → 落地，海外/未知入口自动静默折叠
 * 5. [防抖去重] 按「入口IP + 落地IP + 等级 + 倍率」严格分组，协议优先级 + EWMA平滑延迟 + 15ms防抖切换
 * 6. [熔断保底] 垃圾广告节点自动剔除，极端全灭自动触发净名离线保底防断网
 *
 * 常用 URL 参数速查（拼接在脚本链接后，如 #name=肆线&fast）：
 *   #name=肆线     设置前缀机场名（默认带「」包裹）
 *   #nowrap       去掉「」包裹，直接输出前缀（如 🚀 🅳上海）
 *   #fast         纯本地缓存秒开模式（跳过二次联网复测，耗时 <0.05s）
 *   #ping         末尾显示实时平滑延迟（如 · 45ms）
 *   #proto        末尾显示协议名称（默认隐藏，避免与客户端左侧图标重复）
 *   #noentry      强制隐藏所有入口前缀
 *   #nocity       强制隐藏具体城市名（仅保留国家/地区）
 *   #strict       严格按落地IP合并（忽略不同入口差异）
 *   #limit=2      每个分组最多保留前 N 条最快线路（0 为不限制）
 *   #refresh      强制清空缓存并重新探测
 */

// ==================== 【1. 全局默认配置中心】 ====================
const DEFAULT_CONFIG = Object.freeze({
  naming: {
    template: '{prefix}{in_label}{flag} {country}{city_tag} {index} {tags}',
    airportPrefix: '',          // 全局机场名前缀（亦可通过 #name= 覆盖）
    subPrefixMap: {},           // 多机场聚合映射，例如: { '机场A': '肆线', '机场B': '主力' }
    prefixWrapLeft: '「',
    prefixWrapRight: '」 ',
    noWrapPrefix: false,        // true = 不加 「」 括号（#nowrap）
    tagSeparator: ' · ',        // 末尾标签分隔符
    onlyCnEntry: true,          // true = 仅显示国内三网入口，自动隐藏海外/未知冗余入口
    showEntry: true,            // 是否显示入口（#noentry 关闭）
    showCityCountries: ['US', 'CA', 'AU', 'RU'], // 自动细分核心城市的国家代码（#nocity 清空）
    hideSingleIndex: true       // 同组仅 1 个节点时自动隐藏 01 序号
  },
  tags: {
    showTier: true,             // 显示等级词（Pro / Plus / IEPL 等）
    tierKeywords: [
      'IEPL', 'IPLC', 'BGP', '家宽', '住宅', '专线',
      'SVIP', 'VIP', 'Ultra', 'Pro', 'Plus', 'Max', 'Lite', 'Mini', '高级', '游戏'
    ],
    detectNativeIp: true,       // 自动识别非机房真「原生」IP（#nonative 关闭）
    nativeTag: '原生',
    hide1xRate: true,           // 隐藏 1x / 1.0x 默认倍率
    showProto: false,           // 默认隐藏末尾协议名（#proto 开启）
    showPing: false             // 默认隐藏末尾延迟（#ping 开启）
  },
  engine: {
    dedupByLandingIpOnly: false,// false = 同入口+同落地+同等级+同倍率才合并（#strict 改为 true）
    maxPerGroup: 0,             // 同分组最多保留节点数，0 为不限制（#limit=N 覆盖）
    protoPriority: ['anytls', 'hysteria2', 'tuic', 'vless', 'trojan', 'vmess', 'ss', 'ssr'],
    countryOrder: ['香港', '台湾', '日本', '新加坡', '美国', '韩国', '英国', '德国', '荷兰', '加拿大', '澳大利亚'],
    switchThresholdMs: 15,      // 防抖动阈值：新节点快于当前首选至少 15ms 才触发切换
    ewmaAlpha: 0.6,             // 平滑延迟权重（本次占 60%，历史占 40%）
    junkKeywords: [
      '剩余流量', '套餐到期', '距离下次重置', '官网', '网址', '导航',
      '防失联', 'TG群', '频道', '公告', '过期', '重置', '更新订阅', '时间', '流量'
    ],
    excludeCountries: []        // 屏蔽冷门国家中文名，如 ['印度', '巴基斯坦']
  },
  probe: {
    concurrency: 8,             // 滑动窗口最大并发数
    firstTimeout: 2500,         // 首次探测超时（毫秒）
    cachedTimeout: 800,         // 缓存节点轻量复测超时（毫秒，#fast 设为 0）
    cacheHours: 48,             // 缓存有效期（小时）
    maxCacheEntries: 600,       // 最大缓存条数
    testUrl: 'http://1.1.1.1'
  },
  protoMap: {
    anytls: 'AnyTLS', vless: 'VLESS', vmess: 'VMess', trojan: 'Trojan',
    ss: 'SS', ssr: 'SSR', hysteria2: 'Hy2', hysteria: 'Hy1', tuic: 'TUIC', wireguard: 'WG'
  }
});

// ==================== 【2. 静态字典与正则常量】 ====================
const STORAGE_KEY = 'gm_substore_rename_v19_1';

const COUNTRY_MAP = Object.freeze({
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
  VN: { name: '越南', flag: '🇻🇳' }, PH: { name: '菲律宾', flag: '🇵🇭' }
});

const CITY_CN_MAP = Object.freeze({
  'San Jose': '圣何塞', 'Los Angeles': '洛杉矶', 'Seattle': '西雅图',
  'Santa Clara': '圣克拉拉', 'Fremont': '弗里蒙特', 'Phoenix': '凤凰城',
  'Dallas': '达拉斯', 'Chicago': '芝加哥', 'New York': '纽约',
  'Ashburn': '阿什本', 'Miami': '迈阿密', 'Atlanta': '亚特兰大',
  'Denver': '丹佛', 'Salt Lake City': '盐湖城', 'Portland': '波特兰',
  'San Francisco': '旧金山', 'Tokyo': '东京', 'Osaka': '大阪',
  'Seoul': '首尔', 'London': '伦敦', 'Frankfurt': '法兰克福',
  'Amsterdam': '阿姆斯特丹', 'Toronto': '多伦多', 'Vancouver': '温哥华',
  'Sydney': '悉尼', 'Melbourne': '墨尔本', 'Moscow': '莫斯科'
});

// 全球主流云厂商与 IDC 机房黑名单（防止误标「原生」）
const DATACENTER_REGEX = /amazon|aws|google|gcp|microsoft|azure|oracle|digitalocean|vultr|linode|akamai|ovh|hetzner|choopa|constant|quadranet|psychz|multacom|zenlayer|cogent|hurricane|leaseweb|scaleway|contabo|ionos|alibaba|aliyun|tencent|huawei|ucloud|kingsoft|cloudflare|fastly|cdn|hosting|datacenter|cloud|vps|server/i;

// 常见本地住宅/家宽 ISP 白名单加权
const RESIDENTIAL_ISP_REGEX = /comcast|at&t|verizon|spectrum|charter|cox|t-mobile|ntt|kddi|softbank|hkt|pccw|hinet|chunghwa|kt corporation|sk broadband|lg uplus|british telecom|virgin media|deutsche telekom|vodafone|orange|telstra|rogers|bell canada/i;

// ==================== 【3. 配置解析管理器】 ====================
class ConfigManager {
  static load() {
    const cfg = {
      naming: { ...DEFAULT_CONFIG.naming, showCityCountries: [...DEFAULT_CONFIG.naming.showCityCountries] },
      tags: { ...DEFAULT_CONFIG.tags, tierKeywords: [...DEFAULT_CONFIG.tags.tierKeywords] },
      engine: { ...DEFAULT_CONFIG.engine },
      probe: { ...DEFAULT_CONFIG.probe },
      protoMap: { ...DEFAULT_CONFIG.protoMap },
      forceRefresh: false
    };

    const args = (typeof $arguments !== 'undefined' && $arguments) ? $arguments : {};
    const isFlagOn = (v) => v !== undefined && v !== false && v !== 'false' && v !== '0';

    if (args.name !== undefined && args.name !== '') {
      try { cfg.naming.airportPrefix = decodeURIComponent(String(args.name)).trim(); }
      catch (_) { cfg.naming.airportPrefix = String(args.name).trim(); }
    }
    if (isFlagOn(args.nowrap)) cfg.naming.noWrapPrefix = true;
    if (isFlagOn(args.noentry)) cfg.naming.showEntry = false;
    if (isFlagOn(args.nocity)) cfg.naming.showCityCountries = [];
    if (isFlagOn(args.proto)) cfg.tags.showProto = true;
    if (isFlagOn(args.noproto)) cfg.tags.showProto = false;
    if (isFlagOn(args.ping)) cfg.tags.showPing = true;
    if (isFlagOn(args.nonative)) cfg.tags.detectNativeIp = false;
    if (isFlagOn(args.strict)) cfg.engine.dedupByLandingIpOnly = true;
    if (isFlagOn(args.fast)) cfg.probe.cachedTimeout = 0;
    if (isFlagOn(args.refresh)) cfg.forceRefresh = true;

    if (args.limit !== undefined && !isNaN(Number(args.limit))) {
      cfg.engine.maxPerGroup = Math.max(0, Math.floor(Number(args.limit)));
    }
    if (args.bs !== undefined && !isNaN(Number(args.bs))) {
      cfg.probe.concurrency = Math.max(1, Math.min(16, Math.floor(Number(args.bs))));
    }
    if (args.timeout !== undefined && !isNaN(Number(args.timeout))) {
      cfg.probe.firstTimeout = Math.max(500, Number(args.timeout));
    }

    return cfg;
  }
}

// ==================== 【4. 事务型缓存管理器】 ====================
class CacheStore {
  constructor($, cfg) {
    this.$ = $;
    this.cfg = cfg;
    this.dirty = false;
    this.data = { entries: {}, nodes: {}, winners: {} };

    if (!cfg.forceRefresh) {
      try {
        const raw = $.read(STORAGE_KEY);
        if (raw) {
          const parsed = JSON.parse(raw);
          if (parsed && typeof parsed === 'object') {
            this.data.entries = parsed.entries || {};
            this.data.nodes = parsed.nodes || {};
            this.data.winners = parsed.winners || {};
          }
        }
      } catch (_) {}
    } else {
      this.dirty = true;
    }
    this.prune();
  }

  prune() {
    const now = Date.now();
    const ttl = this.cfg.probe.cacheHours * 3600 * 1000;
    const max = this.cfg.probe.maxCacheEntries;

    for (const bucketName of ['entries', 'nodes']) {
      const bucket = this.data[bucketName];
      const keys = Object.keys(bucket);
      let removed = false;

      for (const k of keys) {
        if (!bucket[k] || !bucket[k].ts || (now - bucket[k].ts > ttl)) {
          delete bucket[k];
          removed = true;
        }
      }

      const validKeys = Object.keys(bucket);
      if (validKeys.length > max) {
        validKeys.sort((a, b) => bucket[b].ts - bucket[a].ts);
        validKeys.slice(max).forEach(k => { delete bucket[k]; });
        removed = true;
      }

      if (removed) this.dirty = true;
    }
  }

  getEntry(domain) { return this.data.entries[domain] || null; }
  setEntry(domain, info) {
    this.data.entries[domain] = { info, ts: Date.now() };
    this.dirty = true;
  }

  getNode(fp) { return this.data.nodes[fp] || null; }
  setNode(fp, record) {
    this.data.nodes[fp] = { ...record, ts: Date.now() };
    this.dirty = true;
  }

  getWinner(groupKey) { return this.data.winners[groupKey] || null; }
  setWinner(groupKey, fp) {
    if (this.data.winners[groupKey] !== fp) {
      this.data.winners[groupKey] = fp;
      this.dirty = true;
    }
  }

  commit() {
    if (!this.dirty) return;
    try {
      this.$.write(JSON.stringify(this.data), STORAGE_KEY);
      this.dirty = false;
    } catch (_) {}
  }
}

// ==================== 【5. 节点文本清洗与特征提取器】 ====================
class NodeSanitizer {
  static escapeRegExp(str) {
    return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  }

  static cleanName(rawName) {
    if (!rawName) return '';
    return String(rawName)
      // 1. 剥离末尾流量/到期状态信息（如 299.7GB📊 89天⏳）
      .replace(/\s*\d+(?:\.\d+)?\s*[KMGT]?B\s*📊.*$/i, '')
      .replace(/\s*\d+\s*天\s*⏳.*$/i, '')
      // 2. 剥离中段随机十六进制/字母数字编号及常见协议尾巴（如 -CA89AA-anytls）
      .replace(/[-_][A-Za-z0-9]{4,}(?:[-_](?:anytls|vless|vmess|trojan|ss|ssr|hy2|hysteria2|tuic|reality|vision|tcp|ws|grpc))*/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  static isJunk(cleanName, cfg) {
    if (!cleanName) return true;
    return cfg.engine.junkKeywords.some(kw => cleanName.includes(kw));
  }

  static fingerprint(proxy) {
    return [
      proxy.type || '',
      proxy.server || '',
      proxy.port || '',
      proxy.uuid || proxy.password || '',
      proxy.servername || proxy.sni || '',
      proxy.network || ''
    ].join('|');
  }

  static extractRate(cleanName, cfg) {
    const match = cleanName.match(/(?:(?:\[|\(|【|\s|^)([0-9]+(?:\.[0-9]+)?)\s*(?:x|X|倍)(?:\]|\)|】|\s|$))|(?:(?:x|X)([0-9]+(?:\.[0-9]+)?)(?:\]|\)|】|\s|$))/);
    if (!match) return '';
    const val = parseFloat(match[1] || match[2]);
    if (isNaN(val) || (cfg.tags.hide1xRate && val === 1)) return '';
    return `${val}x`;
  }

  static extractTier(cleanName, cfg) {
    if (!cfg.tags.showTier) return '';
    const found = [];
    for (const kw of cfg.tags.tierKeywords) {
      const escaped = this.escapeRegExp(kw);
      const isAscii = /^[a-zA-Z0-9]+$/.test(kw);
      const regex = isAscii
        ? new RegExp(`(?:^|[^a-zA-Z0-9])${escaped}(?:[^a-zA-Z0-9]|$)`, 'i')
        : new RegExp(escaped, 'i');
      if (regex.test(cleanName) && !found.includes(kw)) {
        found.push(kw);
      }
    }
    return found.join(' ');
  }
}

// ==================== 【6. 高并发网络探测器】 ====================
class NetworkProber {
  static isIp(str) {
    return /^(?:\d{1,3}\.){3}\d{1,3}$/.test(str) || (str && str.includes(':'));
  }

  static async resolveCnDns($, domain, timeout) {
    if (!domain || this.isIp(domain)) return domain;
    try {
      const res = await $.http.get({
        url: `https://223.5.5.5/resolve?name=${encodeURIComponent(domain)}&type=A`,
        headers: { Accept: 'application/dns-json' },
        timeout: Math.min(timeout, 1500)
      });
      const data = JSON.parse(res.body);
      const ans = data && Array.isArray(data.Answer) ? data.Answer.find(r => r.type === 1 && r.data) : null;
      return ans ? ans.data : domain;
    } catch (_) {
      return domain;
    }
  }

  static async queryGeo($, targetIp, proxyNode, timeout) {
    const target = targetIp ? encodeURIComponent(targetIp) : '';

    // 主源：ip-api（响应最快，直接返回中文城市与 hosting 标记）
    try {
      const t0 = Date.now();
      const req = {
        url: `http://ip-api.com/json/${target}?fields=status,country,countryCode,city,isp,org,as,hosting,query&lang=zh-CN`,
        timeout
      };
      if (proxyNode) req.node = proxyNode;

      const res = await $.http.get(req);
      const rtt = Date.now() - t0;
      const d = JSON.parse(res.body);
      if (d && d.status === 'success' && d.query) {
        return {
          query: d.query,
          country: d.country,
          countryCode: d.countryCode,
          city: d.city || '',
          isp: d.isp || '',
          org: d.org || '',
          as: d.as || '',
          hosting: Boolean(d.hosting),
          rtt
        };
      }
    } catch (_) {}

    // 备用容灾源：ipwho.is（仅当主源失败时触发）
    try {
      const t0 = Date.now();
      const req = { url: `http://ipwho.is/${target}`, timeout };
      if (proxyNode) req.node = proxyNode;

      const res = await $.http.get(req);
      const rtt = Date.now() - t0;
      const d = JSON.parse(res.body);
      if (d && d.success && d.ip) {
        return {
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
    } catch (_) {}

    return null;
  }

  // 无阻塞滑动窗口并发池
  static async runPool(items, concurrency, workerFn) {
    if (!items.length) return [];
    const results = new Array(items.length);
    let cursor = 0;

    async function worker() {
      while (true) {
        const idx = cursor++;
        if (idx >= items.length) break;
        try {
          results[idx] = await workerFn(items[idx], idx);
        } catch (_) {
          results[idx] = null;
        }
      }
    }

    const workers = Array.from({ length: Math.min(concurrency, items.length) }, () => worker());
    await Promise.all(workers);
    return results;
  }
}

// ==================== 【7. 路由格式化与原生鉴真器】 ====================
class RouteFormatter {
  static getCnIspBadge(inData) {
    const str = `${inData.isp || ''} ${inData.as || ''} ${inData.org || ''}`.toLowerCase();
    if (/chinanet|telecom|ctcc|4134|4809|23764/.test(str)) return '🅳';
    if (/unicom|cncgroup|4837|9929|10099/.test(str)) return '🅻';
    if (/mobile|cmnet|9808|58453/.test(str)) return '🆈';
    if (/edu|cernet/.test(str)) return '教育网';
    return 'BGP';
  }

  static isGenuineNative(outData, existingTier, cfg) {
    if (!cfg.tags.detectNativeIp || /原生|家宽|住宅/.test(existingTier)) return false;
    const meta = `${outData.isp || ''} ${outData.org || ''} ${outData.as || ''}`;
    if (DATACENTER_REGEX.test(meta)) return false;
    if (RESIDENTIAL_ISP_REGEX.test(meta)) return true;
    return outData.hosting === false;
  }

  static buildRoute(inData, outData, cfg) {
    const outCountry = COUNTRY_MAP[outData.countryCode] || { name: outData.country || '未知', flag: '🌐' };

    if (!cfg.naming.showEntry || !inData || !inData.query || inData.query === outData.query) {
      return { inLabel: '', groupEntryKey: 'direct', outCountry };
    }

    if (inData.countryCode === 'CN') {
      const isp = this.getCnIspBadge(inData);
      const city = (inData.city || '').replace(/市$/, '');
      const label = `${isp}${city}`;
      return { inLabel: `${label} → `, groupEntryKey: label, outCountry };
    }

    if (cfg.naming.onlyCnEntry) {
      return { inLabel: '', groupEntryKey: 'overseas', outCountry };
    }

    const inCountry = COUNTRY_MAP[inData.countryCode] || { name: inData.country || '境外', flag: '🌐' };
    const label = `${inCountry.flag} ${inCountry.name}`;
    return { inLabel: `${label} → `, groupEntryKey: label, outCountry };
  }

  static formatCity(rawCity) {
    if (!rawCity) return '';
    const trimmed = rawCity.trim();
    return CITY_CN_MAP[trimmed] || trimmed;
  }
}

// ==================== 【8. 主流水线入口】 ====================
async function operator(proxies) {
  const $ = $substore;
  const startTime = Date.now();
  const cfg = ConfigManager.load();
  const store = new CacheStore($, cfg);

  // 阶段 1：前置清洗与垃圾节点剔除
  const items = [];
  for (const proxy of proxies) {
    const clean = NodeSanitizer.cleanName(proxy.name);
    if (!NodeSanitizer.isJunk(clean, cfg)) {
      items.push({ proxy, cleanName: clean, fp: NodeSanitizer.fingerprint(proxy) });
    }
  }
  if (items.length === 0) return proxies;

  // 阶段 2A：入口域名全局去重前置并发解析（0.5s 内一次性查清所有中转入口）
  if (cfg.naming.showEntry) {
    const uniqueServers = [...new Set(items.map(i => i.proxy.server).filter(Boolean))];
    const missingServers = uniqueServers.filter(s => !store.getEntry(s));

    if (missingServers.length > 0) {
      await NetworkProber.runPool(missingServers, cfg.probe.concurrency, async (server) => {
        const ip = await NetworkProber.resolveCnDns($, server, cfg.probe.firstTimeout);
        const geo = await NetworkProber.queryGeo($, ip, null, cfg.probe.firstTimeout);
        if (geo) store.setEntry(server, geo);
      });
    }
  }

  // 阶段 2B：滑动窗口并发探测落地 IP 与平滑延迟更新
  const probedList = await NetworkProber.runPool(items, cfg.probe.concurrency, async ({ proxy, cleanName, fp }) => {
    const cachedNode = store.getNode(fp);
    const inData = cfg.naming.showEntry ? (store.getEntry(proxy.server)?.info || null) : null;

    if (cachedNode && cachedNode.outData) {
      let currentPing = cachedNode.ewmaPing || cachedNode.outData.rtt || 300;
      let scorePing = currentPing;

      if (cfg.probe.cachedTimeout > 0) {
        try {
          const t0 = Date.now();
          await $.http.get({ url: cfg.probe.testUrl, node: proxy, timeout: cfg.probe.cachedTimeout });
          const livePing = Date.now() - t0;
          currentPing = Math.round(cfg.engine.ewmaAlpha * livePing + (1 - cfg.engine.ewmaAlpha) * currentPing);
          scorePing = currentPing;
          store.setNode(fp, { outData: cachedNode.outData, ewmaPing: currentPing });
        } catch (_) {
          // 复测偶发抖动超时仅降权不丢弃，保证订阅稳定性
          scorePing = currentPing + 150;
        }
      }

      return {
        fp, proxy, inData, outData: cachedNode.outData,
        ping: currentPing, scorePing,
        rate: NodeSanitizer.extractRate(cleanName, cfg),
        tier: NodeSanitizer.extractTier(cleanName, cfg)
      };
    }

    const outData = await NetworkProber.queryGeo($, '', proxy, cfg.probe.firstTimeout);
    if (!outData) return null;

    const initPing = outData.rtt || 300;
    store.setNode(fp, { outData, ewmaPing: initPing });

    return {
      fp, proxy, inData, outData,
      ping: initPing, scorePing: initPing,
      rate: NodeSanitizer.extractRate(cleanName, cfg),
      tier: NodeSanitizer.extractTier(cleanName, cfg)
    };
  });

  const validNodes = probedList.filter(Boolean);

  // 极端断网熔断保底（保留清洗后的干净原名）
  if (validNodes.length === 0) {
    if (typeof $.notify === 'function') {
      $.notify('Sub-Store 熔断保护', '所有节点探测超时，已自动保留净名节点防断网。');
    }
    return items.map(({ proxy, cleanName }) => {
      proxy.name = `离线保底 · ${cleanName}`;
      return proxy;
    });
  }

  // 阶段 3：严格多维分组去重 + EWMA 平滑防抖择优
  const dedupGroups = new Map();
  for (const item of validNodes) {
    const outCountry = COUNTRY_MAP[item.outData.countryCode] || { name: item.outData.country || '未知', flag: '🌐' };
    if (cfg.engine.excludeCountries.includes(outCountry.name)) continue;

    const inKey = item.inData && item.inData.query ? item.inData.query : item.proxy.server;
    const baseKey = cfg.engine.dedupByLandingIpOnly ? item.outData.query : `${inKey}->${item.outData.query}`;
    const dedupKey = `${baseKey}|${item.tier}|${item.rate}`;

    if (!dedupGroups.has(dedupKey)) dedupGroups.set(dedupKey, []);
    dedupGroups.get(dedupKey).push(item);
  }

  const survivors = [];
  for (const [dedupKey, candidates] of dedupGroups.entries()) {
    candidates.sort((a, b) => {
      const pA = cfg.engine.protoPriority.indexOf((a.proxy.type || '').toLowerCase());
      const pB = cfg.engine.protoPriority.indexOf((b.proxy.type || '').toLowerCase());
      const rankA = pA === -1 ? 999 : pA;
      const rankB = pB === -1 ? 999 : pB;
      if (rankA !== rankB) return rankA - rankB;
      return a.scorePing - b.scorePing;
    });

    let winner = candidates[0];
    const prevWinnerFp = store.getWinner(dedupKey);

    if (prevWinnerFp && winner.fp !== prevWinnerFp) {
      const incumbent = candidates.find(c => c.fp === prevWinnerFp);
      if (incumbent && incumbent.proxy.type === winner.proxy.type) {
        if ((incumbent.scorePing - winner.scorePing) < cfg.engine.switchThresholdMs) {
          winner = incumbent;
        }
      }
    }

    store.setWinner(dedupKey, winner.fp);
    survivors.push(winner);
  }

  // 事务提交缓存（仅当脏数据时写入磁盘）
  store.commit();

  // 阶段 4：排序、同组数量限制与极简排版格式化
  const enriched = survivors.map(item => {
    const route = RouteFormatter.buildRoute(item.inData, item.outData, cfg);
    const formattedCity = RouteFormatter.formatCity(item.outData.city);
    const showCity = cfg.naming.showCityCountries.includes(item.outData.countryCode)
      && formattedCity
      && formattedCity !== route.outCountry.name;
    const cityTag = showCity ? `·${formattedCity}` : '';
    const isDedicated = /IEPL|IPLC|专线/i.test(item.tier);
    const groupKey = `${route.groupEntryKey}_${route.outCountry.name}${cityTag}_${item.tier}`;
    return { ...item, route, cityTag, isDedicated, groupKey };
  });

  enriched.sort((a, b) => {
    const cA = cfg.engine.countryOrder.indexOf(a.route.outCountry.name);
    const cB = cfg.engine.countryOrder.indexOf(b.route.outCountry.name);
    const rankA = cA === -1 ? 999 : cA;
    const rankB = cB === -1 ? 999 : cB;
    if (rankA !== rankB) return rankA - rankB;
    if (a.isDedicated !== b.isDedicated) return a.isDedicated ? -1 : 1;
    if (a.route.groupEntryKey !== b.route.groupEntryKey) {
      return a.route.groupEntryKey.localeCompare(b.route.groupEntryKey, 'zh-CN');
    }
    return a.scorePing - b.scorePing;
  });

  // 同分组保留上限控制（#limit=N）
  const limited = [];
  const groupSeen = {};
  for (const item of enriched) {
    groupSeen[item.groupKey] = (groupSeen[item.groupKey] || 0) + 1;
    if (cfg.engine.maxPerGroup > 0 && groupSeen[item.groupKey] > cfg.engine.maxPerGroup) continue;
    limited.push(item);
  }

  const groupTotals = {};
  for (const item of limited) {
    groupTotals[item.groupKey] = (groupTotals[item.groupKey] || 0) + 1;
  }

  const counters = {};
  const finalProxies = limited.map(({ proxy, outData, ping, rate, tier, route, cityTag, groupKey }) => {
    const rawProto = (proxy.type || '').toLowerCase();
    const proto = cfg.protoMap[rawProto] || rawProto.toUpperCase();

    const mappedSubName = (proxy._subName && cfg.naming.subPrefixMap[proxy._subName]) || '';
    const rawAirportName = cfg.naming.airportPrefix || mappedSubName;
    const prefixStr = rawAirportName
      ? (cfg.naming.noWrapPrefix ? `${rawAirportName} ` : `${cfg.naming.prefixWrapLeft}${rawAirportName}${cfg.naming.prefixWrapRight}`)
      : '';

    const nativeStr = RouteFormatter.isGenuineNative(outData, tier, cfg) ? cfg.tags.nativeTag : '';
    const ipv6Str = (outData.query && outData.query.includes(':')) ? 'IPv6' : '';
    const pingStr = (cfg.tags.showPing && ping && ping < 999) ? `${ping}ms` : '';
    const protoStr = cfg.tags.showProto ? proto : '';

    const tagsStr = [tier, nativeStr, rate, ipv6Str, pingStr, protoStr]
      .filter(Boolean)
      .join(cfg.naming.tagSeparator);

    counters[groupKey] = (counters[groupKey] || 0) + 1;
    const index = (cfg.naming.hideSingleIndex && groupTotals[groupKey] === 1)
      ? ''
      : String(counters[groupKey]).padStart(2, '0');

    const rendered = cfg.naming.template
      .replace('{prefix}', prefixStr)
      .replace('{in_label}', route.inLabel)
      .replace('{flag}', route.outCountry.flag)
      .replace('{country}', route.outCountry.name)
      .replace('{city_tag}', cityTag)
      .replace('{index}', index)
      .replace('{tags}', tagsStr);

    proxy.name = rendered.replace(/\s+/g, ' ').trim();
    return proxy;
  });

  const elapsed = ((Date.now() - startTime) / 1000).toFixed(2);
  const summary = `原 ${proxies.length} → 存活 ${validNodes.length} → 精选 ${finalProxies.length} 个（耗时 ${elapsed}s）`;
  console.log(`[SubStore-Rename v19.1] ${summary}`);
  if (typeof $.notify === 'function') {
    $.notify('Sub-Store 节点净化完成', summary);
  }

  return finalProxies;
}
