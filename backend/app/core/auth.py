from datetime import datetime, timedelta, timezone
from typing import Any

from argon2 import PasswordHasher
from argon2.exceptions import InvalidHashError, VerificationError, VerifyMismatchError
from fastapi import Depends, HTTPException, status
from fastapi.security import OAuth2PasswordBearer
from jose import JWTError, jwt
from jose.exceptions import ExpiredSignatureError
from pydantic import BaseModel, EmailStr, Field

from app.core.config import settings
from app.services.sheets_service import (
    DuplicateRecordError,
    SheetsConfigurationError,
    SheetsUnavailableError,
    insert_user,
    list_users,
    update_user,
)

password_hasher = PasswordHasher()
oauth2_scheme = OAuth2PasswordBearer(tokenUrl='/api/auth/login')


class RegisterRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr
    password: str = Field(min_length=8, max_length=128)


class LoginRequest(BaseModel):
    email: EmailStr
    password: str


class PasswordResetRequest(BaseModel):
    email: EmailStr
    new_password: str = Field(min_length=8, max_length=128)


class UserResponse(BaseModel):
    user_id: str
    name: str
    email: str
    created_at: str = ''


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = 'bearer'
    user: UserResponse


def _jwt_configuration_error() -> HTTPException | None:
    secret = settings.jwt_secret_key
    if not secret or secret.upper().startswith('REPLACE_WITH_'):
        return HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail='Authentication configuration is incomplete.',
        )
    return None


def hash_password(password: str) -> str:
    return password_hasher.hash(password)


def verify_password(password: str, password_hash: str) -> bool:
    try:
        return password_hasher.verify(password_hash, password)
    except (VerifyMismatchError, InvalidHashError, VerificationError):
        return False


def create_access_token(user_id: str, expires_delta: timedelta | None = None) -> str:
    configuration_error = _jwt_configuration_error()
    if configuration_error:
        raise configuration_error
    expires = datetime.now(timezone.utc) + (
        expires_delta or timedelta(minutes=settings.jwt_access_token_expire_minutes)
    )
    payload = {'sub': user_id, 'iat': datetime.now(timezone.utc), 'exp': expires}
    return jwt.encode(payload, settings.jwt_secret_key, algorithm=settings.jwt_algorithm)


def register_user(payload: RegisterRequest) -> dict[str, Any]:
    configuration_error = _jwt_configuration_error()
    if configuration_error:
        raise configuration_error
    email = str(payload.email).strip().casefold()
    try:
        record = insert_user({
            'name': payload.name.strip(),
            'email': email,
            'password_hash': hash_password(payload.password),
        })
    except DuplicateRecordError as exc:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail='Email already exists.') from exc
    except (SheetsConfigurationError, SheetsUnavailableError) as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail='User storage is unavailable.') from exc
    return {key: value for key, value in record.items() if key != 'password_hash'}


def authenticate_user(payload: LoginRequest) -> dict[str, Any] | None:
    email = str(payload.email).strip().casefold()
    try:
        records = list_users()
    except (SheetsConfigurationError, SheetsUnavailableError) as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail='User storage is unavailable.') from exc
    for record in records:
        if str(record.get('email', '')).strip().casefold() == email:
            password_hash = str(record.get('password_hash', ''))
            if password_hash and verify_password(payload.password, password_hash):
                return record
            return None


def reset_password(payload: PasswordResetRequest) -> dict[str, Any]:
    configuration_error = _jwt_configuration_error()
    if configuration_error:
        raise configuration_error
    email = str(payload.email).strip().casefold()
    try:
        records = list_users()
    except (SheetsConfigurationError, SheetsUnavailableError) as exc:
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail='User storage is unavailable.') from exc
    for record in records:
        if str(record.get('email', '')).strip().casefold() == email:
            try:
                updated = update_user(
                    str(record['user_id']),
                    {'password_hash': hash_password(payload.new_password)},
                )
            except (SheetsConfigurationError, SheetsUnavailableError) as exc:
                raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail='User storage is unavailable.') from exc
            return {key: value for key, value in updated.items() if key != 'password_hash'}
    raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail='No account exists for this email.')


def get_current_user(token: str = Depends(oauth2_scheme)) -> dict[str, Any]:
    unauthorized = HTTPException(
        status_code=status.HTTP_401_UNAUTHORIZED,
        detail='Invalid or expired access token.',
        headers={'WWW-Authenticate': 'Bearer'},
    )
    configuration_error = _jwt_configuration_error()
    if configuration_error:
        raise configuration_error
    try:
        payload = jwt.decode(
            token,
            settings.jwt_secret_key,
            algorithms=[settings.jwt_algorithm],
        )
        user_id = payload.get('sub')
        if not user_id:
            raise unauthorized
    except ExpiredSignatureError:
        raise unauthorized
    except JWTError:
        raise unauthorized

    try:
        for record in list_users():
            if str(record.get('user_id', '')).strip() == str(user_id):
                if record.get('password_hash') is not None:
                    return record
                return record
    except (SheetsConfigurationError, SheetsUnavailableError):
        raise HTTPException(status_code=status.HTTP_503_SERVICE_UNAVAILABLE, detail='User storage is unavailable.')
    raise unauthorized
