import{a as P,j as t}from"./index-DWo2JH2l.js";import{m as u,r as p,z as H,o as K,H as de,B as R,p as Ce,ae as $e,Q as q,I as Se,t as De,u as Fe,S as ze,v as Me,E as Ee,s as B,T as Z,N as Ie,U as Re,V as Pe,h as Ae,P as Te,y as Ye}from"./antd-CXXZBD9g.js";import{i as We}from"./isoWeek-DTDF85y8.js";import{A,E as Ne}from"./api-NnPq0-qX.js";import{h as T}from"./errorHandler-CG0yOY6R.js";import{I as Oe}from"./shared-DRpi3Xp8.js";import{L as Ue}from"./LoadFailed-DeHuxr0n.js";import{u as He}from"./useInspectionTypes-Cm4R8ATz.js";import"./react-BiPfMwqO.js";const Be={2022:"06-24",2023:"07-14",2024:"06-28",2025:"06-20",2026:"07-10",2027:"06-25",2028:"07-14",2029:"07-06",2030:"06-21",2031:"07-11",2032:"07-02",2033:"06-24",2034:"07-07",2035:"06-29",2036:"07-18",2037:"07-10",2038:"06-25",2039:"07-15",2040:"07-06",2041:"07-19",2042:"07-11",2043:"07-03",2044:"06-24",2045:"07-07",2046:"06-29",2047:"07-19",2048:"07-03",2049:"06-25",2050:"07-15",2051:"06-30",2052:"06-21"},Le=[{date:"2022-09-26",name:"Queen Elizabeth II Memorial Day"}],L="YYYY-MM-DD",ce=a=>a.day()===0||a.day()===6,M=(a,r,i)=>u(new Date(a,r-1,i)),ie=a=>a.day()===6?a.add(2,"day"):a.day()===0?a.add(1,"day"):a,ne=a=>{const r=[];let i=a;for(;r.length<2;)ce(i)||r.push(i),i=i.add(1,"day");return[r[0],r[1]]},re=(a,r,i)=>{const g=M(a,r,1),h=(8-g.day())%7;return g.add(h+(i-1)*7,"day")},_e=a=>{let r=(1-a.day()+7)%7;return r>3&&(r-=7),a.add(r,"day")},Ge=a=>{const r=a%19,i=Math.floor(a/100),g=a%100,h=Math.floor(i/4),x=i%4,f=Math.floor((i+8)/25),E=Math.floor((i-f+1)/3),C=(19*r+i-h-E+15)%30,D=Math.floor(g/4),v=g%4,w=(32+2*x+2*D-C-v)%7,F=Math.floor((r+11*C+22*w)/451),y=Math.floor((C+w-7*F+114)/31),W=(C+w-7*F+114)%31+1;return M(a,y,W)},le=new Map,Ke=a=>{const r=le.get(a);if(r)return r;const i=[],[g,h]=ne(M(a,1,1));i.push([g,"New Year's Day"],[h,"Day after New Year's Day"]),i.push([_e(M(a,1,29)),"Auckland Anniversary Day"]),i.push([ie(M(a,2,6)),"Waitangi Day"]);const x=Ge(a);i.push([x.subtract(2,"day"),"Good Friday"],[x.add(1,"day"),"Easter Monday"]),i.push([ie(M(a,4,25)),"ANZAC Day"]),i.push([re(a,6,1),"King's Birthday"]);const f=Be[a];f&&i.push([u(`${a}-${f}`),"Matariki"]),i.push([re(a,10,4),"Labour Day"]);const[E,C]=ne(M(a,12,25));i.push([E,"Christmas Day"],[C,"Boxing Day"]);const D=i.map(([v,w])=>({date:v.format(L),name:w})).concat(Le.filter(v=>v.date.startsWith(`${a}-`))).sort((v,w)=>v.date.localeCompare(w.date));return le.set(a,D),D},pe=(a,r)=>{const i=a.format(L),g=r.format(L),h=[];for(let x=a.year();x<=r.year();x++)for(const f of Ke(x))f.date>=i&&f.date<=g&&h.push(f);return h},qe=(a,r)=>{const i=new Set(pe(a,r).map(f=>f.date));let g=0,h=a.startOf("day");const x=r.startOf("day");for(;!h.isAfter(x);)!ce(h)&&!i.has(h.format(L))&&g++,h=h.add(1,"day");return g};u.extend(We);const{RangePicker:Ze}=de,Q=Ne.parkingReceipts,V={fontSize:"12px",letterSpacing:"0.2px"},J=a=>a.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"),Qe=a=>a===0||a===1?2:1,Y=a=>a.workUnits??Qe(a.type),X=({label:a,value:r,sub:i})=>t.jsxs("div",{style:{flex:1,minWidth:130,background:"#FFFFFF",border:"1px solid #E9E9E7",borderRadius:6,padding:"12px 16px"},children:[t.jsx("div",{style:{fontSize:"11px",color:"#55534e",letterSpacing:"0.5px",textTransform:"uppercase",fontWeight:500,marginBottom:6},children:a}),t.jsx("div",{style:{fontSize:"24px",fontWeight:700,color:"#37352F",lineHeight:1},children:r}),i&&t.jsx("div",{style:{fontSize:"12px",color:"#787774",marginTop:5},children:i})]}),nt=()=>{const{getType:a,types:r}=He(),[i,g]=p.useState([]),[h,x]=p.useState([]),[f,E]=p.useState(!1),[C,D]=p.useState(!1),[v,w]=p.useState(!1),F=p.useRef(0),[y,W]=p.useState(null),[c,$]=p.useState(null),[I,ue]=p.useState([u().subtract(13,"day"),u()]),[S,ee]=p.useState(""),[te,N]=p.useState([]),[se,_]=p.useState(!1),he=p.useMemo(()=>r.map(e=>({value:e.id,label:e.name})),[r]),ge=S.trim()?te:i;p.useEffect(()=>{P.get(A.properties,{params:{includeInactive:!0}}).then(e=>x(e.data)).catch(e=>T(e,"Failed to fetch properties"))},[]),p.useEffect(()=>{const e=S.trim();if(!e){N([]),_(!1);return}const s=new AbortController,n=setTimeout(async()=>{_(!0);try{const o=await P.get(A.inspectionRecords,{params:{address:e},signal:s.signal});s.signal.aborted||N(o.data)}catch(o){s.signal.aborted||T(o,"Failed to search")}finally{s.signal.aborted||_(!1)}},400);return()=>{clearTimeout(n),s.abort()}},[S]);const O=p.useCallback(async()=>{const e=++F.current;E(!0);try{const[s,n]=I,o=await P.get(A.inspectionRecords,{params:{startDate:s.startOf("day").toISOString(),endDate:n.endOf("day").toISOString()}});if(e!==F.current)return;g(o.data),D(!1)}catch(s){if(e!==F.current)return;g([]),D(!0),T(s,"Failed to fetch history")}finally{e===F.current&&E(!1)}},[I]);p.useEffect(()=>{O()},[O]);const m=p.useMemo(()=>{const[e,s]=I,n=qe(e,s),o=pe(e,s),l=i.reduce((b,z)=>b+Y(z),0),j=i.reduce((b,z)=>b+(z.parkingFee??0),0);return{workdays:n,holidays:o,workUnits:l,totalParking:j}},[I,i]),fe=p.useCallback(e=>{W(e.id),$({propertyId:e.propertyId,executionDate:u(e.executionDate),type:e.type,isCharged:e.isCharged,workUnits:Y(e),parkingFee:e.parkingFee??null})},[]),U=p.useCallback(()=>{W(null),$(null)},[]),ye=p.useCallback(async e=>{if(c){w(!0);try{await P.put(`${A.inspectionRecords}/${e.id}`,{propertyId:c.propertyId,executionDate:c.executionDate.toISOString(),type:c.type,isCharged:c.isCharged,workUnits:c.workUnits,parkingFee:c.parkingFee??null});const s=n=>n.id===e.id?{...n,propertyId:c.propertyId,propertyAddress:h.find(o=>o.id===c.propertyId)?.address??n.propertyAddress,executionDate:c.executionDate.toISOString(),type:c.type,isCharged:c.isCharged,workUnits:c.workUnits,parkingFee:c.parkingFee??void 0}:n;g(n=>n.map(s)),N(n=>n.map(s).filter(o=>(o.propertyAddress??"").toLowerCase().includes(S.trim().toLowerCase()))),H.success("Record updated"),U()}catch(s){T(s,"Failed to update record")}finally{w(!1)}}},[c,U,h,S]),xe=async e=>{try{await P.delete(`${A.inspectionRecords}/${e.id}`),g(s=>s.filter(n=>n.id!==e.id)),N(s=>s.filter(n=>n.id!==e.id)),y===e.id&&U(),H.success("Record deleted")}catch(s){T(s,"Failed to delete record")}},me=[{title:"Date",key:"date",width:170,render:(e,s)=>y===s.id?t.jsx(de,{value:c.executionDate,onChange:o=>o&&$(l=>l&&{...l,executionDate:o}),showTime:!0,format:"YYYY-MM-DD HH:mm",size:"small",style:{width:155},onClick:o=>o.stopPropagation()}):t.jsx("span",{style:{color:"#2383E2",fontSize:"13px",fontWeight:500,letterSpacing:"0.2px"},children:u(s.executionDate).format("YYYY-MM-DD HH:mm")})},{title:"Address",key:"address",ellipsis:{showTitle:!1},render:(e,s)=>y===s.id?t.jsx(B,{showSearch:!0,optionFilterProp:"label",size:"small",style:{width:"100%"},value:c.propertyId,options:h.map(n=>({value:n.id,label:n.address})),onChange:n=>$(o=>o&&{...o,propertyId:n}),onClick:n=>n.stopPropagation()}):t.jsx(q,{title:s.propertyAddress,children:t.jsx("span",{style:{color:"#37352F",fontWeight:600,fontSize:"14px"},children:s.propertyAddress||"-"})})},{title:"Type",key:"type",width:130,render:(e,s)=>{if(y===s.id)return t.jsx(B,{value:c.type,onChange:l=>$(j=>j&&{...j,type:l}),options:he,size:"small",style:{width:110},onClick:l=>l.stopPropagation()});const o=a(s.type);return o?t.jsx(Z,{color:o.color,style:V,children:o.name}):t.jsx("span",{style:{color:"#E03E3E",fontSize:"12px"},children:String(s.type)})}},{title:"Charged",key:"charge",width:110,render:(e,s)=>y===s.id?t.jsx(B,{value:c.isCharged,onChange:o=>$(l=>l&&{...l,isCharged:o}),options:[{value:!0,label:"Charged"},{value:!1,label:"Free"}],size:"small",style:{width:90},onClick:o=>o.stopPropagation()}):t.jsx(Z,{color:s.isCharged?"gold":"green",style:V,children:s.isCharged?"Charged":"Free"})},{title:"Units",key:"workUnits",width:95,render:(e,s)=>y===s.id?t.jsx(B,{value:c.workUnits,onChange:o=>$(l=>l&&{...l,workUnits:o}),options:[{value:1,label:"1x"},{value:2,label:"2x"}],size:"small",style:{width:70},onClick:o=>o.stopPropagation()}):t.jsxs(Z,{color:Y(s)===2?"blue":"default",style:V,children:[Y(s),"x"]})},{title:"Parking",key:"parking",width:110,render:(e,s)=>y===s.id?t.jsx(Ie,{value:c.parkingFee,onChange:o=>$(l=>l&&{...l,parkingFee:o}),min:0,precision:2,prefix:"$",placeholder:"0.00",size:"small",style:{width:90},onClick:o=>o.stopPropagation()}):s.parkingFee!=null&&s.parkingFee>0?t.jsxs("span",{style:{color:"#37352F",fontSize:"13px",fontWeight:500},children:["$",s.parkingFee.toFixed(2)]}):t.jsx("span",{style:{color:"#ACABA9",fontSize:"13px"},children:"—"})},{title:"",key:"actions",width:100,render:(e,s)=>y===s.id?t.jsxs(K,{size:4,onClick:o=>o.stopPropagation(),children:[t.jsx(R,{size:"small",type:"primary",icon:t.jsx(Re,{}),loading:v,onClick:()=>ye(s),"aria-label":"Save record"}),t.jsx(R,{size:"small",icon:t.jsx(Pe,{}),onClick:U,"aria-label":"Cancel edit"})]}):t.jsxs(K,{size:4,onClick:o=>o.stopPropagation(),onDoubleClick:o=>o.stopPropagation(),children:[t.jsx(q,{title:"Copy",children:t.jsx(R,{size:"small",icon:t.jsx(Ae,{}),"aria-label":"Copy record",onClick:o=>{o.stopPropagation();const l=`${u(s.executionDate).format("DMMMYYYY")}:${s.propertyAddress??""}`;navigator.clipboard.writeText(l),H.success("Copied")}})}),t.jsx(Te,{title:"Delete this record?",description:"This cannot be undone.",onConfirm:()=>xe(s),okText:"Delete",cancelText:"Cancel",okButtonProps:{danger:!0},children:t.jsx(R,{size:"small",danger:!0,icon:t.jsx(Ye,{}),"aria-label":"Delete record"})})]})}],be=()=>{const[e,s]=I,n=`${e.format("D MMM YYYY")} – ${s.format("D MMM YYYY")}`,o=u().format("D MMM YYYY, HH:mm"),l=d=>{const k=r.find(je=>je.id===d);return k?k.name:String(d)},j={};let b=0;for(const d of i){const k=l(d.type);j[k]=(j[k]??0)+1,d.parkingFee&&(b+=d.parkingFee)}const{workdays:z,holidays:ae,workUnits:oe}=m,ke=ae.length>0?`Mon–Fri, excl. ${ae.map(d=>`${d.name} (${u(d.date).format("D MMM")})`).join(", ")}`:"Mon–Fri, no NZ public holidays",we=i.slice().sort((d,k)=>u(d.executionDate).valueOf()-u(k.executionDate).valueOf()).map((d,k)=>`
        <tr>
          <td class="num">${k+1}</td>
          <td class="mono">${u(d.executionDate).format("DD MMM YYYY")}</td>
          <td class="mono dim">${u(d.executionDate).format("HH:mm")}</td>
          <td>${J(d.propertyAddress??"-")}</td>
          <td class="center">${J(l(d.type))}</td>
          <td class="center">${d.isCharged?"Charged":"Free"}</td>
          <td class="center">${Y(d)}x</td>
          <td class="center">${d.parkingFee!=null&&d.parkingFee>0?"$"+d.parkingFee.toFixed(2):"—"}</td>
        </tr>`).join(""),ve=`<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Work Report – ${n}</title>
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
  <div class="meta">Period: ${n} &nbsp;&nbsp; Generated: ${o}</div>

  ${b>0?`<div class="receipts">Parking receipts (Google Drive): <a href="${Q}">${Q}</a></div>`:""}

  <div class="summary-grid">
    <div class="stat-box">
      <div class="stat-label">Inspections</div>
      <div class="stat-value">${i.length}</div>
      <div class="stat-sub">Work units: ${oe} · ${Object.entries(j).map(([d,k])=>`${J(d)}: ${k}`).join(" · ")}</div>
    </div>
    <div class="stat-box">
      <div class="stat-label">Work Days</div>
      <div class="stat-value">${z} ${z===1?"day":"days"}</div>
      <div class="stat-sub">${ke}</div>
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
      ${we||'<tr><td colspan="8" style="text-align:center;color:#aaa;padding:16px">No records</td></tr>'}
    </tbody>
  </table>


  <div class="footer">Work Report &nbsp;|&nbsp; ${n} &nbsp;|&nbsp; Inspections: ${i.length} &nbsp;|&nbsp; Work units: ${oe} &nbsp;|&nbsp; Work days: ${z}${b>0?` &nbsp;|&nbsp; Parking: $${b.toFixed(2)}`:""}</div>
  <script>window.onload = () => { window.print(); }<\/script>
