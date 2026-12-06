from typing import Any
from datetime import datetime, timezone

from fastapi import APIRouter, HTTPException, status
from fastapi import Depends
from app.core.auth import get_current_user

from app.services.sheets_service import (
    DuplicateRecordError,
    InvalidRecordError,
    RecordNotFoundError,
    SheetsConfigurationError,
    SheetsSchemaError,
    SheetsUnavailableError,
    delete_payment,
    delete_subscription,
    delete_user,
    get_payment,
    get_subscription,
    get_user,
    insert_payment,
    insert_subscription,
    insert_subscription_status_event,
    insert_user,
    list_payment_history,
    list_subscriptions,
    list_subscription_status_history,
    list_users,
    update_payment,
    update_subscription,
    update_user,
)
from app.services.analytics_service import analytics

router = APIRouter(prefix='/api', tags=['sheets'])


def _public_record(sheet_name: str, record: dict[str, Any]) -> dict[str, Any]:
    if sheet_name == 'Users':
        return {key: value for key, value in record.items() if key != 'password_hash'}
    return record


def _public_records(sheet_name: str, records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [_public_record(sheet_name, record) for record in records]


def _handle(operation: Any) -> Any:
    try:
        return operation()
    except InvalidRecordError as exc:
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(exc)) from exc
    except DuplicateRecordError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail=str(exc)) from exc
    except RecordNotFoundError as exc:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
    except SheetsConfigurationError as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail=str(exc)) from exc
    except SheetsUnavailableError as exc:
        raise HTTPException(status_code=status.HTTP_502_BAD_GATEWAY, detail=str(exc)) from exc
    except SheetsSchemaError as exc:
        raise HTTPException(status_code=status.HTTP_500_INTERNAL_SERVER_ERROR, detail=str(exc)) from exc


@router.get('/users')
def users_list(current_user: dict[str, Any] = Depends(get_current_user)) -> list[dict[str, Any]]:
    return [_public_record('Users', current_user)]


@router.get('/users/{user_id}')
def users_get(user_id: str, current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    if str(current_user.get('user_id', '')).strip() != str(user_id).strip():
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail='Access denied.')
    return _public_record('Users', current_user)


@router.post('/users', status_code=status.HTTP_201_CREATED)
def users_insert(payload: dict[str, Any], current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail='Use the registration endpoint.')


@router.patch('/users/{user_id}')
def users_update(user_id: str, payload: dict[str, Any], current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    if str(current_user.get('user_id', '')).strip() != str(user_id).strip():
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail='Access denied.')
    safe_payload = {key: value for key, value in payload.items() if key not in ('user_id', 'password_hash', 'email')}
    return _public_record('Users', _handle(lambda: update_user(user_id, safe_payload)))


@router.delete('/users/{user_id}')
def users_delete(user_id: str, current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail='Account deletion is not available.')


@router.get('/subscriptions')
def subscriptions_list(current_user: dict[str, Any] = Depends(get_current_user)) -> list[dict[str, Any]]:
    user_id = str(current_user['user_id']).strip()
    return [
        record for record in _handle(list_subscriptions)
        if str(record.get('user_id', '')).strip() == user_id
    ]


