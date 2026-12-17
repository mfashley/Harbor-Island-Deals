import os
from datetime import date, datetime, timedelta, timezone
from typing import Optional

import re
import bcrypt
import cv2
import jwt
import numpy as np
from fastapi import Cookie, Depends, FastAPI, File, Form, HTTPException, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel, EmailStr, Field, HttpUrl, TypeAdapter, ValidationError
from sqlalchemy import Boolean, Date, DateTime, ForeignKey, String, Text, create_engine, Integer
from sqlalchemy.orm import DeclarativeBase, Mapped, Session, mapped_column, sessionmaker
from PIL import ImageOps

import asyncio
import contextlib
from contextlib import asynccontextmanager

import uuid
from pathlib import Path

from fastapi.staticfiles import StaticFiles

import io

from PIL import Image, ImageOps

from sqlalchemy import UniqueConstraint
from sqlalchemy.exc import IntegrityError

import collector

SECRET_KEY = os.getenv("SECRET_KEY", "dev-only-change-me")
ALGORITHM = "HS256"
TOKEN_HOURS = 24
COOKIE_NAME = "access_token"
PROD = os.getenv("PRODUCTION") == "1"

# ---------- Database ----------
DATABASE_URL = os.getenv("DATABASE_URL", "sqlite:///./app.db")
for old in ("postgres://", "postgresql://"):
    if DATABASE_URL.startswith(old):
        DATABASE_URL = "postgresql+psycopg2://" + DATABASE_URL[len(old):]
connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=connect_args, pool_pre_ping=True)
SessionLocal = sessionmaker(bind=engine, autoflush=False)


class Base(DeclarativeBase):
    pass


class User(Base):
    __tablename__ = "users"
    id: Mapped[int] = mapped_column(primary_key=True)
    name: Mapped[str] = mapped_column(String(100))
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True)
    password_hash: Mapped[str] = mapped_column(String(255))
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False, server_default="0")

class Deal(Base):
    __tablename__ = "deals"
    id: Mapped[int] = mapped_column(primary_key=True)
    title: Mapped[str] = mapped_column(String(150))
    is_active: Mapped[bool] = mapped_column(Boolean, default=True, server_default="1")
    url: Mapped[str] = mapped_column(String(2048))
    expires_on: Mapped[Optional[date]] = mapped_column(Date, nullable=True)
    source: Mapped[str] = mapped_column(String(10))  # "link" or "qr"
    submitted_by: Mapped[int] = mapped_column(ForeignKey("users.id"))
    retailer: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    offer: Mapped[Optional[str]] = mapped_column(String(200), nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )
    photo_taken_at: Mapped[Optional[datetime]] = mapped_column(DateTime, nullable=True)
    camera_model: Mapped[Optional[str]] = mapped_column(String(100), nullable=True)
    file_size: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    image_width: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    image_height: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)

class Feedback(Base):
    __tablename__ = "feedback"
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"))
    message: Mapped[str] = mapped_column(Text)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )
class Favorite(Base):
    __tablename__ = "favorites"
    __table_args__ = (UniqueConstraint("user_id", "deal_id"),)  # one save per user per deal
    id: Mapped[int] = mapped_column(primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id"), index=True)
    deal_id: Mapped[int] = mapped_column(ForeignKey("deals.id"), index=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime, default=lambda: datetime.now(timezone.utc)
    )    


Base.metadata.create_all(engine)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# ---------- Schemas ----------
class RegisterIn(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=72)  # bcrypt limit is 72 bytes


class LoginIn(BaseModel):
    email: EmailStr
    password: str

class DealIn(BaseModel):
    title: str = Field(min_length=1, max_length=150)
    url: HttpUrl  # rejects anything that isn't a valid http(s) URL
    expires_on: date | None = None


class FeedbackIn(BaseModel):
    message: str = Field(min_length=1, max_length=2000)


MAX_QR_BYTES = 5 * 1024 * 1024
MAX_PHOTO_BYTES = 5 * 1024 * 1024
UPLOAD_DIR = Path(__file__).parent / "uploads"
UPLOAD_DIR.mkdir(exist_ok=True)

SUPABASE_URL = os.getenv("SUPABASE_URL")
SUPABASE_KEY = os.getenv("SUPABASE_SERVICE_KEY")
supabase = None
if SUPABASE_URL and SUPABASE_KEY:
    from supabase import create_client
    supabase = create_client(SUPABASE_URL, SUPABASE_KEY)
MIME = {".jpg": "image/jpeg", ".png": "image/png", ".webp": "image/webp"}
FMT = {".jpg": "JPEG", ".png": "PNG", ".webp": "WEBP"}


def sniff_image_ext(data: bytes) -> str | None:
    """Identify the real file type from its first bytes, not from the filename."""
    if data.startswith(b"\xff\xd8\xff"):
        return ".jpg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return ".png"
    if data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return ".webp"
    return None

EXIF_IFD = 0x8769  # pointer to the block holding the original capture time


def clean_text(value) -> str | None:
    if isinstance(value, bytes):
        value = value.decode("utf-8", errors="ignore")
    if not isinstance(value, str):
        return None
    return value.replace("\x00", "").strip() or None


def extract_image_details(img: Image.Image, file_size: int) -> dict:
    """File size and dimensions always exist. Date and camera come from EXIF, if present."""
    details = {
        "file_size": file_size,
        "image_width": img.width,
        "image_height": img.height,
        "photo_taken_at": None,
        "camera_model": None,
    }
    try:
        exif = img.getexif()

        taken = clean_text(exif.get_ifd(EXIF_IFD).get(36867)) or clean_text(exif.get(306))
        if taken:
            try:
                details["photo_taken_at"] = datetime.strptime(taken, "%Y:%m:%d %H:%M:%S")
            except ValueError:
                pass  # e.g. "0000:00:00 00:00:00" from some cameras

        model = clean_text(exif.get(272))
        make = clean_text(exif.get(271))
        if model:
            full = model if (not make or model.startswith(make)) else f"{make} {model}"
            details["camera_model"] = full[:100]
    except Exception:
        pass  # unreadable metadata is treated as missing
    return details


def deal_out(d: Deal) -> dict:
    return {
        "id": d.id,
        "title": d.title,
        "retailer": d.retailer,
        "offer": d.offer,
        "url": d.url,
        "image_url": d.url if d.source == "photo" else None,
        "expires_on": d.expires_on.isoformat() if d.expires_on else None,  # story 7
        "expired": bool(d.expires_on and d.expires_on < date.today()),
        "source": d.source,
        "created_at": d.created_at.isoformat(),
        "image_details": {
            "taken_at": d.photo_taken_at.isoformat() if d.photo_taken_at else None,
            "camera_model": d.camera_model,
            "file_size": d.file_size,
            "width": d.image_width,
            "height": d.image_height,
         } if d.source == "photo" else None,
    }




CHECK_INTERVAL_SECONDS = 3600  # hourly


def expire_deals() -> int:
    """Deactivate deals whose expiration date has passed. Returns how many changed."""
    with SessionLocal() as db:
        count = (
            db.query(Deal)
            .filter(
                Deal.is_active.is_(True),
                Deal.expires_on.is_not(None),
                Deal.expires_on < date.today(),  # same rule as the "expired" flag
            )
            .update({Deal.is_active: False}, synchronize_session=False)
        )
        db.commit()
        return count


async def expiry_loop():
    while True:
        try:
            count = await asyncio.to_thread(expire_deals)
            print(f"[expiry check] deactivated {count} expired deal(s)")
        except Exception as exc:  # a failed run must not kill the loop
            print(f"[expiry check] failed: {exc}")
        await asyncio.sleep(CHECK_INTERVAL_SECONDS)


COLLECT_INTERVAL_SECONDS = 24 * 60 * 60  # once a day, to stay polite to the sites


def collect_deals() -> dict:
    with SessionLocal() as db:
        return collector.run_collection(db, User, Deal)


async def collection_loop():
    # On first boot (no collected deals yet) run right away; after that, once a day.
    with SessionLocal() as db:
        has_auto = db.query(Deal).filter(Deal.source == "auto").first() is not None
    if has_auto:
        await asyncio.sleep(COLLECT_INTERVAL_SECONDS)
    while True:
        try:
            report = await asyncio.to_thread(collect_deals)
            print(f"[deal collection] {report}")
        except Exception as exc:  # a failed run must not kill the loop
            print(f"[deal collection] failed: {exc}")
        await asyncio.sleep(COLLECT_INTERVAL_SECONDS)

@asynccontextmanager
async def lifespan(app: FastAPI):
    tasks = [asyncio.create_task(expiry_loop()), asyncio.create_task(collection_loop())]
    yield
    for task in tasks:
        task.cancel()
    for task in tasks:
        with contextlib.suppress(asyncio.CancelledError):
            await task

# ---------- App ----------
app = FastAPI(lifespan=lifespan)

app.mount("/uploads", StaticFiles(directory=UPLOAD_DIR), name="uploads")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[o.strip() for o in os.getenv("FRONTEND_ORIGINS", "http://localhost:3000").split(",")],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


def create_token(user_id: int) -> str:
    expires = datetime.now(timezone.utc) + timedelta(hours=TOKEN_HOURS)
    return jwt.encode({"sub": str(user_id), "exp": expires}, SECRET_KEY, algorithm=ALGORITHM)


def get_current_user(
    access_token: str | None = Cookie(default=None),
    db: Session = Depends(get_db),
) -> User:
    if not access_token:
        raise HTTPException(status_code=401, detail="Not authenticated.")
    try:
        payload = jwt.decode(access_token, SECRET_KEY, algorithms=[ALGORITHM])
        user = db.get(User, int(payload["sub"]))
    except (jwt.PyJWTError, KeyError, ValueError):
        raise HTTPException(status_code=401, detail="Invalid or expired session.")
    if not user:
        raise HTTPException(status_code=401, detail="User not found.")
    return user

def require_admin(user: User = Depends(get_current_user)) -> User:
    if not user.is_admin:
        raise HTTPException(status_code=403, detail="Admins only.")
    return user    


@app.get("/")
def home():
    return {"message": "Harbour Island Deals is running!"}


@app.post("/register", status_code=201)
def register(data: RegisterIn, db: Session = Depends(get_db)):
    email = data.email.lower()
    if db.query(User).filter(User.email == email).first():
        raise HTTPException(status_code=409, detail="An account with that email already exists.")

    hashed = bcrypt.hashpw(data.password.encode(), bcrypt.gensalt()).decode()
    user = User(name=data.name.strip(), email=email, password_hash=hashed)
    db.add(user)
    db.commit()
    return {"message": "Account created."}


@app.post("/login")
def login(data: LoginIn, response: Response, db: Session = Depends(get_db)):
    user = db.query(User).filter(User.email == data.email.lower()).first()
    if not user or not bcrypt.checkpw(data.password.encode(), user.password_hash.encode()):
        raise HTTPException(status_code=401, detail="Invalid email or password.")

    response.set_cookie(
        key=COOKIE_NAME,
        value=create_token(user.id),
        httponly=True,
        samesite="none" if PROD else "lax",
        secure=PROD,  
        max_age=TOKEN_HOURS * 3600,
    )
    return {"id": user.id, "name": user.name, "email": user.email}


@app.post("/logout")
def logout(response: Response):
    response.delete_cookie(COOKIE_NAME)
    return {"message": "Logged out."}


@app.get("/me")
def me(user: User = Depends(get_current_user)):
    return {"id": user.id, "name": user.name, "email": user.email, "is_admin": user.is_admin}

# ---------- Deals (stories 7, 10, 11) ----------
@app.get("/deals")
def list_deals(db: Session = Depends(get_db)):
    deals = (
    db.query(Deal)
    .filter(Deal.is_active.is_(True))
    .order_by(Deal.created_at.desc())
    .all()
)
    return [deal_out(d) for d in deals]


@app.post("/deals", status_code=201)  # story 11
def submit_deal(
    data: DealIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    deal = Deal(
        title=data.title.strip(),
        url=str(data.url),
        expires_on=data.expires_on,
        source="link",
        submitted_by=user.id,
    )
    db.add(deal)
    db.commit()
    db.refresh(deal)
    return deal_out(deal)


@app.post("/deals/qr", status_code=201)  # story 10
async def submit_deal_qr(
    file: UploadFile = File(...),
    title: str = Form(..., min_length=1, max_length=150),
    expires_on: date | None = Form(None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    contents = await file.read()
    if len(contents) > MAX_QR_BYTES:
        raise HTTPException(status_code=413, detail="Image too large (5 MB max).")

    img = cv2.imdecode(np.frombuffer(contents, np.uint8), cv2.IMREAD_COLOR)
    if img is None:
        raise HTTPException(status_code=400, detail="That file is not a valid image.")

    text, _, _ = cv2.QRCodeDetector().detectAndDecode(img)
    if not text:
        raise HTTPException(status_code=400, detail="No readable QR code found.")

    text = text.strip()

    if re.match(r"^[a-zA-Z][a-zA-Z0-9+.-]*://", text):
        candidate = text  # already has a scheme
    elif re.match(r"^(www\.)?[\w-]+(\.[\w-]+)+(/\S*)?$", text):
        candidate = f"https://{text}"  # looks like a bare domain/link
    else:
        candidate = text  # will fail validation below

    try:
        url = str(TypeAdapter(HttpUrl).validate_python(candidate))
    except ValidationError:
        raise HTTPException(
            status_code=400,
            detail=f"QR code contains “{text[:60]}”, which is not a web link.",
        )

    deal = Deal(
        title=title.strip(),
        url=url,
        expires_on=expires_on,
        source="qr",
        submitted_by=user.id,
    )
    db.add(deal)
    db.commit()
    db.refresh(deal)
    return deal_out(deal)

@app.post("/deals/photo", status_code=201)  # story 4
async def submit_deal_photo(
    file: UploadFile = File(...),
    title: str = Form(..., min_length=1, max_length=150),
    expires_on: date | None = Form(None),
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    contents = await file.read(MAX_PHOTO_BYTES + 1)  # never read more than the limit
    if len(contents) > MAX_PHOTO_BYTES:
        raise HTTPException(status_code=413, detail="Image too large (5 MB max).")

    ext = sniff_image_ext(contents)
    if ext is None:
        raise HTTPException(
            status_code=400, detail="Unsupported file. Upload a JPEG, PNG, or WebP image."
        )
    if cv2.imdecode(np.frombuffer(contents, np.uint8), cv2.IMREAD_COLOR) is None:
        raise HTTPException(status_code=400, detail="That image is corrupted or unreadable.")
    try:
        img = Image.open(io.BytesIO(contents))
        details = extract_image_details(img, len(contents))
    except Exception:
        raise HTTPException(status_code=400, detail="That image is corrupted or unreadable.")    

    filename = f"{uuid.uuid4().hex}{ext}"  # random name; the user's filename is never used
    photo = ImageOps.exif_transpose(img)
    if supabase:
        buf = io.BytesIO()
        photo.save(buf, format=FMT[ext], quality=90)
        supabase.storage.from_("deal-photos").upload(
            filename, buf.getvalue(), {"content-type": MIME[ext]}
        )
        stored_url = supabase.storage.from_("deal-photos").get_public_url(filename)
    else:
        photo.save(UPLOAD_DIR / filename, quality=90)
        stored_url = f"/uploads/{filename}"

    deal = Deal(
        title=title.strip(),
        url=stored_url,
        expires_on=expires_on,
        source="photo",
        submitted_by=user.id,
        **details,
    )
    db.add(deal)
    db.commit()
    db.refresh(deal)
    return deal_out(deal)


# ---------- Feedback (story 12) ----------
@app.post("/feedback", status_code=201)
def submit_feedback(
    data: FeedbackIn,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.add(Feedback(user_id=user.id, message=data.message.strip()))
    db.commit()
    return {"message": "Thanks for your feedback."}


@app.get("/feedback")
def list_feedback(admin: User = Depends(require_admin), db: Session = Depends(get_db)):
    rows = (
        db.query(Feedback, User)
        .join(User, Feedback.user_id == User.id)
        .order_by(Feedback.created_at.desc())
        .all()
    )
    return [
        {
            "id": f.id,
            "date": f.created_at.isoformat(),
            "message": f.message,
            "user": {"id": u.id, "name": u.name, "email": u.email},
        }
        for f, u in rows
    ]

@app.post("/admin/expire-deals")
def run_expiry_now(admin: User = Depends(require_admin)):
    return {"deactivated": expire_deals()}

# ---------- Favorites (story 9) ----------
@app.get("/favorites")
def list_favorites(user: User = Depends(get_current_user), db: Session = Depends(get_db)):
    deals = (
        db.query(Deal)
        .join(Favorite, Favorite.deal_id == Deal.id)
        .filter(Favorite.user_id == user.id, Deal.is_active.is_(True))
        .order_by(Favorite.created_at.desc())
        .all()
    )
    return [deal_out(d) for d in deals]


@app.post("/favorites/{deal_id}", status_code=201)
def add_favorite(
    deal_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    deal = db.get(Deal, deal_id)
    if not deal or not deal.is_active:
        raise HTTPException(status_code=404, detail="Deal not found.")

    already = db.query(Favorite).filter_by(user_id=user.id, deal_id=deal_id).first()
    if not already:
        db.add(Favorite(user_id=user.id, deal_id=deal_id))
        try:
            db.commit()
        except IntegrityError:  # a double-click raced us; it is saved either way
            db.rollback()
    return {"saved": True}


@app.delete("/favorites/{deal_id}")
def remove_favorite(
    deal_id: int,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    db.query(Favorite).filter_by(user_id=user.id, deal_id=deal_id).delete()
    db.commit()
    return {"saved": False}

@app.post("/admin/collect-deals")
async def collect_deals_now(admin: User = Depends(require_admin)):
    return await asyncio.to_thread(collect_deals)