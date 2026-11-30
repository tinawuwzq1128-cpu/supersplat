/* eslint-disable */
// @ts-nocheck
// Splat Inspector's planar mesher (TopoGS-style: planar regions by mean-shift
// on normals + offset histograms + RANSAC, merge and prune, adjacency with
// w = exp(-(mu + sigma^2) / tau), intersection lines and three-plane corners,
// outline tracing, Douglas-Peucker, conditional half-plane trimming and ear
// clipping), its exporters and the flatten-to-plane edit, ported from the
// single-file Splat Inspector with only its state plumbing changed.

const SH_C0 = 0.28209479177387814;
const cl01 = (v) => Math.min(1, Math.max(0, v));
const hex = (c) => '#' + c.map((v) => Math.round(cl01(v) * 255).toString(16).padStart(2, '0')).join('');
const hsl2rgb = (h, s, l) => { const k = (n) => (n + h / 30) % 12, a = s * Math.min(l, 1 - l); return [0, 8, 4].map((n) => l - a * Math.max(-1, Math.min(k(n) - 3, 9 - k(n), 1))); };
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1],a[2]-b[2]],add=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],mul=(a,s)=>[a[0]*s,a[1]*s,a[2]*s];
const dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2],cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const len=a=>Math.hypot(a[0],a[1],a[2]),norm=a=>mul(a,1/(len(a)||1));
const basis=n=>{const u=norm(cross(n,Math.abs(n[0])<.9?[1,0,0]:[0,1,0]));return[u,cross(n,u)]};
const tick=()=>new Promise(r=>setTimeout(r,25));
function jacobi3(A){const a=[[A[0],A[1],A[2]],[A[1],A[3],A[4]],[A[2],A[4],A[5]]],v=[[1,0,0],[0,1,0],[0,0,1]];
 for(let sw=0;sw<50;sw++){if(a[0][1]**2+a[0][2]**2+a[1][2]**2<1e-24)break;
  for(const[p,q]of[[0,1],[0,2],[1,2]]){if(Math.abs(a[p][q])<1e-30)continue;const th=(a[q][q]-a[p][p])/(2*a[p][q]),t=(th>=0?1:-1)/(Math.abs(th)+Math.sqrt(th*th+1)),c=1/Math.sqrt(t*t+1),s=t*c;
   for(let k=0;k<3;k++){const x=a[k][p],y=a[k][q];a[k][p]=c*x-s*y;a[k][q]=s*x+c*y}
   for(let k=0;k<3;k++){const x=a[p][k],y=a[q][k];a[p][k]=c*x-s*y;a[q][k]=s*x+c*y}
   for(let k=0;k<3;k++){const x=v[k][p],y=v[k][q];v[k][p]=c*x-s*y;v[k][q]=s*x+c*y}}}
 const vals=[a[0][0],a[1][1],a[2][2]],o=[0,1,2].sort((x,y)=>vals[x]-vals[y]);return{vals:o.map(k=>vals[k]),vecs:o.map(k=>[v[0][k],v[1][k],v[2][k]])}}
function fitPlane(idx,pos){let w=0;const c=[0,0,0];for(const i of idx){c[0]+=pos[3*i];c[1]+=pos[3*i+1];c[2]+=pos[3*i+2];w++}if(!w)return null;c[0]/=w;c[1]/=w;c[2]/=w;
 const A=[0,0,0,0,0,0];for(const i of idx){const x=pos[3*i]-c[0],y=pos[3*i+1]-c[1],z=pos[3*i+2]-c[2];A[0]+=x*x;A[1]+=x*y;A[2]+=x*z;A[3]+=y*y;A[4]+=y*z;A[5]+=z*z}
 const e=jacobi3(A.map(v=>v/w)),n=norm(e.vecs[0]);return{n,c,d:dot(n,c),rms:Math.sqrt(Math.max(0,e.vals[0]))}}
function mat2quat(e1,e2,n){const m00=e1[0],m01=e2[0],m02=n[0],m10=e1[1],m11=e2[1],m12=n[1],m20=e1[2],m21=e2[2],m22=n[2],tr=m00+m11+m22;let w,x,y,z,s;
 if(tr>0){s=Math.sqrt(tr+1)*2;w=.25*s;x=(m21-m12)/s;y=(m02-m20)/s;z=(m10-m01)/s}
 else if(m00>m11&&m00>m22){s=Math.sqrt(1+m00-m11-m22)*2;w=(m21-m12)/s;x=.25*s;y=(m01+m10)/s;z=(m02+m20)/s}
 else if(m11>m22){s=Math.sqrt(1+m11-m00-m22)*2;w=(m02-m20)/s;x=(m01+m10)/s;y=.25*s;z=(m12+m21)/s}
 else{s=Math.sqrt(1+m22-m00-m11)*2;w=(m10-m01)/s;x=(m02+m20)/s;y=(m12+m21)/s;z=.25*s}const l=Math.hypot(w,x,y,z);return[w/l,x/l,y/l,z/l]}
