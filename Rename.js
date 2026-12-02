const CFG = {
  tpl: '{prefix}{in_label}{flag} {country}{city_tag} {index} {tags}',
  wrapL: '「',
  wrapR: '」 ',
  noWrap: false,
  junk: ['剩余流量', '套餐到期', '距离下次重置', '官网', '网址', '导航', '防失联', 'TG群', '频道', '公告', '过期', '重置', '更新订阅', '时间', '流量'],
  tiers: ['IEPL', 'IPLC', '专线', '家宽', '住宅', 'BGP', 'GIA', '软银', '9929', 'CMIN2', '4837', 'Ultra', 'Max', 'Plus', 'Pro', 'SVIP', 'VIP', 'Lite', 'Mini', '高级', '游戏'],
  tierMap: {
    'iepl': 'IEPL', 'iplc': 'IPLC', 'bgp': 'BGP', 'gia': 'GIA', 'cmin2': 'CMIN2',
    'ultra': 'Ultra', 'max': 'Max', 'plus': 'Plus', 'pro': 'Pro', 'svip': 'SVIP',
    'vip': 'VIP', 'lite': 'Lite', 'mini': 'Mini'
  },
  lineRules: [
    { re: /blossom|sixtynet|frontier|fron|家宽|住宅|isp/i, tag: '家宽', rank: 1 },
    { re: /bwh|bandwagon|mega|瓦工|搬瓦工/i, tag: 'BWH瓦工', rank: 2 },
    { re: /dmit|corona|大妈/i, tag: 'DMIT大妈', rank: 3 },
    { re: /lightlayer|ll-/i, tag: 'LightLayer', rank: 4 },
    { re: /raksmart|rak/i, tag: 'RakSmart·单向', rank: 5 },
    { re: /4837|bestvm|备用|应急/i, tag: '4837备用', rank: 6 }
  ],
  excludeCountries: [],
  cityCountries: ['US', 'CA', 'AU', 'RU'],
  prefix: '',
  sep: ' · ',
  onlyCnEntry: true,
  showEntry: true,
  showProto: true,
  showSubTag: false,
  showPing: false,
  hideSingleIdx: true,
  detectNative: true,
  nativeTag: '原生',
  hide1x: true,
  mergeProto: false,
  allowedProtos: ['anytls', 'hysteria2'],
  protoPriority: ['anytls', 'hysteria2'],
  countryOrder: ['香港', '台湾', '日本', '新加坡', '美国', '韩国', '英国', '德国', '荷兰', '加拿大', '澳大利亚'],
  switchMs: 15,
  ewmaAlpha: 0.6,
  concurrency: 10,
  firstTimeout: 2500,
  cachedTimeout: 0,
  cacheHours: 48,
  maxCache: 600,
  testUrl: 'http://1.1.1.1',
  protoMap: { 'anytls': 'AnyTLS', 'hysteria2': 'Hy2' }
};

const CACHE_KEY = 'gm_loon_v27_1';

const COUNTRIES = {
  'CN': ['中国', '🇨🇳'], 'US': ['美国', '🇺🇸'], 'HK': ['香港', '🇭🇰'], 'JP': ['日本', '🇯🇵'],
  'SG': ['新加坡', '🇸🇬'], 'TW': ['台湾', '🇹🇼'], 'KR': ['韩国', '🇰🇷'], 'GB': ['英国', '🇬🇧'],
  'DE': ['德国', '🇩🇪'], 'NL': ['荷兰', '🇳🇱'], 'CA': ['加拿大', '🇨🇦'], 'AU': ['澳大利亚', '🇦🇺'],
  'FR': ['法国', '🇫🇷'], 'RU': ['俄罗斯', '🇷🇺'], 'IN': ['印度', '🇮🇳'], 'TR': ['土耳其', '🇹🇷'],
  'MY': ['马来西亚', '🇲🇾'], 'TH': ['泰国', '🇹🇭'], 'VN': ['越南', '🇻🇳'], 'PH': ['菲律宾', '🇵🇭']
};

