const $ = id => document.getElementById(id);
const esc = s => String(s ?? '').replace(/[&<>"]/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]));
const BR = () => parseFloat(getComputedStyle(document.body).getPropertyValue('--demo-bar-radius')) || 2;
const num = v => { const n = Number(v); return isNaN(n) ? 0 : n };
const compact = (n, money) => { if (n == null || isNaN(n)) return '—'; const a = Math.abs(n), s = n < 0 ? '−' : '', p = money ? '$' : '';
  if (a >= 1e9) return s+p+(a/1e9).toFixed(2).replace(/\.?0+$/,'')+'B';
  if (a >= 1e6) return s+p+(a/1e6).toFixed(a>=1e7?1:2).replace(/\.?0+$/,'')+'M'; if (a >= 1e3) return s+p+(a/1e3).toFixed(a>=1e5?0:1).replace(/\.0$/,'')+'K'; return s+p+(a%1?a.toFixed(1):a.toFixed(0)) };
const money = n => (n<0?'−':'') + '$' + Math.round(Math.abs(n)).toLocaleString('en-US');
const pct = n => (n*100).toFixed(1) + '%';
const spct = n => (n>=0?'+':'−') + Math.abs(n*100).toFixed(1) + '%';
const dec = (n,d=1) => Number(n).toFixed(d);
const css = n => getComputedStyle(document.body).getPropertyValue(n).trim();
const rowsOf = r => (r && r.rows) ? r.rows : [];
const val = (r,i,f) => r.rows[i][f];
const lab = (r,i,f) => (r.formattedRows && r.formattedRows[i] && r.formattedRows[i][f] != null) ? r.formattedRows[i][f] : r.rows[i][f];
const ready = r => r && r.status === 'complete';
function stateMsg(el, r, empty){
  if (!r || r.status === 'running' || r.status === 'idle') { el.innerHTML = '<div class="state">Loading…</div>'; return true }
  if (r.status === 'error') { el.innerHTML = '<div class="state">Couldn’t load this view.</div>'; return true }
  if (!rowsOf(r).length) { el.innerHTML = '<div class="state">'+esc(empty || 'No data for these filters.')+'</div>'; return true }
  return false;
}
const NS = 'http://www.w3.org/2000/svg';
function svgEl(p, n, a, t){ const e = document.createElementNS(NS, n); for (const k in a) e.setAttribute(k, a[k]); if (t != null) e.textContent = t; p.append(e); return e }
function niceMax(m){ if (m <= 0) return 1; const p = Math.pow(10, Math.floor(Math.log10(m))); return [1,1.5,2,2.5,3,4,5,7.5,10].find(x => x*p >= m)*p }
function tip(host){ let t = host.querySelector('.tip'); if (!t){ t = document.createElement('div'); t.className = 'tip'; t.hidden = true; host.append(t) } return t }
function showTip(host, t, e, text){ const r = host.getBoundingClientRect(); t.hidden = false; t.textContent = text; t.style.left = Math.min(Math.max(0, r.width-200), Math.max(0, e.clientX - r.left + 10)) + 'px'; t.style.top = Math.max(0, e.clientY - r.top - 32) + 'px' }
function legend(el, items){ const lg = document.createElement('div'); lg.className = 'pair'; lg.innerHTML = items.map(i => '<span><i style="background:'+i[1]+'"></i>'+esc(i[0])+'</span>').join(''); el.append(lg) }
function clickable(node, fn, aria){ node.classList.add('clickable'); node.style.cursor = 'pointer'; node.setAttribute('tabindex','0'); node.setAttribute('role','button'); node.setAttribute('aria-label', aria); node.addEventListener('click', fn); node.addEventListener('keydown', e => { if (e.key === 'Enter') fn() }) }

/* ---- KPI tile ---- */
function delta(a, b, o){ o = o || {}; if (b == null || !isFinite(b) || (!o.rate && !b)) return '<div class="delta">No prior period</div>';
  const d = o.rate ? (a - b) : (a - b) / Math.abs(b), up = d >= 0, good = o.inverse ? !up : up;
  const t = o.rate ? (up?'+':'−') + Math.abs(d*100).toFixed(1) + ' pts' : spct(d);
  return '<div class="delta"><b class="'+(good?'up':'down')+'">'+(up?'▲ ':'▼ ')+t+'</b> '+esc(o.vs || 'vs prior period')+'</div>' }
function tile(id, label, value, d, extra, detail){ const el = $(id); el.innerHTML = '<div class="label">'+esc(label)+'</div><div class="val">'+value+'</div>'+(d||'')+(extra?'<div class="extra">'+extra+'</div>':'')+(detail?'<div class="more">View details ›</div>':'');
  if (detail){ el.classList.add('clickable'); el.setAttribute('tabindex','0'); el.setAttribute('role','button'); el.setAttribute('aria-label', label+': view details');
    el.onclick = () => openDetail(Object.assign({opener:el}, detail())); el.onkeydown = e => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); el.click() } } } }

