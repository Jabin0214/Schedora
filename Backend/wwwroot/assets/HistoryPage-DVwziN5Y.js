import{a as I,j as t}from"./index-BD4YJHIg.js";import{m as p,r as g,z as W,o as _,H as ne,B as E,p as we,ae as ve,Q as L,I as je,t as Ce,u as $e,S as Se,v as De,E as Fe,s as N,T as G,N as ze,U as Me,V as Ee,h as Ie,P as Pe,y as Re}from"./antd-CXXZBD9g.js";import{i as Ae}from"./isoWeek-DTDF85y8.js";import{A as P,E as Te}from"./api-NnPq0-qX.js";import{h as R}from"./errorHandler-BbRH5cz0.js";import{I as Ye}from"./shared-CMcUcCZF.js";import{u as We}from"./useInspectionTypes-DclLQ2eF.js";import"./react-2ySYcewk.js";const Ne={2022:"06-24",2023:"07-14",2024:"06-28",2025:"06-20",2026:"07-10",2027:"06-25",2028:"07-14",2029:"07-06",2030:"06-21",2031:"07-11",2032:"07-02",2033:"06-24",2034:"07-07",2035:"06-29",2036:"07-18",2037:"07-10",2038:"06-25",2039:"07-15",2040:"07-06",2041:"07-19",2042:"07-11",2043:"07-03",2044:"06-24",2045:"07-07",2046:"06-29",2047:"07-19",2048:"07-03",2049:"06-25",2050:"07-15",2051:"06-30",2052:"06-21"},Oe=[{date:"2022-09-26",name:"Queen Elizabeth II Memorial Day"}],O="YYYY-MM-DD",re=a=>a.day()===0||a.day()===6,z=(a,r,o)=>p(new Date(a,r-1,o)),se=a=>a.day()===6?a.add(2,"day"):a.day()===0?a.add(1,"day"):a,ae=a=>{const r=[];let o=a;for(;r.length<2;)re(o)||r.push(o),o=o.add(1,"day");return[r[0],r[1]]},oe=(a,r,o)=>{const y=z(a,r,1),u=(8-y.day())%7;return y.add(u+(o-1)*7,"day")},Ue=a=>{let r=(1-a.day()+7)%7;return r>3&&(r-=7),a.add(r,"day")},He=a=>{const r=a%19,o=Math.floor(a/100),y=a%100,u=Math.floor(o/4),x=o%4,f=Math.floor((o+8)/25),M=Math.floor((o-f+1)/3),C=(19*r+o-u-M+15)%30,D=Math.floor(y/4),h=y%4,w=(32+2*x+2*D-C-h)%7,d=Math.floor((r+11*C+22*w)/451),v=Math.floor((C+w-7*d+114)/31),$=(C+w-7*d+114)%31+1;return z(a,v,$)},ie=new Map,Be=a=>{const r=ie.get(a);if(r)return r;const o=[],[y,u]=ae(z(a,1,1));o.push([y,"New Year's Day"],[u,"Day after New Year's Day"]),o.push([Ue(z(a,1,29)),"Auckland Anniversary Day"]),o.push([se(z(a,2,6)),"Waitangi Day"]);const x=He(a);o.push([x.subtract(2,"day"),"Good Friday"],[x.add(1,"day"),"Easter Monday"]),o.push([se(z(a,4,25)),"ANZAC Day"]),o.push([oe(a,6,1),"King's Birthday"]);const f=Ne[a];f&&o.push([p(`${a}-${f}`),"Matariki"]),o.push([oe(a,10,4),"Labour Day"]);const[M,C]=ae(z(a,12,25));o.push([M,"Christmas Day"],[C,"Boxing Day"]);const D=o.map(([h,w])=>({date:h.format(O),name:w})).concat(Oe.filter(h=>h.date.startsWith(`${a}-`))).sort((h,w)=>h.date.localeCompare(w.date));return ie.set(a,D),D},le=(a,r)=>{const o=a.format(O),y=r.format(O),u=[];for(let x=a.year();x<=r.year();x++)for(const f of Be(x))f.date>=o&&f.date<=y&&u.push(f);return u},_e=(a,r)=>{const o=new Set(le(a,r).map(f=>f.date));let y=0,u=a.startOf("day");const x=r.startOf("day");for(;!u.isAfter(x);)!re(u)&&!o.has(u.format(O))&&y++,u=u.add(1,"day");return y};p.extend(Ae);const{RangePicker:Le}=ne,K=Te.parkingReceipts,Z={fontSize:"12px",letterSpacing:"0.2px"},Q=a=>a.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"),Ge=a=>a===0||a===1?2:1,A=a=>a.workUnits??Ge(a.type),q=({label:a,value:r,sub:o})=>t.jsxs("div",{style:{flex:1,minWidth:130,background:"#FFFFFF",border:"1px solid #E9E9E7",borderRadius:6,padding:"12px 16px"},children:[t.jsx("div",{style:{fontSize:"11px",color:"#55534e",letterSpacing:"0.5px",textTransform:"uppercase",fontWeight:500,marginBottom:6},children:a}),t.jsx("div",{style:{fontSize:"24px",fontWeight:700,color:"#37352F",lineHeight:1},children:r}),o&&t.jsx("div",{style:{fontSize:"12px",color:"#787774",marginTop:5},children:o})]}),tt=()=>{const{getType:a,types:r}=We(),[o,y]=g.useState([]),[u,x]=g.useState([]),[f,M]=g.useState(!1),[C,D]=g.useState(!1),[h,w]=g.useState(null),[d,v]=g.useState(null),[$,de]=g.useState([p().subtract(13,"day"),p()]),[S,V]=g.useState(""),[J,T]=g.useState([]),[X,U]=g.useState(!1),ce=g.useMemo(()=>r.map(e=>({value:e.id,label:e.name})),[r]),pe=S.trim()?J:o;g.useEffect(()=>{I.get(P.properties,{params:{includeInactive:!0}}).then(e=>x(e.data)).catch(e=>R(e,"Failed to fetch properties"))},[]),g.useEffect(()=>{const e=S.trim();if(!e){T([]),U(!1);return}const s=new AbortController,n=setTimeout(async()=>{U(!0);try{const i=await I.get(P.inspectionRecords,{params:{address:e},signal:s.signal});s.signal.aborted||T(i.data)}catch(i){s.signal.aborted||R(i,"Failed to search")}finally{s.signal.aborted||U(!1)}},400);return()=>{clearTimeout(n),s.abort()}},[S]);const H=g.useCallback(async()=>{M(!0);try{const[e,s]=$,n=await I.get(P.inspectionRecords,{params:{startDate:e.startOf("day").toISOString(),endDate:s.endOf("day").toISOString()}});y(n.data)}catch(e){R(e,"Failed to fetch history")}finally{M(!1)}},[$]);g.useEffect(()=>{H()},[H]);const m=g.useMemo(()=>{const[e,s]=$,n=_e(e,s),i=le(e,s),l=o.reduce((b,F)=>b+A(F),0),j=o.reduce((b,F)=>b+(F.parkingFee??0),0);return{workdays:n,holidays:i,workUnits:l,totalParking:j}},[$,o]),he=g.useCallback(e=>{w(e.id),v({propertyId:e.propertyId,executionDate:p(e.executionDate),type:e.type,isCharged:e.isCharged,workUnits:A(e),parkingFee:e.parkingFee??null})},[]),Y=g.useCallback(()=>{w(null),v(null)},[]),ge=g.useCallback(async e=>{if(d){D(!0);try{await I.put(`${P.inspectionRecords}/${e.id}`,{propertyId:d.propertyId,executionDate:d.executionDate.toISOString(),type:d.type,isCharged:d.isCharged,workUnits:d.workUnits,parkingFee:d.parkingFee??null});const s=n=>n.id===e.id?{...n,propertyId:d.propertyId,propertyAddress:u.find(i=>i.id===d.propertyId)?.address??n.propertyAddress,executionDate:d.executionDate.toISOString(),type:d.type,isCharged:d.isCharged,workUnits:d.workUnits,parkingFee:d.parkingFee??void 0}:n;y(n=>n.map(s)),T(n=>n.map(s).filter(i=>(i.propertyAddress??"").toLowerCase().includes(S.trim().toLowerCase()))),W.success("Record updated"),Y()}catch(s){R(s,"Failed to update record")}finally{D(!1)}}},[d,Y,u,S]),ue=async e=>{try{await I.delete(`${P.inspectionRecords}/${e.id}`),y(s=>s.filter(n=>n.id!==e.id)),T(s=>s.filter(n=>n.id!==e.id)),h===e.id&&Y(),W.success("Record deleted")}catch(s){R(s,"Failed to delete record")}},ye=[{title:"Date",key:"date",width:170,render:(e,s)=>h===s.id?t.jsx(ne,{value:d.executionDate,onChange:i=>i&&v(l=>l&&{...l,executionDate:i}),showTime:!0,format:"YYYY-MM-DD HH:mm",size:"small",style:{width:155},onClick:i=>i.stopPropagation()}):t.jsx("span",{style:{color:"#2383E2",fontSize:"13px",fontWeight:500,letterSpacing:"0.2px"},children:p(s.executionDate).format("YYYY-MM-DD HH:mm")})},{title:"Address",key:"address",ellipsis:{showTitle:!1},render:(e,s)=>h===s.id?t.jsx(N,{showSearch:!0,optionFilterProp:"label",size:"small",style:{width:"100%"},value:d.propertyId,options:u.map(n=>({value:n.id,label:n.address})),onChange:n=>v(i=>i&&{...i,propertyId:n}),onClick:n=>n.stopPropagation()}):t.jsx(L,{title:s.propertyAddress,children:t.jsx("span",{style:{color:"#37352F",fontWeight:600,fontSize:"14px"},children:s.propertyAddress||"-"})})},{title:"Type",key:"type",width:130,render:(e,s)=>{if(h===s.id)return t.jsx(N,{value:d.type,onChange:l=>v(j=>j&&{...j,type:l}),options:ce,size:"small",style:{width:110},onClick:l=>l.stopPropagation()});const i=a(s.type);return i?t.jsx(G,{color:i.color,style:Z,children:i.name}):t.jsx("span",{style:{color:"#E03E3E",fontSize:"12px"},children:String(s.type)})}},{title:"Charged",key:"charge",width:110,render:(e,s)=>h===s.id?t.jsx(N,{value:d.isCharged,onChange:i=>v(l=>l&&{...l,isCharged:i}),options:[{value:!0,label:"Charged"},{value:!1,label:"Free"}],size:"small",style:{width:90},onClick:i=>i.stopPropagation()}):t.jsx(G,{color:s.isCharged?"gold":"green",style:Z,children:s.isCharged?"Charged":"Free"})},{title:"Units",key:"workUnits",width:95,render:(e,s)=>h===s.id?t.jsx(N,{value:d.workUnits,onChange:i=>v(l=>l&&{...l,workUnits:i}),options:[{value:1,label:"1x"},{value:2,label:"2x"}],size:"small",style:{width:70},onClick:i=>i.stopPropagation()}):t.jsxs(G,{color:A(s)===2?"blue":"default",style:Z,children:[A(s),"x"]})},{title:"Parking",key:"parking",width:110,render:(e,s)=>h===s.id?t.jsx(ze,{value:d.parkingFee,onChange:i=>v(l=>l&&{...l,parkingFee:i}),min:0,precision:2,prefix:"$",placeholder:"0.00",size:"small",style:{width:90},onClick:i=>i.stopPropagation()}):s.parkingFee!=null&&s.parkingFee>0?t.jsxs("span",{style:{color:"#37352F",fontSize:"13px",fontWeight:500},children:["$",s.parkingFee.toFixed(2)]}):t.jsx("span",{style:{color:"#ACABA9",fontSize:"13px"},children:"—"})},{title:"",key:"actions",width:100,render:(e,s)=>h===s.id?t.jsxs(_,{size:4,onClick:i=>i.stopPropagation(),children:[t.jsx(E,{size:"small",type:"primary",icon:t.jsx(Me,{}),loading:C,onClick:()=>ge(s),"aria-label":"Save record"}),t.jsx(E,{size:"small",icon:t.jsx(Ee,{}),onClick:Y,"aria-label":"Cancel edit"})]}):t.jsxs(_,{size:4,onClick:i=>i.stopPropagation(),onDoubleClick:i=>i.stopPropagation(),children:[t.jsx(L,{title:"Copy",children:t.jsx(E,{size:"small",icon:t.jsx(Ie,{}),"aria-label":"Copy record",onClick:i=>{i.stopPropagation();const l=`${p(s.executionDate).format("DMMMYYYY")}:${s.propertyAddress??""}`;navigator.clipboard.writeText(l),W.success("Copied")}})}),t.jsx(Pe,{title:"Delete this record?",description:"This cannot be undone.",onConfirm:()=>ue(s),okText:"Delete",cancelText:"Cancel",okButtonProps:{danger:!0},children:t.jsx(E,{size:"small",danger:!0,icon:t.jsx(Re,{}),"aria-label":"Delete record"})})]})}],fe=()=>{const[e,s]=$,n=`${e.format("D MMM YYYY")} – ${s.format("D MMM YYYY")}`,i=p().format("D MMM YYYY, HH:mm"),l=c=>{const k=r.find(ke=>ke.id===c);return k?k.name:String(c)},j={};let b=0;for(const c of o){const k=l(c.type);j[k]=(j[k]??0)+1,c.parkingFee&&(b+=c.parkingFee)}const{workdays:F,holidays:ee,workUnits:te}=m,xe=ee.length>0?`Mon–Fri, excl. ${ee.map(c=>`${c.name} (${p(c.date).format("D MMM")})`).join(", ")}`:"Mon–Fri, no NZ public holidays",me=o.slice().sort((c,k)=>p(c.executionDate).valueOf()-p(k.executionDate).valueOf()).map((c,k)=>`
        <tr>
          <td class="num">${k+1}</td>
          <td class="mono">${p(c.executionDate).format("DD MMM YYYY")}</td>
          <td class="mono dim">${p(c.executionDate).format("HH:mm")}</td>
          <td>${Q(c.propertyAddress??"-")}</td>
          <td class="center">${Q(l(c.type))}</td>
          <td class="center">${c.isCharged?"Charged":"Free"}</td>
          <td class="center">${A(c)}x</td>
          <td class="center">${c.parkingFee!=null&&c.parkingFee>0?"$"+c.parkingFee.toFixed(2):"—"}</td>
        </tr>`).join(""),be=`<!DOCTYPE html>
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
  <div class="meta">Period: ${n} &nbsp;&nbsp; Generated: ${i}</div>

  ${b>0?`<div class="receipts">Parking receipts (Google Drive): <a href="${K}">${K}</a></div>`:""}

  <div class="summary-grid">
    <div class="stat-box">
      <div class="stat-label">Inspections</div>
      <div class="stat-value">${o.length}</div>
      <div class="stat-sub">Work units: ${te} · ${Object.entries(j).map(([c,k])=>`${Q(c)}: ${k}`).join(" · ")}</div>
    </div>
    <div class="stat-box">
      <div class="stat-label">Work Days</div>
      <div class="stat-value">${F} ${F===1?"day":"days"}</div>
      <div class="stat-sub">${xe}</div>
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
      ${me||'<tr><td colspan="8" style="text-align:center;color:#aaa;padding:16px">No records</td></tr>'}
    </tbody>
  </table>


  <div class="footer">Work Report &nbsp;|&nbsp; ${n} &nbsp;|&nbsp; Inspections: ${o.length} &nbsp;|&nbsp; Work units: ${te} &nbsp;|&nbsp; Work days: ${F}${b>0?` &nbsp;|&nbsp; Parking: $${b.toFixed(2)}`:""}</div>
  <script>window.onload = () => { window.print(); }<\/script>