const CITIES = {
  'San Jose': '圣何塞', 'Los Angeles': '洛杉矶', 'Seattle': '西雅图', 'Santa Clara': '圣克拉拉',
  'Fremont': '弗里蒙特', 'Phoenix': '凤凰城', 'Dallas': '达拉斯', 'Chicago': '芝加哥',
  'New York': '纽约', 'Ashburn': '阿什本', 'Miami': '迈阿密', 'Atlanta': '亚特兰大',
  'Denver': '丹佛', 'Salt Lake City': '盐湖城', 'Portland': '波特兰', 'San Francisco': '旧金山',
  'Tokyo': '东京', 'Osaka': '大阪', 'Seoul': '首尔', 'London': '伦敦',
  'Frankfurt': '法兰克福', 'Amsterdam': '阿姆斯特丹', 'Toronto': '多伦多', 'Vancouver': '温哥华',
  'Sydney': '悉尼', 'Melbourne': '墨尔本', 'Moscow': '莫斯科'
};

const DC_RE = /amazon|aws|google|gcp|microsoft|azure|oracle|digitalocean|linode|akamai|vultr|ovh|hetzner|cloudflare|alibaba|aliyun|tencent|huawei|zenlayer|cogent|quadranet|psychz|multacom|colocrossing|leaseweb|choopa|constant|contabo|scaleway|upcloud|bandwagon|bwh|dmit|racknerd|cloudcone|cloudnium|dedirock|hostdzire|raksmart|lightlayer|aethercloud|sixtynet|blossom|novixlink|matrixidc|bestvm|gcore|datacamp|m247|serverius|frantech|buyvm|sharktech|ceranetworks|krypt|zenlayer/i;
const ISP_RE = /comcast|at&t|att|verizon|spectrum|charter|cox|frontier|centurylink|t-mobile|ntt|kddi|softbank|rakuten|hkt|pccw|hinet|chunghwa|cht|taiwan mobile|fareastone|singtel|starhub|m1|kt|sk broadband|lg uplus|bt|virgin media|deutsche telekom|vodafone|orange|telstra|rogers|bell/i;

function getArgs() {
  const a = (typeof $arguments !== 'undefined' && $arguments) ? $arguments : {};
  const c = Object.assign({}, CFG);
  if (a.name) {
    try { c.prefix = decodeURIComponent(String(a.name)).trim(); } catch (e) { c.prefix = String(a.name).trim(); }
  }
  if (a.nowrap !== undefined && a.nowrap !== false && a.nowrap !== 'false') c.noWrap = true;
  if (a.noentry !== undefined) c.showEntry = false;
  if (a.nocity !== undefined) c.cityCountries = [];
  if (a.noproto !== undefined) c.showProto = false;
  if (a.nonative !== undefined) c.detectNative = false;
  if (a.mergeproto !== undefined) c.mergeProto = true;
  if (a.hyfirst !== undefined) c.protoPriority = ['hysteria2', 'anytls'];
  if (a.ping !== undefined) {
    c.showPing = true;
    if (c.cachedTimeout === 0) c.cachedTimeout = 1000;
  }
  if (a.timeout && !isNaN(Number(a.timeout))) c.firstTimeout = Number(a.timeout);
  if (a.cd !== undefined && !isNaN(Number(a.cd))) c.cachedTimeout = Number(a.cd);
  if (a.bs && !isNaN(Number(a.bs))) c.concurrency = Math.max(1, Math.min(16, Number(a.bs)));
  if (a.subtag !== undefined) c.showSubTag = true;
  c.refresh = a.refresh !== undefined;
  return c;
}

