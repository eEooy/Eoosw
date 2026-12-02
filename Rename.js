const CFG = {
  tpl: '{prefix}{in}{flag} {country}{city} {idx} {tags}',
  wrap: ['「', '」 '],
  noWrap: false,
  prefix: '',
  sep: ' · ',
  onlyCnIn: true,
  showIn: true,
  showProto: true,
  showPing: false,
  hideOne: true,
  native: true,
  hide1x: true,
  mergeProto: false,
  hyFirst: false,
  junk: ['剩余流量', '套餐到期', '距离下次重置', '官网', '网址', '导航', '防失联', 'TG群', '频道', '公告', '过期', '重置', '更新订阅', '时间', '流量'],
  tiers: ['IEPL', 'IPLC', '家宽', '住宅', '专线', 'GIA', '软银', '4837', 'Plus', 'Pro', 'Ultra', 'Max', 'VIP', 'SVIP', 'BGP', 'Lite', 'Mini', '游戏', '高级'],
  cityCountries: ['US', 'CA', 'AU', 'RU'],
  excludeCountries: [],
  order: ['香港', '台湾', '日本', '新加坡', '美国', '韩国', '英国', '德国', '荷兰', '加拿大', '澳大利亚'],
  conc: 12,
  tFirst: 1800,
  tCache: 0,
  ttl: 48 * 3600000,
  maxCache: 600,
  debounce: 15,
  alpha: 0.6,
  testUrl: 'http://1.1.1.1'
};

const CK = 'gm_loon_v27';
const C_MAP = { CN:['中国','🇨🇳'], US:['美国','🇺🇸'], HK:['香港','🇭🇰'], JP:['日本','🇯🇵'], SG:['新加坡','🇸🇬'], TW:['台湾','🇹🇼'], KR:['韩国','🇰🇷'], GB:['英国','🇬🇧'], DE:['德国','🇩🇪'], NL:['荷兰','🇳🇱'], CA:['加拿大','🇨🇦'], AU:['澳大利亚','🇦🇺'], FR:['法国','🇫🇷'], RU:['俄罗斯','🇷🇺'], IN:['印度','🇮🇳'], TR:['土耳其','🇹🇷'], MY:['马来西亚','🇲🇾'], TH:['泰国','🇹🇭'], VN:['越南','🇻🇳'], PH:['菲律宾','🇵🇭'] };
const CITY_MAP = { 'San Jose':'圣何塞', 'Los Angeles':'洛杉矶', 'Seattle':'西雅图', 'Santa Clara':'圣克拉拉', 'Fremont':'弗里蒙特', 'Phoenix':'凤凰城', 'Dallas':'达拉斯', 'Chicago':'芝加哥', 'New York':'纽约', 'Ashburn':'阿什本', 'Miami':'迈阿密', 'Atlanta':'亚特兰大', 'Denver':'丹佛', 'Salt Lake City':'盐湖城', 'Portland':'波特兰', 'San Francisco':'旧金山', 'Tokyo':'东京', 'Osaka':'大阪', 'Seoul':'首尔', 'London':'伦敦', 'Frankfurt':'法兰克福', 'Amsterdam':'阿姆斯特丹', 'Toronto':'多伦多', 'Vancouver':'温哥华', 'Sydney':'悉尼', 'Melbourne':'墨尔本', 'Moscow':'莫斯科' };
const IDC_RE = /amazon|aws|google|gcp|microsoft|azure|oracle|digitalocean|vultr|linode|akamai|cloudflare|ovh|hetzner|choopa|datacamp|m247|zenlayer|cogent|gtt|telia|hurricane|he\.net|quadranet|psychz|multacom|sharktech|racknerd|cloudcone|dedirock|hostdzire|raksmart|lightlayer|bandwagon|bwh|it7|dmit|colocrossing|tencent|alibaba|aliyun|huawei|ucloud/i;
const RES_RE = /frontier|comcast|verizon|at&t|att|charter|spectrum|cox|t-mobile|ntt|kddi|softbank|hinet|chunghwa|hkt|pccw|singtel|starhub|kt|skt|lg u\+|virgin|bt|deutsche telekom|orange|blossom|sixtynet/i;
const LINES = [
  [/家宽|住宅|frontier|blossom|sixtynet/i, '家宽', 0],
  [/bwh|bandwagon|瓦工|mega/i, 'BWH瓦工', 1],
  [/dmit|大妈|corona/i, 'DMIT大妈', 2],
  [/lightlayer/i, 'LightLayer', 3],
  [/raksmart/i, 'RakSmart·单向', 4],
  [/4837|bestvm|备用|应急/i, '4837备用', 6]
];

