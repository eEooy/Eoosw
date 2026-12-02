const DEFAULT_CFG = {
  nameTemplate: '{prefix}{in_label}{flag} {country}{city_tag} {index} {tags}',
  prefixLeft: '「',
  prefixRight: '」 ',
  noWrapPrefix: false,
  airportPrefix: '',
  tagSep: ' · ',
  allowProtos: ['anytls', 'hysteria2'],
  mergeProto: false,
  hyFirst: false,
  onlyCnEntry: true,
  showEntry: true,
  showProto: true,
  showSubTag: false,
  showPing: false,
  hideSingleIndex: true,
  detectNativeIp: true,
  nativeTag: '原生',
  hide1xRate: true,
  showCityCountries: ['US', 'CA', 'AU', 'RU'],
  excludeCountries: [],
  junkKeywords: ['剩余流量', '套餐到期', '距离下次重置', '官网', '网址', '导航', '防失联', 'TG群', '频道', '公告', '过期', '重置', '更新订阅', '时间', '流量'],
  tierKeywords: ['家宽', '住宅', 'IEPL', 'IPLC', '专线', 'BGP', 'GIA', '软银', 'Plus', 'Pro', 'Ultra', 'Max', 'VIP', 'SVIP', 'Lite', 'Mini', '高级', '游戏'],
  countryOrder: ['香港', '台湾', '日本', '新加坡', '美国', '韩国', '英国', '德国', '荷兰', '加拿大', '澳大利亚'],
  switchThresholdMs: 15,
  ewmaAlpha: 0.6,
  concurrency: 12,
  firstTimeout: 1800,
  cachedTimeout: 0,
  cacheHours: 48,
  maxCacheEntries: 600,
  testUrl: 'http://1.1.1.1',
  protoMap: {
    'anytls': 'AnyTLS',
    'hysteria2': 'Hy2'
  }
};

const CACHE_KEY = 'gm_loon_v27_2';

const LINE_RULES = [
  { key: 'bwh', tag: 'BWH瓦工', rank: 1, re: /bwh|bandwagon|mega|瓦工|搬瓦工/i },
  { key: 'dmit', tag: 'DMIT大妈', rank: 2, re: /dmit|corona|大妈/i },
  { key: 'll', tag: 'LightLayer', rank: 3, re: /lightlayer|ll-/i },
  { key: 'rak', tag: 'RakSmart·单向', rank: 4, re: /raksmart|rak/i },
  { key: '4837', tag: '4837备用', rank: 5, re: /4837|bestvm|备用/i }
];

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
  'RU': { name: '俄罗斯', flag: '🇷🇺' }
};