</body>
</html>`,B=window.open("","_blank","width=900,height=700");if(!B){W.error("The browser blocked the report window — allow pop-ups for this site and try again");return}B.document.write(be),B.document.close()};return t.jsxs("div",{children:[t.jsxs("div",{className:"page-toolbar",style:{marginBottom:12},children:[t.jsx(Ye,{children:"History"}),t.jsxs(_,{className:"page-toolbar-actions",size:4,wrap:!0,children:[t.jsx(Le,{value:$,onChange:e=>{e?.[0]&&e[1]&&de([e[0],e[1]])},allowClear:!1,size:"small",presets:[{label:"This week",value:[p().isoWeekday(1).startOf("day"),p().isoWeekday(7).endOf("day")]},{label:"This + last week",value:[p().subtract(1,"week").isoWeekday(1).startOf("day"),p().isoWeekday(7).endOf("day")]},{label:"Prev two weeks",value:[p().subtract(2,"week").isoWeekday(1).startOf("day"),p().subtract(1,"week").isoWeekday(7).endOf("day")]}]}),t.jsx(E,{icon:t.jsx(we,{}),size:"small",onClick:H,loading:f,children:"Refresh"}),t.jsx(E,{icon:t.jsx(ve,{}),size:"small",type:"primary",onClick:fe,disabled:o.length===0,children:"Export PDF"})]})]}),t.jsxs("div",{style:{display:"flex",gap:10,marginBottom:16,flexWrap:"wrap"},children:[t.jsx(q,{label:"Inspections",value:o.length,sub:`Work units: ${m.workUnits}${r.map(e=>{const s=o.filter(n=>n.type===e.id).length;return s>0?` · ${e.name}: ${s}`:null}).filter(Boolean).join("")||""}`}),t.jsx(q,{label:"Work Days",value:`${m.workdays} ${m.workdays===1?"day":"days"}`,sub:m.holidays.length>0?t.jsx(L,{title:m.holidays.map(e=>t.jsxs("div",{children:[p(e.date).format("ddd D MMM")," – ",e.name]},e.date)),children:t.jsxs("span",{children:["Mon–Fri, excl. ",m.holidays.length," NZ public ",m.holidays.length===1?"holiday":"holidays"]})}):"Mon–Fri, no NZ public holidays"}),t.jsx(q,{label:"Parking Fees",value:m.totalParking>0?`$${m.totalParking.toFixed(2)}`:"—",sub:m.totalParking>0?t.jsx("a",{href:K,target:"_blank",rel:"noreferrer",style:{color:"#2383E2",fontSize:"12px"},children:"View receipts ↗"}):"No parking this period"})]}),t.jsxs("div",{className:"responsive-search",children:[t.jsx(je,{prefix:t.jsx($e,{style:{color:"#ACABA9",fontSize:14}}),suffix:S?t.jsx(Ce,{style:{color:"#ACABA9",fontSize:13,cursor:"pointer"},onClick:()=>V("")}):null,placeholder:"Search by address...",value:S,onChange:e=>V(e.target.value),allowClear:!1}),S&&t.jsx("span",{className:"responsive-search-meta",children:X?"Searching...":`${J.length} records found`})]}),t.jsx(Se,{spinning:f||X,children:t.jsx(De,{className:"responsive-table",size:"small",dataSource:pe,columns:ye,rowKey:"id",scroll:{x:840},onRow:e=>({onDoubleClick:()=>{h!==e.id&&he(e)},style:{cursor:"pointer",background:h===e.id?"rgba(35, 131, 226, 0.05)":void 0,borderLeft:h===e.id?"3px solid #2383E2":"3px solid transparent"}}),pagination:{pageSize:30,showSizeChanger:!0,showQuickJumper:!0,showTotal:e=>t.jsxs("span",{style:{color:"#787774",fontSize:"13px"},children:[e," records"]})},locale:{emptyText:t.jsx(Fe,{description:t.jsx("span",{style:{color:"#ACABA9",fontSize:"13px"},children:"No records"})})}})})]})};export{tt as default};
