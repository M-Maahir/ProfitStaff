"""Margin calculation API endpoint."""

from fastapi import APIRouter, HTTPException

from app.config.loader import get_calculation_config
from app.domain.visa_rates import get_visa_rates, get_visa_types
from app.schemas.request import MarginCalculateRequest
from app.schemas.response import (
    CalculationDefaultsResponse,
    MarginCalculateResponse,
    VisaPayrollRateResponse,
)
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


@router.get(
    "/calculation-defaults",
    response_model=CalculationDefaultsResponse,
    summary="Read configured payroll rates and company size profiles",
)
async def calculation_defaults() -> CalculationDefaultsResponse:
    """Return visa payroll defaults and editable company size examples."""
    rates = {
        visa_type: VisaPayrollRateResponse(
            fica_rate=get_visa_rates(visa_type).fica_rate,
            futa_per_hour=get_visa_rates(visa_type).futa_per_hour,
            suta_per_hour=get_visa_rates(visa_type).suta_per_hour,
        )
        for visa_type in get_visa_types()
    }
    return CalculationDefaultsResponse(
        visa_payroll_rates=rates,
        company_size_profiles=get_calculation_config().company_size_profiles,
    )
