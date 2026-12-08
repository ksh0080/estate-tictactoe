'use strict';

const buildingSymbolPaths=['M-30 -18 H30 V-12 H27 V18 H5 V5 H-5 V18 H-27 V-12 H-30Z M-21 -6 H-8 V5 H-21Z M8 -6 H21 V5 H8Z','M-19 -30 H19 V30 H-19Z M-12 -23 H-3 V-16 H-12Z M3 -23 H12 V-16 H3Z M-12 -10 H-3 V-3 H-12Z M3 -10 H12 V-3 H3Z M-12 3 H-3 V10 H-12Z M3 3 H12 V10 H3Z M-12 16 H-3 V23 H-12Z M3 16 H12 V23 H3Z','M-24 -25 H24 L30 -8 H-30Z M-17 -22 H-10 L-13 -11 H-21Z M-3 -22 H4 L5 -11 H-4Z M12 -22 H18 L23 -11 H14Z M-25 0 H25 V25 H-25Z M-18 6 H3 V18 H-18Z M10 6 H19 V25 H10Z','M-30 -5 L0 -30 L30 -5 H24 V30 H-24 V-5Z M-17 0 H-4 V13 H-17Z M7 8 H18 V30 H7Z'];
function rect(x,y,w,h,r,fill,stroke='none',sw=1){return `<rect x="${x}" y="${y}" width="${w}" height="${h}" rx="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`}
function circle(x,y,r,fill,stroke='none',sw=1){return `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${stroke}" stroke-width="${sw}"/>`}
function coin(x,y,r,type,level=0,stopped=false){let normal=type===0,face=normal?'#E7E4D9':'#5D8067',edge=normal?'#AAA79B':'#45634F',ink=normal?'#626D65':'#F3EDDA';if(stopped){face=normal?'#C8C8C1':'#969C93';edge=normal?'#999B94':'#737970';ink=normal?'#777B75':'#D9DCD7'}let numeral=!normal&&level?['','I','II','III'][level]:'';return `<g transform="translate(${x} ${y})">${circle(0,r*.125,r,edge)}${circle(0,0,r,face)}${circle(0,0,r*.9,'none',edge,r*.03)}<path d="${buildingSymbolPaths[type]}" transform="translate(0 ${numeral?-r*.15:0}) scale(${2*r*(normal?.55:.5)/60})" fill="${ink}" fill-rule="evenodd"/>${numeral?`<text y="${r*.65}" text-anchor="middle" font-size="${r*.32}" font-weight="700" fill="${ink}">${numeral}</text>`:''}${stopped?`<g opacity=".9">${rect(-7,-9,14,18,3,'#39433B')}${rect(-4,-5,2.5,10,0,'#F8F7EA')}${rect(1.5,-5,2.5,10,0,'#F8F7EA')}</g>`:''}</g>`}

function boardFrame() {
  return rect(0,5,320,320,6,'#947959')+rect(0,0,320,320,6,'#CFB48D');
}
function boardSlot() {
  return rect(0,0,100,100,4,'#9D805B')+rect(1,2,98,98,4,'#BFA17A');
}
function ownershipTile(owner) {
  const face=owner===1?'#B6D0E1':'#E1BDA5', edge=owner===1?'#658CA7':'#B17D60';
  return rect(0,3.5,100,100,4,edge)+rect(0,0,100,100,4,face)+rect(6,6,88,88,3,'none',edge,.8)
    +rect(9,9,82,82,2,'none',owner===1?'#EDF5F9':'#FAEEE5',.8);
}
const statusColors={A:'#91B18A',B:'#E5CA82',C:'#DCA16E',D:'#B9766D'};
function gradeSymbol(status) {
  return '<g class="management-grade">'+circle(85,15,11,statusColors[status],'#727C6F',.7)
    +`<text x="85" y="19" text-anchor="middle" font-size="12" font-weight="700" fill="#39433B">${status}</text></g>`;
}
function maintenanceSymbol() {
  return '<g class="management-complete"><circle cx="15" cy="82" r="9" fill="#F8F5EB" stroke="#41634D" stroke-width="1.5"/><path d="M11 82L14 85L19 78" fill="none" stroke="#41634D" stroke-width="2"/></g>';
}
function listingSymbol() {
  return rect(4,81,30,15,2,'#FFF6E4','#9E8061',.8)
    +'<text x="19" y="91.5" text-anchor="middle" font-size="9" fill="#98634C">매물</text>';
}

function workToken(amount) {
  return `<span class="gp2-work" data-used="${!amount}"><svg viewBox="0 0 28 32" aria-hidden="true"><path class="work-face" d="M14 1 27 8.5v15L14 31 1 23.5v-15Z"/>
    ${amount?'<path class="work-tool" d="M22 6a6 6 0 0 0-7 7L6 22a2 2 0 0 0 3 3l9-9a6 6 0 0 0 7-7l-4 4-3-3Z"/>':''}</svg>${amount}/1</span>`;
}
