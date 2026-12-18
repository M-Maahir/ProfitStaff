"""FastAPI application entrypoint."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.v1.calculate import router as calculate_router
#We can all import varibles from other packages or libs

def create_app() -> FastAPI:
    
    """Create and configure the FastAPI application."""
    application = FastAPI(
        title="Staffing Margin Calculator",
        description=(
            "Deterministic staffing margin calculator for hourly and salaried "
            "employees. Parity with ARS Hourly and Salaried Margin Calculator."
        ),
        version="1.0.0",
    )
    application.add_middleware(
        CORSMiddleware,
        allow_origins=["*"], #change this to the frontend "http://localhost:3000"
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )
    
    application.include_router(calculate_router, prefix="/api/v1")

    @application.get("/health")
    async def health() -> dict[str, str]:
        return {"status": "ok"}

    return application


app = create_app()