</body>
</html>`,G=window.open("","_blank","width=900,height=700");if(!G){H.error("The browser blocked the report window — allow pop-ups for this site and try again");return}G.document.write(ve),G.document.close()};return t.jsxs("div",{children:[t.jsxs("div",{className:"page-toolbar",style:{marginBottom:12},children:[t.jsx(Oe,{children:"History"}),t.jsxs(K,{className:"page-toolbar-actions",size:4,wrap:!0,children:[t.jsx(Ze,{value:I,onChange:e=>{e?.[0]&&e[1]&&ue([e[0],e[1]])},allowClear:!1,size:"small",presets:[{label:"This week",value:[u().isoWeekday(1).startOf("day"),u().isoWeekday(7).endOf("day")]},{label:"This + last week",value:[u().subtract(1,"week").isoWeekday(1).startOf("day"),u().isoWeekday(7).endOf("day")]},{label:"Prev two weeks",value:[u().subtract(2,"week").isoWeekday(1).startOf("day"),u().subtract(1,"week").isoWeekday(7).endOf("day")]}]}),t.jsx(R,{icon:t.jsx(Ce,{}),size:"small",onClick:O,loading:f,children:"Refresh"}),t.jsx(R,{icon:t.jsx($e,{}),size:"small",type:"primary",onClick:be,disabled:f||i.length===0,children:"Export PDF"})]})]}),C&&t.jsx(Ue,{what:"history",onRetry:O,loading:f}),t.jsxs("div",{style:{display:"flex",gap:10,marginBottom:16,flexWrap:"wrap"},children:[t.jsx(X,{label:"Inspections",value:i.length,sub:`Work units: ${m.workUnits}${r.map(e=>{const s=i.filter(n=>n.type===e.id).length;return s>0?` · ${e.name}: ${s}`:null}).filter(Boolean).join("")||""}`}),t.jsx(X,{label:"Work Days",value:`${m.workdays} ${m.workdays===1?"day":"days"}`,sub:m.holidays.length>0?t.jsx(q,{title:m.holidays.map(e=>t.jsxs("div",{children:[u(e.date).format("ddd D MMM")," – ",e.name]},e.date)),children:t.jsxs("span",{children:["Mon–Fri, excl. ",m.holidays.length," NZ public ",m.holidays.length===1?"holiday":"holidays"]})}):"Mon–Fri, no NZ public holidays"}),t.jsx(X,{label:"Parking Fees",value:m.totalParking>0?`$${m.totalParking.toFixed(2)}`:"—",sub:m.totalParking>0?t.jsx("a",{href:Q,target:"_blank",rel:"noreferrer",style:{color:"#2383E2",fontSize:"12px"},children:"View receipts ↗"}):"No parking this period"})]}),t.jsxs("div",{className:"responsive-search",children:[t.jsx(Se,{prefix:t.jsx(Fe,{style:{color:"#ACABA9",fontSize:14}}),suffix:S?t.jsx(De,{style:{color:"#ACABA9",fontSize:13,cursor:"pointer"},onClick:()=>ee("")}):null,placeholder:"Search by address...",value:S,onChange:e=>ee(e.target.value),allowClear:!1}),S&&t.jsx("span",{className:"responsive-search-meta",children:se?"Searching...":`${te.length} records found`})]}),t.jsx(ze,{spinning:f||se,children:t.jsx(Me,{className:"responsive-table",size:"small",dataSource:ge,columns:me,rowKey:"id",scroll:{x:840},onRow:e=>({onDoubleClick:()=>{y!==e.id&&fe(e)},style:{cursor:"pointer",background:y===e.id?"rgba(35, 131, 226, 0.05)":void 0,borderLeft:y===e.id?"3px solid #2383E2":"3px solid transparent"}}),pagination:{pageSize:30,showSizeChanger:!0,showQuickJumper:!0,showTotal:e=>t.jsxs("span",{style:{color:"#787774",fontSize:"13px"},children:[e," records"]})},locale:{emptyText:t.jsx(Ee,{description:t.jsx("span",{style:{color:"#ACABA9",fontSize:"13px"},children:"No records"})})}})})]})};export{nt as default};
