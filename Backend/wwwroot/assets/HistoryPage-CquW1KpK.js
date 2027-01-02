import{j as s,a as N}from"./index-DPDk1Xi2.js";import{q as i,F as w,r as y,z as ne,G as X,v as J,a3 as je,H as C,B as O,ak as ve,ad as we,I as De,u as $e,aj as Me,S as Re,E as Se,T as W,m as ee,D as Ye,b as Fe,n as Ie,Y as Ne}from"./antd-BCXkJEdE.js";import{a as Ce,i as Te}from"./agenda-CcuivXfw.js";import{E as ie,A as T}from"./api-CWFmlh4W.js";import{c as Ae}from"./copyText-D0dsJPsS.js";import{s as Pe}from"./address-CiJQOI4c.js";import{g as Oe}from"./inspectionRecordNotes-vgwOQwfo.js";import{h as A,L as We}from"./errorHandler-0USRjqbS.js";import{I as Ee}from"./shared-C_hsizMx.js";import{R as ze}from"./RefreshButton-DqzpMGGi.js";import{u as He}from"./useInspectionTypes-BgLtb8_A.js";import{D as Le}from"./DateTimePicker-DW48ps8f.js";import{m as Ue}from"./modalStyles-BWqbntgJ.js";import{s as Be}from"./sayNoChanges-UDWJZoWs.js";import{L as qe}from"./react-DwHNrTxs.js";const _e={2022:"06-24",2023:"07-14",2024:"06-28",2025:"06-20",2026:"07-10",2027:"06-25",2028:"07-14",2029:"07-06",2030:"06-21",2031:"07-11",2032:"07-02",2033:"06-24",2034:"07-07",2035:"06-29",2036:"07-18",2037:"07-10",2038:"06-25",2039:"07-15",2040:"07-06",2041:"07-19",2042:"07-11",2043:"07-03",2044:"06-24",2045:"07-07",2046:"06-29",2047:"07-19",2048:"07-03",2049:"06-25",2050:"07-15",2051:"06-30",2052:"06-21"},Ge=[{date:"2022-09-26",name:"Queen Elizabeth II Memorial Day"}],E="YYYY-MM-DD",le=t=>t.day()===0||t.day()===6,M=(t,o,a)=>i(new Date(t,o-1,a)),te=t=>t.day()===6?t.add(2,"day"):t.day()===0?t.add(1,"day"):t,se=t=>{const o=[];let a=t;for(;o.length<2;)le(a)||o.push(a),a=a.add(1,"day");return[o[0],o[1]]},ae=(t,o,a)=>{const r=M(t,o,1),n=(8-r.day())%7;return r.add(n+(a-1)*7,"day")},Ke=t=>{let o=(1-t.day()+7)%7;return o>3&&(o-=7),t.add(o,"day")},Ze=t=>{const o=t%19,a=Math.floor(t/100),r=t%100,n=Math.floor(a/4),m=a%4,p=Math.floor((a+8)/25),b=Math.floor((a-p+1)/3),g=(19*o+a-n-b+15)%30,l=Math.floor(r/4),u=r%4,h=(32+2*m+2*l-g-u)%7,j=Math.floor((o+11*g+22*h)/451),D=Math.floor((g+h-7*j+114)/31),R=(g+h-7*j+114)%31+1;return M(t,D,R)},oe=new Map,Qe=t=>{const o=oe.get(t);if(o)return o;const a=[],[r,n]=se(M(t,1,1));a.push([r,"New Year's Day"],[n,"Day after New Year's Day"]),a.push([Ke(M(t,1,29)),"Auckland Anniversary Day"]),a.push([te(M(t,2,6)),"Waitangi Day"]);const m=Ze(t);a.push([m.subtract(2,"day"),"Good Friday"],[m.add(1,"day"),"Easter Monday"]),a.push([te(M(t,4,25)),"ANZAC Day"]),a.push([ae(t,6,1),"King's Birthday"]);const p=_e[t];p&&a.push([i(`${t}-${p}`),"Matariki"]),a.push([ae(t,10,4),"Labour Day"]);const[b,g]=se(M(t,12,25));a.push([b,"Christmas Day"],[g,"Boxing Day"]);const l=a.map(([u,h])=>({date:u.format(E),name:h})).concat(Ge.filter(u=>u.date.startsWith(`${t}-`))).sort((u,h)=>u.date.localeCompare(h.date));return oe.set(t,l),l},de=(t,o)=>{const a=t.format(E),r=o.format(E),n=[];for(let m=t.year();m<=o.year();m++)for(const p of Qe(m))p.date>=a&&p.date<=r&&n.push(p);return n},Ve=(t,o)=>{const a=new Set(de(t,o).map(p=>p.date));let r=0,n=t.startOf("day");const m=o.startOf("day");for(;!n.isAfter(m);)!le(n)&&!a.has(n.format(E))&&r++,n=n.add(1,"day");return r},re=ie.parkingReceipts,B=t=>t.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"),Xe=t=>t===0||t===1?2:1,z=t=>t.workUnits??Xe(t.type);function ce(t,o,a){return{workdays:Ve(o,a),holidays:de(o,a),workUnits:t.reduce((r,n)=>r+z(n),0),totalParking:t.reduce((r,n)=>r+(n.parkingFee??0),0)}}function Je(t,o,[a,r]){const n=`${a.format("D MMM YYYY")} – ${r.format("D MMM YYYY")}`,m=i().format("D MMM YYYY, HH:mm"),p=c=>o.find(f=>f.id===c)?.name??String(c),b={};for(const c of t){const f=p(c.type);b[f]=(b[f]??0)+1}const{workdays:g,holidays:l,workUnits:u,totalParking:h}=ce(t,a,r),j=l.length>0?`Mon–Fri, excl. ${l.map(c=>`${c.name} (${i(c.date).format("D MMM")})`).join(", ")}`:"Mon–Fri, no NZ public holidays",D=t.slice().sort((c,f)=>i(c.executionDate).valueOf()-i(f.executionDate).valueOf()).map((c,f)=>`
      <tr>
        <td class="num">${f+1}</td>
        <td class="mono">${i(c.executionDate).format("DD MMM YYYY")}</td>
        <td class="mono dim">${i(c.executionDate).format("HH:mm")}</td>
        <td>${B(c.propertyAddress??"-")}</td>
        <td class="center">${B(p(c.type))}</td>
        <td class="center">${c.isCharged?"Charged":"Free"}</td>
        <td class="center">${z(c)}x</td>
        <td class="center">${c.parkingFee!=null&&c.parkingFee>0?"$"+c.parkingFee.toFixed(2):"—"}</td>
      </tr>`).join(""),R=`<!DOCTYPE html>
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
  <div class="meta">Period: ${n} &nbsp;&nbsp; Generated: ${m}</div>

  ${h>0?`<div class="receipts">Parking receipts (Google Drive): <a href="${re}">${re}</a></div>`:""}

  <div class="summary-grid">
    <div class="stat-box">
      <div class="stat-label">Inspections</div>
      <div class="stat-value">${t.length}</div>
      <div class="stat-sub">Work units: ${u} · ${Object.entries(b).map(([c,f])=>`${B(c)}: ${f}`).join(" · ")}</div>
    </div>
    <div class="stat-box">
      <div class="stat-label">Work Days</div>
      <div class="stat-value">${g} ${g===1?"day":"days"}</div>
      <div class="stat-sub">${j}</div>
    </div>
    <div class="stat-box">
      <div class="stat-label">Parking Fees</div>
      <div class="stat-value">${h>0?"$"+h.toFixed(2):"—"}</div>
      <div class="stat-sub">${h>0?"Receipts in Google Drive":"No parking charges"}</div>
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
      ${D||'<tr><td colspan="8" style="text-align:center;color:#aaa;padding:16px">No records</td></tr>'}
    </tbody>
  </table>


  <div class="footer">Work Report &nbsp;|&nbsp; ${n} &nbsp;|&nbsp; Inspections: ${t.length} &nbsp;|&nbsp; Work units: ${u} &nbsp;|&nbsp; Work days: ${g}${h>0?` &nbsp;|&nbsp; Parking: $${h.toFixed(2)}`:""}</div>
