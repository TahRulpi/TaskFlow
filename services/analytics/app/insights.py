"""Pure business logic: no FastAPI, no I/O. Easy to test and reuse."""

from collections import Counter
from datetime import date

from .models import Insights, PriorityBreakdown, StatusBreakdown, TaskIn

COMPLETION_WEIGHT = 70
ON_TIME_WEIGHT = 30


def compute_insights(tasks: list[TaskIn], today: date | None = None) -> Insights:
    today = today or date.today()
    total = len(tasks)

    by_status = Counter(t.status for t in tasks)
    by_priority = Counter(t.priority for t in tasks)
    completed = by_status["done"]

    open_tasks = [t for t in tasks if t.status != "done"]
    overdue = sum(1 for t in open_tasks if t.due_date is not None and t.due_date < today)

    completion_rate = completed / total if total else 0.0

    return Insights(
        total=total,
        completed=completed,
        completion_rate=round(completion_rate, 4),
        overdue=overdue,
        health_score=health_score(total, completion_rate, overdue, len(open_tasks)),
        by_status=StatusBreakdown(
            todo=by_status["todo"], in_progress=by_status["in_progress"], done=completed
        ),
        by_priority=PriorityBreakdown(
            low=by_priority["low"], medium=by_priority["medium"], high=by_priority["high"]
        ),
    )


def health_score(total: int, completion_rate: float, overdue: int, open_count: int) -> int:
    """0-100. 70% from progress, 30% from how much open work is on schedule.

    An empty project is "healthy" (nothing is late), so it scores 100.
    """
    if total == 0:
        return 100
    on_time_ratio = 1 - (overdue / open_count) if open_count else 1.0
    return round(completion_rate * COMPLETION_WEIGHT + on_time_ratio * ON_TIME_WEIGHT)
