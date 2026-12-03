const L='mkt_fact_leads', C='mkt_dim_campaigns', G='mkt_dim_segments';
const F = { month:L+'.created_date[month]', cnt:L+'.count', booked:L+'.booked_leads', qual:L+'.qualified_leads', val:L+'.total_attributed_value', cost:L+'.total_cost', ltb:L+'.lead_to_booking_rate', ros:L+'.return_on_spend', cpb:L+'.cost_per_booking', eng:L+'.engagement_rate', aeng:L+'.avg_engagement',
  ctype:C+'.campaign_type', ccode:C+'.campaign_code', cname:C+'.campaign_name', seg:G+'.segment_name', stype:G+'.segment_type', life:G+'.lifecycle_stage' };
const REGIONS = ["Region Central", "Region East", "Region International", "Region South", "Region West"];
Object.assign(CFG, { queries:['Monthly','By Campaign Type','By Segment','Funnel','Top Campaigns'],
  filters:[{id:'region',field:'adv_dim_agencies.region',options:REGIONS},{id:'aud',field:'mkt_dim_segments.segment_type',options:['Traveler','Advisor']}], render });
const regionName = () => S.f_region || 'All regions';
function isPartial(r,i){ const d = new Date(r.rows[i][F.month]); if (isNaN(d)) return false; const n = new Date(); return d.getUTCFullYear()===n.getUTCFullYear() && d.getUTCMonth()===n.getUTCMonth() }
function render(){ kpis(); trend(); campTypes(); segments(); funnel(); table() }
function kpis(){
  const r = S['Monthly']; if (stateMsg($('k0'), r)) { ['k1','k2','k3'].forEach(i => $(i).innerHTML = '<div class="state">…</div>'); return }
  const idx = rowsOf(r).map((_,i)=>i).filter(i => !isPartial(r,i)), N = S.win, cur = idx.slice(-N), prev = idx.slice(-2*N,-N), ok = prev.length === N;
  const sum = (a,f) => a.reduce((s,i) => s + num(val(r,i,f)), 0), m = a => ({ leads:sum(a,F.cnt), booked:sum(a,F.booked), v:sum(a,F.val), cost:sum(a,F.cost) });
  const c = m(cur), p = m(prev), vs = 'vs prior '+N+' months';
  tile('k0','Leads', c.leads.toLocaleString('en-US'), ok ? delta(c.leads,p.leads,{vs}) : '', 'Last '+N+' full months');
  tile('k1','Lead-to-booking rate', pct(c.booked/(c.leads||1)), ok ? delta(c.booked/(c.leads||1), p.booked/(p.leads||1), {rate:true,vs}) : '', 'Booked leads / all leads');
  tile('k2','Attributed booking value', compact(c.v,true), ok ? delta(c.v,p.v,{vs}) : '', 'From booked leads');
  tile('k3','Cost per booking', money(c.cost/(c.booked||1)), ok ? delta(c.cost/(c.booked||1), p.cost/(p.booked||1), {inverse:true,vs}) : '', 'Marketing spend / booked leads');
}
function trend(){ const r = S['Monthly'], el = $('c-trend'); if (stateMsg(el, r)) return;
  lineChart(el, rowsOf(r).map((_,i) => i).filter(i => !isPartial(r,i)).map(i => ({label:lab(r,i,F.month), a:num(val(r,i,F.cnt)), b:num(val(r,i,F.booked))})),
   { series:[{key:'a',label:'Leads',color:css('--s1'),fmt:v=>Math.round(v).toLocaleString('en-US')},{key:'b',label:'Booked leads',color:css('--demo-highlight'),fmt:v=>Math.round(v).toLocaleString('en-US')}], fmtL:v=>Math.round(v).toLocaleString('en-US'), aria:'Leads and booked leads by month' }) }
