import * as echarts from "echarts";
import "./styles/main.css";
import { SPOTS } from "./data/spots.js";
import { CATS, SEASONS, CAT_META, TIPS } from "./data/constants.js";
import { LLM_API_URL, LLM_MODEL } from "./config.js";
const $ = s => document.querySelector(s);

/* ---------- 通用工具 ---------- */
function escapeHtml(str){
  return String(str).replace(/[&<>"']/g, c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
}
function ticketText(s){ return s.ticket===0 ? "免费" : "¥"+s.ticket; }
function metaOf(s){ return CAT_META[s.cat] || {emo:"🏞️",grad:"linear-gradient(135deg,#6fb3a1,#2f7d6d)"}; }

let toastTimer=null;
function toast(msg){
  const t=$("#toast"); t.textContent=msg; t.classList.add("show");
  clearTimeout(toastTimer);
  toastTimer=setTimeout(()=>t.classList.remove("show"),2200);
}

/* ---------- 统一的视图切换（修复跳转问题核心） ---------- */
function switchView(name){
  document.querySelectorAll("#navLinks button").forEach(x=>x.classList.toggle("active",x.dataset.view===name));
  ["home","graph","gallery","plan","assistant"].forEach(v=>{
    const el=$("#view-"+v); el.classList.toggle("hidden",v!==name);
    if(v===name) el.classList.remove("fade-up"), void el.offsetWidth, el.classList.add("fade-up");
  });
  if(name==="graph") initGraph();
  window.scrollTo({top:0,behavior:"smooth"});
}
$("#navLinks").addEventListener("click",e=>{
  const b=e.target.closest("button"); if(!b)return;
  switchView(b.dataset.view);
});
$("#brandHome").onclick=()=>switchView("home");
$("#homeMore").onclick=()=>switchView("gallery");
$("#toGallery").onclick=()=>switchView("gallery");

/* ---------- 统计数字滚动动画 ---------- */
function countUp(el,target,dur=900){
  const start=performance.now();
  function tick(t){
    const p=Math.min(1,(t-start)/dur), v=Math.round(target*(1-Math.pow(1-p,3)));
    el.textContent=v;
    if(p<1) requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);
}

/* ---------- 主题入口 ---------- */
function renderThemeRow(){
  $("#themeRow").innerHTML = CATS.slice(1).map(c=>{
    const m=CAT_META[c], n=SPOTS.filter(x=>x.cat===c).length;
    return `<div class="theme-cell" data-cat="${c}">
      <div class="emo">${m.emo}</div><b>${c}</b><small>${n} 处精选</small></div>`;
  }).join("");
}
$("#themeRow").addEventListener("click",e=>{
  const cell=e.target.closest(".theme-cell"); if(!cell)return;
  curCat=cell.dataset.cat;
  $("#gallerySeason").value="全部";
  renderCatTabs(); renderGallery();
  switchView("gallery");
});

/* ---------- 卡片模板（所有卡片点击 → 详情弹窗，不再强制跳页） ---------- */
function spotCard(s){
  const m=metaOf(s);
  const cover = s.img
    ? `<img src="${s.img}" alt="${escapeHtml(s.name)}" onerror="this.style.display='none';this.parentNode.querySelector('.emo').style.display='flex'">`
    : `<span class="emo">${m.emo}</span>`;
  return `<div class="spot" data-id="${s.id}">
    <div class="thumb" style="background:${m.grad}">
      ${cover}
      <span class="level">5A</span><span class="ticket">${ticketText(s)}</span>
      <span class="seasons">${s.season.map(x=>`<i>${x}</i>`).join("")}</span>
    </div>
    <div class="body">
      <h4>${s.name}</h4><div class="loc">${s.province}</div>
      <p class="desc">${s.desc}</p>
      <div class="meta"><span class="rate">★ ${s.rating}</span><span class="cat">${s.cat}</span></div>
    </div></div>`;
}

/* ---------- 首页图鉴 / 四季推荐 ---------- */
let homeSeason="全部";
function renderHomeSeasonChips(){
  const arr=["全部",...SEASONS];
  $("#homeSeasonChips").innerHTML=arr.map(s=>`<button data-s="${s}" class="${s===homeSeason?"active":""}">${s==="全部"?"全部":"最佳"+s+"季"}</button>`).join("");
}
function renderHomeSeasonGallery(){
  const list=(homeSeason==="全部"?SPOTS:SPOTS.filter(s=>s.season.includes(homeSeason)))
    .slice().sort((a,b)=>b.rating-a.rating).slice(0,8);
  $("#homeSeasonGallery").innerHTML=list.map(spotCard).join("");
}
$("#homeSeasonChips").addEventListener("click",e=>{
  const b=e.target.closest("button"); if(!b)return;
  homeSeason=b.dataset.s; renderHomeSeasonChips(); renderHomeSeasonGallery();
});
function renderHomeGallery(){
  $("#homeGallery").innerHTML = SPOTS.slice().sort((a,b)=>b.rating-a.rating).slice(0,8).map(spotCard).join("");
  $("#heroCount").textContent=SPOTS.length;
  countUp($("#stSpot"),SPOTS.length);
  countUp($("#stRel"),SPOTS.length*2+SPOTS.length*2);
  countUp($("#stFree"),SPOTS.filter(s=>s.ticket===0).length);
}

/* ---------- 景区详情弹窗 ---------- */
function openDetail(id){
  const s=SPOTS.find(x=>x.id===id); if(!s)return;
  const m=metaOf(s);
  $("#modalBox").innerHTML=`
    <div class="modal-hero" style="background:${m.grad}">
      <span class="emo">${m.emo}</span>
      <button class="close" id="modalClose">✕</button>
    </div>
    <div class="modal-body">
      <h3>${s.name}</h3>
      <div class="modal-sub">${s.province} · ${s.cat} · 国家 5A 级景区</div>
      <div class="modal-facts">
        <div class="fact"><small>门票</small><b class="gold">${ticketText(s)}</b></div>
        <div class="fact"><small>评分</small><b class="gold">★ ${s.rating}</b></div>
        <div class="fact"><small>最佳季节</small><b>${s.season.join(" / ")}</b></div>
        <div class="fact"><small>坐标</small><b>${s.lng.toFixed(1)}°E ${s.lat.toFixed(1)}°N</b></div>
      </div>
      <p class="modal-desc">${s.desc}</p>
      <div class="modal-actions">
        <button class="btn" id="modalPlan">📍 用这里生成行程</button>
        <button class="btn ghost" id="modalChat">💬 咨询旅行助手</button>
      </div>
    </div>`;
  $("#modalMask").classList.add("show");
  $("#modalClose").onclick=closeDetail;
  $("#modalPlan").onclick=()=>{
    closeDetail();
    planFor(s);
  };
  $("#modalChat").onclick=()=>{
    closeDetail();
    switchView("assistant");
    $("#chatInput").value=`介绍一下${s.name}，门票多少，值得去吗？`;
    sendChat();
  };
}
function closeDetail(){ $("#modalMask").classList.remove("show"); }
$("#modalMask").addEventListener("click",e=>{ if(e.target===e.currentTarget) closeDetail(); });
document.addEventListener("keydown",e=>{ if(e.key==="Escape") closeDetail(); });

/* ---------- 画廊 ---------- */
let curCat="全部", curSeason="全部", curSort="rating", freeOnlyOn=false;
const CAT_DOT={"自然山水":"#2f7d6d","历史人文":"#c99a4a","宗教文化":"#a3799a","古镇村落":"#6f94bd","红色旅游":"#c0564f","边境风情":"#7fae95"};
function renderCatTabs(){
  $("#catTabs").innerHTML = CATS.map(c=>`<button data-cat="${c}" class="${c===curCat?"active":""}">${c==="全部"?"":`<span class="dot" style="background:${CAT_DOT[c]||"#999"}"></span>`}${c} ${c==="全部"?SPOTS.length:SPOTS.filter(x=>x.cat===c).length}</button>`).join("");
}
function renderGallery(){
  const q=($("#gallerySearch").value||"").trim();
  let list=SPOTS.filter(s=>{
    const okCat=curCat==="全部"||s.cat===curCat;
    const okSeason=curSeason==="全部"||s.season.includes(curSeason);
    const okQ=!q||s.name.includes(q)||s.province.includes(q);
    const okFree=!freeOnlyOn||s.ticket===0;
    return okCat&&okSeason&&okQ&&okFree;
  });
  if(curSort==="rating") list.sort((a,b)=>b.rating-a.rating);
  if(curSort==="ticketAsc") list.sort((a,b)=>a.ticket-b.ticket);
  if(curSort==="ticketDesc") list.sort((a,b)=>b.ticket-a.ticket);
  $("#galleryCount").textContent=`共 ${list.length} 处景区`;
  $("#galleryGrid").innerHTML = list.length? list.map(spotCard).join("") : `<div class="notice" style="grid-column:1/-1">未找到匹配景区，试试更换筛选条件。</div>`;
}
$("#catTabs").addEventListener("click",e=>{const b=e.target.closest("button");if(!b)return;curCat=b.dataset.cat;renderCatTabs();renderGallery();});
$("#gallerySearch").addEventListener("input",renderGallery);
$("#gallerySeason").addEventListener("change",e=>{curSeason=e.target.value;renderGallery();});
$("#gallerySort").addEventListener("change",e=>{curSort=e.target.value;renderGallery();});
$("#freeOnly").onclick=function(){ freeOnlyOn=!freeOnlyOn; this.classList.toggle("active",freeOnlyOn); renderGallery(); };

/* ---------- 知识图谱（ECharts 力导向） ---------- */
let chart=null;
const CAT_HEX={"自然山水":"#5e9c8b","历史人文":"#c99a4a","宗教文化":"#a3799a","古镇村落":"#6f94bd","红色旅游":"#c97a72","边境风情":"#7fae95"};

function themeOf(cat){
  if(cat==="古镇村落")return"古"; if(cat==="红色旅游")return"红";
  if(cat==="历史人文"||cat==="宗教文化")return"历"; return"主";
}
function themeNameOf(ch){return ch==="古"?"古镇":ch==="红"?"红色":ch==="历"?"历史":"主题";}

/* 圆形照片节点：把嵌入图裁剪成带白色描边的圆形 dataURI */
function circlePhoto(src,size=96){
  return new Promise(res=>{
    const img=new Image();
    img.onload=()=>{
      const c=document.createElement("canvas");c.width=c.height=size;
      const g=c.getContext("2d");
      g.beginPath();g.arc(size/2,size/2,size/2-3,0,Math.PI*2);g.closePath();g.clip();
      g.drawImage(img,0,0,size,size);
      g.beginPath();g.arc(size/2,size/2,size/2-2,0,Math.PI*2);
      g.lineWidth=5;g.strokeStyle="#ffffff";g.stroke();
      res(c.toDataURL("image/png"));
    };
    img.onerror=()=>res(null);
    img.src=src;
  });
}
/* 表情/文字圆形节点（无图景区的兜底） */
function circleTextURI(txt,bg,size=96,fs=34,fill="#fff"){
  const svg=`<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}"><circle cx="${size/2}" cy="${size/2}" r="${size/2-3}" fill="${bg}" stroke="#fff" stroke-width="4"/><text x="${size/2}" y="${size/2+fs*0.36}" font-size="${fs}" text-anchor="middle" fill="${fill}" font-family="'PingFang SC','Microsoft YaHei',sans-serif">${txt}</text></svg>`;
  return "data:image/svg+xml;charset=utf-8,"+encodeURIComponent(svg);
}

let nodeImgCache=null;
async function getNodeImgs(){
  if(nodeImgCache) return nodeImgCache;
  const uris=await Promise.all(SPOTS.map(s=>s.img?circlePhoto(s.img):Promise.resolve(null)));
  nodeImgCache={};
  SPOTS.forEach((s,i)=>{ nodeImgCache[s.id]=uris[i]||circleTextURI(metaOf(s).emo,CAT_HEX[s.cat]||"#5e9c8b"); });
  return nodeImgCache;
}

async function buildGraphData(keyword=""){
  const kw=keyword.trim();
  const spots=SPOTS.filter(s=>!kw||s.name.includes(kw)||s.province.includes(kw));
  const imgs=await getNodeImgs();
  const nodes=[], links=[];
  spots.forEach(s=>{
    nodes.push({id:s.id,name:s.name,category:0,
      symbol:"image://"+imgs[s.id], symbolSize:46,
      label:{show:true,position:"bottom",fontSize:11,color:"#1f2d2a",
        backgroundColor:"rgba(255,255,255,.78)",padding:[2,5],borderRadius:4}});
    s.season.forEach(sea=>{
      const sid="sea-"+sea;
      if(!nodes.find(n=>n.id===sid))
        nodes.push({id:sid,name:sea+"季",category:1,symbol:"image://"+circleTextURI(sea,"#2f7d6d"),symbolSize:36,
          label:{show:true,position:"bottom",fontSize:11,color:"#2f7d6d"}});
      links.push({source:s.id,target:sid,lineStyle:{color:"#7fb3a6",width:1.4,opacity:.75,curveness:.18}});
    });
    const tid="theme-"+themeOf(s.cat);
    if(!nodes.find(n=>n.id===tid))
      nodes.push({id:tid,name:themeNameOf(themeOf(s.cat)),category:2,symbol:"image://"+circleTextURI(themeOf(s.cat),"#c99a4a"),symbolSize:42,
        label:{show:true,position:"bottom",fontSize:11,color:"#a3752a"}});
    links.push({source:s.id,target:tid,lineStyle:{color:"#dfb877",width:1.4,opacity:.75,curveness:.18}});
  });
  return {nodes,links,spotN:spots.length,linkN:links.length};
}

async function initGraph(keyword=""){
  /* 兜底：ECharts 仍未加载时，动态引入备用 CDN 后重试 */
  if(typeof echarts==="undefined"){
    const s=document.createElement("script");
    s.src="https://unpkg.com/echarts@5.5.0/dist/echarts.min.js";
    s.onload=()=>initGraph(keyword);
    s.onerror=()=>{ $("#graphChart").innerHTML='<div class="notice">ECharts 加载失败：请确认本地 echarts.min.js 与 index.html 在同一目录，或当前环境可联网。</div>'; };
    document.head.appendChild(s);
    return;
  }
  if(!chart) chart=echarts.init($("#graphChart"));
  const {nodes,links,spotN,linkN}=await buildGraphData(keyword);
  $("#graphStatChips").innerHTML=
    `<span class="stat-chip"><b>${spotN}</b>个景点</span>`+
    `<span class="stat-chip"><b>${linkN}</b>条关系</span>`+
    `<span class="stat-chip"><b>4</b>个季节节点</span>`+
    `<span class="stat-chip"><b>4</b>个主题节点</span>`;
  $("#graphLegend").innerHTML=`<h5>图例</h5>
    <div class="lg"><i style="background:#c0564f"></i>景点<small>${spotN}</small></div>
    <div class="lg"><i style="background:#2f7d6d"></i>季节<small>4</small></div>
    <div class="lg"><i style="background:#c99a4a"></i>主题<small>4</small></div>
    <div class="lg" style="margin-top:4px"><small>点击景点查看详情</small></div>`;
  chart.setOption({
    tooltip:{formatter:p=>p.dataType==="node"?p.name:""},
    series:[{type:"graph",layout:"force",roam:true,
      force:{repulsion:260,edgeLength:[60,150],gravity:.08},
      categories:[{name:"景点"},{name:"季节"},{name:"主题"}],
      nodes,links,
      label:{position:"right"},
      emphasis:{focus:"adjacency",label:{show:true}}
    }]
  },true);
  chart.off("click");
  chart.on("click",p=>{
    if(p.dataType==="node" && SPOTS.find(x=>x.id===p.data.id)) openDetail(p.data.id);
  });
}
$("#graphSearchBtn").onclick=()=>initGraph($("#graphSearch").value);
$("#graphReset").onclick=()=>{$("#graphSearch").value="";initGraph("");};
$("#graphSearch").addEventListener("keydown",e=>{if(e.key==="Enter")initGraph(e.target.value);});
window.addEventListener("resize",()=>chart&&chart.resize());

/* ---------- 行程规划 ---------- */
$("#fBudget").addEventListener("input",e=>$("#budgetLabel").textContent=e.target.value+" 元");

/* 兴趣主题多选 */
let selThemes=[];
function renderInterests(){
  $("#interestBox").innerHTML=
    `<span class="interest-chip ${selThemes.length?"":"on"}" data-t="不限">不限</span>`+
    CATS.slice(1).map(c=>`<span class="interest-chip ${selThemes.includes(c)?"on":""}" data-t="${c}">${c}</span>`).join("");
}
$("#interestBox").addEventListener("click",e=>{
  const c=e.target.closest(".interest-chip"); if(!c)return;
  const t=c.dataset.t;
  if(t==="不限") selThemes=[];
  else{ const i=selThemes.indexOf(t); i>=0?selThemes.splice(i,1):selThemes.push(t); }
  renderInterests();
});

function matchSpots(dest){
  return SPOTS.filter(s=>{
    const okDest=!dest||s.province.includes(dest)||s.name.includes(dest);
    const okTheme=!selThemes.length||selThemes.includes(s.cat);
    return okDest&&okTheme;
  });
}

/* 球面距离（公里，含 25% 绕路系数） */
function havKm(a,b){
  const R=6371,toR=x=>x*Math.PI/180;
  const dLat=toR(b.lat-a.lat),dLng=toR(b.lng-a.lng);
  const h=Math.sin(dLat/2)**2+Math.cos(toR(a.lat))*Math.cos(toR(b.lat))*Math.sin(dLng/2)**2;
  return 2*R*Math.asin(Math.sqrt(h))*1.25;
}
/* 贪心最近邻：让整条路线在地理上连贯（同一天/相邻天的景点尽量就近） */
function sortByProximity(pool){
  if(pool.length<3) return pool;
  const pts=pool.slice(); const out=[pts.shift()];
  while(pts.length){
    const last=out[out.length-1]; let bi=0,bd=Infinity;
    pts.forEach((p,i)=>{const d=havKm(last,p); if(d<bd){bd=d;bi=i;}});
    out.push(pts.splice(bi,1)[0]);
  }
  return out;
}

function generatePlan(){
  const dest=$("#fDest").value.trim();
  const days=parseInt($("#fDays").value);
  const people=$("#fPeople").value;
  const budget=+$("#fBudget").value;
  const perDay=+$("#fPace").value||3;
  const list=matchSpots(dest);
  if(dest && !list.length) toast(`图谱中暂无「${dest}」相关景区，已为您推荐全国精选`);
  let pool=(list.length?list:SPOTS).slice().sort((a,b)=>b.rating-a.rating).slice(0,Math.max(days*perDay+2,10));
  pool=sortByProximity(pool);
  const plan=[];
  for(let d=0;d<days;d++){
    const daySpots=pool.slice(d*perDay,(d+1)*perDay);
    if(daySpots.length) plan.push({day:d+1,spots:daySpots});
  }
  renderTimeline(plan,people,budget);
  renderMap(plan);
}

const TRAFFIC_SPEED={"高铁 / 长途客车":110,"公交":45,"自驾":70,"步行":8};
function fmtT(m){m=Math.max(0,Math.round(m));return String(Math.floor(m/60)).padStart(2,"0")+":"+String(m%60).padStart(2,"0");}
function fmtDur(min){const h=Math.floor(min/60),m=Math.round(min%60);return h?`${h} 小时 ${m} 分`:`${m} 分钟`;}

function renderTimeline(plan,people,budget){
  if(!plan.length){$("#timeline").innerHTML='<div class="notice">暂无匹配行程。</div>';return;}
  const speed=TRAFFIC_SPEED[$("#fTraffic").value]||60;
  let html="",totalTicket=0,totalKm=0,totalMin=0,gIdx=0;
  let prev=null;
  plan.forEach((d,di)=>{
    const cityOf=s=>s.province.split("·").pop().trim();
    /* 当日里程（含与前一日衔接的跨城段） */
    const seq=(prev?[prev]:[]).concat(d.spots);
    let dayKm=0;
    for(let i=1;i<seq.length;i++) dayKm+=havKm(seq[i-1],seq[i]);
    html+=`<div class="day">
      <div class="day-head"><div class="day-badge">D${d.day}</div><b>第 ${d.day} 天 · ${cityOf(d.spots[0])}</b><span>${d.spots.length} 个景点 · 路上 ${dayKm.toFixed(1)} 公里</span></div>`;
    let clock=9*60, lunchDone=false;
    d.spots.forEach((s,i)=>{
      if(prev){
        const km=havKm(prev,s);
        const min=Math.round(km/speed*60)+20;
        totalKm+=km; totalMin+=min;
        html+=`<div class="tl-transit"><span>🚗 ${fmtT(clock)} – ${fmtT(clock+min)} · 前往 ${s.name}</span><span>${km.toFixed(1)} 公里 · 约 ${fmtDur(min)} · ${$("#fTraffic").value}</span><span class="tag">${i===0?"跨城":"在路上"}</span></div>`;
        clock+=min;
      }
      let end=clock+120;
      if(!lunchDone && clock<720 && end>720){
        html+=`<div class="tl-transit"><span>🍜 12:00 – 13:00 · 景区内午餐</span><span>${s.name}特色餐 · 人均 ¥58</span><span class="tag">用餐</span></div>`;
        end+=60; lunchDone=true;
      }
      html+=`<div class="tl-item" data-idx="${gIdx}" data-id="${s.id}">
        <div class="time">${fmtT(clock)} – ${fmtT(end)} <span class="type">景点</span></div>
        <h5>${i+1}. ${s.name}</h5>
        <p><span class="type" style="background:#fbf4e6;color:#a3752a">国家5A级</span> 门票 ${ticketText(s)} · 评分 ${s.rating}</p>
        <p>${s.desc}</p>
        <div class="tip">贴士：${TIPS[(di+i)%TIPS.length]}</div>
      </div>`;
      totalTicket+=s.ticket;
      clock=end+20; gIdx++;
      prev=s;
    });
    const hotel=Math.min(600,Math.max(150,Math.round(budget/(plan.length*2)/10)*10));
    html+=`<div class="tl-transit"><span>🏨 ${fmtT(clock)} 后 · 前往住宿</span><span>${cityOf(d.spots[d.spots.length-1])} · 舒适型酒店 ¥${hotel}/晚 × 1 间 · 近当日景区</span><span class="tag">住宿</span></div>`;
    html+="</div>";
  });
  $("#timeline").innerHTML=html;

  /* 预算估算：门票合计 + 每日食宿餐饮参考（350 元/人/天） */
  const est = totalTicket + plan.length*350;
  const estEl = est<=budget
    ? `<div class="budget-ok">✅ 人均预算估算约 ¥${est}（门票 ¥${totalTicket} + 食宿餐饮参考 ¥${plan.length*350}），在您设定的 ¥${budget} 之内。</div>`
    : `<div class="budget-warn">⚠️ 人均预算估算约 ¥${est}（门票 ¥${totalTicket} + 食宿餐饮参考 ¥${plan.length*350}），超出您设定的 ¥${budget}，可减少天数或调低节奏。</div>`;
  $("#timeline").insertAdjacentHTML("beforeend",estEl);

  $("#mapStats").innerHTML=`共 <b>${gIdx}</b> 个站点 · 总里程 <b>${totalKm.toFixed(1)}</b> 公里 · 车程约 <b>${Math.round(totalMin)}</b> 分钟 · 门票合计 <b>¥${totalTicket}</b> <span style="opacity:.7">· 距离与车程按经纬度直线估算</span>`;
}

/* ---------- 地图：优先高德真实地图；Key 无效/加载失败时自动回退真实投影示意地图 ---------- */
let planPlan=[];
let curMapDay="all";
let amap=null, amapMarkers=[];
let amapFailed=false, amapComplete=false;
const MAP_COLORS=["#2f7d6d","#c99a4a","#3f6fa8","#c0564f","#7a6fb0"];

function renderMap(plan){
  planPlan=plan;
  curMapDay="all";
  renderMapTabs(plan);
  if(!tryAmap(plan,"all")) drawSvg(plan,"all");
}

/* 返回 true 表示已用高德渲染 */
function tryAmap(plan,dayFilter){
  if(amapFailed || typeof AMap==="undefined") return false;
  try{
    const box=$("#amap"); box.style.display="block"; $("#mapSvg").style.display="none";
    if(!amap){
      amap=new AMap.Map("amap",{zoom:4,center:[104.1,35.6],resizeEnable:true});
      amap.on("complete",()=>{ amapComplete=true; });
      amap.on("error",()=>{ amapFailed=true; fallbackToSvg("高德地图瓦片加载失败"); });
      /* 3.5 秒内瓦片未就绪视为失败（Key 类型不匹配的典型表现） */
      setTimeout(()=>{
        if(!amapComplete){ amapFailed=true; fallbackToSvg("高德地图未在预期时间内加载完成（多为 Key 类型不匹配）"); }
      },3500);
    }
    amapMarkers.forEach(m=>amap.remove(m)); amapMarkers=[];
    plan.forEach((d,di)=>{
      if(dayFilter!=="all" && String(d.day-1)!==String(dayFilter)) return;
      d.spots.forEach((s,i)=>{
        const marker=new AMap.Marker({
          position:[s.lng,s.lat],
          title:`D${d.day} ${s.name}`,
          label:{content:`${i+1}`,direction:"top",color:"#fff",backgroundColor:MAP_COLORS[(d.day-1)%MAP_COLORS.length]}
        });
        amap.add(marker); amapMarkers.push(marker);
      });
    });
    if(amapMarkers.length) amap.setFitView(null,false,[60,60,60,60]);
    return true;
  }catch(e){
    console.warn("高德地图初始化失败：", e);
    amapFailed=true;
    return false;
  }
}
function fallbackToSvg(reason){
  drawSvg(planPlan,curMapDay);
  $("#mapStats").textContent=`⚠️ ${reason}，已切换为示意地图。请在高德控制台申请「Web端(JS API)」类型 Key 并替换后点击「重试高德地图」。`;
}
function renderMapTabs(plan){
  let tabs=plan.map((d,di)=>`<button data-day="${di}">D${d.day}</button>`).join("");
  $("#mapTabs").innerHTML=tabs+`<button data-day="all" class="active">全部</button>`
    +`<button data-day="play">▶ 回放</button>`
    +`<button data-day="retry" id="mapRetry">↻ 重试高德地图</button>`;
}
$("#mapTabs").addEventListener("click",e=>{
  const b=e.target.closest("button");if(!b)return;
  if(b.dataset.day==="play"){ startPlay(); return; }
  stopPlay();
  if(b.dataset.day==="retry"){   /* 手动重试：重置失败状态后重新渲染 */
    amapFailed=false; amapComplete=false;
    if(typeof AMap!=="undefined" && amap){ try{ amap.destroy(); }catch(_){} amap=null; }
    renderMap(planPlan);
    toast("正在重试加载高德地图…");
    return;
  }
  curMapDay=b.dataset.day;
  document.querySelectorAll("#mapTabs button").forEach(x=>x.classList.toggle("active",x===b));
  /* 切换 tab 真正过滤地图标记 */
  if(!(typeof AMap!=="undefined" && !amapFailed && tryAmap(planPlan,curMapDay))){
    drawSvg(planPlan,curMapDay);
  }
});

/* SVG 示意：按经纬度真实投影，可点击站点查看详情，支持回放高亮 */
function project(lng,lat){
  return [ 20+(lng-73)/(135-73)*560, 410-(lat-18)/(54-18)*390 ];
}
function drawSvg(plan,dayFilter,hlIdx=-1){
  const svg=$("#mapSvg"); svg.style.display="block"; $("#amap").style.display="none";
  let g="",pathPts=[],gIdx=0;
  plan.forEach((d,di)=>{
    if(dayFilter!=="all" && String(d.day-1)!==String(dayFilter)) return;
    const color=MAP_COLORS[(d.day-1)%MAP_COLORS.length];
    d.spots.forEach((s,i)=>{
      const [x,y]=project(s.lng,s.lat);
      pathPts.push([x,y,color]);
      const hl = gIdx===hlIdx;
      g+=`<g data-id="${s.id}" style="cursor:pointer">
        ${hl?`<circle cx="${x}" cy="${y}" r="26" fill="${color}" opacity=".3"/>`:""}
        <circle cx="${x}" cy="${y}" r="${hl?14:16}" fill="${color}" opacity=".25"/>
        <circle cx="${x}" cy="${y}" r="${hl?12:9}" fill="${hl?"#c0564f":color}" stroke="#fff" stroke-width="${hl?3:2}"/>
        <text x="${x}" y="${y+4}" fill="#fff" font-size="${hl?12:11}" text-anchor="middle" font-weight="${hl?"bold":"normal"}">${i+1}</text>
        <text x="${x}" y="${y+30}" fill="${hl?"#c0564f":"#1f2d2a"}" font-size="${hl?12:11}" text-anchor="middle" font-weight="${hl?"bold":"normal"}">${s.name.slice(0,4)}</text></g>`;
      gIdx++;
    });
  });
  const lines=pathPts.length>1
    ? `<polyline points="${pathPts.map(p=>p[0]+","+p[1]).join(" ")}" fill="none" stroke="#2f7d6d" stroke-width="2" stroke-dasharray="6 4" opacity=".6"/>` : "";
  svg.innerHTML=`<rect x="0" y="0" width="600" height="430" fill="#e6f1ee" rx="16"/>
    <text x="20" y="28" fill="#5c6f6a" font-size="12">示意地图 · 点位按真实经纬度投影 · 点击站点查看详情</text>`+lines+g;
}
$("#mapSvg").addEventListener("click",e=>{
  const grp=e.target.closest("g");
  if(grp&&grp.dataset.id) openDetail(grp.dataset.id);
});
$("#timeline").addEventListener("click",e=>{
  const it=e.target.closest(".tl-item");
  if(it&&it.dataset.id) openDetail(it.dataset.id);
});

/* ---------- 路线回放：逐站推进，时间轴与地图联动 ---------- */
let playTimer=null,playIdx=0,playMarker=null;
function flattenPlan(){
  const arr=[];
  planPlan.forEach(d=>d.spots.forEach(s=>arr.push({s,day:d.day,color:MAP_COLORS[(d.day-1)%MAP_COLORS.length]})));
  return arr;
}
function highlightTimeline(idx){
  document.querySelectorAll("#timeline .tl-item").forEach(el=>el.classList.toggle("playing",+el.dataset.idx===idx));
  const el=document.querySelector(`#timeline .tl-item[data-idx="${idx}"]`);
  if(el) el.scrollIntoView({block:"center",behavior:"smooth"});
}
function startPlay(){
  const pts=flattenPlan();
  if(!pts.length){toast("请先生成行程");return;}
  stopPlay();
  playIdx=0; toast("▶ 路线回放开始");
  playTimer=setInterval(()=>{
    if(playIdx>=pts.length){ stopPlay(); toast("回放结束 ✅"); return; }
    const p=pts[playIdx];
    highlightTimeline(playIdx);
    if(typeof AMap!=="undefined"&&!amapFailed&&amap){
      if(playMarker) amap.remove(playMarker);
      playMarker=new AMap.Marker({position:[p.s.lng,p.s.lat],title:p.s.name,
        label:{content:`▶ ${p.s.name}`,direction:"top",color:"#fff",backgroundColor:p.color}});
      amap.add(playMarker);
      amap.setCenter([p.s.lng,p.s.lat]);
    }else{
      drawSvg(planPlan,curMapDay==="play"?"all":curMapDay,playIdx);
    }
    playIdx++;
  },1400);
}
function stopPlay(){
  if(playTimer){clearInterval(playTimer);playTimer=null;}
  document.querySelectorAll("#timeline .tl-item.playing").forEach(el=>el.classList.remove("playing"));
  if(playMarker&&amap){amap.remove(playMarker);playMarker=null;}
}

$("#genPlan").onclick=generatePlan;

/* 首页搜索 → 智能解析目的地/天数/预算/主题，填入表单并生成 */
const PROVINCE_KEYS=["黑龙江","内蒙古","北京","上海","天津","重庆","河北","山西","辽宁","吉林","江苏","浙江","安徽","福建","江西","山东","河南","湖北","湖南","广东","海南","四川","贵州","云南","陕西","甘肃","青海","广西","西藏","宁夏","新疆","杭州","南京","西安","成都","丽江","大理","敦煌","桂林","厦门","拉萨"];
const THEME_KEYS=[["古镇","古镇村落"],["古村","古镇村落"],["红色","红色旅游"],["研学","红色旅游"],["革命","红色旅游"],["寺","宗教文化"],["佛","宗教文化"],["庙","宗教文化"],["宗教","宗教文化"],["山水","自然山水"],["自然","自然山水"],["风景","自然山水"],["历史","历史人文"],["人文","历史人文"],["边境","边境风情"]];
function parseHomeQuery(q){
  let dest="";
  for(const p of PROVINCE_KEYS){ if(q.includes(p)){ dest=p; break; } }
  const dm=q.match(/(\d+)\s*天/); const days=dm?dm[1]+" 天":"2 天";
  const bm=q.match(/(\d{3,5})\s*(元|块|预算)/); const budget=bm?bm[1]:"6500";
  let theme="不限";
  for(const [k,t] of THEME_KEYS){ if(q.includes(k)){ theme=t; break; } }
  return {dest,days,budget,theme};
}
$("#homeGen").onclick=()=>{
  const q=$("#homeSearch").value.trim();
  if(q){
    const p=parseHomeQuery(q);
    $("#fDest").value=p.dest;
    $("#fDays").value=p.days;
    $("#fBudget").value=p.budget;
    $("#budgetLabel").textContent=p.budget+" 元";
    selThemes = p.theme==="不限"?[]:[p.theme];
    renderInterests();
    if(!p.dest) toast("未识别到目的地，已按全国推荐生成行程");
  }
  switchView("plan");
  generatePlan();
};
$("#heroTags").addEventListener("click",e=>{
  const t=e.target.closest("span"); if(!t)return;
  $("#homeSearch").value=t.dataset.q;
  $("#homeGen").click();
});

/* ---------- 旅行助手（本地知识库匹配 + DeepSeek，失败回退本地） ---------- */
function askBot(question){
  const q=question;
  let pool=SPOTS.slice();
  if(/古镇|古村/.test(q)) pool=pool.filter(s=>s.cat==="古镇村落");
  if(/红色|研学|革命/.test(q)) pool=pool.filter(s=>s.cat==="红色旅游");
  if(/山|水|自然|风景/.test(q)) pool=pool.filter(s=>s.cat==="自然山水");
  if(/寺|佛|庙|宗教/.test(q)) pool=pool.filter(s=>s.cat==="宗教文化");
  if(/免费|免票/.test(q)) pool=pool.filter(s=>s.ticket===0);
  if(pool.length===0) pool=SPOTS.slice();
  pool.sort((a,b)=>b.rating-a.rating);
  return pool.slice(0,10);
}
function renderResult(list){
  $("#resCount").textContent=`· ${list.length}`;
  $("#resultList").innerHTML=list.length?list.map(s=>{
    const m=metaOf(s);
    return `<div class="result-item" data-id="${s.id}"><div class="thumb" style="background:${m.grad}">${m.emo}</div><div>
      <h5>${s.name}</h5><p>${s.province} · ${ticketText(s)} · ${s.rating} 分</p></div></div>`;
  }).join(""):`<div class="notice">未匹配到相关景区。</div>`;
}
$("#resultList").addEventListener("click",e=>{
  const it=e.target.closest(".result-item"); if(it&&it.dataset.id) openDetail(it.dataset.id);
});

async function callLLM(question, list){
  if(!LLM_API_URL) return null;
  const context = list.map(s=>`${s.name}（${s.province}，门票${ticketText(s)}，评分${s.rating}，${s.cat}）：${s.desc}`).join("\n");
  const sys = "你是「途灵」全国旅行助手，基于下方图谱知识库为用户推荐景点、安排行程、回答美食与预算问题；回答简洁、有条理，不要编造知识库以外的票价与开放时间。\n【图谱知识库】\n"+context;
  try{
    const resp = await fetch(LLM_API_URL, {
      method:"POST",
      headers:{ "Content-Type":"application/json" },
      body:JSON.stringify({
        model:LLM_MODEL,
        messages:[{role:"system",content:sys},{role:"user",content:question}],
        temperature:0.7,
        stream:false
      })
    });
    if(!resp.ok) throw new Error("HTTP "+resp.status);
    const data = await resp.json();
    return data.choices && data.choices[0] && data.choices[0].message ? data.choices[0].message.content : null;
  }catch(err){
    console.error("LLM 调用失败，已回退本地知识库：", err);
    return null;
  }
}

function localAnswer(q, list){
  return `图谱里匹配到 ${list.length} 个景区，按评分从高到低：\n\n` +
    list.slice(0,5).map((s,i)=>`${i+1}. ${s.name}（${s.province}，${ticketText(s)}，${s.rating} 分）`).join("\n");
}

/* 简单 markdown 渲染：先转义，再支持 **加粗** 与换行 */
function renderBotText(text){
  let t=escapeHtml(text);
  t=t.replace(/\*\*(.+?)\*\*/g,"<b>$1</b>");
  t=t.replace(/\n/g,"<br>");
  return t;
}

async function sendChat(){
  const inp=$("#chatInput");
  const q=inp.value.trim(); if(!q)return;
  inp.value="";
  $("#chatBody").insertAdjacentHTML("beforeend",`<div class="msg user">${escapeHtml(q)}</div>`);
  const list=askBot(q);
  renderResult(list);
  const placeholder=document.createElement("div");
  placeholder.className="msg bot";
  placeholder.textContent="正在思考…";
  $("#chatBody").appendChild(placeholder);
  $("#chatBody").scrollTop=$("#chatBody").scrollHeight;

  let reply = await callLLM(q, list);
  if(reply==null || reply==="") reply = localAnswer(q, list);
  placeholder.innerHTML = renderBotText(reply);   /* 修复：回退回答不再被转义成原始 HTML */
  $("#chatBody").scrollTop=$("#chatBody").scrollHeight;
}

$("#chatSend").onclick=sendChat;
$("#chatInput").addEventListener("keydown",e=>{if(e.key==="Enter")sendChat();});
$("#quickRow").addEventListener("click",e=>{
  const t=e.target.closest("span"); if(!t)return;
  $("#chatInput").value=t.textContent;
  sendChat();   /* 快捷提问直接发送 */
});

/* ---------- 卡片点击 → 详情弹窗（统一入口，不再强制跳页） ---------- */
document.body.addEventListener("click",e=>{
  const card=e.target.closest(".spot"); if(!card)return;
  openDetail(card.dataset.id);
});

/* 详情页「用这里生成行程」：目的地=景区所在市，切页并生成 */
function planFor(s){
  switchView("plan");
  $("#fDest").value=s.province.split("·")[1] ? s.province.split("·")[1].trim() : s.province.split("·")[0].trim();
  generatePlan();
  toast(`已按「${s.name}」所在目的地生成行程`);
}

/* 初始化 */
renderThemeRow();
renderHomeSeasonChips();
renderHomeSeasonGallery();
renderHomeGallery();
renderCatTabs();
renderGallery();
renderInterests();
