"""Intermittent fasting timer (see services/fasting_service.py)."""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session

from app.database import get_db
from app.models import User
from app.schemas.lifestyle import FastEditIn, FastEndIn, FastStartIn
from app.services import fasting_service as svc
from app.services.auth_service import require_profile

router = APIRouter(prefix="/fasting", tags=["fasting"])


def _call(fn, *a, **kw):
    try:
        return fn(*a, **kw)
    except svc.FastError as e:
        raise HTTPException(e.status, e.message) from None


@router.get("")
def overview(user: User = Depends(require_profile), db: Session = Depends(get_db)):
    """The fast in progress (if any), recent fasts and 30-day stats."""
    return svc.overview(db, user.id)


@router.post("/start", status_code=201)
def start(body: FastStartIn, user: User = Depends(require_profile), db: Session = Depends(get_db)):
    _call(svc.start, db, user.id, body.target_hours, body.started_at)
    return svc.overview(db, user.id)


@router.post("/end")
def end(body: FastEndIn | None = None, user: User = Depends(require_profile), db: Session = Depends(get_db)):
    _call(svc.end, db, user.id, body.ended_at if body else None)
    return svc.overview(db, user.id)


@router.patch("/{fast_id}")
def edit(fast_id: int, body: FastEditIn, user: User = Depends(require_profile), db: Session = Depends(get_db)):
    _call(svc.update, db, user.id, fast_id, body.started_at, body.ended_at, body.target_hours)
    return svc.overview(db, user.id)


@router.delete("/{fast_id}", status_code=204)
def delete(fast_id: int, user: User = Depends(require_profile), db: Session = Depends(get_db)):
    _call(svc.delete, db, user.id, fast_id)
