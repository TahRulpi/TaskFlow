from datetime import date
from typing import Literal

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel


class CamelModel(BaseModel):
    """JSON uses camelCase (matches the Node API); Python code uses snake_case."""

    model_config = ConfigDict(alias_generator=to_camel, populate_by_name=True)


class TaskIn(CamelModel):
    id: str
    status: Literal["todo", "in_progress", "done"]
    priority: Literal["low", "medium", "high"]
    due_date: date | None = None


class InsightsRequest(CamelModel):
    tasks: list[TaskIn] = Field(max_length=10_000)
    today: date | None = None


class StatusBreakdown(BaseModel):
    todo: int
    in_progress: int
    done: int


class PriorityBreakdown(BaseModel):
    low: int
    medium: int
    high: int


class Insights(CamelModel):
    total: int
    completed: int
    completion_rate: float
    overdue: int
    health_score: int
    by_status: StatusBreakdown
    by_priority: PriorityBreakdown
