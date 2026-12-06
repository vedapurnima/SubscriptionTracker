from __future__ import annotations

import re
from uuid import UUID

import gspread
import pytest
from datetime import timedelta
from fastapi import HTTPException
from jose import jwt

from app.core.config import Settings
from app.api.routes.health import sheets_configuration_check
from app.api.routes import auth as auth_routes
from app.api.routes import sheets as sheets_routes
from app.services import sheets_service as sheets
from app.core import auth


class FakeWorksheet:
    def __init__(self, title: str):
        self.title = title
        self.headers: list[str] = []
        self.rows: list[list[object]] = []

    def row_values(self, row: int) -> list[str]:
        return self.headers[:] if row == 1 else []

    def get_all_records(self) -> list[dict[str, object]]:
        return [dict(zip(self.headers, row)) for row in self.rows]

    def get_all_values(self) -> list[list[object]]:
        if not self.headers:
            return []
        return [list(self.headers), *[list(row) for row in self.rows]]

    def append_row(self, values: list[object], **_kwargs: object) -> None:
        self.rows.append(list(values))

    def update(self, *, range_name: str, values: list[list[object]], **_kwargs: object) -> None:
        if range_name.startswith('A1:'):
            self.headers = [str(value) for value in values[0]]
            return
        match = re.search(r'A(\d+):', range_name)
        assert match, f'Unexpected range: {range_name}'
        row_index = int(match.group(1)) - 2
        if row_index >= len(self.rows):
            self.rows.append(list(values[0]))
        else:
            self.rows[row_index] = list(values[0])

    def delete_rows(self, row: int) -> None:
        del self.rows[row - 2]


class FakeSpreadsheet:
    def __init__(self):
        self.worksheets: dict[str, FakeWorksheet] = {}

    def worksheet(self, title: str) -> FakeWorksheet:
        if title not in self.worksheets:
            raise gspread.exceptions.WorksheetNotFound(title)
        return self.worksheets[title]

    def add_worksheet(self, *, title: str, rows: str, cols: str) -> FakeWorksheet:
        worksheet = FakeWorksheet(title)
        self.worksheets[title] = worksheet
        return worksheet


@pytest.fixture
def spreadsheet(monkeypatch: pytest.MonkeyPatch) -> FakeSpreadsheet:
    fake = FakeSpreadsheet()
    monkeypatch.setattr(sheets, 'get_spreadsheet', lambda: fake)
    return fake


CASES = [
    (
        'Users', sheets.insert_user, sheets.get_user, sheets.list_users,
        sheets.update_user, sheets.delete_user, 'user_id',
        {'name': 'Demo User', 'email': 'demo@example.com', 'password_hash': 'argon2-hash'},
        {'name': 'Updated User'},
    ),
    (
        'Subscriptions', sheets.insert_subscription, sheets.get_subscription, sheets.list_subscriptions,
        sheets.update_subscription, sheets.delete_subscription, 'subscription_id',
        {
            'user_id': 'user-uuid', 'name': 'Demo Plan', 'category': 'Software', 'amount': 12.5,
            'currency': 'INR', 'billing_cycle': 'Monthly', 'start_date': '2026-01-01',
            'next_payment_date': '2026-12-01', 'status': 'Active',
        },
        {'status': 'Paused'},
    ),
    (
        'Payment_History', sheets.insert_payment, sheets.get_payment, sheets.list_payment_history,
        sheets.update_payment, sheets.delete_payment, 'payment_id',
        {
            'subscription_id': 'subscription-uuid', 'user_id': 'user-uuid', 'amount': 12.5,
            'payment_date': '2026-11-01', 'status': 'Paid',
        },
        {'status': 'Refunded'},
    ),
    (
        'Subscription_Status_History', sheets.insert_subscription_status_event,
        sheets.get_subscription_status_event, sheets.list_subscription_status_history,
        sheets.update_subscription_status_event, sheets.delete_subscription_status_event,
        'status_event_id',
        {
            'subscription_id': 'S001', 'user_id': 'U001',
            'from_status': 'Active', 'to_status': 'Paused',
            'changed_at': '2026-11-30T12:00:00+00:00',
        },
        {'to_status': 'Cancelled'},
    ),
]


