"""Google Sheets persistence layer for SubTrack.

This module owns spreadsheet access. Row numbers are used only as transient
coordinates for worksheet updates; UUID columns are the record identifiers.
"""

from __future__ import annotations

import json
import re
from datetime import date, datetime, timezone
from decimal import Decimal, InvalidOperation
from functools import wraps
from pathlib import Path
from typing import Any, Callable, TypeVar
from uuid import UUID, uuid4

import gspread
from google.oauth2.service_account import Credentials

from app.core.config import settings

SCOPES = ['https://www.googleapis.com/auth/spreadsheets']
SPREADSHEET_TITLE = 'SubTrack_DB'

SCHEMAS: dict[str, dict[str, Any]] = {
    'Users': {
        'id': 'user_id',
        'columns': ['user_id', 'name', 'email', 'password_hash', 'created_at'],
        'required': ['name', 'email', 'password_hash'],
        'generated': ['user_id', 'created_at'],
        'unique': ['email'],
    },
    'Subscriptions': {
        'id': 'subscription_id',
        'columns': [
            'subscription_id', 'user_id', 'name', 'category', 'amount', 'currency',
            'billing_cycle', 'start_date', 'next_payment_date', 'status',
            'last_reviewed_date', 'created_at',
        ],
        'required': [
            'user_id', 'name', 'category', 'amount', 'currency', 'billing_cycle',
            'start_date', 'next_payment_date', 'status',
        ],
        'generated': ['subscription_id', 'created_at'],
        'unique': [],
        'allowed': {
            'billing_cycle': ['Weekly', 'Monthly', 'Quarterly', 'Half-yearly', 'Yearly'],
            'status': ['Active', 'Paused', 'Cancelled'],
            'currency': ['INR', 'USD'],
        },
    },
    'Subscription_Status_History': {
        'id': 'status_event_id',
        'columns': [
            'status_event_id', 'subscription_id', 'user_id', 'from_status',
            'to_status', 'changed_at',
        ],
        'required': [
            'subscription_id', 'user_id', 'from_status', 'to_status', 'changed_at',
        ],
        'generated': ['status_event_id'],
        'unique': [],
        'allowed': {
            'from_status': ['Active', 'Paused', 'Cancelled'],
            'to_status': ['Active', 'Paused', 'Cancelled'],
        },
    },
    'Payment_History': {
        'id': 'payment_id',
        'columns': ['payment_id', 'subscription_id', 'user_id', 'amount', 'payment_date', 'status'],
        'required': ['subscription_id', 'user_id', 'amount', 'payment_date', 'status'],
        'generated': ['payment_id'],
        'unique': [],
        'allowed': {
            'status': ['Paid', 'Refunded'],
        },
    },
}


class SheetsServiceError(Exception):
    """Base error for persistence operations; messages never contain credentials."""


class SheetsConfigurationError(SheetsServiceError):
    pass


class SheetsUnavailableError(SheetsServiceError):
    pass


class SheetsSchemaError(SheetsServiceError):
    pass


class RecordNotFoundError(SheetsServiceError):
    pass


class DuplicateRecordError(SheetsServiceError):
    pass


class InvalidRecordError(SheetsServiceError):
    pass


F = TypeVar('F', bound=Callable[..., Any])


def _translate_google_errors(function: F) -> F:
    @wraps(function)
    def wrapped(*args: Any, **kwargs: Any) -> Any:
        try:
            return function(*args, **kwargs)
        except SheetsServiceError:
            raise
        except Exception:
            raise SheetsUnavailableError(
                'Google Sheets is unavailable. Check the service-account access and spreadsheet configuration.'
            ) from None

    return wrapped  # type: ignore[return-value]


def check_sheets_configuration() -> dict[str, Any]:
    """Return configuration readiness without exposing any secret values."""
    issues = settings.sheets_configuration_issues()
    return {'configured': not issues, 'missing': issues}


