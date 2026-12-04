from datetime import date

from sqlalchemy import JSON, Boolean, Date, Float, ForeignKey, Index, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models._mixins import TimestampMixin


class FoodEntry(TimestampMixin, Base):
    """Daily nutrition records are derived by aggregating food entries per (user, date)."""
    __tablename__ = "food_entries"
    __table_args__ = (Index("ix_food_user_date", "user_id", "eaten_on"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    eaten_on: Mapped[date] = mapped_column(Date)
    meal: Mapped[str] = mapped_column(String(20))  # breakfast|lunch|snack|dinner
    name: Mapped[str] = mapped_column(String(200))
    quantity_g: Mapped[float] = mapped_column(Float)
    calories: Mapped[float] = mapped_column(Float)
    protein_g: Mapped[float] = mapped_column(Float)
    carbs_g: Mapped[float] = mapped_column(Float)
    fat_g: Mapped[float] = mapped_column(Float)
    source: Mapped[str] = mapped_column(String(30), default="custom")  # open_food_facts|reference|custom|meal_plan
    source_id: Mapped[str | None] = mapped_column(String(64), nullable=True)


class WeekPlan(TimestampMixin, Base):
    """Seven day plans made together. Each day is an ordinary DietPlan (week_id points here), so swapping foods,
    redoing meals and marking meals eaten work the same as for a single day."""
    __tablename__ = "week_plans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(160))
    style: Mapped[str] = mapped_column(String(10))  # variety | prep
    start_on: Mapped[date] = mapped_column(Date)
    preferences: Mapped[dict] = mapped_column(JSON, default=dict)


class RepeatFood(TimestampMixin, Base):
    """A food logged automatically on chosen weekdays ("chai every morning"). Each day it is added once;
    deleting that day's entry doesn't bring it back."""
    __tablename__ = "repeat_foods"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    meal: Mapped[str] = mapped_column(String(20))
    name: Mapped[str] = mapped_column(String(200))
    quantity_g: Mapped[float] = mapped_column(Float)
    calories: Mapped[float] = mapped_column(Float)
    protein_g: Mapped[float] = mapped_column(Float)
    carbs_g: Mapped[float] = mapped_column(Float)
    fat_g: Mapped[float] = mapped_column(Float)
    source_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    weekdays: Mapped[list] = mapped_column(JSON, default=list)  # 0 = Monday ... 6 = Sunday
    start_on: Mapped[date] = mapped_column(Date)
    active: Mapped[bool] = mapped_column(Boolean, default=True)


class RepeatLog(Base):
    """Marks that a repeat food was added on a day, so it is never added twice."""
    __tablename__ = "repeat_logs"
    __table_args__ = (UniqueConstraint("repeat_id", "on_date", name="uq_repeat_day"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    repeat_id: Mapped[int] = mapped_column(ForeignKey("repeat_foods.id", ondelete="CASCADE"), index=True)
    on_date: Mapped[date] = mapped_column(Date)
    entry_id: Mapped[int | None] = mapped_column(ForeignKey("food_entries.id", ondelete="SET NULL"), nullable=True)


class SavedMeal(TimestampMixin, Base):
    """A meal the user logs often ("My usual breakfast"), saved as a list of foods to re-log in one tap."""
    __tablename__ = "saved_meals"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    name: Mapped[str] = mapped_column(String(80))
    meal: Mapped[str] = mapped_column(String(20))  # the meal it was saved from; logging can pick another
    items: Mapped[list] = mapped_column(JSON)  # [{name, quantity_g, calories, protein_g, carbs_g, fat_g, source, source_id}]


class DietPlan(TimestampMixin, Base):
    __tablename__ = "diet_plans"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(160))
    plan_date: Mapped[date | None] = mapped_column(Date, nullable=True)
    targets: Mapped[dict] = mapped_column(JSON)
    preferences: Mapped[dict] = mapped_column(JSON, default=dict)
    meals: Mapped[list] = mapped_column(JSON)  # list of meal dicts (see schemas.plans.Meal)
    generated_by: Mapped[str] = mapped_column(String(100))  # llm:<provider> | reference_engine
    coach_note: Mapped[str | None] = mapped_column(String(2000), nullable=True)
    is_saved: Mapped[bool] = mapped_column(default=False)
    week_id: Mapped[int | None] = mapped_column(Integer, nullable=True, index=True)  # set when the plan is one day of a week plan
