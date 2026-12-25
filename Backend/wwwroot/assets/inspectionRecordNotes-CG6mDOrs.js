import{j as o}from"./index-BglcZF4_.js";import{a6 as s}from"./antd-D26T9Apl.js";const l=({onChange:e,...r})=>o.jsx(s,{showTime:!0,...r,onChange:t=>e?.(t),onCalendarChange:t=>{t&&e?.(t)}}),n="【检查记录】",i=e=>{const r=e.trim(),t=r.indexOf(n);return t>=0?{original:r.slice(0,t).trim(),record:r.slice(t+n.length).trim()}:/^\W*General Notes\b/i.test(r)?{original:"",record:r}:{original:r,record:null}},m=(e,r)=>{const{original:t}=i(e);return t?`${t}

${n}
${r.trim()}`:r.trim()},d=e=>{const{original:r,record:t}=i(e);return t??r},g=e=>i(e).record!==null;export{l as D,d as g,g as h,m as w};