/* ---- KPI drilldown: breakdown table + paged underlying records (top 100) ----
   detail() returns { title, subtitle, breakdown:{title, cols:[{l,k,n,f}], rows}, records:{title, cols, rows, ctx?:row=>followupCtx} } */
const KD = { spec:null, page:0, size:10 };
function kdTable(cols, rows, withAct){
  return '<div class="tablewrap"><table><thead><tr>'+cols.map(c => '<th class="'+(c.n?'n':'')+'">'+esc(c.l)+'</th>').join('')+(withAct?'<th>Action</th>':'')+'</tr></thead><tbody>'
   + (rows.length ? rows.map((r,i) => '<tr>'+cols.map(c => '<td class="'+(c.n?'n':'')+'">'+esc(c.f ? c.f(r[c.k], r) : r[c.k])+'</td>').join('')+(withAct?'<td><button type="button" class="btn sm" data-ri="'+i+'">Follow up</button></td>':'')+'</tr>').join('') : '<tr><td class="state" colspan="'+(cols.length+(withAct?1:0))+'">No rows for these filters.</td></tr>')
   + '</tbody></table></div>';
}
function renderDetail(){
  const s = KD.spec, b = s.breakdown, r = s.records, d = $('kd'); let h = '<div><h2 id="kd-title">'+esc(s.title)+'</h2><div class="kd-sub">'+esc(s.subtitle||'')+'</div></div>';
  if (b) h += '<div><h3>'+esc(b.title||'Breakdown')+'</h3>'+kdTable(b.cols, b.rows)+'</div>';
  if (r){ const n = r.rows.length, pages = Math.max(1, Math.ceil(n/KD.size)), a = KD.page*KD.size, rows = r.rows.slice(a, a+KD.size);
    h += '<div><h3>'+esc(r.title||'Underlying records')+' (top '+n+')</h3>'+kdTable(r.cols, rows, !!r.ctx)+'<div class="pager"><span>'+(n ? (a+1)+'–'+Math.min(n,a+KD.size)+' of '+n : '0 records')+'</span><button type="button" class="btn ghost sm" id="kd-prev"'+(KD.page<=0?' disabled':'')+'>Previous</button><button type="button" class="btn ghost sm" id="kd-next"'+(KD.page>=pages-1?' disabled':'')+'>Next</button></div></div>'; }
  h += '<div class="actions"><button type="button" class="btn" id="kd-close">Close</button></div>';
  d.querySelector('.kd-body').innerHTML = h;
  $('kd-close').onclick = closeDetail; if ($('kd-prev')) { $('kd-prev').onclick = () => { KD.page--; renderDetail() }; $('kd-next').onclick = () => { KD.page++; renderDetail() } }
  if (r && r.ctx) d.querySelectorAll('button[data-ri]').forEach(btn => btn.onclick = () => { const row = r.rows[KD.page*KD.size + Number(btn.dataset.ri)]; closeDetail(true); openFollowup(Object.assign({opener:KD.spec.opener}, r.ctx(row))) });
}
function openDetail(spec){ KD.spec = spec; KD.page = 0; renderDetail(); const d = $('kd'); if (!d.open) d.showModal(); $('kd-close').focus() }
function closeDetail(skipFocus){ const d = $('kd'); if (d.open) d.close(); if (skipFocus !== true && KD.spec && KD.spec.opener && KD.spec.opener.focus) KD.spec.opener.focus() }