const CITY_MAP = {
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

const DC_REGEX = /amazon|aws|google|gcp|microsoft|azure|oracle|digitalocean|vultr|linode|akamai|ovh|hetzner|choopa|constant|leaseweb|datacenter|hosting|server|cloud|cdn|cloudflare|fastly|alibaba|aliyun|tencent|huawei|ucloud|zenlayer|psychz|quadranet|sharktech|cogent|he\.net|colocrossing|multacom|pacificrack|racknerd|bwh|bandwagon|dmit|raksmart|lightlayer|cloudcone|cloudnium|dedirock|hostdzire|aethercloud|novixlink|matrixidc|bestvm/i;
const RES_REGEX = /frontier|comcast|at&t|att|verizon|spectrum|cox|charter|t-mobile|ntt|kddi|softbank|nuro|hinet|chunghwa|hkt|pccw|netvigator|hkbn|singtel|starhub|m1|kt|sk broadband|lg uplus|bt|virgin media|deutsche telekom|vodafone|orange|blossom|sixtynet/i;

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function safeDecode(s) {
  try { return decodeURIComponent(s); } catch (e) { return s; }
}

function getConfig() {
  const args = (typeof $arguments !== 'undefined' && $arguments) ? $arguments : {};
  const cfg = Object.assign({}, DEFAULT_CFG);
  if (args.name) cfg.airportPrefix = safeDecode(String(args.name)).trim();
  if (args.nowrap !== undefined && args.nowrap !== false && args.nowrap !== 'false') cfg.noWrapPrefix = true;
  if (args.noentry !== undefined) cfg.showEntry = false;
  if (args.nocity !== undefined) cfg.showCityCountries = [];
  if (args.noproto !== undefined) cfg.showProto = false;
  if (args.nonative !== undefined) cfg.detectNativeIp = false;
  if (args.mergeproto !== undefined) cfg.mergeProto = true;
  if (args.hyfirst !== undefined) cfg.hyFirst = true;
  if (args.subtag !== undefined) cfg.showSubTag = true;
  if (args.ping !== undefined) {
    cfg.showPing = true;
    if (args.cd === undefined) cfg.cachedTimeout = 800;
  }
  if (args.fast !== undefined) cfg.cachedTimeout = 0;
  if (args.cd !== undefined && !isNaN(Number(args.cd))) cfg.cachedTimeout = Number(args.cd);
  if (args.timeout && !isNaN(Number(args.timeout))) cfg.firstTimeout = Number(args.timeout);
  if (args.bs && !isNaN(Number(args.bs))) cfg.concurrency = Math.max(1, Math.min(20, Number(args.bs)));
  cfg.forceRefresh = args.refresh !== undefined;
  return cfg;
}

function cleanNodeName(raw) {
  if (!raw) return '';
  return raw
    .replace(/\s*\d+(?:\.\d+)?\s*[KMGT]?B\s*📊.*$/i, '')
    .replace(/\s*\d+\s*天\s*⏳.*$/i, '')
    .replace(/[-_|\s]+[0-9A-Fa-f]{4,10}(?:[-_](?:anytls|hysteria2|hy2|vless|vmess|trojan|ss|tuic))?\s*$/i, '')
    .replace(/[-_|\s]+(?:anytls|hysteria2|hy2)\s*$/i, '')
    .trim();
}

function isJunk(raw, cfg) {
  const c = cleanNodeName(raw);
  return !c || cfg.junkKeywords.some(k => c.indexOf(k) !== -1);
}

function getFingerprint(p) {
  return [p.type, p.server, p.port, p.uuid || p.password || '', p.servername || p.sni || '', p.network || ''].join('|');
}

function detectLine(p, cleanName) {
  const src = ((p.server || '') + ' ' + cleanName).toLowerCase();
  for (let i = 0; i < LINE_RULES.length; i++) {
    if (LINE_RULES[i].re.test(src)) return LINE_RULES[i];
  }
  return { key: 'std', tag: '', rank: 9 };
}

function extractTags(p, cleanName, cfg) {
  const rateM = cleanName.match(/(?:(?:\[|\(|【|\s|^)([0-9]+(?:\.[0-9]+)?)\s*(?:x|X|倍)(?:\]|\)|】|\s|$))|(?:(?:x|X)([0-9]+(?:\.[0-9]+)?)(?:\]|\)|】|\s|$))/);
  let rate = '';
  if (rateM) {
    const v = parseFloat(rateM[1] || rateM[2]);
    if (!isNaN(v) && !(cfg.hide1xRate && v === 1)) rate = v + 'x';
  }

  const tiers = [];
  for (let i = 0; i < cfg.tierKeywords.length; i++) {
    const kw = cfg.tierKeywords[i];
    const esc = escapeRegex(kw);
    const re = /^[a-zA-Z0-9]+$/.test(kw)
      ? new RegExp('(?:^|[^a-zA-Z])' + esc + '(?:[^a-zA-Z]|$)', 'i')
      : new RegExp(esc, 'i');
    if (re.test(cleanName) && tiers.indexOf(kw) === -1) tiers.push(kw);
  }
  if ((/fron|blossom|sixtynet|家宽|住宅/i.test((p.server || '') + ' ' + cleanName)) && tiers.indexOf('家宽') === -1) {
    tiers.unshift('家宽');
  }

  const tierStr = tiers.join(' ');
  let tierRank = 50;
  if (/家宽|住宅/i.test(tierStr)) tierRank = 1;
  else if (/IEPL|IPLC|专线/i.test(tierStr)) tierRank = 2;
  else if (/GIA|软银/i.test(tierStr)) tierRank = 3;
  else if (/Ultra|Max/i.test(tierStr)) tierRank = 4;
  else if (/Plus/i.test(tierStr)) tierRank = 5;
  else if (/Pro/i.test(tierStr)) tierRank = 6;
  else if (/VIP|SVIP/i.test(tierStr)) tierRank = 7;

  return { rate, tierStr, tierRank };
}

function isGenuineNative(outData, tierStr) {
  if (/家宽|住宅|原生/i.test(tierStr)) return true;
  const info = [outData.isp, outData.org, outData.as].filter(Boolean).join(' ');
  if (RES_REGEX.test(info)) return true;
  if (outData.hosting === true || DC_REGEX.test(info)) return false;
  return outData.hosting === false;
}