function campTypes(){ const r = S['By Campaign Type'], el = $('c-type'); if (stateMsg(el, r)) return;
  pairBars(el, rowsOf(r).map((x,i) => ({ label:x[F.ctype], a:num(x[F.cost]), b:num(x[F.val]), textA:compact(num(x[F.cost]),true), textB:compact(num(x[F.val]),true)+' · '+dec(num(x[F.ros]),1)+'x',
     tip:x[F.ctype]+': spend '+money(num(x[F.cost]))+', booking value '+money(num(x[F.val]))+', '+pct(num(x[F.ltb]))+' lead-to-booking',
     onClick:() => openFollowup({type:'Campaign Type',name:x[F.ctype],region:regionName(),label:'Booking value per $ spent',value:num(x[F.ros]),fmt:v=>dec(v,1)+'x',opener:el.querySelectorAll('rect')[i*2]}) })),
   { aLabel:'Marketing spend', bLabel:'Attributed booking value', aColor:css('--s4'), bColor:css('--demo-accent'), aria:'Spend and booking value by campaign type' }) }
function segments(){ const r = S['By Segment'], el = $('c-seg'); if (stateMsg(el, r)) return;
  hbarChart(el, rowsOf(r).map((x,i) => ({ label:x[F.seg].replace(/^(Traveler|Advisor) - /,'').replace(/ \((Active|Prospect|At Risk|Lapsed)\)$/,'') + ' · ' + x[F.life], value:num(x[F.ltb]), color:x[F.stype]==='Advisor'?css('--demo-accent'):css('--s1'), text:pct(num(x[F.ltb]))+' · eng '+pct(num(x[F.eng])),
     tip:x[F.seg]+': '+pct(num(x[F.ltb]))+' lead-to-booking, '+pct(num(x[F.eng]))+' engaged, avg score '+dec(num(x[F.aeng]),1),
     onClick:() => openFollowup({type:'Segment',name:x[F.seg],region:regionName(),label:'Lead-to-booking rate',value:num(x[F.ltb]),fmt:pct,opener:el.querySelectorAll('rect')[i]}), aria:'Log a follow-up for '+x[F.seg] })),
   { aria:'Lead-to-booking rate by segment', labelWidth:215, rightWidth:130 }) }
function funnel(){ const r = S['Funnel'], el = $('c-funnel'); if (stateMsg(el, r)) return; const x = r.rows[0], t = num(x[F.cnt]);
  hbarChart(el, [['Leads',t,css('--s4')],['Qualified',num(x[F.qual]),css('--s1')],['Booked',num(x[F.booked]),css('--demo-accent')]].map(a => ({label:a[0],value:a[1],color:a[2],text:a[1].toLocaleString('en-US')+' ('+pct(a[1]/(t||1))+')'})), { aria:'Lead funnel', labelWidth:90 }) }
function table(){ const r = S['Top Campaigns']; if (!ready(r)) { renderTable({status: r && r.status==='error' ? 'Couldn’t load this table.' : 'Loading…'}); return }
  renderTable({ rows:rowsOf(r), name:x => x[F.ccode], note:'Top 25 campaigns by attributed booking value.',
   cols:[{k:F.ccode,l:'Campaign'},{k:F.cname,l:'Name'},{k:F.ctype,l:'Type'},{k:F.cnt,l:'Leads',n:1,f:v=>num(v).toLocaleString('en-US')},{k:F.booked,l:'Booked',n:1,f:v=>num(v).toLocaleString('en-US')},{k:F.cost,l:'Spend',n:1,f:v=>money(num(v))},{k:F.val,l:'Booking value',n:1,f:v=>money(num(v))},{k:F.ros,l:'Value per $',n:1,f:v=>dec(num(v),1)+'x'},{act:1,l:'Action'}],
   ctx:x => ({type:'Campaign',name:x[F.ccode],region:regionName(),label:'Booking value per $ spent',value:num(x[F.ros]),fmt:v=>dec(v,1)+'x'}) }) }