const esc = s => s.replace(/[.*+?^${}()|[\]\]/g, '\$&');
const isIp = s => /^(?:\d{1,3}\.){3}\d{1,3}$/.test(s) || s.includes(':');
const fpOf = p => `${p.type}|${p.server}|${p.port}|${p.uuid || p.password || ''}|${p.servername || p.sni || ''}`;

const cleanName = s => (s || '')
  .replace(/\s*\d+(?:\.\d+)?\s*[KMGT]?B\s*📊.*$/i, '')
  .replace(/\s*\d+\s*天\s*⏳.*$/i, '')
  .replace(/[-_][A-Za-z0-9]{5,}(?:[-_](?:anytls|hy2|hysteria2|vless|vmess|trojan|ss))?$/i, '')
  .trim();

function getCfg() {
  const a = typeof $arguments !== 'undefined' && $arguments ? $arguments : {};
  const c = { ...CFG };
  if (a.name) { try { c.prefix = decodeURIComponent(String(a.name)).trim(); } catch { c.prefix = String(a.name).trim(); } }
  if (a.nowrap !== undefined && a.nowrap !== false && a.nowrap !== 'false') c.noWrap = true;
  if (a.noentry !== undefined) c.showIn = false;
  if (a.nocity !== undefined) c.cityCountries = [];
  if (a.noproto !== undefined) c.showProto = false;
  if (a.nonative !== undefined) c.native = false;
  if (a.mergeproto !== undefined) c.mergeProto = true;
  if (a.hyfirst !== undefined) c.hyFirst = true;
  if (a.ping !== undefined) { c.showPing = true; if (!c.tCache) c.tCache = 1000; }
  if (a.cd !== undefined && !isNaN(+a.cd)) c.tCache = +a.cd;
  if (a.timeout && !isNaN(+a.timeout)) c.tFirst = +a.timeout;
  if (a.bs && !isNaN(+a.bs)) c.conc = Math.max(1, Math.min(20, +a.bs));
  c.refresh = a.refresh !== undefined;
  return c;
}

function parseMeta(raw, server, c) {
  const name = cleanName(raw);
  const tiers = [];
  for (const k of c.tiers) {
    const re = /^[a-zA-Z0-9]+$/.test(k) ? new RegExp(`(?:^|[^a-zA-Z0-9])${esc(k)}(?:[^a-zA-Z0-9]|$)`, 'i') : new RegExp(esc(k), 'i');
    if (re.test(name) && !tiers.some(x => x.toLowerCase() === k.toLowerCase())) tiers.push(k);
  }
  const rm = name.match(/(?:(?:\[|\(|【|\s|^)([0-9]+(?:\.[0-9]+)?)\s*(?:x|X|倍)(?:\]|\)|】|\s|$))|(?:(?:x|X)([0-9]+(?:\.[0-9]+)?)(?:\]|\)|】|\s|$))/);
  const rv = rm ? parseFloat(rm[1] || rm[2]) : NaN;
  const rate = !isNaN(rv) && !(c.hide1x && rv === 1) ? `${rv}x` : '';
  const src = `${name} ${server}`;
  let line = '', lineRank = 5;
  for (const [re, label, rank] of LINES) {
    if (re.test(src)) { line = label; lineRank = rank; break; }
  }
  const tStr = tiers.join(' ');
  const tierRank = /IEPL|IPLC|专线|家宽|住宅/i.test(tStr) ? 0 : /GIA|软银/i.test(tStr) ? 1 : /Plus|Ultra|Max/i.test(tStr) ? 2 : /Pro|VIP|SVIP/i.test(tStr) ? 3 : 4;
  return { name, tiers, tStr, rate, line, lineRank, tierRank };
}

async function doh($, host, t) {
  if (isIp(host)) return host;
  try {
    const r = await $.http.get({ url: `https://223.5.5.5/resolve?name=${encodeURIComponent(host)}&type=A`, headers: { Accept: 'application/dns-json' }, timeout: Math.min(t, 1200) });
    const ans = JSON.parse(r.body)?.Answer;
    const hit = Array.isArray(ans) && ans.find(x => x.type === 1 && x.data);
    if (hit) return hit.data;
  } catch {}
  return host;
}

async function geo($, ip, node, t) {
  const req1 = { url: `http://ip-api.com/json/${ip ? encodeURIComponent(ip) : ''}?fields=status,country,countryCode,city,isp,org,as,hosting,query&lang=zh-CN`, timeout: t };
  if (node) req1.node = node;
  try {
    const t0 = Date.now();
    const r = await $.http.get(req1);
    const d = JSON.parse(r.body);
    if (d?.status === 'success' && d.query) return { ...d, rtt: Date.now() - t0 };
  } catch {}
  if (!ip && node) {
    try {
      const t0 = Date.now();
      const r = await $.http.get({ url: 'http://ipwho.is/', node, timeout: t });
      const d = JSON.parse(r.body);
      if (d?.success && d.ip) return { query: d.ip, country: d.country, countryCode: d.country_code, city: d.city || '', isp: d.connection?.isp || '', org: d.connection?.org || '', as: d.connection?.asn ? `AS${d.connection.asn}` : '', hosting: d.type === 'hosting', rtt: Date.now() - t0 };
    } catch {}
  }
  return null;
}