def _credentials() -> Credentials:
    issues = settings.sheets_configuration_issues()
    if issues:
        raise SheetsConfigurationError(
            'Google Sheets configuration is incomplete: ' + ', '.join(issues)
        )

    try:
        json_is_placeholder = (
            not settings.service_account_json
            or settings.service_account_json.upper().startswith('REPLACE_WITH_')
        )
        file_is_placeholder = (
            not settings.service_account_file
            or settings.service_account_file.upper().startswith('REPLACE_WITH_')
        )
        if not json_is_placeholder:
            info = json.loads(settings.service_account_json)
            return Credentials.from_service_account_info(info, scopes=SCOPES)
        if not file_is_placeholder:
            return Credentials.from_service_account_file(
                str(Path(settings.service_account_file).expanduser()), scopes=SCOPES
            )
        raise SheetsConfigurationError(
            'Google Sheets configuration is incomplete: a service-account credential source is required.'
        )
    except Exception:
        raise SheetsConfigurationError(
            'Google service-account configuration is invalid. Check the configured credential source.'
        ) from None


@_translate_google_errors
def get_spreadsheet() -> gspread.Spreadsheet:
    """Authenticate using a service account and open the configured spreadsheet by ID."""
    if not settings.sheets_spreadsheet_id:
        raise SheetsConfigurationError('GOOGLE_SHEETS_SPREADSHEET_ID is required.')
    client = gspread.authorize(_credentials())
    return client.open_by_key(settings.sheets_spreadsheet_id)


def _worksheet(sheet_name: str) -> gspread.Worksheet:
    if sheet_name not in SCHEMAS:
        raise SheetsSchemaError('Unknown SubTrack worksheet.')
    schema = SCHEMAS[sheet_name]
    spreadsheet = get_spreadsheet()

    try:
        worksheet = spreadsheet.worksheet(sheet_name)
    except gspread.exceptions.WorksheetNotFound:
        worksheet = spreadsheet.add_worksheet(
            title=sheet_name, rows='1000', cols=str(len(schema['columns']))
        )
        worksheet.update(
            range_name=f"A1:{_column_name(len(schema['columns']))}1",
            values=[schema['columns']],
        )
        return worksheet

    headers = worksheet.row_values(1)
    if not headers:
        worksheet.update(
            range_name=f"A1:{_column_name(len(schema['columns']))}1",
            values=[schema['columns']],
        )
    elif headers != schema['columns']:
        raise SheetsSchemaError(
            f"Worksheet '{sheet_name}' has an unexpected header row. Expected the documented SubTrack schema."
        )
    return worksheet


def _column_name(column_number: int) -> str:
    result = ''
    while column_number:
        column_number, remainder = divmod(column_number - 1, 26)
        result = chr(65 + remainder) + result
    return result


def _records(worksheet: gspread.Worksheet) -> list[dict[str, Any]]:
    return worksheet.get_all_records()


def _validate_payload(sheet_name: str, payload: dict[str, Any], *, partial: bool = False) -> dict[str, Any]:
    if not isinstance(payload, dict):
        raise InvalidRecordError('Record data must be an object.')
    schema = SCHEMAS[sheet_name]
    columns = schema['columns']
    unknown = sorted(set(payload) - set(columns))
    if unknown:
        raise InvalidRecordError('Record contains unsupported fields: ' + ', '.join(unknown))
    if schema['id'] in payload and partial:
        raise InvalidRecordError('Record identifiers cannot be changed.')

    values = dict(payload)
    if partial and not values:
        raise InvalidRecordError('At least one update field is required.')
    immutable = set(schema['generated'])
    if partial and immutable.intersection(values):
        raise InvalidRecordError('Generated record fields cannot be changed.')
    fields_to_check = [key for key in values if key not in schema['generated']]
    if not partial:
        fields_to_check = schema['required']
    missing = [
        key for key in fields_to_check
        if key not in values or values[key] is None or (isinstance(values[key], str) and not values[key].strip())
    ]
    if missing:
        raise InvalidRecordError('Missing required fields: ' + ', '.join(missing))
    if 'amount' in values:
        try:
            amount_text = re.sub(r'[^\d.,\-]', '', str(values['amount']))
            amount_text = amount_text.replace(',', '')
            amount = Decimal(amount_text)
        except (InvalidOperation, ValueError) as exc:
            raise InvalidRecordError('amount must be a positive number.') from exc
        if not amount.is_finite() or amount <= 0:
            raise InvalidRecordError('amount must be a positive number.')
    allowed = schema.get('allowed', {})
    for field, choices in allowed.items():
        if field in values:
            candidate = str(values[field]).strip()
            if candidate not in choices:
                raise InvalidRecordError(
                    f"{field} must be one of: {', '.join(choices)}."
                )
    for field in ('start_date', 'next_payment_date', 'last_reviewed_date', 'payment_date'):
        if field not in values:
            continue
        candidate = str(values[field]).strip()
        if not candidate:
            continue
        try:
            date.fromisoformat(candidate)
        except (ValueError, TypeError) as exc:
            raise InvalidRecordError(f'{field} must be a valid ISO date.') from exc
    if 'changed_at' in values:
        try:
            datetime.fromisoformat(str(values['changed_at']).strip())
        except (ValueError, TypeError) as exc:
            raise InvalidRecordError('changed_at must be a valid ISO timestamp.') from exc
    return values