function regionCells(reg,pos){const c=reg.cell,cells=new Map();const[u,v]=[reg.u,reg.v],o=mul(reg.n,reg.d);
 for(const i of reg.idx){const p=[pos[3*i]-o[0],pos[3*i+1]-o[1],pos[3*i+2]-o[2]],gx=Math.floor(dot(p,u)/c),gy=Math.floor(dot(p,v)/c),k=(gx+32768)*65536+(gy+32768);cells.set(k,(cells.get(k)||0)+1)}
 reg.cells=cells;return cells}
const ck=(x,y)=>(x+32768)*65536+(y+32768),cx_=k=>Math.floor(k/65536)-32768,cy_=k=>k%65536-32768;
function components(cells){const seen=new Set(),out=[];for(const k of cells.keys()){if(seen.has(k))continue;const comp=[k],st=[k];seen.add(k);
  while(st.length){const q=st.pop(),x=cx_(q),y=cy_(q);for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){const r=ck(x+dx,y+dy);if(cells.has(r)&&!seen.has(r)){seen.add(r);comp.push(r);st.push(r)}}}out.push(new Set(comp))}return out}
function makeRegion(idx,pl,mode,cell){const n=dot(pl.n,mode)<0?mul(pl.n,-1):pl.n,[u,v]=basis(n);return{idx,n,d:dot(n,pl.c),c:pl.c,rms:pl.rms,u,v,cell}}
function nearCells(reg,p,k){const o=mul(reg.n,reg.d),q=sub(p,o),gx=Math.floor(dot(q,reg.u)/reg.cell),gy=Math.floor(dot(q,reg.v)/reg.cell);
 for(let dx=-k;dx<=k;dx++)for(let dy=-k;dy<=k;dy++)if(reg.cells.has(ck(gx+dx,gy+dy)))return true;return false}
function outline(cells){// closing (dilate + erode) then trace boundary edges of the cell union; returns largest CCW loop in cell units
 const dil=new Set();for(const k of cells.keys()){const x=cx_(k),y=cy_(k);for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)dil.add(ck(x+dx,y+dy))}
 const cl=new Set();for(const k of dil){const x=cx_(k),y=cy_(k);let all=true;for(let dx=-1;dx<=1&&all;dx++)for(let dy=-1;dy<=1;dy++)if(!dil.has(ck(x+dx,y+dy))){all=false;break}if(all)cl.add(k)}
 for(const k of cells.keys())cl.add(k);
 const out=new Map(),addE=(a,b)=>{const ka=a[0]+','+a[1];if(!out.has(ka))out.set(ka,[]);out.get(ka).push(b)};
 for(const k of cl){const x=cx_(k),y=cy_(k);if(!cl.has(ck(x,y-1)))addE([x,y],[x+1,y]);if(!cl.has(ck(x+1,y)))addE([x+1,y],[x+1,y+1]);if(!cl.has(ck(x,y+1)))addE([x+1,y+1],[x,y+1]);if(!cl.has(ck(x-1,y)))addE([x,y+1],[x,y])}
 const loops=[];for(const[ka,list]of out){while(list.length){const start=ka.split(',').map(Number);let cur=list.pop();const loop=[start];let guard=0;
  while(guard++<1e6){const kc=cur[0]+','+cur[1];if(kc===ka)break;loop.push(cur);const nx=out.get(kc);if(!nx||!nx.length)break;cur=nx.pop()}loops.push(loop)}}
 let best=null,ba=0;for(const L of loops){const a=area2(L);if(a>ba){ba=a;best=L}}return best}
function area2(P){let a=0;for(let i=0;i<P.length;i++){const p=P[i],q=P[(i+1)%P.length];a+=p[0]*q[1]-q[0]*p[1]}return a/2}
function simplify(P,eps){// drop collinear, then closed Douglas-Peucker
 let Q=P.filter((p,i)=>{const a=P[(i+P.length-1)%P.length],b=P[(i+1)%P.length];return Math.abs((p[0]-a[0])*(b[1]-a[1])-(p[1]-a[1])*(b[0]-a[0]))>1e-9});if(Q.length<4)return Q;
 const dp=(pts)=>{if(pts.length<3)return pts;const a=pts[0],b=pts[pts.length-1],L=Math.hypot(b[0]-a[0],b[1]-a[1])||1e-12;let mi=0,md=-1;
  for(let i=1;i<pts.length-1;i++){const d=Math.abs((b[0]-a[0])*(a[1]-pts[i][1])-(a[0]-pts[i][0])*(b[1]-a[1]))/L;if(d>md){md=d;mi=i}}
  return md>eps?[...dp(pts.slice(0,mi+1)).slice(0,-1),...dp(pts.slice(mi))]:[a,b]};
 let far=0,fd=-1;for(let i=1;i<Q.length;i++){const d=Math.hypot(Q[i][0]-Q[0][0],Q[i][1]-Q[0][1]);if(d>fd){fd=d;far=i}}
 const A=dp(Q.slice(0,far+1)),B=dp([...Q.slice(far),Q[0]]);return[...A.slice(0,-1),...B.slice(0,-1)]}
