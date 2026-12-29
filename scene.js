export function drawScene(root) {
const el = s => root.querySelector(s);
root.innerHTML = `<svg id="ls-lake-art" viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMid slice" xmlns="http://www.w3.org/2000/svg">
<defs>
<linearGradient id="ls-sky" x2="0" y2="1"><stop stop-color="var(--sky)"/><stop offset=".8" stop-color="var(--haze)"/><stop offset="1" stop-color="var(--glow)"/></linearGradient>
<linearGradient id="ls-lake" x2="0" y2="1"><stop stop-color="var(--haze)"/><stop offset=".6" stop-color="var(--water)"/><stop offset="1" stop-color="var(--near)"/></linearGradient>
<radialGradient id="ls-light"><stop stop-color="var(--glow)" stop-opacity=".63"/><stop offset="1" stop-color="var(--glow)" stop-opacity="0"/></radialGradient>
<filter id="ls-grain"><feTurbulence baseFrequency=".61" numOctaves="3" stitchTiles="stitch"/></filter>
</defs>
<path fill="url(#ls-sky)" d="M0 0H1600V590H0z"/><g id="ls-stars"/><circle cx="310" cy="303" r="269" fill="url(#ls-light)"/><circle cx="310" cy="303" r="54" fill="#fff9e8"/>
<path fill="url(#ls-lake)" d="M0 580H1600V1000H0z"/><g id="ls-terrain"/><g id="ls-bloom"/><path filter="url(#ls-grain)" opacity=".065" d="M0 0H1600V1000H0z"/>
</svg>`;
let seed=103,r=()=> (seed=seed*16807%2147483647)/2147483647
const path=(d,c,o=1)=>'<path d="'+d+'" fill="'+c+'" opacity="'+o+'"/>',dot=(x,y,r,c,o)=>'<circle cx="'+x+'" cy="'+y+'" r="'+r+'" fill="'+c+'" opacity="'+o+'"/>'
let t='',stars='',flowers=''
for(let i=0;i<320;i++)stars+=dot(r()*1600,r()*380,r()*1.5,'white',r()*.85)
el('#ls-stars').innerHTML=stars
for(let i=0;i<4;i++){
let d='M0 581',noise=0
for(let x=0;x<=1600;x+=4){noise=noise*.94+r()*7-3.5;let y=432+i*37+Math.sin(x/95+i*1.8)*44+Math.sin(x/42+i)*12+noise;d+='L'+x+' '+y}
t+=path(d+'V581Z','var(--ridge)',.24+i*.09)}
for(let i=0;i<1050;i++){let y=r()*420,x=r()*1600;t+=path('M'+x+' '+(580+y)+'h'+(r()*74+3)+'l-25 1.5Z',r()<.5?'white':'var(--near)',r()*.16)}
for(let i=0;i<185;i++){let y=r()*350;t+=path('M'+(310+(r()-.5)*(40+y*.7))+' '+(580+y)+'h'+(r()*38+4)+'l-30 2Z','var(--glow)',r()*.55)}
for(let i=0;i<5;i++){let x=422+r()*112,y=288+r()*86;t+=path('M'+x+' '+y+'q8 0 12 4 5-7 15-8-10 4-15 11-5-5-12-7','var(--near)',.74)}
function pine(x,y,h){let d='M'+x+' '+(y-h);for(let j=1;j<=9;j++){let w=h*j*.019;d+='l'+w+' '+h*.11+' -'+2*w+' 0 '+w+' -'+h*.024}return path(d+'v'+h*.24+'h-2v-'+h*.24+'Z','var(--near)')}
for(let k=0;k<3;k++){let width=[610,380,560][k],base=[591,650,1000][k],d='M0 '+base,trees=''
for(let x=0;x<width;x+=3){let y=base-(1-x/width)**1.45*[171,104,110][k]-r()*6;d+='L'+x+' '+y;trees+=pine(x,y,(r()+.3)*(k===2?170:58)*(1-x/width))}
t+='<g opacity="'+[.55,.83,1][k]+'">'+path(d+'V'+base+'Z','var(--near)')+trees+'</g>'}
el('#ls-terrain').innerHTML=t
flowers+=path('M0 75Q110 160 235 130L360 71 237 139Q120 172 0 102','#5f5161')
for(let i=0;i<490;i++){let x=r()*365,y=138-((x-154)**2)/700+(r()-.5)*65;flowers+=dot(x,y,r()*10+2,['#ffebee','#efacbe','#ffd5e1','#fff7fa'][i%4],.86)}
for(let i=0;i<75;i++)flowers+=path('M'+r()*660+' '+(165+r()*748)+'q13-7 11-13-12 1-11 13','#ffd2de',r()*.85)
el('#ls-bloom').innerHTML=flowers
}
