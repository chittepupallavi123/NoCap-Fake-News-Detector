from fastapi import FastAPI, HTTPException
from pydantic import BaseModel, Field
from threading import Lock
import re
app=FastAPI(); model=None; lock=Lock()
class Request(BaseModel):
    claim:str=Field(min_length=8,max_length=500)
    excerpts:list[str]=Field(max_length=8)
@app.get('/health')
def health(): return {'loaded':model is not None}
@app.post('/evaluate')
def evaluate(req:Request):
    global model
    try:
        with lock:
            if model is None:
                from sentence_transformers import CrossEncoder
                model=CrossEncoder('cross-encoder/nli-deberta-v3-small',device='cpu',max_length=512,trust_remote_code=False)
            import torch
            out=[]
            for text in req.excerpts:
                sentences=[s for s in re.split(r'(?<=[.!?])\s+',text[:6000]) if 25<=len(s)<=1200][:30]
                if not sentences: out.append({'kind':'inconclusive','excerpt':''});continue
                scores=model.predict([(s,req.claim) for s in sentences],activation_fn=torch.nn.Identity(),apply_softmax=True,batch_size=8)
                # Default model documented order: contradiction, entailment, neutral.
                support=[(float(p[1]),s) for p,s in zip(scores,sentences) if p[1]>=.92]
                oppose=[(float(p[0]),s) for p,s in zip(scores,sentences) if p[0]>=.97 and len(set(re.findall(r'\w{4,}',s.lower())) & set(re.findall(r'\w{4,}',req.claim.lower())))>=2]
                kind='supporting' if support and not oppose else 'contradicting' if oppose and not support else 'inconclusive'
                out.append({'kind':kind,'excerpt':max(support if kind=='supporting' else oppose)[1] if kind!='inconclusive' else ''})
            return {'results':out}
    except Exception as e:
        print(str(e),flush=True);raise HTTPException(503,'Local inference unavailable') from e