function clipHalf(P,p0,m){const out=[],f=p=>(p[0]-p0[0])*m[0]+(p[1]-p0[1])*m[1];for(let i=0;i<P.length;i++){const a=P[i],b=P[(i+1)%P.length],fa=f(a),fb=f(b);
 if(fa>=0)out.push(a);if((fa>=0)!==(fb>=0)){const t=fa/(fa-fb);out.push([a[0]+t*(b[0]-a[0]),a[1]+t*(b[1]-a[1])])}}return out}
function earclip(P0){// clean duplicates + collinear points, then ear clipping with strict containment
 let P=P0.filter((q,i)=>{const nx=P0[(i+1)%P0.length];return Math.hypot(nx[0]-q[0],nx[1]-q[1])>1e-9});
 const cr=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
 let sc=0;for(const q of P)sc=Math.max(sc,Math.abs(q[0]),Math.abs(q[1]));const eps=1e-10*(sc*sc+1e-12);
 for(let changed=true;changed&&P.length>3;){changed=false;for(let i=0;i<P.length;i++){const a=P[(i+P.length-1)%P.length],b=P[i],c=P[(i+1)%P.length];if(Math.abs(cr(a,b,c))<=eps){P.splice(i,1);changed=true;break}}}
 const n=P.length;if(n<3)return{P,tris:[]};let idx=[...Array(n).keys()];if(area2(P)<0)idx.reverse();const tris=[];
 const inT=(p,a,b,c)=>cr(a,b,p)>eps&&cr(b,c,p)>eps&&cr(c,a,p)>eps;let guard=0;
 while(idx.length>3&&guard++<50000){let ear=-1,best=-Infinity,bestK=-1;
  for(let k=0;k<idx.length;k++){const a=idx[(k+idx.length-1)%idx.length],b=idx[k],c=idx[(k+1)%idx.length],cv=cr(P[a],P[b],P[c]);
   if(cv>best){best=cv;bestK=k}if(cv<=eps)continue;let bad=false;for(const m of idx){if(m===a||m===b||m===c)continue;if(inT(P[m],P[a],P[b],P[c])){bad=true;break}}
   if(!bad){ear=k;break}}
  const k=ear>=0?ear:bestK;const a=idx[(k+idx.length-1)%idx.length],b=idx[k],c=idx[(k+1)%idx.length];if(cr(P[a],P[b],P[c])>eps)tris.push([a,b,c]);idx.splice(k,1)}
 if(idx.length===3&&cr(P[idx[0]],P[idx[1]],P[idx[2]])>eps)tris.push(idx);return{P,tris}}
function solve3(n1,d1,n2,d2,n3,d3){const det=dot(n1,cross(n2,n3));if(Math.abs(det)<1e-6)return null;
 return mul(add(add(mul(cross(n2,n3),d1),mul(cross(n3,n1),d2)),mul(cross(n1,n2),d3)),1/det)}
