import{a as Y,j as t}from"./index-COybY7Ow.js";import{m as p,r as d,z as P,p as Z,H as he,B as S,q as Re,ai as Ee,Z as Q,I as Me,u as Ie,v as Pe,S as Ae,w as Te,E as Ye,h as le,d as Ne,t as B,T as J,Y as We,a6 as Oe,aj as Ue,P as He,y as Be}from"./antd-BKT7zVKe.js";import{i as Le}from"./isoWeek-MwsnOZLj.js";import{A as N,E as _e}from"./api--lvxVM2s.js";import{c as qe}from"./copyText-DofS8kPk.js";import{g as Ge}from"./inspectionRecordNotes-Cd_tFRpI.js";import{h as W}from"./errorHandler-DCNHJAbq.js";import{I as Ke}from"./shared-DY9_MYip.js";import{L as Ze}from"./LoadFailed-BQioiEij.js";import{u as Qe}from"./useInspectionTypes-C2olRZSs.js";import"./react-VK3DhFff.js";const Je={2022:"06-24",2023:"07-14",2024:"06-28",2025:"06-20",2026:"07-10",2027:"06-25",2028:"07-14",2029:"07-06",2030:"06-21",2031:"07-11",2032:"07-02",2033:"06-24",2034:"07-07",2035:"06-29",2036:"07-18",2037:"07-10",2038:"06-25",2039:"07-15",2040:"07-06",2041:"07-19",2042:"07-11",2043:"07-03",2044:"06-24",2045:"07-07",2046:"06-29",2047:"07-19",2048:"07-03",2049:"06-25",2050:"07-15",2051:"06-30",2052:"06-21"},Ve=[{date:"2022-09-26",name:"Queen Elizabeth II Memorial Day"}],L="YYYY-MM-DD",ge=a=>a.day()===0||a.day()===6,z=(a,r,o)=>p(new Date(a,r-1,o)),de=a=>a.day()===6?a.add(2,"day"):a.day()===0?a.add(1,"day"):a,ce=a=>{const r=[];let o=a;for(;r.length<2;)ge(o)||r.push(o),o=o.add(1,"day");return[r[0],r[1]]},pe=(a,r,o)=>{const h=z(a,r,1),u=(8-h.day())%7;return h.add(u+(o-1)*7,"day")},Xe=a=>{let r=(1-a.day()+7)%7;return r>3&&(r-=7),a.add(r,"day")},et=a=>{const r=a%19,o=Math.floor(a/100),h=a%100,u=Math.floor(o/4),x=o%4,g=Math.floor((o+8)/25),R=Math.floor((o-g+1)/3),j=(19*r+o-u-R+15)%30,$=Math.floor(h/4),m=h%4,v=(32+2*x+2*$-j-m)%7,D=Math.floor((r+11*j+22*v)/451),y=Math.floor((j+v-7*D+114)/31),U=(j+v-7*D+114)%31+1;return z(a,y,U)},ue=new Map,tt=a=>{const r=ue.get(a);if(r)return r;const o=[],[h,u]=ce(z(a,1,1));o.push([h,"New Year's Day"],[u,"Day after New Year's Day"]),o.push([Xe(z(a,1,29)),"Auckland Anniversary Day"]),o.push([de(z(a,2,6)),"Waitangi Day"]);const x=et(a);o.push([x.subtract(2,"day"),"Good Friday"],[x.add(1,"day"),"Easter Monday"]),o.push([de(z(a,4,25)),"ANZAC Day"]),o.push([pe(a,6,1),"King's Birthday"]);const g=Je[a];g&&o.push([p(`${a}-${g}`),"Matariki"]),o.push([pe(a,10,4),"Labour Day"]);const[R,j]=ce(z(a,12,25));o.push([R,"Christmas Day"],[j,"Boxing Day"]);const $=o.map(([m,v])=>({date:m.format(L),name:v})).concat(Ve.filter(m=>m.date.startsWith(`${a}-`))).sort((m,v)=>m.date.localeCompare(v.date));return ue.set(a,$),$},fe=(a,r)=>{const o=a.format(L),h=r.format(L),u=[];for(let x=a.year();x<=r.year();x++)for(const g of tt(x))g.date>=o&&g.date<=h&&u.push(g);return u},st=(a,r)=>{const o=new Set(fe(a,r).map(g=>g.date));let h=0,u=a.startOf("day");const x=r.startOf("day");for(;!u.isAfter(x);)!ge(u)&&!o.has(u.format(L))&&h++,u=u.add(1,"day");return h};p.extend(Le);const{RangePicker:at}=he,V=_e.parkingReceipts,X={fontSize:"12px",letterSpacing:"0.2px"},ee=a=>a.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"),ot=a=>a===0||a===1?2:1,O=a=>a.workUnits??ot(a.type),te=({label:a,value:r,sub:o})=>t.jsxs("div",{style:{flex:1,minWidth:130,background:"#FFFFFF",border:"1px solid #E9E9E7",borderRadius:6,padding:"12px 16px"},children:[t.jsx("div",{style:{fontSize:"11px",color:"#55534e",letterSpacing:"0.5px",textTransform:"uppercase",fontWeight:500,marginBottom:6},children:a}),t.jsx("div",{style:{fontSize:"24px",fontWeight:700,color:"#37352F",lineHeight:1},children:r}),o&&t.jsx("div",{style:{fontSize:"12px",color:"#787774",marginTop:5},children:o})]}),yt=()=>{const{getType:a,types:r}=Qe(),[o,h]=d.useState([]),[u,x]=d.useState([]),[g,R]=d.useState(!1),[j,$]=d.useState(!1),[m,v]=d.useState(!1),D=d.useRef(0),[y,U]=d.useState(null),[c,_]=d.useState(null),q=d.useRef(!1),[E,ye]=d.useState([p().subtract(13,"day"),p()]),[C,se]=d.useState(""),[ae,A]=d.useState([]),[oe,G]=d.useState(!1),[xe,ie]=d.useState(!1),me=d.useMemo(()=>r.map(e=>({value:e.id,label:e.name})),[r]),be=C.trim()?ae:o;d.useEffect(()=>{Y.get(N.properties,{params:{includeInactive:!0}}).then(e=>x(e.data)).catch(e=>W(e,"Failed to fetch properties"))},[]),d.useEffect(()=>{const e=C.trim();if(ie(!1),!e){A([]),G(!1);return}const s=new AbortController,n=setTimeout(async()=>{G(!0);try{const i=await Y.get(N.inspectionRecords,{params:{address:e},signal:s.signal});s.signal.aborted||A(i.data)}catch(i){if(s.signal.aborted)return;A([]),ie(!0),W(i,"Failed to search")}finally{s.signal.aborted||G(!1)}},400);return()=>{clearTimeout(n),s.abort()}},[C]);const M=d.useCallback(async()=>{const e=++D.current;R(!0);try{const[s,n]=E,i=await Y.get(N.inspectionRecords,{params:{startDate:s.startOf("day").toISOString(),endDate:n.endOf("day").toISOString()}});if(e!==D.current)return;h(i.data),$(!1)}catch(s){if(e!==D.current)return;h([]),$(!0),W(s,"Failed to fetch history")}finally{e===D.current&&R(!1)}},[E]);d.useEffect(()=>{M()},[M]);const b=d.useMemo(()=>{const[e,s]=E,n=st(e,s),i=fe(e,s),f=o.reduce((k,F)=>k+O(F),0),T=o.reduce((k,F)=>k+(F.parkingFee??0),0);return{workdays:n,holidays:i,workUnits:f,totalParking:T}},[E,o]),ke=d.useCallback(e=>{if(!m){if(q.current){P.info("Save or cancel the record you are editing first");return}U(e.id),_({propertyId:e.propertyId,executionDate:p(e.executionDate),type:e.type,isCharged:e.isCharged,workUnits:O(e),parkingFee:e.parkingFee??null})}},[m]),I=e=>{q.current=!0,_(s=>s&&{...s,...e})},H=d.useCallback(()=>{q.current=!1,U(null),_(null)},[]),we=d.useCallback(async e=>{if(c){v(!0);try{await Y.put(`${N.inspectionRecords}/${e.id}`,{propertyId:c.propertyId,executionDate:c.executionDate.toISOString(),type:c.type,isCharged:c.isCharged,workUnits:c.workUnits,parkingFee:c.parkingFee??null});const s=n=>n.id===e.id?{...n,propertyId:c.propertyId,propertyAddress:u.find(i=>i.id===c.propertyId)?.address??n.propertyAddress,executionDate:c.executionDate.toISOString(),type:c.type,isCharged:c.isCharged,workUnits:c.workUnits,parkingFee:c.parkingFee??void 0}:n;A(n=>n.map(s).filter(i=>(i.propertyAddress??"").toLowerCase().includes(C.trim().toLowerCase()))),P.success("Record updated"),H(),await M()}catch(s){W(s,"Failed to update record")}finally{v(!1)}}},[c,H,u,C,M]),ve=async e=>{try{await Y.delete(`${N.inspectionRecords}/${e.id}`),h(s=>s.filter(n=>n.id!==e.id)),A(s=>s.filter(n=>n.id!==e.id)),y===e.id&&H(),P.success("Record deleted")}catch(s){W(s,"Failed to delete record")}},je=async e=>{try{await navigator.clipboard.writeText(Ge(e.notes??"")),P.success("检查记录 已复制")}catch{P.error("复制失败")}},Ce=[{title:"Date",key:"date",width:170,render:(e,s)=>y===s.id?t.jsx(he,{value:c.executionDate,onChange:i=>i&&I({executionDate:i}),showTime:!0,format:"YYYY-MM-DD HH:mm",size:"small",style:{width:155},onClick:i=>i.stopPropagation()}):t.jsx("span",{style:{color:"#2383E2",fontSize:"13px",fontWeight:500,letterSpacing:"0.2px"},children:p(s.executionDate).format("YYYY-MM-DD HH:mm")})},{title:"Address",key:"address",ellipsis:{showTitle:!1},render:(e,s)=>y===s.id?t.jsx(B,{showSearch:!0,optionFilterProp:"label",size:"small",style:{width:"100%"},value:c.propertyId,options:u.map(n=>({value:n.id,label:n.address})),onChange:n=>I({propertyId:n}),onClick:n=>n.stopPropagation()}):t.jsx(Q,{title:s.propertyAddress,children:t.jsx("span",{style:{color:"#37352F",fontWeight:600,fontSize:"14px"},children:s.propertyAddress||"-"})})},{title:"Type",key:"type",width:130,render:(e,s)=>{if(y===s.id)return t.jsx(B,{value:c.type,onChange:f=>I({type:f}),options:me,size:"small",style:{width:110},onClick:f=>f.stopPropagation()});const i=a(s.type);return i?t.jsx(J,{color:i.color,style:X,children:i.name}):t.jsx("span",{style:{color:"#E03E3E",fontSize:"12px"},children:String(s.type)})}},{title:"Charged",key:"charge",width:110,render:(e,s)=>y===s.id?t.jsx(B,{value:c.isCharged,onChange:i=>I({isCharged:i}),options:[{value:!0,label:"Charged"},{value:!1,label:"Free"}],size:"small",style:{width:90},onClick:i=>i.stopPropagation()}):t.jsx(J,{color:s.isCharged?"gold":"green",style:X,children:s.isCharged?"Charged":"Free"})},{title:"Units",key:"workUnits",width:95,render:(e,s)=>y===s.id?t.jsx(B,{value:c.workUnits,onChange:i=>I({workUnits:i}),options:[{value:1,label:"1x"},{value:2,label:"2x"}],size:"small",style:{width:70},onClick:i=>i.stopPropagation()}):t.jsxs(J,{color:O(s)===2?"blue":"default",style:X,children:[O(s),"x"]})},{title:"Parking",key:"parking",width:110,render:(e,s)=>y===s.id?t.jsx(We,{value:c.parkingFee,onChange:i=>I({parkingFee:i}),min:0,precision:2,prefix:"$",placeholder:"0.00",size:"small",style:{width:90},onClick:i=>i.stopPropagation()}):s.parkingFee!=null&&s.parkingFee>0?t.jsxs("span",{style:{color:"#37352F",fontSize:"13px",fontWeight:500},children:["$",s.parkingFee.toFixed(2)]}):t.jsx("span",{style:{color:"#ACABA9",fontSize:"13px"},children:"—"})},{title:"",key:"actions",width:100,render:(e,s)=>y===s.id?t.jsxs(Z,{size:4,onClick:i=>i.stopPropagation(),children:[t.jsx(S,{size:"small",type:"primary",icon:t.jsx(Oe,{}),loading:m,onClick:()=>we(s),"aria-label":"Save record"}),t.jsx(S,{size:"small",icon:t.jsx(Ue,{}),onClick:H,"aria-label":"Cancel edit"})]}):t.jsxs(Z,{size:4,onClick:i=>i.stopPropagation(),onDoubleClick:i=>i.stopPropagation(),children:[t.jsx(Q,{title:"Copy",children:t.jsx(S,{size:"small",icon:t.jsx(le,{}),"aria-label":"Copy record",onClick:i=>{i.stopPropagation();const f=`${p(s.executionDate).format("DMMMYYYY")}:${s.propertyAddress??""}`;qe(f)}})}),t.jsx(He,{title:"Delete this record?",description:"This cannot be undone.",onConfirm:()=>ve(s),okText:"Delete",cancelText:"Cancel",okButtonProps:{danger:!0},children:t.jsx(S,{size:"small",danger:!0,icon:t.jsx(Be,{}),"aria-label":"Delete record"})})]})}],Se=()=>{const[e,s]=E,n=`${e.format("D MMM YYYY")} – ${s.format("D MMM YYYY")}`,i=p().format("D MMM YYYY, HH:mm"),f=l=>{const w=r.find(ze=>ze.id===l);return w?w.name:String(l)},T={};let k=0;for(const l of o){const w=f(l.type);T[w]=(T[w]??0)+1,l.parkingFee&&(k+=l.parkingFee)}const{workdays:F,holidays:ne,workUnits:re}=b,$e=ne.length>0?`Mon–Fri, excl. ${ne.map(l=>`${l.name} (${p(l.date).format("D MMM")})`).join(", ")}`:"Mon–Fri, no NZ public holidays",De=o.slice().sort((l,w)=>p(l.executionDate).valueOf()-p(w.executionDate).valueOf()).map((l,w)=>`
        <tr>
          <td class="num">${w+1}</td>
          <td class="mono">${p(l.executionDate).format("DD MMM YYYY")}</td>
          <td class="mono dim">${p(l.executionDate).format("HH:mm")}</td>
          <td>${ee(l.propertyAddress??"-")}</td>
          <td class="center">${ee(f(l.type))}</td>
          <td class="center">${l.isCharged?"Charged":"Free"}</td>
          <td class="center">${O(l)}x</td>
          <td class="center">${l.parkingFee!=null&&l.parkingFee>0?"$"+l.parkingFee.toFixed(2):"—"}</td>
        </tr>`).join(""),Fe=`<!DOCTYPE html>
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

  ${k>0?`<div class="receipts">Parking receipts (Google Drive): <a href="${V}">${V}</a></div>`:""}

  <div class="summary-grid">
    <div class="stat-box">
      <div class="stat-label">Inspections</div>
      <div class="stat-value">${o.length}</div>
      <div class="stat-sub">Work units: ${re} · ${Object.entries(T).map(([l,w])=>`${ee(l)}: ${w}`).join(" · ")}</div>
    </div>
    <div class="stat-box">
      <div class="stat-label">Work Days</div>
      <div class="stat-value">${F} ${F===1?"day":"days"}</div>
      <div class="stat-sub">${$e}</div>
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
      ${De||'<tr><td colspan="8" style="text-align:center;color:#aaa;padding:16px">No records</td></tr>'}
    </tbody>
  </table>


  <div class="footer">Work Report &nbsp;|&nbsp; ${n} &nbsp;|&nbsp; Inspections: ${o.length} &nbsp;|&nbsp; Work units: ${re} &nbsp;|&nbsp; Work days: ${F}${k>0?` &nbsp;|&nbsp; Parking: $${k.toFixed(2)}`:""}</div>
  <script>window.onload = () => { window.print(); }<\/script>