function isIp(s) {
  return /^(?:\d{1,3}\.){3}\d{1,3}$/.test(s) || s.indexOf(':') !== -1;
}

async function resolveDns($, domain, timeout) {
  if (isIp(domain)) return domain;
  try {
    const res = await $.http.get({
      url: 'https://223.5.5.5/resolve?name=' + encodeURIComponent(domain) + '&type=A',
      headers: { 'Accept': 'application/dns-json' },
      timeout: Math.min(timeout, 1200)
    });
    const j = JSON.parse(res.body);
    if (j && Array.isArray(j.Answer)) {
      const a = j.Answer.find(r => r.type === 1 && r.data);
      if (a) return a.data;
    }
  } catch (e) {}
  return domain;
}

async function queryGeo($, target, proxyNode, timeout) {
  const req1 = {
    url: 'http://ip-api.com/json/' + (target ? encodeURIComponent(target) : '') + '?fields=status,country,countryCode,city,isp,org,as,hosting,query&lang=zh-CN',
    timeout
  };
  if (proxyNode) req1.node = proxyNode;
  try {
    const t0 = Date.now();
    const res = await $.http.get(req1);
    const d = JSON.parse(res.body);
    if (d && d.status === 'success' && d.query) {
      d.rtt = Date.now() - t0;
      return d;
    }
  } catch (e) {}

  const req2 = {
    url: 'http://ipwho.is/' + (target ? encodeURIComponent(target) : ''),
    timeout
  };
  if (proxyNode) req2.node = proxyNode;
  try {
    const t0 = Date.now();
    const res = await $.http.get(req2);
    const d = JSON.parse(res.body);
    if (d && d.success && d.ip) {
      return {
        status: 'success',
        query: d.ip,
        country: d.country,
        countryCode: d.country_code,
        city: d.city || '',
        isp: (d.connection && d.connection.isp) || '',
        org: (d.connection && d.connection.org) || '',
        as: (d.connection && d.connection.asn) ? ('AS' + d.connection.asn) : '',
        hosting: d.type === 'hosting',
        rtt: Date.now() - t0
      };
    }
  } catch (e) {}
  return null;
}

async function runPool(items, limit, fn) {
  const out = new Array(items.length);
  let idx = 0;
  const workers = new Array(Math.min(limit, items.length)).fill(0).map(async () => {
    while (idx < items.length) {
      const i = idx++;
      out[i] = await fn(items[i], i);
    }
  });
  await Promise.all(workers);
  return out;
}

function getCnIsp(d) {
  const s = ((d.isp || '') + ' ' + (d.as || '') + ' ' + (d.org || '')).toLowerCase();
  if (/chinanet|telecom|ctcc|4134|4809|23764/.test(s)) return '🅳';
  if (/unicom|cncgroup|4837|9929|10099/.test(s)) return '🅻';
  if (/mobile|cmnet|9808|58453/.test(s)) return '🆈';
  return 'BGP';
}