/* ---- line chart (rows are plain objects) ---- */
function lineChart(el, rows, o){
  el.innerHTML = ''; if (!rows.length){ el.innerHTML = '<div class="state">No data for these filters.</div>'; return }
  const W = 600, H = o.height || 250, ml = 50, mr = o.right ? 50 : 12, mt = 14, mb = 26, pw = W-ml-mr, ph = H-mt-mb, n = rows.length;
  legend(el, o.series.map(s => [s.label, s.color]));
  const svg = svgEl(el, 'svg', { viewBox:'0 0 '+W+' '+H, role:'img', 'aria-label':o.aria || 'Trend chart' });
  const maxOf = ax => niceMax(Math.max(1e-9, ...rows.flatMap(r => o.series.filter(s => (s.axis||'left') === ax).map(s => num(r[s.key])))));
  const mL = maxOf('left'), mR = o.right ? maxOf('right') : 1;
  const yL = v => mt + ph - v/mL*ph, yR = v => mt + ph - v/mR*ph, x = i => ml + (n === 1 ? pw/2 : i*pw/(n-1));
  for (let t = 0; t <= 4; t++){ const v = mL*t/4; svgEl(svg,'line',{x1:ml,x2:W-mr,y1:yL(v),y2:yL(v),stroke:css('--demo-border')||'#ddd'});
    svgEl(svg,'text',{x:ml-6,y:yL(v)+4,'text-anchor':'end','font-size':10,fill:css('--demo-muted')},(o.fmtL||compact)(v));
    if (o.right) svgEl(svg,'text',{x:W-mr+6,y:yR(mR*t/4)+4,'text-anchor':'start','font-size':10,fill:css('--demo-muted')},(o.fmtR||compact)(mR*t/4)) }
  const every = Math.max(1, Math.ceil(n/8));
  rows.forEach((r,i) => { if (i%every===0 || i===n-1) svgEl(svg,'text',{x:x(i),y:H-8,'text-anchor':i===n-1&&n>1?'end':'middle','font-size':10,fill:css('--demo-muted')},String(r.label).replace(/ 20(\d\d)/,' ’$1')) });
  o.series.forEach(s => { const yy = (s.axis === 'right') ? yR : yL; const pts = rows.map((r,i) => r[s.key] == null ? null : x(i)+','+yy(num(r[s.key]))).filter(Boolean);
    svgEl(svg,'polyline',{points:pts.join(' '),fill:'none',stroke:s.color,'stroke-width':2.5,'stroke-linejoin':'round','stroke-dasharray':s.dashed?'5 4':'none'});
    if (!s.dashed) rows.forEach((r,i) => { if (r[s.key] != null) svgEl(svg,'circle',{cx:x(i),cy:yy(num(r[s.key])),r:r.partial?3.5:2.5,fill:r.partial?css('--demo-surface'):s.color,stroke:s.color,'stroke-width':1.5}) }) });
  const t = tip(el), hit = svgEl(svg,'rect',{x:ml,y:mt,width:pw,height:ph,fill:'transparent'});
  hit.addEventListener('mousemove', e => { const b = svg.getBoundingClientRect(), px = (e.clientX-b.left)/b.width*W; const i = Math.max(0, Math.min(n-1, Math.round((px-ml)/pw*(n-1)))), r = rows[i];
    showTip(el, t, e, r.label+(r.partial?' (MTD)':'')+': '+o.series.filter(s => r[s.key] != null).map(s => s.label+' '+(s.fmt||o.fmtL||compact)(num(r[s.key]))).join(', ')) });
  hit.addEventListener('mouseleave', () => t.hidden = true);
}

