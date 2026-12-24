# npz bakes -> raw streams for tools/encode.mjs
import sys,json,numpy as np
name,src,out=sys.argv[1:4]
def oct(n):
    n=n/np.abs(n).sum(1,keepdims=True);x,y,z=n.T;s=lambda a:np.where(a>=0,1,-1)
    return np.stack([np.where(z>=0,x,(1-np.abs(y))*s(x)),np.where(z>=0,y,(1-np.abs(x))*s(y))],1)
def clean(F,N,S,A):
    # scanner pits: a vertex far darker than its ring, or facing against its surroundings, takes its neighbours' value
    import scipy.sparse as sp
    n=len(N);e=np.concatenate([F[:,[0,1]],F[:,[1,2]],F[:,[2,0]]]);e=np.concatenate([e,e[:,::-1]]);M=sp.csr_matrix((np.ones(len(e),np.float32),(e[:,0],e[:,1])),(n,n));M=sp.diags(1/np.maximum(np.asarray(M.sum(1)).ravel(),1)).astype(np.float32)@M
    A=A.copy();N=N.copy();W=A
    for _ in range(6):W=M@W
    bad=A[:,0]<W[:,0]-.22;A[bad]=W[bad];flip=(N*S).sum(1)<.35;N[flip]=S[flip];print(name,'pits',bad.sum(),'turned',flip.sum());return N,A
for lod in('lo','md','hi'):
    z=np.load(f'{src}/b_{name}_{lod}.npz');V,F,N,S,A,C=[z[k] for k in 'VFNSAC'];lo=V.min(0);N,A=clean(F,N,S,A);ext=float((V.max(0)-lo).max())
    bits=14;q=2**bits-1
    P=np.zeros(len(V),dtype=[('p','<u2',3),('a','u1',2)]);P['p']=np.round((V-lo)/ext*q);P['a']=np.round(A.clip(0,1)*127)*2
    M=np.zeros((len(V),4),'<i2');M[:,:2]=np.round(oct(N)*2047)*16;M[:,2:]=np.round(oct(S)*1023)*32
    col=len(C)>0;c=np.zeros((len(V),4),'u1')
    if col:c[:,:3]=np.round((C.clip(0,1)**(1/2.2))*127)*2
    b=f'{out}/{name}_{lod}';P.tofile(b+'.p');M.tofile(b+'.n');c.tofile(b+'.c');F.astype('<u4').tofile(b+'.i')
    json.dump(dict(v=len(V),i=int(F.size),min=[float(x) for x in lo],max=[float(x) for x in V.max(0)],scale=ext/q,color=col),open(b+'.json','w'))