@router.get('/analytics')
def analytics_get(current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    user_id = str(current_user['user_id']).strip()
    records = [
        record for record in _handle(list_subscriptions)
        if str(record.get('user_id', '')).strip() == user_id
    ]
    history = [
        event for event in _handle(list_subscription_status_history)
        if str(event.get('user_id', '')).strip() == user_id
    ]
    result = analytics(records, status_history=history)
    return {
        'monthly_estimate': str(result['monthly_estimate']),
        'annual_estimate': str(result['annual_estimate']),
        'monthly_estimate_by_currency': {
            currency: str(amount)
            for currency, amount in result['monthly_estimate_by_currency'].items()
        },
        'annual_estimate_by_currency': {
            currency: str(amount)
            for currency, amount in result['annual_estimate_by_currency'].items()
        },
        'monthly_spend_history': [
            {**month, 'amount': str(month['amount'])}
            for month in result['monthly_spend_history']
        ],
        'monthly_spend_history_by_currency': [
            {
                key: str(value) if key != 'month' else value
                for key, value in month.items()
            }
            for month in result['monthly_spend_history_by_currency']
        ],
        'category_monthly_estimates': {
            key: str(value) for key, value in result['category_monthly_estimates'].items()
        },
        'category_monthly_estimates_by_currency': {
            currency: {key: str(value) for key, value in values.items()}
            for currency, values in result['category_monthly_estimates_by_currency'].items()
        },
        'upcoming_renewals': [
            {**renewal, 'date': renewal['date'].isoformat() if renewal['date'] else None}
            for renewal in result['upcoming_renewals']
        ],
        'duplicate_groups': result['duplicate_groups'],
        'review_suggestions': result['review_suggestions'],
        'potential_annual_savings': str(result['potential_annual_savings']),
        'potential_annual_savings_by_currency': {
            currency: str(amount)
            for currency, amount in result['potential_annual_savings_by_currency'].items()
        },
        'estimate_only': True,
    }


@router.get('/subscriptions/{subscription_id}')
def subscriptions_get(subscription_id: str, current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    record = _handle(lambda: get_subscription(subscription_id))
    if str(record.get('user_id', '')).strip() != str(current_user['user_id']).strip():
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail='Access denied.')
    return record


@router.post('/subscriptions', status_code=status.HTTP_201_CREATED)
def subscriptions_insert(payload: dict[str, Any], current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    owned_payload = dict(payload)
    owned_payload['user_id'] = str(current_user['user_id']).strip()
    return _handle(lambda: insert_subscription(owned_payload))


@router.patch('/subscriptions/{subscription_id}')
def subscriptions_update(subscription_id: str, payload: dict[str, Any], current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    record = _handle(lambda: get_subscription(subscription_id))
    if str(record.get('user_id', '')).strip() != str(current_user['user_id']).strip():
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail='Access denied.')
    safe_payload = dict(payload)
    safe_payload.pop('user_id', None)
    updated = _handle(lambda: update_subscription(subscription_id, safe_payload))
    previous_status = str(record.get('status', '')).strip()
    current_status = str(updated.get('status', '')).strip()
    if current_status != previous_status:
        try:
            _handle(lambda: insert_subscription_status_event({
                'subscription_id': subscription_id,
                'user_id': str(current_user['user_id']).strip(),
                'from_status': previous_status,
                'to_status': current_status,
                'changed_at': datetime.now(timezone.utc).isoformat(),
            }))
        except HTTPException as history_error:
            try:
                rollback_changes = {
                    field: record[field]
                    for field in safe_payload
                    if field in record and field not in ('user_id', 'subscription_id', 'created_at')
                }
                _handle(lambda: update_subscription(
                    subscription_id,
                    rollback_changes,
                ))
            except HTTPException as rollback_error:
                raise HTTPException(
                    status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                    detail='Could not record the status change or restore the previous status.',
                ) from rollback_error
            raise history_error
    return updated


@router.delete('/subscriptions/{subscription_id}')
def subscriptions_delete(subscription_id: str, current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    record = _handle(lambda: get_subscription(subscription_id))
    if str(record.get('user_id', '')).strip() != str(current_user['user_id']).strip():
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail='Access denied.')
    return _handle(lambda: delete_subscription(subscription_id))


@router.get('/payments')
def payments_list(current_user: dict[str, Any] = Depends(get_current_user)) -> list[dict[str, Any]]:
    user_id = str(current_user['user_id']).strip()
    return [
        record for record in _handle(list_payment_history)
        if str(record.get('user_id', '')).strip() == user_id
    ]


@router.get('/payments/{payment_id}')
def payments_get(payment_id: str, current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    record = _handle(lambda: get_payment(payment_id))
    if str(record.get('user_id', '')).strip() != str(current_user['user_id']).strip():
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail='Access denied.')
    return record


@router.post('/payments', status_code=status.HTTP_201_CREATED)
def payments_insert(payload: dict[str, Any], current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    owned_payload = dict(payload)
    owned_payload['user_id'] = str(current_user['user_id']).strip()
    subscription_id = str(payload.get('subscription_id', '')).strip()
    if subscription_id:
        subscription = _handle(lambda: get_subscription(subscription_id))
        if str(subscription.get('user_id', '')).strip() != owned_payload['user_id']:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail='Access denied.')
    return _handle(lambda: insert_payment(owned_payload))


@router.patch('/payments/{payment_id}')
def payments_update(payment_id: str, payload: dict[str, Any], current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    record = _handle(lambda: get_payment(payment_id))
    if str(record.get('user_id', '')).strip() != str(current_user['user_id']).strip():
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail='Access denied.')
    safe_payload = dict(payload)
    safe_payload.pop('user_id', None)
    if 'subscription_id' in safe_payload:
        subscription_id = str(safe_payload['subscription_id']).strip()
        subscription = _handle(lambda: get_subscription(subscription_id))
        if str(subscription.get('user_id', '')).strip() != str(current_user['user_id']).strip():
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail='Access denied.')
    return _handle(lambda: update_payment(payment_id, safe_payload))


@router.delete('/payments/{payment_id}')
def payments_delete(payment_id: str, current_user: dict[str, Any] = Depends(get_current_user)) -> dict[str, Any]:
    record = _handle(lambda: get_payment(payment_id))
    if str(record.get('user_id', '')).strip() != str(current_user['user_id']).strip():
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail='Access denied.')
    return _handle(lambda: delete_payment(payment_id))
