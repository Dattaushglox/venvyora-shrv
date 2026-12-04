"""
ML feature template. Copy to my_feature.py (underscores, not hyphens) and edit.
Mounted at /my_feature  →  browser calls /api/ml/my_feature/<route>.
"""
from fastapi import APIRouter
from pydantic import BaseModel

router = APIRouter()


class EchoReq(BaseModel):
    values: list[float]


@router.post("/stats")
def stats(req: EchoReq):
    n = len(req.values) or 1
    return {"count": len(req.values), "mean": sum(req.values) / n}
