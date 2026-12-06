from fastapi import APIRouter

from app.core.config import settings
from app.services.sheets_service import check_sheets_configuration

router = APIRouter()


@router.get('/health', tags=['health'])
def health_check() -> dict[str, str]:
    return {'status': 'ok'}


@router.get('/health/sheets', tags=['health'])
def sheets_configuration_check() -> dict[str, object]:
    """Report presence of required configuration, never its values."""
    return check_sheets_configuration()


@router.get('/health/auth', tags=['health'])
def auth_configuration_check() -> dict[str, object]:
    issues = settings.authentication_configuration_issues()
    return {'configured': not issues, 'missing': issues}