@pytest.mark.parametrize(
    ('sheet_name', 'insert', 'get_one', 'get_all', 'update', 'delete', 'id_field', 'payload', 'changes'),
    CASES,
)
def test_complete_crud_for_each_worksheet(
    spreadsheet: FakeSpreadsheet,
    sheet_name: str,
    insert,
    get_one,
    get_all,
    update,
    delete,
    id_field: str,
    payload: dict[str, object],
    changes: dict[str, object],
) -> None:
    created = insert(payload)
    assert UUID(created[id_field])
    assert created[id_field] == get_one(created[id_field])[id_field]
    assert len(get_all()) == 1
    changed = update(created[id_field], changes)
    assert all(changed[key] == value for key, value in changes.items())
    removed = delete(created[id_field])
    assert removed[id_field] == created[id_field]
    assert get_all() == []
    assert spreadsheet.worksheets[sheet_name].headers == sheets.SCHEMAS[sheet_name]['columns']
    with pytest.raises(sheets.RecordNotFoundError):
        get_one(created[id_field])


def test_duplicate_user_email_is_rejected(spreadsheet: FakeSpreadsheet) -> None:
    sheets.insert_user({'name': 'First', 'email': 'same@example.com', 'password_hash': 'hash'})
    with pytest.raises(sheets.DuplicateRecordError, match='email already exists'):
        sheets.insert_user({'name': 'Second', 'email': 'SAME@example.com', 'password_hash': 'hash'})


