const i="【检查记录】",e=n=>{const t=n.trim(),r=t.indexOf(i);return r>=0?{original:t.slice(0,r).trim(),record:t.slice(r+i.length).trim()}:/^\W*General Notes\b/i.test(t)?{original:"",record:t}:{original:t,record:null}},o=(n,t)=>{const{original:r}=e(n);return r?`${r}

${i}
${t.trim()}`:t.trim()},s=n=>{const{original:t,record:r}=e(n);return r??t};export{s as g,o as w};