/* ---- horizontal bars. items: {label,value,text,tip,color,onClick,aria}; o:{diverging,goodPositive,labelWidth} ---- */
function hbarChart(el, items, o){
  o = o || {}; el.innerHTML = ''; if (!items.length){ el.innerHTML = '<div class="state">No data for these filters.</div>'; return }
  const W = 620, rh = 30, mr = o.rightWidth || 170, ml = o.labelWidth || Math.min(230, Math.max(90, Math.max(...items.map(i => String(i.label).length))*6.4 + 12)), H = items.length*rh + 10, pw = W-ml-mr;
  const vmax = Math.max(1e-9, ...items.map(i => i.value)), vmin = Math.min(0, ...items.map(i => i.value)), top = o.max || (vmax > 0 ? niceMax(vmax) : 0), lo = vmin < 0 ? -niceMax(-vmin) : 0;
  const span = (top - lo) || 1, x0 = ml + (-lo/span)*pw, X = v => ml + ((v - lo)/span)*pw;
  const svg = svgEl(el, 'svg', { viewBox:'0 0 '+W+' '+H, role:'img', 'aria-label':o.aria || 'Bar chart' }), t = tip(el);
  if (lo < 0) svgEl(svg,'line',{x1:x0,x2:x0,y1:2,y2:H-4,stroke:css('--demo-muted'),'stroke-width':1});
  items.forEach((it,i) => { const yy = 4+i*rh, v = it.value, xa = Math.min(x0, X(v)), w = Math.max(1, Math.abs(X(v) - x0));
    let color = it.color || o.color || css('--demo-primary'); if (o.diverging) color = ((v >= 0) === !!o.goodPositive) ? css('--demo-good') : css('--demo-bad');
    svgEl(svg,'text',{x:ml-8,y:yy+rh/2+3,'text-anchor':'end','font-size':12,fill:css('--demo-text')},String(it.label).length > 34 ? String(it.label).slice(0,33)+'…' : it.label);
    const b = svgEl(svg,'rect',{x:xa,y:yy+3,width:w,height:rh-10,rx:BR(),fill:color});
    svgEl(svg,'text',{x:(o.diverging?ml+pw+10:(v<0?xa-6:xa+w+6)),y:yy+rh/2+3,'text-anchor':(o.diverging||v>=0)?'start':'end','font-size':11,fill:css('--demo-muted')},it.text || '');
    if (it.onClick) clickable(b, it.onClick, it.aria || ('Log a follow-up for '+it.label));
    b.addEventListener('mousemove', e => showTip(el,t,e,it.tip || (it.label+': '+(it.text||'')))); b.addEventListener('mouseleave', () => t.hidden = true) });
}

/* ---- paired horizontal bars (a vs b). items: {label,a,b,textA,textB,tip,onClick} ---- */
function pairBars(el, items, o){
  el.innerHTML = ''; if (!items.length){ el.innerHTML = '<div class="state">No data for these filters.</div>'; return }
  legend(el, [[o.aLabel,o.aColor],[o.bLabel,o.bColor]]);
  const W = 620, rh = 38, mr = 150, ml = Math.min(220, Math.max(90, Math.max(...items.map(i => String(i.label).length))*6.4 + 12)), H = items.length*rh + 8, pw = W-ml-mr;
  const max = niceMax(Math.max(1e-9, ...items.map(i => Math.max(i.a, i.b)))), svg = svgEl(el,'svg',{viewBox:'0 0 '+W+' '+H,role:'img','aria-label':o.aria||'Comparison bars'}), t = tip(el);
  items.forEach((it,i) => { const yy = 4+i*rh;
    svgEl(svg,'text',{x:ml-8,y:yy+rh/2+3,'text-anchor':'end','font-size':12,fill:css('--demo-text')},String(it.label).length>34?String(it.label).slice(0,33)+'…':it.label);
    const ba = svgEl(svg,'rect',{x:ml,y:yy+4,width:Math.max(1,it.a/max*pw),height:11,rx:BR(),fill:o.aColor}), bb = svgEl(svg,'rect',{x:ml,y:yy+18,width:Math.max(1,it.b/max*pw),height:11,rx:BR(),fill:o.bColor});
    svgEl(svg,'text',{x:ml+it.a/max*pw+6,y:yy+13,'font-size':10.5,fill:css('--demo-muted')},it.textA||''); svgEl(svg,'text',{x:ml+it.b/max*pw+6,y:yy+27,'font-size':10.5,fill:css('--demo-muted')},it.textB||'');
    [ba,bb].forEach(b => { if (it.onClick) clickable(b, it.onClick, 'Log a follow-up for '+it.label); b.addEventListener('mousemove', e => showTip(el,t,e,it.tip||it.label)); b.addEventListener('mouseleave', () => t.hidden = true) }) });
}

