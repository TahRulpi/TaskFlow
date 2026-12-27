from fastapi import FastAPI
from fastapi.responses import RedirectResponse

from .insights import compute_insights
from .models import Insights, InsightsRequest

app = FastAPI(
    title="TaskFlow Analytics",
    description="Stateless microservice that turns a list of tasks into project insights.",
    version="1.0.0",
)


@app.get("/", include_in_schema=False)
def root() -> RedirectResponse:
    """This is an API with no homepage: send visitors to the interactive docs."""
    return RedirectResponse("/docs")


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/insights", response_model=Insights, response_model_by_alias=True)
def insights(body: InsightsRequest) -> Insights:
    return compute_insights(body.tasks, body.today)
