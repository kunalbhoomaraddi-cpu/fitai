from typing import Literal

from pydantic import BaseModel, Field

Weekday = Literal["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]


class DietPlanIn(BaseModel):
    calorie_target: int | None = Field(default=None, ge=1200, le=5000)
    protein_g: int | None = Field(default=None, ge=30, le=400)
    carbs_g: int | None = Field(default=None, ge=30, le=800)
    fat_g: int | None = Field(default=None, ge=20, le=300)
    diet_preference: Literal["vegetarian", "vegan", "eggetarian", "non_vegetarian", "custom"] | None = None
    food_restrictions: list[str] | None = None
    meals_per_day: Literal[3, 4, 5] = 4
    budget: Literal["low", "medium", "high"] = "medium"
    food_preferences: str | None = Field(default=None, max_length=300)
    use_ai: bool = True


class WeekPlanIn(BaseModel):
    style: Literal["variety", "prep"] = "variety"
    start: Literal["today", "monday"] = "today"
    diet_preference: Literal["vegetarian", "vegan", "eggetarian", "non_vegetarian", "custom"] | None = None
    food_restrictions: list[str] | None = None
    meals_per_day: Literal[3, 4, 5] = 4
    budget: Literal["low", "medium", "high"] = "medium"
    food_preferences: str | None = Field(default=None, max_length=300)


class RegenerateMealIn(BaseModel):
    slot: int = Field(ge=0, le=10)


class ReplaceItemIn(BaseModel):
    slot: int = Field(ge=0, le=10)
    item_index: int = Field(ge=0, le=20)


class MealCompleteIn(BaseModel):
    slot: int = Field(ge=0, le=10)
    completed: bool = True
    log_to_tracker: bool = True


class WorkoutPlanIn(BaseModel):
    goal: Literal["weight_loss", "muscle_gain", "recomposition", "general_fitness", "maintenance"] | None = None
    experience: Literal["beginner", "intermediate", "advanced"] | None = None
    days_per_week: int | None = Field(default=None, ge=1, le=6)
    # The weekdays the user wants to train on, e.g. ["Tue", "Thu", "Sat"]. Overrides days_per_week.
    training_days: list[Weekday] | None = Field(default=None, min_length=1, max_length=6)
    equipment: list[str] | None = None
    duration_minutes: int | None = Field(default=None, ge=15, le=120)
    split: Literal["auto", "full_body", "upper_lower", "push_pull_legs", "beginner", "muscle_building", "fat_loss", "custom"] = "auto"
    target_muscles: list[str] = Field(default_factory=list)
    recovery: Literal["standard", "extra_rest", "active_recovery"] = "standard"
    use_ai: bool = True


class PlanDaysIn(BaseModel):
    training_days: list[Weekday] = Field(min_length=1, max_length=6)


class ProgramIn(BaseModel):
    weeks: Literal[4, 6, 8] = 6
    start: Literal["today", "monday"] = "today"


class StartWorkoutIn(BaseModel):
    plan_id: int | None = None
    day_index: int = Field(ge=0, le=7, default=0)
    travel: bool = False  # a no-equipment session for when you're away from your gym
    routine_id: int | None = None  # one of your own routines


class UpdateSessionIn(BaseModel):
    # Each exercise may carry a set_log of {kg, reps, done}; capped so a session can't grow without limit.
    exercises: list[dict] | None = Field(default=None, max_length=40)
    status: Literal["in_progress", "completed", "abandoned"] | None = None


class TimerLogIn(BaseModel):
    """A finished interval, HIIT, yoga or stretch timer, saved as a workout."""
    name: str = Field(min_length=1, max_length=60)
    seconds: int = Field(ge=60, le=4 * 3600)  # at least a minute of work
    kind: Literal["intervals", "flow"] = "intervals"
    rounds: int = Field(default=0, ge=0, le=500)


class CustomExerciseIn(BaseModel):
    name: str = Field(min_length=2, max_length=80)
    muscle: str = Field(max_length=20)
    secondary: list[str] = Field(default_factory=list, max_length=5)
    kind: Literal["weighted", "bodyweight", "timed"] = "weighted"
    equipment: list[str] = Field(default_factory=list, max_length=6)
    notes: str | None = Field(default=None, max_length=500)


class RoutineItemIn(BaseModel):
    exercise_id: str = Field(min_length=1, max_length=40)
    sets: int = Field(default=3, ge=1, le=10)
    reps: str = Field(default="", max_length=12)
    rest_seconds: int = Field(default=90, ge=0, le=600)
    superset_next: bool = False  # do this and the next exercise back to back, resting after both


class RoutineIn(BaseModel):
    name: str = Field(min_length=1, max_length=80)
    exercises: list[RoutineItemIn] = Field(min_length=1, max_length=20)


class RoutineFromSessionIn(BaseModel):
    session_id: int
    name: str | None = Field(default=None, max_length=80)