/* ---- table with search, sort and action button ---- */
const TBL = { spec:null, sortKey:null, sortDir:1, search:'' };
function renderTable(spec){
  if (spec) TBL.spec = spec; const s = TBL.spec; if (!s) return;
  const thead = document.querySelector('#tbl thead'), tbody = document.querySelector('#tbl tbody');
  if (s.status){ thead.innerHTML = ''; tbody.innerHTML = '<tr><td class="state">'+esc(s.status)+'</td></tr>'; return }
  let rows = s.rows.slice(); const q = TBL.search.trim().toLowerCase();
  if (q) rows = rows.filter(r => s.cols.some(c => !c.act && String(r[c.k] ?? '').toLowerCase().includes(q)));
  if (TBL.sortKey){ const c = s.cols.find(c => c.k === TBL.sortKey); rows.sort((a,b) => { const av = a[TBL.sortKey], bv = b[TBL.sortKey]; return (c && c.n ? num(av)-num(bv) : String(av).localeCompare(String(bv))) * TBL.sortDir }) }
  thead.innerHTML = '<tr>'+s.cols.map(c => c.act ? '<th>'+esc(c.l)+'</th>' : '<th tabindex="0" class="'+(c.n?'n':'')+'" data-k="'+esc(c.k)+'" aria-sort="'+(TBL.sortKey===c.k?(TBL.sortDir>0?'ascending':'descending'):'none')+'">'+esc(c.l)+'</th>').join('')+'</tr>';
  thead.querySelectorAll('th[data-k]').forEach(th => { const go = () => { const k = th.dataset.k; if (TBL.sortKey===k) TBL.sortDir *= -1; else { TBL.sortKey = k; TBL.sortDir = s.cols.find(c=>c.k===k).n ? -1 : 1 } renderTable() }; th.onclick = go; th.onkeydown = e => { if (e.key==='Enter' || e.key===' ') { e.preventDefault(); go() } } });
  tbody.innerHTML = rows.length ? rows.map((r,ri) => '<tr>'+s.cols.map(c => c.act ? '<td><button type="button" class="btn sm" data-ri="'+ri+'" aria-label="Log a follow-up for '+esc(s.name(r))+'">Follow up</button></td>' : '<td class="'+(c.n?'n':'')+'">'+esc(c.f ? c.f(r[c.k], r) : r[c.k])+'</td>').join('')+'</tr>').join('') : '<tr><td class="state" colspan="'+s.cols.length+'">No rows match your search.</td></tr>';
  tbody.querySelectorAll('button[data-ri]').forEach(b => b.onclick = () => openFollowup(Object.assign({opener:b}, s.ctx(rows[Number(b.dataset.ri)]))));
  $('tnote').textContent = (s.note || '') + (q ? ' · '+rows.length+' match'+(rows.length===1?'':'es') : '') + ' Click a column header to sort.';
}

/* ---- follow-up modal + writeback ---- */
let fuCtx = null;
const newId = () => { try { return crypto.randomUUID() } catch(e){ return 'f-'+Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,10) } };
const tsNow = () => new Date().toISOString().slice(0,19).replace('T',' ');
const FUK = k => CFG.fuTable+'.'+k;
function openFollowup(ctx){
  fuCtx = ctx; $('fu-msg').textContent = ''; $('fu-msg').className = 'msg'; $('fu-note').value = ''; $('fu-save').disabled = false; $('fu-save').textContent = 'Save follow-up';
  $('fu-ctx').innerHTML = '<b>'+esc(ctx.type)+':</b> '+esc(ctx.name)+(ctx.region?' · '+esc(ctx.region):'')+'<br>'+esc(ctx.label)+': <b>'+esc(ctx.fmt(ctx.value))+'</b>';
  const d = $('fu'); if (!d.open) d.showModal(); $('fu-action').focus();
}
function closeFollowup(){ const d = $('fu'); if (d.open) d.close(); if (fuCtx && fuCtx.opener && fuCtx.opener.focus) fuCtx.opener.focus() }
async function saveFollowup(e){
  e.preventDefault(); if (!fuCtx) return; const btn = $('fu-save'), msg = $('fu-msg'); btn.disabled = true; btn.textContent = 'Saving…'; msg.className = 'msg'; msg.textContent = '';
  const row = { followup_id:newId(), created_at:tsNow(), created_by_email:(omni.currentUser && omni.currentUser.email) || null, entity_type:fuCtx.type, entity_name:fuCtx.name, region:fuCtx.region || 'All regions',
    action:$('fu-action').value, priority:$('fu-pri').value, note:$('fu-note').value.trim() || null, metric_label:fuCtx.label, metric_value:Math.round(Number(fuCtx.value)*100)/100, status:'Open' };
  try { await omni.csv(CFG.fuTable).upsert([row]); S.localFu.unshift(row); renderLog();
    msg.className = 'msg ok'; msg.textContent = 'Saved. This follow-up was written to the '+CFG.fuTable+' CSV.';
    omni.csv(CFG.fuTable).settled().then(r => { if (r && r.settled) omni.query('Follow-ups').run().catch(() => {}) }); setTimeout(closeFollowup, 900);
  } catch (err) { btn.disabled = false; btn.textContent = 'Save follow-up'; msg.className = 'msg err'; msg.textContent = 'Couldn’t save this follow-up: '+((err && err.message) || err) }
}
function renderLog(){
  const el = $('log'), r = S['Follow-ups']; let items = [];
  if (ready(r)) items = rowsOf(r).filter(x => x[FUK('status')] !== 'Seed').map(x => ({ id:x[FUK('followup_id')], when:x[FUK('created_at[second]')], type:x[FUK('entity_type')], name:x[FUK('entity_name')], region:x[FUK('region')], action:x[FUK('action')], pri:x[FUK('priority')], note:x[FUK('note')] }));
  S.localFu.forEach(l => { if (!items.some(i => i.id === l.followup_id)) items.unshift({ id:l.followup_id, when:l.created_at, type:l.entity_type, name:l.entity_name, region:l.region, action:l.action, pri:l.priority, note:l.note }) });
  if (!items.length){ el.innerHTML = '<li class="state">'+(r && (r.status==='running'||r.status==='idle') ? 'Loading…' : 'No follow-ups yet. Use “Follow up” on a table row, or click a bar in a chart.')+'</li>'; return }
  el.innerHTML = items.slice(0,12).map(i => '<li><span class="when">'+esc(String(i.when||'').replace('T',' ').slice(0,16))+'</span><b>'+esc(i.type)+' '+esc(i.name)+'</b><span class="chip">'+esc(i.pri)+'</span><span>'+esc(i.action)+'</span><span class="when">'+esc(i.region)+'</span>'+(i.note?'<p class="note">'+esc(i.note)+'</p>':'')+'</li>').join('');
}