def test_multiple_users_are_appended_and_fetched_for_login(
    spreadsheet: FakeSpreadsheet,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(auth, 'settings', Settings(
        [],
        'spreadsheet-id',
        '',
        '',
        jwt_secret_key='test-secret-key',
        jwt_algorithm='HS256',
        jwt_access_token_expire_minutes=60,
    ))
    first = auth.register_user(auth.RegisterRequest(
        name='First User',
        email='first@example.com',
        password='FirstPassword123',
    ))
    second = auth.register_user(auth.RegisterRequest(
        name='Second User',
        email='second@example.com',
        password='SecondPassword123',
    ))

    assert len(sheets.list_users()) == 2
    assert first['user_id'] != second['user_id']
    assert auth.authenticate_user(auth.LoginRequest(
        email='second@example.com',
        password='SecondPassword123',
    )) is not None
    assert auth.authenticate_user(auth.LoginRequest(
        email='first@example.com',
        password='FirstPassword123',
    )) is not None


def test_login_returns_authenticated_user_profile(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    user = {
        'user_id': 'user-123',
        'name': 'Login User',
        'email': 'login@example.com',
        'created_at': '2026-01-01T00:00:00+00:00',
        'password_hash': 'must-not-be-returned',
    }
    monkeypatch.setattr(auth_routes, 'authenticate_user', lambda _payload: user)
    monkeypatch.setattr(auth_routes, 'create_access_token', lambda user_id: f'token-{user_id}')

    response = auth_routes.login(auth.LoginRequest(
        email='login@example.com',
        password='StrongPassword123',
    ))

    assert response.access_token == 'token-user-123'
    assert response.user.model_dump() == {
        'user_id': 'user-123',
        'name': 'Login User',
        'email': 'login@example.com',
        'created_at': '2026-01-01T00:00:00+00:00',
    }


def test_password_reset_updates_saved_hash_and_old_password_stops_working(
    spreadsheet: FakeSpreadsheet,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(auth, 'settings', Settings(
        [],
        'spreadsheet-id',
        '',
        '',
        jwt_secret_key='test-secret-key',
        jwt_algorithm='HS256',
        jwt_access_token_expire_minutes=60,
    ))
    auth.register_user(auth.RegisterRequest(
        name='Reset User',
        email='reset@example.com',
        password='OldPassword123',
    ))
    auth.reset_password(auth.PasswordResetRequest(
        email='reset@example.com',
        new_password='NewPassword123',
    ))

    assert auth.authenticate_user(auth.LoginRequest(
        email='reset@example.com',
        password='OldPassword123',
    )) is None
    assert auth.authenticate_user(auth.LoginRequest(
        email='reset@example.com',
        password='NewPassword123',
    )) is not None


def test_subscription_insert_appends_without_replacing_existing_rows(
    spreadsheet: FakeSpreadsheet,
) -> None:
    first = sheets.insert_subscription(dict(CASES[1][7]))
    second_payload = {
        **dict(CASES[1][7]),
        'name': 'Second Plan',
        'amount': 25,
    }
    second = sheets.insert_subscription(second_payload)

    records = sheets.list_subscriptions()
    assert len(records) == 2
    assert {first['subscription_id'], second['subscription_id']} == {
        record['subscription_id'] for record in records
    }


def test_duplicate_record_uuid_is_rejected(spreadsheet: FakeSpreadsheet) -> None:
    created = sheets.insert_user({'name': 'First', 'email': 'one@example.com', 'password_hash': 'hash'})
    with pytest.raises(sheets.DuplicateRecordError, match='user_id already exists'):
        sheets.insert_user({**created, 'email': 'another@example.com'})


def test_missing_required_fields_are_rejected(spreadsheet: FakeSpreadsheet) -> None:
    with pytest.raises(sheets.InvalidRecordError, match='Missing required fields: email'):
        sheets.insert_user({'name': 'No Email', 'password_hash': 'hash'})


def test_non_positive_subscription_amount_is_rejected(spreadsheet: FakeSpreadsheet) -> None:
    payload = dict(CASES[1][7])
    payload['amount'] = -1
    with pytest.raises(sheets.InvalidRecordError, match='positive number'):
        sheets.insert_subscription(payload)


def test_invalid_subscription_status_and_billing_cycle_are_rejected(
    spreadsheet: FakeSpreadsheet,
) -> None:
    payload = dict(CASES[1][7])
    payload['status'] = 'Unknown'
    with pytest.raises(sheets.InvalidRecordError, match='status must be one of'):
        sheets.insert_subscription(payload)

    payload = dict(CASES[1][7])
    payload['billing_cycle'] = 'Daily'
    with pytest.raises(sheets.InvalidRecordError, match='billing_cycle must be one of'):
        sheets.insert_subscription(payload)


def test_invalid_record_dates_are_rejected(spreadsheet: FakeSpreadsheet) -> None:
    payload = dict(CASES[1][7])
    payload['start_date'] = 'not-a-date'
    with pytest.raises(sheets.InvalidRecordError, match='valid ISO date'):
        sheets.insert_subscription(payload)


def test_currency_formatted_subscription_amount_is_valid(spreadsheet: FakeSpreadsheet) -> None:
    created = sheets.insert_subscription({
        **dict(CASES[1][7]),
        'amount': '₹649.00',
    })
    changed = sheets.update_subscription(created['subscription_id'], {'status': 'Paused'})
    assert changed['status'] == 'Paused'


def test_usd_subscription_currency_is_valid(spreadsheet: FakeSpreadsheet) -> None:
    created = sheets.insert_subscription({
        **dict(CASES[1][7]),
        'currency': 'USD',
    })
    assert created['currency'] == 'USD'


def test_empty_update_is_rejected(spreadsheet: FakeSpreadsheet) -> None:
    created = sheets.insert_user({'name': 'First', 'email': 'first@example.com', 'password_hash': 'hash'})
    with pytest.raises(sheets.InvalidRecordError, match='At least one update field'):
        sheets.update_user(created['user_id'], {})


def test_duplicate_existing_ids_are_reported(spreadsheet: FakeSpreadsheet) -> None:
    created = sheets.insert_user({'name': 'First', 'email': 'one@example.com', 'password_hash': 'hash'})
    worksheet = spreadsheet.worksheets['Users']
    worksheet.rows.append(worksheet.rows[0][:])
    with pytest.raises(sheets.DuplicateRecordError, match='Multiple rows'):
        sheets.get_user(created['user_id'])


def test_google_exception_does_not_leak_exception_text(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(sheets, 'get_spreadsheet', lambda: (_ for _ in ()).throw(RuntimeError('private-key-data')))
    with pytest.raises(sheets.SheetsUnavailableError) as raised:
        sheets.list_users()
    assert 'private-key-data' not in str(raised.value)


def test_health_configuration_endpoint_only_reports_variable_names(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(sheets, 'settings', Settings([], '', '', ''))
    response = sheets_configuration_check()
    assert response == {
        'configured': False,
        'missing': ['GOOGLE_SHEETS_SPREADSHEET_ID', 'GOOGLE_SERVICE_ACCOUNT_FILE or GOOGLE_SERVICE_ACCOUNT_JSON'],
    }
    assert 'credential' not in str(response).lower()


def test_argon2_registration_login_and_duplicate_email(
    spreadsheet: FakeSpreadsheet,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(auth, 'settings', Settings(
        [],
        'spreadsheet-id',
        '',
        '',
        jwt_secret_key='test-secret-key',
        jwt_algorithm='HS256',
        jwt_access_token_expire_minutes=60,
    ))
    registered = auth.register_user(auth.RegisterRequest(
        name='Auth User',
        email='AUTH@example.com',
        password='StrongPassword123',
    ))
    assert 'password_hash' not in registered
    stored = sheets.list_users()[0]
    assert stored['password_hash'].startswith('$argon2')
    assert auth.authenticate_user(auth.LoginRequest(
        email='auth@example.com',
        password='StrongPassword123',
    )) is not None
    assert auth.authenticate_user(auth.LoginRequest(
        email='auth@example.com',
        password='WrongPassword',
    )) is None
    with pytest.raises(HTTPException) as duplicate:
        auth.register_user(auth.RegisterRequest(
            name='Duplicate',
            email='AUTH@example.com',
            password='AnotherStrongPassword123',
        ))
    assert duplicate.value.status_code == 409


def test_jwt_expired_and_invalid_token_are_rejected(monkeypatch: pytest.MonkeyPatch) -> None:
    test_settings = Settings(
        [],
        'spreadsheet-id',
        '',
        '',
        jwt_secret_key='test-secret-key',
        jwt_algorithm='HS256',
        jwt_access_token_expire_minutes=60,
    )
    monkeypatch.setattr(auth, 'settings', test_settings)
    expired_token = jwt.encode(
        {'sub': 'U001', 'exp': 0},
        test_settings.jwt_secret_key,
        algorithm=test_settings.jwt_algorithm,
    )
    with pytest.raises(HTTPException) as expired:
        auth.get_current_user(expired_token)
    assert expired.value.status_code == 401

    with pytest.raises(HTTPException) as invalid:
        auth.get_current_user('not-a-jwt')
    assert invalid.value.status_code == 401


def test_user_specific_subscription_isolation(
    spreadsheet: FakeSpreadsheet,
) -> None:
    sheet = spreadsheet.worksheets.setdefault(
        'Subscriptions',
        FakeWorksheet('Subscriptions'),
    )
    sheet.headers = sheets.SCHEMAS['Subscriptions']['columns']
    sheet.rows = [
        ['S001', 'U001', 'Netflix', 'Entertainment', 649, 'INR', 'Monthly',
         '2026-01-01', '2026-12-01', 'Active', '2026-11-01', '2026-01-01'],
        ['S002', 'U002', 'Spotify', 'Music', 119, 'INR', 'Monthly',
         '2026-01-01', '2026-12-01', 'Active', '2026-11-01', '2026-01-01'],
    ]
    record = sheets.get_subscription('S001')
    assert str(record['user_id']) == 'U001'
    other_record = sheets.get_subscription('S002')
    assert str(other_record['user_id']) == 'U002'


def test_subscription_status_change_records_history_for_owner(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    record = {
        'subscription_id': 'S001',
        'user_id': 'U001',
        'status': 'Active',
    }
    recorded_events: list[dict[str, object]] = []
    monkeypatch.setattr(sheets_routes, 'get_subscription', lambda _subscription_id: record)
    monkeypatch.setattr(
        sheets_routes,
        'update_subscription',
        lambda _subscription_id, changes: {**record, **changes},
    )
    monkeypatch.setattr(
        sheets_routes,
        'insert_subscription_status_event',
        lambda payload: recorded_events.append(payload) or payload,
    )

    updated = sheets_routes.subscriptions_update(
        'S001',
        {'status': 'Paused'},
        {'user_id': 'U001'},
    )

    assert updated['status'] == 'Paused'
    assert len(recorded_events) == 1
    assert recorded_events[0]['from_status'] == 'Active'
    assert recorded_events[0]['to_status'] == 'Paused'
    assert recorded_events[0]['user_id'] == 'U001'


def test_subscription_update_without_status_change_does_not_record_event(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    record = {'subscription_id': 'S001', 'user_id': 'U001', 'status': 'Paused'}
    monkeypatch.setattr(sheets_routes, 'get_subscription', lambda _subscription_id: record)
    monkeypatch.setattr(
        sheets_routes,
        'update_subscription',
        lambda _subscription_id, changes: {**record, **changes},
    )
    monkeypatch.setattr(
        sheets_routes,
        'insert_subscription_status_event',
        lambda _payload: pytest.fail('A status event should not be written.'),
    )

    updated = sheets_routes.subscriptions_update(
        'S001',
        {'status': 'Paused'},
        {'user_id': 'U001'},
    )

    assert updated['status'] == 'Paused'


def test_status_update_is_rolled_back_if_history_cannot_be_saved(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    record = {'subscription_id': 'S001', 'user_id': 'U001', 'status': 'Active'}
    update_calls: list[dict[str, object]] = []

    def update(_subscription_id: str, changes: dict[str, object]) -> dict[str, object]:
        update_calls.append(changes)
        return {**record, **changes}

    monkeypatch.setattr(sheets_routes, 'get_subscription', lambda _subscription_id: record)
    monkeypatch.setattr(sheets_routes, 'update_subscription', update)
    monkeypatch.setattr(
        sheets_routes,
        'insert_subscription_status_event',
        lambda _payload: (_ for _ in ()).throw(sheets.SheetsUnavailableError('offline')),
    )

    with pytest.raises(HTTPException) as raised:
        sheets_routes.subscriptions_update(
            'S001',
            {'status': 'Paused'},
            {'user_id': 'U001'},
        )

    assert raised.value.status_code == 502
    assert update_calls == [{'status': 'Paused'}, {'status': 'Active'}]
