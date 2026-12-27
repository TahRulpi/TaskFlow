from datetime import date

from fastapi.testclient import TestClient

from app.insights import compute_insights, health_score
from app.main import app
from app.models import TaskIn

TODAY = date(2026, 6, 15)


def task(status="todo", priority="medium", due=None, id="t"):
    return TaskIn(id=id, status=status, priority=priority, due_date=due)


def test_empty_project_is_healthy():
    result = compute_insights([], TODAY)
    assert result.total == 0
    assert result.completion_rate == 0
    assert result.health_score == 100


def test_counts_and_completion_rate():
    tasks = [task("done", "high"), task("todo", "low"), task("in_progress"), task("done")]
    result = compute_insights(tasks, TODAY)
    assert result.total == 4
    assert result.completed == 2
    assert result.completion_rate == 0.5
    assert result.by_status.model_dump() == {"todo": 1, "in_progress": 1, "done": 2}
    assert result.by_priority.model_dump() == {"low": 1, "medium": 2, "high": 1}


def test_only_open_tasks_past_due_are_overdue():
    tasks = [
        task("todo", due=date(2026, 6, 1)),  # overdue
        task("done", due=date(2026, 6, 1)),  # late but finished: not overdue
        task("todo", due=TODAY),  # due today: not overdue yet
        task("todo"),  # no due date
    ]
    assert compute_insights(tasks, TODAY).overdue == 1


def test_health_score_weights():
    assert health_score(total=4, completion_rate=1.0, overdue=0, open_count=0) == 100
    assert health_score(total=4, completion_rate=0.0, overdue=4, open_count=4) == 0
    assert health_score(total=4, completion_rate=0.5, overdue=1, open_count=2) == 50


def test_http_endpoint_speaks_camel_case():
    client = TestClient(app)
    res = client.post(
        "/insights",
        json={
            "today": "2026-06-15",
            "tasks": [{"id": "1", "status": "todo", "priority": "high", "dueDate": "2026-01-01"}],
        },
    )
    assert res.status_code == 200
    body = res.json()
    assert body["overdue"] == 1
    assert "completionRate" in body and "healthScore" in body


def test_http_endpoint_rejects_bad_status():
    client = TestClient(app)
    res = client.post("/insights", json={"tasks": [{"id": "1", "status": "blocked", "priority": "low"}]})
    assert res.status_code == 422


def test_root_redirects_to_docs():
    client = TestClient(app)
    res = client.get("/", follow_redirects=False)
    assert res.status_code == 307
    assert res.headers["location"] == "/docs"
