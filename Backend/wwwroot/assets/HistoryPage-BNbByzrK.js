import{a as A,j as t}from"./index-BnP7fuCb.js";import{m as h,r as p,z as T,p as G,H as ce,B as D,q as Se,ai as De,Z as K,I as Fe,u as ze,v as Me,S as Ee,w as Re,E as Ie,h as ie,d as Pe,t as B,T as Z,Y as Ae,a6 as Te,aj as Ye,P as Ne,y as We}from"./antd-BKT7zVKe.js";import{i as Oe}from"./isoWeek-MwsnOZLj.js";import{A as Y,E as Ue}from"./api--lvxVM2s.js";import{c as He}from"./copyText-DofS8kPk.js";import{g as Be}from"./inspectionRecordNotes-Cd_tFRpI.js";import{h as N}from"./errorHandler-BlDuhIF-.js";import{I as Le}from"./shared-at_1BvBq.js";import{L as _e}from"./LoadFailed-rzotwQx5.js";import{u as qe}from"./useInspectionTypes-D_xXthmj.js";import"./react-VK3DhFff.js";const Ge={2022:"06-24",2023:"07-14",2024:"06-28",2025:"06-20",2026:"07-10",2027:"06-25",2028:"07-14",2029:"07-06",2030:"06-21",2031:"07-11",2032:"07-02",2033:"06-24",2034:"07-07",2035:"06-29",2036:"07-18",2037:"07-10",2038:"06-25",2039:"07-15",2040:"07-06",2041:"07-19",2042:"07-11",2043:"07-03",2044:"06-24",2045:"07-07",2046:"06-29",2047:"07-19",2048:"07-03",2049:"06-25",2050:"07-15",2051:"06-30",2052:"06-21"},Ke=[{date:"2022-09-26",name:"Queen Elizabeth II Memorial Day"}],L="YYYY-MM-DD",pe=a=>a.day()===0||a.day()===6,E=(a,r,i)=>h(new Date(a,r-1,i)),ne=a=>a.day()===6?a.add(2,"day"):a.day()===0?a.add(1,"day"):a,re=a=>{const r=[];let i=a;for(;r.length<2;)pe(i)||r.push(i),i=i.add(1,"day");return[r[0],r[1]]},le=(a,r,i)=>{const g=E(a,r,1),u=(8-g.day())%7;return g.add(u+(i-1)*7,"day")},Ze=a=>{let r=(1-a.day()+7)%7;return r>3&&(r-=7),a.add(r,"day")},Qe=a=>{const r=a%19,i=Math.floor(a/100),g=a%100,u=Math.floor(i/4),x=i%4,f=Math.floor((i+8)/25),R=Math.floor((i-f+1)/3),C=(19*r+i-u-R+15)%30,F=Math.floor(g/4),v=g%4,w=(32+2*x+2*F-C-v)%7,z=Math.floor((r+11*C+22*w)/451),y=Math.floor((C+w-7*z+114)/31),O=(C+w-7*z+114)%31+1;return E(a,y,O)},de=new Map,Je=a=>{const r=de.get(a);if(r)return r;const i=[],[g,u]=re(E(a,1,1));i.push([g,"New Year's Day"],[u,"Day after New Year's Day"]),i.push([Ze(E(a,1,29)),"Auckland Anniversary Day"]),i.push([ne(E(a,2,6)),"Waitangi Day"]);const x=Qe(a);i.push([x.subtract(2,"day"),"Good Friday"],[x.add(1,"day"),"Easter Monday"]),i.push([ne(E(a,4,25)),"ANZAC Day"]),i.push([le(a,6,1),"King's Birthday"]);const f=Ge[a];f&&i.push([h(`${a}-${f}`),"Matariki"]),i.push([le(a,10,4),"Labour Day"]);const[R,C]=re(E(a,12,25));i.push([R,"Christmas Day"],[C,"Boxing Day"]);const F=i.map(([v,w])=>({date:v.format(L),name:w})).concat(Ke.filter(v=>v.date.startsWith(`${a}-`))).sort((v,w)=>v.date.localeCompare(w.date));return de.set(a,F),F},he=(a,r)=>{const i=a.format(L),g=r.format(L),u=[];for(let x=a.year();x<=r.year();x++)for(const f of Je(x))f.date>=i&&f.date<=g&&u.push(f);return u},Ve=(a,r)=>{const i=new Set(he(a,r).map(f=>f.date));let g=0,u=a.startOf("day");const x=r.startOf("day");for(;!u.isAfter(x);)!pe(u)&&!i.has(u.format(L))&&g++,u=u.add(1,"day");return g};h.extend(Oe);const{RangePicker:Xe}=ce,Q=Ue.parkingReceipts,J={fontSize:"12px",letterSpacing:"0.2px"},V=a=>a.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"),et=a=>a===0||a===1?2:1,W=a=>a.workUnits??et(a.type),X=({label:a,value:r,sub:i})=>t.jsxs("div",{style:{flex:1,minWidth:130,background:"#FFFFFF",border:"1px solid #E9E9E7",borderRadius:6,padding:"12px 16px"},children:[t.jsx("div",{style:{fontSize:"11px",color:"#55534e",letterSpacing:"0.5px",textTransform:"uppercase",fontWeight:500,marginBottom:6},children:a}),t.jsx("div",{style:{fontSize:"24px",fontWeight:700,color:"#37352F",lineHeight:1},children:r}),i&&t.jsx("div",{style:{fontSize:"12px",color:"#787774",marginTop:5},children:i})]}),ht=()=>{const{getType:a,types:r}=qe(),[i,g]=p.useState([]),[u,x]=p.useState([]),[f,R]=p.useState(!1),[C,F]=p.useState(!1),[v,w]=p.useState(!1),z=p.useRef(0),[y,O]=p.useState(null),[c,$]=p.useState(null),[I,ue]=p.useState([h().subtract(13,"day"),h()]),[S,ee]=p.useState(""),[te,U]=p.useState([]),[se,_]=p.useState(!1),ge=p.useMemo(()=>r.map(e=>({value:e.id,label:e.name})),[r]),fe=S.trim()?te:i;p.useEffect(()=>{A.get(Y.properties,{params:{includeInactive:!0}}).then(e=>x(e.data)).catch(e=>N(e,"Failed to fetch properties"))},[]),p.useEffect(()=>{const e=S.trim();if(!e){U([]),_(!1);return}const s=new AbortController,n=setTimeout(async()=>{_(!0);try{const o=await A.get(Y.inspectionRecords,{params:{address:e},signal:s.signal});s.signal.aborted||U(o.data)}catch(o){s.signal.aborted||N(o,"Failed to search")}finally{s.signal.aborted||_(!1)}},400);return()=>{clearTimeout(n),s.abort()}},[S]);const P=p.useCallback(async()=>{const e=++z.current;R(!0);try{const[s,n]=I,o=await A.get(Y.inspectionRecords,{params:{startDate:s.startOf("day").toISOString(),endDate:n.endOf("day").toISOString()}});if(e!==z.current)return;g(o.data),F(!1)}catch(s){if(e!==z.current)return;g([]),F(!0),N(s,"Failed to fetch history")}finally{e===z.current&&R(!1)}},[I]);p.useEffect(()=>{P()},[P]);const m=p.useMemo(()=>{const[e,s]=I,n=Ve(e,s),o=he(e,s),l=i.reduce((b,M)=>b+W(M),0),j=i.reduce((b,M)=>b+(M.parkingFee??0),0);return{workdays:n,holidays:o,workUnits:l,totalParking:j}},[I,i]),ye=p.useCallback(e=>{O(e.id),$({propertyId:e.propertyId,executionDate:h(e.executionDate),type:e.type,isCharged:e.isCharged,workUnits:W(e),parkingFee:e.parkingFee??null})},[]),H=p.useCallback(()=>{O(null),$(null)},[]),xe=p.useCallback(async e=>{if(c){w(!0);try{await A.put(`${Y.inspectionRecords}/${e.id}`,{propertyId:c.propertyId,executionDate:c.executionDate.toISOString(),type:c.type,isCharged:c.isCharged,workUnits:c.workUnits,parkingFee:c.parkingFee??null});const s=n=>n.id===e.id?{...n,propertyId:c.propertyId,propertyAddress:u.find(o=>o.id===c.propertyId)?.address??n.propertyAddress,executionDate:c.executionDate.toISOString(),type:c.type,isCharged:c.isCharged,workUnits:c.workUnits,parkingFee:c.parkingFee??void 0}:n;U(n=>n.map(s).filter(o=>(o.propertyAddress??"").toLowerCase().includes(S.trim().toLowerCase()))),T.success("Record updated"),H(),await P()}catch(s){N(s,"Failed to update record")}finally{w(!1)}}},[c,H,u,S,P]),me=async e=>{try{await A.delete(`${Y.inspectionRecords}/${e.id}`),g(s=>s.filter(n=>n.id!==e.id)),U(s=>s.filter(n=>n.id!==e.id)),y===e.id&&H(),T.success("Record deleted")}catch(s){N(s,"Failed to delete record")}},be=async e=>{try{await navigator.clipboard.writeText(Be(e.notes??"")),T.success("检查记录 已复制")}catch{T.error("复制失败")}},ke=[{title:"Date",key:"date",width:170,render:(e,s)=>y===s.id?t.jsx(ce,{value:c.executionDate,onChange:o=>o&&$(l=>l&&{...l,executionDate:o}),showTime:!0,format:"YYYY-MM-DD HH:mm",size:"small",style:{width:155},onClick:o=>o.stopPropagation()}):t.jsx("span",{style:{color:"#2383E2",fontSize:"13px",fontWeight:500,letterSpacing:"0.2px"},children:h(s.executionDate).format("YYYY-MM-DD HH:mm")})},{title:"Address",key:"address",ellipsis:{showTitle:!1},render:(e,s)=>y===s.id?t.jsx(B,{showSearch:!0,optionFilterProp:"label",size:"small",style:{width:"100%"},value:c.propertyId,options:u.map(n=>({value:n.id,label:n.address})),onChange:n=>$(o=>o&&{...o,propertyId:n}),onClick:n=>n.stopPropagation()}):t.jsx(K,{title:s.propertyAddress,children:t.jsx("span",{style:{color:"#37352F",fontWeight:600,fontSize:"14px"},children:s.propertyAddress||"-"})})},{title:"Type",key:"type",width:130,render:(e,s)=>{if(y===s.id)return t.jsx(B,{value:c.type,onChange:l=>$(j=>j&&{...j,type:l}),options:ge,size:"small",style:{width:110},onClick:l=>l.stopPropagation()});const o=a(s.type);return o?t.jsx(Z,{color:o.color,style:J,children:o.name}):t.jsx("span",{style:{color:"#E03E3E",fontSize:"12px"},children:String(s.type)})}},{title:"Charged",key:"charge",width:110,render:(e,s)=>y===s.id?t.jsx(B,{value:c.isCharged,onChange:o=>$(l=>l&&{...l,isCharged:o}),options:[{value:!0,label:"Charged"},{value:!1,label:"Free"}],size:"small",style:{width:90},onClick:o=>o.stopPropagation()}):t.jsx(Z,{color:s.isCharged?"gold":"green",style:J,children:s.isCharged?"Charged":"Free"})},{title:"Units",key:"workUnits",width:95,render:(e,s)=>y===s.id?t.jsx(B,{value:c.workUnits,onChange:o=>$(l=>l&&{...l,workUnits:o}),options:[{value:1,label:"1x"},{value:2,label:"2x"}],size:"small",style:{width:70},onClick:o=>o.stopPropagation()}):t.jsxs(Z,{color:W(s)===2?"blue":"default",style:J,children:[W(s),"x"]})},{title:"Parking",key:"parking",width:110,render:(e,s)=>y===s.id?t.jsx(Ae,{value:c.parkingFee,onChange:o=>$(l=>l&&{...l,parkingFee:o}),min:0,precision:2,prefix:"$",placeholder:"0.00",size:"small",style:{width:90},onClick:o=>o.stopPropagation()}):s.parkingFee!=null&&s.parkingFee>0?t.jsxs("span",{style:{color:"#37352F",fontSize:"13px",fontWeight:500},children:["$",s.parkingFee.toFixed(2)]}):t.jsx("span",{style:{color:"#ACABA9",fontSize:"13px"},children:"—"})},{title:"",key:"actions",width:100,render:(e,s)=>y===s.id?t.jsxs(G,{size:4,onClick:o=>o.stopPropagation(),children:[t.jsx(D,{size:"small",type:"primary",icon:t.jsx(Te,{}),loading:v,onClick:()=>xe(s),"aria-label":"Save record"}),t.jsx(D,{size:"small",icon:t.jsx(Ye,{}),onClick:H,"aria-label":"Cancel edit"})]}):t.jsxs(G,{size:4,onClick:o=>o.stopPropagation(),onDoubleClick:o=>o.stopPropagation(),children:[t.jsx(K,{title:"Copy",children:t.jsx(D,{size:"small",icon:t.jsx(ie,{}),"aria-label":"Copy record",onClick:o=>{o.stopPropagation();const l=`${h(s.executionDate).format("DMMMYYYY")}:${s.propertyAddress??""}`;He(l)}})}),t.jsx(Ne,{title:"Delete this record?",description:"This cannot be undone.",onConfirm:()=>me(s),okText:"Delete",cancelText:"Cancel",okButtonProps:{danger:!0},children:t.jsx(D,{size:"small",danger:!0,icon:t.jsx(We,{}),"aria-label":"Delete record"})})]})}],we=()=>{const[e,s]=I,n=`${e.format("D MMM YYYY")} – ${s.format("D MMM YYYY")}`,o=h().format("D MMM YYYY, HH:mm"),l=d=>{const k=r.find($e=>$e.id===d);return k?k.name:String(d)},j={};let b=0;for(const d of i){const k=l(d.type);j[k]=(j[k]??0)+1,d.parkingFee&&(b+=d.parkingFee)}const{workdays:M,holidays:ae,workUnits:oe}=m,ve=ae.length>0?`Mon–Fri, excl. ${ae.map(d=>`${d.name} (${h(d.date).format("D MMM")})`).join(", ")}`:"Mon–Fri, no NZ public holidays",je=i.slice().sort((d,k)=>h(d.executionDate).valueOf()-h(k.executionDate).valueOf()).map((d,k)=>`
        <tr>
          <td class="num">${k+1}</td>
          <td class="mono">${h(d.executionDate).format("DD MMM YYYY")}</td>
          <td class="mono dim">${h(d.executionDate).format("HH:mm")}</td>
          <td>${V(d.propertyAddress??"-")}</td>
          <td class="center">${V(l(d.type))}</td>
          <td class="center">${d.isCharged?"Charged":"Free"}</td>
          <td class="center">${W(d)}x</td>
          <td class="center">${d.parkingFee!=null&&d.parkingFee>0?"$"+d.parkingFee.toFixed(2):"—"}</td>
        </tr>`).join(""),Ce=`<!DOCTYPE html>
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
      <div class="stat-sub">Work units: ${oe} · ${Object.entries(j).map(([d,k])=>`${V(d)}: ${k}`).join(" · ")}</div>
    </div>
    <div class="stat-box">
      <div class="stat-label">Work Days</div>
      <div class="stat-value">${M} ${M===1?"day":"days"}</div>
      <div class="stat-sub">${ve}</div>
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
      ${je||'<tr><td colspan="8" style="text-align:center;color:#aaa;padding:16px">No records</td></tr>'}
    </tbody>
  </table>


  <div class="footer">Work Report &nbsp;|&nbsp; ${n} &nbsp;|&nbsp; Inspections: ${i.length} &nbsp;|&nbsp; Work units: ${oe} &nbsp;|&nbsp; Work days: ${M}${b>0?` &nbsp;|&nbsp; Parking: $${b.toFixed(2)}`:""}</div>
  <script>window.onload = () => { window.print(); }<\/script>
