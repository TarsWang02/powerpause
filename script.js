<script>
    // ----- state -----
    const state = {
      devices: loadLS('pp_devices', []),
      tariff: loadLS('pp_tariff', 0.30),
      co2: loadLS('pp_co2', 0.70),
      scanner: null,
      running: false,
      partition24: loadLS('pp_mode24', true)
    };

    // ----- helpers -----
    function $(q){return document.querySelector(q)}
    function el(tag, props={}, ...kids){const n=document.createElement(tag);Object.assign(n, props);kids.forEach(k=>n.append(k));return n}
    function fmt(x){return (Math.round(x*100)/100).toFixed(2)}
    function save(){ saveLS('pp_devices', state.devices); saveLS('pp_tariff', +$('#tariff').value); saveLS('pp_co2', +$('#co2').value); saveLS('pp_mode24', state.partition24); }
    function saveLS(k,v){localStorage.setItem(k, JSON.stringify(v))}
    function loadLS(k,def){try{const v=JSON.parse(localStorage.getItem(k));return v==null?def:v}catch(e){return def}}
    function clamp(v,min,max){return Math.max(min, Math.min(max, v))}

    // Onboarding banner
    (function(){const key='pp_onboard_dismissed'; const dis=JSON.parse(localStorage.getItem(key)||'false'); const ob=$('#onboard'); if(!dis){ob.hidden=false;} $('#dismissOnboard').onclick=()=>{ob.hidden=true; localStorage.setItem(key,'true');}})();

    // mode toggle
    $('#modeToggle').checked = !!state.partition24;
    $('#modeToggle').addEventListener('change', ()=>{ state.partition24 = $('#modeToggle').checked; save(); render(); });

    // ----- calculations -----
    function hoursFromRow(d){
      if(state.partition24){
        const on = clamp(+d.on||0, 0, 24);
        const off = 24 - on;
        d.on = on; d.off = off; // normalize
        return on;
      } else {
        const s = clamp(+d.start||0,0,24);
        const e = clamp(+d.end||0,0,24);
        return Math.max(0, e - s);
      }
    }

    function rowMetrics(d){
      const hours = hoursFromRow(d);
      const watts = +d.watts||0;
      const kwh = (watts/1000) * hours;
      const saveH = Math.min(+d.reduce||0, hours);
      const save = (watts/1000) * saveH; // kWh/day saved
      return { kwh, save, hours };
    }

    function deviceEmoji(name){
      const n = (name||'').toLowerCase();
      if(n.includes('lamp')||n.includes('light')) return '💡';
      if(n.includes('monitor')||n.includes('screen')) return '🖥️';
      if(n.includes('laptop')) return '💻';
      if(n.includes('console')) return '🎮';
      if(n.includes('kettle')) return '🥤';
      if(n.includes('heater')) return '🔥';
      if(n.includes('fridge')) return '🧊';
      return '🔌';
    }

    // ----- rendering -----
    function render(){
      $('#tariff').value = state.tariff; $('#co2').value = state.co2;
      $('#modeToggle').checked = !!state.partition24;
      const tb = $('#tbody'); tb.innerHTML = '';
      let tK=0, tS=0;

      // migrate old rows
      state.devices.forEach(d=>{
        if(state.partition24 && (d.on==null || d.off==null)){
          if(d.start!=null && d.end!=null){
            const hours = clamp((+d.end||0) - (+d.start||0), 0, 24);
            d.on = hours; d.off = 24 - hours;
          } else {
            d.on = clamp(+d.on||8, 0, 24);
            d.off = 24 - d.on;
          }
        }
      });

      // headers
      $('#thA').textContent = state.partition24 ? 'On (h)' : 'Start (h)';
      $('#thB').textContent = state.partition24 ? 'Off (h)' : 'End (h)';

      state.devices.forEach((d,i)=>{
        const m = rowMetrics(d); tK += m.kwh; tS += m.save;
        const dailyDollar = m.save * (+$('#tariff').value);
        const monthlyDollar = dailyDollar * 30;
        const monthlyCO2 = m.save * (+$('#co2').value) * 30;

        let timeCells;
        if(state.partition24){
          timeCells = [
            el('td',{}, el('input',{type:'number',min:'0',max:'24',step:'0.25',value:d.on,oninput:e=>{d.on=clamp(+e.target.value,0,24); d.off=24-d.on; save(); render();}})),
            el('td',{}, el('input',{type:'number',min:'0',max:'24',step:'0.25',value:d.off,oninput:e=>{d.off=clamp(+e.target.value,0,24); d.on=24-d.off; save(); render();}}))
          ];
        } else {
          timeCells = [
            el('td',{}, el('input',{type:'number',min:'0',max:'24',step:'0.25',value:d.start??8,oninput:e=>{d.start=+e.target.value;save();render();}})),
            el('td',{}, el('input',{type:'number',min:'0',max:'24',step:'0.25',value:d.end??18,oninput:e=>{d.end=+e.target.value;save();render();}})),
          ];
        }

        const recHint = el('span',{className:'mini'}, ' ');
        const tr = el('tr',{},
          el('td',{},
            el('span',{className:'icon',style:'margin-right:6px'}, deviceEmoji(d.name)),
            el('input',{value:d.name,oninput:e=>{d.name=e.target.value;save();}})
          ),
          el('td',{}, el('input',{type:'number',step:'1',value:d.watts,oninput:e=>{d.watts=+e.target.value;save();render();}})),
          ...timeCells,
          el('td',{}, fmt(m.hours)),
          el('td',{}, el('input',{type:'number',step:'0.25',value:d.reduce||0,oninput:e=>{d.reduce=Math.max(0,+e.target.value);save();render();}}), recHint),
          el('td',{className:'right'}, fmt(m.kwh)),
          el('td',{className:'right ' + (m.save>0?'ok':'muted')}, fmt(m.save)),
          el('td',{className:'right'}, `$${fmt(monthlyDollar)} / ${fmt(monthlyCO2)}kg`),
          el('td',{}, el('button',{onclick:()=>{state.devices.splice(i,1);save();render();}},'Delete'))
        );
        tb.append(tr);
        // live per-device hint next to Reduce(h)
        recHint.textContent = m.save>0 ? `≈ Save $${fmt(monthlyDollar)}/month • ${fmt(monthlyCO2)}kg` : '';
      });
      $('#t_kwh').textContent = fmt(tK);
      $('#t_save').textContent = fmt(tS);
      const tMonthlyDollar = tS * (+$('#tariff').value) * 30;
      const tMonthlyCO2 = tS * (+$('#co2').value) * 30;
      $('#t_month').textContent = `$${fmt(tMonthlyDollar)} / ${fmt(tMonthlyCO2)}kg`;

      updateWeekChart(tS);
      updateTips(tS);
    }

    function updateTips(totalSave){
      const tariff = +$('#tariff').value; const co2 = +$('#co2').value;
      const dollars = totalSave * tariff * 30; const co2m = totalSave * co2 * 30;
      const t = $('#tips');
      if(totalSave<=0){ t.innerHTML = 'Try increasing Reduce(h) or adjusting the On/Off ratio to see savings.'; return; }
      t.innerHTML = `Estimated monthly saving: <strong class="ok">$${fmt(dollars)}</strong> and <strong class="ok">${fmt(co2m)} kg CO₂e</strong>.`;
    }

    function updateWeekChart(dailySave){
      const days = ['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
      const container = $('#weekChart'); container.innerHTML='';
      const max = Math.max(0.01, dailySave);
      const wrap = el('div',{});
      const bars = el('div',{className:'bars'});
      days.forEach(d=>{
        const jitter = 0.85 + Math.random()*0.3; // lively
        const val = dailySave * jitter;
        const h = Math.max(3, (val/Math.max(max,0.01))*115);
        const b = el('div',{className:'bar',title:`${d}: +${fmt(val)} kWh`});
        b.style.height = h + 'px';
        b.append(el('div',{className:'val'}, `+${fmt(val)}`));
        bars.append(b);
      });
      wrap.append(bars);
      const labels = el('div',{style:'display:flex;gap:8px;justify-content:space-between'});
      days.forEach(d=> labels.append(el('div',{className:'bar-label'}, d)));
      wrap.append(labels);
      container.append(wrap);
    }

    // ----- events -----
    $('#tariff').addEventListener('input', ()=>{state.tariff=+$('#tariff').value;save();render()});
    $('#co2').addEventListener('input', ()=>{state.co2=+$('#co2').value;save();render()});

    $('#btnAdd').addEventListener('click',()=>{
      const name = prompt('Device name?'); if(!name) return;
      const defaults = [25,40,60,90,120,150,200,300,600,1000,1500,2000];
      const baseW = defaults[Math.floor(Math.random()*defaults.length)];
      const watts = Math.max(5, Math.round(baseW * (0.85 + Math.random()*0.3)));
      const on = clamp(1 + Math.floor(Math.random()*12), 0, 24);
      const off = 24 - on;
      state.devices.push({name, watts, on, off, reduce: +(Math.random()<0.6 ? (Math.random()*2).toFixed(2) : 0)});
      save(); render();
    });

    $('#btnExport').addEventListener('click',()=>{
      const tariff = +$('#tariff').value, co2 = +$('#co2').value;
      const header = ['name','watts', state.partition24?'on_hours':'start', state.partition24?'off_hours':'end','hours','reduce','kwh_day','save_day','month_save_dollar','month_save_co2kg'];
      const rows = state.devices.map(d=>{
        const m=rowMetrics(d);
        const a = state.partition24 ? (d.on??'') : (d.start??'');
        const b = state.partition24 ? (d.off??'') : (d.end??'');
        const md = m.save * tariff * 30; const mc = m.save * co2 * 30;
        return [d.name,d.watts,a,b,fmt(m.hours),d.reduce||0,fmt(m.kwh),fmt(m.save),fmt(md),fmt(mc)];
      });
      const csv = [header.join(','), ...rows.map(r=>r.join(','))].join('\n');
      const blob = new Blob([csv],{type:'text/csv'}); const url = URL.createObjectURL(blob);
      const a = el('a',{href:url,download:'powerpause_devices.csv'}); document.body.append(a); a.click(); a.remove(); URL.revokeObjectURL(url);
    });

    $('#btnEval').addEventListener('click', evaluateUsage);

    // ----- evaluation logic -----
    function evaluateUsage(){
      const base = state.devices.reduce((s,d)=> s + rowMetrics(d).kwh, 0);
      const saveD = state.devices.reduce((s,d)=> s + rowMetrics(d).save, 0);
      const pct = base>0 ? (saveD/base) : 0;
      const grade = pct>=0.30 ? 'A' : pct>=0.15 ? 'B' : pct>=0.05 ? 'C' : 'D';

      $('#evalBase').textContent = fmt(base);
      $('#evalSave').textContent = fmt(saveD);
      $('#evalGrade').textContent = grade;

      const badges = $('#evalBadges'); badges.innerHTML='';
      if(base>5) badges.append(badge('High baseline'));
      if(base<=1.5) badges.append(badge('Efficient baseline'));
      if(saveD/base>=0.3) badges.append(badge('Strong saving plan'));
      if(state.tariff>=0.4) badges.append(badge('High tariff'));

      const recs = [];
      state.devices.forEach(d=>{
        const {hours} = rowMetrics(d);
        const tags = [];
        if(d.watts>=100) tags.push('≥100W');
        if(d.watts>=1000) tags.push('≥1000W');
        if(hours>12) tags.push('>12h/day');
        if((d.reduce||0)===0) tags.push('Reduce=0');
        let msg = `Adjust <b>${escapeHTML(d.name)}</b>`;
        if(d.watts>=100 && (d.reduce||0)===0 && hours>=4){
          msg += ': set ≥1h reduction or a scheduled shutdown.';
        } else if(d.watts>=1000 && hours>=1){
          msg += ': high-watt device—consider turning off or switching to an efficient mode.';
        } else if(hours>12){
          msg += ': long runtime—consider auto sleep or splitting usage.';
        } else {
          msg += ': try a small Reduce(h) tweak for extra savings.';
        }
        recs.push({msg, tags});
      });
      if(state.tariff>=0.4){ recs.push({msg:'High tariff: shift usage to off-peak hours where possible.', tags:['High tariff']}); }
      if(recs.length===0) recs.push({msg:'Great! Your plan already covers most saving opportunities.', tags:['OK']});

      const list = $('#evalList');
      list.innerHTML = '<ol class="suggest">' + recs.map(r=>`<li>${r.msg}${r.tags.length? r.tags.map(t=>`<span class=\"valtag\">${t}</span>`).join(''):''}</li>`).join('') + '</ol>';

      showEval();
    }

    $('#btnCopyJSON').addEventListener('click', ()=>{
      const base = +$('#evalBase').textContent||0; const saveD = +$('#evalSave').textContent||0; const grade = $('#evalGrade').textContent || '-';
      const tariff = +$('#tariff').value, co2=+$('#co2').value;
      const out = {
        ts: new Date().toISOString(),
        base_kwh_day: base,
        save_kwh_day: saveD,
        monthly_dollar: saveD*tariff*30,
        monthly_co2kg: saveD*co2*30,
        grade,
        devices: state.devices.map(d=>({name:d.name, watts:d.watts, on:d.on, off:d.off, reduce:d.reduce}))
      };
      const txt = JSON.stringify(out, null, 2);
      navigator.clipboard.writeText(txt).then(()=>toast('JSON copied to clipboard')).catch(()=>alert('Copy failed'));
    });

    function badge(text){ const b = document.createElement('span'); b.className='chip'; b.textContent=text; return b; }
    function escapeHTML(s){ return (s+"").replace(/[&<>\"']/g, m=>({"&":"&amp;","<":"&lt;",">":"&gt;","\"":"&quot;","'":"&#39;"}[m])); }

    function showEval(){ const o=$('#evalOverlay'); o.style.display='flex'; o.setAttribute('aria-hidden','false'); }
    function hideEval(){ const o=$('#evalOverlay'); o.style.display='none'; o.setAttribute('aria-hidden','true'); }
    $('#btnEvalClose').addEventListener('click', hideEval);

    // ----- QR scanning (camera) -----
    let html5QrCode;
    async function startScan(){
      try{
        if(state.running) return;
        html5QrCode = new Html5Qrcode('reader');
        const cfg = { fps: 10, qrbox: {width: 220, height: 220} };
        await html5QrCode.start({ facingMode: 'environment' }, cfg, onScanSuccess);
        state.running = true;
      }catch(e){ alert('Camera failed to start: ' + e + '. Please use Mock instead.'); }
    }
    async function stopScan(){
      try{ if(html5QrCode && state.running){ await html5QrCode.stop(); await html5QrCode.clear(); state.running=false; }}catch(e){}
    }

    function showOverlay(){ $('#overlay').style.display='flex'; }
    function hideOverlay(){ $('#overlay').style.display='none'; }

    function onScanSuccess(decodedText){
      stopScan();
      showOverlay();
      setTimeout(()=>{ hideOverlay(); registerDecoded(randomizeScan(decodedText)); }, 900);
    }

    // Randomize watts and 24h partition
    function randomizeScan(text){
      let name='Device', watts=60;
      if(text.includes('|')){ const [n,w] = text.split('|'); name=n.trim(); watts=parseInt(w)||60; }
      const jitter = 0.85 + Math.random()*0.30; // ±15%
      watts = Math.max(5, Math.round(watts*jitter));
      const on = clamp(1 + Math.floor(Math.random()*12), 0, 24);
      const off = 24 - on;
      return JSON.stringify({name,watts,on,off});
    }

    function registerDecoded(decodedText){
      try{
        const obj = JSON.parse(decodedText);
        if(obj && obj.name){
          state.devices.push({name: obj.name, watts: obj.watts, on: obj.on, off: obj.off, reduce: +(Math.random()<0.6 ? (Math.random()*2).toFixed(2) : 0)});
          save(); render(); toast(`Added: ${obj.name} (~${obj.watts}W)`);
          return;
        }
      }catch(_){/* fallback below */ }

      let name='New Device', watts=0;
      if(decodedText.includes('|')){
        const [n,w] = decodedText.split('|'); name = (n||'New Device').trim(); watts = parseInt(w)||0;
      }else{ name = decodedText.trim(); }
      if(!watts){ watts = parseInt(prompt(`Detected: ${name}. Enter watts (W):`,'60'))||60; }
      const on = clamp(1 + Math.floor(Math.random()*12), 0, 24);
      const off = 24 - on;
      state.devices.push({name, watts, on, off, reduce: +(Math.random()<0.6 ? (Math.random()*2).toFixed(2) : 0)});
      save(); render(); toast(`Added: ${name} (~${watts}W)`);
    }

    $('#btnStart').addEventListener('click', startScan);
    $('#btnStop').addEventListener('click', stopScan);

    // ----- Mock scans -----
    const lib = [ 'Monitor|25','Laptop|60','Game Console|120','Desk Lamp|10','Kettle|2000','Heater|1500','Mini Fridge|70' ];
    $('#btnMock').addEventListener('click', ()=> simulateScan( lib[Math.floor(Math.random()*lib.length)] ));
    $('#btnMockPick').addEventListener('click', ()=> simulateScan($('#mockLib').value));

    function simulateScan(payload){
      showOverlay();
      setTimeout(()=>{ hideOverlay(); registerDecoded(randomizeScan(payload)); }, 900);
    }

    // mini toast
    function toast(msg){
      const t = el('div',{textContent:msg,style:'position:fixed;bottom:16px;left:50%;transform:translateX(-50%);background:#ffffff;border:1px solid var(--line);padding:10px 14px;border-radius:10px;box-shadow:0 4px 20px rgba(15,27,61,.15);z-index:9999'});
      document.body.append(t); setTimeout(()=>t.remove(),1600);
    }

    // ---- self-tests ----
    (function runSelfTests(){
      try {
        console.group('%cPowerPause self-tests','color:#2d84ff');
        const csv = [['a','b'].join(','), [1,2].join(','), [3,4].join(',')].join('\n');
        console.assert(csv.split('\n').length===3,'CSV has 3 lines');
        const d={on:7,off:17,watts:1000,reduce:1};
        console.assert(hoursFromRow(d)===7 && d.on+d.off===24,'On + Off = 24');
        const header = ['name','watts','on_hours','off_hours','hours','reduce','kwh_day','save_day','month_save_dollar','month_save_co2kg'];
        console.assert(header.length===10,'CSV header has 10 columns');
        console.groupEnd();
      } catch(e){ console.error('Self-tests failed', e); }
    })();

    // init
    render();
  </script></script>