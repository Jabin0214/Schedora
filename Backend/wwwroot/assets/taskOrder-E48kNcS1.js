const d=(e,t)=>!e.scheduledAt||!t.scheduledAt?+!e.scheduledAt-+!t.scheduledAt:new Date(e.scheduledAt).getTime()-new Date(t.scheduledAt).getTime();export{d as b};