def _validated_uuid(value: Any, id_field: str) -> str:
    try:
        return str(UUID(str(value)))
    except (ValueError, TypeError, AttributeError) as exc:
        text = str(value).strip().upper()
        prefix = {'user_id': 'U', 'subscription_id': 'S', 'payment_id': 'P'}.get(id_field)
        if prefix and re.fullmatch(rf'{prefix}\d+', text):
            return text
        raise InvalidRecordError(f'{id_field} must be a valid UUID or existing record ID.') from exc


def _find_rows(worksheet: gspread.Worksheet, id_field: str, record_id: str) -> list[tuple[int, dict[str, Any]]]:
    return [
        (row_number, row)
        for row_number, row in enumerate(_records(worksheet), start=2)
        if str(row.get(id_field, '')).strip() == record_id
    ]


def _assert_unique_values(
    sheet_name: str,
    worksheet: gspread.Worksheet,
    record: dict[str, Any],
    *,
    except_id: str | None = None,
) -> None:
    schema = SCHEMAS[sheet_name]
    id_field = schema['id']
    id_value = record[id_field]
    id_matches = _find_rows(worksheet, id_field, id_value)
    if any(str(row.get(id_field, '')).strip() != except_id for _, row in id_matches):
        raise DuplicateRecordError(f'{id_field} already exists.')

    for unique_field in schema['unique']:
        candidate = str(record.get(unique_field, '')).strip().casefold()
        if not candidate:
            continue
        duplicate = any(
            str(row.get(unique_field, '')).strip().casefold() == candidate
            and str(row.get(id_field, '')).strip() != except_id
            for row in _records(worksheet)
        )
        if duplicate:
            raise DuplicateRecordError(f'{unique_field} already exists.')


@_translate_google_errors
def list_records(sheet_name: str) -> list[dict[str, Any]]:
    """List records from a known SubTrack worksheet."""
    return _records(_worksheet(sheet_name))


@_translate_google_errors
def get_record(sheet_name: str, record_id: str) -> dict[str, Any]:
    schema = SCHEMAS.get(sheet_name)
    if not schema:
        raise SheetsSchemaError('Unknown SubTrack worksheet.')
    id_field = schema['id']
    record_id = _validated_uuid(record_id, id_field)
    matches = _find_rows(_worksheet(sheet_name), id_field, record_id)
    if not matches:
        raise RecordNotFoundError(f'{id_field} was not found.')
    if len(matches) > 1:
        raise DuplicateRecordError(f'Multiple rows use the same {id_field}.')
    return matches[0][1]


@_translate_google_errors
def insert_record(sheet_name: str, payload: dict[str, Any]) -> dict[str, Any]:
    schema = SCHEMAS.get(sheet_name)
    if not schema:
        raise SheetsSchemaError('Unknown SubTrack worksheet.')
    values = _validate_payload(sheet_name, payload)
    worksheet = _worksheet(sheet_name)
    id_field = schema['id']
    if values.get(id_field):
        values[id_field] = _validated_uuid(values[id_field], id_field)
    else:
        values[id_field] = str(uuid4())
    if 'created_at' in schema['columns'] and not values.get('created_at'):
        values['created_at'] = datetime.now(timezone.utc).isoformat()
    record = {column: values.get(column, '') for column in schema['columns']}
    _assert_unique_values(sheet_name, worksheet, record)
    existing_values = worksheet.get_all_values()
    next_row = len(existing_values) + 1
    worksheet.update(
        range_name=f"A{next_row}:{_column_name(len(schema['columns']))}{next_row}",
        values=[[record[column] for column in schema['columns']]],
        value_input_option='USER_ENTERED',
    )
    return record