function cleanName(raw) {
  if (!raw) return '';
  return String(raw)
    .replace(/\s*\d+(?:\.\d+)?\s*[KMGT]?B\s*📊.*$/i, '')
    .replace(/\s*\d+\s*天\s*⏳.*$/i, '')
    .replace(/[-_\s]+(?:anytls|hysteria2|hy2|vless|vmess|trojan|tuic|ss|ssr)$/i, '')
    .replace(/[-_\s]+[A-Fa-f0-9]{4,8}(?=[-_\s|]|$)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

function getFp(p) {
  return [p.type, p.server, p.port, p.uuid || p.password || '', p.servername || p.sni || '', p.network || '', p.obfs || ''].join('|');
}

function parseMeta(raw, server, c) {
  const name = cleanName(raw);
  const full = name + ' ' + (server || '');
  let lineTag = '';
  let lineRank = 99;
  for (let i = 0; i < c.lineRules.length; i++) {
    if (c.lineRules[i].re.test(full)) {
      lineTag = c.lineRules[i].tag;
      lineRank = c.lineRules[i].rank;
      break;
    }
  }
  const rm = name.match(/(?:(?:\[|\(|【|\s|^)([0-9]+(?:\.[0-9]+)?)\s*(?:x|X|倍)(?:\]|\)|】|\s|$))|(?:(?:x|X)([0-9]+(?:\.[0-9]+)?)(?:\]|\)|】|\s|$))/);
  let rate = '';
  if (rm) {
    const v = parseFloat(rm[1] || rm[2]);
    if (!isNaN(v) && !(c.hide1x && v === 1)) rate = v + 'x';
  }
  const tiers = [];
  for (let i = 0; i < c.tiers.length; i++) {
    const kw = c.tiers[i];
    if (kw === lineTag) continue;
    const esc = kw.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const re = /^[a-zA-Z0-9]+$/.test(kw) ? new RegExp('(?:^|[^a-zA-Z0-9])' + esc + '(?:[^a-zA-Z0-9]|$)', 'i') : new RegExp(esc, 'i');
    if (re.test(name)) {
      const norm = c.tierMap[kw.toLowerCase()] || kw;
      if (tiers.indexOf(norm) === -1) tiers.push(norm);
    }
  }
  let tierRank = 99;
  if (/IEPL|IPLC|专线/.test(tiers.join(' '))) tierRank = 1;
  else if (lineTag === '家宽' || /家宽|住宅/.test(tiers.join(' '))) tierRank = 2;
  else if (tiers.indexOf('Ultra') !== -1) tierRank = 3;
  else if (tiers.indexOf('Max') !== -1) tierRank = 4;
  else if (tiers.indexOf('Plus') !== -1) tierRank = 5;
  else if (tiers.indexOf('Pro') !== -1) tierRank = 6;
  return { clean: name, lineTag: lineTag, lineRank: lineRank, rate: rate, tier: tiers.join(' '), tierRank: tierRank };
}

function getCnIsp(d) {
  const s = ((d.isp || '') + ' ' + (d.as || '') + ' ' + (d.org || '')).toLowerCase();
  if (/chinanet|telecom|ctcc|4134|4809|23764/.test(s)) return '🅳';
  if (/unicom|cncgroup|4837|9929|10099/.test(s)) return '🅻';
  if (/mobile|cmnet|9808|58453/.test(s)) return '🆈';
  return /edu|cernet/.test(s) ? '教育网' : 'BGP';
}

function isNative(out, tier, lineTag) {
  if (/原生|家宽|住宅/.test(tier) || lineTag === '家宽') return false;
  const info = (out.isp || '') + ' ' + (out.org || '') + ' ' + (out.as || '');
  if (DC_RE.test(info)) return false;
  if (ISP_RE.test(info)) return true;
  return out.hosting === false;
}

async function resolveDns($, host, timeout) {
  if (!host || /^(?:\d{1,3}\.){3}\d{1,3}$/.test(host) || host.indexOf(':') !== -1) return host;
  try {
    const res = await $.http.get({
      url: 'https://223.5.5.5/resolve?name=' + encodeURIComponent(host) + '&type=A',
      headers: { 'Accept': 'application/dns-json' },
      timeout: Math.min(timeout, 1500)
    });
    const j = JSON.parse(res.body);
    if (j && Array.isArray(j.Answer)) {
      const a = j.Answer.find(function (r) { return r.type === 1 && r.data; });
      if (a) return a.data;
    }
  } catch (e) {}
  return host;
}

