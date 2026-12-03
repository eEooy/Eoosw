/**
 * Sub-Store 节点净化与格式化脚本 (默认开启入口 GEO 探测 + 城市增强版)
 * 适用于：GitHub Raw 直链 -> Sub-Store 远程脚本 -> Loon 远程订阅
 *
 * 重点改进：
 *   1. 默认开启 enableGeoLookup (geo=true)，解决节点名与域名不含城市词时没有城市名的问题
 *   2. 同时查询 server 与 sni/servername 的 IP 归属，并对英文城市名做中文映射
 *   3. 兼容前置真实出口探测脚本输出 ([入口:xxx -> 出口:yyy] 或 proxy._exitCity)
 *   4. 若既无文本城市、GEO 查询也被托管环境拦截/返回空，可通过 debug=true 查看原因
 *
 * 支持参数 ($arguments / URL #参数):
 *   - name: 机场前缀名 (支持 URL Encode)
 *   - nowrap: true/false，前缀是否不使用「」包裹
 *   - mergeproto: true/false，同节点多协议去重合并
 *   - hyfirst: true/false，Hy2 优先于 AnyTLS
 *   - noproto: true/false，是否隐藏协议后缀（默认隐藏）
 *   - city: true/false，是否显示城市名（默认 true）
 *   - geo: true/false，文本无城市时是否查询 server/sni 归属城市（默认 true）
 *   - showentry: true/false，若节点含入口信息，是否标注入口（默认 true）
 *   - emptyfallback: true/false，筛选后无节点时是否回退返回原始 proxies（默认 false 返回 []）
 */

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
  enableGeoLookup: true,
  geoConcurrency: 8,
  geoTimeoutMs: 3000,
  showEntry: true,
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

const COUNTRY_RULES = [
  { regex: /(?:^|[^a-z0-9])(?:hk|hong\s*kong)(?:[^a-z0-9]|$)|香港|狗妈|懒猫global/i, name: '香港', flag: '🇭🇰' },
  { regex: /(?:^|[^a-z0-9])(?:tw|taiwan|taipei|kaohsiung)(?:[^a-z0-9]|$)|台湾|台北|高雄|hinet/i, name: '台湾', flag: '🇹🇼' },
  { regex: /(?:^|[^a-z0-9])(?:jp|japan|tokyo|tyo|nrt|osaka|kix)(?:[^a-z0-9]|$)|日本|东京|大阪|软银/i, name: '日本', flag: '🇯🇵' },
  { regex: /(?:^|[^a-z0-9])(?:sg|singapore|sin)(?:[^a-z0-9]|$)|新加坡|狮城/i, name: '新加坡', flag: '🇸🇬' },
  { regex: /(?:^|[^a-z0-9])(?:us|usa|america|united\s*states|la|lax|los\s*angeles|sjc|san\s*jose|sea|seattle|nyc|new\s*york|ewr|dfw|dallas|texas|ord|chicago|iad|ashburn|virginia|mia|miami|phx|phoenix|slc|pdx|portland|atl|atlanta|sfo|silicon\s*valley|fremont|santa\s*clara|buffalo)(?:[^a-z0-9]|$)|美国|洛杉矶|圣何塞|硅谷|旧金山|弗里蒙特|圣克拉拉|西雅图|纽约|达拉斯|德州|芝加哥|阿什本|弗吉尼亚|迈阿密|凤凰城|盐湖城|波特兰|亚特兰大|水牛城/i, name: '美国', flag: '🇺🇸' },
  { regex: /(?:^|[^a-z0-9])(?:kr|korea|seoul|icn)(?:[^a-z0-9]|$)|韩国|首尔|春川/i, name: '韩国', flag: '🇰🇷' },
  { regex: /(?:^|[^a-z0-9])(?:uk|gb|britain|united\s*kingdom|london|lhr|manchester)(?:[^a-z0-9]|$)|英国|伦敦|曼彻斯特/i, name: '英国', flag: '🇬🇧' },
  { regex: /(?:^|[^a-z0-9])(?:de|germany|frankfurt|fra|berlin)(?:[^a-z0-9]|$)|德国|法兰克福|柏林/i, name: '德国', flag: '🇩🇪' },
  { regex: /(?:^|[^a-z0-9])(?:nl|netherlands|amsterdam|ams)(?:[^a-z0-9]|$)|荷兰|阿姆斯特丹/i, name: '荷兰', flag: '🇳🇱' },
  { regex: /(?:^|[^a-z0-9])(?:ca|canada|toronto|yyz|vancouver|yvr|montreal)(?:[^a-z0-9]|$)|加拿大|多伦多|温哥华|蒙特利尔/i, name: '加拿大', flag: '🇨🇦' },
  { regex: /(?:^|[^a-z0-9])(?:au|australia|sydney|syd|melbourne|mel)(?:[^a-z0-9]|$)|澳大利亚|悉尼|墨尔本/i, name: '澳大利亚', flag: '🇦🇺' }
];