async function buildMesh(D,p,useSel,busy){const S={n:D.n,nrm:D.nrm,flat:D.flat},t0=performance.now(),R=D,F=D.flags,pos=D.pos;
 await busy('1/5 Planar regions: grouping splats by normal…');
 const cand=[];for(let i=0;i<S.n;i++){if(F[i]&2)continue;if(useSel&&!(F[i]&1))continue;if(R.op[i]<.2||S.flat[i]>.35)continue;cand.push(i)}
 if(cand.length<Math.max(50,p.minPts)){throw new Error(`Too few flat, opaque splats in the input (${cand.length}). Select a larger area or lower "Min region".`)}
 // mean-shift on the sphere of normals (antipodal-symmetric)
 const st=Math.max(1,Math.floor(cand.length/30000)),smp=[];for(let k=0;k<cand.length;k+=st){const i=cand[k];smp.push(S.nrm[3*i],S.nrm[3*i+1],S.nrm[3*i+2])}
 const m=smp.length/3,cb=Math.cos(p.bw),modes=[],K=160;
 for(let k=0;k<K;k++){const z=(k+.5)/K,r=Math.sqrt(1-z*z),ph=k*2.39996323;let s=[r*Math.cos(ph),r*Math.sin(ph),z],cnt=0;
  for(let it=0;it<20;it++){const a=[0,0,0];cnt=0;for(let j=0;j<m;j++){const d=smp[3*j]*s[0]+smp[3*j+1]*s[1]+smp[3*j+2]*s[2];if(d>cb){a[0]+=smp[3*j];a[1]+=smp[3*j+1];a[2]+=smp[3*j+2];cnt++}else if(d<-cb){a[0]-=smp[3*j];a[1]-=smp[3*j+1];a[2]-=smp[3*j+2];cnt++}}
   if(!cnt)break;const ns=norm(a);const conv=dot(ns,s)>.999999;s=ns;if(conv)break}if(cnt)modes.push({n:s,cnt})}
 modes.sort((a,b)=>b.cnt-a.cnt);const dirs=[];for(const md of modes)if(md.cnt>=Math.max(20,m*.02)&&!dirs.some(q=>Math.abs(dot(q.n,md.n))>Math.cos(p.bw*.7)))dirs.push(md);
 await busy(`2/5 RANSAC planes along ${dirs.length} directions…`);
 const assigned=new Uint8Array(S.n);let regions=[];
 for(const md of dirs){const mode=md.n,G=[];for(const i of cand){if(assigned[i])continue;if(Math.abs(S.nrm[3*i]*mode[0]+S.nrm[3*i+1]*mode[1]+S.nrm[3*i+2]*mode[2])>cb)G.push(i)}
  if(G.length<p.minPts)continue;const off=G.map(i=>mode[0]*pos[3*i]+mode[1]*pos[3*i+1]+mode[2]*pos[3*i+2]);
  let mn=Infinity,mx=-Infinity;for(const d of off){if(d<mn)mn=d;if(d>mx)mx=d}let bin=p.tol;if((mx-mn)/bin>20000)bin=(mx-mn)/20000;
  const NB=Math.max(1,Math.ceil((mx-mn)/bin)+1),h=new Float64Array(NB);for(const d of off)h[Math.min(NB-1,((d-mn)/bin)|0)]++;
  const hs=h.map((v,k)=>v*2+(h[k-1]||0)+(h[k+1]||0));const peaks=[];for(let k=0;k<NB;k++)if(hs[k]>=Math.max(8,p.minPts*.15)&&hs[k]>=(hs[k-1]||0)&&hs[k]>(hs[k+1]||0))peaks.push(k);
  peaks.sort((a,b)=>hs[b]-hs[a]);
  for(const pk of peaks){const dpk=mn+(pk+.5)*bin,mem=[];for(let j=0;j<G.length;j++){const i=G[j];if(!assigned[i]&&Math.abs(off[j]-dpk)<=2*p.tol)mem.push(i)}
   if(mem.length<p.minPts)continue;
   let best={n:mode,d:dpk,cnt:0};const sub_=mem.length>4000?Array.from({length:4000},()=>mem[(Math.random()*mem.length)|0]):mem;
   for(let it=0;it<120;it++){const a=mem[(Math.random()*mem.length)|0],b=mem[(Math.random()*mem.length)|0],c=mem[(Math.random()*mem.length)|0];
    const A=[pos[3*a],pos[3*a+1],pos[3*a+2]],nn=cross(sub([pos[3*b],pos[3*b+1],pos[3*b+2]],A),sub([pos[3*c],pos[3*c+1],pos[3*c+2]],A));if(len(nn)<1e-12)continue;
    const nu=norm(nn);if(Math.abs(dot(nu,mode))<cb)continue;const dd=dot(nu,A);let cnt=0;for(const i of sub_)if(Math.abs(nu[0]*pos[3*i]+nu[1]*pos[3*i+1]+nu[2]*pos[3*i+2]-dd)<p.tol)cnt++;
    if(cnt>best.cnt)best={n:nu,d:dd,cnt}}
   const inl=mem.filter(i=>Math.abs(best.n[0]*pos[3*i]+best.n[1]*pos[3*i+1]+best.n[2]*pos[3*i+2]-best.d)<p.tol);if(inl.length<p.minPts)continue;
   const pl=fitPlane(inl,pos),reg0=makeRegion(inl,pl,mode,p.cell);const cells=regionCells(reg0,pos);
   const cellOfPt=new Map();{const o=mul(reg0.n,reg0.d);for(const i of inl){const q=[pos[3*i]-o[0],pos[3*i+1]-o[1],pos[3*i+2]-o[2]];cellOfPt.set(i,ck(Math.floor(dot(q,reg0.u)/p.cell),Math.floor(dot(q,reg0.v)/p.cell)))}}
   for(const comp of components(cells)){const ids=inl.filter(i=>comp.has(cellOfPt.get(i)));if(ids.length<p.minPts)continue;
    const pl2=fitPlane(ids,pos),reg=makeRegion(ids,pl2,mode,p.cell);regionCells(reg,pos);regions.push(reg);for(const i of ids)assigned[i]=1}}}
 await busy(`3/5 Merging and pruning ${regions.length} regions…`);
 let merged=true,guard=0;while(merged&&guard++<50){merged=false;
  outer:for(let a=0;a<regions.length;a++)for(let b=a+1;b<regions.length;b++){const A=regions[a],B=regions[b],cs=dot(A.n,B.n);
   if(Math.abs(cs)<Math.cos(p.bw/2))continue;const dB=cs<0?-B.d:B.d;if(Math.abs(A.d-dB)>p.tol)continue;
   let touch=false;for(const k of B.cells.keys()){const o=mul(B.n,B.d),pt=add(add(o,mul(B.u,(cx_(k)+.5)*B.cell)),mul(B.v,(cy_(k)+.5)*B.cell));if(nearCells(A,pt,1)){touch=true;break}}
   if(!touch)continue;const ids=[...A.idx,...B.idx],pl=fitPlane(ids,pos),reg=makeRegion(ids,pl,A.n,p.cell);regionCells(reg,pos);regions.splice(b,1);regions[a]=reg;merged=true;break outer}}
 regions=regions.filter(r=>r.idx.length>=p.minPts&&r.rms<=1.5*p.tol).sort((a,b)=>b.idx.length-a.idx.length);
 regions.forEach((r,k)=>{r.id=k;const c=[0,0,0];for(const i of r.idx)for(let q=0;q<3;q++)c[q]+=cl01(R.dc[3*i+q]);r.col=c.map(v=>v/r.idx.length);
  r.idCol=hsl2rgb((k*137.508)%360,.62,.56);r.bnd=[];const o=mul(r.n,r.d);for(const key of r.cells.keys()){const x=cx_(key),y=cy_(key);
   if(!r.cells.has(ck(x+1,y))||!r.cells.has(ck(x-1,y))||!r.cells.has(ck(x,y+1))||!r.cells.has(ck(x,y-1)))r.bnd.push(add(add(o,mul(r.u,(x+.5)*r.cell)),mul(r.v,(y+.5)*r.cell)))}});
 await busy('4/5 Adjacency, intersection lines and corners…');
 const edges=[],delta=p.adj*Math.max(p.tol,p.cell);
 for(let a=0;a<regions.length;a++)for(let b=a+1;b<regions.length;b++){const A=regions[a],B=regions[b],c12=dot(A.n,B.n);if(Math.abs(c12)>Math.cos(25*Math.PI/180))continue;
  const t=norm(cross(A.n,B.n)),den=1-c12*c12,p0=mul(add(mul(A.n,A.d-B.d*c12),mul(B.n,B.d-A.d*c12)),1/den),Bp=[];
  for(const q of A.bnd)if(Math.abs(dot(B.n,q)-B.d)<delta&&nearCells(B,q,2))Bp.push(q);
  for(const q of B.bnd)if(Math.abs(dot(A.n,q)-A.d)<delta&&nearCells(A,q,2))Bp.push(q);
  if(Bp.length<3)continue;const ds=Bp.map(q=>{const r=sub(q,p0);return len(sub(r,mul(t,dot(r,t))))}),mu=ds.reduce((s,v)=>s+v,0)/ds.length,s2=ds.reduce((s,v)=>s+(v-mu)**2,0)/ds.length;
  const ts=Bp.map(q=>dot(sub(q,p0),t)).sort((x,y)=>x-y),tmin=ts[0],tmax=ts[ts.length-1];
  if(mu>delta||tmax-tmin<2*p.cell)continue;edges.push({a,b,t,p0,tmin,tmax,mu,s2,w:Math.exp(-(mu+s2)/delta)})}
 const corners=[],snap=4*p.cell;
 for(let r=0;r<regions.length;r++){const E=edges.filter(e=>e.a===r||e.b===r);
  for(let x=0;x<E.length;x++)for(let y=x+1;y<E.length;y++){const e1=E[x],e2=E[y],j=e1.a===r?e1.b:e1.a,k=e2.a===r?e2.b:e2.a;if(j===k)continue;
   if(Math.abs(dot(e1.t,e2.t))>Math.cos(20*Math.PI/180))continue;const X=solve3(regions[r].n,regions[r].d,regions[j].n,regions[j].d,regions[k].n,regions[k].d);if(!X)continue;
   const s1=dot(sub(X,e1.p0),e1.t),s2=dot(sub(X,e2.p0),e2.t);if(s1<e1.tmin-snap||s1>e1.tmax+snap||s2<e2.tmin-snap||s2>e2.tmax+snap)continue;
   let cn=corners.find(c=>len(sub(c.p,X))<p.cell);if(!cn){cn={p:X,planes:new Set()};corners.push(cn)}[r,j,k].forEach(q=>cn.planes.add(q))}}
 for(const e of edges){for(const c of corners){if(!(c.planes.has(e.a)&&c.planes.has(e.b)))continue;const s=dot(sub(c.p,e.p0),e.t);
   if(Math.abs(s-e.tmin)<snap)e.tmin=s;else if(Math.abs(s-e.tmax)<snap)e.tmax=s}e.A=add(e.p0,mul(e.t,e.tmin));e.B=add(e.p0,mul(e.t,e.tmax))}
 await busy('5/5 Trimming plane boundaries to edges and corners…');
 for(const r of regions){const L=outline(r.cells);r.poly=[];r.tris=[];if(!L)continue;
  let P=simplify(L,.9).map(q=>[q[0]*r.cell,q[1]*r.cell]);const o=mul(r.n,r.d),to2=X=>{const q=sub(X,o);return[dot(q,r.u),dot(q,r.v)]};
  const myE=edges.filter(e=>e.a===r.id||e.b===r.id),myC=corners.filter(c=>c.planes.has(r.id)).map(c=>to2(c.p));
  const lines=myE.map(e=>{const p2=to2(e.p0),d2=[dot(e.t,r.u),dot(e.t,r.v)],l=Math.hypot(...d2)||1;return{p:p2,d:[d2[0]/l,d2[1]/l],t0:e.tmin*l,t1:e.tmax*l}});
  P=P.map(q=>{let bc=null,bd=snap;for(const c of myC){const d=Math.hypot(c[0]-q[0],c[1]-q[1]);if(d<bd){bd=d;bc=c}}if(bc)return[...bc];
   let bl=null;bd=snap;for(const ln of lines){const w=[q[0]-ln.p[0],q[1]-ln.p[1]],s=w[0]*ln.d[0]+w[1]*ln.d[1];if(s<ln.t0-snap||s>ln.t1+snap)continue;const pr=[ln.p[0]+ln.d[0]*s,ln.p[1]+ln.d[1]*s],d=Math.hypot(pr[0]-q[0],pr[1]-q[1]);if(d<bd){bd=d;bl=pr}}return bl||q});
  const cen=to2(r.c),cc=[...r.cells.keys()].map(k=>[(cx_(k)+.5)*r.cell,(cy_(k)+.5)*r.cell]);
  for(const ln of lines){let mm=[-ln.d[1],ln.d[0]];if((cen[0]-ln.p[0])*mm[0]+(cen[1]-ln.p[1])*mm[1]<0)mm=[-mm[0],-mm[1]];
   // trim only where the plane lies on one side of the intersection line (e.g. a wall above a floor), not where the line crosses its interior
   let other=0;for(const q of cc)if((q[0]-ln.p[0])*mm[0]+(q[1]-ln.p[1])*mm[1]<-r.cell)other++;if(other<=cc.length*.04)P=clipHalf(P,ln.p,mm)}
  P=P.filter((q,i)=>{const nx=P[(i+1)%P.length];return Math.hypot(nx[0]-q[0],nx[1]-q[1])>1e-9});if(P.length<3)continue;
  const ec=earclip(P);P=ec.P;r.poly2=P;r.poly=P.map(q=>add(add(o,mul(r.u,q[0])),mul(r.v,q[1])));r.tris=ec.tris;r.area=Math.abs(area2(P))}
 const used=regions.reduce((s,r)=>s+r.idx.length,0);
 return{regions:regions.filter(r=>r.tris&&r.tris.length),edges,corners,params:p,cand:cand.length,used,ms:performance.now()-t0,src:D.label}}