async function queryGeo($, target, proxy, timeout) {
  try {
    const t0 = Date.now();
    const req = {
      url: 'http://ip-api.com/json/' + (target ? encodeURIComponent(target) : '') + '?fields=status,country,countryCode,city,isp,org,as,hosting,query&lang=zh-CN',
      timeout: timeout
    };
    if (proxy) req.node = proxy;
    const res = await $.http.get(req);
    const d = JSON.parse(res.body);
    if (d && d.status === 'success' && d.query) {
      d.rtt = Date.now() - t0;
      return d;
    }
  } catch (e) {}

  try {
    const t0 = Date.now();
    const req = {
      url: 'http://ipwho.is/' + (target ? encodeURIComponent(target) : ''),
      timeout: timeout
    };
    if (proxy) req.node = proxy;
    const res = await $.http.get(req);
    const d = JSON.parse(res.body);
    if (d && d.success && d.ip) {
      return {
        status: 'success',
        query: d.ip,
        country: d.country,
        countryCode: d.country_code,
        city: d.city || '',
        isp: (d.connection && d.connection.isp) ? d.connection.isp : '',
        org: (d.connection && d.connection.org) ? d.connection.org : '',
        as: (d.connection && d.connection.asn) ? ('AS' + d.connection.asn) : '',
        hosting: d.type === 'hosting',
        rtt: Date.now() - t0
      };
    }
  } catch (e) {}

  return null;
}

async function runPool(items, limit, worker) {
  const out = new Array(items.length);
  let idx = 0;
  const n = Math.min(limit, items.length);
  const runners = [];
  for (let i = 0; i < n; i++) {
    runners.push((async function () {
      while (true) {
        const cur = idx++;
        if (cur >= items.length) break;
        out[cur] = await worker(items[cur], cur);
      }
    })());
  }
  await Promise.all(runners);
  return out;
}