const CITY_RULES = [
  // 美国
  { regex: /(?:^|[^a-z0-9])(?:la|lax|los\s*angeles|el\s*segundo|ontario|walnut)(?:[^a-z0-9]|$)|洛杉矶/i, name: '洛杉矶', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:sjc|san\s*jose|silicon\s*valley|santa\s*clara|fremont)(?:[^a-z0-9]|$)|圣何塞|硅谷|弗里蒙特|圣克拉拉/i, name: '圣何塞', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:sfo|san\s*francisco)(?:[^a-z0-9]|$)|旧金山/i, name: '旧金山', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:sea|seattle)(?:[^a-z0-9]|$)|西雅图/i, name: '西雅图', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:nyc|new\s*york|ewr|newark|secaucus)(?:[^a-z0-9]|$)|纽约/i, name: '纽约', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:dfw|dallas|texas)(?:[^a-z0-9]|$)|达拉斯|德州/i, name: '达拉斯', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:ord|chicago)(?:[^a-z0-9]|$)|芝加哥/i, name: '芝加哥', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:iad|ashburn|virginia|manassas)(?:[^a-z0-9]|$)|阿什本|弗吉尼亚/i, name: '阿什本', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:mia|miami)(?:[^a-z0-9]|$)|迈阿密/i, name: '迈阿密', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:phx|phoenix)(?:[^a-z0-9]|$)|凤凰城/i, name: '凤凰城', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:slc|salt\s*lake)(?:[^a-z0-9]|$)|盐湖城/i, name: '盐湖城', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:pdx|portland|hillsboro)(?:[^a-z0-9]|$)|波特兰/i, name: '波特兰', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:atl|atlanta)(?:[^a-z0-9]|$)|亚特兰大/i, name: '亚特兰大', country: '美国' },
  { regex: /(?:^|[^a-z0-9])(?:buf|buffalo)(?:[^a-z0-9]|$)|水牛城|布法罗/i, name: '水牛城', country: '美国' },
  // 亚太
  { regex: /(?:^|[^a-z0-9])(?:tokyo|tyo|nrt)(?:[^a-z0-9]|$)|东京/i, name: '东京', country: '日本' },
  { regex: /(?:^|[^a-z0-9])(?:osaka|kix)(?:[^a-z0-9]|$)|大阪/i, name: '大阪', country: '日本' },
  { regex: /(?:^|[^a-z0-9])(?:taipei|tpe)(?:[^a-z0-9]|$)|台北/i, name: '台北', country: '台湾' },
  { regex: /(?:^|[^a-z0-9])(?:kaohsiung|khh)(?:[^a-z0-9]|$)|高雄/i, name: '高雄', country: '台湾' },
  { regex: /(?:^|[^a-z0-9])(?:seoul|icn)(?:[^a-z0-9]|$)|首尔/i, name: '首尔', country: '韩国' },
  { regex: /春川/i, name: '春川', country: '韩国' },
  // 欧洲
  { regex: /(?:^|[^a-z0-9])(?:london|lhr)(?:[^a-z0-9]|$)|伦敦/i, name: '伦敦', country: '英国' },
  { regex: /(?:^|[^a-z0-9])(?:frankfurt|fra)(?:[^a-z0-9]|$)|法兰克福/i, name: '法兰克福', country: '德国' },
  { regex: /(?:^|[^a-z0-9])(?:amsterdam|ams)(?:[^a-z0-9]|$)|阿姆斯特丹/i, name: '阿姆斯特丹', country: '荷兰' },
  // 加澳
  { regex: /(?:^|[^a-z0-9])(?:toronto|yyz)(?:[^a-z0-9]|$)|多伦多/i, name: '多伦多', country: '加拿大' },
  { regex: /(?:^|[^a-z0-9])(?:vancouver|yvr)(?:[^a-z0-9]|$)|温哥华/i, name: '温哥华', country: '加拿大' },
  { regex: /(?:^|[^a-z0-9])(?:sydney|syd)(?:[^a-z0-9]|$)|悉尼/i, name: '悉尼', country: '澳大利亚' },
  { regex: /(?:^|[^a-z0-9])(?:melbourne|mel)(?:[^a-z0-9]|$)|墨尔本/i, name: '墨尔本', country: '澳大利亚' }
];