</body>
</html>`,$=window.open("","_blank","width=900,height=700");return $?($.document.write(R),$.document.close(),$.focus(),$.print(),!0):!1}const et=({record:t,properties:o,types:a,onClose:r,onSaved:n})=>{const[m]=w.useForm(),[p,b]=y.useState(!1),g=async l=>{if(!m.isFieldsTouched()){Be(),r();return}b(!0);const u={propertyId:l.propertyId,executionDate:l.executionDate.toISOString(),type:l.type,isCharged:l.isCharged,workUnits:l.workUnits};try{await N.put(`${T.inspectionRecords}/${t.id}`,{...u,parkingFee:l.parkingFee??null}),C.success("Record updated"),n({...t,...u,propertyAddress:o.find(h=>h.id===l.propertyId)?.address??t.propertyAddress,parkingFee:l.parkingFee??void 0})}catch(h){A(h,"Failed to update record")}finally{b(!1)}};return s.jsx(ne,{title:"Edit Record",open:!0,onCancel:r,onOk:m.submit,okText:"Save",cancelText:"Cancel",confirmLoading:p,styles:Ue,children:s.jsxs(w,{form:m,layout:"vertical",onFinish:g,initialValues:{propertyId:t.propertyId,executionDate:i(t.executionDate),type:t.type,isCharged:t.isCharged,workUnits:z(t),parkingFee:t.parkingFee},children:[s.jsx(w.Item,{name:"propertyId",label:"Property",rules:[{required:!0}],children:s.jsx(X,{showSearch:!0,optionFilterProp:"label",options:o.map(l=>({value:l.id,label:l.address}))})}),s.jsx(w.Item,{name:"executionDate",label:"Date and time",rules:[{required:!0,message:"Select a date"}],children:s.jsx(Le,{showTime:{format:"HH:mm"},format:"YYYY-MM-DD HH:mm",style:{width:"100%"}})}),s.jsx(w.Item,{name:"type",label:"Type",rules:[{required:!0}],children:s.jsx(X,{options:a.map(l=>({value:l.id,label:l.name}))})}),s.jsxs("div",{className:"record-edit-pair",children:[s.jsx(w.Item,{name:"isCharged",label:"Billing",children:s.jsx(J,{options:[{value:!0,label:"Charged"},{value:!1,label:"Free"}]})}),s.jsx(w.Item,{name:"workUnits",label:"Work units",children:s.jsx(J,{options:[{value:1,label:"1x"},{value:2,label:"2x"}]})})]}),s.jsx(w.Item,{name:"parkingFee",label:"Parking fee",children:s.jsx(je,{min:0,precision:2,prefix:"$",placeholder:"0.00",style:{width:"100%"}})})]})})};i.extend(Te);const{RangePicker:tt}=we,q=100;function st(t){const o=new Map;for(const a of t){const r=i(a.executionDate).format("YYYY-MM-DD");o.set(r,[...o.get(r)??[],a])}return Array.from(o,([a,r])=>({key:a,records:r.sort((n,m)=>i(n.executionDate).valueOf()-i(m.executionDate).valueOf())})).sort((a,r)=>r.key.localeCompare(a.key))}const xt=()=>{const{getType:t,types:o}=He(),[a,r]=y.useState([]),[n,m]=y.useState([]),[p,b]=y.useState(!1),[g,l]=y.useState(!1),u=y.useRef(0),[h,j]=y.useState(null),[D,R]=y.useState(q),[$,c]=ne.useModal(),[f,pe]=y.useState([i().subtract(13,"day"),i()]),[S,he]=y.useState(""),[_,F]=y.useState([]),[H,L]=y.useState(!1),[G,K]=y.useState(!1),U=S.trim()?_:a,me=new Set(n.filter(e=>e.isActive===!1).map(e=>e.id));y.useEffect(()=>{N.get(T.properties,{params:{includeInactive:!0}}).then(e=>m(e.data)).catch(e=>A(e,"Failed to fetch properties"))},[]),y.useEffect(()=>{const e=S.trim();if(K(!1),!e){F([]),L(!1);return}const d=new AbortController,x=setTimeout(async()=>{L(!0);try{const v=await N.get(T.inspectionRecords,{params:{address:e},signal:d.signal});d.signal.aborted||F(v.data)}catch(v){if(d.signal.aborted)return;F([]),K(!0),A(v,"Failed to search")}finally{d.signal.aborted||L(!1)}},400);return()=>{clearTimeout(x),d.abort()}},[S]);const I=y.useCallback(async()=>{const e=++u.current;b(!0);try{const[d,x]=f,v=await N.get(T.inspectionRecords,{params:{startDate:d.startOf("day").toISOString(),endDate:x.endOf("day").toISOString()}});if(e!==u.current)return;r(v.data),l(!1)}catch(d){if(e!==u.current)return;r([]),l(!0),A(d,"Failed to fetch history")}finally{e===u.current&&b(!1)}},[f]);y.useEffect(()=>{I()},[I]);const k=y.useMemo(()=>ce(a,...f),[f,a]),Z=o.map(e=>({name:e.name,count:a.filter(d=>d.type===e.id).length})).filter(({count:e})=>e>0),ue=async e=>{j(null),F(d=>d.map(x=>x.id===e.id?e:x).filter(x=>(x.propertyAddress??"").toLowerCase().includes(S.trim().toLowerCase()))),await I()},ye=async e=>{try{await N.delete(`${T.inspectionRecords}/${e.id}`),r(d=>d.filter(x=>x.id!==e.id)),F(d=>d.filter(x=>x.id!==e.id)),C.success("Record deleted")}catch(d){A(d,"Failed to delete record")}},fe=async e=>{try{await navigator.clipboard.writeText(Oe(e.notes??"")),C.success("检查记录 已复制")}catch{C.error("复制失败")}},ge=e=>{$.confirm({title:"Delete this record?",content:`${i(e.executionDate).format("D MMM YYYY")} · ${e.propertyAddress??""}. This cannot be undone.`,okText:"Delete",okButtonProps:{danger:!0},cancelText:"Cancel",onOk:()=>ye(e)})},xe=()=>{Je(a,o,f)||C.error("The browser blocked the report window — allow pop-ups for this site and try again")},be=e=>{const{street:d,area:x}=Pe(e.propertyAddress),v=t(e.type),V=z(e),ke={items:[{key:"edit",icon:s.jsx(Ie,{}),label:"Edit"},{key:"copy",icon:s.jsx(ee,{}),label:"Copy date and address"},{type:"divider"},{key:"delete",icon:s.jsx(Ne,{}),label:"Delete",danger:!0}],onClick:({key:Y})=>{Y==="edit"?j(e):Y==="copy"?Ae(`${i(e.executionDate).format("DMMMYYYY")}:${e.propertyAddress??""}`):ge(e)}};return s.jsxs("div",{className:"record-row history-row",onDoubleClick:()=>j(e),children:[s.jsx("div",{className:"history-time",children:Ce(e.executionDate)}),s.jsxs("div",{className:"due-main history-main",children:[s.jsx(qe,{to:`/properties/${e.propertyId}`,className:"due-address",title:e.propertyAddress,children:d}),x&&s.jsx("span",{className:"task-area",children:x}),s.jsxs("div",{className:"history-tags",children:[s.jsx(W,{color:v?.color,children:v?.name??`Type ${e.type}`}),s.jsx(W,{color:e.isCharged?"gold":void 0,children:e.isCharged?"Charged":"Free"}),V!==1&&s.jsxs(W,{color:"blue",children:[V,"x"]}),me.has(e.propertyId)&&s.jsx(W,{children:"No longer managed"}),e.parkingFee?s.jsxs("span",{className:"due-meta",children:["Parking $",e.parkingFee.toFixed(2)]}):null]}),e.notes&&s.jsxs("details",{className:"record-details",onDoubleClick:Y=>Y.stopPropagation(),children:[s.jsx("summary",{children:"Notes"}),s.jsx("div",{className:"record-notes",children:e.notes}),s.jsx(O,{size:"small",icon:s.jsx(ee,{}),onClick:()=>fe(e),children:"复制检查记录"})]})]}),s.jsx("div",{onDoubleClick:Y=>Y.stopPropagation(),children:s.jsx(Ye,{menu:ke,trigger:["click"],placement:"bottomRight",children:s.jsx(O,{type:"text",icon:s.jsx(Fe,{}),"aria-label":`More actions for ${d}`})})})]},e.id)},P=S.trim()!=="",Q=st(U.slice(0,D));return s.jsxs("div",{children:[c,s.jsxs("div",{className:"page-toolbar",children:[s.jsx(Ee,{children:"History"}),s.jsxs("div",{className:"page-toolbar-actions",children:[s.jsx(ze,{loading:p,onClick:I}),s.jsx(O,{icon:s.jsx(ve,{}),type:"primary",onClick:xe,disabled:p||P||a.length===0,children:"Work report"})]})]}),s.jsxs("div",{className:"list-filters",children:[s.jsx(tt,{value:f,onChange:e=>{e?.[0]&&e[1]&&pe([e[0],e[1]])},allowClear:!1,disabled:P,format:"D MMM YYYY",inputReadOnly:!0,classNames:{popup:{root:"history-range-popup"}},presets:[{label:"This week",value:[i().isoWeekday(1).startOf("day"),i().isoWeekday(7).endOf("day")]},{label:"This + last week",value:[i().subtract(1,"week").isoWeekday(1).startOf("day"),i().isoWeekday(7).endOf("day")]},{label:"Prev two weeks",value:[i().subtract(2,"week").isoWeekday(1).startOf("day"),i().subtract(1,"week").isoWeekday(7).endOf("day")]}]}),s.jsx(De,{allowClear:!0,prefix:s.jsx($e,{}),placeholder:"Search all dates by address","aria-label":"Search all dates by address",value:S,onChange:e=>{he(e.target.value),R(q)}}),P&&s.jsx("span",{className:"list-count",role:"status",children:H?"Searching...":G?"Search failed":`${_.length} records from all dates`})]}),g&&s.jsx(We,{what:"history",onRetry:I,loading:p}),!P&&!g&&s.jsxs("div",{className:"history-summary",children:[s.jsxs("span",{children:[s.jsx("strong",{children:a.length})," ",a.length===1?"inspection":"inspections"]}),s.jsxs("span",{children:[s.jsx("strong",{children:k.workUnits})," work units"]}),s.jsx(Me,{title:k.holidays.length>0?k.holidays.map(e=>s.jsxs("div",{children:[i(e.date).format("ddd D MMM")," – ",e.name]},e.date)):"Mon–Fri, no NZ public holidays",children:s.jsxs("span",{tabIndex:0,children:[s.jsx("strong",{children:k.workdays})," work ",k.workdays===1?"day":"days",k.holidays.length>0&&` (${k.holidays.length} public ${k.holidays.length===1?"holiday":"holidays"} left out)`]})}),s.jsxs("span",{children:[s.jsxs("strong",{children:["$",k.totalParking.toFixed(2)]})," parking",k.totalParking>0&&s.jsxs(s.Fragment,{children:[" · ",s.jsx("a",{href:ie.parkingReceipts,target:"_blank",rel:"noreferrer",children:"receipts"})]})]}),Z.length>0&&s.jsx("span",{className:"history-types",children:Z.map(({name:e,count:d})=>`${e} ${d}`).join(" · ")})]}),s.jsxs(Re,{spinning:p||H,children:[Q.length===0&&!p&&!H&&!g&&!G&&s.jsx(Se,{description:"No records"}),Q.map(e=>s.jsxs("section",{className:"history-day",children:[s.jsx("h2",{children:i(e.key).format(i(e.key).isSame(i(),"year")?"ddd D MMM":"ddd D MMM YYYY")}),e.records.map(be)]},e.key)),U.length>D&&s.jsxs(O,{type:"link",onClick:()=>R(e=>e+q),children:["Show more (",U.length-D," left)"]})]}),h&&s.jsx(et,{record:h,properties:n,types:o,onClose:()=>j(null),onSaved:ue})]})};export{xt as default};