</body>
</html>`,K=window.open("","_blank","width=900,height=700");if(!K){P.error("The browser blocked the report window — allow pop-ups for this site and try again");return}K.document.write(Fe),K.document.close()};return t.jsxs("div",{children:[t.jsxs("div",{className:"page-toolbar",style:{marginBottom:12},children:[t.jsx(Ke,{children:"History"}),t.jsxs(Z,{className:"page-toolbar-actions",size:4,wrap:!0,children:[t.jsx(at,{value:E,onChange:e=>{e?.[0]&&e[1]&&ye([e[0],e[1]])},allowClear:!1,size:"small",presets:[{label:"This week",value:[p().isoWeekday(1).startOf("day"),p().isoWeekday(7).endOf("day")]},{label:"This + last week",value:[p().subtract(1,"week").isoWeekday(1).startOf("day"),p().isoWeekday(7).endOf("day")]},{label:"Prev two weeks",value:[p().subtract(2,"week").isoWeekday(1).startOf("day"),p().subtract(1,"week").isoWeekday(7).endOf("day")]}]}),t.jsx(S,{icon:t.jsx(Re,{}),size:"small",onClick:M,loading:g,children:"Refresh"}),t.jsx(S,{icon:t.jsx(Ee,{}),size:"small",type:"primary",onClick:Se,disabled:g||o.length===0,children:"Export PDF"})]})]}),j&&t.jsx(Ze,{what:"history",onRetry:M,loading:g}),t.jsxs("div",{style:{display:"flex",gap:10,marginBottom:16,flexWrap:"wrap"},children:[t.jsx(te,{label:"Inspections",value:o.length,sub:`Work units: ${b.workUnits}${r.map(e=>{const s=o.filter(n=>n.type===e.id).length;return s>0?` · ${e.name}: ${s}`:null}).filter(Boolean).join("")||""}`}),t.jsx(te,{label:"Work Days",value:`${b.workdays} ${b.workdays===1?"day":"days"}`,sub:b.holidays.length>0?t.jsx(Q,{title:b.holidays.map(e=>t.jsxs("div",{children:[p(e.date).format("ddd D MMM")," – ",e.name]},e.date)),children:t.jsxs("span",{children:["Mon–Fri, excl. ",b.holidays.length," NZ public ",b.holidays.length===1?"holiday":"holidays"]})}):"Mon–Fri, no NZ public holidays"}),t.jsx(te,{label:"Parking Fees",value:b.totalParking>0?`$${b.totalParking.toFixed(2)}`:"—",sub:b.totalParking>0?t.jsx("a",{href:V,target:"_blank",rel:"noreferrer",style:{color:"#2383E2",fontSize:"12px"},children:"View receipts ↗"}):"No parking this period"})]}),t.jsxs("div",{className:"responsive-search",children:[t.jsx(Me,{prefix:t.jsx(Pe,{style:{color:"#ACABA9",fontSize:14}}),suffix:C?t.jsx(Ie,{style:{color:"#ACABA9",fontSize:13,cursor:"pointer"},onClick:()=>se("")}):null,placeholder:"Search by address...",value:C,onChange:e=>se(e.target.value),allowClear:!1}),C&&t.jsx("span",{className:"responsive-search-meta",children:oe?"Searching...":xe?"Search failed":`${ae.length} records found`})]}),t.jsx(Ae,{spinning:g||oe,children:t.jsx(Te,{className:"responsive-table",size:"small",dataSource:be,columns:Ce,rowKey:"id",scroll:{x:890},expandable:{rowExpandable:e=>!!e.notes,columnWidth:50,expandIcon:({expanded:e,expandable:s,onExpand:n,record:i})=>s?t.jsx(S,{size:"small",type:"text",icon:t.jsx(Ne,{style:{color:e?"#2383E2":"#787774"}}),"aria-label":e?"Hide inspection notes":"Show inspection notes","aria-expanded":e,onClick:f=>n(i,f),onDoubleClick:f=>f.stopPropagation()}):null,expandedRowRender:e=>t.jsxs("div",{className:"history-notes",children:[t.jsx("div",{className:"record-notes",children:e.notes}),t.jsx(S,{size:"small",icon:t.jsx(le,{}),onClick:()=>je(e),children:"复制检查记录"})]})},onRow:e=>({onDoubleClick:()=>{y!==e.id&&ke(e)},style:{cursor:"pointer",background:y===e.id?"rgba(35, 131, 226, 0.05)":void 0,borderLeft:y===e.id?"3px solid #2383E2":"3px solid transparent"}}),pagination:{pageSize:30,showSizeChanger:!0,showQuickJumper:!0,showTotal:e=>t.jsxs("span",{style:{color:"#787774",fontSize:"13px"},children:[e," records"]})},locale:{emptyText:t.jsx(Ye,{description:t.jsx("span",{style:{color:"#ACABA9",fontSize:"13px"},children:"No records"})})}})})]})};export{yt as default};
