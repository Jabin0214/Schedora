import{j as t,a as C}from"./index-BrrKNuUb.js";import{m as i,F as w,r as y,x as ne,z as X,q as J,W as ke,A as N,B as P,af as je,Y as ve,I as we,p as De,ae as $e,S as Me,E as Re,T as U,h as ee,D as Se,b as Ye,i as Fe,N as Ie}from"./antd-BOLLUcEH.js";import{f as Ce,i as Ne}from"./agenda-B5-1KNmO.js";import{E as ie,A as T}from"./api--lvxVM2s.js";import{c as Te}from"./copyText-DWAT5WiJ.js";import{h as A,s as Ae}from"./errorHandler-Dh-0ZUK8.js";import{g as Pe}from"./inspectionRecordNotes-Cd_tFRpI.js";import{I as Oe}from"./shared-Bp1lsSpL.js";import{L as We}from"./LoadFailed-B6Hq5TYU.js";import{R as Ee}from"./RefreshButton-WwFvfcAU.js";import{u as ze}from"./useInspectionTypes-2vV3rFgp.js";import{D as He}from"./DateTimePicker-o2Jf9NJr.js";import{m as Le}from"./modalStyles-BWqbntgJ.js";import{L as Ue}from"./react-BaQAdgMJ.js";const Be={2022:"06-24",2023:"07-14",2024:"06-28",2025:"06-20",2026:"07-10",2027:"06-25",2028:"07-14",2029:"07-06",2030:"06-21",2031:"07-11",2032:"07-02",2033:"06-24",2034:"07-07",2035:"06-29",2036:"07-18",2037:"07-10",2038:"06-25",2039:"07-15",2040:"07-06",2041:"07-19",2042:"07-11",2043:"07-03",2044:"06-24",2045:"07-07",2046:"06-29",2047:"07-19",2048:"07-03",2049:"06-25",2050:"07-15",2051:"06-30",2052:"06-21"},qe=[{date:"2022-09-26",name:"Queen Elizabeth II Memorial Day"}],O="YYYY-MM-DD",le=e=>e.day()===0||e.day()===6,$=(e,o,a)=>i(new Date(e,o-1,a)),te=e=>e.day()===6?e.add(2,"day"):e.day()===0?e.add(1,"day"):e,se=e=>{const o=[];let a=e;for(;o.length<2;)le(a)||o.push(a),a=a.add(1,"day");return[o[0],o[1]]},ae=(e,o,a)=>{const r=$(e,o,1),n=(8-r.day())%7;return r.add(n+(a-1)*7,"day")},_e=e=>{let o=(1-e.day()+7)%7;return o>3&&(o-=7),e.add(o,"day")},Ge=e=>{const o=e%19,a=Math.floor(e/100),r=e%100,n=Math.floor(a/4),m=a%4,p=Math.floor((a+8)/25),b=Math.floor((a-p+1)/3),g=(19*o+a-n-b+15)%30,l=Math.floor(r/4),u=r%4,h=(32+2*m+2*l-g-u)%7,j=Math.floor((o+11*g+22*h)/451),D=Math.floor((g+h-7*j+114)/31),M=(g+h-7*j+114)%31+1;return $(e,D,M)},oe=new Map,Ke=e=>{const o=oe.get(e);if(o)return o;const a=[],[r,n]=se($(e,1,1));a.push([r,"New Year's Day"],[n,"Day after New Year's Day"]),a.push([_e($(e,1,29)),"Auckland Anniversary Day"]),a.push([te($(e,2,6)),"Waitangi Day"]);const m=Ge(e);a.push([m.subtract(2,"day"),"Good Friday"],[m.add(1,"day"),"Easter Monday"]),a.push([te($(e,4,25)),"ANZAC Day"]),a.push([ae(e,6,1),"King's Birthday"]);const p=Be[e];p&&a.push([i(`${e}-${p}`),"Matariki"]),a.push([ae(e,10,4),"Labour Day"]);const[b,g]=se($(e,12,25));a.push([b,"Christmas Day"],[g,"Boxing Day"]);const l=a.map(([u,h])=>({date:u.format(O),name:h})).concat(qe.filter(u=>u.date.startsWith(`${e}-`))).sort((u,h)=>u.date.localeCompare(h.date));return oe.set(e,l),l},de=(e,o)=>{const a=e.format(O),r=o.format(O),n=[];for(let m=e.year();m<=o.year();m++)for(const p of Ke(m))p.date>=a&&p.date<=r&&n.push(p);return n},Ze=(e,o)=>{const a=new Set(de(e,o).map(p=>p.date));let r=0,n=e.startOf("day");const m=o.startOf("day");for(;!n.isAfter(m);)!le(n)&&!a.has(n.format(O))&&r++,n=n.add(1,"day");return r},re=ie.parkingReceipts,B=e=>e.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;"),Qe=e=>e===0||e===1?2:1,W=e=>e.workUnits??Qe(e.type);function ce(e,o,a){return{workdays:Ze(o,a),holidays:de(o,a),workUnits:e.reduce((r,n)=>r+W(n),0),totalParking:e.reduce((r,n)=>r+(n.parkingFee??0),0)}}function Ve(e,o,[a,r]){const n=`${a.format("D MMM YYYY")} – ${r.format("D MMM YYYY")}`,m=i().format("D MMM YYYY, HH:mm"),p=c=>o.find(f=>f.id===c)?.name??String(c),b={};for(const c of e){const f=p(c.type);b[f]=(b[f]??0)+1}const{workdays:g,holidays:l,workUnits:u,totalParking:h}=ce(e,a,r),j=l.length>0?`Mon–Fri, excl. ${l.map(c=>`${c.name} (${i(c.date).format("D MMM")})`).join(", ")}`:"Mon–Fri, no NZ public holidays",D=e.slice().sort((c,f)=>i(c.executionDate).valueOf()-i(f.executionDate).valueOf()).map((c,f)=>`
      <tr>
        <td class="num">${f+1}</td>
        <td class="mono">${i(c.executionDate).format("DD MMM YYYY")}</td>
        <td class="mono dim">${i(c.executionDate).format("HH:mm")}</td>
        <td>${B(c.propertyAddress??"-")}</td>
        <td class="center">${B(p(c.type))}</td>
        <td class="center">${c.isCharged?"Charged":"Free"}</td>
        <td class="center">${W(c)}x</td>
        <td class="center">${c.parkingFee!=null&&c.parkingFee>0?"$"+c.parkingFee.toFixed(2):"—"}</td>
      </tr>`).join(""),M=`<!DOCTYPE html>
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
      <div class="stat-value">${e.length}</div>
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


  <div class="footer">Work Report &nbsp;|&nbsp; ${n} &nbsp;|&nbsp; Inspections: ${e.length} &nbsp;|&nbsp; Work units: ${u} &nbsp;|&nbsp; Work days: ${g}${h>0?` &nbsp;|&nbsp; Parking: $${h.toFixed(2)}`:""}</div>
  <script>window.onload = () => { window.print(); }<\/script>
