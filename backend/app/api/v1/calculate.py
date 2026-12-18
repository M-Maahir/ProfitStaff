"""Margin calculation API endpoint."""

from fastapi import APIRouter, HTTPException

from app.schemas.request import MarginCalculateRequest
from app.schemas.response import MarginCalculateResponse
from app.services.calculator import UnachievableMarginError, calculate_margin

router = APIRouter(tags=["calculate"])
# API router is used to group similar type end points 

@router.post("/calculate-margin",response_model=MarginCalculateResponse,summary="Calculate staffing margin",)

async def calculate_margin_endpoint(request: MarginCalculateRequest,) -> MarginCalculateResponse:
    """Calculate revenue, employment cost, profit, margin, and break-even."""
    #(MarginCalculateRequest is the structured data) -> we are expected it to return the same structured data
    
    try:
        return calculate_margin(request)
    except UnachievableMarginError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from exc
