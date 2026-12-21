import{a as I,j as t}from"./index-CTMgkCjh.js";import{m as p,r as g,y as V,o as X,G as ot,B as M,p as ft,ad as mt,O as P,I as kt,s as bt,t as vt,S as wt,u as $t,E as jt,w as W,T as N,K as St,Q as Ct,U as Dt,h as Ft}from"./antd-DYfK0JlX.js";import{i as Mt}from"./isoWeek-DdBIobXE.js";import{A as O,E as zt}from"./api-NnPq0-qX.js";import{h as U}from"./errorHandler-CcdQgoSk.js";import{I as Et}from"./shared-CVxkkTfl.js";import{u as Yt}from"./useInspectionTypes-Clh9VUgO.js";import"./react-GY7_2g9x.js";const At={2022:"06-24",2023:"07-14",2024:"06-28",2025:"06-20",2026:"07-10",2027:"06-25",2028:"07-14",2029:"07-06",2030:"06-21",2031:"07-11",2032:"07-02",2033:"06-24",2034:"07-07",2035:"06-29",2036:"07-18",2037:"07-10",2038:"06-25",2039:"07-15",2040:"07-06",2041:"07-19",2042:"07-11",2043:"07-03",2044:"06-24",2045:"07-07",2046:"06-29",2047:"07-19",2048:"07-03",2049:"06-25",2050:"07-15",2051:"06-30",2052:"06-21"},Rt=[{date:"2022-09-26",name:"Queen Elizabeth II Memorial Day"}],E="YYYY-MM-DD",it=e=>e.day()===0||e.day()===6,D=(e,i,a)=>p(new Date(e,i-1,a)),tt=e=>e.day()===6?e.add(2,"day"):e.day()===0?e.add(1,"day"):e,et=e=>{const i=[];let a=e;for(;i.length<2;)it(a)||i.push(a),a=a.add(1,"day");return[i[0],i[1]]},st=(e,i,a)=>{const x=D(e,i,1),h=(8-x.day())%7;return x.add(h+(a-1)*7,"day")},Tt=e=>{let i=(1-e.day()+7)%7;return i>3&&(i-=7),e.add(i,"day")},It=e=>{const i=e%19,a=Math.floor(e/100),x=e%100,h=Math.floor(a/4),f=a%4,m=Math.floor((a+8)/25),F=Math.floor((a-m+1)/3),u=(19*i+a-h-F+15)%30,S=Math.floor(x/4),l=x%4,y=(32+2*f+2*S-u-l)%7,w=Math.floor((i+11*u+22*y)/451),Y=Math.floor((u+y-7*w+114)/31),j=(u+y-7*w+114)%31+1;return D(e,Y,j)},at=new Map,Pt=e=>{const i=at.get(e);if(i)return i;const a=[],[x,h]=et(D(e,1,1));a.push([x,"New Year's Day"],[h,"Day after New Year's Day"]),a.push([Tt(D(e,1,29)),"Auckland Anniversary Day"]),a.push([tt(D(e,2,6)),"Waitangi Day"]);const f=It(e);a.push([f.subtract(2,"day"),"Good Friday"],[f.add(1,"day"),"Easter Monday"]),a.push([tt(D(e,4,25)),"ANZAC Day"]),a.push([st(e,6,1),"King's Birthday"]);const m=At[e];m&&a.push([p(`${e}-${m}`),"Matariki"]),a.push([st(e,10,4),"Labour Day"]);const[F,u]=et(D(e,12,25));a.push([F,"Christmas Day"],[u,"Boxing Day"]);const S=a.map(([l,y])=>({date:l.format(E),name:y})).concat(Rt.filter(l=>l.date.startsWith(`${e}-`))).sort((l,y)=>l.date.localeCompare(y.date));return at.set(e,S),S},nt=(e,i)=>{const a=e.format(E),x=i.format(E),h=[];for(let f=e.year();f<=i.year();f++)for(const m of Pt(f))m.date>=a&&m.date<=x&&h.push(m);return h},Wt=(e,i)=>{const a=new Set(nt(e,i).map(m=>m.date));let x=0,h=e.startOf("day");const f=i.startOf("day");for(;!h.isAfter(f);)!it(h)&&!a.has(h.format(E))&&x++,h=h.add(1,"day");return x};p.extend(Mt);const{RangePicker:Nt}=ot,H=zt.parkingReceipts,_={fontSize:"12px",letterSpacing:"0.2px"},Ot=e=>e===0||e===1?2:1,z=e=>e.workUnits??Ot(e.type),B=({label:e,value:i,sub:a})=>t.jsxs("div",{style:{flex:1,minWidth:130,background:"#FFFFFF",border:"1px solid #E9E9E7",borderRadius:6,padding:"12px 16px"},children:[t.jsx("div",{style:{fontSize:"11px",color:"#55534e",letterSpacing:"0.5px",textTransform:"uppercase",fontWeight:500,marginBottom:6},children:e}),t.jsx("div",{style:{fontSize:"24px",fontWeight:700,color:"#37352F",lineHeight:1},children:i}),a&&t.jsx("div",{style:{fontSize:"12px",color:"#787774",marginTop:5},children:a})]}),Qt=()=>{const{getType:e,types:i}=Yt(),[a,x]=g.useState([]),[h,f]=g.useState(!1),[m,F]=g.useState(!1),[u,S]=g.useState(null),[l,y]=g.useState(null),[w,Y]=g.useState([p().subtract(13,"day"),p()]),[j,L]=g.useState(""),[G,K]=g.useState([]),[Z,Q]=g.useState(!1),rt=g.useMemo(()=>i.map(s=>({value:s.id,label:s.name})),[i]),lt=j.trim()?G:a;g.useEffect(()=>{const s=j.trim();if(!s){K([]);return}const o=setTimeout(async()=>{Q(!0);try{const d=await I.get(O.inspectionRecords,{params:{address:s}});K(d.data)}catch(d){U(d,"Failed to search")}finally{Q(!1)}},400);return()=>clearTimeout(o)},[j]);const A=g.useCallback(async()=>{f(!0);try{const[s,o]=w,d=await I.get(O.inspectionRecords,{params:{startDate:s.startOf("day").toISOString(),endDate:o.endOf("day").toISOString()}});x(d.data)}catch(s){U(s,"Failed to fetch history")}finally{f(!1)}},[w]);g.useEffect(()=>{A()},[A]);const k=g.useMemo(()=>{const[s,o]=w,d=Wt(s,o),n=nt(s,o),r=a.reduce((b,C)=>b+z(C),0),$=a.reduce((b,C)=>b+(C.parkingFee??0),0);return{workdays:d,holidays:n,workUnits:r,totalParking:$}},[w,a]),dt=g.useCallback(s=>{S(s.id),y({executionDate:p(s.executionDate),type:s.type,isCharged:s.isCharged,workUnits:z(s),parkingFee:s.parkingFee??null})},[]),R=g.useCallback(()=>{S(null),y(null)},[]),ct=g.useCallback(async s=>{if(l){F(!0);try{await I.put(`${O.inspectionRecords}/${s.id}`,{executionDate:l.executionDate.toISOString(),type:l.type,isCharged:l.isCharged,workUnits:l.workUnits,parkingFee:l.parkingFee??null}),x(o=>o.map(d=>d.id===s.id?{...d,executionDate:l.executionDate.toISOString(),type:l.type,isCharged:l.isCharged,workUnits:l.workUnits,parkingFee:l.parkingFee??void 0}:d)),V.success("Record updated"),R()}catch(o){U(o,"Failed to update record")}finally{F(!1)}}},[l,R]),pt=[{title:"Date",key:"date",width:170,render:(s,o)=>u===o.id?t.jsx(ot,{value:l.executionDate,onChange:n=>n&&y(r=>r&&{...r,executionDate:n}),showTime:!0,format:"YYYY-MM-DD HH:mm",size:"small",style:{width:155},onClick:n=>n.stopPropagation()}):t.jsx("span",{style:{color:"#2383E2",fontSize:"13px",fontWeight:500,letterSpacing:"0.2px"},children:p(o.executionDate).format("YYYY-MM-DD HH:mm")})},{title:"Address",key:"address",ellipsis:{showTitle:!1},render:(s,o)=>t.jsx(P,{title:o.propertyAddress,children:t.jsx("span",{style:{color:"#37352F",fontWeight:600,fontSize:"14px"},children:o.propertyAddress||"-"})})},{title:"Type",key:"type",width:130,render:(s,o)=>{if(u===o.id)return t.jsx(W,{value:l.type,onChange:r=>y($=>$&&{...$,type:r}),options:rt,size:"small",style:{width:110},onClick:r=>r.stopPropagation()});const n=e(o.type);return n?t.jsx(N,{color:n.color,style:_,children:n.name}):t.jsx("span",{style:{color:"#E03E3E",fontSize:"12px"},children:String(o.type)})}},{title:"Charged",key:"charge",width:110,render:(s,o)=>u===o.id?t.jsx(W,{value:l.isCharged,onChange:n=>y(r=>r&&{...r,isCharged:n}),options:[{value:!0,label:"Charged"},{value:!1,label:"Free"}],size:"small",style:{width:90},onClick:n=>n.stopPropagation()}):t.jsx(N,{color:o.isCharged?"gold":"green",style:_,children:o.isCharged?"Charged":"Free"})},{title:"Units",key:"workUnits",width:95,render:(s,o)=>u===o.id?t.jsx(W,{value:l.workUnits,onChange:n=>y(r=>r&&{...r,workUnits:n}),options:[{value:1,label:"1x"},{value:2,label:"2x"}],size:"small",style:{width:70},onClick:n=>n.stopPropagation()}):t.jsxs(N,{color:z(o)===2?"blue":"default",style:_,children:[z(o),"x"]})},{title:"Parking",key:"parking",width:110,render:(s,o)=>u===o.id?t.jsx(St,{value:l.parkingFee,onChange:n=>y(r=>r&&{...r,parkingFee:n}),min:0,precision:2,prefix:"$",placeholder:"0.00",size:"small",style:{width:90},onClick:n=>n.stopPropagation()}):o.parkingFee!=null&&o.parkingFee>0?t.jsxs("span",{style:{color:"#37352F",fontSize:"13px",fontWeight:500},children:["$",o.parkingFee.toFixed(2)]}):t.jsx("span",{style:{color:"#ACABA9",fontSize:"13px"},children:"—"})},{title:"",key:"actions",width:80,render:(s,o)=>u===o.id?t.jsxs(X,{size:4,onClick:n=>n.stopPropagation(),children:[t.jsx(M,{size:"small",type:"primary",icon:t.jsx(Ct,{}),loading:m,onClick:()=>ct(o),"aria-label":"Save record"}),t.jsx(M,{size:"small",icon:t.jsx(Dt,{}),onClick:R,"aria-label":"Cancel edit"})]}):t.jsx(P,{title:"Copy",children:t.jsx(M,{size:"small",icon:t.jsx(Ft,{}),"aria-label":"Copy record",onClick:n=>{n.stopPropagation();const r=`${p(o.executionDate).format("DMMMYYYY")}:${o.propertyAddress??""}`;navigator.clipboard.writeText(r),V.success("Copied")}})})}],ht=()=>{const[s,o]=w,d=`${s.format("D MMM YYYY")} – ${o.format("D MMM YYYY")}`,n=p().format("D MMM YYYY, HH:mm"),r=c=>{const v=i.find(yt=>yt.id===c);return v?v.name:String(c)},$={};let b=0;for(const c of a){const v=r(c.type);$[v]=($[v]??0)+1,c.parkingFee&&(b+=c.parkingFee)}const{workdays:C,holidays:q,workUnits:J}=k,gt=q.length>0?`Mon–Fri, excl. ${q.map(c=>`${c.name} (${p(c.date).format("D MMM")})`).join(", ")}`:"Mon–Fri, no NZ public holidays",ut=a.slice().sort((c,v)=>p(c.executionDate).valueOf()-p(v.executionDate).valueOf()).map((c,v)=>`
        <tr>
          <td class="num">${v+1}</td>
          <td class="mono">${p(c.executionDate).format("DD MMM YYYY")}</td>
          <td class="mono dim">${p(c.executionDate).format("HH:mm")}</td>
          <td>${c.propertyAddress??"-"}</td>
          <td class="center">${r(c.type)}</td>
          <td class="center">${c.isCharged?"Charged":"Free"}</td>
          <td class="center">${z(c)}x</td>
          <td class="center">${c.parkingFee!=null&&c.parkingFee>0?"$"+c.parkingFee.toFixed(2):"—"}</td>
        </tr>`).join(""),xt=`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Work Report – ${d}</title>
  <style>
    * { box-sizing: border-box; margin: 0; padding: 0; }
    body { font-family: Arial, sans-serif; font-size: 12px; color: #000; background: #fff; padding: 32px 40px; }
    h1 { font-size: 16px; font-weight: bold; margin-bottom: 2px; }
    .meta { font-size: 11px; color: #444; margin-bottom: 20px; }

    /* Summary boxes */
    .summary-grid { display: flex; gap: 16px; margin-bottom: 24px; }
    .stat-box { flex: 1; border: 1px solid #ccc; border-radius: 4px; padding: 10px 14px; }
    .stat-label { font-size: 9px; text-transform: uppercase; letter-spacing: 1px; color: #666; margin-bottom: 4px; }
    .stat-value { font-size: 20px; font-weight: bold; }
    .stat-sub { font-size: 9px; color: #888; margin-top: 2px; }

    table { width: 100%; border-collapse: collapse; margin-top: 4px; }
    th { font-size: 10px; font-weight: bold; text-align: left; padding: 5px 8px;
         border-top: 2px solid #000; border-bottom: 1px solid #000; }
    td { padding: 5px 8px; border-bottom: 1px solid #ccc; font-size: 11px; vertical-align: top; }
    .num { width: 28px; text-align: right; color: #666; }
    .center { text-align: center; }
    .mono { font-family: monospace; }
    .dim { color: #666; }

    .receipts { margin-bottom: 16px; font-size: 10px; color: #555; padding: 7px 10px; border: 1px solid #ccc; border-left: 3px solid #555; border-radius: 2px; }
    .footer { margin-top: 24px; font-size: 10px; color: #888; border-top: 1px solid #ccc; padding-top: 8px; }
    @media print { @page { size: A4; margin: 15mm; } }
  </style>
</head>
<body>
  <h1>Work Report</h1>
  <div class="meta">Period: ${d} &nbsp;&nbsp; Generated: ${n}</div>

  ${b>0?`<div class="receipts">Parking receipts (Google Drive): <a href="${H}">${H}</a></div>`:""}

  <div class="summary-grid">
    <div class="stat-box">
      <div class="stat-label">Inspections</div>
      <div class="stat-value">${a.length}</div>
      <div class="stat-sub">Work units: ${J} · ${Object.entries($).map(([c,v])=>`${c}: ${v}`).join(" · ")}</div>
    </div>
    <div class="stat-box">
      <div class="stat-label">Work Days</div>
      <div class="stat-value">${C} ${C===1?"day":"days"}</div>
      <div class="stat-sub">${gt}</div>
    </div>
    <div class="stat-box">
      <div class="stat-label">Parking Fees</div>
      <div class="stat-value">${b>0?"$"+b.toFixed(2):"—"}</div>
      <div class="stat-sub">${b>0?"Receipts in Google Drive":"No parking charges"}</div>
    </div>
  </div>

  <table>
    <thead>
      <tr>
        <th class="num">#</th>
        <th>Date</th>
        <th>Time</th>
        <th>Property Address</th>
        <th class="center">Type</th>
        <th class="center">Charge</th>
        <th class="center">Units</th>
        <th class="center">Parking</th>
      </tr>
    </thead>
    <tbody>
      ${ut||'<tr><td colspan="8" style="text-align:center;color:#aaa;padding:16px">No records</td></tr>'}
    </tbody>
  </table>


  <div class="footer">Work Report &nbsp;|&nbsp; ${d} &nbsp;|&nbsp; Inspections: ${a.length} &nbsp;|&nbsp; Work units: ${J} &nbsp;|&nbsp; Work days: ${C}${b>0?` &nbsp;|&nbsp; Parking: $${b.toFixed(2)}`:""}</div>
  <script>window.onload = () => { window.print(); }<\/script>
</body>
</html>`,T=window.open("","_blank","width=900,height=700");T&&(T.document.write(xt),T.document.close())};return t.jsxs("div",{children:[t.jsxs("div",{className:"page-toolbar",style:{marginBottom:12},children:[t.jsx(Et,{children:"History"}),t.jsxs(X,{className:"page-toolbar-actions",size:4,wrap:!0,children:[t.jsx(Nt,{value:w,onChange:s=>{s?.[0]&&s[1]&&Y([s[0],s[1]])},allowClear:!1,size:"small",presets:[{label:"This week",value:[p().isoWeekday(1).startOf("day"),p().isoWeekday(7).endOf("day")]},{label:"This + last week",value:[p().subtract(1,"week").isoWeekday(1).startOf("day"),p().isoWeekday(7).endOf("day")]},{label:"Prev two weeks",value:[p().subtract(2,"week").isoWeekday(1).startOf("day"),p().subtract(1,"week").isoWeekday(7).endOf("day")]}]}),t.jsx(M,{icon:t.jsx(ft,{}),size:"small",onClick:A,loading:h,children:"Refresh"}),t.jsx(M,{icon:t.jsx(mt,{}),size:"small",type:"primary",onClick:ht,disabled:a.length===0,children:"Export PDF"})]})]}),t.jsxs("div",{style:{display:"flex",gap:10,marginBottom:16,flexWrap:"wrap"},children:[t.jsx(B,{label:"Inspections",value:a.length,sub:`Work units: ${k.workUnits}${i.map(s=>{const o=a.filter(d=>d.type===s.id).length;return o>0?` · ${s.name}: ${o}`:null}).filter(Boolean).join("")||""}`}),t.jsx(B,{label:"Work Days",value:`${k.workdays} ${k.workdays===1?"day":"days"}`,sub:k.holidays.length>0?t.jsx(P,{title:k.holidays.map(s=>t.jsxs("div",{children:[p(s.date).format("ddd D MMM")," – ",s.name]},s.date)),children:t.jsxs("span",{children:["Mon–Fri, excl. ",k.holidays.length," NZ public ",k.holidays.length===1?"holiday":"holidays"]})}):"Mon–Fri, no NZ public holidays"}),t.jsx(B,{label:"Parking Fees",value:k.totalParking>0?`$${k.totalParking.toFixed(2)}`:"—",sub:k.totalParking>0?t.jsx("a",{href:H,target:"_blank",rel:"noreferrer",style:{color:"#2383E2",fontSize:"12px"},children:"View receipts ↗"}):"No parking this period"})]}),t.jsxs("div",{className:"responsive-search",children:[t.jsx(kt,{prefix:t.jsx(vt,{style:{color:"#ACABA9",fontSize:14}}),suffix:j?t.jsx(bt,{style:{color:"#ACABA9",fontSize:13,cursor:"pointer"},onClick:()=>L("")}):null,placeholder:"Search by address...",value:j,onChange:s=>L(s.target.value),allowClear:!1}),j&&t.jsx("span",{className:"responsive-search-meta",children:Z?"Searching...":`${G.length} records found`})]}),t.jsx(wt,{spinning:h||Z,children:t.jsx($t,{className:"responsive-table",size:"small",dataSource:lt,columns:pt,rowKey:"id",scroll:{x:840},onRow:s=>({onDoubleClick:()=>{u!==s.id&&dt(s)},style:{cursor:"pointer",background:u===s.id?"rgba(35, 131, 226, 0.05)":void 0,borderLeft:u===s.id?"3px solid #2383E2":"3px solid transparent"}}),pagination:{pageSize:30,showSizeChanger:!0,showQuickJumper:!0,showTotal:s=>t.jsxs("span",{style:{color:"#787774",fontSize:"13px"},children:[s," records"]})},locale:{emptyText:t.jsx(jt,{description:t.jsx("span",{style:{color:"#ACABA9",fontSize:"13px"},children:"No records"})})}})})]})};export{Qt as default};