</body>
</html>`,Y=window.open("","_blank","width=900,height=700");return Y?(Y.document.write(M),Y.document.close(),!0):!1}const Xe=({record:e,properties:o,types:a,onClose:r,onSaved:n})=>{const[m]=w.useForm(),[p,b]=y.useState(!1),g=async l=>{b(!0);const u={propertyId:l.propertyId,executionDate:l.executionDate.toISOString(),type:l.type,isCharged:l.isCharged,workUnits:l.workUnits};try{await C.put(`${T.inspectionRecords}/${e.id}`,{...u,parkingFee:l.parkingFee??null}),N.success("Record updated"),n({...e,...u,propertyAddress:o.find(h=>h.id===l.propertyId)?.address??e.propertyAddress,parkingFee:l.parkingFee??void 0})}catch(h){A(h,"Failed to update record")}finally{b(!1)}};return t.jsx(ne,{title:"Edit Record",open:!0,onCancel:r,onOk:m.submit,okText:"Save",cancelText:"Cancel",confirmLoading:p,styles:Le,children:t.jsxs(w,{form:m,layout:"vertical",onFinish:g,initialValues:{propertyId:e.propertyId,executionDate:i(e.executionDate),type:e.type,isCharged:e.isCharged,workUnits:W(e),parkingFee:e.parkingFee},children:[t.jsx(w.Item,{name:"propertyId",label:"Property",rules:[{required:!0}],children:t.jsx(X,{showSearch:!0,optionFilterProp:"label",options:o.map(l=>({value:l.id,label:l.address}))})}),t.jsx(w.Item,{name:"executionDate",label:"Date and time",rules:[{required:!0,message:"Select a date"}],children:t.jsx(He,{showTime:{format:"HH:mm"},format:"YYYY-MM-DD HH:mm",style:{width:"100%"}})}),t.jsx(w.Item,{name:"type",label:"Type",rules:[{required:!0}],children:t.jsx(X,{options:a.map(l=>({value:l.id,label:l.name}))})}),t.jsxs("div",{className:"record-edit-pair",children:[t.jsx(w.Item,{name:"isCharged",label:"Billing",children:t.jsx(J,{options:[{value:!0,label:"Charged"},{value:!1,label:"Free"}]})}),t.jsx(w.Item,{name:"workUnits",label:"Work units",children:t.jsx(J,{options:[{value:1,label:"1x"},{value:2,label:"2x"}]})})]}),t.jsx(w.Item,{name:"parkingFee",label:"Parking fee",children:t.jsx(ke,{min:0,precision:2,prefix:"$",placeholder:"0.00",style:{width:"100%"}})})]})})};i.extend(Ne);const{RangePicker:Je}=ve,q=100;function et(e){const o=new Map;for(const a of e){const r=i(a.executionDate).format("YYYY-MM-DD");o.set(r,[...o.get(r)??[],a])}return Array.from(o,([a,r])=>({key:a,records:r.sort((n,m)=>i(n.executionDate).valueOf()-i(m.executionDate).valueOf())})).sort((a,r)=>r.key.localeCompare(a.key))}const yt=()=>{const{getType:e,types:o}=ze(),[a,r]=y.useState([]),[n,m]=y.useState([]),[p,b]=y.useState(!1),[g,l]=y.useState(!1),u=y.useRef(0),[h,j]=y.useState(null),[D,M]=y.useState(q),[Y,c]=ne.useModal(),[f,pe]=y.useState([i().subtract(13,"day"),i()]),[R,he]=y.useState(""),[_,F]=y.useState([]),[E,z]=y.useState(!1),[G,K]=y.useState(!1),H=R.trim()?_:a;y.useEffect(()=>{C.get(T.properties,{params:{includeInactive:!0}}).then(s=>m(s.data)).catch(s=>A(s,"Failed to fetch properties"))},[]),y.useEffect(()=>{const s=R.trim();if(K(!1),!s){F([]),z(!1);return}const d=new AbortController,x=setTimeout(async()=>{z(!0);try{const v=await C.get(T.inspectionRecords,{params:{address:s},signal:d.signal});d.signal.aborted||F(v.data)}catch(v){if(d.signal.aborted)return;F([]),K(!0),A(v,"Failed to search")}finally{d.signal.aborted||z(!1)}},400);return()=>{clearTimeout(x),d.abort()}},[R]);const I=y.useCallback(async()=>{const s=++u.current;b(!0);try{const[d,x]=f,v=await C.get(T.inspectionRecords,{params:{startDate:d.startOf("day").toISOString(),endDate:x.endOf("day").toISOString()}});if(s!==u.current)return;r(v.data),l(!1)}catch(d){if(s!==u.current)return;r([]),l(!0),A(d,"Failed to fetch history")}finally{s===u.current&&b(!1)}},[f]);y.useEffect(()=>{I()},[I]);const k=y.useMemo(()=>ce(a,...f),[f,a]),Z=o.map(s=>({name:s.name,count:a.filter(d=>d.type===s.id).length})).filter(({count:s})=>s>0),me=async s=>{j(null),F(d=>d.map(x=>x.id===s.id?s:x).filter(x=>(x.propertyAddress??"").toLowerCase().includes(R.trim().toLowerCase()))),await I()},ue=async s=>{try{await C.delete(`${T.inspectionRecords}/${s.id}`),r(d=>d.filter(x=>x.id!==s.id)),F(d=>d.filter(x=>x.id!==s.id)),N.success("Record deleted")}catch(d){A(d,"Failed to delete record")}},ye=async s=>{try{await navigator.clipboard.writeText(Pe(s.notes??"")),N.success("检查记录 已复制")}catch{N.error("复制失败")}},fe=s=>{Y.confirm({title:"Delete this record?",content:`${i(s.executionDate).format("D MMM YYYY")} · ${s.propertyAddress??""}. This cannot be undone.`,okText:"Delete",okButtonProps:{danger:!0},cancelText:"Cancel",onOk:()=>ue(s)})},ge=()=>{Ve(a,o,f)||N.error("The browser blocked the report window — allow pop-ups for this site and try again")},xe=s=>{const{street:d,area:x}=Ae(s.propertyAddress),v=e(s.type),V=W(s),be={items:[{key:"edit",icon:t.jsx(Fe,{}),label:"Edit"},{key:"copy",icon:t.jsx(ee,{}),label:"Copy date and address"},{type:"divider"},{key:"delete",icon:t.jsx(Ie,{}),label:"Delete",danger:!0}],onClick:({key:S})=>{S==="edit"?j(s):S==="copy"?Te(`${i(s.executionDate).format("DMMMYYYY")}:${s.propertyAddress??""}`):fe(s)}};return t.jsxs("div",{className:"record-row history-row",onDoubleClick:()=>j(s),children:[t.jsx("div",{className:"history-time",children:Ce(s.executionDate)}),t.jsxs("div",{className:"due-main history-main",children:[t.jsx(Ue,{to:`/properties/${s.propertyId}`,className:"due-address",title:s.propertyAddress,children:d}),x&&t.jsx("span",{className:"task-area",children:x}),t.jsxs("div",{className:"history-tags",children:[t.jsx(U,{color:v?.color,children:v?.name??`Type ${s.type}`}),t.jsx(U,{color:s.isCharged?"gold":void 0,children:s.isCharged?"Charged":"Free"}),V!==1&&t.jsxs(U,{color:"blue",children:[V,"x"]}),s.parkingFee?t.jsxs("span",{className:"due-meta",children:["Parking $",s.parkingFee.toFixed(2)]}):null]}),s.notes&&t.jsxs("details",{className:"record-details",onDoubleClick:S=>S.stopPropagation(),children:[t.jsx("summary",{children:"Notes"}),t.jsx("div",{className:"record-notes",children:s.notes}),t.jsx(P,{size:"small",icon:t.jsx(ee,{}),onClick:()=>ye(s),children:"复制检查记录"})]})]}),t.jsx("div",{onDoubleClick:S=>S.stopPropagation(),children:t.jsx(Se,{menu:be,trigger:["click"],placement:"bottomRight",children:t.jsx(P,{type:"text",icon:t.jsx(Ye,{}),"aria-label":`More actions for ${d}`})})})]},s.id)},L=R.trim()!=="",Q=et(H.slice(0,D));return t.jsxs("div",{children:[c,t.jsxs("div",{className:"page-toolbar",children:[t.jsx(Oe,{children:"History"}),t.jsxs("div",{className:"page-toolbar-actions",children:[t.jsx(Ee,{loading:p,onClick:I}),t.jsx(P,{icon:t.jsx(je,{}),type:"primary",onClick:ge,disabled:p||a.length===0,children:"Work report"})]})]}),t.jsxs("div",{className:"list-filters",children:[t.jsx(Je,{value:f,onChange:s=>{s?.[0]&&s[1]&&pe([s[0],s[1]])},allowClear:!1,disabled:L,format:"D MMM YYYY",inputReadOnly:!0,classNames:{popup:{root:"history-range-popup"}},presets:[{label:"This week",value:[i().isoWeekday(1).startOf("day"),i().isoWeekday(7).endOf("day")]},{label:"This + last week",value:[i().subtract(1,"week").isoWeekday(1).startOf("day"),i().isoWeekday(7).endOf("day")]},{label:"Prev two weeks",value:[i().subtract(2,"week").isoWeekday(1).startOf("day"),i().subtract(1,"week").isoWeekday(7).endOf("day")]}]}),t.jsx(we,{allowClear:!0,prefix:t.jsx(De,{}),placeholder:"Search all dates by address","aria-label":"Search all dates by address",value:R,onChange:s=>{he(s.target.value),M(q)}}),L&&t.jsx("span",{className:"list-count",role:"status",children:E?"Searching...":G?"Search failed":`${_.length} records from all dates`})]}),g&&t.jsx(We,{what:"history",onRetry:I,loading:p}),!L&&!g&&t.jsxs("div",{className:"history-summary",children:[t.jsxs("span",{children:[t.jsx("strong",{children:a.length})," ",a.length===1?"inspection":"inspections"]}),t.jsxs("span",{children:[t.jsx("strong",{children:k.workUnits})," work units"]}),t.jsx($e,{title:k.holidays.length>0?k.holidays.map(s=>t.jsxs("div",{children:[i(s.date).format("ddd D MMM")," – ",s.name]},s.date)):"Mon–Fri, no NZ public holidays",children:t.jsxs("span",{tabIndex:0,children:[t.jsx("strong",{children:k.workdays})," work ",k.workdays===1?"day":"days",k.holidays.length>0&&` (${k.holidays.length} public ${k.holidays.length===1?"holiday":"holidays"} left out)`]})}),t.jsxs("span",{children:[t.jsxs("strong",{children:["$",k.totalParking.toFixed(2)]})," parking",k.totalParking>0&&t.jsxs(t.Fragment,{children:[" · ",t.jsx("a",{href:ie.parkingReceipts,target:"_blank",rel:"noreferrer",children:"receipts"})]})]}),Z.length>0&&t.jsx("span",{className:"history-types",children:Z.map(({name:s,count:d})=>`${s} ${d}`).join(" · ")})]}),t.jsxs(Me,{spinning:p||E,children:[Q.length===0&&!p&&!E&&!g&&!G&&t.jsx(Re,{description:"No records"}),Q.map(s=>t.jsxs("section",{className:"history-day",children:[t.jsx("h2",{children:i(s.key).format(i(s.key).isSame(i(),"year")?"ddd D MMM":"ddd D MMM YYYY")}),s.records.map(xe)]},s.key)),H.length>D&&t.jsxs(P,{type:"link",onClick:()=>M(s=>s+q),children:["Show more (",H.length-D," left)"]})]}),h&&t.jsx(Xe,{record:h,properties:n,types:o,onClose:()=>j(null),onSaved:me})]})};export{yt as default};
