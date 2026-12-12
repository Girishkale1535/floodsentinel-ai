"""
Database connection — SQLAlchemy engine & session factory.
Defaults to SQLite for development; set DATABASE_URL env var for PostgreSQL/PostGIS.
"""

import os
from datetime import datetime
from pathlib import Path
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from database.models import Base, Shelter

_DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "floodsentinel.db"
DATABASE_URL = os.getenv("DATABASE_URL", f"sqlite:///{_DEFAULT_DB_PATH.as_posix()}")

# For SQLite, need check_same_thread=False
connect_args = {"check_same_thread": False} if "sqlite" in DATABASE_URL else {}

engine = create_engine(DATABASE_URL, connect_args=connect_args, echo=False)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


def init_db():
    """Create all tables and seed default persistent facilities for Pune."""
    Base.metadata.create_all(bind=engine)
    
    db = SessionLocal()
    try:
        legacy_delhi_ids = [
            "inst_aiims_001",
            "inst_safdarjung_002",
            "inst_ddma_003",
            "inst_dps_004",
            "inst_comm_005",
        ]
        if db.query(Shelter).filter(Shelter.shelter_id.in_(legacy_delhi_ids)).count() > 0:
            db.query(Shelter).filter(Shelter.shelter_id.in_(legacy_delhi_ids)).delete(synchronize_session=False)
            db.commit()

        if db.query(Shelter).count() == 0:
            default_shelters = [
                Shelter(
                    shelter_id="inst_sassoon_001",
                    type="hospital",
                    name="Sassoon General Hospital Relief Center",
                    lat=18.5260,
                    lng=73.8726,
                    capacity="300",
                    resources=["beds", "medical", "food", "charging"],
                    is_persistent=True,
                    created_at=datetime.utcnow(),
                    updated_at=datetime.utcnow(),
                ),
                Shelter(
                    shelter_id="inst_deenanath_002",
                    type="hospital",
                    name="Deenanath Mangeshkar Emergency Center",
                    lat=18.5023,
                    lng=73.8330,
                    capacity="220",
                    resources=["beds", "medical", "food"],
                    is_persistent=True,
                    created_at=datetime.utcnow(),
                    updated_at=datetime.utcnow(),
                ),
                Shelter(
                    shelter_id="inst_pmc_003",
                    type="government",
                    name="PMC Disaster Management Central Shelter",
                    lat=18.5227,
                    lng=73.8529,
                    capacity="450",
                    resources=["beds", "food_water", "medical", "charging"],
                    is_persistent=True,
                    created_at=datetime.utcnow(),
                    updated_at=datetime.utcnow(),
                ),
                Shelter(
                    shelter_id="inst_coep_004",
                    type="school",
                    name="COEP Technological University Relief Camp",
                    lat=18.5293,
                    lng=73.8565,
                    capacity="350",
                    resources=["beds", "food_water", "charging"],
                    is_persistent=True,
                    created_at=datetime.utcnow(),
                    updated_at=datetime.utcnow(),
                ),
                Shelter(
                    shelter_id="inst_mutha_005",
                    type="community",
                    name="Mutha Riverfront Safe Hub",
                    lat=18.5165,
                    lng=73.8480,
                    capacity="150",
                    resources=["food_water", "charging"],
                    is_persistent=True,
                    created_at=datetime.utcnow(),
                    updated_at=datetime.utcnow(),
                ),
            ]
            db.add_all(default_shelters)
            db.commit()
    except Exception as e:
        print(f"Seed shelter notice: {e}")
    finally:
        db.close()


def get_db():
    """Dependency for FastAPI route injection."""
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


# Auto-init on import
init_db()
