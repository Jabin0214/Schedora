const e="【检查记录】",i=n=>{const r=n.trim(),t=r.indexOf(e);return t>=0?{original:r.slice(0,t).trim(),record:r.slice(t+e.length).trim()}:/^\W*General Notes\b/i.test(r)?{original:"",record:r}:{original:r,record:null}},o=(n,r)=>{const{original:t}=i(n);return t?`${t}

${e}
${r.trim()}`:r.trim()},s=n=>{const{original:r,record:t}=i(n);return t??r},c=n=>i(n).record!==null;export{s as g,c as h,o as w};
