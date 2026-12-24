import sys,time,numpy as np
sys.path.insert(0,'tools')
from prev import vn
from embreex import rtcore_scene as rs
from embreex.mesh_construction import TriangleMesh
from scipy.spatial import cKDTree
import scipy.sparse as sp
from PIL import Image
Image.MAX_IMAGE_PIXELS=None
CFG={'zenobia':('t_zenobia-in-chains',1.124,'h','z180',None),
'waterston':('helen',.302,'h','y',"dl/helen/x/saam_1983_95_181-waterson-polish-2026material_0.png"),
'arrow':('arrow2',.545,'h','y',"dl/arrow2/x/saam_1983_95_179-old_arrow_maker-polish-meshdrsaam_1983_95_179_001-polish-001_u1_v1.png"),
'tecumseh':('tecumseh',1.972,'w','y',"dl/tecumseh/x/saam_1916_8_1-dying_tecumseh-polish-001_u1_v1_2D_View.tif")}
name=sys.argv[1];src,size,ax,up,tex=CFG[name];t0=time.time()
def log(*a):print(name,round(time.time()-t0),*a,flush=True)
a=np.fromfile(f'bin/{src}.bin',np.uint8);nv,nf,uv=[int(x) for x in a[:12].view(np.uint32)]
HV=a[12:12+12*nv].view(np.float32).reshape(-1,3).copy();HF=a[12+12*nv:12+12*nv+12*nf].view(np.uint32).reshape(-1,3).astype(np.int32)
def orient(V):
    if up=='z180':V=np.stack([-V[:,0],V[:,2],V[:,1]],1)
    return V.copy()
HV=orient(HV);lo,hi=HV.min(0),HV.max(0);s=size/((hi-lo)[1] if ax=='h' else (hi-lo)[0]);c=np.array([(lo[0]+hi[0])/2,lo[1],(lo[2]+hi[2])/2],np.float32)
def norm(V):return ((V-c)*s).astype(np.float32)
HV=norm(HV);HN=vn(HV,HF);log('hi normals')
HC=None
if tex:
    UV=a[12+12*nv+12*nf:].view(np.float32).reshape(-1,2);im=np.asarray(Image.open(tex).convert('RGB').resize((4096,4096),Image.BOX));H,W=im.shape[:2]
    cu=UV%1;px=im[((1-cu[:,1])*H).astype(int).clip(0,H-1),(cu[:,0]*W).astype(int).clip(0,W-1)].astype(np.float32)
    px=(px/255)**2.2;fl=HF.reshape(-1);cnt=np.bincount(fl,minlength=nv);HC=np.stack([np.bincount(fl,px[:,k],nv)/np.maximum(cnt,1) for k in range(3)],1).astype(np.float32)
    del px,UV,cu;log('colour',np.median(HC,0))
tree=cKDTree(HV);log('tree')
occ=None
def smooth(F,n,X,it):
    e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]);e=np.concatenate([e,e[:,::-1]])
    A=sp.csr_matrix((np.ones(len(e),np.float32),(e[:,0],e[:,1])),(n,n))+sp.eye(n,dtype=np.float32,format='csr')
    D=sp.diags(1/np.asarray(A.sum(1)).ravel()).astype(np.float32);M=(D@A).tocsr()
    for _ in range(it):X=M@X
    return X
unit=lambda n:n/(np.linalg.norm(n,axis=1,keepdims=True)+1e-12)
for lod,k in (('md','360k'),('lo','110k'),('hi','1100k' if name!='zenobia' else '1400k')):
    z=np.load(f'bin/{src}_{k}.npz');V=norm(orient(z['V']));F=z['F']
    if len(V)>=.99*nv:N=HN[tree.query(V,k=1,workers=4)[1]];C=None
    else:
        d,i=tree.query(V,k=6 if lod=='hi' else 14,workers=4);N=unit(HN[i].sum(1));C=HC[i].mean(1) if HC is not None else None
    edge=np.median(np.linalg.norm(V[F[:,0]]-V[F[:,1]],axis=1))
    R=.0035*(size/.6)**.5   # blur radius of the sub-surface normal, metres
    it=int(min(160,max(2,1.5*(R/edge)**2)));Ns=unit(smooth(F,len(V),N,it));log(lod,len(V),len(F),'edge mm',edge*1000,'it',it)
    if occ is None:
        occ=rs.EmbreeScene();TriangleMesh(occ,V,F);q=4*size
        TriangleMesh(occ,np.array([[-q,-.001,-q],[q,-.001,-q],[q,-.001,q],[-q,-.001,q]],np.float32),np.array([[0,1,2],[0,2,3]],np.int32))
    rng=np.random.default_rng(1);ao=np.zeros(len(V));th=np.zeros(len(V));n=len(V);T=unit(np.cross(N,np.where(np.abs(N[:,:1])>.7,[[0,1.,0]],[[1.,0,0]])));B=np.cross(N,T)
    K,KT=72,20;eps=size*.0012;far=size*.45;g=2.39996
    def ray(k,K,inv,spread=1):
        r=np.sqrt((k+rng.random(n))/K*spread);p=g*k+rng.random(n)*6.28*.25;zc=np.sqrt(1-r*r);return ((T*(r*np.cos(p))[:,None]+B*(r*np.sin(p))[:,None])+N*zc[:,None]*(-1 if inv else 1)).astype(np.float32)
    O=(V+N*eps).astype(np.float32)
    for k in range(K):
        t=occ.run(O,ray(k,K,False),output=1);ao+=np.where(t['primID']<0,1,np.clip(t['tfar']/far,0,1)**.7)
    O=(V-N*eps).astype(np.float32)
    for k in range(KT):
        t=occ.run(O,ray(k,KT,True,.6),output=1);d=np.where(t['primID']<0,.0,t['tfar']);th+=np.exp(-d/.011)*(t['primID']>=0)
    X=smooth(F,n,np.stack([ao/K,th/KT],1).astype(np.float32),2);log('rays')
    if C is None and HC is not None:C=HC[tree.query(V,k=1,workers=4)[1]]
    np.savez(f'bin/b_{name}_{lod}.npz',V=V,F=F,N=N.astype(np.float32),S=Ns.astype(np.float32),A=X,C=C if C is not None else np.zeros((0,3)))
log('done')