async function operator(proxies) {
  const $ = $substore;
  const c = getArgs();
  const tStart = Date.now();
  const ttl = c.cacheHours * 3600000;

  if (!Array.isArray(proxies) || proxies.length === 0) return proxies;

  const seenFp = new Set();
  const filtered = [];
  for (let i = 0; i < proxies.length; i++) {
    const p = proxies[i];
    if (!p || !p.name) continue;
    const cn = cleanName(p.name);
    if (!cn || c.junk.some(function (k) { return cn.indexOf(k) !== -1; })) continue;
    const proto = String(p.type || '').toLowerCase();
    if (c.allowedProtos.indexOf(proto) === -1) continue;
    const fp = getFp(p);
    if (seenFp.has(fp)) continue;
    seenFp.add(fp);
    filtered.push({ proxy: p, fp: fp, proto: proto, meta: parseMeta(p.name, p.server, c) });
  }

  if (filtered.length === 0) return proxies;

  let store = { entries: {}, nodes: {}, winners: {} };
  let dirty = c.refresh;
  if (!c.refresh) {
    try {
      const raw = $.read(CACHE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw);
        if (parsed && parsed.nodes) {
          store = {
            entries: parsed.entries || {},
            nodes: parsed.nodes || {},
            winners: parsed.winners || {}
          };
        }
      }
    } catch (e) {}
  }

  function prune(bucket) {
    const keys = Object.keys(bucket).filter(function (k) { return bucket[k] && bucket[k].ts && (tStart - bucket[k].ts <= ttl); });
    if (keys.length > c.maxCache) {
      keys.sort(function (a, b) { return bucket[b].ts - bucket[a].ts; });
      for (let i = c.maxCache; i < keys.length; i++) delete bucket[keys[i]];
    }
    const allKeys = Object.keys(bucket);
    for (let i = 0; i < allKeys.length; i++) {
      if (keys.indexOf(allKeys[i]) === -1) delete bucket[allKeys[i]];
    }
  }
  prune(store.entries);
  prune(store.nodes);

  if (c.showEntry) {
    const hosts = [];
    for (let i = 0; i < filtered.length; i++) {
      const h = filtered[i].proxy.server;
      if (h && (!store.entries[h] || (tStart - store.entries[h].ts > ttl)) && hosts.indexOf(h) === -1) {
        hosts.push(h);
      }
    }
    if (hosts.length > 0) {
      await runPool(hosts, c.concurrency, async function (h) {
        const ip = await resolveDns($, h, c.firstTimeout);
        const geo = await queryGeo($, ip, null, c.firstTimeout);
        store.entries[h] = { data: geo, ts: tStart };
        dirty = true;
      });
    }
  }

  const results = await runPool(filtered, c.concurrency, async function (item) {
    const { proxy, fp, proto, meta } = item;
    const cached = store.nodes[fp];
    const inEntry = store.entries[proxy.server];
    const inData = inEntry ? inEntry.data : null;

    if (cached && cached.out) {
      let ping = cached.ping || cached.out.rtt || 300;
      if (c.cachedTimeout > 0) {
        try {
          const t0 = Date.now();
          await $.http.get({ url: c.testUrl, node: proxy, timeout: c.cachedTimeout });
          const live = Date.now() - t0;
          ping = Math.round(c.ewmaAlpha * live + (1 - c.ewmaAlpha) * ping);
          cached.ping = ping;
          dirty = true;
        } catch (e) {
          ping += 150;
        }
      }
      return { proxy: proxy, fp: fp, proto: proto, meta: meta, inData: inData, out: cached.out, ping: ping };
    }

    const out = await queryGeo($, '', proxy, c.firstTimeout);
    if (!out) return null;
    const ping = out.rtt || 300;
    store.nodes[fp] = { out: out, ping: ping, ts: tStart };
    dirty = true;
    return { proxy: proxy, fp: fp, proto: proto, meta: meta, inData: inData, out: out, ping: ping };
  });

  const valid = results.filter(Boolean);

  if (valid.length === 0) {
    if (typeof $.notify === 'function') $.notify('Sub-Store 熔断保底', '节点探测全部超时，已保留清洗后的列表');
    return filtered.map(function (x) {
      x.proxy.name = '离线保底 · ' + x.meta.clean;
      return x.proxy;
    });
  }

  const groups = new Map();
  for (let i = 0; i < valid.length; i++) {
    const item = valid[i];
    const cInfo = COUNTRIES[item.out.countryCode] || [item.out.country || '未知', '🌐'];
    if (c.excludeCountries.indexOf(cInfo[0]) !== -1) continue;
    const protoKey = c.mergeProto ? 'ALL' : item.proto;
    const key = [item.out.query, protoKey, item.meta.tier, item.meta.rate].join('|');
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(item);
  }

  const deduped = [];
  groups.forEach(function (list, key) {
    list.sort(function (a, b) {
      if (a.meta.lineRank !== b.meta.lineRank) return a.meta.lineRank - b.meta.lineRank;
      const pA = c.protoPriority.indexOf(a.proto);
      const pB = c.protoPriority.indexOf(b.proto);
      const rA = pA === -1 ? 99 : pA;
      const rB = pB === -1 ? 99 : pB;
      if (rA !== rB) return rA - rB;
      return a.ping - b.ping;
    });

    let chosen = list[0];
    const lastFp = store.winners[key];
    if (lastFp && chosen.fp !== lastFp) {
      const inc = list.find(function (x) { return x.fp === lastFp; });
      if (inc && inc.meta.lineRank === chosen.meta.lineRank && inc.proto === chosen.proto && (inc.ping - chosen.ping) < c.switchMs) {
        chosen = inc;
      }
    }
    if (store.winners[key] !== chosen.fp) {
      store.winners[key] = chosen.fp;
      dirty = true;
    }
    deduped.push(chosen);
  });

  if (dirty) {
    try { $.write(JSON.stringify(store), CACHE_KEY); } catch (e) {}
  }

  const enriched = deduped.map(function (item) {
    const cInfo = COUNTRIES[item.out.countryCode] || [item.out.country || '未知', '🌐'];
    const rawCity = (item.out.city || '').trim();
    const city = CITIES[rawCity] || rawCity;
    const cityTag = (c.cityCountries.indexOf(item.out.countryCode) !== -1 && city && city !== cInfo[0]) ? ('·' + city) : '';

    let inLabel = '';
    if (c.showEntry && item.inData && item.inData.query && item.inData.query !== item.out.query) {
      if (item.inData.countryCode === 'CN') {
        inLabel = getCnIsp(item.inData) + (item.inData.city || '').replace(/市$/, '') + ' → ';
      } else if (!c.onlyCnEntry) {
        const ic = COUNTRIES[item.inData.countryCode] || [item.inData.country || '境外', '🌐'];
        inLabel = ic[1] + ' ' + ic[0] + ' → ';
      }
    }

    const gKey = [cInfo[0], cityTag, item.meta.tierRank, item.meta.tier, item.meta.lineRank, item.meta.lineTag].join('_');
    return Object.assign({}, item, { country: cInfo[0], flag: cInfo[1], cityTag: cityTag, inLabel: inLabel, gKey: gKey });
  });

  enriched.sort(function (a, b) {
    const oA = c.countryOrder.indexOf(a.country);
    const oB = c.countryOrder.indexOf(b.country);
    const rA = oA === -1 ? 99 : oA;
    const rB = oB === -1 ? 99 : oB;
    if (rA !== rB) return rA - rB;
    if (a.meta.tierRank !== b.meta.tierRank) return a.meta.tierRank - b.meta.tierRank;
    if (a.meta.lineRank !== b.meta.lineRank) return a.meta.lineRank - b.meta.lineRank;
    if (a.cityTag !== b.cityTag) return a.cityTag.localeCompare(b.cityTag, 'zh-CN');
    if (a.ping !== b.ping) return a.ping - b.ping;
    return a.proto.localeCompare(b.proto);
  });

  const totals = {};
  for (let i = 0; i < enriched.length; i++) {
    const k = enriched[i].gKey;
    totals[k] = (totals[k] || 0) + 1;
  }

  const counts = {};
  const finalList = enriched.map(function (item) {
    const { proxy, out, ping, proto, meta, country, flag, cityTag, inLabel, gKey } = item;
    const rawPre = c.prefix || ((c.showSubTag && proxy._subName) ? proxy._subName : '');
    const prefixStr = rawPre ? (c.noWrap ? (rawPre + ' ') : (c.wrapL + rawPre + c.wrapR)) : '';

    const nativeStr = (c.detectNative && isNative(out, meta.tier, meta.lineTag)) ? c.nativeTag : '';
    const v6Str = (out.query && out.query.indexOf(':') !== -1) ? 'IPv6' : '';
    const pingStr = (c.showPing && ping && ping < 999) ? (ping + 'ms') : '';
    const protoStr = c.showProto ? (c.protoMap[proto] || proto.toUpperCase()) : '';

    const tags = [meta.lineTag, meta.tier, nativeStr, meta.rate, v6Str, pingStr, protoStr].filter(Boolean).join(c.sep);

    counts[gKey] = (counts[gKey] || 0) + 1;
    const idxStr = (c.hideSingleIdx && totals[gKey] === 1) ? '' : String(counts[gKey]).padStart(2, '0');

    proxy.name = c.tpl
      .replace('{prefix}', prefixStr)
      .replace('{in_label}', inLabel)
      .replace('{flag}', flag)
      .replace('{country}', country)
      .replace('{city_tag}', cityTag)
      .replace('{index}', idxStr)
      .replace('{tags}', tags)
      .replace(/\s+/g, ' ')
      .trim();

    return proxy;
  });

  const sec = ((Date.now() - tStart) / 1000).toFixed(2);
  if (typeof $.notify === 'function') {
    $.notify('Loon 节点净化完成', '原 ' + proxies.length + ' → 独立真机 ' + finalList.length + ' 个（' + sec + 's）');
  }

  return finalList;
}