</body>
</html>`,q=window.open("","_blank","width=900,height=700");if(!q){T.error("The browser blocked the report window — allow pop-ups for this site and try again");return}q.document.write(Ce),q.document.close()};return t.jsxs("div",{children:[t.jsxs("div",{className:"page-toolbar",style:{marginBottom:12},children:[t.jsx(Le,{children:"History"}),t.jsxs(G,{className:"page-toolbar-actions",size:4,wrap:!0,children:[t.jsx(Xe,{value:I,onChange:e=>{e?.[0]&&e[1]&&ue([e[0],e[1]])},allowClear:!1,size:"small",presets:[{label:"This week",value:[h().isoWeekday(1).startOf("day"),h().isoWeekday(7).endOf("day")]},{label:"This + last week",value:[h().subtract(1,"week").isoWeekday(1).startOf("day"),h().isoWeekday(7).endOf("day")]},{label:"Prev two weeks",value:[h().subtract(2,"week").isoWeekday(1).startOf("day"),h().subtract(1,"week").isoWeekday(7).endOf("day")]}]}),t.jsx(D,{icon:t.jsx(Se,{}),size:"small",onClick:P,loading:f,children:"Refresh"}),t.jsx(D,{icon:t.jsx(De,{}),size:"small",type:"primary",onClick:we,disabled:f||i.length===0,children:"Export PDF"})]})]}),C&&t.jsx(_e,{what:"history",onRetry:P,loading:f}),t.jsxs("div",{style:{display:"flex",gap:10,marginBottom:16,flexWrap:"wrap"},children:[t.jsx(X,{label:"Inspections",value:i.length,sub:`Work units: ${m.workUnits}${r.map(e=>{const s=i.filter(n=>n.type===e.id).length;return s>0?` · ${e.name}: ${s}`:null}).filter(Boolean).join("")||""}`}),t.jsx(X,{label:"Work Days",value:`${m.workdays} ${m.workdays===1?"day":"days"}`,sub:m.holidays.length>0?t.jsx(K,{title:m.holidays.map(e=>t.jsxs("div",{children:[h(e.date).format("ddd D MMM")," – ",e.name]},e.date)),children:t.jsxs("span",{children:["Mon–Fri, excl. ",m.holidays.length," NZ public ",m.holidays.length===1?"holiday":"holidays"]})}):"Mon–Fri, no NZ public holidays"}),t.jsx(X,{label:"Parking Fees",value:m.totalParking>0?`$${m.totalParking.toFixed(2)}`:"—",sub:m.totalParking>0?t.jsx("a",{href:Q,target:"_blank",rel:"noreferrer",style:{color:"#2383E2",fontSize:"12px"},children:"View receipts ↗"}):"No parking this period"})]}),t.jsxs("div",{className:"responsive-search",children:[t.jsx(Fe,{prefix:t.jsx(Me,{style:{color:"#ACABA9",fontSize:14}}),suffix:S?t.jsx(ze,{style:{color:"#ACABA9",fontSize:13,cursor:"pointer"},onClick:()=>ee("")}):null,placeholder:"Search by address...",value:S,onChange:e=>ee(e.target.value),allowClear:!1}),S&&t.jsx("span",{className:"responsive-search-meta",children:se?"Searching...":`${te.length} records found`})]}),t.jsx(Ee,{spinning:f||se,children:t.jsx(Re,{className:"responsive-table",size:"small",dataSource:fe,columns:ke,rowKey:"id",scroll:{x:890},expandable:{rowExpandable:e=>!!e.notes,columnWidth:50,expandIcon:({expanded:e,expandable:s,onExpand:n,record:o})=>s?t.jsx(D,{size:"small",type:"text",icon:t.jsx(Pe,{style:{color:e?"#2383E2":"#787774"}}),"aria-label":e?"Hide inspection notes":"Show inspection notes","aria-expanded":e,onClick:l=>n(o,l),onDoubleClick:l=>l.stopPropagation()}):null,expandedRowRender:e=>t.jsxs("div",{className:"history-notes",children:[t.jsx("div",{className:"record-notes",children:e.notes}),t.jsx(D,{size:"small",icon:t.jsx(ie,{}),onClick:()=>be(e),children:"复制检查记录"})]})},onRow:e=>({onDoubleClick:()=>{y!==e.id&&ye(e)},style:{cursor:"pointer",background:y===e.id?"rgba(35, 131, 226, 0.05)":void 0,borderLeft:y===e.id?"3px solid #2383E2":"3px solid transparent"}}),pagination:{pageSize:30,showSizeChanger:!0,showQuickJumper:!0,showTotal:e=>t.jsxs("span",{style:{color:"#787774",fontSize:"13px"},children:[e," records"]})},locale:{emptyText:t.jsx(Ie,{description:t.jsx("span",{style:{color:"#ACABA9",fontSize:"13px"},children:"No records"})})}})})]})};export{ht as default};
