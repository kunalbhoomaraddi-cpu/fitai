from datetime import date, datetime

from sqlalchemy import JSON, Date, DateTime, Float, ForeignKey, Integer, String
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models._mixins import TimestampMixin


class CustomExercise(TimestampMixin, Base):
    """An exercise the user added themselves. In workouts its id is "c<id>", so it never clashes with the library."""
    __tablename__ = "custom_exercises"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    muscle: Mapped[str] = mapped_column(String(20))
    secondary: Mapped[list] = mapped_column(JSON, default=list)
    kind: Mapped[str] = mapped_column(String(12), default="weighted")  # weighted | bodyweight | timed
    equipment: Mapped[list] = mapped_column(JSON, default=list)
    notes: Mapped[str | None] = mapped_column(String(500), nullable=True)


class Routine(TimestampMixin, Base):
    """A workout the user put together: their exercises with sets, reps and rest. Started like a plan day."""
    __tablename__ = "routines"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    exercises: Mapped[list] = mapped_column(JSON, default=list)  # [{exercise_id, name, muscle, secondary, sets, reps, rest_seconds}]
    last_used_at: Mapped[datetime | None] = mapped_column(DateTime, nullable=True)


class HealthMeasure(TimestampMixin, Base):
    """Something the user wants to track over time that FitAI doesn't track already: resting heart rate, sleep..."""
    __tablename__ = "health_measures"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(40))
    unit: Mapped[str] = mapped_column(String(12), default="")
    better: Mapped[str] = mapped_column(String(6), default="none")  # up | down | none: which way is good news


class MeasureEntry(TimestampMixin, Base):
    """One reading of a health measure. Several on the same day are allowed (e.g. blood glucose)."""
    __tablename__ = "measure_entries"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    measure_id: Mapped[int] = mapped_column(ForeignKey("health_measures.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    recorded_on: Mapped[date] = mapped_column(Date, index=True)
    value: Mapped[float] = mapped_column(Float)