@_translate_google_errors
def update_record(sheet_name: str, record_id: str, changes: dict[str, Any]) -> dict[str, Any]:
    schema = SCHEMAS.get(sheet_name)
    if not schema:
        raise SheetsSchemaError('Unknown SubTrack worksheet.')
    id_field = schema['id']
    record_id = _validated_uuid(record_id, id_field)
    changes = _validate_payload(sheet_name, changes, partial=True)
    worksheet = _worksheet(sheet_name)
    matches = _find_rows(worksheet, id_field, record_id)
    if not matches:
        raise RecordNotFoundError(f'{id_field} was not found.')
    if len(matches) > 1:
        raise DuplicateRecordError(f'Multiple rows use the same {id_field}.')

    row_number, current = matches[0]
    updated = {column: current.get(column, '') for column in schema['columns']}
    updated.update(changes)
    if any(
        updated.get(field) is None or (isinstance(updated.get(field), str) and not updated[field].strip())
        for field in schema['required']
    ):
        raise InvalidRecordError('Updated record is missing required fields.')
    if 'amount' in updated:
        _validate_payload(sheet_name, {'amount': updated['amount']}, partial=True)
    _assert_unique_values(sheet_name, worksheet, updated, except_id=record_id)
    worksheet.update(
        range_name=f"A{row_number}:{_column_name(len(schema['columns']))}{row_number}",
        values=[[updated[column] for column in schema['columns']]],
    )
    return updated


@_translate_google_errors
def delete_record(sheet_name: str, record_id: str) -> dict[str, Any]:
    schema = SCHEMAS.get(sheet_name)
    if not schema:
        raise SheetsSchemaError('Unknown SubTrack worksheet.')
    id_field = schema['id']
    record_id = _validated_uuid(record_id, id_field)
    worksheet = _worksheet(sheet_name)
    matches = _find_rows(worksheet, id_field, record_id)
    if not matches:
        raise RecordNotFoundError(f'{id_field} was not found.')
    if len(matches) > 1:
        raise DuplicateRecordError(f'Multiple rows use the same {id_field}.')
    row_number, record = matches[0]
    worksheet.delete_rows(row_number)
    return record


# Worksheet-specific functions keep call sites explicit and avoid arbitrary tab access.
def list_users() -> list[dict[str, Any]]:
    return list_records('Users')


def get_user(user_id: str) -> dict[str, Any]:
    return get_record('Users', user_id)


def insert_user(payload: dict[str, Any]) -> dict[str, Any]:
    return insert_record('Users', payload)


def update_user(user_id: str, changes: dict[str, Any]) -> dict[str, Any]:
    return update_record('Users', user_id, changes)


def delete_user(user_id: str) -> dict[str, Any]:
    return delete_record('Users', user_id)


def list_subscriptions() -> list[dict[str, Any]]:
    return list_records('Subscriptions')


def get_subscription(subscription_id: str) -> dict[str, Any]:
    return get_record('Subscriptions', subscription_id)


def insert_subscription(payload: dict[str, Any]) -> dict[str, Any]:
    return insert_record('Subscriptions', payload)


def update_subscription(subscription_id: str, changes: dict[str, Any]) -> dict[str, Any]:
    return update_record('Subscriptions', subscription_id, changes)


def delete_subscription(subscription_id: str) -> dict[str, Any]:
    return delete_record('Subscriptions', subscription_id)


def list_subscription_status_history() -> list[dict[str, Any]]:
    return list_records('Subscription_Status_History')


def get_subscription_status_event(status_event_id: str) -> dict[str, Any]:
    return get_record('Subscription_Status_History', status_event_id)


def insert_subscription_status_event(payload: dict[str, Any]) -> dict[str, Any]:
    return insert_record('Subscription_Status_History', payload)


def update_subscription_status_event(
    status_event_id: str,
    changes: dict[str, Any],
) -> dict[str, Any]:
    return update_record('Subscription_Status_History', status_event_id, changes)


def delete_subscription_status_event(status_event_id: str) -> dict[str, Any]:
    return delete_record('Subscription_Status_History', status_event_id)


def list_payment_history() -> list[dict[str, Any]]:
    return list_records('Payment_History')


def get_payment(payment_id: str) -> dict[str, Any]:
    return get_record('Payment_History', payment_id)


def insert_payment(payload: dict[str, Any]) -> dict[str, Any]:
    return insert_record('Payment_History', payload)


def update_payment(payment_id: str, changes: dict[str, Any]) -> dict[str, Any]:
    return update_record('Payment_History', payment_id, changes)


def delete_payment(payment_id: str) -> dict[str, Any]:
    return delete_record('Payment_History', payment_id)