/* ---- filters + boot ---- */
const S = { localFu: [], win: 3 };
function applyFilters(){
  CFG.filters.forEach(f => { const v = S['f_'+f.id] || '';
    CFG.queries.forEach(q => { if ((f.skip||[]).includes(q)) return; const field = (f.fieldFor && f.fieldFor[q]) || f.field; if (!field) return;
      v ? omni.query(q).setFilter(field, v) : omni.query(q).removeFilter(field) }) });
}
function setFilterValue(id, v){ S['f_'+id] = v; const sel = $('f-'+id); if (sel) sel.value = v; applyFilters() }
function toggleFilterValue(id, v){ setFilterValue(id, S['f_'+id] === v ? '' : v) }
function boot(){
  document.body.classList.toggle('prefers-dark', !!(omni.theme && omni.theme.isDark));
  omni.onThemeChange(th => { document.body.classList.toggle('prefers-dark', !!th.isDark); CFG.render() });
  CFG.queries.concat(['Follow-ups']).forEach(n => omni.query(n).onData(r => { S[n] = r; if (n === 'Follow-ups') renderLog(); else CFG.render() }));
  CFG.filters.forEach(f => { const sel = $('f-'+f.id); f.options.forEach(o => { const e = document.createElement('option'); e.value = o; e.textContent = o; sel.append(e) });
    const first = CFG.queries.find(q => !(f.skip||[]).includes(q)), cur = first && omni.query(first).filters && omni.query(first).filters[(f.fieldFor && f.fieldFor[first]) || f.field];
    if (cur) { S['f_'+f.id] = cur; sel.value = cur } sel.onchange = e => setFilterValue(f.id, e.target.value) });
  if ($('win')) $('win').onchange = e => { S.win = Number(e.target.value); CFG.render() };
  $('kd').addEventListener('cancel', () => { if (KD.spec && KD.spec.opener && KD.spec.opener.focus) setTimeout(() => KD.spec.opener.focus(), 0) });
  $('fu-form').onsubmit = saveFollowup; $('fu-cancel').onclick = closeFollowup;
  $('fu').addEventListener('cancel', () => { if (fuCtx && fuCtx.opener && fuCtx.opener.focus) setTimeout(() => fuCtx.opener.focus(), 0) });
  $('q').oninput = e => { TBL.search = e.target.value; renderTable() };
  (CFG.tableToggle || []).forEach(t => $(t.id).onclick = () => { CFG.setView(t.view); (CFG.tableToggle).forEach(x => $(x.id).classList.toggle('on', x.id === t.id)); TBL.sortKey = null; CFG.render() });
  CFG.render(); omni.runQueries(omni.queries);
}
omni.ready.then(boot);
