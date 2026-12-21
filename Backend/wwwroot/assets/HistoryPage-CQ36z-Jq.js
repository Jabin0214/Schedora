import{a as I,j as t}from"./index-Z_yv-sWN.js";import{m as p,r as u,z as H,o as B,H as ie,B as E,p as be,ae as ve,Q as _,I as we,t as je,u as $e,S as Ce,v as Se,E as De,s as W,T as L,N as Fe,U as ze,V as Me,h as Ee,P as Ie,y as Pe}from"./antd-CXXZBD9g.js";import{i as Re}from"./isoWeek-DTDF85y8.js";import{A as P,E as Ae}from"./api-NnPq0-qX.js";import{h as R}from"./errorHandler-DD7oykq0.js";import{I as Ye}from"./shared-BFFIbrHQ.js";import{u as Te}from"./useInspectionTypes-DRIDhFLQ.js";import"./react-BiPfMwqO.js";const We={2022:"06-24",2023:"07-14",2024:"06-28",2025:"06-20",2026:"07-10",2027:"06-25",2028:"07-14",2029:"07-06",2030:"06-21",2031:"07-11",2032:"07-02",2033:"06-24",2034:"07-07",2035:"06-29",2036:"07-18",2037:"07-10",2038:"06-25",2039:"07-15",2040:"07-06",2041:"07-19",2042:"07-11",2043:"07-03",2044:"06-24",2045:"07-07",2046:"06-29",2047:"07-19",2048:"07-03",2049:"06-25",2050:"07-15",2051:"06-30",2052:"06-21"},Ne=[{date:"2022-09-26",name:"Queen Elizabeth II Memorial Day"}],N="YYYY-MM-DD",ne=s=>s.day()===0||s.day()===6,z=(s,r,o)=>p(new Date(s,r-1,o)),te=s=>s.day()===6?s.add(2,"day"):s.day()===0?s.add(1,"day"):s,se=s=>{const r=[];let o=s;for(;r.length<2;)ne(o)||r.push(o),o=o.add(1,"day");return[r[0],r[1]]},ae=(s,r,o)=>{const y=z(s,r,1),g=(8-y.day())%7;return y.add(g+(o-1)*7,"day")},Oe=s=>{let r=(1-s.day()+7)%7;return r>3&&(r-=7),s.add(r,"day")},Ue=s=>{const r=s%19,o=Math.floor(s/100),y=s%100,g=Math.floor(o/4),f=o%4,x=Math.floor((o+8)/25),M=Math.floor((o-x+1)/3),$=(19*r+o-g-M+15)%30,D=Math.floor(y/4),h=y%4,v=(32+2*f+2*D-$-h)%7,d=Math.floor((r+11*$+22*v)/451),w=Math.floor(($+v-7*d+114)/31),C=($+v-7*d+114)%31+1;return z(s,w,C)},oe=new Map,He=s=>{const r=oe.get(s);if(r)return r;const o=[],[y,g]=se(z(s,1,1));o.push([y,"New Year's Day"],[g,"Day after New Year's Day"]),o.push([Oe(z(s,1,29)),"Auckland Anniversary Day"]),o.push([te(z(s,2,6)),"Waitangi Day"]);const f=Ue(s);o.push([f.subtract(2,"day"),"Good Friday"],[f.add(1,"day"),"Easter Monday"]),o.push([te(z(s,4,25)),"ANZAC Day"]),o.push([ae(s,6,1),"King's Birthday"]);const x=We[s];x&&o.push([p(`${s}-${x}`),"Matariki"]),o.push([ae(s,10,4),"Labour Day"]);const[M,$]=se(z(s,12,25));o.push([M,"Christmas Day"],[$,"Boxing Day"]);const D=o.map(([h,v])=>({date:h.format(N),name:v})).concat(Ne.filter(h=>h.date.startsWith(`${s}-`))).sort((h,v)=>h.date.localeCompare(v.date));return oe.set(s,D),D},re=(s,r)=>{const o=s.format(N),y=r.format(N),g=[];for(let f=s.year();f<=r.year();f++)for(const x of He(f))x.date>=o&&x.date<=y&&g.push(x);return g},Be=(s,r)=>{const o=new Set(re(s,r).map(x=>x.date));let y=0,g=s.startOf("day");const f=r.startOf("day");for(;!g.isAfter(f);)!ne(g)&&!o.has(g.format(N))&&y++,g=g.add(1,"day");return y};p.extend(Re);const{RangePicker:_e}=ie,G=Ae.parkingReceipts,K={fontSize:"12px",letterSpacing:"0.2px"},Le=s=>s===0||s===1?2:1,A=s=>s.workUnits??Le(s.type),Z=({label:s,value:r,sub:o})=>t.jsxs("div",{style:{flex:1,minWidth:130,background:"#FFFFFF",border:"1px solid #E9E9E7",borderRadius:6,padding:"12px 16px"},children:[t.jsx("div",{style:{fontSize:"11px",color:"#55534e",letterSpacing:"0.5px",textTransform:"uppercase",fontWeight:500,marginBottom:6},children:s}),t.jsx("div",{style:{fontSize:"24px",fontWeight:700,color:"#37352F",lineHeight:1},children:r}),o&&t.jsx("div",{style:{fontSize:"12px",color:"#787774",marginTop:5},children:o})]}),et=()=>{const{getType:s,types:r}=Te(),[o,y]=u.useState([]),[g,f]=u.useState([]),[x,M]=u.useState(!1),[$,D]=u.useState(!1),[h,v]=u.useState(null),[d,w]=u.useState(null),[C,le]=u.useState([p().subtract(13,"day"),p()]),[S,Q]=u.useState(""),[V,Y]=u.useState([]),[q,J]=u.useState(!1),de=u.useMemo(()=>r.map(e=>({value:e.id,label:e.name})),[r]),ce=S.trim()?V:o;u.useEffect(()=>{I.get(P.properties,{params:{includeInactive:!0}}).then(e=>f(e.data)).catch(e=>R(e,"Failed to fetch properties"))},[]),u.useEffect(()=>{const e=S.trim();if(!e){Y([]);return}const a=setTimeout(async()=>{J(!0);try{const n=await I.get(P.inspectionRecords,{params:{address:e}});Y(n.data)}catch(n){R(n,"Failed to search")}finally{J(!1)}},400);return()=>clearTimeout(a)},[S]);const O=u.useCallback(async()=>{M(!0);try{const[e,a]=C,n=await I.get(P.inspectionRecords,{params:{startDate:e.startOf("day").toISOString(),endDate:a.endOf("day").toISOString()}});y(n.data)}catch(e){R(e,"Failed to fetch history")}finally{M(!1)}},[C]);u.useEffect(()=>{O()},[O]);const m=u.useMemo(()=>{const[e,a]=C,n=Be(e,a),i=re(e,a),l=o.reduce((k,F)=>k+A(F),0),j=o.reduce((k,F)=>k+(F.parkingFee??0),0);return{workdays:n,holidays:i,workUnits:l,totalParking:j}},[C,o]),pe=u.useCallback(e=>{v(e.id),w({propertyId:e.propertyId,executionDate:p(e.executionDate),type:e.type,isCharged:e.isCharged,workUnits:A(e),parkingFee:e.parkingFee??null})},[]),T=u.useCallback(()=>{v(null),w(null)},[]),he=u.useCallback(async e=>{if(d){D(!0);try{await I.put(`${P.inspectionRecords}/${e.id}`,{propertyId:d.propertyId,executionDate:d.executionDate.toISOString(),type:d.type,isCharged:d.isCharged,workUnits:d.workUnits,parkingFee:d.parkingFee??null});const a=n=>n.id===e.id?{...n,propertyId:d.propertyId,propertyAddress:g.find(i=>i.id===d.propertyId)?.address??n.propertyAddress,executionDate:d.executionDate.toISOString(),type:d.type,isCharged:d.isCharged,workUnits:d.workUnits,parkingFee:d.parkingFee??void 0}:n;y(n=>n.map(a)),Y(n=>n.map(a).filter(i=>(i.propertyAddress??"").toLowerCase().includes(S.trim().toLowerCase()))),H.success("Record updated"),T()}catch(a){R(a,"Failed to update record")}finally{D(!1)}}},[d,T,g,S]),ue=async e=>{try{await I.delete(`${P.inspectionRecords}/${e.id}`),y(a=>a.filter(n=>n.id!==e.id)),Y(a=>a.filter(n=>n.id!==e.id)),h===e.id&&T(),H.success("Record deleted")}catch(a){R(a,"Failed to delete record")}},ge=[{title:"Date",key:"date",width:170,render:(e,a)=>h===a.id?t.jsx(ie,{value:d.executionDate,onChange:i=>i&&w(l=>l&&{...l,executionDate:i}),showTime:!0,format:"YYYY-MM-DD HH:mm",size:"small",style:{width:155},onClick:i=>i.stopPropagation()}):t.jsx("span",{style:{color:"#2383E2",fontSize:"13px",fontWeight:500,letterSpacing:"0.2px"},children:p(a.executionDate).format("YYYY-MM-DD HH:mm")})},{title:"Address",key:"address",ellipsis:{showTitle:!1},render:(e,a)=>h===a.id?t.jsx(W,{showSearch:!0,optionFilterProp:"label",size:"small",style:{width:"100%"},value:d.propertyId,options:g.map(n=>({value:n.id,label:n.address})),onChange:n=>w(i=>i&&{...i,propertyId:n}),onClick:n=>n.stopPropagation()}):t.jsx(_,{title:a.propertyAddress,children:t.jsx("span",{style:{color:"#37352F",fontWeight:600,fontSize:"14px"},children:a.propertyAddress||"-"})})},{title:"Type",key:"type",width:130,render:(e,a)=>{if(h===a.id)return t.jsx(W,{value:d.type,onChange:l=>w(j=>j&&{...j,type:l}),options:de,size:"small",style:{width:110},onClick:l=>l.stopPropagation()});const i=s(a.type);return i?t.jsx(L,{color:i.color,style:K,children:i.name}):t.jsx("span",{style:{color:"#E03E3E",fontSize:"12px"},children:String(a.type)})}},{title:"Charged",key:"charge",width:110,render:(e,a)=>h===a.id?t.jsx(W,{value:d.isCharged,onChange:i=>w(l=>l&&{...l,isCharged:i}),options:[{value:!0,label:"Charged"},{value:!1,label:"Free"}],size:"small",style:{width:90},onClick:i=>i.stopPropagation()}):t.jsx(L,{color:a.isCharged?"gold":"green",style:K,children:a.isCharged?"Charged":"Free"})},{title:"Units",key:"workUnits",width:95,render:(e,a)=>h===a.id?t.jsx(W,{value:d.workUnits,onChange:i=>w(l=>l&&{...l,workUnits:i}),options:[{value:1,label:"1x"},{value:2,label:"2x"}],size:"small",style:{width:70},onClick:i=>i.stopPropagation()}):t.jsxs(L,{color:A(a)===2?"blue":"default",style:K,children:[A(a),"x"]})},{title:"Parking",key:"parking",width:110,render:(e,a)=>h===a.id?t.jsx(Fe,{value:d.parkingFee,onChange:i=>w(l=>l&&{...l,parkingFee:i}),min:0,precision:2,prefix:"$",placeholder:"0.00",size:"small",style:{width:90},onClick:i=>i.stopPropagation()}):a.parkingFee!=null&&a.parkingFee>0?t.jsxs("span",{style:{color:"#37352F",fontSize:"13px",fontWeight:500},children:["$",a.parkingFee.toFixed(2)]}):t.jsx("span",{style:{color:"#ACABA9",fontSize:"13px"},children:"—"})},{title:"",key:"actions",width:100,render:(e,a)=>h===a.id?t.jsxs(B,{size:4,onClick:i=>i.stopPropagation(),children:[t.jsx(E,{size:"small",type:"primary",icon:t.jsx(ze,{}),loading:$,onClick:()=>he(a),"aria-label":"Save record"}),t.jsx(E,{size:"small",icon:t.jsx(Me,{}),onClick:T,"aria-label":"Cancel edit"})]}):t.jsxs(B,{size:4,onClick:i=>i.stopPropagation(),onDoubleClick:i=>i.stopPropagation(),children:[t.jsx(_,{title:"Copy",children:t.jsx(E,{size:"small",icon:t.jsx(Ee,{}),"aria-label":"Copy record",onClick:i=>{i.stopPropagation();const l=`${p(a.executionDate).format("DMMMYYYY")}:${a.propertyAddress??""}`;navigator.clipboard.writeText(l),H.success("Copied")}})}),t.jsx(Ie,{title:"Delete this record?",description:"This cannot be undone.",onConfirm:()=>ue(a),okText:"Delete",cancelText:"Cancel",okButtonProps:{danger:!0},children:t.jsx(E,{size:"small",danger:!0,icon:t.jsx(Pe,{}),"aria-label":"Delete record"})})]})}],ye=()=>{const[e,a]=C,n=`${e.format("D MMM YYYY")} – ${a.format("D MMM YYYY")}`,i=p().format("D MMM YYYY, HH:mm"),l=c=>{const b=r.find(ke=>ke.id===c);return b?b.name:String(c)},j={};let k=0;for(const c of o){const b=l(c.type);j[b]=(j[b]??0)+1,c.parkingFee&&(k+=c.parkingFee)}const{workdays:F,holidays:X,workUnits:ee}=m,xe=X.length>0?`Mon–Fri, excl. ${X.map(c=>`${c.name} (${p(c.date).format("D MMM")})`).join(", ")}`:"Mon–Fri, no NZ public holidays",fe=o.slice().sort((c,b)=>p(c.executionDate).valueOf()-p(b.executionDate).valueOf()).map((c,b)=>`
        <tr>
          <td class="num">${b+1}</td>
          <td class="mono">${p(c.executionDate).format("DD MMM YYYY")}</td>
          <td class="mono dim">${p(c.executionDate).format("HH:mm")}</td>
          <td>${c.propertyAddress??"-"}</td>
          <td class="center">${l(c.type)}</td>
          <td class="center">${c.isCharged?"Charged":"Free"}</td>
          <td class="center">${A(c)}x</td>
          <td class="center">${c.parkingFee!=null&&c.parkingFee>0?"$"+c.parkingFee.toFixed(2):"—"}</td>
        </tr>`).join(""),me=`<!DOCTYPE html>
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

  ${k>0?`<div class="receipts">Parking receipts (Google Drive): <a href="${G}">${G}</a></div>`:""}

  <div class="summary-grid">
    <div class="stat-box">
      <div class="stat-label">Inspections</div>
      <div class="stat-value">${o.length}</div>
      <div class="stat-sub">Work units: ${ee} · ${Object.entries(j).map(([c,b])=>`${c}: ${b}`).join(" · ")}</div>
    </div>
    <div class="stat-box">
      <div class="stat-label">Work Days</div>
      <div class="stat-value">${F} ${F===1?"day":"days"}</div>
      <div class="stat-sub">${xe}</div>
    </div>
    <div class="stat-box">
      <div class="stat-label">Parking Fees</div>
      <div class="stat-value">${k>0?"$"+k.toFixed(2):"—"}</div>
      <div class="stat-sub">${k>0?"Receipts in Google Drive":"No parking charges"}</div>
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
      ${fe||'<tr><td colspan="8" style="text-align:center;color:#aaa;padding:16px">No records</td></tr>'}
    </tbody>
  </table>


  <div class="footer">Work Report &nbsp;|&nbsp; ${n} &nbsp;|&nbsp; Inspections: ${o.length} &nbsp;|&nbsp; Work units: ${ee} &nbsp;|&nbsp; Work days: ${F}${k>0?` &nbsp;|&nbsp; Parking: $${k.toFixed(2)}`:""}</div>
  <script>window.onload = () => { window.print(); }<\/script>
</body>
</html>`,U=window.open("","_blank","width=900,height=700");U&&(U.document.write(me),U.document.close())};return t.jsxs("div",{children:[t.jsxs("div",{className:"page-toolbar",style:{marginBottom:12},children:[t.jsx(Ye,{children:"History"}),t.jsxs(B,{className:"page-toolbar-actions",size:4,wrap:!0,children:[t.jsx(_e,{value:C,onChange:e=>{e?.[0]&&e[1]&&le([e[0],e[1]])},allowClear:!1,size:"small",presets:[{label:"This week",value:[p().isoWeekday(1).startOf("day"),p().isoWeekday(7).endOf("day")]},{label:"This + last week",value:[p().subtract(1,"week").isoWeekday(1).startOf("day"),p().isoWeekday(7).endOf("day")]},{label:"Prev two weeks",value:[p().subtract(2,"week").isoWeekday(1).startOf("day"),p().subtract(1,"week").isoWeekday(7).endOf("day")]}]}),t.jsx(E,{icon:t.jsx(be,{}),size:"small",onClick:O,loading:x,children:"Refresh"}),t.jsx(E,{icon:t.jsx(ve,{}),size:"small",type:"primary",onClick:ye,disabled:o.length===0,children:"Export PDF"})]})]}),t.jsxs("div",{style:{display:"flex",gap:10,marginBottom:16,flexWrap:"wrap"},children:[t.jsx(Z,{label:"Inspections",value:o.length,sub:`Work units: ${m.workUnits}${r.map(e=>{const a=o.filter(n=>n.type===e.id).length;return a>0?` · ${e.name}: ${a}`:null}).filter(Boolean).join("")||""}`}),t.jsx(Z,{label:"Work Days",value:`${m.workdays} ${m.workdays===1?"day":"days"}`,sub:m.holidays.length>0?t.jsx(_,{title:m.holidays.map(e=>t.jsxs("div",{children:[p(e.date).format("ddd D MMM")," – ",e.name]},e.date)),children:t.jsxs("span",{children:["Mon–Fri, excl. ",m.holidays.length," NZ public ",m.holidays.length===1?"holiday":"holidays"]})}):"Mon–Fri, no NZ public holidays"}),t.jsx(Z,{label:"Parking Fees",value:m.totalParking>0?`$${m.totalParking.toFixed(2)}`:"—",sub:m.totalParking>0?t.jsx("a",{href:G,target:"_blank",rel:"noreferrer",style:{color:"#2383E2",fontSize:"12px"},children:"View receipts ↗"}):"No parking this period"})]}),t.jsxs("div",{className:"responsive-search",children:[t.jsx(we,{prefix:t.jsx($e,{style:{color:"#ACABA9",fontSize:14}}),suffix:S?t.jsx(je,{style:{color:"#ACABA9",fontSize:13,cursor:"pointer"},onClick:()=>Q("")}):null,placeholder:"Search by address...",value:S,onChange:e=>Q(e.target.value),allowClear:!1}),S&&t.jsx("span",{className:"responsive-search-meta",children:q?"Searching...":`${V.length} records found`})]}),t.jsx(Ce,{spinning:x||q,children:t.jsx(Se,{className:"responsive-table",size:"small",dataSource:ce,columns:ge,rowKey:"id",scroll:{x:840},onRow:e=>({onDoubleClick:()=>{h!==e.id&&pe(e)},style:{cursor:"pointer",background:h===e.id?"rgba(35, 131, 226, 0.05)":void 0,borderLeft:h===e.id?"3px solid #2383E2":"3px solid transparent"}}),pagination:{pageSize:30,showSizeChanger:!0,showQuickJumper:!0,showTotal:e=>t.jsxs("span",{style:{color:"#787774",fontSize:"13px"},children:[e," records"]})},locale:{emptyText:t.jsx(De,{description:t.jsx("span",{style:{color:"#ACABA9",fontSize:"13px"},children:"No records"})})}})})]})};export{et as default};