async function operator(proxies) {
  const $ = $substore;
  const cfg = getConfig();
  const start = Date.now();
  const now = start;
  const ttl = cfg.cacheHours * 3600000;

  const filtered = [];
  const seenFp = {};
  for (let i = 0; i < proxies.length; i++) {
    const p = proxies[i];
    const t = (p.type || '').toLowerCase();
    if (cfg.allowProtos.indexOf(t) === -1 || isJunk(p.name, cfg)) continue;
    const fp = getFingerprint(p);
    if (!seenFp[fp]) {
      seenFp[fp] = true;
      filtered.push(p);
    }
  }
  if (filtered.length === 0) return proxies;

  let store = { nodes: {}, entries: {}, winners: {} };
  let dirty = false;
  if (!cfg.forceRefresh) {
    try {
      const raw = $.read(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.nodes) store = parsed;
      }
    } catch (e) {}
  } else {
    dirty = true;
  }

  for (const k in store.nodes) {
    if (!store.nodes[k].ts || now - store.nodes[k].ts > ttl) {
      delete store.nodes[k];
      dirty = true;
    }
  }
  for (const k in store.entries) {
    if (!store.entries[k].ts || now - store.entries[k].ts > ttl) {
      delete store.entries[k];
      dirty = true;
    }
  }

  const servers = [];
  const serverSet = {};
  for (let i = 0; i < filtered.length; i++) {
    const s = filtered[i].server;
    if (s && !serverSet[s]) {
      serverSet[s] = true;
      servers.push(s);
    }
  }

  await runPool(servers, cfg.concurrency, async (srv) => {
    if (store.entries[srv] && store.entries[srv].data) return;
    const ip = await resolveDns($, srv, cfg.firstTimeout);
    const geo = await queryGeo($, ip, null, cfg.firstTimeout);
    if (geo) {
      store.entries[srv] = { data: geo, ts: now };
      dirty = true;
    }
  });

  const probed = await runPool(filtered, cfg.concurrency, async (p) => {
    const fp = getFingerprint(p);
    const cleanName = cleanNodeName(p.name || '');
    const line = detectLine(p, cleanName);
    const tags = extractTags(p, cleanName, cfg);
    const cached = store.nodes[fp];

    if (cached && cached.out) {
      let ping = cached.ping || cached.out.rtt || 300;
      if (cfg.cachedTimeout > 0) {
        try {
          const t0 = Date.now();
          await $.http.get({ url: cfg.testUrl, node: p, timeout: cfg.cachedTimeout });
          const live = Date.now() - t0;
          ping = Math.round(cfg.ewmaAlpha * live + (1 - cfg.ewmaAlpha) * ping);
          cached.ping = ping;
          dirty = true;
        } catch (e) {
          ping += 150;
        }
      }
      const inData = (store.entries[p.server] && store.entries[p.server].data) || cached.in || null;
      return { fp, proxy: p, inData, outData: cached.out, ping, line, tags };
    }

    const outData = await queryGeo($, '', p, cfg.firstTimeout);
    if (!outData) return null;
    const inData = (store.entries[p.server] && store.entries[p.server].data) || null;
    const ping = outData.rtt || 300;
    store.nodes[fp] = { in: inData, out: outData, ping, ts: now };
    dirty = true;
    return { fp, proxy: p, inData, outData, ping, line, tags };
  });

  const valid = probed.filter(Boolean);
  if (valid.length === 0) {
    if (typeof $.notify === 'function') $.notify('Sub-Store 熔断保底', '节点探测超时，已清洗名称原样保留');
    return filtered.map(p => {
      p.name = '离线保底 · ' + cleanNodeName(p.name);
      return p;
    });
  }

  const protoRank = cfg.hyFirst ? { 'hysteria2': 0, 'anytls': 1 } : { 'anytls': 0, 'hysteria2': 1 };
  const groups = {};
  for (let i = 0; i < valid.length; i++) {
    const item = valid[i];
    const cInfo = COUNTRY_MAP[item.outData.countryCode] || { name: item.outData.country || '未知', flag: '🌐' };
    if (cfg.excludeCountries.indexOf(cInfo.name) !== -1) continue;
    const pType = (item.proxy.type || '').toLowerCase();
    const pKey = cfg.mergeProto ? 'merged' : pType;
    const gKey = [item.outData.query, pKey, item.tags.tierStr, item.tags.rate].join('|');
    if (!groups[gKey]) groups[gKey] = [];
    groups[gKey].push(item);
  }

  const deduped = [];
  for (const gKey in groups) {
    const list = groups[gKey];
    list.sort((a, b) => {
      if (a.line.rank !== b.line.rank) return a.line.rank - b.line.rank;
      const pa = protoRank[(a.proxy.type || '').toLowerCase()] || 0;
      const pb = protoRank[(b.proxy.type || '').toLowerCase()] || 0;
      if (pa !== pb) return pa - pb;
      return a.ping - b.ping;
    });
    let chosen = list[0];
    const lastFp = store.winners[gKey];
    if (lastFp && chosen.fp !== lastFp) {
      const inc = list.find(x => x.fp === lastFp);
      if (inc && inc.line.key === chosen.line.key && inc.proxy.type === chosen.proxy.type) {
        if (inc.ping - chosen.ping < cfg.switchThresholdMs) chosen = inc;
      }
    }
    if (store.winners[gKey] !== chosen.fp) {
      store.winners[gKey] = chosen.fp;
      dirty = true;
    }
    deduped.push(chosen);
  }

  if (dirty) {
    const keys = Object.keys(store.nodes);
    if (keys.length > cfg.maxCacheEntries) {
      keys.sort((a, b) => store.nodes[b].ts - store.nodes[a].ts);
      for (let i = cfg.maxCacheEntries; i < keys.length; i++) delete store.nodes[keys[i]];
    }
    try { $.write(JSON.stringify(store), CACHE_KEY); } catch (e) {}
  }

  const enriched = deduped.map((item) => {
    const cInfo = COUNTRY_MAP[item.outData.countryCode] || { name: item.outData.country || '未知', flag: '🌐' };
    let inLabel = '';
    if (cfg.showEntry && item.inData && item.inData.query && item.inData.query !== item.outData.query && item.inData.countryCode === 'CN') {
      inLabel = getCnIsp(item.inData) + (item.inData.city || '').replace(/市$/, '') + ' → ';
    }
    const rawCity = (item.outData.city || '').trim();
    const cityCn = CITY_MAP[rawCity] || rawCity;
    const cityTag = (cfg.showCityCountries.indexOf(item.outData.countryCode) !== -1 && cityCn && cityCn !== cInfo.name) ? ('·' + cityCn) : '';
    const idxGroup = [cInfo.name, cityTag, item.tags.tierStr, item.line.tag].join('_');
    return Object.assign({}, item, { cInfo, inLabel, cityTag, idxGroup });
  });

  enriched.sort((a, b) => {
    const ca = cfg.countryOrder.indexOf(a.cInfo.name);
    const cb = cfg.countryOrder.indexOf(b.cInfo.name);
    const ra = ca === -1 ? 999 : ca;
    const rb = cb === -1 ? 999 : cb;
    if (ra !== rb) return ra - rb;
    if (a.tags.tierRank !== b.tags.tierRank) return a.tags.tierRank - b.tags.tierRank;
    if (a.line.rank !== b.line.rank) return a.line.rank - b.line.rank;
    if (a.cityTag !== b.cityTag) return a.cityTag.localeCompare(b.cityTag, 'zh-CN');
    const pa = protoRank[(a.proxy.type || '').toLowerCase()] || 0;
    const pb = protoRank[(b.proxy.type || '').toLowerCase()] || 0;
    if (pa !== pb) return pa - pb;
    return a.ping - b.ping;
  });

  const totals = {};
  for (let i = 0; i < enriched.length; i++) {
    const k = enriched[i].idxGroup;
    totals[k] = (totals[k] || 0) + 1;
  }

  const counters = {};
  const result = enriched.map((item) => {
    const p = item.proxy;
    const rawType = (p.type || '').toLowerCase();
    const protoLabel = cfg.protoMap[rawType] || rawType.toUpperCase();
    const rawPrefix = cfg.airportPrefix || ((cfg.showSubTag && p._subName) ? p._subName : '');
    const prefixStr = rawPrefix ? (cfg.noWrapPrefix ? (rawPrefix + ' ') : (cfg.prefixLeft + rawPrefix + cfg.prefixRight)) : '';

    const nativeStr = (cfg.detectNativeIp && isGenuineNative(item.outData, item.tags.tierStr) && !/家宽|住宅|原生/.test(item.tags.tierStr)) ? cfg.nativeTag : '';
    const ipv6Str = (item.outData.query && item.outData.query.indexOf(':') !== -1) ? 'IPv6' : '';
    const pingStr = (cfg.showPing && item.ping && item.ping < 999) ? (item.ping + 'ms') : '';
    const protoStr = cfg.showProto ? protoLabel : '';

    const tagArr = [item.line.tag, item.tags.tierStr, nativeStr, item.tags.rate, ipv6Str, pingStr, protoStr].filter(Boolean);
    const tagsStr = tagArr.join(cfg.tagSep);

    counters[item.idxGroup] = (counters[item.idxGroup] || 0) + 1;
    const indexStr = (cfg.hideSingleIndex && totals[item.idxGroup] === 1) ? '' : String(counters[item.idxGroup]).padStart(2, '0');

    p.name = cfg.nameTemplate
      .replace('{prefix}', prefixStr)
      .replace('{in_label}', item.inLabel)
      .replace('{flag}', item.cInfo.flag)
      .replace('{country}', item.cInfo.name)
      .replace('{city_tag}', item.cityTag)
      .replace('{index}', indexStr)
      .replace('{tags}', tagsStr)
      .replace(/\s+/g, ' ')
      .trim();
    return p;
  });

  const sec = ((Date.now() - start) / 1000).toFixed(2);
  if (typeof $.notify === 'function') {
    $.notify('Loon 节点净化完成', '原 ' + proxies.length + ' → 独立机器 ' + result.length + ' 条 (' + sec + 's)');
  }
  return result;
}
