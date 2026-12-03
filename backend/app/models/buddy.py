from datetime import date

from sqlalchemy import Boolean, Date, ForeignKey, Integer, String, UniqueConstraint
from sqlalchemy.orm import Mapped, mapped_column

from app.database import Base
from app.models._mixins import TimestampMixin


class BuddyLink(TimestampMixin, Base):
    """Two people who agreed to be workout buddies. Stored once per pair, smaller user id first.
    Buddies only ever see each other's first name, workout days this week and streak."""
    __tablename__ = "buddy_links"
    __table_args__ = (UniqueConstraint("user_a_id", "user_b_id", name="uq_buddy_pair"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    user_a_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    user_b_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)


class BuddyNudge(TimestampMixin, Base):
    """A friendly "time to train" from one buddy to another (at most one per pair per day)."""
    __tablename__ = "buddy_nudges"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    from_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    to_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    seen: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)


class BuddyChallenge(TimestampMixin, Base):
    """A friendly competition among buddies over a fixed period. Only workout numbers are compared
    (workouts, sets or minutes), never food or weight, like everything else buddies see."""
    __tablename__ = "buddy_challenges"

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    creator_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
    title: Mapped[str] = mapped_column(String(60))
    metric: Mapped[str] = mapped_column(String(12))  # workouts | sets | minutes
    start_on: Mapped[date] = mapped_column(Date)
    end_on: Mapped[date] = mapped_column(Date)


class ChallengeMember(TimestampMixin, Base):
    __tablename__ = "challenge_members"
    __table_args__ = (UniqueConstraint("challenge_id", "user_id", name="uq_challenge_member"),)

    id: Mapped[int] = mapped_column(Integer, primary_key=True)
    challenge_id: Mapped[int] = mapped_column(ForeignKey("buddy_challenges.id", ondelete="CASCADE"), index=True)
    user_id: Mapped[int] = mapped_column(ForeignKey("users.id", ondelete="CASCADE"), index=True)