const CRC=new Uint32Array(256).map((_,n)=>{let c=n;for(let k=0;k<8;k++)c=c&1?0xEDB88320^(c>>>1):c>>>1;return c>>>0});
function crc32(u){let c=0xFFFFFFFF;for(let i=0;i<u.length;i++)c=CRC[(c^u[i])&255]^(c>>>8);return(c^0xFFFFFFFF)>>>0}
function zip(files){const enc=new TextEncoder(),parts=[],cen=[];let off=0;
 for(const f of files){const nm=enc.encode(f.name),d=typeof f.data==='string'?enc.encode(f.data):f.data,crc=crc32(d),h=new DataView(new ArrayBuffer(30));
  [[0,0x04034b50,4],[4,20,2],[6,0,2],[8,0,2],[10,0,2],[12,33,2],[14,crc,4],[18,d.length,4],[22,d.length,4],[26,nm.length,2],[28,0,2]].forEach(([o,v,s])=>s===4?h.setUint32(o,v,true):h.setUint16(o,v,true));
  parts.push(h.buffer,nm,d);const c=new DataView(new ArrayBuffer(46));
  [[0,0x02014b50,4],[4,20,2],[6,20,2],[8,0,2],[10,0,2],[12,0,2],[14,33,2],[16,crc,4],[20,d.length,4],[24,d.length,4],[28,nm.length,2],[30,0,2],[32,0,2],[34,0,2],[36,0,2],[38,0,4],[42,off,4]].forEach(([o,v,s])=>s===4?c.setUint32(o,v,true):c.setUint16(o,v,true));
  cen.push(c.buffer,nm);off+=30+nm.length+d.length}
 const cs=cen.reduce((s,b)=>s+b.byteLength,0),e=new DataView(new ArrayBuffer(22));
 [[0,0x06054b50,4],[4,0,2],[6,0,2],[8,files.length,2],[10,files.length,2],[12,cs,4],[16,off,4],[20,0,2]].forEach(([o,v,s])=>s===4?e.setUint32(o,v,true):e.setUint16(o,v,true));
 return new Blob([...parts,...cen,e.buffer],{type:'application/zip'})}
