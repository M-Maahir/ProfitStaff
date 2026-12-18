"""Margin calculation API endpoint."""

from fastapi import APIRouter

from app.schemas.request import MarginCalculateRequest
from app.schemas.response import MarginCalculateResponse
from app.services.calculator import calculate_margin

router = APIRouter(tags=["calculate"])
# API router is used to group similar type end points 

@router.post("/calculate-margin",response_model=MarginCalculateResponse,summary="Calculate staffing margin",)

async def calculate_margin_endpoint(request: MarginCalculateRequest,) -> MarginCalculateResponse:
    """Calculate revenue, employment cost, profit, margin, and break-even."""
    #(MarginCalculateRequest is the structured data) -> we are expected it to return the same structured data
    
    return calculate_margin(request) #This will return the same structed data