const LINE_BRANDS = [
  { regex: /(?:^|[^a-z0-9])(?:fron|blossom|sixtynet)(?:[^a-z0-9]|$)|家宽|住宅/i, label: '家宽', rank: 1 },
  { regex: /(?:^|[^a-z0-9])(?:bwh|bandwagon)(?:[^a-z0-9]|$)|瓦工/i, label: 'BWH瓦工', rank: 2 },
  { regex: /(?:^|[^a-z0-9])dmit(?:[^a-z0-9]|$)|大妈/i, label: 'DMIT大妈', rank: 3 },
  { regex: /(?:^|[^a-z0-9])(?:lightlayer|ll)(?:[^a-z0-9]|$)/i, label: 'LightLayer', rank: 4 },
  { regex: /(?:^|[^a-z0-9])(?:raksmart|rak)(?:[^a-z0-9]|$)/i, label: 'RakSmart·单向', rank: 5 },
  { regex: /(?:^|[^a-z0-9])4837(?:[^a-z0-9]|$)/i, label: '4837备用', rank: 9 }
];

const PROTO_MAP = {
  anytls: 'AnyTLS',
  hysteria2: 'Hy2'
};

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
  cfg.enableGeoLookup = parseBool(args.geo, cfg.enableGeoLookup);
  cfg.showEntry = parseBool(args.showentry, cfg.showEntry);
  cfg.emptyFallback = parseBool(args.emptyfallback, cfg.emptyFallback);

  if (args.noproto !== undefined && args.noproto !== '') {
    cfg.showProto = !parseBool(args.noproto, true);
  }

  return cfg;
}

