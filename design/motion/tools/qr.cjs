const fs = require("fs");
const n=21; let s=107;
const rand=()=>{s=(s*1664525+1013904223)>>>0;return (s>>>24)&1;};
const rects=[]; const inF=(r,c)=>(r<7&&c<7)||(r<7&&c>=n-7)||(r>=n-7&&c<7);
const finder=(ox,oy)=>{rects.push('<rect x="'+ox+'" y="'+oy+'" width="7" height="7" fill="#111612"/>');rects.push('<rect x="'+(ox+1)+'" y="'+(oy+1)+'" width="5" height="5" fill="#fff"/>');rects.push('<rect x="'+(ox+2)+'" y="'+(oy+2)+'" width="3" height="3" fill="#111612"/>');};
finder(0,0);finder(n-7,0);finder(0,n-7);
for(let r=0;r<n;r++)for(let c=0;c<n;c++){ if(inF(r,c))continue; if(r===6||c===6){ if((r+c)%2===0)rects.push('<rect x="'+c+'" y="'+r+'" width="1" height="1" fill="#111612"/>'); continue;} if(rand())rects.push('<rect x="'+c+'" y="'+r+'" width="1" height="1" fill="#111612"/>');}
fs.writeFileSync("tools/qr.svg", '<svg width="76" height="76" viewBox="0 0 21 21" shape-rendering="crispEdges" aria-hidden="true">'+rects.join("")+"</svg>");
console.log(rects.length);