async function pool(items, n, fn) {
  const res = new Array(items.length);
  let i = 0;
  await Promise.all(Array.from({ length: Math.min(n, items.length) }, async () => {
    while (i < items.length) { const k = i++; res[k] = await fn(items[k], k); }
  }));
  return res;
}

async function operator(proxies) {
  const $ = $substore;
  const c = getCfg();
  const t0 = Date.now();

  const seenFp = new Set();
  const list = [];
  for (const p of proxies) {
    const tp = (p.type || '').toLowerCase();
    if (tp !== 'anytls' && tp !== 'hysteria2') continue;
    const cn = cleanName(p.name);
    if (!cn || c.junk.some(k => cn.includes(k))) continue;
    const fp = fpOf(p);
    if (seenFp.has(fp)) continue;
    seenFp.add(fp);
    list.push({ p, tp, fp, meta: parseMeta(p.name, p.server, c) });
  }
  if (!list.length) return proxies;

  let store = { nodes: {}, winners: {} };
  let dirty = c.refresh;
  if (!c.refresh) {
    try {
      const raw = $.read(CK);
      if (raw) { const parsed = JSON.parse(raw); if (parsed?.nodes) store = parsed; }
    } catch {}
  }

  const validKeys = Object.keys(store.nodes).filter(k => store.nodes[k]?.ts && t0 - store.nodes[k].ts <= c.ttl);
  if (validKeys.length > c.maxCache) {
    validKeys.sort((a, b) => store.nodes[b].ts - store.nodes[a].ts);
    validKeys.slice(c.maxCache).forEach(k => delete store.nodes[k]);
    dirty = true;
  }
  for (const k of Object.keys(store.nodes)) {
    if (!validKeys.includes(k)) { delete store.nodes[k]; dirty = true; }
  }

  const uncachedHosts = [...new Set(list.filter(x => !store.nodes[x.fp]?.out).map(x => x.p.server))];
  const hostGeo = new Map();
  if (uncachedHosts.length) {
    await pool(uncachedHosts, c.conc, async h => {
      const ip = await doh($, h, c.tFirst);
      hostGeo.set(h, await geo($, ip, null, c.tFirst));
    });
  }

  const alive = (await pool(list, c.conc, async item => {
    const cached = store.nodes[item.fp];
    if (cached?.out) {
      let ping = cached.ping || cached.out.rtt || 300;
      if (c.tCache > 0) {
        try {
          const s = Date.now();
          await $.http.get({ url: c.testUrl, node: item.p, timeout: c.tCache });
          ping = Math.round(c.alpha * (Date.now() - s) + (1 - c.alpha) * ping);
          cached.ping = ping;
          dirty = true;
        } catch { ping += 150; }
      }
      return { ...item, inD: cached.inD, out: cached.out, ping };
    }
    const out = await geo($, '', item.p, c.tFirst);
    if (!out) return null;
    const inD = hostGeo.get(item.p.server) || null;
    const ping = out.rtt || 300;
    store.nodes[item.fp] = { inD, out, ping, ts: t0 };
    dirty = true;
    return { ...item, inD, out, ping };
  })).filter(Boolean);

  if (!alive.length) {
    $.notify?.('Sub-Store 熔断保底', '节点探测全部超时，已清洗名称并原样保留防断网。');
    return list.map(x => { x.p.name = `离线保底 · ${x.meta.name}`; return x.p; });
  }

  const groups = new Map();
  for (const x of alive) {
    const cName = C_MAP[x.out.countryCode]?.[0] || x.out.country || '未知';
    if (c.excludeCountries.includes(cName)) continue;
    const pDim = c.mergeProto ? 'all' : x.tp;
    const key = `${x.out.query}|${pDim}|${x.meta.tStr}|${x.meta.rate}`;
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(x);
  }

  const pRank = tp => c.hyFirst ? (tp === 'hysteria2' ? 0 : 1) : (tp === 'anytls' ? 0 : 1);
  const winners = [];
  for (const [key, arr] of groups.entries()) {
    arr.sort((a, b) => {
      if (c.mergeProto && a.tp !== b.tp) return pRank(a.tp) - pRank(b.tp);
      if (a.meta.lineRank !== b.meta.lineRank) return a.meta.lineRank - b.meta.lineRank;
      return a.ping - b.ping;
    });
    let best = arr[0];
    const prevFp = store.winners[key];
    if (prevFp && best.fp !== prevFp) {
      const prev = arr.find(x => x.fp === prevFp);
      if (prev && prev.tp === best.tp && prev.meta.lineRank === best.meta.lineRank && prev.ping - best.ping < c.debounce) best = prev;
    }
    if (store.winners[key] !== best.fp) { store.winners[key] = best.fp; dirty = true; }
    winners.push(best);
  }

  if (dirty) { try { $.write(JSON.stringify(store), CK); } catch {} }

  const rows = winners.map(x => {
    const [country, flag] = C_MAP[x.out.countryCode] || [x.out.country || '未知', '🌐'];
    const rawCity = (x.out.city || '').trim();
    const city = c.cityCountries.includes(x.out.countryCode) && rawCity && (CITY_MAP[rawCity] || rawCity) !== country ? `·${CITY_MAP[rawCity] || rawCity}` : '';
    let inStr = '', inKey = 'none';
    if (c.showIn && x.inD?.query && x.inD.query !== x.out.query) {
      if (x.inD.countryCode === 'CN') {
        const isp = `${x.inD.isp || ''} ${x.inD.as || ''} ${x.inD.org || ''}`.toLowerCase();
        const badge = /chinanet|telecom|ctcc|4134|4809|23764/.test(isp) ? '🅳' : /unicom|cncgroup|4837|9929|10099/.test(isp) ? '🅻' : /mobile|cmnet|9808|58453/.test(isp) ? '🆈' : 'BGP';
        inKey = `${badge}${(x.inD.city || '').replace(/市$/, '')}`;
        inStr = `${inKey} → `;
      } else if (!c.onlyCnIn) {
        const [ic, iflag] = C_MAP[x.inD.countryCode] || [x.inD.country || '境外', '🌐'];
        inKey = `${iflag} ${ic}`;
        inStr = `${inKey} → `;
      }
    }
    const gKey = `${country}${city}_${x.meta.tierRank}_${x.meta.tStr}_${x.meta.lineRank}_${inKey}`;
    return { ...x, country, flag, city, inStr, inKey, gKey };
  });

  rows.sort((a, b) => {
    const ca = c.order.indexOf(a.country), cb = c.order.indexOf(b.country);
    const ra = ca === -1 ? 999 : ca, rb = cb === -1 ? 999 : cb;
    if (ra !== rb) return ra - rb;
    if (a.city !== b.city) return a.city.localeCompare(b.city, 'zh-CN');
    if (a.meta.tierRank !== b.meta.tierRank) return a.meta.tierRank - b.meta.tierRank;
    if (a.meta.tStr !== b.meta.tStr) return a.meta.tStr.localeCompare(b.meta.tStr, 'zh-CN');
    if (a.meta.lineRank !== b.meta.lineRank) return a.meta.lineRank - b.meta.lineRank;
    if (a.inKey !== b.inKey) return a.inKey.localeCompare(b.inKey, 'zh-CN');
    if (a.ping !== b.ping) return a.ping - b.ping;
    return pRank(a.tp) - pRank(b.tp);
  });

  const totals = {}, counts = {};
  rows.forEach(r => totals[r.gKey] = (totals[r.gKey] || 0) + 1);

  const outList = rows.map(r => {
    const pre = c.prefix ? (c.noWrap ? `${c.prefix} ` : `${c.wrap[0]}${c.prefix}${c.wrap[1]}`) : '';
    const ispStr = `${r.out.isp || ''} ${r.out.org || ''} ${r.out.as || ''} ${r.meta.name}`;
    const isNat = c.native && !/原生|家宽|住宅/.test(r.meta.tStr) && !IDC_RE.test(ispStr) && (RES_RE.test(ispStr) || r.out.hosting === false);
    const tags = [
      r.meta.line,
      r.meta.tStr,
      isNat ? '原生' : '',
      r.meta.rate,
      r.out.query?.includes(':') ? 'IPv6' : '',
      c.showPing && r.ping < 999 ? `${r.ping}ms` : '',
      c.showProto ? (r.tp === 'hysteria2' ? 'Hy2' : 'AnyTLS') : ''
    ].filter(Boolean).join(c.sep);

    counts[r.gKey] = (counts[r.gKey] || 0) + 1;
    const idx = c.hideOne && totals[r.gKey] === 1 ? '' : String(counts[r.gKey]).padStart(2, '0');

    r.p.name = c.tpl
      .replace('{prefix}', pre)
      .replace('{in}', r.inStr)
      .replace('{flag}', r.flag)
      .replace('{country}', r.country)
      .replace('{city}', r.city)
      .replace('{idx}', idx)
      .replace('{tags}', tags)
      .replace(/\s+/g, ' ')
      .trim();
    return r.p;
  });

  $.notify?.('Loon 节点净化完成', `原 ${proxies.length} → 精选 ${alive.length} → 独立真机 ${outList.length} 条（${((Date.now() - t0) / 1000).toFixed(2)}s）`);
  return outList;
}