function meshFiles(M){const f=v=>v.map(x=>x.toFixed(6)).join(' ');let obj=`# Planar model (TopoGS-style structural assembly) from Splat Inspector\n# source: ${M.src}\nmtllib planar_mesh.mtl\n`,mtl='',vi=1;
 M.regions.forEach((r,k)=>{mtl+=`newmtl plane_${k+1}\nKd ${f(r.col)}\n\n`;obj+=`o plane_${k+1}\nusemtl plane_${k+1}\n`;for(const q of r.poly)obj+=`v ${f(q)}\n`;obj+=`vn ${f(r.n)}\n`;
  const vn=k+1;for(const t of r.tris)obj+=`f ${t.map(x=>`${vi+x}//${vn}`).join(' ')}\n`;vi+=r.poly.length});
 if(M.edges.length){obj+='o intersection_edges\n';for(const e of M.edges){obj+=`v ${f(e.A)}\nv ${f(e.B)}\nl ${vi} ${vi+1}\n`;vi+=2}}
 if(M.corners.length){obj+='o corners\n';for(const c of M.corners){obj+=`v ${f(c.p)}\np ${vi}\n`;vi++}}
 const js={source:M.src,method:'TopoGS-style planar structure (planar regions, adjacency, intersection lines, corners, trimmed boundaries)',params:{...M.params,bw_deg:M.params.bw*180/Math.PI},
  planes:M.regions.map((r,k)=>({id:k+1,normal:r.n,offset:r.d,centroid:r.c,polygon:r.poly,area:r.area,splats:r.idx.length,rms:r.rms,colour:hex(r.col)})),
  edges:M.edges.map(e=>({planes:[e.a+1,e.b+1].map(i=>M.regions.findIndex(r=>r.id===i-1)+1),from:e.A,to:e.B,mu:e.mu,sigma2:e.s2,weight:e.w})),
  corners:M.corners.map(c=>({position:c.p,planes:[...c.planes].map(i=>M.regions.findIndex(r=>r.id===i)+1)}))};
 return[{name:'planar_mesh.obj',data:obj},{name:'planar_mesh.mtl',data:mtl},{name:'structure.json',data:JSON.stringify(js,null,1)}]}
function meshSplatFile(M,meshCol,name){const cell=M.params.cell;let h=cell*.5;
 const area=M.regions.reduce((t,r)=>t+(r.area||0),0);if(area/(h*h)>2e6)h=Math.sqrt(area/2e6);
 const inPoly=(P,x,y)=>{let c=false;for(let i=0,j=P.length-1;i<P.length;j=i++){const a=P[i],b=P[j];if((a[1]>y)!==(b[1]>y)&&x<(b[0]-a[0])*(y-a[1])/(b[1]-a[1])+a[0])c=!c}return c};
 const rows=[];const push=(p,sc,q,c,a)=>rows.push([p,sc,q,c,a]);
 for(const r of M.regions){const P=r.poly2;if(!P||P.length<3)continue;let x0=Infinity,y0=Infinity,x1=-Infinity,y1=-Infinity;for(const q of P){x0=Math.min(x0,q[0]);y0=Math.min(y0,q[1]);x1=Math.max(x1,q[0]);y1=Math.max(y1,q[1])}
  const o=mul(r.n,r.d),q=mat2quat(r.u,r.v,r.n),c=meshCol==='ids'?r.idCol:r.col;
  for(let y=y0+h/2;y<y1;y+=h)for(let x=x0+h/2;x<x1;x+=h)if(inPoly(P,x,y))push(add(add(o,mul(r.u,x)),mul(r.v,y)),[h*.95,h*.95,h*.04],q,c,.97)}
 const ec=[.49,.77,1],w=h*.12;
 for(const e of M.edges){const t=e.t,[a,b]=basis(t),q=mat2quat(t,a,b),L=len(sub(e.B,e.A)),k=Math.max(1,Math.round(L/h));for(let i=0;i<k;i++)push(add(e.A,mul(t,(i+.5)*L/k)),[L/k*.7,w,w],q,ec,1)}
 for(const c of M.corners){push(c.p,[w*2.5,w*2.5,w*2.5],[1,0,0,0],[1,1,1],1)}
 const nC=15,props=['x','y','z','nx','ny','nz','f_dc_0','f_dc_1','f_dc_2',...Array.from({length:3*nC},(_,j)=>'f_rest_'+j),'opacity','scale_0','scale_1','scale_2','rot_0','rot_1','rot_2','rot_3'],st=props.length;
 const hdr=`ply\nformat binary_little_endian 1.0\ncomment planar model from Splat Inspector (TopoGS-style), planes as flat Gaussians\nelement vertex ${rows.length}\n${props.map(p=>'property float '+p).join('\n')}\nend_header\n`,out=new Float32Array(rows.length*st);
 rows.forEach(([p,sc,q,c,al],i)=>{const b=i*st;out[b]=p[0];out[b+1]=p[1];out[b+2]=p[2];for(let k=0;k<3;k++)out[b+6+k]=(c[k]-.5)/SH_C0;const o2=b+9+3*nC;
  out[o2]=Math.log(al/(1-al+1e-6));for(let k=0;k<3;k++)out[o2+1+k]=Math.log(Math.max(sc[k],1e-12));for(let k=0;k<4;k++)out[o2+4+k]=q[k]});
 const he=new TextEncoder().encode(hdr),u=new Uint8Array(he.length+out.byteLength);u.set(he);u.set(new Uint8Array(out.buffer),he.length);return{name:name+'_planar_mesh_splats.ply',data:u,count:rows.length}}

// flatten the given splats onto their best-fit plane (in place on D's arrays):
// centres projected onto the plane, each gaussian's in-plane covariance kept
// and its thickness set to 2% of its smaller in-plane axis
function flattenToPlane(D,idx){const R=D,pl=fitPlane(idx,R.pos);if(!pl)return null;const n=pl.n,[a,b]=basis(n);
 for(const i of idx){const p=[R.pos[3*i],R.pos[3*i+1],R.pos[3*i+2]],dd=dot(n,p)-pl.d;R.pos.set(sub(p,mul(n,dd)),3*i);
  const w=R.rot[4*i],x=R.rot[4*i+1],y=R.rot[4*i+2],z=R.rot[4*i+3],s=[R.scale[3*i],R.scale[3*i+1],R.scale[3*i+2]];
  const r=[1-2*(y*y+z*z),2*(x*y+w*z),2*(x*z-w*y),2*(x*y-w*z),1-2*(x*x+z*z),2*(y*z+w*x),2*(x*z+w*y),2*(y*z-w*x),1-2*(x*x+y*y)];
  const M=r.map((v,k)=>v*s[(k/3)|0]);
  const Sg=[[M[0]*M[0]+M[3]*M[3]+M[6]*M[6],M[0]*M[1]+M[3]*M[4]+M[6]*M[7],M[0]*M[2]+M[3]*M[5]+M[6]*M[8]],[0,M[1]*M[1]+M[4]*M[4]+M[7]*M[7],M[1]*M[2]+M[4]*M[5]+M[7]*M[8]],[0,0,M[2]*M[2]+M[5]*M[5]+M[8]*M[8]]];
  Sg[1][0]=Sg[0][1];Sg[2][0]=Sg[0][2];Sg[2][1]=Sg[1][2];
  const mv=(A,v)=>[dot(A[0],v),dot(A[1],v),dot(A[2],v)],saa=dot(a,mv(Sg,a)),sab=dot(a,mv(Sg,b)),sbb=dot(b,mv(Sg,b));
  const tr=(saa+sbb)/2,df=Math.sqrt(((saa-sbb)/2)**2+sab*sab),l1=tr+df,l2=Math.max(tr-df,1e-14),th=.5*Math.atan2(2*sab,saa-sbb);
  const e1=add(mul(a,Math.cos(th)),mul(b,Math.sin(th))),e2=cross(n,e1),s1=Math.sqrt(Math.max(l1,1e-14)),s2=Math.sqrt(l2);
  R.rot.set(mat2quat(e1,e2,n),4*i);R.scale.set([s1,s2,Math.min(s1,s2)*.02],3*i)}
 return pl}

export { buildMesh, meshFiles, meshSplatFile, zip, flattenToPlane, hex, hsl2rgb, SH_C0 };