function escapeRegex(str) {
  return str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function cleanNodeName(raw) {
  if (!raw || typeof raw !== 'string') return '';
  let s = raw
    .replace(/\s*\d+(?:\.\d+)?\s*[KMGT]?B\s*📊.*$/i, '')
    .replace(/\s*\d+\s*天\s*⏳.*$/i, '')
    .replace(/\b[a-z][a-z0-9-]*(?:\.[a-z0-9-]+)+(?::\d{1,5})?\b/gi, ' ')
    .replace(/\b(Ultra|Max|Plus|Pro|VIP|SVIP|Lite|Mini|IEPL|IPLC|GIA|BGP)(?:[-_\s]+[A-Za-z0-9]+.*|\d+.*)$/i, '$1')
    .replace(/(?:[-_][A-Za-z0-9]{5,10})?(?:[-_](?:anytls|hy2|hysteria2|vless|trojan|vmess|ss|ssr))\b.*$/gi, '')
    .replace(/[\[\(【（]\s*[\)\]】）]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

  return s;
}

function parseProbeMeta(rawName, proxy) {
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
      return { name: COUNTRY_RULES[i].name, flag: COUNTRY_RULES[i].flag };
    }
  }
  return { name: '其他', flag: '🌐' };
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

function detectLineBrand(cleanName, server) {
  const text = `${cleanName} ${server || ''}`;
  for (let i = 0; i < LINE_BRANDS.length; i++) {
    if (LINE_BRANDS[i].regex.test(text)) {
      return LINE_BRANDS[i];
    }
  }
  return { label: '', rank: 6 };
}

function extractTiers(cleanName, tierList) {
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

async function httpGetJson(url, timeoutMs) {
  if (typeof fetch === 'function') {
    const controller = typeof AbortController === 'function' ? new AbortController() : null;
    const timer = setTimeout(() => {
      if (controller) controller.abort();
    }, timeoutMs);
    try {
      const res = await fetch(url, controller ? { signal: controller.signal } : undefined);
      clearTimeout(timer);
      if (!res.ok) return null;
      return await res.json();
    } catch (e) {
      clearTimeout(timer);
      return null;
    }
  }

  if (typeof $httpClient !== 'undefined' && $httpClient && typeof $httpClient.get === 'function') {
    return new Promise((resolve) => {
      let settled = false;
      const timer = setTimeout(() => {
        if (!settled) {
          settled = true;
          resolve(null);
        }
      }, timeoutMs);
      try {
        $httpClient.get({ url, timeout: timeoutMs / 1000 }, (err, resp, body) => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          if (err || !body) return resolve(null);
          try {
            resolve(typeof body === 'string' ? JSON.parse(body) : body);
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

  return null;
}

async function fetchSingleGeo(host, timeoutMs) {
  // 优先走 ip-api (支持中文城市)，失败则回退 ipwho.is (HTTPS，兼容性更强)
  const data1 = await httpGetJson(
    `http://ip-api.com/json/${encodeURIComponent(host)}?lang=zh-CN&fields=status,country,city`,
    timeoutMs
  );
  if (data1 && data1.status === 'success' && (data1.city || data1.country)) {
    return { country: data1.country || '', city: data1.city || '' };
  }

  const data2 = await httpGetJson(
    `https://ipwho.is/${encodeURIComponent(host)}?fields=success,country,city`,
    timeoutMs
  );
  if (data2 && data2.success && (data2.city || data2.country)) {
    return { country: data2.country || '', city: data2.city || '' };
  }

  return null;
}

async function lookupEntryGeo(hosts, concurrency, timeoutMs) {
  const cache = new Map();
  const uniqueHosts = Array.from(new Set(hosts)).slice(0, 80);
  if (uniqueHosts.length === 0) return cache;

  let index = 0;
  const workerCount = Math.min(Math.max(1, concurrency), uniqueHosts.length);

  async function worker() {
    while (index < uniqueHosts.length) {
      const current = uniqueHosts[index++];
      const info = await fetchSingleGeo(current, timeoutMs);
      if (info) {
        cache.set(current, info);
      }
    }
  }

  await Promise.all(Array.from({ length: workerCount }, () => worker()));
  return cache;
}

async function operator(proxies) {
  if (!Array.isArray(proxies) || proxies.length === 0) return proxies;

  const cfg = parseConfig();
  const protoOrder = cfg.hyFirst ? ['hysteria2', 'anytls'] : ['anytls', 'hysteria2'];

  const filtered = [];
  const hostsNeedGeo = [];

  for (let i = 0; i < proxies.length; i++) {
    const p = proxies[i];
    if (!p || typeof p !== 'object') continue;

    const type = String(p.type || '').toLowerCase();
    if (!cfg.allowedProtos.includes(type)) continue;

    const rawName = String(p.name || '');
    const isJunk = cfg.junkKeywords.some(kw => rawName.includes(kw));
    if (isJunk) continue;

    const probe = parseProbeMeta(rawName, p);
    const clean = cleanNodeName(rawName);
    if (!clean && !probe.exitText) continue;

    const sniHost = String(p.sni || p.servername || '').trim();
    const serverHost = String(p.server || '').trim();
    const detectSource = probe.exitText
      ? `${probe.exitText} ${clean} ${serverHost} ${sniHost}`
      : `${clean} ${serverHost} ${sniHost}`;

    const country = detectCountry(detectSource);
    const city = cfg.showCity ? detectCity(detectSource, country.name) : '';
    const brand = detectLineBrand(clean, `${serverHost} ${sniHost}`);
    const tiers = extractTiers(clean, cfg.tierList);

    if (brand.label === '家宽' && !tiers.includes('家宽')) {
      tiers.unshift('家宽');
    }

    const rate = extractRate(clean);
    const queryHost = serverHost || sniHost;

    if (cfg.enableGeoLookup && cfg.showCity && !city && queryHost) {
      hostsNeedGeo.push(queryHost);
    }

    filtered.push({
      proxy: p,
      type,
      cleanName: clean,
      country,
      city,
      queryHost,
      entry: probe.entry,
      brand,
      tiers,
      rate,
      tierRank: getTierRank(tiers)
    });
  }

  if (filtered.length === 0) {
    return cfg.emptyFallback ? proxies : [];
  }

  let geoHitCount = 0;
  if (cfg.enableGeoLookup && hostsNeedGeo.length > 0) {
    const geoMap = await lookupEntryGeo(hostsNeedGeo, cfg.geoConcurrency, cfg.geoTimeoutMs);
    for (let i = 0; i < filtered.length; i++) {
      const item = filtered[i];
      if (item.city) continue;
      const geo = geoMap.get(item.queryHost);
      if (!geo) continue;

      if (item.country.name === '其他' && geo.country) {
        const detectedC = detectCountry(geo.country);
        if (detectedC.name !== '其他') item.country = detectedC;
      }
      if (geo.city) {
        const mappedCity = detectCity(geo.city, item.country.name);
        item.city = mappedCity || geo.city;
        if (item.city) geoHitCount++;
      }
    }
  }

  const dedupMap = new Map();
  for (let i = 0; i < filtered.length; i++) {
    const item = filtered[i];
    const host = String(item.proxy.server || '').toLowerCase().trim();
    const sni = String(item.proxy.sni || item.proxy.servername || '').toLowerCase().trim();
    const protoKey = cfg.mergeProto ? 'merged' : item.type;
    const tierKey = item.tiers.join('+');
    const fingerprint = [host, sni, item.country.name, item.city, protoKey, tierKey, item.rate].join('|');

    if (!dedupMap.has(fingerprint)) {
      dedupMap.set(fingerprint, item);
    } else {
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
  }

  const deduped = Array.from(dedupMap.values());

  deduped.sort((a, b) => {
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

    return String(a.proxy.server || '').localeCompare(String(b.proxy.server || ''));
  });

  const groupTotals = {};
  for (let i = 0; i < deduped.length; i++) {
    const item = deduped[i];
    const gKey = [
      item.country.name,
      item.city,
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

  const result = [];
  for (let i = 0; i < deduped.length; i++) {
    const item = deduped[i];
    counters[item._gKey] = (counters[item._gKey] || 0) + 1;
    const total = groupTotals[item._gKey];
    const idxStr = (cfg.hideSingleIndex && total === 1)
      ? ''
      : String(counters[item._gKey]).padStart(2, '0');

    const regionStr = (item.city && item.city !== item.country.name)
      ? `${item.country.name}${cfg.citySeparator}${item.city}`
      : item.country.name;

    const brandTag = (item.brand.label && item.brand.label !== '家宽') ? item.brand.label : '';
    const protoTag = cfg.showProto ? (PROTO_MAP[item.type] || item.type.toUpperCase()) : '';
    const entryTag = (cfg.showEntry && item.entry) ? `[入:${item.entry}]` : '';
    const tags = [brandTag, ...item.tiers, item.rate, entryTag, protoTag].filter(Boolean);
    const tagsStr = tags.join(cfg.tagSeparator);

    const parts = [
      prefixStr + item.country.flag + ' ' + regionStr,
      idxStr,
      tagsStr
    ].filter(Boolean);

    result.push({
      ...item.proxy,
      name: parts.join(' ').replace(/\s+/g, ' ').trim()
    });
  }

  if (typeof $substore !== 'undefined' && typeof $substore.notify === 'function') {
    const geoTip = cfg.enableGeoLookup ? `（GEO补全 ${geoHitCount} 个）` : '';
    $substore.notify('节点净化完成', `原始 ${proxies.length} → 去重后 ${result.length} 个${geoTip}`);
  }

  return result;
}